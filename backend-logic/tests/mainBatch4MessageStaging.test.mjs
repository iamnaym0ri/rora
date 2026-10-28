// CHILD-SAFETY-L1: this file tests other upload behaviour, so the known-content
// stage clears every upload here (tests/childSafetyL1*.test.mjs prove the stage).
import { __setKnownContentStageForTests, __passThroughKnownContentStageForTests } from "../mediaArch/knownContent/admissionStage.js";
__setKnownContentStageForTests(__passThroughKnownContentStageForTests());
import { test, expect, vi } from 'vitest';
import crypto from 'node:crypto';
// Every operation uses the isolated client below; no production credentials or IO.
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {} }));
import * as staging from '../shared/stagedMediaUpload.js';
import { TARGET_BYTES, LEGACY_BYTES, attachment, structuralVideo, structuralPdf } from './helpers/messageAttachmentFixtures.mjs';

const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function fixture() {
  const calls = [], stages = new Map(), objects = new Map();
  const state = { public: false, lostResponse: false, failFinish: false, failReserve: false, storageRefusal: null };
  const client = {
    storage: {
      getBucket: async bucket => { calls.push({ operation: 'bucket', bucket }); return { data: { public: state.public } }; },
      from: bucket => ({
        upload: async (key, bytes, options) => {
          calls.push({ operation: 'upload', bucket, key, size: bytes.length, options });
          if (state.storageRefusal) return { error: state.storageRefusal };
          if (objects.has(key)) return { error: new Error('already exists') };
          objects.set(key, Buffer.from(bytes));
          return { error: state.lostResponse ? new Error('response lost') : null };
        },
        download: async key => { calls.push({ operation: 'download', key }); return { data: objects.has(key) ? new Blob([objects.get(key)]) : null }; },
      }),
    },
    rpc: async (name, args) => {
      calls.push({ operation: name, args });
      if (name === 'reserve_media_upload_v1') {
        if (state.failReserve) return { error: new Error('registration offline') };
        const prior = stages.get(args.p_request_key);
        if (prior && (prior.sha256 !== args.p_sha256 || prior.bytes !== args.p_size)) return { error: new Error('media_upload_key_conflict') };
        if (!prior) stages.set(args.p_request_key, {
          id: `stage-${stages.size}`, object_id: `object-${stages.size}`, object_key: args.p_key,
          status: 'reserved', sha256: args.p_sha256, bytes: args.p_size,
        });
        return { data: { ...stages.get(args.p_request_key) } };
      }
      if (name === 'finish_media_upload_v1') {
        if (state.failFinish) return { error: new Error('completion offline') };
        const stage = [...stages.values()].find(s => s.id === args.p_id);
        if (!stage || stage.sha256 !== args.p_sha256) throw new Error('invalid fixture completion');
        stage.status = 'stored';
        return { error: null };
      }
      throw new Error(`unexpected fixture RPC: ${name}`);
    },
  };
  return { client, state, calls, stages, objects };
}
const options = file => ({ file, surface: 'chat', ownerId: 70001, bucket: 'isolated-private', folder: 'main/messages/fixture/70001', requestKey: 'isolated-attempt:file:0' });
const stage = (args, client) => staging.stageMessageAttachmentUpload(args, client);

test('50 MB stage binds exact prepared bytes, owner, private origin and retry identity', async () => {
  const f = fixture();
  const file = attachment(structuralVideo(TARGET_BYTES));
  const result = await stage(options(file), f.client);
  expect(result).toMatchObject({ bucket: 'isolated-private', bytes: TARGET_BYTES, mime: 'video/mp4', mediaClass: 'video', sha256: sha(file.buffer) });
  expect(sha(f.objects.get(result.objectKey))).toBe(result.sha256);
  const reservation = f.calls.find(c => c.operation === 'reserve_media_upload_v1').args;
  expect(reservation).toMatchObject({ p_owner: 70001, p_bucket: 'isolated-private', p_size: TARGET_BYTES, p_sha256: result.sha256, p_authority: 'owned', p_audience: 'owner' });
  expect(f.calls.find(c => c.operation === 'upload').options).toEqual({ contentType: 'video/mp4', upsert: false });
  expect(f.calls.map(c => c.operation)).toEqual(['bucket', 'reserve_media_upload_v1', 'upload', 'finish_media_upload_v1']);
});

test('oversize, surface mismatch and missing owner fail before registry/storage calls', async () => {
  const f = fixture();
  for (const [args, code] of [
    [options(attachment(structuralVideo(TARGET_BYTES + 1))), 'file_too_large'],
    [{ ...options(attachment(structuralVideo(64))), ownerId: null }, 'media_owner_required'],
    [options(attachment(structuralPdf(64), 'application/pdf')), 'unsupported_media_type'],
    [{ ...options(attachment(structuralVideo(64))), surface: 'channelHub' }, 'unsupported_media_type'],
    [{ ...options(attachment(structuralVideo(64))), surface: 'profileImage' }, 'unsupported_media_type'],
  ]) await expect(stage(args, f.client)).rejects.toMatchObject({ code });
  expect(f.calls).toEqual([]);
});

test('legacy staging stays at 12 MiB despite forged message policy fields', async () => {
  const f = fixture();
  await expect(staging.stageMediaUpload({ ...options(attachment(structuralVideo(LEGACY_BYTES + 1))), maxBytes: TARGET_BYTES, profile: 'message' }, f.client))
    .rejects.toMatchObject({ code: 'file_too_large', status: 400 });
  expect(f.calls).toEqual([]);
});

test('message stages refuse public buckets before reservation', async () => {
  const f = fixture(); f.state.public = true;
  await expect(stage(options(attachment(structuralVideo(64))), f.client))
    .rejects.toMatchObject({ code: 'media_upload_transient', status: 503, reason: 'private_origin_required' });
  expect(f.calls.map(c => c.operation)).toEqual(['bucket']);
});

test('large staged upload recovers a lost response and completion failure without duplicating the object', async () => {
  const f = fixture(); f.state.lostResponse = true; f.state.failFinish = true;
  const args = options(attachment(structuralVideo(LEGACY_BYTES + 1)));
  await expect(stage(args, f.client)).rejects.toMatchObject({ code: 'media_upload_transient', status: 503 });
  expect(f.objects.size).toBe(1);
  f.state.failFinish = false;
  const recovered = await stage(args, f.client);
  expect(recovered.bytes).toBe(LEGACY_BYTES + 1);
  expect(f.objects.size).toBe(1);
  expect(f.stages.size).toBe(1);
  const uploads = f.calls.filter(c => c.operation === 'upload').length;
  expect(await stage(args, f.client)).toEqual(recovered);
  expect(f.calls.filter(c => c.operation === 'upload')).toHaveLength(uploads);
});

test('changed bytes under the same retry key are rejected before a second upload', async () => {
  const f = fixture(), args = options(attachment(structuralVideo(64)));
  await stage(args, f.client);
  await expect(stage({ ...args, file: attachment(structuralVideo(65)) }, f.client))
    .rejects.toMatchObject({ code: 'media_upload_key_conflict', status: 409 });
  expect(f.calls.filter(c => c.operation === 'upload')).toHaveLength(1);
});

test('lost-response recovery rejects conflicting object bytes without overwriting', async () => {
  const f = fixture(), args = options(attachment(structuralVideo(64)));
  f.state.failFinish = true;
  await expect(stage(args, f.client)).rejects.toMatchObject({ code: 'media_upload_transient' });
  const key = [...f.objects.keys()][0];
  f.objects.set(key, Buffer.from('conflicting-object'));
  f.state.failFinish = false;
  await expect(stage(args, f.client)).rejects.toMatchObject({ code: 'media_upload_key_conflict', status: 409 });
  expect(f.objects.get(key).toString()).toBe('conflicting-object');
});

test('registration failure and permanent storage refusal never report a successful stage', async () => {
  const f = fixture(), args = options(attachment(structuralVideo(64)));
  f.state.failReserve = true;
  await expect(stage(args, f.client)).rejects.toMatchObject({ code: 'media_upload_transient', status: 503 });
  expect(f.objects.size).toBe(0);
  f.state.failReserve = false;
  f.state.storageRefusal = { status: 400, statusCode: '413', message: 'The object exceeded the maximum allowed size' };
  await expect(stage(args, f.client)).rejects.toMatchObject({ code: 'file_too_large', status: 400, source: 'storage' });
  expect(f.objects.size).toBe(0);
  expect(f.calls.some(c => c.operation === 'finish_media_upload_v1')).toBe(false);
});
