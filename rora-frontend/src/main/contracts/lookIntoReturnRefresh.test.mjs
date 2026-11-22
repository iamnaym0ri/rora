import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';

// Execute the actual component callback with deterministic transport and React
// setters. No copied implementation and no authenticated/live requests.
const source = readFileSync(new URL('../messages/MessagesSection.jsx', import.meta.url), 'utf8');
const callback = name => source.slice(source.indexOf(`const ${name} = useCallback(`) + `const ${name} = useCallback(`.length).split(/\n  }, \[/)[0] + '\n  }';
const same = source.slice(source.indexOf('function sameLookIntoThread('), source.indexOf('\nfunction buildCursor('));
function harness({ native = false } = {}) {
  const state = { rows: [{ id: 'cached' }], pending: true, error: '', thread: { verseKey: 'aesthetic_club', verseId: 1, threadId: 'thread-a' }, self: 12, forgotten: 0, reads: 0, writes: 0 };
  const requests = [];
  const boundary = createSessionBoundary(); boundary.reset(30);
  const defer = () => new Promise((resolve, reject) => requests.push({ resolve, reject }));
  const put = key => value => { state[key] = typeof value === 'function' ? value(state[key]) : value; };
  const scope = {
    LOOK_INTO_MEDIUM: { WORK_DISCUSSION: 'work_discussion' },
    nativeSessionBoundary: boundary, lookIntoThreadRef: { current: state.thread },
    lookIntoThreadLoadRef: { current: { seq: 0 } },
    lookIntoSinceCursorRef: { current: null },
    setLoadingLookIntoThread: put('loading'), setLookIntoThreadError: put('error'),
    setLookIntoMessages: put('rows'), setLookIntoReturnPending: put('pending'),
    setLookIntoSelfSubaccountId: put('self'), setLookIntoThread: put('thread'),
    isNativeLookIntoTarget: () => native, loadNativeLookIntoConversation: defer,
    axios: { get: defer }, markLookIntoRead: async () => { state.reads++; },
    conversationMemory: { forgetLookIntoReturn: () => state.forgotten++, forgetLookInto: () => { state.forgotten += 0; } },
    toLookIntoMessage: row => row, mergeById: rows => rows, buildCursor: () => null,
    // List 02 A6: a landed load marks its kept copy in sync; a denial forgets it.
    lookIntoSyncedRef: { current: '' }, viewerIdRef: { current: 30 },
  };
  const context = vm.createContext(scope);
  const load = vm.runInContext(`${same}\n(${callback('loadLookIntoThread')})`, context);
  const success = (index, id) => requests[index].resolve(native ? { messages: [{ id }], capabilities: { canComment: true } } : { data: { messages: [{ id }], selfSubaccountId: 12 } });
  const fail = (index, status) => requests[index].reject({ response: { status, data: { error: `fixture-${status}` } } });
  return { state, scope, boundary, requests, load, success, fail };
}

for (const native of [false, true]) {
  const label = native ? 'native' : 'legacy';
  test(`${label}: newer denial cannot be undone by older successful refresh`, async () => {
    const h = harness({ native });
    const first = h.load(h.state.thread, { silent: true, restoring: true });
    const second = h.load(h.state.thread, { silent: true, restoring: true });
    h.fail(1, 403); await second;
    h.success(0, 'stale-authorized'); await first;
    assert.equal(h.state.rows.length, 0);
    assert.equal(h.state.pending, true);
    assert.equal(h.state.error, 'fixture-403');
  });
  test(`${label}: session reset retires an in-flight restore`, async () => {
    const h = harness({ native });
    const request = h.load(h.state.thread, { silent: true, restoring: true });
    h.boundary.reset(30, { reason: 'session_ended' });
    h.success(0, 'old-session'); await request;
    assert.equal(h.state.rows[0].id, 'cached'); assert.equal(h.state.pending, true);
  });
  test(`${label}: same thread identifier in another Verse cannot receive stale rows`, async () => {
    const h = harness({ native });
    const request = h.load(h.state.thread, { silent: true, restoring: true });
    h.scope.lookIntoThreadRef.current = { ...h.state.thread, verseId: 2 };
    h.success(0, 'other-verse'); await request;
    assert.equal(h.state.rows[0].id, 'cached'); assert.equal(h.state.pending, true);
  });
  for (const status of [403, 404, 500]) test(`${label}: refresh ${status} feedback and authorization gate`, async () => {
    const h = harness({ native });
    const request = h.load(h.state.thread, { silent: true, restoring: true });
    h.fail(0, status); await request;
    assert.equal(h.state.rows.length, status === 500 ? 1 : 0);
    assert.equal(h.state.pending, true); assert.equal(h.state.error, `fixture-${status}`);
    assert.equal(h.state.forgotten, 1);
  });
  test(`${label}: navigation retires stale failure and current successful refresh unlocks`, async () => {
    const h = harness({ native });
    const old = h.load(h.state.thread, { silent: true, restoring: true });
    const next = { ...h.state.thread, threadId: 'thread-b' };
    h.scope.lookIntoThreadRef.current = next;
    const latest = h.load(next, { silent: true, restoring: true });
    h.success(1, 'current'); await latest; h.fail(0, 404); await old;
    assert.equal(h.state.rows[0].id, 'current'); assert.equal(h.state.error, '');
    assert.equal(h.state.pending, false); assert.equal(h.state.forgotten, 0);
  });
  test(`${label}: poll cannot supersede a full restore, then polling resumes`, async () => {
    const h = harness({ native });
    const restore = h.load(h.state.thread, { silent: true, restoring: true });
    await h.load(h.state.thread, { silent: true, since: 'opaque|cursor' });
    assert.equal(h.requests.length, 1);
    h.success(0, 'validated'); await restore;
    const poll = h.load(h.state.thread, { silent: true });
    assert.equal(h.requests.length, 2);
    h.success(1, 'newer'); await poll;
    assert.equal(h.state.pending, false); assert.equal(h.state.loading, false);
    assert.equal(h.state.rows[0].id, 'newer');
  });
  test(`${label}: unmount retires a late error without clearing a newer return memory`, async () => {
    const h = harness({ native });
    const restore = h.load(h.state.thread, { silent: true, restoring: true });
    // The real effect cleanup increments this shared request epoch.
    h.scope.lookIntoThreadLoadRef.current.seq++;
    h.fail(0, 403); await restore;
    assert.equal(h.state.forgotten, 0); assert.equal(h.state.error, '');
  });
  test(`${label}: account change retires stale denied response`, async () => {
    const h = harness({ native });
    const restore = h.load(h.state.thread, { silent: true, restoring: true });
    h.boundary.reset(54, { reason: 'account_change' });
    h.fail(0, 403); await restore;
    assert.equal(h.state.forgotten, 0); assert.equal(h.state.error, '');
  });
}

test('actual send/edit/delete handlers perform no mutation before return validation', async () => {
  let writes = 0;
  const context = vm.createContext({
    LOOK_INTO_MEDIUM: { WORK_DISCUSSION: 'work_discussion' },
    lookIntoReturnPending: true, composerCanReply: false, composerText: 'unsent', composerFiles: [], selectedGif: null,
    savedDraft: {}, jumpToBottom: () => { writes++; },
    lookIntoFileRefusal: '', // The composer has no refused attachment in this authorization case.
    lookIntoThread: { verseKey: 'aesthetic_club', threadId: 'a' },
    lookIntoThreadRef: { current: { verseKey: 'aesthetic_club', threadId: 'a' } }, messageEditDraft: 'not saved',
    setMutatingMessageId: () => { writes++; },
  });
  for (const name of ['sendLookIntoMessage', 'saveLookIntoMessageEdit', 'deleteActiveLookIntoMessage']) {
    const fn = vm.runInContext(`(${callback(name)})`, context);
    await fn({ id: 'cached' });
  }
  assert.equal(writes, 0);
});
