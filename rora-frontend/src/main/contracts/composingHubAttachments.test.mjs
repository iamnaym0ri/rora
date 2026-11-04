import test from 'node:test';
import assert from 'node:assert/strict';
import { createComposingHubAttachments } from '../messages/lib/composingHubAttachments.js';
import { createReliableSendController } from '../../blocks/features/channel-hub/runtime/send/reliableSendController.js';
import { createRecoveryStore } from '../../platform/recoveryStore.js';
import { createSessionBoundary } from '../../platform/sessionBoundary.js';
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const target = { verseId: 99, roomId: 88, channelId: 77 }, scope = { accountId: 999, ...target };
const file = () => new File(['benign shape'], 'shape.png', { type: 'image/png' });
function harness() {
  let disk, durable = true, lost = false; const calls = [];
  const store = createRecoveryStore({ storage: { getItem: () => disk, setItem: (_, value) => disk = value, flush: async () => durable } });
  const boundary = createSessionBoundary(); boundary.reset(999);
  const receipt = action => ({ version: 1, actionKey: action.actionKey, messageId: id(3), target, status: 'created', replayed: false, retryable: false, createdAt: '2026-11-01T00:00:00Z' });
  const transport = {
    async stageAttachment(input) {
      calls.push({ stage: input }); assert.ok(disk, 'slot saved before stage');
      return { version: 1, actionKey: input.actionKey, stageId: id(2), target, ordinal: input.ordinal,
        status: 'verified', expiresAt: '2099-01-01T00:00:00Z', replayed: false,
        attachment: { name: input.file.name, mimeType: input.file.type, mediaClass: 'image', sizeBytes: input.file.size } };
    },
    async send(action) { calls.push({ send: action }); if (lost) throw Error('lost'); return receipt(action); },
    async readReceipt(action) { calls.push({ read: action }); return { state: 'committed', receipt: receipt(action) }; },
  };
  return { store, boundary, transport, calls, flush: value => durable = value, lost: value => lost = value,
    factory: () => createComposingHubAttachments({ store, boundary, transport, uuid: () => id(1) }) };
}

test('Look Into text-only Hub uses the durable action without inventing an attachment', async () => {
  const h = harness();
  await h.factory().send(999, 'text', target, { files: [], text: 'saved text' });
  assert.equal(h.calls.length, 1);
  assert.deepEqual(h.calls[0].send.attachments, []);
  assert.equal(h.store.get(999, 'draft-hub-media:text').action.body, 'saved text');
});

test('Look Into text-only Hub lost ACK survives restart and never sends again on unknown', async () => {
  const h = harness(); h.lost(true);
  h.transport.readReceipt = async () => ({ state: 'unknown', exactReplayAllowed: false });
  const send = () => h.factory().send(999, 'text', target, { files: [], text: 'saved text' });
  await assert.rejects(send()); await assert.rejects(send(), /not confirmed/);
  assert.equal(h.calls.filter(item => item.send).length, 1);
  assert.equal(h.store.get(999, 'draft-hub-media:text').action.body, 'saved text');
});
test('Look Into Hub stages at pick; Send edits text without uploading again', async () => {
  const h = harness(), composing = h.factory(), files = [file()];
  await composing.select(999, 'fixture', target, files); assert.equal(h.calls.length, 1);
  const receipt = await composing.send(999, 'fixture', target, { files, text: 'edited', replyToMessageId: null });
  assert.equal(receipt.actionKey, id(1)); assert.equal(h.calls.length, 2); assert.equal(h.calls[1].send.body, 'edited');
});
test('Look Into Hub lost commit reads saved action receipt on reload; never reuploads or resends', async () => {
  const h = harness(), files = [file()]; h.lost(true);
  await assert.rejects(h.factory().send(999, 'fixture', target, { files, text: 'saved' }));
  await h.factory().send(999, 'fixture', target, { files, text: 'saved' });
  assert.deepEqual(h.calls.map(call => Object.keys(call)[0]), ['stage', 'send', 'read']);
});

test('Look Into Hub unproven absence preserves the exact saved draft across repeated recovery without another send', async () => {
  const h = harness(), files = [file()]; h.lost(true);
  const send = () => h.factory().send(999, 'fixture', target, { files, text: 'saved' });
  await assert.rejects(send());
  const original = h.store.get(999, 'draft-hub-media:fixture').action;
  h.transport.readReceipt = async () => ({ state: 'unknown', reason: 'unproven_absence', exactReplayAllowed: false });
  for (let i = 0; i < 3; i++) await assert.rejects(send(), /not confirmed/);
  assert.equal(h.calls.filter(call => call.send).length, 1);
  assert.equal(h.calls.filter(call => call.stage).length, 1);
  assert.deepEqual(h.store.get(999, 'draft-hub-media:fixture').action, original);
});

for (const direct of [false, true]) test(`Look Into Hub terminal ${direct ? 'send' : 'status'} stops even a later absent answer`, async () => {
  const h = harness(), files = [file()]; let writes = 0, reads = 0;
  h.transport.send = async () => { writes++; throw Object.assign(Error('fixture'), { category: direct ? 'committed_unavailable' : 'network_ambiguous' }); };
  h.transport.readReceipt = async () => { reads++; return { state: 'committed_unavailable', exactReplayAllowed: false, reason: 'message_deleted' }; };
  const send = () => h.factory().send(999, 'fixture', target, { files, text: 'saved' });
  await assert.rejects(send());
  if (!direct) await assert.rejects(send(), /no longer available/);
  h.transport.readReceipt = () => assert.fail('terminal record cannot become absent');
  await assert.rejects(send(), /no longer available/);
  assert.equal(writes, 1); assert.equal(reads, direct ? 0 : 1);
  assert.equal(h.store.get(999, 'draft-hub-media:fixture').stopped, 'committed_unavailable');
  assert.equal(h.store.get(999, 'draft-hub-media:fixture').receipt, undefined);
});

test('a lost or acknowledged Hub send cannot consume a changed composer', async () => {
  for (const lost of [true, false]) {
    const h = harness(), files = [file()]; h.lost(lost);
    await h.factory().send(999, 'fixture', target, { files, text: 'saved' }).catch(() => {});
    const calls = h.calls.length;
    await assert.rejects(h.factory().send(999, 'fixture', target, { files: [new File(['different'], 'shape.png', { type: 'image/png' })], text: 'saved' }));
    await assert.rejects(h.factory().send(999, 'fixture', target, { files, text: 'edited later' }));
    assert.equal(h.calls.length, calls, 'no read, replacement or resend of changed draft');
    assert.ok(h.store.get(999, 'draft-hub-media:fixture').action, 'original action remains recoverable');
  }
});
test('native Hub persists pick identity and stage receipt; restart sends that stage without files', async () => {
  const h = harness(); let saved;
  const stageStore = { save: (_, value) => { saved = structuredClone(value); return true; }, load: () => saved,
    flush: () => h.store.flush(), remove: () => { saved = null; } };
  // Separate stage storage stands in for the real account-scoped journal.
  h.store.put(999, 'fixture', {}, 'draft');
  const make = () => createReliableSendController({ transport: h.transport, stageStore, uuidGenerator: () => id(1) });
  const first = make(); first.bindScope(scope, { canWrite: true }); await first.selectAttachments([file()]);
  assert.equal(saved.actionKey, id(1)); assert.ok(saved.items[0].source.sha256); assert.equal(h.calls.length, 1);
  const second = make(); second.bindScope(scope, { canWrite: true }); second.setDraftText('restored text'); await second.send();
  assert.equal(h.calls[1].send.actionKey, id(1)); assert.equal(h.calls[1].send.attachments[0].clientAttachmentId, id(2));
  assert.equal(h.calls.filter(call => call.stage).length, 1);
});
test('native Hub disk failure prevents stage dispatch', async () => {
  const h = harness(); h.flush(false);
  const controller = createReliableSendController({ transport: h.transport, stageStore: { save: () => true, load: () => null, flush: () => h.store.flush(), remove: () => {} } });
  controller.bindScope(scope, { canWrite: true }); await controller.selectAttachments([file()]); assert.equal(h.calls.length, 0);
});
