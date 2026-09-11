// VERSE RESOURCES — R6 Private Storage + Signed URL Helper
// ----------------------------------------------------------------------------
// Owner: the single place that knows WHERE resource bytes live (public vs
// private bucket) and how a permission-gated, short-lived signed URL is minted
// for private objects. The resource service decides WHO may access a resource;
// this module never makes a permission decision — it is pure storage I/O plus
// the small amount of config (bucket names, TTL, access mode) that goes with it.
//
// Storage stance (R6):
//   * public bucket  (rora-media) — legacy + explicitly-public file resources.
//                    storage_public_url is a permanent, world-readable URL.
//   * private bucket (rora-resource-private) — members/owner_only file
//                    resources. No public URL is ever produced or stored;
//                    bytes are reachable only through a signed URL minted here
//                    AFTER the service has run canViewResource.
//
// The Supabase client is injected (default = the shared service-role admin
// client) so the contract tests can drive upload / signed-url / delete against
// an in-memory fake with zero network.

import path from "path";
import crypto from "crypto";
import { supabaseAdmin } from "./supabaseAdmin.js";
import { logger } from "./logger.js";

// ─── Config ──────────────────────────────────────────────────────────────────

export const ACCESS_MODES = Object.freeze(["public", "private"]);

export const RESOURCE_PUBLIC_BUCKET =
  process.env.SUPABASE_MEDIA_BUCKET || "rora-media";

export const RESOURCE_PRIVATE_BUCKET =
  process.env.SUPABASE_RESOURCE_PRIVATE_BUCKET || "rora-resource-private";

// Short-lived signed URL TTL. Default 120s; clamp any env override into a sane
// [30s, 600s] window so a misconfig can neither make links effectively
// permanent nor instantly-dead.
const TTL_DEFAULT = 120;
const TTL_MIN = 30;
const TTL_MAX = 600;

export const RESOURCE_SIGNED_URL_TTL_SECONDS = (() => {
  const raw = Number(process.env.VERSE_RESOURCE_SIGNED_URL_TTL);
  if (!Number.isFinite(raw)) return TTL_DEFAULT;
  return Math.min(TTL_MAX, Math.max(TTL_MIN, Math.trunc(raw)));
})();

// Code-capability flag. The signed-access code path is ALWAYS implemented; this
// reports whether ops have confirmed the private bucket is provisioned in
// Supabase (VERSE_RESOURCE_PRIVATE_STORAGE=1). Diagnostics use it to avoid
// over-claiming "private storage available" before the bucket exists.
export function isPrivateStorageProvisioned() {
  const v = String(process.env.VERSE_RESOURCE_PRIVATE_STORAGE || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes" || v === "on";
}

export function privateResourceStorageStatus() {
  return {
    implemented: true,
    provisioned: isPrivateStorageProvisioned(),
    privateBucket: RESOURCE_PRIVATE_BUCKET,
    publicBucket: RESOURCE_PUBLIC_BUCKET,
    signedUrlTtlSeconds: RESOURCE_SIGNED_URL_TTL_SECONDS,
  };
}

// ─── Access mode resolution ──────────────────────────────────────────────────
// The product rule (R6): a file resource's storage privacy is driven by its
// visibility. `public` files may use permanent public URLs; everything that is
// not public (members / owner_only / anything unknown) goes private so the
// safe default is private, never public-by-accident.
export function resolveAccessModeForVisibility(visibility) {
  return String(visibility || "").trim().toLowerCase() === "public" ? "public" : "private";
}

export function normalizeAccessMode(mode, fallback = "public") {
  const v = String(mode || "").trim().toLowerCase();
  return ACCESS_MODES.includes(v) ? v : fallback;
}

export function bucketForAccessMode(mode) {
  return normalizeAccessMode(mode) === "private" ? RESOURCE_PRIVATE_BUCKET : RESOURCE_PUBLIC_BUCKET;
}

// ─── Object key ──────────────────────────────────────────────────────────────

function guessExt(mime) {
  if (mime === "image/jpeg" || mime === "image/jpg") return ".jpg";
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/gif") return ".gif";
  if (mime === "application/pdf") return ".pdf";
  if (mime === "text/plain") return ".txt";
  if (mime === "text/markdown") return ".md";
  if (mime === "text/csv") return ".csv";
  if (mime === "application/json") return ".json";
  return "";
}

function buildObjectKey({ file, folder }) {
  const ext = path.extname(file?.originalname || "") || guessExt(file?.mimetype);
  const name = `${Date.now()}-${crypto.randomUUID()}${ext || ""}`;
  return `${folder}/${name}`;
}

// ─── Upload ──────────────────────────────────────────────────────────────────
// Upload a resource file to the bucket dictated by accessMode. Returns the
// stored storage metadata. For PRIVATE objects, publicUrl is ALWAYS null — the
// caller must never persist or expose a public URL for private bytes. A failure
// is surfaced as a thrown error (the caller maps it to a clean HTTP envelope);
// there is NO silent public fallback for a private upload.
export async function uploadResourceObject(
  { file, accessMode = "private", verseId = null, folder = null } = {},
  client = supabaseAdmin
) {
  if (!file || !file.buffer) {
    const err = new Error("uploadResourceObject requires a file with a buffer");
    err.code = "FILE_REQUIRED";
    throw err;
  }
  const mode = normalizeAccessMode(accessMode, "private");
  const bucket = bucketForAccessMode(mode);
  const { data: origin, error: originError } = await client.storage.getBucket(bucket);
  if (originError || origin?.public !== false) {
    throw Object.assign(new Error("Private resource origin is required"), { code: "PRIVATE_STORAGE_UNAVAILABLE" });
  }
  const dir = folder || (verseId != null ? `verse/${verseId}/resources` : "verse/resources");
  const objectKey = buildObjectKey({ file, folder: dir });

  const { error } = await client.storage.from(bucket).upload(objectKey, file.buffer, {
    contentType: file.mimetype,
    upsert: false,
  });
  if (error) {
    // Distinguish "private bucket not provisioned" from a transient failure so
    // the service can return an actionable message instead of a generic 502.
    const message = String(error.message || "").toLowerCase();
    if (mode === "private" && (message.includes("not found") || message.includes("does not exist") || message.includes("bucket"))) {
      const e = new Error(`private resource bucket "${bucket}" is not available`);
      e.code = "PRIVATE_STORAGE_UNAVAILABLE";
      e.cause = error;
      throw e;
    }
    throw error;
  }

  let publicUrl = null;
  if (mode === "public") {
    const { data } = client.storage.from(bucket).getPublicUrl(objectKey);
    publicUrl = data?.publicUrl || null;
  }

  return {
    storage_bucket: bucket,
    storage_object_key: objectKey,
    // PRIVATE: never a public URL. PUBLIC: the permanent world-readable URL.
    storage_public_url: publicUrl,
    storage_access_mode: mode,
    mime_type: file?.mimetype || null,
    size_bytes: Number.isFinite(file?.size) ? Number(file.size) : null,
    original_filename: file?.originalname ? String(file.originalname).slice(0, 255) : null,
  };
}

// ─── Signed URL ──────────────────────────────────────────────────────────────
// Mint a short-lived signed URL for a private object. The CALLER must have
// already enforced canViewResource — this helper does NOT check permissions and
// must never be reachable on a path that skips that check. Returns null url on
// failure (the service maps that to a clean error) rather than throwing, so a
// transient storage hiccup cannot 500 the access endpoint.
export async function createResourceSignedUrl(
  { bucket, objectKey, expiresInSeconds = RESOURCE_SIGNED_URL_TTL_SECONDS } = {},
  client = supabaseAdmin
) {
  if (!bucket || !objectKey) {
    return { ok: false, code: "MISSING_OBJECT", url: null };
  }
  const ttl = Math.min(TTL_MAX, Math.max(TTL_MIN, Math.trunc(Number(expiresInSeconds) || RESOURCE_SIGNED_URL_TTL_SECONDS)));
  try {
    const { data, error } = await client.storage.from(bucket).createSignedUrl(objectKey, ttl);
    if (error || !data?.signedUrl) {
      logger.warn({ err: error, bucket }, "createResourceSignedUrl failed");
      return { ok: false, code: "SIGNED_URL_FAILED", url: null };
    }
    return {
      ok: true,
      url: data.signedUrl,
      expiresInSeconds: ttl,
      expiresAt: new Date(Date.now() + ttl * 1000).toISOString(),
    };
  } catch (err) {
    logger.warn({ err, bucket }, "createResourceSignedUrl threw");
    return { ok: false, code: "SIGNED_URL_FAILED", url: null };
  }
}

// ─── Delete (lifecycle support — not yet wired to a delete flow) ─────────────
// Best-effort byte removal. R6 resource deletion is still a soft status change
// (the row + object are retained); this exists so a future hard-delete/cleanup
// pass has a single tested removal path. Never throws on a missing object.
export async function deleteResourceObject({ bucket, objectKey } = {}, client = supabaseAdmin) {
  if (!bucket || !objectKey) return { ok: false, removed: 0 };
  try {
    const { error } = await client.storage.from(bucket).remove([objectKey]);
    if (error) {
      logger.warn({ err: error, bucket }, "deleteResourceObject failed");
      return { ok: false, removed: 0 };
    }
    return { ok: true, removed: 1 };
  } catch (err) {
    logger.warn({ err, bucket }, "deleteResourceObject threw");
    return { ok: false, removed: 0 };
  }
}

// ─── Storage metadata normalization ──────────────────────────────────────────
// Coerce a raw DB row's storage columns into a consistent shape, defaulting a
// missing/legacy storage_access_mode to 'public' (every pre-R6 file row was
// public-safe). Pure — no I/O.
export function normalizeStorageMetadata(row = {}) {
  const mode = normalizeAccessMode(row.storage_access_mode, "public");
  return {
    bucket: row.storage_bucket || null,
    objectKey: row.storage_object_key || null,
    publicUrl: row.storage_public_url || null,
    accessMode: mode,
    isPrivate: mode === "private",
    mimeType: row.mime_type || null,
    sizeBytes: Number.isFinite(Number(row.size_bytes)) ? Number(row.size_bytes) : null,
    originalFilename: row.original_filename || null,
  };
}
