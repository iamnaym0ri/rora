// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
import { beforeEach, afterEach, test, expect, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import sharp from 'sharp';

const h = vi.hoisted(() => ({ state: {}, db: {} }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: h.db }));
vi.mock('../shared/db.js', () => ({ supabase: h.db }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('../roraArch/models/messagingModel.js', () => ({ getThreadForUser: async (userId, threadId) => {
  h.state.permissions.push([userId, threadId]);
  if (h.state.revokeDuringBody && h.state.permissions.length > 1) return null;
  if (h.state.memberError) throw new Error('isolated authority offline');
  return h.state.member ? { thread: { id: threadId, kind: 'dm', participants: [{ userId }, { userId: 70009 }] } } : null;
} }));
vi.mock('../roraArch/models/blockModel.js', () => ({ isBlocked: async () => {
  if (h.state.blockError) throw new Error('isolated block read offline');
  return h.state.blocked;
} }));
vi.mock('../shared/schemaCapabilities.js', () => ({
  columnAvailable: async () => h.state.admissionReady, tableAvailable: async () => h.state.admissionReady,
}));

import { authorizeMainMessageUpload, stageMainMessageAttachment, getMainMessageAttachmentStatus, resolveMainMessageAttachments } from '../roraArch/services/mainMessageAttachments.js';
import { createMessageUploadTransport } from '../middlewares/messageUploadTransport.js';
import { mapUploadError } from '../middlewares/multer.js';
import { sendMessageSchema, sendStagedMessageSchema } from '../roraArch/schemas/sendMessageSchema.js';
import { validate } from '../middlewares/validate.js';
// PS-SAFE-API-011: the staged send line carries the real pre-delivery text gate and its receipt probe (over this test's db double).
import { screenTextBeforeWrite, clientOperationReceipt } from '../middlewares/textScreeningGate.js';
import { requestOperation, operationReceipt } from '../roraArch/reliability/operationIdentity.js';
import { structuralVideo } from './helpers/messageAttachmentFixtures.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const thread = '12001', actor = 70001, operationId = '3da65e8a-5b21-4cb3-8449-1dd68edb3b6d';
const operation = { id: operationId, kind: 'main_message', userId: actor };
const bytes = () => structuralVideo(64);
const source = (buffer = bytes(), overrides = {}) => ({ name: 'Original café clip.mp4', type: 'video/mp4', size: buffer.length, sha256: sha(buffer), ...overrides });
const url = (slot = 0, id = operationId, target = thread) => `/messages/threads/${target}/uploads/${id}/${slot}`;
const receipt = (slot = 0, descriptor = source()) => ({ slot, source: descriptor });

beforeEach(() => {
  h.state = { stages: new Map(), objects: new Map(), writes: [], reads: [], permissions: [], member: true, blocked: false,
    hidden: false, accountError: false, memberError: false, blockError: false, admissionReady: true,
    committed: null, cancelled: false, failFinish: false, failRead: false, failReceipt: false, loseUpload: false };
  h.db.from = table => {
    const conditions = [];
    const q = {
      select: () => q,
      eq: (key, value) => { conditions.push(row => row[key] === value); return q; },
      in: (key, values) => { conditions.push(row => values.includes(row[key])); return q; },
      maybeSingle: () => { q.single = true; return q; },
      then: (resolve, reject) => {
        h.state.reads.push(table);
        let data;
        if (table === 'media_upload_stages') data = [...h.state.stages.values()];
        else if (table === 'client_operation_receipts') data = h.state.committed ? [h.state.committed] : [];
        else if (table === 'client_operation_tombstones') data = h.state.cancelled ? [{ user_id: actor, kind: 'main_message', operation_id: operationId }] : [];
        else throw new Error(`unexpected table ${table}`);
        data = data.filter(row => conditions.every(matches => matches(row))).map(row => ({ ...row }));
        return Promise.resolve({ data: q.single ? data[0] || null : data,
          error: (table === 'media_upload_stages' && h.state.failRead) || (table === 'client_operation_receipts' && h.state.failReceipt) ? new Error('isolated read failure') : null }).then(resolve, reject);
      },
    };
    return q;
  };
  h.db.rpc = async (name, a) => {
    if (name === 'account_is_hidden') return { data: h.state.hidden, error: h.state.accountError ? new Error('unavailable') : null };
    h.state.writes.push(name);
    if (name === 'reserve_media_upload_v1') {
      const old = h.state.stages.get(a.p_request_key);
      const wanted = { request_key: a.p_request_key, owner_user_id: a.p_owner, bucket: a.p_bucket, authority: a.p_authority,
        intended_audience: a.p_audience, intended_use: a.p_intent, sha256: a.p_sha256, size_bytes: a.p_size, mime_type: a.p_mime };
      if (old && Object.entries(wanted).some(([key, value]) => old[key] !== value)) return { error: new Error('media_upload_key_conflict') };
      if (old && (['cleaned', 'cleanup'].includes(old.status) || (old.status !== 'published' && Date.parse(old.expires_at) <= Date.now()))) return { error: new Error('media_upload_expired') };
      if (!old) h.state.stages.set(a.p_request_key, { ...wanted, id: randomUUID(), object_id: randomUUID(), object_key: a.p_key,
        status: 'reserved', expires_at: new Date(Date.now() + 86400000).toISOString() });
      return { data: { ...h.state.stages.get(a.p_request_key) } };
    }
    if (name === 'finish_media_upload_v1') {
      if (h.state.failFinish) return { error: new Error('isolated completion response lost') };
      const row = [...h.state.stages.values()].find(row => row.id === a.p_id);
      expect(h.state.objects.get(row.object_key)?.length).toBe(row.size_bytes);
      row.status = 'stored'; return { data: row };
    }
    throw new Error(`unexpected RPC ${name}`);
  };
  h.db.storage = {
    getBucket: async () => ({ data: { public: false } }),
    from: () => ({
      upload: async (key, data, options) => {
        h.state.writes.push('upload'); expect(options.upsert).toBe(false);
        if (h.state.objects.has(key)) return { error: new Error('exists') };
        h.state.objects.set(key, Buffer.from(data));
        return { error: h.state.loseUpload ? new Error('isolated response lost') : null };
      },
      download: async key => ({ data: new Blob([h.state.objects.get(key)]) }),
    }),
  };
});
afterEach(() => vi.unstubAllEnvs());

function app() {
  const router = express(), transport = createMessageUploadTransport();
  router.use(express.json());
  const requireAuth = (req, res, next) => {
    if (req.get('x-actor') === 'none') return res.status(401).json({ code: 'unauthenticated' });
    req.user = { id: Number(req.get('x-actor') || actor) }; next();
  };
  const rateLimit = () => (req, res, next) => req.get('x-rate') === 'denied' ? res.status(429).end() : next();
  // Execute the exact three production registrations, with isolated auth/rate
  // boundaries and the actual parser/handlers. No production router boot.
  const lines = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8').split('\n')
    .filter(line => line.startsWith("router.post('/messages/threads/:threadId/uploads/") || line.startsWith("router.post('/messages/send-staged'"));
  expect(lines).toHaveLength(3);
  const messaging = { sendMessage: (req, res) => res.status(201).json({ validatedCommit: req.body }) };
  new Function('router', 'requireAuth', 'rateLimit', 'authorizeMainMessageUpload', 'messageUploadTransport', 'stageMainMessageAttachment', 'getMainMessageAttachmentStatus', 'validate', 'sendStagedMessageSchema', 'messaging', 'screenTextBeforeWrite', 'clientOperationReceipt', lines.join('\n'))
    (router, requireAuth, rateLimit, authorizeMainMessageUpload, transport, stageMainMessageAttachment, getMainMessageAttachmentStatus, validate, sendStagedMessageSchema, messaging, screenTextBeforeWrite, clientOperationReceipt);
  router.use((err, _req, res, _next) => { const mapped = mapUploadError(err); res.status(mapped?.status || 500).json(mapped?.body || { code: 'isolated_unexpected_error' }); });
  return router;
}
async function upload({ slot = 0, descriptor = source(), buffer = bytes(), mime = 'video/mp4', path = url(slot), headers = {} } = {}) {
  return request(app()).post(path).set(headers).field('source', JSON.stringify(descriptor))
    .attach('attachment', buffer, { filename: 'transport filename.mp4', contentType: mime });
}
const status = (descriptor = source(), path = url(), headers = {}) => request(app()).post(`${path}/status`).set(headers).send({ source: descriptor });
const resolve = (attachments = [receipt()], overrides = {}) => resolveMainMessageAttachments({ userId: actor, threadId: thread, operation, attachments, ...overrides });

test('registered HTTP route stages original filename privately; status is safe and reconstructs a lost response', async () => {
  const staged = await upload();
  expect(staged.status).toBe(201); expect(staged.body).toMatchObject({ state: 'stored', attachment: receipt() });
  expect(JSON.stringify(staged.body)).not.toMatch(/object_key|storageBucket|\/media\//);
  const row = [...h.state.stages.values()][0];
  expect(row).toMatchObject({ owner_user_id: actor, authority: 'owned', intended_audience: 'owner', status: 'stored', sha256: sha(bytes()) });
  expect(row.intended_use.length).toBeLessThan(300);
  expect(row.object_key).toMatch(new RegExp(`^main/messages/${thread}/${actor}/staged-v1/${operationId}/`));
  const writes = [...h.state.writes];
  const recovered = await status();
  expect(recovered.status).toBe(200); expect(recovered.body).toEqual(staged.body);
  expect(recovered.headers['cache-control']).toBe('no-store'); expect(h.state.writes).toEqual(writes);
  expect(h.state.permissions.length).toBe(3); // two stage checks + status
});

test.each([
  ['none', {}, 401], [String(actor), { member: false }, 403], [String(actor), { blocked: true }, 403],
  [String(actor), { hidden: true }, 403], [String(actor), { accountError: true }, 403],
  [String(actor), { blockError: true }, 503], [String(actor), { memberError: true }, 503],
  [String(actor), { failReceipt: true }, 503],
])('authority failure before multipart decoding: actor %s state %j', async (user, state, code) => {
  Object.assign(h.state, state);
  const result = await request(app()).post(url()).set('x-actor', user).set('Content-Type', 'multipart/form-data; boundary=broken').send('not multipart');
  expect(result.status).toBe(code); expect(h.state.writes).toEqual([]);
});

test('existing rate boundary refuses before storage', async () => {
  expect((await upload({ headers: { 'x-rate': 'denied' } })).status).toBe(429);
  expect(h.state.writes).toEqual([]);
});

test('permission is checked again after the multipart body; revoked membership never reaches storage', async () => {
  h.state.revokeDuringBody = true;
  expect((await upload()).status).toBe(403); expect(h.state.permissions).toHaveLength(2);
  expect(h.state.writes).toEqual([]);
});

test('only one file may be staged in a request, and a text-only upload is refused', async () => {
  const doubled = await request(app()).post(url()).field('source', JSON.stringify(source()))
    .attach('attachment', bytes(), { filename: 'one.mp4', contentType: 'video/mp4' })
    .attach('attachment', bytes(), { filename: 'two.mp4', contentType: 'video/mp4' });
  expect(doubled.status).toBe(400);
  const empty = await request(app()).post(url()).field('source', JSON.stringify(source()));
  expect(empty.status).toBe(400); expect(h.state.writes).toEqual([]);
});

test.each([url(5), url(-1), url('00'), url(0, 'not-a-uuid'), url(0, operationId, 'unbound-target')])('rejects malformed identity %s', async path => {
  expect((await upload({ path })).status).toBe(400); expect(h.state.writes).toEqual([]);
});

test('cancellation and committed operations cannot start more file uploads', async () => {
  h.state.cancelled = true;
  expect((await upload()).body.code).toBe('operation_cancelled'); expect(h.state.writes).toEqual([]);
  h.state.cancelled = false;
  h.state.committed = { user_id: actor, kind: 'main_message', operation_id: operationId, result_id: 60001, created_at: new Date().toISOString() };
  expect((await upload()).body).toEqual({ code: 'operation_already_committed', committed: true });
  expect((await status()).body).toEqual({ code: 'operation_already_committed', committed: true });
  expect(h.state.writes).toEqual([]);
});

test.each([
  { size: 50000001 }, { size: 0 }, { sha256: 'bad' }, { name: '../path.mp4' }, { name: 'a\n.mp4' },
  { name: 'x'.repeat(256) }, { type: 'application/pdf' }, { url: 'https://untrusted.test/object' },
])('rejects invalid source descriptor %j before writes', async overrides => {
  const result = await upload({ descriptor: source(bytes(), overrides) });
  expect(result.status).toBe(400); expect(h.state.writes).toEqual([]);
});

test('source digest, actual byte count and MIME must agree before processing/storage', async () => {
  for (const overrides of [{ sha256: 'a'.repeat(64) }, { size: 65 }, { type: 'image/png' }]) {
    expect((await upload({ descriptor: source(bytes(), overrides) })).body.code).toBe('invalid_media_bytes');
  }
  const bad = Buffer.from('not a video');
  expect((await upload({ buffer: bad, descriptor: source(bad) })).body.code).toBe('invalid_media_bytes');
  expect(h.state.writes).toEqual([]);
});

test('missing media hold schema refuses before any storage write', async () => {
  h.state.admissionReady = false;
  expect((await upload()).body.code).toBe('media_uploads_paused'); expect(h.state.writes).toEqual([]);
});

test('a retry reuses the stored object; changed name or bytes cannot allocate a second stage for the same slot', async () => {
  expect((await upload()).status).toBe(201);
  expect((await upload()).status).toBe(201);
  expect(h.state.objects.size).toBe(1);
  expect(h.state.writes.filter(value => value === 'upload')).toHaveLength(1);
  for (const options of [{ descriptor: source(bytes(), { name: 'different.mp4' }) },
    { descriptor: source(structuralVideo(65)), buffer: structuralVideo(65) }]) {
    expect((await upload(options)).body.code).toBe('media_upload_key_conflict');
  }
  expect(h.state.stages.size).toBe(1); expect(h.state.objects.size).toBe(1);
});

test('reserved stage after uncertain storage completion remains pending until exact upload retry', async () => {
  h.state.loseUpload = true; h.state.failFinish = true;
  expect((await upload()).status).toBe(503); expect(h.state.objects.size).toBe(1);
  const writes = [...h.state.writes];
  expect((await status()).body).toEqual({ state: 'reserved' }); expect(h.state.writes).toEqual(writes);
  await expect(resolve()).rejects.toMatchObject({ code: 'media_upload_transient' });
  h.state.failFinish = false;
  expect((await upload()).status).toBe(201); expect(h.state.objects.size).toBe(1);
  expect((await status()).body.state).toBe('stored');
});

test('absent or unreadable stage never pretends to be stored; stage reads never perform recovery writes', async () => {
  expect((await status()).body).toEqual({ state: 'absent' });
  h.state.failRead = true;
  expect((await status()).status).toBe(503); expect(h.state.writes).toEqual([]);
});

test('source mismatch, expired and cleanup stages are distinguished from absent stages', async () => {
  await upload();
  expect((await status(source(bytes(), { name: 'different.mp4' }))).body.code).toBe('media_upload_key_conflict');
  const row = [...h.state.stages.values()][0]; row.expires_at = new Date(0).toISOString();
  expect((await status()).body.code).toBe('media_upload_expired');
  await expect(resolve()).rejects.toMatchObject({ code: 'media_upload_expired' });
  row.expires_at = new Date(Date.now() + 100000).toISOString(); row.status = 'cleanup';
  expect((await status()).body.code).toBe('media_upload_expired');
});

test('three stored files resolve in selected order to authorized objects and original names without uploads', async () => {
  const attachments = [];
  for (let slot = 0; slot < 3; slot++) {
    const descriptor = source(bytes(), { name: `Original ${slot}.mp4` });
    expect((await upload({ slot, descriptor })).status).toBe(201); attachments.push(receipt(slot, descriptor));
  }
  const writes = [...h.state.writes];
  const result = await resolve(attachments.reverse());
  expect(result.attachments.map(item => item.name)).toEqual(['Original 2.mp4', 'Original 1.mp4', 'Original 0.mp4']);
  expect(result.objects).toHaveLength(3);
  for (const object of result.objects) expect(object).toMatchObject({ sha256: sha(bytes()), mime: 'video/mp4', class: 'video', bytes: 64 });
  expect(result.attachments.every(item => /\/media\/owned\//.test(item.url))).toBe(true);
  expect(h.state.writes).toEqual(writes);
});

// MAIN-B5 C5-11.6 (owner decision 2026-10-18): five files per message, in the
// order the sender chose; slot 4 stages and slot 5 does not.
test('B5: five stored files resolve in the chosen order; the sixth slot is refused', async () => {
  const attachments = [];
  for (let slot = 0; slot < 5; slot++) {
    const descriptor = source(bytes(), { name: `Original ${slot}.mp4` });
    expect((await upload({ slot, descriptor })).status).toBe(201); attachments.push(receipt(slot, descriptor));
  }
  expect((await upload({ slot: 5 })).status).toBe(400);
  const chosen = [3, 0, 4, 1, 2].map(slot => attachments[slot]);
  const result = await resolve(chosen);
  expect(result.attachments.map(item => item.name)).toEqual(['Original 3.mp4', 'Original 0.mp4', 'Original 4.mp4', 'Original 1.mp4', 'Original 2.mp4']);
  expect(result.objects).toHaveLength(5);
  expect(sendStagedMessageSchema.safeParse({ threadId: thread, text: '', stagedAttachments: chosen }).success).toBe(true);
});

test('staged descriptors cannot escape account, target, operation or slot; forged URLs are rejected', async () => {
  await upload();
  for (const overrides of [{ threadId: '12002' }, { userId: actor + 1, operation: { ...operation, userId: actor + 1 } },
    { operation: { ...operation, id: '203a115b-e872-4500-a282-d349da870d6c' } }, { operation: null }]) {
    await expect(resolve(undefined, overrides)).rejects.toBeTruthy();
  }
  await expect(resolve([receipt(1)])).rejects.toBeTruthy();
  await expect(resolve([{ ...receipt(), url: 'https://untrusted.test/object' }])).rejects.toBeTruthy();
  expect((await status(source(), url(), { 'x-actor': String(actor + 1) })).body).toEqual({ state: 'absent' });
});

test('count/duplicate/size caps reject before registry access; schema preserves validated JSON commit descriptors', async () => {
  const body = { threadId: thread, text: '', stagedAttachments: [receipt()] };
  expect(sendStagedMessageSchema.parse(body)).toEqual(body);
  for (const items of [[], [receipt(), receipt()], [0, 1, 2, 3, 4, 5].map(slot => receipt(slot)), [receipt(5)],
    [receipt(0, source(bytes(), { size: 50000001 }))]]) {
    expect(sendStagedMessageSchema.safeParse({ ...body, stagedAttachments: items }).success).toBe(false);
    await expect(resolve(items)).rejects.toMatchObject({ code: 'attachment_unavailable' });
  }
  expect(h.state.reads).toEqual([]);
});

test('dedicated commit route requires staged data and preserves it; legacy schema remains separate', async () => {
  const body = { threadId: thread, text: 'isolated text', stagedAttachments: [receipt()] };
  const committed = await request(app()).post('/messages/send-staged').send(body);
  expect(committed.status).toBe(201); expect(committed.body.validatedCommit).toEqual(body);
  expect((await request(app()).post('/messages/send-staged').send({ threadId: thread, text: 'text only' })).status).toBe(400);
  expect((await request(app()).post('/messages/send-staged').set('x-actor', 'none').send(body)).status).toBe(401);
  expect((await request(app()).post('/messages/send-staged').set('x-rate', 'denied').send(body)).status).toBe(429);
  expect(sendMessageSchema.parse(body)).toEqual({ threadId: thread, text: body.text });
  expect(h.state.writes).toEqual([]);
});

test('published or corrupted metadata is not another send entitlement', async () => {
  await upload();
  const row = [...h.state.stages.values()][0]; row.status = 'published'; row.expires_at = new Date(0).toISOString();
  expect((await status()).body).toEqual({ state: 'published', reconciliationRequired: true });
  await expect(resolve()).rejects.toMatchObject({ reason: 'attachment_status_required' });
  row.status = 'stored'; row.expires_at = new Date(Date.now() + 100000).toISOString();
  row.intended_audience = 'public';
  await expect(resolve()).rejects.toMatchObject({ code: 'media_upload_key_conflict' });
});

test('normalized image digest, bytes and animation class survive status/commit without rereading full images', async () => {
  const buffer = await sharp(Buffer.from([255, 0, 0, 0, 255, 0]), { raw: { width: 1, height: 2, channels: 3, pageHeight: 1 } }).gif({ delay: [100, 200], loop: 0 }).toBuffer();
  const descriptor = source(buffer, { name: 'Original animation.gif', type: 'image/gif' });
  const staged = await upload({ buffer, descriptor, mime: 'image/gif' }); expect(staged.status).toBe(201);
  const result = await resolve([receipt(0, descriptor)]);
  const stored = [...h.state.objects.values()][0];
  expect(result.objects[0]).toMatchObject({ class: 'animated_image', bytes: stored.length, sha256: sha(stored), mime: 'image/gif' });
  expect(result.attachments[0].name).toBe(descriptor.name);
  expect((await status(descriptor)).body.attachment.source).toEqual(descriptor);
});

test('the existing durable operation hash binds exact staged descriptors, thread, text and order across retries', async () => {
  vi.stubEnv('RORA_VERIFIER_KEY_ACTIVE', 'b4fixture');
  vi.stubEnv('RORA_VERIFIER_KEY_B4FIXTURE', Buffer.alloc(32, 123).toString('base64'));
  const body = { threadId: thread, text: 'isolated draft', stagedAttachments: [receipt(), receipt(1)] };
  const make = value => requestOperation({ headers: { 'idempotency-key': operationId }, body: sendStagedMessageSchema.parse(value), params: {} }, actor, 'main_message');
  const original = await make(body);
  h.state.committed = { user_id: actor, kind: 'main_message', operation_id: operationId, result_id: 60001,
    request_hash: original.requestHash, created_at: new Date().toISOString() };
  expect((await operationReceipt(await make(structuredClone(body)))).result_id).toBe(60001);
  for (const change of [ { ...body, text: 'changed' }, { ...body, threadId: '12002' },
    { ...body, stagedAttachments: [...body.stagedAttachments].reverse() },
    { ...body, stagedAttachments: [receipt(0, source(bytes(), { name: 'renamed.mp4' })), receipt(1)] } ]) {
    await expect(operationReceipt(await make(change))).rejects.toMatchObject({ code: 'idempotency_conflict' });
  }
  expect(h.state.writes).toEqual([]);
});

// VERSE-B6, approved Main change "owner Q10 21 Oct": the byte inspector's
// refusal of a mislabeled image leaves the shared stage TYPED, so this route
// answers the definite permanent refusal instead of a retryable 503. Real
// transport, handler, stage, uploadBytes and inspector; nothing is reserved.
test('owner Q10: a mislabeled image is a typed 400 invalid_media_bytes (content_inspection), never a retry', async () => {
  const buffer = Buffer.from('isolated');
  const refused = await upload({ descriptor: source(buffer, { name: 'bad.png', type: 'image/png' }), buffer, mime: 'image/png' });
  expect(refused.status).toBe(400);
  expect(refused.body).toEqual({ code: 'invalid_media_bytes', message: expect.any(String), reason: 'content_inspection' });
  expect(refused.headers['retry-after']).toBeUndefined();
  expect(h.state.writes).toEqual([]); expect(h.state.stages.size).toBe(0);
  // Control: a genuine PNG of the same route stages normally.
  const png = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#335577' } }).png().toBuffer();
  const staged = await upload({ descriptor: source(png, { name: 'fine.png', type: 'image/png' }), buffer: png, mime: 'image/png' });
  expect(staged.status).toBe(201); expect(staged.body.state).toBe('stored');
});
