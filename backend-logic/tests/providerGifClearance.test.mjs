import { test, afterEach } from 'vitest';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { fetchVerifiedProviderGif, fetchAllowlistedGif, verifiedProviderGifSource } from '../shared/externalMediaImport.js';
import { stageMediaUpload } from '../shared/stagedMediaUpload.js';
import { __setKnownContentStageForTests } from '../mediaArch/knownContent/admissionStage.js';
import { recordProviderGifClearance } from '../mediaArch/knownContent/providerGifClearance.js';

const bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background: '#4477aa' } }).gif().toBuffer();
const sha = value => crypto.createHash('sha256').update(value).digest('hex');
const descriptor = { provider: 'giphy', providerId: 'fixture1', url: 'https://media.giphy.com/media/fixture1/giphy.gif' };
const options = { resolveGif: async () => ({ id: descriptor.providerId, url: descriptor.url }),
  fetchAsset: async () => ({ status: 200, arrayBuffer: async () => bytes }) };
afterEach(() => __setKnownContentStageForTests(null));
const fetched = () => fetchVerifiedProviderGif(descriptor, options);

function fixture({ recordError = false } = {}) {
  const calls = []; let stage; let stored;
  const db = { storage: { getBucket: async () => ({ data: { public: false } }), from: () => ({
    upload: async (_key, buffer) => { calls.push('upload'); stored = Buffer.from(buffer); return {}; },
  }) }, rpc: async (name, args) => {
    calls.push([name, args]);
    if (name === 'reserve_media_upload_v1') {
      stage ||= { id: 'stage-fixture', object_id: 'owned-fixture', object_key: args.p_key, status: 'reserved' };
      return { data: { ...stage } };
    }
    if (name === 'finish_media_upload_v1') { stage.status = 'stored'; return {}; }
    if (name === 'record_provider_gif_clearance_v1') return recordError ? { error: { code: 'PGRST202' } } : { data: true };
    throw Error('unexpected RPC');
  } };
  return { db, calls, stored: () => stored, setRecordError: value => { recordError = value; } };
}
const upload = (file, db) => stageMediaUpload({ file, ownerId: 30, bucket: 'rora-media', folder: 'main/messages/100/30', requestKey: 'same-operation' }, db);
const cleared = () => __setKnownContentStageForTests({ admit: async () => ({ scanned: true, providers: ['arachnid_shield'] }) });

test('provider identity is private, immutable and bound to exactly the fetched bytes and MIME', async () => {
  const file = await fetched(), source = verifiedProviderGifSource(file);
  assert.deepEqual(source, { provider: 'giphy', providerId: 'fixture1', sourceSha256: sha(bytes), mime: 'image/gif' });
  assert.equal(Object.isFrozen(source), true);
});

test('caller flags, raw allowlisted imports and cloned or changed files have no provider proof', async () => {
  const file = await fetched();
  assert.equal(verifiedProviderGifSource({ ...file, provider: 'giphy', providerId: 'fixture1', verifiedProvider: true }), null);
  assert.equal(verifiedProviderGifSource(await fetchAllowlistedGif(descriptor, options)), null);
  file.buffer = Buffer.concat([file.buffer, Buffer.from([0])]);
  assert.equal(verifiedProviderGifSource(file), null);
  const other = await fetched(); other.mimetype = 'image/webp';
  assert.equal(verifiedProviderGifSource(other), null);
});

test('L1 match and unavailable outcomes cannot touch storage or mint a provider record', async () => {
  for (const code of ['invalid_media_bytes', 'media_upload_transient']) {
    __setKnownContentStageForTests({ admit: async () => { throw Object.assign(Error('mocked refusal'), { code }); } });
    const f = fixture(); await assert.rejects(upload(await fetched(), f.db), e => e.code === code);
    assert.deepEqual(f.calls, []);
  }
});

test('durable provider record follows L1 and stored completion, uses server digests, and retries one object', async () => {
  cleared(); const f = fixture();
  await upload(await fetched(), f.db);
  const call = f.calls.find(x => x[0] === 'record_provider_gif_clearance_v1');
  assert.deepEqual(call[1], { p_stage: 'stage-fixture', p_owner: 30, p_provider: 'giphy', p_provider_id: 'fixture1',
    p_source_sha256: sha(bytes), p_sha256: sha(f.stored()), p_matchers: 'v1:arachnid_shield' });
  assert.ok(f.calls.findIndex(x => x[0] === 'finish_media_upload_v1') < f.calls.indexOf(call));
  await upload(await fetched(), f.db);
  assert.equal(f.calls.filter(x => x === 'upload').length, 1);
  assert.equal(f.calls.filter(x => x[0] === 'record_provider_gif_clearance_v1').length, 2);
});

test('missing recorder/schema fails closed after storage; ordinary user GIFs do not require the recorder', async () => {
  cleared(); const f = fixture({ recordError: true });
  await assert.rejects(upload(await fetched(), f.db), e => e.code === 'media_upload_transient');
  f.setRecordError(false);
  await upload(await fetched(), f.db);
  assert.equal(f.calls.filter(x => x === 'upload').length, 1);
  assert.equal(f.calls.filter(x => x[0] === 'record_provider_gif_clearance_v1').length, 2);
  const before = f.calls.filter(x => x[0] === 'record_provider_gif_clearance_v1').length;
  await upload({ buffer: bytes, mimetype: 'image/gif', originalname: 'user.gif' }, f.db);
  assert.equal(f.calls.filter(x => x[0] === 'record_provider_gif_clearance_v1').length, before);
});

test('no success, zero matchers, malformed matcher and unavailable recorder cannot invent a clearance', async () => {
  let calls = 0;
  const db = { rpc: async () => { calls++; return { data: true }; } };
  for (const known of [null, { scanned: false, providers: ['x'] }, { scanned: true, providers: [] }, { scanned: true, providers: ['bad:matcher'] }]) {
    await assert.rejects(recordProviderGifClearance({ source: {}, known, staged: {}, ownerId: 30 }, { db }), e => e.code === 'media_upload_transient');
  }
  assert.equal(calls, 0);
  for (const rpc of [async () => { throw Error('offline'); }, async () => ({ data: false }), async () => ({ data: null })]) {
    await assert.rejects(recordProviderGifClearance({ source: {}, known: { scanned: true, providers: ['x'] }, staged: {}, ownerId: 30 }, { db: { rpc } }), e => e.code === 'media_upload_transient');
  }
});
