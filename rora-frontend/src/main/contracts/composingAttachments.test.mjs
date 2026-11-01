import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposingAttachments, composingAttachmentKey } from '../messages/lib/composingAttachments.js';
import { createMainAttachmentActions } from '../messages/lib/mainAttachmentActions.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
function harness() {
  let disk, flushOK = true, mode = '', seq = 0;
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, s) => { disk = s; }, flush: async () => flushOK } });
  const boundary = createSessionBoundary(); boundary.reset(999);
  const calls = [], stages = new Map();
  const http = { async post(path, body) {
    calls.push({ path, body }); assert.ok(store.get(999, composingAttachmentKey('fixture')), 'composing identity is durable before upload');
    if (mode === 'unknown') throw Object.assign(Error('fixture'), { response: { status: 404, data: {} } });
    if (path.endsWith('/status')) return { data: stages.get(path.slice(0, -7)) || { state: 'absent' } };
    if (mode === 'refused') throw Object.assign(Error('fixture'), { response: { status: 400, data: { code: 'file_too_large_to_check' } } });
    const source = JSON.parse(body.get('source')), slot = Number(path.split('/').at(-1));
    const result = { state: 'stored', attachment: { slot, source }, expiresAt: '2099-01-01T00:00:00Z' }; stages.set(path, result);
    if (mode === 'lost') throw Error('lost reply');
    return { data: result };
  } };
  const factory = () => createComposingAttachments({ store, boundary, http, uuid: () => id(++seq) });
  return { store, boundary, http, calls, factory, controller: factory(), mode: s => mode = s, flush: s => flushOK = s };
}
const file = n => new File([`benign shape ${n}`], `shape${n}.png`, { type: 'image/png' });
const target = { threadId: '2' };
test('pick uploads immediately, creates no message; edit/reorder uses original slots and freezes only at Send', async () => {
  const h = harness(), a = file(1), b = file(2);
  await h.controller.select(999, 'fixture', target, [a, b]);
  assert.equal(h.calls.filter(c => !c.path.endsWith('/status')).length, 2);
  assert.ok(h.calls.every(c => c.path.includes('/uploads/')));
  const composing = await h.controller.snapshot(999, 'fixture', target, [b, a]);
  assert.deepEqual(composing.refs.map(ref => ref.slot), [1, 0]);
  const actions = createMainAttachmentActions({ store: h.store, boundary: h.boundary, http: h.http, isReleased: () => true });
  const { row } = await actions.prepareAttachments(999, 'send', { threadId: '2', text: 'edited after pick', files: [b, a] }, composing);
  assert.equal(row.id, composing.id); assert.equal(row.snapshot.fields.text, 'edited after pick');
  assert.deepEqual(row.snapshot.fields.stagedAttachments, composing.refs);
  await h.controller.consumed(999, 'fixture', composing.id); assert.equal(h.store.get(999, composingAttachmentKey('fixture')), null);
});
test('removed slot is not reused for new bytes; exhausted slots roll the composing operation', async () => {
  const h = harness(); let first;
  for (let i = 0; i < 6; i++) {
    await h.controller.select(999, 'fixture', target, [file(i)]);
    const row = await h.controller.snapshot(999, 'fixture', target, [file(i)]);
    if (!i) first = row.id;
    assert.equal(row.refs[0].slot, i % 5);
    assert.equal(row.id === first, i < 5);
  }
});
test('lost upload reply then reload checks status and never repeats a stored upload', async () => {
  const h = harness(), a = file(1); h.mode('lost');
  await assert.rejects(h.controller.select(999, 'fixture', target, [a]));
  h.mode(''); const reloaded = h.factory(); await reloaded.select(999, 'fixture', target, [a]);
  assert.equal(h.calls.filter(c => !c.path.endsWith('/status')).length, 1);
});
test('bare 404, storage failure and account change never authorize an upload', async () => {
  const h = harness(); h.mode('unknown'); await assert.rejects(h.controller.select(999, 'fixture', target, [file(1)]));
  assert.equal(h.calls.length, 1); assert.ok(h.calls[0].path.endsWith('/status'));
  h.flush(false); await assert.rejects(h.controller.select(999, 'other', target, [file(2)])); assert.equal(h.calls.length, 1);
  h.boundary.reset(998); await assert.rejects(h.controller.select(999, 'fixture', target, [file(1)])); assert.equal(h.calls.length, 1);
});
test('definite refusal keeps draft identity, removes only rejected file and never auto-retries it', async () => {
  const h = harness(), a = file(1), removed = []; h.mode('refused');
  await h.controller.select(999, 'fixture', target, [a], (f, code) => removed.push([f, code]));
  await h.controller.select(999, 'fixture', target, [a], () => {});
  assert.deepEqual(removed, [[a, 'file_too_large_to_check']]);
  assert.equal(h.calls.filter(c => !c.path.endsWith('/status')).length, 1);
  await assert.rejects(h.controller.snapshot(999, 'fixture', target, [a]));
});
test('Look Into stages only its scoped native route and preserves instance identity', async () => {
  const h = harness(), target = { verseKey: 'aesthetic_club', verseId: 99, threadId: id(8) };
  await h.controller.select(999, 'fixture', target, [file(1)]);
  assert.ok(h.calls.every(c => c.path.includes('/look-into/aesthetic_club/threads/')));
  await assert.rejects(h.controller.snapshot(999, 'fixture', { ...target, verseId: 98 }, [file(1)]));
});

test('identical files occupy distinct immutable slots', async () => {
  const h = harness(), a = file(1);
  await h.controller.select(999, 'fixture', target, [a, a]);
  const row = await h.controller.snapshot(999, 'fixture', target, [a, a]);
  assert.deepEqual(row.refs.map(ref => ref.slot), [0, 1]);
  assert.equal(h.calls.filter(c => !c.path.endsWith('/status')).length, 2);
});
