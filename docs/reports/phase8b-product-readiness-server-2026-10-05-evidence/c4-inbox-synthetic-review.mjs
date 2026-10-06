import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Run against the exact C4 frontend snapshot, with no HTTP, accounts, or clocks
// connected to production. Execute the original callback bodies; only React's
// callback memoizer, refs, network, and animation timer are injected doubles.
const root = resolve(process.env.C4_FRONTEND_ROOT || 'rora-frontend');
const read = (path) => readFileSync(resolve(root, path), 'utf8');
const rows = await import(pathToFileURL(resolve(root, 'src/main/inbox/inboxRows.js')));
const hook = read('src/main/inbox/useMainInbox.js');
const overlay = read('src/main/components/MainInboxOverlay.jsx');
const shell = read('src/main/MainShell.jsx');
const constants = hook.slice(hook.indexOf('const OUT_OF_DATE_TEXT'), hook.indexOf('/**', hook.indexOf('const OUT_OF_DATE_TEXT')));

function callback(source, name) {
  const start = source.indexOf(`  const ${name} = useCallback(`);
  assert.notEqual(start, -1, name);
  const endDeps = source.indexOf('\n  }, [', start);
  assert.notEqual(endDeps, -1, name);
  const end = source.indexOf(');', endDeps) + 2;
  return source.slice(start, end);
}
function compile(source, names, deps, prefix = '') {
  const keys = Object.keys(deps);
  return new Function(...keys, `${prefix}\n${names.map((name) => callback(source, name)).join('\n')}\nreturn { ${names.join(', ')} };`)(...keys.map((key) => deps[key]));
}
const oldRow = () => rows.withSnapshot([{ id: 'dm:12', activityId: '101', itemKind: 'conversation', status: 'unread', unreadCount: 1, conversation: { id: '12' } }], 'snapshot-A')[0];
const newerRow = () => rows.withSnapshot([{ ...oldRow(), activityId: '102', unreadCount: 2 }], 'snapshot-B')[0];
const expiry = () => Object.assign(new Error('expired'), { response: { status: 409, data: { code: 'inbox_snapshot_expired' } } });
const deferred = () => { let resolve; const promise = new Promise((done) => { resolve = done; }); return { promise, resolve }; };

function harness({ act = async () => {}, shown = [oldRow()] } = {}) {
  const calls = [], toastErrors = [];
  const eventsRef = { current: shown }, sectionTokenRef = { current: 'snapshot-A' };
  const client = { account: 30, mode: 'v2', act: async (action, group) => { calls.push({ action, token: group.snapshotToken, ids: group.rows.map((row) => row.id) }); return act(action, group); } };
  const apiRef = { current: client };
  let refreshes = 0, counts = 0;
  const deps = {
    ...rows, useCallback: (fn) => fn, apiRef, sectionTokenRef, eventsRef,
    openRef: { current: true }, pendingById: {}, setPending() {},
    setEvents: (next) => { eventsRef.current = typeof next === 'function' ? next(eventsRef.current) : next; },
    fetchUnreadCount: () => { counts += 1; },
    rereadSection: () => { refreshes += 1; eventsRef.current = [newerRow()]; sectionTokenRef.current = 'snapshot-B'; },
    toast: { error: (message) => toastErrors.push(message) },
  };
  const callbacks = compile(hook, ['runAction', 'settleAfter', 'rowById', 'dismissEvent', 'dismissBatch'], deps, constants);
  return { ...callbacks, calls, toastErrors, eventsRef, sectionTokenRef, apiRef, client, stats: () => ({ refreshes, counts }) };
}

for (const action of ['ack', 'read', 'read-all', 'dismiss']) {
  test(`${action}: actual C4 closure refreshes expiry without fresh-token replay`, async () => {
    let expired = true;
    const h = harness({ act: async () => { if (expired) throw expiry(); } });
    const result = await h.runAction(action, [oldRow()]);
    assert.deepEqual(result, { ok: false, outOfDate: true });
    assert.equal(h.settleAfter(action, result, action === 'ack' ? null : 'failed'), false);
    await Promise.resolve();
    assert.deepEqual(h.calls, [{ action, token: 'snapshot-A', ids: ['dm:12'] }]);
    assert.deepEqual(h.stats(), { refreshes: 1, counts: 1 });
    assert.equal(h.sectionTokenRef.current, 'snapshot-B');
    expired = false;
    assert.deepEqual(await h.runAction(action, [newerRow()]), { ok: true });
    assert.equal(h.calls.length, 2, 'only an explicit second invocation submits current snapshot');
    assert.equal(h.calls[1].token, 'snapshot-B');
  });
}

test('b864faaa hidden-message counterexample: unchanged visible rows/counts cannot cause replay', async () => {
  const h = harness({ shown: rows.withSnapshot([{ id: 'event:10', activityId: '10' }], 'snapshot-A'), act: async () => { throw expiry(); } });
  const result = await h.runAction('read-all', h.eventsRef.current);
  h.settleAfter('read-all', result, 'failed');
  // Counts and visible content do not participate in retry eligibility anymore.
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].token, 'snapshot-A');
});

test('mixed snapshots keep their original tokens and stop after rejection', async () => {
  const shown = [...rows.withSnapshot([{ id: 'event:1' }], 'one'), ...rows.withSnapshot([{ id: 'event:2' }], 'two'), ...rows.withSnapshot([{ id: 'event:3' }], 'three')];
  const h = harness({ shown, act: async (_action, group) => { if (group.snapshotToken === 'two') throw expiry(); } });
  assert.deepEqual(await h.runAction('dismiss', shown), { ok: false, outOfDate: true });
  assert.deepEqual(h.calls.map((call) => call.token), ['one', 'two']);
});

test('reproduces C4 dismissal animation replacing the clicked snapshot with a fresh unseen snapshot', async () => {
  const h = harness();
  const { dismissInboxItem } = compile(shell, ['dismissInboxItem'], { useCallback: (fn) => fn, dismissInboxEvent: h.dismissEvent });
  const timer = deferred();
  const { dismissWithMotion } = compile(overlay, ['dismissWithMotion'], {
    useCallback: (fn) => fn, dismissingIdsRef: { current: new Set() },
    setRowsDismissing() {}, waitForRowExit: () => timer.promise, onDismiss: dismissInboxItem,
  });
  const action = dismissWithMotion(oldRow());
  assert.equal(h.calls.length, 0, 'exit animation runs before callback');
  h.eventsRef.current = [newerRow()];
  h.sectionTokenRef.current = 'snapshot-B';
  timer.resolve();
  assert.equal(await action, true);
  assert.equal(h.calls[0].token, 'snapshot-B', 'REPRODUCED: click saw A, but action sends B');
});

test('reproduces C4 partial-batch expiry claiming nothing was dismissed after the first group succeeded', async () => {
  const shown = [...rows.withSnapshot([{ id: 'event:1' }], 'one'), ...rows.withSnapshot([{ id: 'event:2' }], 'two')];
  const dismissed = [];
  const h = harness({ shown, act: async (_action, group) => { if (group.snapshotToken === 'two') throw expiry(); dismissed.push(...group.rows.map((row) => row.id)); } });
  const result = await h.runAction('dismiss', shown);
  assert.equal(h.settleAfter('dismiss', result, 'failed'), false);
  assert.deepEqual(dismissed, ['event:1']);
  assert.match(h.toastErrors[0], /nothing was dismissed/, 'REPRODUCED: false all-or-nothing copy');
});

test('reproduces C4 continuing later snapshot groups after account client changes', async () => {
  const shown = [...rows.withSnapshot([{ id: 'event:1' }], 'one'), ...rows.withSnapshot([{ id: 'event:2' }], 'two')];
  const timer = deferred();
  const h = harness({ shown, act: async (_action, group) => { if (group.snapshotToken === 'one') await timer.promise; } });
  const action = h.runAction('dismiss', shown);
  h.apiRef.current = { account: 28, mode: 'v2' };
  timer.resolve();
  const result = await action;
  assert.equal(h.calls.length, 2, 'REPRODUCED: second group sent on old client after switch');
  assert.deepEqual(result, { ok: true }, 'late success is not marked stale');
  // Real v2 account-bound tokens deny cross-account mutation. This test proves
  // unnecessary stale follow-up submission, not a bypass of that server guard.
});
