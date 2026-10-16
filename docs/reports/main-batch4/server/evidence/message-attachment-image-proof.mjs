// Local generated image + injected registry/storage only. No application IO.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { paddedNoisePng, attachment, TARGET_BYTES, LEGACY_BYTES } from '../../../../../backend-logic/tests/helpers/messageAttachmentFixtures.mjs';
import { prepareMessageAttachmentBytes, prepareUploadBytes } from '../../../../../backend-logic/shared/uploadBytes.js';

const require = createRequire(new URL('../../../../../backend-logic/package.json', import.meta.url));
const sharp = require('sharp');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
// Explicit synthetic credentials and no network, even if a future import errs.
process.env.SUPABASE_URL = 'http://127.0.0.1:1';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-offline-fixture';
globalThis.fetch = async () => { throw new Error('offline proof: network forbidden'); };
const { stageMessageAttachmentUpload } = await import('../../../../../backend-logic/shared/stagedMediaUpload.js');

const fixture = await paddedNoisePng();
assert.equal(fixture.buffer.length, TARGET_BYTES);
const inputSha256 = sha(fixture.buffer), rawSha256 = sha(fixture.raw);
const file = attachment(fixture.buffer, 'image/png', 'local picture.png');
const start = performance.now();
await prepareMessageAttachmentBytes(file, { surface: 'chat' });
const prepareMilliseconds = Math.round(performance.now() - start);
assert(file.buffer.length > LEGACY_BYTES && file.buffer.length <= TARGET_BYTES);
const normalizedSha256 = sha(file.buffer);
const meta = await sharp(file.buffer).metadata();
const { data: decoded, info } = await sharp(file.buffer).raw().toBuffer({ resolveWithObject: true });
assert.deepEqual([info.width, info.height, info.channels], [fixture.width, fixture.height, 3]);
assert.equal(sha(decoded), rawSha256);
await assert.rejects(prepareUploadBytes(file), { code: 'file_too_large' });

let reservation, storedHash, finish;
const client = {
  storage: {
    getBucket: async () => ({ data: { public: false } }),
    from: () => ({ upload: async (_key, bytes, options) => {
      assert.equal(options.upsert, false);
      assert.equal(options.contentType, 'image/png');
      storedHash = sha(bytes);
      return { error: null };
    } }),
  },
  rpc: async (name, args) => {
    if (name === 'reserve_media_upload_v1') {
      assert.equal(reservation, undefined);
      reservation = args;
      return { data: { id: 'isolated-stage', object_id: 'isolated-object', object_key: args.p_key, status: 'reserved' } };
    }
    assert.equal(name, 'finish_media_upload_v1');
    finish = args;
    return { error: null };
  },
};
const receipt = await stageMessageAttachmentUpload({ surface: 'chat', file, ownerId: 70001, bucket: 'isolated-private', folder: 'isolated-message/70001', requestKey: 'image-proof:file:0' }, client);
assert.equal(storedHash, normalizedSha256);
assert.equal(reservation.p_sha256, normalizedSha256);
assert.equal(reservation.p_size, file.buffer.length);
assert.equal(receipt.bytes, file.buffer.length);
assert.equal(receipt.sha256, normalizedSha256);
assert.equal(finish.p_sha256, normalizedSha256);

const result = {
  atUtc: new Date().toISOString(), passed: true,
  scope: 'local full PNG decode/re-encode and injected private staging; not HTTP, production, video, provider or phone evidence',
  inputBytes: TARGET_BYTES, inputSha256,
  normalizedBytes: file.buffer.length, normalizedSha256,
  decoded: { width: info.width, height: info.height, channels: info.channels, pixels: info.width * info.height, sha256: sha(decoded), expectedSha256: rawSha256 },
  metadata: { format: meta.format, hasIcc: Boolean(meta.icc), hasExif: Boolean(meta.exif) },
  preparedMilliseconds: prepareMilliseconds,
  parentProcessPeakRssKiB: process.resourceUsage().maxRSS,
  parentRssLimit: 'includes retained generated fixture, expected pixels and decoded comparison; excludes the disposable decoder process; not a whole-service or phone memory bound',
  stagedBytes: receipt.bytes, stagedSha256: receipt.sha256,
  legacyRefusal: 'file_too_large', networkCalls: 0, productionWrites: 0,
  versions: { node: process.version, sharp: sharp.versions.sharp },
  runtimeSha256: Object.fromEntries(['uploadBytes.js', 'uploadByteLimits.js', 'imageUploadWorker.mjs', 'stagedMediaUpload.js']
    .map(name => [name, sha(fs.readFileSync(new URL('../../../../../backend-logic/shared/' + name, import.meta.url)))])),
};
fs.writeFileSync(new URL('./message-attachment-image-proof.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
process.stdout.write(JSON.stringify({ passed: true, inputBytes: result.inputBytes, normalizedBytes: result.normalizedBytes, preparedMilliseconds: prepareMilliseconds, parentProcessPeakRssKiB: result.parentProcessPeakRssKiB }) + '\n');
