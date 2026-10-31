import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { mapChatRuntimeToStage, stageMessageSnippet } from '../stageAdapter.js';
import { createAttachmentAccessController } from '../send/attachmentAccessController.js';
const bytes = fs.readFileSync(new URL('../../../../../../tests/fixtures/platform-sweep-cs6-send-contract.json', import.meta.url));
assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'), 'f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c');
const { examples } = JSON.parse(bytes);
const attachment = { id: '00000000-0000-4000-8000-000000000001', mediaClass: 'image', mimeType: 'image/png', name: 'shape.png', access: { available: true } };
const base = { id: 1, createdAt: '2026-10-31T00:00:00.000Z', content: 'fixture caption', senderSubAccId: 998, displayName: 'Fixture', attachments: [attachment] };
const stage = rows => mapChatRuntimeToStage({ sourceKey: '1:2:3', status: 'ready', messages: rows }, { verseId: 1, roomId: 2, channelId: 3, actorSubaccountId: 998 });
for (const kind of ['checking', 'awaitingReview', 'released']) test(`${kind}: own content survives without raw provider state`, () => {
  const row = stage([{ ...base, ...examples[kind] }]).messages[0];
  assert.equal(row.safeText, base.content); assert.equal(row.attachment.attachmentId, attachment.id);
  assert.equal(row.mediaView.loadingOnError, kind !== 'released');
  assert.equal(row.mediaView.removed, false); assert.equal(row._moderation, undefined);
  assert.ok(!JSON.stringify(row).includes('adult_policy_violation'));
});
for (const kind of ['refused', 'refusedChildSafety']) test(`${kind}: strip removed body, bytes and reply; scrub current quotes`, () => {
  const rows = stage([{ ...base, ...examples[kind], replyToId: 10 }, { ...base, id: 2, replyToId: 1 }]).messages;
  const row = rows[0];
  assert.equal(row.safeText, undefined); assert.equal(row.attachment, undefined); assert.equal(row.attachments, undefined); assert.equal(row.replyTo, undefined);
  assert.equal(stageMessageSnippet(row), 'This message was removed.');
  assert.equal(rows[1].replyTo.snippet, 'This message was removed.');
  assert.equal(row.mediaView.guidelines, kind === 'refused');
});
test('private malformed reason and non-owner projections cannot add display authority', () => {
  const secret = 'private_fixture_reason';
  const row = { ...base, _moderation: { ...examples.refusedChildSafety._moderation, removalReasonCode: secret } };
  assert.ok(!JSON.stringify(stage([row])).includes(secret));
  assert.equal(stage([{ ...row, senderSubAccId: 997 }]).messages[0].mediaView, undefined);
  assert.equal(stage([{ ...base, ...examples.checking, attachments: [{ ...attachment, access: { available: false } }] }]).messages[0].attachment, undefined);
});
function deferred() { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; }
for (const status of [404, 403, 500]) test(`preview ${status}: only a missing byte object carries the bounded notReady hint`, async () => {
  const controller = createAttachmentAccessController({ verseId: 1, transport: { requestAccess: async () => ({ url: 'https://fixture.invalid/image' }) }, openUrl() {},
    loadImageBlob: async () => { throw Object.assign(Error('private reason'), { status }); }, createObjectUrl() {} });
  await controller.loadPreview('message', 'attachment');
  assert.deepEqual(controller.getPreviewState(), { attachment: { status: 'error', ...(status === 404 ? { notReady: true } : {}) } });
  controller.dispose();
});
test('row removal aborts access and rejects its late receipt; replacement access remains independent', async () => {
  const first = deferred(), second = deferred(), signals = [], opened = [];
  const controller = createAttachmentAccessController({ verseId: 1, transport: { requestAccess: (_args, options) => { signals.push(options.signal); return signals.length === 1 ? first.promise : second.promise; } }, openUrl: url => opened.push(url) });
  const one = controller.open('message', 'attachment'); controller.releasePreview('attachment');
  assert.equal(signals[0].aborted, true);
  const two = controller.open('message', 'attachment'); first.resolve({ url: 'https://fixture.invalid/stale' }); await one;
  assert.equal(controller.stateFor('attachment'), 'loading'); assert.deepEqual(opened, []);
  second.resolve({ url: 'https://fixture.invalid/current' }); await two;
  assert.deepEqual(opened, ['https://fixture.invalid/current']); controller.dispose();
});
test('removed preview revokes its local object URL and drops a late blob', async () => {
  const late = deferred(), revoked = []; let calls = 0;
  const controller = createAttachmentAccessController({ verseId: 1, transport: { requestAccess: async () => ({ url: 'https://fixture.invalid/image' }) }, openUrl() {},
    loadImageBlob: async () => ++calls === 1 ? {} : late.promise, createObjectUrl: () => 'blob:fixture', revokeObjectUrl: url => revoked.push(url) });
  await controller.loadPreview('message', 'attachment'); controller.releasePreview('attachment');
  assert.deepEqual(revoked, ['blob:fixture']);
  const pending = controller.loadPreview('message', 'attachment'); await Promise.resolve(); controller.releasePreview('attachment'); late.resolve({}); await pending;
  assert.deepEqual(controller.getPreviewState(), {}); controller.dispose();
});
