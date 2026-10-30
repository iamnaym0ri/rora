import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createParentControlsController } from './parentControlsController.js';
import { controlsSnapshot, controlsDraft, controlsPatch, controlsDirty, controlsOperation, controlsKey,
  recordedControls, validControlsOperation, validDailyLimit, usageSnapshot } from './parentControls.js';
import { parentControlLink as link, parentControlsData, parentUsageData } from '../../../tests/fixtures/parent-controls-data.mjs';
const id = '33333333-3333-4333-8333-333333333333';
const error = (status, code) => ({ response: { status, data: { code } } });
function harness({ role = 'parent', store: supplied, owns, emit } = {}) {
  const disk = new Map(), calls = [];
  const store = supplied || createRecoveryStore({ storage: { getItem: k => disk.get(k), setItem: (k, v) => disk.set(k, v), removeItem: k => disk.delete(k) } });
  const state = { data: parentControlsData(role), usage: parentUsageData(), record: null, writes: 0, applied: false, lost: '', readError: null, putError: null, statusError: null, usageError: false };
  const api = {
    async get(url) {
      calls.push(['get', url]);
      if (url.includes('/operations/')) {
        if (state.statusError) throw state.statusError;
        if (!state.record) throw error(404, 'parent_link_operation_not_found');
        return { status: 200, data: { ok: true, operation: structuredClone(state.record) } };
      }
      if (state.readError) throw state.readError;
      if (url.endsWith('/usage')) { if (state.usageError) throw error(503, 'parent_link_unavailable'); return { data: state.usage }; }
      return { data: structuredClone(state.data) };
    },
    async put(url, body, options) {
      calls.push(['put', url, structuredClone(body), options]); state.writes++;
      assert.equal(store.get(998, controlsKey(link.linkId)).id, options.headers['Idempotency-Key']);
      if (state.putError) throw state.putError;
      if (state.lost === 'before') throw Error('Transport lost');
      const replay = state.record?.operationId === options.headers['Idempotency-Key'];
      if (!replay) {
        if (body.revision !== state.data.controls.revision) throw error(409, 'parent_controls_changed');
        for (const [path, value] of Object.entries(body.controls)) state.data.controls.controls[path].lockedTo = value;
        if (Object.hasOwn(body, 'dailyLimitMinutes')) state.data.controls.dailyLimitMinutes = body.dailyLimitMinutes;
        state.data.controls.revision++;
        state.record = { operationId: options.headers['Idempotency-Key'], kind: 'controls_changed', status: 200,
          result: { controls: { link_id: link.linkId, teen_user_id: 999, revision: state.data.controls.revision,
            settings_locks: Object.fromEntries(Object.entries(state.data.controls.controls).filter(([, row]) => row.lockedTo !== null).map(([path, row]) => [path, row.lockedTo])), daily_limit_minutes: state.data.controls.dailyLimitMinutes } } };
      }
      if (state.lost === 'after-record') throw error(503, 'parent_link_unavailable');
      state.applied = true;
      for (const row of Object.values(state.data.controls.controls)) if (row.lockedTo !== null) row.effective = row.lockedTo;
      return { status: 200, data: { ok: true, operationId: id, controls: structuredClone(state.data.controls) } };
    },
  };
  let invalidations = 0, changes = 0;
  const controller = createParentControlsController({ account: role === 'parent' ? 998 : 999, link: { ...link, role }, api, store, owns, emit, newId: () => id,
    changed: () => changes++, invalidated: () => invalidations++ });
  return { controller, store, state, calls, invalidations: () => invalidations, changes: () => changes };
}
const edit = controller => { controller.edit('privacy.profileVisibility', 'public'); controller.edit('dailyLimitMinutes', 30); };

test('notice invalidation clears stale controls immediately, then preserves unsent draft over new revision', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  h.state.data.controls.revision = 2; h.state.data.controls.controls['privacy.showOnlineStatus'].lockedTo = false;
  h.controller.invalidate(); assert.equal(h.controller.state().snapshot, null);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(h.controller.state().snapshot.revision, 2); assert.equal(h.controller.state().draft.controls['privacy.profileVisibility'], 'public');
  assert.equal(h.controller.state().draft.controls['privacy.showOnlineStatus'], false);
  assert.equal(h.controller.state().draft.dailyLimitMinutes, 30);
  assert.equal(Object.hasOwn(controlsPatch(h.controller.state().snapshot, h.controller.state().draft).controls, 'privacy.showOnlineStatus'), false);
  assert.equal(h.state.writes, 0);
});

test('refresh reconciles a forbidden edited control without dropping an unrelated daily-limit edit', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  h.state.data.controls.controls['privacy.profileVisibility'].allowed = ['private'];
  await h.controller.refresh();
  assert.equal(h.controller.state().draft.controls['privacy.profileVisibility'], null);
  assert.equal(h.controller.state().draft.dailyLimitMinutes, 30);
  assert.match(h.controller.state().notice, /no longer available/);
});
test('flat .3 controls shape, typed values and role; missing/extra controls fail closed', () => {
  const data = parentControlsData(); const snapshot = controlsSnapshot(data, 'parent');
  assert.equal(Object.keys(snapshot.controls).length, 11); assert.deepEqual(snapshot.controls['minorMode.adultDiscovery'].allowed, [true, false]);
  assert.throws(() => controlsSnapshot(data, 'teen'));
  delete data.controls.controls['minorMode.adultDiscovery']; assert.throws(() => controlsSnapshot(data, 'parent'));
  assert.equal(validDailyLimit(null), true); assert.equal(validDailyLimit(1440), true);
  for (const value of [0, 14, 16, 1441, '30', NaN]) assert.equal(validDailyLimit(value), false);
});
test('patch sends changed fields, keeps false/null distinct and binds exact revision/account/link', () => {
  const snapshot = controlsSnapshot(parentControlsData(), 'parent'), draft = controlsDraft(snapshot);
  assert.equal(controlsDirty(snapshot, draft), false);
  draft.controls['minorMode.adultDiscovery'] = false; draft.dailyLimitMinutes = 15;
  const body = controlsPatch(snapshot, draft); assert.deepEqual(body.controls, { 'minorMode.adultDiscovery': false });
  const saved = controlsOperation(link, 998, body, id);
  assert(validControlsOperation(saved, link, 998)); assert(!validControlsOperation(saved, link, 999));
  assert(!validControlsOperation({ ...saved, body: { ...body, revision: -1 } }, link, 998));
  assert.throws(() => controlsOperation({ ...link, role: 'teen' }, 999, body, id));
});
test('normal save requires confirmation, flushes before one PUT, rereads current state', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  await h.controller.save(false); assert.equal(h.state.writes, 0);
  await Promise.all([h.controller.save(true), h.controller.save(true)]);
  assert.equal(h.state.writes, 1); assert(h.state.applied); assert.equal(h.store.get(998, controlsKey(link.linkId)), null);
  assert.equal(h.controller.state().snapshot.controls['privacy.profileVisibility'].effective, 'public'); assert.equal(h.changes(), 1);
});
test('503 after record is not called saved: explicit same-key retry reapplies before success', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller); h.state.lost = 'after-record';
  await h.controller.save(true);
  assert.equal(h.state.writes, 1); assert.equal(h.state.applied, false); assert(h.controller.state().pending); assert(h.controller.state().retryAllowed);
  assert.match(h.controller.state().notice, /application is not confirmed/);
  const first = h.calls.find(call => call[0] === 'put'); h.state.lost = ''; await h.controller.retry();
  const last = h.calls.filter(call => call[0] === 'put').at(-1);
  assert.deepEqual(last.slice(1, 3), first.slice(1, 3)); assert.equal(last[3].headers['Idempotency-Key'], id);
  assert(h.state.applied); assert.equal(h.state.data.controls.revision, 1); assert.equal(h.store.get(998, controlsKey(link.linkId)), null);
});
test('absent status waits for explicit original request retry; never sends during recovery mount', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller); h.state.lost = 'before'; await h.controller.save(true);
  assert.equal(h.state.writes, 1); h.controller.stop();
  const next = harness({ store: h.store }); await next.controller.start(); assert.equal(next.state.writes, 0);
  assert.equal(next.controller.state().draft.controls['privacy.profileVisibility'], 'public');
  await next.controller.retry(); assert.equal(next.state.writes, 1); assert.equal(next.state.data.controls.dailyLimitMinutes, 30);
});
test('stale revision refreshes saved values and preserves the draft for a new explicit review', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  h.state.data.controls.revision = 2; h.state.putError = error(409, 'parent_controls_changed');
  await h.controller.save(true); assert.equal(h.state.writes, 1);
  assert.equal(h.controller.state().snapshot.revision, 2); assert.equal(h.controller.state().draft.controls['privacy.profileVisibility'], 'public');
  assert.equal(h.store.get(998, controlsKey(link.linkId)), null); assert.match(h.controller.state().notice, /compare/);
});
test('pristine refresh follows saved controls; dirty refresh preserves user edits', async () => {
  const h = harness(); await h.controller.start();
  h.state.data.controls.controls['privacy.showOnlineStatus'].lockedTo = false; await h.controller.refresh();
  assert.equal(h.controller.state().draft.controls['privacy.showOnlineStatus'], false);
  edit(h.controller); h.state.data.controls.revision++; await h.controller.refresh();
  assert.equal(h.controller.state().draft.controls['privacy.profileVisibility'], 'public');
});

test('read failure hides private snapshots without erasing an unsent draft on retry', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  h.state.readError = error(503, 'parent_link_unavailable'); await h.controller.refresh();
  assert.equal(h.controller.state().snapshot, null); assert.equal(h.controller.state().usage, null);
  assert.equal(h.controller.state().draftDirty, true); assert.equal(h.state.writes, 0);
  h.state.readError = null; h.state.data.controls.revision++; await h.controller.refresh();
  assert.equal(h.controller.state().draft.controls['privacy.profileVisibility'], 'public');
  assert.equal(h.controller.state().draft.dailyLimitMinutes, 30); assert.equal(h.controller.state().snapshot.revision, 1);
  h.controller.discard(); assert.equal(h.controller.state().draftDirty, false);
});
test('operation envelope must match raw event kind, link, teen, revision and submitted values', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller); h.state.lost = 'after-record'; await h.controller.save(true);
  const saved = h.store.get(998, controlsKey(link.linkId));
  assert(recordedControls({ ok: true, operation: h.state.record }, saved));
  for (const mutate of [op => { op.kind = 'data_deleted'; }, op => { op.result.controls.link_id = id; }, op => { op.result.controls.teen_user_id = 997; }, op => { op.result.controls.revision = 5; }, op => { op.result.controls.settings_locks['privacy.profileVisibility'] = 'private'; }]) {
    const op = structuredClone(h.state.record); mutate(op); assert(!recordedControls({ ok: true, operation: op }, saved));
  }
});
test('unavailable or malformed status never enables replay; unknown pending is kept', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller); h.state.lost = 'before'; h.state.statusError = error(503, 'parent_link_unavailable');
  await h.controller.save(true); await h.controller.retry(); assert.equal(h.state.writes, 1);
  assert.equal(h.controller.state().snapshot, null); assert(h.controller.state().pending);
});
test('durability failure forbids dispatch; lifecycle pending blocks a controls write', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller); h.store.flush = async () => false;
  await h.controller.save(true); assert.equal(h.state.writes, 0); assert(h.store.get(998, controlsKey(link.linkId)));
  const b = harness(); await b.controller.start(); edit(b.controller); b.store.put(998, 'mutation:parent-link:lifecycle', { id }, 'mutation');
  await b.controller.save(true); assert.equal(b.state.writes, 0);
});
test('unconfirmed deletion prevents controls save and same-key retry without losing either request', async () => {
  const h = harness(); await h.controller.start(); edit(h.controller);
  const key = `mutation:parent-link:data:${link.linkId}`;
  h.store.put(998, key, { id }, 'mutation'); await h.controller.save(true); assert.equal(h.state.writes, 0);
  assert(h.store.get(998, key));
  const b = harness(); await b.controller.start(); edit(b.controller); b.state.lost = 'before'; await b.controller.save(true);
  b.store.put(998, key, { id }, 'mutation'); b.state.lost = ''; await b.controller.retry();
  assert.equal(b.state.writes, 1); assert(b.store.get(998, controlsKey(link.linkId))); assert(b.store.get(998, key));
});
test('teen is read-only and inaccessible link clears controls and usage immediately', async () => {
  const h = harness({ role: 'teen' }); await h.controller.start(); edit(h.controller); await h.controller.save(true); assert.equal(h.state.writes, 0);
  h.state.readError = error(409, 'parent_link_not_active'); await h.controller.refresh();
  assert.equal(h.controller.state().snapshot, null); assert.equal(h.controller.state().usage, null); assert.equal(h.invalidations(), 1);
});
test('account fence ignores a late read; no private snapshot remains after stop', async () => {
  let owned = true; const h = harness({ owns: () => owned });
  const p = h.controller.start(); owned = false; h.controller.stop(); await p;
  assert.equal(h.controller.state().snapshot, null); assert.equal(h.state.writes, 0);
});
test('usage unknown differs from zero; usage failure does not invent statistics or block valid controls', async () => {
  const data = usageSnapshot(parentUsageData()); assert.equal(data.days[0].seconds, null); assert.equal(data.days[1].seconds, 0);
  assert.throws(() => usageSnapshot({ ...parentUsageData(), days: [{ day: '2026-10-30', seconds: -1, complete: true }] }));
  const h = harness(); h.state.usageError = true; await h.controller.start(); assert(h.controller.state().snapshot); assert.equal(h.controller.state().usage, null);
});
