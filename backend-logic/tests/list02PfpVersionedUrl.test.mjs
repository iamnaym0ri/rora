// REFINEMENT List 02 S2: a pfp change is a new URL, and that URL names write-once bytes.
// Real: uploadToBucket -> stageMediaUpload (the path admitProfileSlotFile takes for pfp, banner and background,
// roraArch/services/profileMediaAdmission.js), the reference minting and the write-once rule.
// Faked: the Storage/registry client (records the reserved key and refuses any overwrite), and the byte
// preparation and known-content stages (no image decoding here).
import { beforeEach, expect, test, vi } from 'vitest';

const h = vi.hoisted(() => ({ reserved: [], uploads: [] }));
vi.mock('../shared/logger.js', () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
vi.mock('../shared/uploadBytes.js', () => ({
  prepareUploadBytes: async () => {}, inspectUploadBytes: () => {},
  prepareMessageAttachmentBytes: async () => {}, inspectMessageAttachmentBytes: () => {},
}));
vi.mock('../mediaArch/knownContent/admissionStage.js', () => ({
  admitKnownContent: async () => ({ fresh: false }), recordDerivedKnownContentClearance: async () => {},
}));
vi.mock('../mediaArch/prescreen/enqueuePrescreen.js', () => ({ enqueueMediaPrescreen: async () => {} }));
vi.mock('../mediaArch/knownContent/providerGifClearance.js', () => ({ recordProviderGifClearance: async () => {} }));
vi.mock('../mediaArch/knownContent/parts/scanPartStore.js', () => ({ storeScanParts: async () => ({}), SCAN_PART_CLASSES: new Set() }));
vi.mock('../shared/operatorMediaUpload.js', () => ({ uploadOperatorMedia: async () => { throw new Error('not an operator import'); } }));
vi.mock('../shared/supabaseAdmin.js', () => ({ supabaseAdmin: {
  rpc: async (name, args) => {
    if (name === 'account_is_hidden') return { data: false, error: null };
    if (name === 'register_media_upload_alias_v1') return { data: true, error: null };
    if (name === 'finish_media_upload_v1') return { data: null, error: null };
    if (name === 'reserve_media_upload_v1') {
      h.reserved.push(args.p_key);
      return { data: [{ id: `stage-${h.reserved.length}`, object_id: `obj-${h.reserved.length}`, object_key: args.p_key, status: 'reserved' }], error: null };
    }
    throw new Error(`unexpected rpc ${name}`);
  },
  storage: {
    getBucket: async () => ({ data: { public: false }, error: null }),
    from: () => ({ upload: async (key, _bytes, options) => {
      h.uploads.push({ key, upsert: options?.upsert });
      // Storage refuses to replace an existing name when upsert is false.
      if (h.uploads.filter((u) => u.key === key).length > 1 && options?.upsert === false) return { error: { statusCode: '409', message: 'exists' } };
      return { error: null };
    } }),
  },
} }));

process.env.SUPABASE_URL = 'https://storage.example.test';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'synthetic-only';
process.env.RORA_PUBLIC_MEDIA_ORIGIN = 'https://api.rorasocial.com';
process.env.RORA_MEDIA_REFERENCE_SECRET = 'synthetic-reference';
const { uploadToBucket } = await import('../shared/mediaUpload.js');
const { isWriteOnceObjectKey } = await import('../mediaArch/mediaContract.js');
const { parseObjectReference, resetMediaReferenceKeys } = await import('../mediaArch/mediaReference.js');

const png = (n) => ({ buffer: Buffer.from(`\x89PNG fixture ${n}`), mimetype: 'image/png', originalname: `me-${n}.png`, size: 16 });
beforeEach(() => { h.reserved = []; h.uploads = []; resetMediaReferenceKeys(); });

test('a pfp change is a new object under a new name, so a new URL; the old URL still names the old bytes', async () => {
  // exactly the call admitProfileSlotFile makes for the pfp slot
  const first = await uploadToBucket({ file: png(1), folder: 'users/28/pfp', ownerId: 28 });
  const second = await uploadToBucket({ file: png(2), folder: 'users/28/pfp', ownerId: 28 });
  console.log('S2 pfp change', JSON.stringify({ before: first.publicUrl, after: second.publicUrl }));
  expect(second.publicUrl).not.toBe(first.publicUrl);
  expect(first.objectKey).not.toBe(second.objectKey);
  for (const upload of [first, second]) {
    expect(upload.objectKey).toMatch(/^users\/28\/pfp\/[0-9a-f-]{36}\.png$/);
    expect(isWriteOnceObjectKey(upload.objectKey)).toBe(true);
    const reference = new URL(upload.publicUrl).pathname.split('/').pop();
    expect(parseObjectReference(reference)).toMatchObject({ bucket: 'rora-media', objectKey: upload.objectKey });
  }
  // Never written in place: every write asks Storage not to replace an existing name.
  expect(h.uploads.map((u) => u.upsert)).toEqual([false, false]);
  expect(h.reserved).toEqual([first.objectKey, second.objectKey]);
});
