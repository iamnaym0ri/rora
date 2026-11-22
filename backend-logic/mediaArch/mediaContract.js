// RORA MEDIA GATEWAY — FROZEN CONTRACT
// ============================================================================
// The browser-facing shape of Rora media. Everything in this file is the part
// other executors migrate against, so it changes only by an explicit decision,
// never as a side effect of an implementation edit.
//
// The governing rule of the private data plane is that the browser talks to
// Rora and Rora talks to the infrastructure. A browser must therefore never
// need to know:
//
//     the Storage hostname, the Supabase project identity, the bucket name,
//     the private object key, or a signed Storage URL
//
// in order to render a picture. What it gets instead is a Rora URL on the Rora
// public origin. The two halves of that contract are deliberately different
// shapes, because they answer different questions:
//
//   PUBLIC   /media/v1/o/<reference>      "which object" — no viewer, no expiry
//   PRIVATE  <domain route>/content      "may THIS viewer read THIS entity"
//
// The public reference is a signed, stateless pointer to bytes that are already
// world-readable; signing exists so the route can never be turned into a
// "fetch any bucket and key" primitive, not to keep the key secret.
//
// The private routes are NOT media references at all. They live inside the
// domain that owns the authority — Resource Core stays Resource Core, Channel
// Hub stays Channel Hub — and they re-run that authority on every byte request.
// There is deliberately no private media token anywhere in this design: a URL
// that is a bearer capability is exactly the thing the signed Storage URL
// already was, and replacing one bearer URL with another would move the leak
// rather than close it.

import path from "path";

// ─── Versioning ──────────────────────────────────────────────────────────────
// The version rides inside the reference payload AND in the path, so a future
// v2 can be served beside v1 without invalidating anything already rendered.
export const MEDIA_CONTRACT_VERSION = 1;

export const MEDIA_ROUTE_MOUNT = "/media";
export const MEDIA_PUBLIC_OBJECT_PATH = "/media/v1/o";

// Route tails owned by the two private domains. Declared here so the contract
// test and the Codex handoff read one list rather than three route files.
export const RESOURCE_CONTENT_ROUTE = "/:id/resources/:resourceId/content";
export const CHANNEL_HUB_ATTACHMENT_CONTENT_ROUTE =
  "/:id/channel-hub/messages/:messageId/attachments/:attachmentId/content";

// ─── Bucket alias registry ───────────────────────────────────────────────────
// A browser never sees a bucket NAME. It sees a one-character alias, and only
// the backend knows what that alias resolves to. This is what lets Storage move
// — or a bucket be renamed — without changing a single browser contract.
//
// `serving` is the important column: only a bucket marked `public` may be
// reached through the public /media route. The private buckets are registered
// so that a mis-minted reference is *recognised and refused* rather than
// silently treated as an unknown alias.
const BUCKET_ALIASES = Object.freeze({
  m: Object.freeze({
    alias: "m",
    envVar: "SUPABASE_MEDIA_BUCKET",
    fallback: "rora-media",
    serving: "public",
  }),
  r: Object.freeze({
    alias: "r",
    envVar: "SUPABASE_RESOURCE_PRIVATE_BUCKET",
    fallback: "rora-resource-private",
    serving: "private",
  }),
  c: Object.freeze({
    alias: "c",
    envVar: "SUPABASE_CHANNEL_HUB_PRIVATE_BUCKET",
    // No fallback on purpose: privateAttachmentStorage refuses to operate when
    // this is unset, and inventing a default here would let a misconfigured
    // deployment address a bucket the attachment layer itself will not use.
    fallback: null,
    serving: "private",
  }),
});

let registryCache = null;

function buildRegistry() {
  const byAlias = new Map();
  const byBucket = new Map();
  for (const spec of Object.values(BUCKET_ALIASES)) {
    const configured = String(process.env[spec.envVar] || "").trim();
    const bucket = configured || spec.fallback;
    if (!bucket) continue;
    const entry = Object.freeze({ alias: spec.alias, bucket, serving: spec.serving });
    byAlias.set(spec.alias, entry);
    // First writer wins: if two aliases were ever misconfigured onto one bucket
    // name, the earlier (public) alias is the one a URL resolves back to, and
    // the duplicate is simply not reverse-addressable. Never throw at import.
    if (!byBucket.has(bucket)) byBucket.set(bucket, entry);
  }
  return { byAlias, byBucket };
}

function registry() {
  if (!registryCache) registryCache = buildRegistry();
  return registryCache;
}

/** Test seam: the registry reads env once, and env changes between cases. */
export function resetMediaBucketRegistry() {
  registryCache = null;
}

export function bucketEntryForAlias(alias) {
  return registry().byAlias.get(String(alias || "")) || null;
}

export function bucketEntryForName(bucket) {
  return registry().byBucket.get(String(bucket || "")) || null;
}

export function publicServingBuckets() {
  return [...registry().byAlias.values()].filter((e) => e.serving === "public").map((e) => e.bucket);
}

// ─── Object key rules ────────────────────────────────────────────────────────
// The key inside a reference is signed, so it cannot be tampered with in
// transit. These rules exist for the OTHER direction: a key that arrives from a
// historical database URL, before it is ever signed into a reference. Anything
// that could climb out of its bucket, smuggle a header, or address a different
// path shape is refused here rather than being normalised into something that
// looks safe.
const MAX_OBJECT_KEY_LENGTH = 1024;

export function isSafeObjectKey(value) {
  const key = String(value ?? "");
  if (!key || key.length > MAX_OBJECT_KEY_LENGTH) return false;
  if (key.startsWith("/")) return false;
  // Control characters, including the CR/LF that would matter if a key ever
  // reached a response header, and the NUL that truncates C-level string APIs.
  if (/[\u0000-\u001f\u007f]/.test(key)) return false;
  if (key.includes("\\")) return false;
  if (key.includes("//")) return false;
  // Traversal, in the only two forms a path can express it.
  if (key.split("/").some((segment) => segment === "." || segment === "..")) return false;
  return true;
}

// ─── Filename safety ─────────────────────────────────────────────────────────
// Content-Disposition is a response header built from data. A filename that
// carries CR/LF splits the response; one that carries a quote escapes the
// quoted-string. Neither is ever repaired into something usable — it is
// replaced by a safe fallback.
const DISPOSITION_FALLBACK = "download";

export function safeDispositionFilename(value, { fallback = DISPOSITION_FALLBACK } = {}) {
  const raw = String(value ?? "").trim();
  if (!raw) return fallback;
  // Take the basename only: a caller may hand us a whole object key, and the
  // directory part is infrastructure detail that has no business in a header.
  const base = raw.split("/").pop().split("\\").pop();
  const stripped = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/["\\]/g, "")
    .trim();
  if (!stripped || stripped === "." || stripped === "..") return fallback;
  return stripped.slice(0, 200);
}

/**
 * Build a full Content-Disposition value.
 *
 * Both forms are emitted: a quoted ASCII fallback for old clients and RFC 5987
 * `filename*` for everything else, so a Unicode name survives without ever
 * putting a non-ASCII byte in the plain parameter.
 */
export function contentDispositionHeader(type, filename) {
  const disposition = type === "attachment" ? "attachment" : "inline";
  const safe = safeDispositionFilename(filename);
  const ascii = safe.replace(/[^\x20-\x7e]/g, "_") || DISPOSITION_FALLBACK;
  const encoded = encodeURIComponent(safe);
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

// ─── Extension hint ──────────────────────────────────────────────────────────
// The reference carries the object's extension as a cosmetic suffix. It is
// never read back — the served type comes from Storage metadata or from domain
// metadata — but two existing consumers decide "is this a video?" by pattern
// matching the URL (the Admin content screen and the saved-content presenter),
// and an extensionless URL would silently reclassify every video as an image.
const EXT_RE = /^\.[A-Za-z0-9]{1,8}$/;

export function extensionHintForKey(objectKey) {
  const ext = path.extname(String(objectKey || ""));
  return EXT_RE.test(ext) ? ext.toLowerCase() : "";
}

// Shared eligibility comes from current anonymous resource authority, never
// uploader identity or a guess about sensitivity. Browser reuse revalidates;
// the edge may reuse genuinely public bytes until invalidated or expired.
// Viewer-dependent responses remain private. A version never grants access.
//
// REFINEMENT List 02 S2 (owner: "a background image that stays the same for
// months gets fetched on every page load"). A VERSIONED URL names bytes that can
// never change, so a device may reuse them without asking:
//   - a write-once object: every upload path stores under a fresh random name
//     (`<folder>/<uuid>[.ext]`, `upsert: false`), so a new pfp, banner,
//     background, hero, cover or post image is a new object and a new URL;
//   - a stable operator object (predefined Verse visuals, Aesthetic seed images)
//     whose URL carries a cache-buster `v` the server signed (`vs`): a bump is a
//     new URL, and nobody can mint a future one to warm the edge with old bytes.
// Public versioned bytes: the device keeps them 7 days without a request; the
// edge keeps its 3,600 s (it is what bounds a removed object's edge lifetime
// while purges are failing: infra/cloudflare/purge-runbook.md). Private
// versioned bytes: the device keeps them 1 day, never the edge. Everything else
// (an unsigned `v` on a stable name, no `v`) keeps the policy it had.
export const IMMUTABLE_PUBLIC_MAX_AGE = 604800;
export const IMMUTABLE_PRIVATE_MAX_AGE = 86400;
export const CACHE_POLICY = Object.freeze({
  PUBLIC_VERSIONED: "public, max-age=0, s-maxage=3600, must-revalidate",
  PUBLIC_REVALIDATE: "public, max-age=0, s-maxage=300, must-revalidate",
  PRIVATE: "private, no-store, max-age=0, must-revalidate",
  PUBLIC_IMMUTABLE: `public, max-age=${IMMUTABLE_PUBLIC_MAX_AGE}, s-maxage=3600, immutable`,
  PRIVATE_IMMUTABLE: `private, max-age=${IMMUTABLE_PRIVATE_MAX_AGE}, immutable`,
});
export function publicCacheControl({ versioned = false, immutable = false, cacheUntil = null, now = Date.now() } = {}) {
  const remaining = cacheUntil === null ? Infinity : Math.floor((Date.parse(cacheUntil) - now) / 1000);
  if (Number.isNaN(remaining) || remaining < 1) return CACHE_POLICY.PRIVATE;
  if (immutable) {
    // An independent source review that ends sooner bounds the device's copy too.
    const browser = Math.min(remaining, IMMUTABLE_PUBLIC_MAX_AGE);
    return `public, max-age=${browser}, s-maxage=${Math.min(remaining, 3600)}, immutable`;
  }
  const edge = Math.min(remaining, versioned ? 3600 : 300);
  return `public, max-age=0, s-maxage=${edge}, must-revalidate`;
}

// The last path segment of every object an upload path has ever written. Each
// shape is write-once: its writer minted a fresh random part for every upload
// and stored it with `upsert: false` (Storage refuses to replace a name).
//   <uuid>[.ext]                     staged uploads, operator imports, resources
//                                    and attachments (since 6beda3486, Sep 2026)
//   <ms time>-<uuid>[.ext]           shared/mediaUpload.js uploadToBucket and the
//                                    Resource uploads, Jan-Sep 2026 (0c8f0d769,
//                                    692571adf; replaced by staging in 6beda3486)
//   <ms time>-<uuid>-<legacy name>   scripts/migrate_uploads_to_supabase.js
//                                    (0c8f0d769): the pre-Supabase disk name kept
//                                    behind a fresh time + uuid
// REFINEMENT List 02 follow-up: no code, past or present, wrote any of these
// names twice. The only `upsert: true` writes were seed images named by a hash
// (scripts/primeSeedEmb.js) and infrastructure probes; the one Storage copy
// (the old DM forward) wrote a fresh `<uuid>-<name>` key; nothing ever called
// Storage update or move. Every other name keeps its old policy.
const UUID_PART = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const WRITE_ONCE_NAME = new RegExp(
  `^(?:${UUID_PART}(?:\\.[a-z0-9]{1,8})?|[0-9]{13}-${UUID_PART}(?:\\.[a-z0-9]{1,8}|-[A-Za-z0-9._-]{1,200})?)$`,
  "i",
);
export function isWriteOnceObjectKey(objectKey) {
  const base = String(objectKey || "").split("/").pop();
  return WRITE_ONCE_NAME.test(base);
}
export const SHARED_MEDIA_STREAM_LIMIT_MS = 30_000;

// ─── Cross-origin resource policy ────────────────────────────────────────────
// helmet's default is `same-origin`, which would block every <img> on
// rorasocial.com that points at api.rorasocial.com — the exact request this
// gateway exists to serve. Public bytes are world-readable and get
// `cross-origin`, matching what the Storage origin does today. Private bytes
// get `same-site`, so rorasocial.com may embed them and an unrelated site
// cannot.
export const CORP = Object.freeze({
  PUBLIC: "cross-origin",
  PRIVATE: "same-site",
});

export function privateCorpPolicy() {
  const configured = String(process.env.RORA_MEDIA_PRIVATE_CORP || "").trim().toLowerCase();
  return configured === "cross-origin" || configured === "same-origin" ? configured : CORP.PRIVATE;
}

// ─── Failure vocabulary ──────────────────────────────────────────────────────
// Every refusal on a media path is one of these. Note what is NOT here: there
// is no code that distinguishes "this reference is malformed" from "this object
// does not exist" on the public route, and none that distinguishes "you may not
// see this" from "this is not here" on a private route. Both collapse to
// NOT_FOUND on the wire so the gateway cannot be used as an oracle.
export const MEDIA_ERROR = Object.freeze({
  NOT_FOUND: "MEDIA_NOT_FOUND",
  RANGE_NOT_SATISFIABLE: "MEDIA_RANGE_NOT_SATISFIABLE",
  UPSTREAM_UNAVAILABLE: "MEDIA_UPSTREAM_UNAVAILABLE",
  UPSTREAM_TIMEOUT: "MEDIA_UPSTREAM_TIMEOUT",
  NOT_CONFIGURED: "MEDIA_NOT_CONFIGURED",
});

export const MEDIA_ERROR_STATUS = Object.freeze({
  [MEDIA_ERROR.NOT_FOUND]: 404,
  [MEDIA_ERROR.RANGE_NOT_SATISFIABLE]: 416,
  [MEDIA_ERROR.UPSTREAM_UNAVAILABLE]: 502,
  [MEDIA_ERROR.UPSTREAM_TIMEOUT]: 504,
  [MEDIA_ERROR.NOT_CONFIGURED]: 503,
});

// ─── Media classification ────────────────────────────────────────────────────
// The projection has to answer one question about every URL it meets, and
// getting it wrong in either direction is a real failure: rewriting a provider
// URL would break licensing and hotlink terms, and failing to rewrite a Rora
// URL leaves the Storage host in the browser.
export const MEDIA_CLASS = Object.freeze({
  RORA_STORAGE: "rora_storage",
  RORA_BACKEND_LOCAL: "rora_backend_local",
  RORA_MEDIA_REFERENCE: "rora_media_reference",
  EXTERNAL_PROVIDER: "external_provider",
  EXTERNAL_LINK: "external_link",
  NOT_A_URL: "not_a_url",
});

// Provider hosts are recorded for classification and reporting only. Nothing in
// this system transforms them; the list exists so a report can state how many
// provider URLs were deliberately left alone rather than guessing.
export const KNOWN_PROVIDER_HOSTS = Object.freeze([
  "images.pexels.com",
  "www.pexels.com",
  "i.pinimg.com",
  "media.giphy.com",
  "media0.giphy.com",
  "media1.giphy.com",
  "media2.giphy.com",
  "media3.giphy.com",
  "media4.giphy.com",
  "i.giphy.com",
  "images.unsplash.com",
  "plus.unsplash.com",
]);
