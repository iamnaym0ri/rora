// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
import { beforeEach, test, expect, vi } from 'vitest';
import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';

const h = vi.hoisted(() => ({ state: {}, db: {} }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: h.db }));
vi.mock('../shared/db.js', () => ({ supabase: h.db }));
vi.mock('../shared/logger.js', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('../shared/schemaCapabilities.js', () => ({ columnAvailable: async () => h.state.ready, tableAvailable: async () => h.state.ready }));
// Only persistence boundaries are injected. The actor resolver, native access
// checks, router registrations, HTTP parser, byte preparation and stage service
// below execute from the candidate. No credentials or remote requests are used.
vi.mock('../verseArch/verseModel.js', () => ({
  fetchSubAccountUser: async (userId, key, verseId) => {
    h.state.resolves.push([userId, key, verseId]);
    if (h.state.revokeDuringBody && h.state.resolves.length > 1) return null;
    if (h.state.overrideSeat) return h.state.overrideSeat;
    return h.state.seats.find(row => row.user_id === userId && row.versetype === key && row.verse_id === verseId) || null;
  },
  fetchVerseById: async id => h.state.verses.find(row => row.verse_id === id) || null,
  isSubAccMemberOfThread: async ({ threadId, subAccId }) => h.state.members.some(row => row.thread_id === threadId && row.subaccount_id === subAccId),
}));
import { authorizeLookIntoMessageUpload, stageLookIntoMessageAttachment, getLookIntoMessageAttachmentStatus } from '../roraArch/services/lookIntoMessageAttachments.js';
import { assertLookIntoDmSendAllowed } from '../roraArch/services/lookIntoMessageAccess.js';
import { createMessageUploadTransport } from '../middlewares/messageUploadTransport.js';
import { mapUploadError } from '../middlewares/multer.js';
import { structuralVideo } from './helpers/messageAttachmentFixtures.mjs';

const actor = 70001, peer = 70002, seat = 80001, peerSeat = 80002, verse = 90001;
const thread = '12000000-0000-4000-8000-000000000001', batch = '13000000-0000-4000-8000-000000000001';
const key = 'aesthetic_club', sha = bytes => createHash('sha256').update(bytes).digest('hex');
const bytes = () => structuralVideo(64);
const source = (buffer = bytes(), changes = {}) => ({ name: 'Original café clip.mp4', type: 'video/mp4', size: buffer.length, sha256: sha(buffer), ...changes });
const path = ({ slot = 0, uploadId = batch, threadId = thread, verseKey = key, verseId = verse, status = false } = {}) =>
  `/messages/look-into/${verseKey}/threads/${threadId}/uploads/${uploadId}/${slot}${status ? '/status' : ''}${verseId == null ? '' : `?verseId=${verseId}`}`;

beforeEach(() => {
  h.state = { ready: true, hidden: false, accountError: false, stages: new Map(), objects: new Map(), writes: [], reads: [], resolves: [],
    verses: [{ verse_id: verse, status: 'active' }], threads: [{ id: thread, verse_type: key }],
    members: [{ thread_id: thread, subaccount_id: seat }, { thread_id: thread, subaccount_id: peerSeat }],
    seats: [{ id: seat, user_id: actor, verse_id: verse, versetype: key, deactivated_at: null },
      { id: peerSeat, user_id: peer, verse_id: verse, versetype: key, deactivated_at: null }], blocks: [] };
  h.db.from = table => {
    const filters = [], calls = [];
    const q = {
      select: (columns, options) => { calls.push(['select', columns, options]); q.counted = options?.count === 'exact'; return q; },
      eq: (field, value) => { calls.push(['eq', field, value]); filters.push(row => row[field] === value); return q; },
      neq: (field, value) => { calls.push(['neq', field, value]); filters.push(row => row[field] !== value); return q; },
      is: (field, value) => { filters.push(row => row[field] === value); return q; },
      in: (field, values) => { calls.push(['in', field, values]); filters.push(row => values.includes(row[field])); return q; },
      or: expression => {
        calls.push(['or', expression]);
        const match = expression.match(/^and\(user_id\.eq\.(\d+),blocked_user_id\.in\.\(([\d,]+)\)\),and\(blocked_user_id\.eq\.\1,user_id\.in\.\(\2\)\)$/);
        if (!match) throw new Error('Unexpected isolated block query');
        const user = Number(match[1]), peers = match[2].split(',').map(Number);
        filters.push(row => (row.user_id === user && peers.includes(row.blocked_user_id)) || (row.blocked_user_id === user && peers.includes(row.user_id)));
        return q;
      },
      limit: n => { q.cap = n; return q; }, maybeSingle: () => { q.single = true; return q; },
      then: (resolve, reject) => {
        h.state.reads.push({ table, calls });
        const tables = { dm_members: h.state.members, dm_threads: h.state.threads, verse_sub_accounts: h.state.seats,
          user_blocks: h.state.blocks, media_upload_stages: [...h.state.stages.values()] };
        if (!tables[table]) throw new Error(`Unexpected isolated table ${table}`);
        const matching = tables[table].filter(row => filters.every(fn => fn(row)));
        let data = matching.slice(0, q.cap ?? Infinity).map(row => ({ ...row }));
        if (table === 'dm_members' && h.state.truncatedMembers) data = data.slice(0, 0);
        const error = h.state.errorTable === table ? new Error('isolated read unavailable') : null;
        return Promise.resolve({ data: error ? null : q.single ? data[0] || null : data, error,
          count: q.counted ? (h.state.missingCount ? null : matching.length) : null }).then(resolve, reject);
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
      if (old && Object.entries(wanted).some(([field, value]) => old[field] !== value)) return { error: new Error('media_upload_key_conflict') };
      if (old && (['cleanup', 'cleaned'].includes(old.status) || (old.status !== 'published' && Date.parse(old.expires_at) <= Date.now()))) return { error: new Error('media_upload_expired') };
      if (!old) h.state.stages.set(a.p_request_key, { ...wanted, id: randomUUID(), object_id: randomUUID(), object_key: a.p_key,
        status: 'reserved', expires_at: new Date(Date.now() + 86400000).toISOString() });
      return { data: { ...h.state.stages.get(a.p_request_key) } };
    }
    if (name === 'finish_media_upload_v1') {
      if (h.state.failFinish) return { error: new Error('isolated completion lost') };
      const row = [...h.state.stages.values()].find(item => item.id === a.p_id);
      expect(h.state.objects.get(row.object_key)?.length).toBe(row.size_bytes);
      row.status = 'stored'; return { data: row };
    }
    throw new Error(`Unexpected isolated RPC ${name}`);
  };
  h.db.storage = { getBucket: async () => ({ data: { public: false } }), from: () => ({
    upload: async (objectKey, buffer, options) => {
      expect(options.upsert).toBe(false); h.state.writes.push('upload');
      if (h.state.objects.has(objectKey)) return { error: new Error('already exists') };
      h.state.objects.set(objectKey, Buffer.from(buffer));
      return { error: h.state.loseUpload ? new Error('isolated response lost') : null };
    },
    download: async objectKey => ({ data: new Blob([h.state.objects.get(objectKey)]) }),
  }) };
});

function app() {
  const router = express(), transport = createMessageUploadTransport();
  router.use(express.json());
  const requireAuth = (req, res, next) => {
    if (req.get('x-actor') === 'none') return res.status(401).json({ code: 'unauthenticated' });
    req.user = { id: Number(req.get('x-actor') || actor) }; next();
  };
  const rateLimit = () => (req, res, next) => req.get('x-rate') === 'denied' ? res.status(429).end() : next();
  const lines = readFileSync(new URL('../roraArch/mainController.js', import.meta.url), 'utf8').split('\n')
    .filter(line => line.startsWith("router.post('/messages/look-into/:verseKey/threads/:threadId/uploads/"));
  expect(lines).toHaveLength(2);
  new Function('router', 'requireAuth', 'rateLimit', 'authorizeLookIntoMessageUpload', 'messageUploadTransport', 'stageLookIntoMessageAttachment', 'getLookIntoMessageAttachmentStatus', lines.join('\n'))
    (router, requireAuth, rateLimit, authorizeLookIntoMessageUpload, transport, stageLookIntoMessageAttachment, getLookIntoMessageAttachmentStatus);
  router.use((err, _req, res, _next) => { const mapped = mapUploadError(err); res.status(mapped?.status || 500).json(mapped?.body || { code: 'isolated_unexpected_error' }); });
  return router;
}
const upload = ({ target = {}, descriptor = source(), buffer = bytes(), mime = 'video/mp4', headers = {} } = {}) =>
  request(app()).post(path(target)).set(headers).field('source', JSON.stringify(descriptor))
    .attach('attachment', buffer, { filename: 'transport-only-name.mp4', contentType: mime });
const status = ({ target = {}, descriptor = source(), headers = {} } = {}) => request(app()).post(path({ ...target, status: true })).set(headers).send({ source: descriptor });
const firstStage = () => [...h.state.stages.values()][0];

test('HTTP stage binds native actor/Verse/thread/batch/slot, with original name and safe read-only status', async () => {
  const result = await upload();
  expect(result.status).toBe(201); expect(result.body).toMatchObject({ state: 'stored', attachment: { slot: 0, source: source() } });
  const row = firstStage();
  expect(row).toMatchObject({ owner_user_id: actor, authority: 'owned', intended_audience: 'owner', status: 'stored', sha256: sha(bytes()) });
  expect(row.object_key).toMatch(new RegExp(`^verse-dm/${key}/${verse}/${thread}/${seat}/${actor}/staged-v1/${batch}/`));
  expect(row.intended_use).toMatch(/^look-into-attachment-v1:[a-f0-9]{64}:video$/);
  const writes = [...h.state.writes], recovered = await status();
  expect(recovered.status).toBe(200); expect(recovered.body).toEqual(result.body); expect(recovered.headers['cache-control']).toBe('no-store');
  expect(h.state.writes).toEqual(writes); expect(h.state.resolves).toEqual(Array(3).fill([actor, key, verse]));
  expect(JSON.stringify(recovered.body)).not.toMatch(/object_key|\/media\/|thread_id|subaccount_id/);
  expect(h.state.reads.filter(row => row.table === 'dm_members').every(row => row.calls.some(call => call[0] === 'select' && call[1] === 'subaccount_id'))).toBe(true);
});

test.each([
  ['no auth', state => {}, 'none', 401], ['no persona', state => { state.seats = []; }, String(actor), 403],
  ['wrong owner', state => { state.overrideSeat = { ...state.seats[0], user_id: peer }; }, String(actor), 403],
  ['wrong Verse', state => { state.overrideSeat = { ...state.seats[0], verse_id: verse + 1 }; }, String(actor), 403],
  ['deactivated persona', state => { state.seats[0].deactivated_at = '2026-01-01'; }, String(actor), 403],
  ['wrong thread type', state => { state.threads[0].verse_type = 'anime'; }, String(actor), 403],
  ['not a thread member', state => { state.members.shift(); }, String(actor), 403],
  ['account hidden', state => { state.hidden = true; }, String(actor), 403],
  ['account unreadable', state => { state.accountError = true; }, String(actor), 403],
  ['thread unreadable', state => { state.errorTable = 'dm_threads'; }, String(actor), 403],
])('authority rejects before multipart decoding: %s', async (_label, change, user, expected) => {
  change(h.state);
  const result = await request(app()).post(path()).set('x-actor', user).set('Content-Type', 'multipart/form-data; boundary=broken').send('not multipart');
  expect(result.status).toBe(expected); expect(h.state.writes).toEqual([]);
});

test.each(['archived', 'discarded', 'deleted', 'removed', 'provisioning', 'failed'])('non-active self Verse %s cannot stage or read stages', async state => {
  h.state.verses[0].status = state;
  expect((await upload()).status).toBe(403); expect((await status()).status).toBe(403); expect(h.state.writes).toEqual([]);
});

test('self identity is mandatory; predefined resolution uses its own exact persona and optional Verse match', async () => {
  expect((await upload({ target: { verseId: null } })).body.code).toBe('self_verse_verse_id_required');
  h.state.seats.forEach(row => { row.versetype = 'anime'; row.verse_id = null; }); h.state.threads[0].verse_type = 'anime';
  expect((await upload({ target: { verseKey: 'anime', verseId: null } })).status).toBe(201);
  expect(firstStage().object_key).toContain(`/anime/predefined/${thread}/${seat}/${actor}/`);
  expect((await status({ target: { verseKey: 'anime', verseId: verse } })).status).toBe(403);
});

test('authority is rechecked after body read; revoked membership cannot allocate media', async () => {
  h.state.revokeDuringBody = true;
  expect((await upload()).status).toBe(403); expect(h.state.resolves).toHaveLength(2); expect(h.state.writes).toEqual([]);
});

test.each(['dm_members', 'verse_sub_accounts', 'user_blocks'])('an unreadable block dependency %s never grants upload or stage reads', async table => {
  h.state.errorTable = table;
  expect((await upload()).body.code).toBe('block_check_unavailable'); expect((await status()).status).toBe(403);
  expect(h.state.writes).toEqual([]);
});

test.each([true, false])('bidirectional block is enforced; actor blocks peer=%s', async outgoing => {
  h.state.blocks.push({ id: 1, kind: 'block', user_id: outgoing ? actor : peer, blocked_user_id: outgoing ? peer : actor });
  expect((await upload()).body.code).toBe('blocked_user'); expect((await status()).body.code).toBe('blocked_user'); expect(h.state.writes).toEqual([]);
});

test('a restriction is not a block', async () => {
  h.state.blocks.push({ id: 1, kind: 'restrict', user_id: actor, blocked_user_id: peer });
  expect((await upload()).status).toBe(201);
});

test.each(['missingCount', 'truncatedMembers', 'missingOwner', 'overCap'])('incomplete participant/owner enumeration fails closed: %s', async fault => {
  if (fault === 'missingOwner') h.state.seats.pop();
  else if (fault === 'overCap') h.state.members.push(...Array.from({ length: 1000 }, (_, i) => ({ thread_id: thread, subaccount_id: 81000 + i })));
  else h.state[fault] = true;
  expect((await upload()).body.code).toBe('block_check_unavailable'); expect(h.state.writes).toEqual([]);
});

test('a block beyond the old ten-person subset is checked, with bounded owner batches', async () => {
  for (let i = 0; i < 105; i++) {
    h.state.members.push({ thread_id: thread, subaccount_id: 81000 + i }); h.state.seats.push({ id: 81000 + i, user_id: 71000 + i });
  }
  h.state.blocks.push({ id: 1, kind: 'block', user_id: 71104, blocked_user_id: actor });
  await expect(assertLookIntoDmSendAllowed({ userId: actor, threadId: thread, subaccountId: seat })).rejects.toMatchObject({ code: 'blocked_user' });
  const ownerQueries = h.state.reads.filter(row => row.table === 'verse_sub_accounts').flatMap(row => row.calls.filter(call => call[0] === 'in'));
  expect(ownerQueries.map(call => call[2].length)).toEqual([100, 6]); expect(h.state.writes).toEqual([]);
});

test.each([{ slot: 5 }, { slot: -1 }, { slot: '00' }, { uploadId: 'invalid' }, { threadId: '123' },
  { verseId: '01' }, { verseId: 'NaN' }, { verseId: '1&verseId=2' }, { verseId: '9007199254740992' }, { verseKey: 'BAD' }])('malformed coordinates rejected: %j', async target => {
  expect((await upload({ target })).status).toBe(400); expect(h.state.writes).toEqual([]);
});

test('auth/rate gates apply to both registrations', async () => {
  for (const run of [upload, status]) {
    expect((await run({ headers: { 'x-actor': 'none' } })).status).toBe(401);
    expect((await run({ headers: { 'x-rate': 'denied' } })).status).toBe(429);
  }
  expect(h.state.writes).toEqual([]);
});

test.each([{ size: 50000001 }, { size: 0 }, { sha256: 'bad' }, { name: '../path.mp4' }, { name: 'a\n.mp4' },
  { name: 'x'.repeat(256) }, { type: 'application/pdf' }, { url: 'https://untrusted.test/media' }])('invalid source rejected: %j', async change => {
  expect((await upload({ descriptor: source(bytes(), change) })).status).toBe(400); expect(h.state.writes).toEqual([]);
});

test('source digest/length/type must match actual bytes and the existing media sniffer', async () => {
  for (const change of [{ sha256: 'f'.repeat(64) }, { size: 65 }, { type: 'image/png' }]) {
    expect((await upload({ descriptor: source(bytes(), change) })).body.code).toBe('invalid_media_bytes');
  }
  const bad = Buffer.from('not an MP4');
  expect((await upload({ buffer: bad, descriptor: source(bad) })).body.code).toBe('invalid_media_bytes'); expect(h.state.writes).toEqual([]);
});

test('one file per request; empty/multiple file bodies cannot be staged', async () => {
  expect((await request(app()).post(path()).field('source', JSON.stringify(source()))).status).toBe(400);
  const result = await request(app()).post(path()).field('source', JSON.stringify(source()))
    .attach('attachment', bytes(), { filename: 'one.mp4', contentType: 'video/mp4' })
    .attach('attachment', bytes(), { filename: 'two.mp4', contentType: 'video/mp4' });
  expect(result.status).toBe(400); expect(h.state.writes).toEqual([]);
});

test('missing media admission support fails before writes', async () => {
  h.state.ready = false; expect((await upload()).body.code).toBe('media_uploads_paused'); expect(h.state.writes).toEqual([]);
});

test('exact retry reuses the object; changed filename or bytes conflicts under the same slot', async () => {
  expect((await upload()).status).toBe(201); expect((await upload()).status).toBe(201);
  expect(h.state.objects.size).toBe(1); expect(h.state.writes.filter(name => name === 'upload')).toHaveLength(1);
  expect((await upload({ descriptor: source(bytes(), { name: 'changed.mp4' }) })).body.code).toBe('media_upload_key_conflict');
  const other = structuralVideo(65);
  expect((await upload({ buffer: other, descriptor: source(other) })).body.code).toBe('media_upload_key_conflict');
  expect(h.state.stages.size).toBe(1);
});

test('owner, persona, Verse, thread, upload batch and slot cannot read another stage', async () => {
  await upload(); const writes = [...h.state.writes];
  expect((await status({ headers: { 'x-actor': String(peer) } })).body).toEqual({ state: 'absent' });
  for (const target of [{ slot: 1 }, { uploadId: randomUUID() }]) expect((await status({ target })).body).toEqual({ state: 'absent' });
  const otherThread = randomUUID(); h.state.threads.push({ id: otherThread, verse_type: key });
  h.state.members.push({ thread_id: otherThread, subaccount_id: seat });
  expect((await status({ target: { threadId: otherThread } })).body).toEqual({ state: 'absent' });
  h.state.seats[0].verse_id = verse + 1; h.state.verses.push({ verse_id: verse + 1, status: 'active' });
  expect((await status({ target: { verseId: verse + 1 } })).body).toEqual({ state: 'absent' });
  h.state.seats[0].id = seat + 10; h.state.members.push({ thread_id: thread, subaccount_id: seat + 10 });
  h.state.members = h.state.members.filter(row => row.subaccount_id !== seat);
  expect((await status({ target: { verseId: verse + 1 } })).body).toEqual({ state: 'absent' });
  expect(h.state.writes).toEqual(writes);
});

test('lost upload/finish response remains reserved until exact stage retry; status itself never finishes it', async () => {
  h.state.loseUpload = true; h.state.failFinish = true;
  expect((await upload()).status).toBe(503); expect(h.state.objects.size).toBe(1);
  const writes = [...h.state.writes];
  expect((await status()).body).toEqual({ state: 'reserved' }); expect(h.state.writes).toEqual(writes);
  h.state.failFinish = false;
  expect((await upload()).status).toBe(201); expect(h.state.objects.size).toBe(1);
});

test('absent/unreadable/expired/published states do not claim message success', async () => {
  expect((await status()).body).toEqual({ state: 'absent' }); expect(h.state.writes).toEqual([]);
  await upload(); const writes = [...h.state.writes], row = firstStage();
  h.state.errorTable = 'media_upload_stages'; expect((await status()).status).toBe(503); h.state.errorTable = null;
  row.expires_at = new Date(0).toISOString(); expect((await status()).body.code).toBe('media_upload_expired');
  row.status = 'published'; expect((await status()).body).toEqual({ state: 'published', reconciliationRequired: true });
  row.status = 'cleanup'; expect((await status()).body.code).toBe('media_upload_expired');
  expect(h.state.writes).toEqual(writes);
});

test.each([{ intended_audience: 'public' }, { object_key: 'elsewhere/file.mp4' }, { object_id: 'bad' }, { size_bytes: 50000001 },
  { sha256: 'bad' }, { mime_type: 'image/png' }, { intended_use: 'look-into-attachment-v1:forged:video' }])('corrupt stage metadata fails closed: %j', async change => {
  await upload(); Object.assign(firstStage(), change); const writes = [...h.state.writes];
  expect((await status()).body.code).toBe('media_upload_key_conflict'); expect(h.state.writes).toEqual(writes);
});

// VERSE-B6, approved Main change "owner Q10 21 Oct": the shared stage types the
// byte inspector's refusal, so Look Into staging answers it as definite.
test('owner Q10: a mislabeled image is a typed 400 invalid_media_bytes (content_inspection), never a retry', async () => {
  const buffer = Buffer.from('isolated');
  const refused = await upload({ descriptor: source(buffer, { name: 'bad.png', type: 'image/png' }), buffer, mime: 'image/png' });
  expect(refused.status).toBe(400);
  expect(refused.body).toEqual({ code: 'invalid_media_bytes', message: expect.any(String), reason: 'content_inspection' });
  expect(h.state.writes).toEqual([]);
});
