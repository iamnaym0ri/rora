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

// ─── Cache policy ────────────────────────────────────────────────────────────
// Public object keys are minted as `<timestamp>-<uuid><ext>`, so REPLACING an
// image produces a new key and a new URL. That is what the old policy called
// immutable, and for replacement it was true. It was not true for DELETION,
// which is the case the policy did not model: the bytes at that URL do change —
// they stop existing — and `immutable, max-age=31536000` told every cache not
// to ask again for a year.
//
// Two windows have to be reasoned about separately, because only one of them
// can be invalidated:
//
//   `max-age`   governs BROWSERS. A CDN purge cannot reach a browser, so after
//               a delete this window is the floor on how long a copy can still
//               be shown. It must stay short.
//   `s-maxage`  governs SHARED caches (Cloudflare). This one IS purgeable, so
//               it can stay generous — it keeps the edge hit rate — and a purge
//               that fails still self-heals when it expires.
//
// So versioning decides how long the EDGE may hold bytes, not whether a browser
// may hold them forever:
//   ?v= present  → this URL identifies exact bytes → long edge TTL, short
//                  browser TTL
//   no ?v=       → the URL may be a stable alias → short on both
//   private      → no store at all, and Vary: Cookie so no shared cache can
//                  ever serve one viewer's bytes to another
//
// `stale-while-revalidate` is deliberately absent. It let a cache serve a
// KNOWN-STALE copy for 24h after max-age expired while it revalidated in the
// background, which silently made the unversioned window a day rather than the
// five minutes its max-age advertised.
// The edge number is deliberately conservative for now. An object stops being
// public through NINE different conditions — deleted, archived, deactivated,
// moderated, verse gone private, verse deactivated, author hidden, resource
// unpublished, suppression state — and only ONE of them currently dispatches a
// purge. Until the rest are wired, this TTL is the only bound on the other
// eight, so it is set to an hour rather than a day. Raise it once the deletion
// paths call `cdnPurge` and a purge token exists; the hit rate barely moves,
// because repeat requests for the same image cluster in time.
export const CACHE_POLICY = Object.freeze({
  PUBLIC_VERSIONED: "public, max-age=300, s-maxage=3600",
  PUBLIC_REVALIDATE: "public, max-age=60, s-maxage=300",
  PRIVATE: "private, no-store, max-age=0, must-revalidate",
});

export function publicCacheControl({ versioned = false } = {}) {
  return versioned ? CACHE_POLICY.PUBLIC_VERSIONED : CACHE_POLICY.PUBLIC_REVALIDATE;
}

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
