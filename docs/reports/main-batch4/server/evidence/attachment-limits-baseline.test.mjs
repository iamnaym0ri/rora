// Characterize the current independent limits, not the requested future 50 MB
// acceptance. Local HTTP fixtures and synthetic bytes; no credentials or network
// endpoint outside Supertest's loopback server. No message/store/worker dispatch.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { uploadChat, uploadReliableAttachment, mapUploadError } from '../../../../../backend-logic/middlewares/multer.js';
import { prepareUploadBytes } from '../../../../../backend-logic/shared/uploadBytes.js';
import { inspectAttachmentBytes } from '../../../../../backend-logic/verseArch/channelHub/attachments/attachmentInspection.js';
import { channelHubAttachmentStageReceiptSchema } from '../../../../../backend-logic/verseArch/channelHub/attachments/attachmentSchemas.js';
const require = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url));
const express = require('express'), request = require('supertest');
const TARGET = 50_000_000, OLD_HUB = 10 * 1024 * 1024;
const app = parser => {
  const a = express();
  a.post('/fixture', parser, (req, res) => res.json({ count: req.files?.length ?? (req.file ? 1 : 0) }));
  a.use((err, req, res, next) => { const m = mapUploadError(err); assert(m); res.status(m.status).json(m.body); });
  return a;
};
test('current Main parser refuses the requested 50,000,000-byte file', async () => {
  const r = await request(app(uploadChat.array('attachments', 3))).post('/fixture')
    .attach('attachments', Buffer.alloc(TARGET), { filename: 'synthetic.mp4', contentType: 'video/mp4' });
  assert.equal(r.status, 400); assert.equal(r.body.code, 'file_too_large');
});
test('current Channel Hub parser refuses 50,000,000 bytes', async () => {
  const r = await request(app(uploadReliableAttachment.single('attachment'))).post('/fixture')
    .attach('attachment', Buffer.alloc(TARGET), { filename: 'synthetic.pdf', contentType: 'application/pdf' });
  assert.equal(r.status, 400); assert.equal(r.body.code, 'file_too_large');
});
test('Channel Hub parser accepts exact 10 MiB and refuses the next byte', async () => {
  for (const [size, status] of [[OLD_HUB - 1, 200], [OLD_HUB, 200], [OLD_HUB + 1, 400]]) {
    const r = await request(app(uploadReliableAttachment.single('attachment'))).post('/fixture')
      .attach('attachment', Buffer.alloc(size), { filename: 'synthetic.pdf', contentType: 'application/pdf' });
    assert.equal(r.status, status); if (status === 400) assert.equal(r.body.code, 'file_too_large');
  }
});
test('Channel Hub independent byte inspector admits exact 10 MiB but refuses the target', () => {
  const pdf = Buffer.alloc(OLD_HUB, 32); pdf.write('%PDF-1.7'); pdf.write('%%EOF', pdf.length - 5);
  assert.equal(inspectAttachmentBytes({ buffer: pdf, claimedMimeType: 'application/pdf', displayName: 'Meeting notes.pdf' }).sizeBytes, OLD_HUB);
  assert.throws(() => inspectAttachmentBytes({ buffer: Buffer.alloc(TARGET), claimedMimeType: 'application/pdf', displayName: 'Meeting notes.pdf' }), { code: 'CHANNEL_HUB_ATTACHMENT_TOO_LARGE' });
});
test('shared byte preparation independently refuses 50 MB before decoding/staging', async () => {
  const file = { buffer: Buffer.alloc(TARGET), mimetype: 'video/mp4', originalname: 'synthetic.mp4' };
  await assert.rejects(prepareUploadBytes(file), { code: 'file_too_large', status: 400 });
});
test('Channel Hub receipt schema independently refuses a 50 MB stage result', () => {
  const receipt = { version: 1, stageId: '11111111-1111-4111-8111-111111111111',
    actionKey: '22222222-2222-4222-8222-222222222222', target: { verseId: 1, roomId: 2, channelId: 3 },
    ordinal: 0, attachment: { name: 'Meeting notes.pdf', mediaClass: 'document', mimeType: 'application/pdf', sizeBytes: OLD_HUB },
    status: 'verified', expiresAt: '2026-10-16T23:00:00Z', replayed: false };
  assert(channelHubAttachmentStageReceiptSchema.safeParse(receipt).success);
  receipt.attachment.sizeBytes = TARGET;
  assert.equal(channelHubAttachmentStageReceiptSchema.safeParse(receipt).success, false);
});
