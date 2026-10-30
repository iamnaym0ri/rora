import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createParentLinkController } from './parentLinkController.js';
import { PARENT_LINK_ROOT as root, PARENT_LINK_RECOVERY as key, parentLinkSnapshot, parentLinkOperation,
  validParentLinkOperation, parentLinkReceipt, parentLinkNoticePath, parentLinkPath, parentLinkRefusal } from './parentLink.js';

const id = '11111111-1111-4111-8111-111111111111', linkId = '22222222-2222-4222-8222-222222222222';
const teen = { userId: 999, username: 'fixture-teen', displayName: 'Fixture teen' };
const parent = { userId: 998, username: 'fixture-parent', displayName: 'Fixture parent' };
const invitation = (role = 'teen', state = 'invited') => ({ invitationId: linkId, role, state, teen, parent: { username: parent.username }, expiresAt: '2030-01-01T00:00:00Z', revision: 1 });
const link = (role = 'teen', state = 'active') => ({ linkId, role, state, teen, parent, revision: 2 });
const snapshot = (role = 'teen') => ({ ok: true, version: 'parent-link-2026-10-30.1', asTeen: role === 'teen'
  ? { eligibility: { canInvite: true, reasons: [], region: 'US-TX' }, invitation: null, link: null } : null,
  asParent: role === 'parent' ? { invitations: [invitation('parent')], links: [], capacity: { active: 0, max: 5 } } : null });
const failure = (status, code) => ({ response: { status, data: { code } } });
function harness({ role = 'teen', store: suppliedStore, owns, emit, post } = {}) {
  const calls = [], disk = new Map(), data = snapshot(role), account = role === 'teen' ? 999 : 998;
  const store = suppliedStore || createRecoveryStore({ storage: { getItem: k => disk.get(k), setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) } });
  const state = { data, operation: null, readFailure: null, statusFailure: null, afterRead: null, writes: 0 };
  const api = {
    async get(url, options) {
      calls.push(['get', url, options]);
      if (url.includes('/operations/')) {
        if (state.statusFailure) throw state.statusFailure;
        if (!state.operation) throw failure(404, 'parent_link_operation_not_found');
        return { status: 200, data: { ok: true, operation: state.operation } };
      }
      if (state.readFailure) throw state.readFailure;
      if (state.afterRead) await state.afterRead();
      return { status: 200, data: structuredClone(state.data) };
    },
    async post(url, body, options) {
      calls.push(['post', url, structuredClone(body), options]); state.writes++;
      if (post) return post({ state, url, body, options, store });
      state.data.asTeen.eligibility.canInvite = false; state.data.asTeen.invitation = invitation();
      state.operation = { operationId: options.headers['Idempotency-Key'], kind: 'invite', status: 201, result: { invitation: invitation() } };
      return { status: 201, data: { ok: true, operationId: id, invitation: invitation() } };
    },
  };
  let changes = 0;
  const controller = createParentLinkController({ account, api, store, owns, emit, newId: () => id, changed: () => changes++ });
  return { controller, store, state, calls, account, changes: () => changes };
}
const invite = controller => controller.submit('invite', null, { confirm: true, parentUsername: parent.username });

test('end notice drops private row immediately; a pre-notice read cannot resurrect it', async () => {
  const h = harness({ role: 'parent' }); h.state.data.asParent.links = [link('parent')]; h.state.data.asParent.capacity.active = 1;
  await h.controller.start(); let release;
  h.state.afterRead = () => new Promise(resolve => { release = resolve; });
  const refresh = h.controller.refresh(); await new Promise(resolve => setImmediate(resolve));
  h.controller.invalidate({ kind: 'ended', linkId }); assert.equal(h.controller.state().snapshot.asParent.links.length, 0);
  h.state.data.asParent.links = []; h.state.data.asParent.capacity.active = 0; h.state.afterRead = null;
  release(); await refresh; await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.controller.state().snapshot.asParent.links.length, 0); assert.equal(h.state.writes, 0);
});

test('a durable controls or deletion request fences ending the same link before any write', async () => {
  for (const kind of ['controls', 'data']) {
    const h = harness({ role: 'parent' }); h.state.data.asParent.links = [link('parent')]; h.state.data.asParent.invitations = [];
    h.state.data.asParent.capacity.active = 1; await h.controller.start();
    h.store.put(998, `mutation:parent-link:${kind}:${linkId}`, { id }, 'mutation');
    await h.controller.submit('end', linkId, { confirm: true });
    assert.equal(h.state.writes, 0); assert(h.store.get(998, `mutation:parent-link:${kind}:${linkId}`));
    assert.equal(h.store.get(998, key), null);
  }
});

test('typed source .1 response is accepted for .3 lifecycle; authority and malformed reads fail closed', () => {
  assert.equal(parentLinkSnapshot(snapshot(), 999).asTeen.eligibility.canInvite, true);
  for (const body of [{}, { ok: true }, { ...snapshot(), asTeen: undefined }]) assert.throws(() => parentLinkSnapshot(body, 999));
  const body = snapshot(); body.asTeen.invitation = invitation(); body.asTeen.invitation.teen = { ...teen, userId: 123 };
  assert.throws(() => parentLinkSnapshot(body, 999));
  const p = snapshot('parent'); p.asParent.links = [link('parent')]; p.asParent.links[0].parent = { ...parent, userId: 123 };
  assert.throws(() => parentLinkSnapshot(p, 998));
});
test('operations allow only exact lifecycle paths, explicit payload, account and UUID', () => {
  const operation = parentLinkOperation('invite', null, { parentUsername: parent.username, region: 'TX' }, 999, id);
  assert(validParentLinkOperation(operation, 999)); assert(!validParentLinkOperation(operation, 998));
  assert(!validParentLinkOperation({ ...operation, body: { ...operation.body, admin: true } }, 999));
  assert(!validParentLinkOperation({ ...operation, body: { ...operation.body, confirm: false } }, 999));
  for (const kind of ['delete', '../end', 'controls']) assert.throws(() => parentLinkOperation(kind, linkId, {}, 999, id));
  assert.throws(() => parentLinkOperation('end', '../../account', {}, 999, id));
  assert.equal(parentLinkPath(operation), `${root}/invitations`);
  assert.equal(parentLinkNoticePath({ route: 'parent_link', id: 'javascript:alert(1)', url: '//other' }), '/settings?section=parentLink');
  assert.equal(parentLinkNoticePath({ route: '//other' }), null);
});
test('all five success receipts require matching account, operation, target, state and HTTP status', () => {
  for (const kind of ['invite', 'cancel', 'accept', 'decline', 'end']) {
    const account = ['accept', 'decline'].includes(kind) ? 998 : 999;
    const operation = parentLinkOperation(kind, kind === 'invite' ? null : linkId, { parentUsername: parent.username }, account, id);
    const result = kind === 'accept' || kind === 'end' ? { link: link(kind === 'accept' ? 'parent' : 'teen', kind === 'accept' ? 'active' : 'ended') }
      : { invitation: invitation(kind === 'decline' ? 'parent' : 'teen', { invite: 'invited', cancel: 'cancelled', decline: 'declined' }[kind]) };
    const status = kind === 'invite' ? 201 : 200;
    assert(parentLinkReceipt({ ok: true, operationId: id, ...result }, operation, status), kind);
    assert(parentLinkReceipt({ ok: true, operation: { operationId: id, kind, status, result } }, operation, 200, true), kind);
    assert(!parentLinkReceipt({ ok: true, operation: { operationId: id, kind: 'wrong', status, result } }, operation, 200, true));
    assert(!parentLinkReceipt({ ok: true, operationId: linkId, ...result }, operation, status));
  }
});
test('normal invitation is durably saved before exactly one write; no local confirmation means no write', async () => {
  const h = harness(); await h.controller.start();
  await h.controller.submit('invite', null, { parentUsername: parent.username }); assert.equal(h.state.writes, 0);
  await Promise.all([invite(h.controller), invite(h.controller)]);
  assert.equal(h.state.writes, 1); assert.equal(h.store.get(999, key), null);
  assert.equal(h.controller.state().snapshot.asTeen.invitation.invitationId, linkId);
  assert.equal(h.changes(), 1);
});
test('known refusal is generic, rereads state and retires the operation; conflicts remain unknown', async () => {
  const h = harness({ post: async () => { throw failure(422, 'parent_unavailable'); } });
  await h.controller.start(); await invite(h.controller);
  assert.equal(h.store.get(999, key), null); assert.match(h.controller.state().notice, /can't send/);
  assert.equal(h.calls.filter(row => row[1] === root).length, 2);
  assert.equal(parentLinkRefusal(failure(503, 'parent_unavailable')), null);
  assert.equal(parentLinkRefusal(failure(409, 'idempotency_conflict')), null);
});
test('lost committed answer recovers by GET, never resends and displays latest state, not historical receipt', async () => {
  const h = harness({ post: async ({ state, store }) => {
    assert.equal(store.get(999, key).id, id);
    state.operation = { operationId: id, kind: 'invite', status: 201, result: { invitation: invitation() } };
    // Parent already declined: current GET must replace historical invited receipt.
    throw Error('Lost reply');
  } });
  await h.controller.start(); await invite(h.controller);
  assert.equal(h.state.writes, 1); assert.equal(h.controller.state().snapshot.asTeen.invitation, null);
  assert.equal(h.store.get(999, key), null);
  assert(h.calls.some(row => row[1] === `${root}/operations/${id}`));
});
test('missing operation checks root and unlocks only explicit same-request retry; reload never sends', async () => {
  let attempts = 0;
  const h = harness({ post: async () => { attempts++; throw Error('Timeout'); } });
  await h.controller.start(); await invite(h.controller);
  assert.equal(attempts, 1); assert.equal(h.controller.state().retryAllowed, true);
  const saved = structuredClone(h.store.get(999, key));
  h.controller.stop();
  const next = harness({ store: h.store, post: async () => { throw Error('Timeout again'); } });
  await next.controller.start(); assert.equal(next.state.writes, 0);
  await next.controller.retry(); assert.equal(next.state.writes, 1);
  assert.deepEqual(next.calls.find(row => row[0] === 'post').slice(1, 3), [parentLinkPath(saved), saved.body]);
  assert.equal(next.calls.find(row => row[0] === 'post')[3].headers['Idempotency-Key'], saved.id);
  assert.equal(next.calls.filter(row => row[1].includes('/operations/')).length, 3);
});
test('no status, mismatched receipt, unavailable snapshot or changed state cannot enable retry', async () => {
  for (const mode of ['status', 'receipt', 'snapshot', 'changed']) {
    const h = harness({ post: async ({ state }) => {
      if (mode === 'status') state.statusFailure = failure(503, 'parent_link_unavailable');
      if (mode === 'receipt') state.operation = { operationId: linkId, kind: 'invite', status: 201, result: { invitation: invitation() } };
      if (mode === 'snapshot') state.readFailure = failure(503, 'parent_link_unavailable');
      if (mode === 'changed') { state.data.asTeen.invitation = invitation(); state.data.asTeen.eligibility.canInvite = false; }
      throw Error('Timeout');
    } });
    await h.controller.start(); await invite(h.controller); await h.controller.retry();
    assert.equal(h.state.writes, 1, mode); assert.equal(h.controller.state().retryAllowed, false, mode);
    assert(h.store.get(999, key), mode);
  }
});
test('storage flush failure never dispatches; invalid saved operation is not replayed or discarded', async () => {
  const h = harness(); h.store.flush = async () => false;
  await h.controller.start(); await invite(h.controller); assert.equal(h.state.writes, 0); assert(h.store.get(999, key));
  h.store.put(999, key, { v: 99, id }, 'mutation');
  const next = harness({ store: h.store }); await next.controller.start();
  assert.equal(next.calls.length, 0); assert.equal(next.state.writes, 0); assert.equal(next.store.get(999, key).v, 99);
});
test('checkpoint retirement failure blocks a second action and recovers the same receipt later', async () => {
  const h = harness(); const remove = h.store.removeAndFlush; h.store.removeAndFlush = async () => false;
  await h.controller.start(); await invite(h.controller); await invite(h.controller);
  assert.equal(h.state.writes, 1); assert(h.controller.state().pending);
  h.store.removeAndFlush = remove; await h.controller.refresh();
  assert.equal(h.store.get(999, key), null); assert.equal(h.state.writes, 1);
});
test('account boundary or unmount aborts reads and ignores late mutation replies without removing recovery', async () => {
  let resolve, owned = true;
  const h = harness({ owns: () => owned, post: () => new Promise(r => { resolve = r; }) });
  await h.controller.start(); const pending = invite(h.controller);
  await new Promise(r => setImmediate(r)); assert.equal(h.state.writes, 1);
  owned = false; h.controller.stop();
  resolve({ status: 201, data: { ok: true, operationId: id, invitation: invitation() } }); await pending;
  assert.equal(h.changes(), 0); assert(h.store.get(999, key)); assert.equal(h.controller.state().snapshot, null);
  assert(h.calls.find(row => row[0] === 'post')[3].signal.aborted);
});
test('read failure clears previously visible private relationships', async () => {
  const h = harness({ role: 'parent' }); await h.controller.start(); assert(h.controller.state().snapshot.asParent.invitations.length);
  h.state.readFailure = failure(403, 'parent_not_eligible'); await h.controller.refresh();
  assert.equal(h.controller.state().snapshot, null); assert.equal(h.state.writes, 0);
});
test('region fallback is server checked and exact declared value follows the invite', async () => {
  const h = harness(); h.state.data.asTeen.eligibility = { canInvite: false, reasons: ['region_required'], region: null };
  await h.controller.start(); await invite(h.controller); assert.equal(h.state.writes, 0);
  h.state.data.asTeen.eligibility = { canInvite: true, reasons: [], region: 'US-TX' };
  await h.controller.refresh('TX'); await invite(h.controller);
  assert.equal(h.calls.find(row => row[0] === 'post')[2].region, 'TX');
  assert.equal(h.calls.filter(row => row[1] === root)[1][2].params.region, 'TX');
});
test('capacity and role guard prevent wrong-side actions without calling the API', async () => {
  const h = harness({ role: 'parent' }); h.state.data.asParent.capacity.active = 5;
  await h.controller.start();
  for (const kind of ['accept', 'cancel', 'invite', 'end']) await h.controller.submit(kind, linkId, { confirm: true });
  assert.equal(h.state.writes, 0);
});
