import { supabaseAdmin } from "../../../shared/supabaseAdmin.js";

const KEY_RE = /^channel-hub\/stages\/[0-9a-f-]{36}\/[0-9a-f]{32}$/;
const TTL_DEFAULT = 120;

export class PrivateAttachmentStorageError extends Error {
  constructor(code) {
    super(code);
    this.name = "PrivateAttachmentStorageError";
    this.code = code;
  }
}

export function channelHubPrivateBucket() {
  const bucket = String(process.env.SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET || "").trim();
  if (!bucket) throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_NOT_CONFIGURED");
  return bucket;
}

export function channelHubAttachmentSignedUrlTtl() {
  const value = Number(process.env.CHANNEL_HUB_ATTACHMENT_SIGNED_URL_TTL_SECONDS);
  if (!Number.isFinite(value)) return TTL_DEFAULT;
  return Math.min(300, Math.max(30, Math.trunc(value)));
}

export function assertAttachmentObjectKey(value) {
  const key = String(value || "");
  if (!KEY_RE.test(key)) throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_KEY_INVALID");
  return key;
}

async function downloadedBytes(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data && typeof data.arrayBuffer === "function") return Buffer.from(await data.arrayBuffer());
  if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) return Buffer.from(data.buffer || data);
  throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_DOWNLOAD_INVALID");
}

export function makePrivateAttachmentStorage(client = supabaseAdmin) {
  return Object.freeze({
    async upload({ objectKey, bytes, mimeType }) {
      const bucket = channelHubPrivateBucket();
      const key = assertAttachmentObjectKey(objectKey);
      const { error } = await client.storage.from(bucket).upload(key, bytes, {
        contentType: mimeType,
        upsert: false,
        cacheControl: "private, max-age=0, no-store",
      });
      if (error) {
        const failure = new PrivateAttachmentStorageError("PRIVATE_STORAGE_UPLOAD_FAILED");
        failure.cause = error;
        throw failure;
      }
      return { bucket, objectKey: key };
    },

    async download({ bucket, objectKey }) {
      if (bucket !== channelHubPrivateBucket()) throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_BUCKET_MISMATCH");
      const key = assertAttachmentObjectKey(objectKey);
      const { data, error } = await client.storage.from(bucket).download(key);
      if (error || !data) {
        const failure = new PrivateAttachmentStorageError("PRIVATE_STORAGE_DOWNLOAD_FAILED");
        failure.cause = error;
        throw failure;
      }
      return downloadedBytes(data);
    },

    async remove({ bucket, objectKey }) {
      if (bucket !== channelHubPrivateBucket()) throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_BUCKET_MISMATCH");
      const key = assertAttachmentObjectKey(objectKey);
      const { removeFencedMediaObject } = await import('../../../mediaArch/mediaInvalidation.js');
      const result = await removeFencedMediaObject({ bucket, objectKey: key }, { db: client, storage: client.storage });
      if (!result.removed) throw new PrivateAttachmentStorageError('PRIVATE_STORAGE_STILL_REFERENCED');
      return { removed: true };
    },

    async sign({ bucket, objectKey, expiresInSeconds = channelHubAttachmentSignedUrlTtl() }) {
      if (bucket !== channelHubPrivateBucket()) throw new PrivateAttachmentStorageError("PRIVATE_STORAGE_BUCKET_MISMATCH");
      const key = assertAttachmentObjectKey(objectKey);
      const ttl = Math.min(300, Math.max(30, Math.trunc(Number(expiresInSeconds) || TTL_DEFAULT)));
      const { data, error } = await client.storage.from(bucket).createSignedUrl(key, ttl);
      if (error || !data?.signedUrl) {
        const failure = new PrivateAttachmentStorageError("PRIVATE_STORAGE_SIGN_FAILED");
        failure.cause = error;
        throw failure;
      }
      return {
        url: data.signedUrl,
        expiresInSeconds: ttl,
        expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
      };
    },
  });
}

export const privateAttachmentStorage = makePrivateAttachmentStorage();
