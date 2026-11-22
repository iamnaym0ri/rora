// RORA MEDIA GATEWAY — REFERENCE FORMAT + TRUSTED URL RESOLVER
// ============================================================================
// Two jobs, deliberately in one file because they are inverses of each other:
//
//   mint    (bucket, objectKey)      -> https://api.rora…/media/v1/o/<ref>.<ext>
//   resolve https://<storage>/…      -> (bucket, objectKey)
//
// The second is the delicate one. It is the bridge for every historical Rora
// contract that persisted an absolute Storage URL and kept no object key — and
// a resolver that accepts a URL is one careless step away from being an open
// proxy. So it is built as a *parser*, never a fetcher:
//
//   · it never performs network I/O of any kind;
//   · it accepts only origins Rora has explicitly declared as its own Storage;
//   · it accepts exactly one path shape, `/storage/v1/object/public/<b>/<key>`;
//   · it refuses the signed and authenticated path shapes outright, so a signed
//     URL can never be laundered into a permanent public reference;
//   · it refuses any bucket that is not registered as public-serving;
//   · it refuses traversal, encoded traversal, control characters and
//     malformed percent-encoding rather than normalising them away.
//
// Anything it does not recognise is returned to the caller untouched. That is
// the whole provider policy in one sentence: a URL Rora cannot prove it owns is
// a URL Rora does not modify.

import crypto from "crypto";

import { logger } from "../shared/logger.js";
import {
  MEDIA_CONTRACT_VERSION,
  MEDIA_PUBLIC_OBJECT_PATH,
  bucketEntryForAlias,
  bucketEntryForName,
  extensionHintForKey,
  isSafeObjectKey,
} from "./mediaContract.js";

// ─── Origins ─────────────────────────────────────────────────────────────────

function normalizeOrigin(value) {
  const raw = String(value || "").trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * The Rora public origin that media URLs are minted against.
 *
 * This is the ONE piece of configuration the whole projection depends on, so it
 * fails soft: when nothing is configured the projection becomes the identity
 * function and media keeps rendering exactly as it does today. A missing
 * environment variable must never be able to blank every image in the product.
 */
export function mediaPublicOrigin() {
  return (
    normalizeOrigin(process.env.RORA_PUBLIC_MEDIA_ORIGIN)
    || normalizeOrigin(process.env.PUBLIC_API_URL)
    || normalizeOrigin(process.env.BASE_URL)
    || null
  );
}

/** The private upstream this gateway reads bytes from. Backend-only knowledge. */
export function storageOrigin() {
  return normalizeOrigin(process.env.SUPABASE_URL);
}

/**
 * Origins whose Storage URLs Rora recognises as its own.
 *
 * `SUPABASE_URL` is always trusted. `RORA_TRUSTED_STORAGE_ORIGINS` exists for
 * the migration windows where two are true at once — the managed origin that
 * historical rows still name, and the self-hosted origin they were rewritten
 * to — so a resolver does not go blind the moment the backend is repointed.
 */
export function trustedStorageOrigins() {
  // Verified historical Rora project in the OVH cutover inventory. Parsing it
  // grants no access: every projected object still needs current DB authority.
  const origins = new Set(["https://tsghhaohnxlbdsrawsbc.supabase.co"]);
  const primary = storageOrigin();
  if (primary) origins.add(primary);
  for (const candidate of String(process.env.RORA_TRUSTED_STORAGE_ORIGINS || "").split(",")) {
    const normalized = normalizeOrigin(candidate);
    if (normalized) origins.add(normalized);
  }
  return origins;
}

// ─── Signing ─────────────────────────────────────────────────────────────────
// The signature is not confidentiality — a public object key is not a secret,
// and it is already visible in the URL the browser uses today. It is integrity:
// it means the only object references the gateway will serve are references
// Rora itself minted, which is what stops /media from becoming a general
// "fetch bucket X key Y" instruction.

const TAG_BYTES = 16;
const DERIVATION_LABEL = "rora.media.reference.v1";

let signingKeyCache = null;

function deriveKey(material) {
  return crypto.createHmac("sha256", String(material)).update(DERIVATION_LABEL).digest();
}

function buildSigningKeys() {
  const primaryRaw = String(process.env.RORA_MEDIA_REFERENCE_SECRET || "").trim();
  const sessionSecret = String(process.env.SESSION_SECRET || "").trim();

  // A dedicated secret is preferred, but deriving from SESSION_SECRET means the
  // gateway works on every existing deployment with no new environment. The
  // derivation is one-way, so a media reference can never be replayed as a
  // session value and vice versa.
  const primary = primaryRaw ? deriveKey(primaryRaw) : (sessionSecret ? deriveKey(sessionSecret) : null);
  if (!primary) return null;

  // Previous secrets stay accepted for verification only, so a rotation does
  // not blank in-flight pages. Nothing is ever minted with them.
  const previous = String(process.env.RORA_MEDIA_REFERENCE_SECRET_PREVIOUS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean)
    .map(deriveKey);

  return { primary, accepted: [primary, ...previous] };
}

function signingKeys() {
  if (!signingKeyCache) signingKeyCache = buildSigningKeys();
  return signingKeyCache;
}

/** Test seam: signing material is read from env once. */
export function resetMediaReferenceKeys() {
  signingKeyCache = null;
}

export function isMediaReferenceConfigured() {
  return Boolean(signingKeys() && mediaPublicOrigin());
}

function b64url(buffer) {
  return Buffer.from(buffer).toString("base64url");
}

function tagFor(payload, key) {
  return crypto.createHmac("sha256", key).update(payload, "utf8").digest().subarray(0, TAG_BYTES);
}

function tagMatches(payload, presented) {
  const keys = signingKeys();
  if (!keys) return false;
  let presentedBytes;
  try {
    presentedBytes = Buffer.from(presented, "base64url");
  } catch {
    return false;
  }
  if (presentedBytes.length !== TAG_BYTES) return false;
  // Every accepted key is checked, and the loop is not short-circuited on a
  // length mismatch of the candidate, so verification cost does not vary with
  // how nearly correct the presented tag was.
  let matched = false;
  for (const key of keys.accepted) {
    if (crypto.timingSafeEqual(tagFor(payload, key), presentedBytes)) matched = true;
  }
  return matched;
}

// ─── Reference payload ───────────────────────────────────────────────────────
// `<version>|<alias>|<objectKey>` — parsed by index rather than by split, so a
// key containing the separator cannot shift the fields.

function encodePayload({ alias, objectKey }) {
  return `${MEDIA_CONTRACT_VERSION}|${alias}|${objectKey}`;
}

function decodePayload(payload) {
  const firstBar = payload.indexOf("|");
  if (firstBar < 0) return null;
  const secondBar = payload.indexOf("|", firstBar + 1);
  if (secondBar < 0) return null;
  const version = Number(payload.slice(0, firstBar));
  const alias = payload.slice(firstBar + 1, secondBar);
  const objectKey = payload.slice(secondBar + 1);
  if (version !== MEDIA_CONTRACT_VERSION) return null;
  if (!alias || !objectKey) return null;
  return { version, alias, objectKey };
}

/**
 * Mint the opaque reference segment for one object.
 *
 * Returns null rather than throwing when the object is not addressable through
 * the public route — an unregistered bucket, a private bucket, an unsafe key,
 * or unconfigured signing material. Callers treat null as "leave this alone".
 */
export function mintObjectReference({ bucket, objectKey } = {}) {
  const entry = bucketEntryForName(bucket);
  if (!entry || entry.serving !== "public") return null;
  if (!isSafeObjectKey(objectKey)) return null;
  const keys = signingKeys();
  if (!keys) return null;

  const payload = encodePayload({ alias: entry.alias, objectKey: String(objectKey) });
  const encoded = b64url(Buffer.from(payload, "utf8"));
  const tag = b64url(tagFor(payload, keys.primary));
  return `${encoded}.${tag}${extensionHintForKey(objectKey)}`;
}

/**
 * Verify a reference segment taken from a request path.
 *
 * Everything after the second dot is the cosmetic extension hint and is
 * discarded here: the served content type is decided by Storage metadata or by
 * domain metadata, never by what the URL claimed.
 */
export function parseObjectReference(reference) {
  const raw = String(reference || "");
  if (!raw || raw.length > 4096) return null;

  const firstDot = raw.indexOf(".");
  if (firstDot <= 0) return null;
  const rest = raw.slice(firstDot + 1);
  const secondDot = rest.indexOf(".");
  const encoded = raw.slice(0, firstDot);
  const tag = secondDot < 0 ? rest : rest.slice(0, secondDot);
  if (!encoded || !tag) return null;
  // base64url only. Anything else is refused before a single byte is decoded.
  if (!/^[A-Za-z0-9_-]+$/.test(encoded) || !/^[A-Za-z0-9_-]+$/.test(tag)) return null;

  let payload;
  try {
    payload = Buffer.from(encoded, "base64url").toString("utf8");
  } catch {
    return null;
  }
  if (!tagMatches(payload, tag)) return null;

  const decoded = decodePayload(payload);
  if (!decoded) return null;

  const entry = bucketEntryForAlias(decoded.alias);
  // The serving check is the belt to the signature's braces. A reference for a
  // private bucket is refused on the public route even if it verifies, because
  // no code path is ever allowed to mint one and serve it here.
  if (!entry || entry.serving !== "public") return null;
  if (!isSafeObjectKey(decoded.objectKey)) return null;

  return { bucket: entry.bucket, objectKey: decoded.objectKey, alias: entry.alias };
}

/** Build the full browser-facing URL for an already-minted reference. */
export function mediaUrlForReference(reference, { query = null } = {}) {
  const origin = mediaPublicOrigin();
  if (!origin || !reference) return null;
  const url = `${origin}${MEDIA_PUBLIC_OBJECT_PATH}/${reference}`;
  if (!query) return url;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `${url}?${encoded}` : url;
}

/**
 * An absolute URL on the Rora public origin for an ordinary application route.
 *
 * Used by the private media contracts, which are domain routes rather than
 * media references. They have to be absolute because the frontend transports
 * that carry them assert `^https?://` twice — once in the receipt parser and
 * once in the opener — and silently discard anything relative.
 */
export function roraApiUrl(pathname, { query = null } = {}) {
  const origin = mediaPublicOrigin();
  if (!origin || typeof pathname !== "string" || !pathname.startsWith("/")) return null;
  const url = `${origin}${pathname}`;
  if (!query) return url;
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === "") continue;
    search.set(key, String(value));
  }
  const encoded = search.toString();
  return encoded ? `${url}?${encoded}` : url;
}

// ─── Signed versions (REFINEMENT List 02 S2) ─────────────────────────────────
// A cache-buster `v` on a stable object name is product state (a Verse's
// `assets.cacheBuster`, a seed asset's processed time). The gateway signs it
// (`vs`) when it mints the URL, so only a version the server published earns
// the long-lived cache policy: a guessed future `v` cannot fill the edge with
// the old bytes. `vs` is never stored (canonicalizeMediaUrl keeps `v` only).
const VERSION_TAG_BYTES = 12;
const VERSION_MAX = 128;

function versionPayload({ bucket, objectKey, version }) {
  // Starts with "ver|", never with a reference payload's "<contract version>|", so neither tag can stand for the other.
  return `ver|${MEDIA_CONTRACT_VERSION}|${bucket}|${objectKey}|${version}`;
}

/** The `vs` tag for a version of one object, or null when it cannot be signed. */
export function signMediaVersion({ bucket, objectKey, version } = {}) {
  const value = String(version ?? "");
  if (!value || value.length > VERSION_MAX || !bucket || !objectKey) return null;
  const keys = signingKeys();
  if (!keys) return null;
  return b64url(tagFor(versionPayload({ bucket, objectKey, version: value }), keys.primary).subarray(0, VERSION_TAG_BYTES));
}

/** Did this server sign this version of this object (current or a previous key)? */
export function mediaVersionSigned({ bucket, objectKey, version, tag } = {}) {
  const value = String(version ?? "");
  const presented = String(tag ?? "");
  if (!value || value.length > VERSION_MAX || !/^[A-Za-z0-9_-]{16}$/.test(presented)) return false;
  const keys = signingKeys();
  if (!keys) return false;
  const bytes = Buffer.from(presented, "base64url");
  if (bytes.length !== VERSION_TAG_BYTES) return false;
  const payload = versionPayload({ bucket, objectKey, version: value });
  let matched = false;
  for (const key of keys.accepted) {
    if (crypto.timingSafeEqual(tagFor(payload, key).subarray(0, VERSION_TAG_BYTES), bytes)) matched = true;
  }
  return matched;
}

/** The full public media URL for a bucket/key pair, or null if not addressable. */
export function mediaUrlForObject({ bucket, objectKey, query = null } = {}) {
  const reference = mintObjectReference({ bucket, objectKey });
  if (!reference) return null;
  let carried = query;
  if (query?.v != null && query.v !== "") {
    const { vs: _unsigned, ...rest } = query;
    const tag = signMediaVersion({ bucket, objectKey, version: query.v });
    carried = tag ? { ...rest, vs: tag } : rest;
  }
  return mediaUrlForReference(reference, { query: carried });
}

// ─── Trusted Storage URL resolver ────────────────────────────────────────────

const PUBLIC_OBJECT_PREFIX = "/storage/v1/object/public/";
// Path shapes that must never resolve. Listed explicitly rather than inferred,
// because "anything that is not the public prefix" would silently start
// accepting a future Storage path shape nobody reviewed.
const REFUSED_OBJECT_PREFIXES = Object.freeze([
  "/storage/v1/object/sign/",
  "/storage/v1/object/authenticated/",
  "/storage/v1/object/upload/",
  "/storage/v1/render/",
]);

function decodeSegmentStrictly(segment) {
  // A key that arrives percent-encoded is decoded exactly once. If decoding
  // reveals a separator, a traversal, or a control character, the URL is
  // refused — the decoded form is never repaired and never re-encoded.
  let decoded;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return null;
  }
  if (decoded.includes("/") || decoded.includes("\\")) return null;
  if (decoded === "." || decoded === "..") return null;
  if (/[\u0000-\u001f\u007f]/.test(decoded)) return null;
  return decoded;
}

/**
 * Map a historical absolute Rora Storage URL back to (bucket, objectKey).
 *
 * Returns null for every URL this function cannot prove is a public object in a
 * Rora-owned public bucket on a Rora-declared Storage origin. Provider URLs,
 * user links, signed URLs, private buckets, and unknown hosts all take that
 * path — and a null result always means "do not transform", never "try harder".
 */
export function resolveTrustedStorageUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 8192) return null;

  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (!trustedStorageOrigins().has(url.origin)) return null;

  const pathname = url.pathname;
  for (const refused of REFUSED_OBJECT_PREFIXES) {
    if (pathname.startsWith(refused)) return null;
  }
  if (!pathname.startsWith(PUBLIC_OBJECT_PREFIX)) return null;

  const tail = pathname.slice(PUBLIC_OBJECT_PREFIX.length);
  if (!tail) return null;

  const segments = tail.split("/");
  const bucketSegment = decodeSegmentStrictly(segments.shift());
  if (!bucketSegment || segments.length === 0) return null;

  const entry = bucketEntryForName(bucketSegment);
  if (!entry || entry.serving !== "public") return null;

  const keySegments = [];
  for (const segment of segments) {
    // An empty segment means a `//` in the path: ambiguous, so refused.
    if (segment === "") return null;
    const decoded = decodeSegmentStrictly(segment);
    if (decoded === null) return null;
    keySegments.push(decoded);
  }
  const objectKey = keySegments.join("/");
  if (!isSafeObjectKey(objectKey)) return null;

  return { bucket: entry.bucket, objectKey, origin: url.origin, search: url.search };
}

/**
 * Recognise a URL this backend previously minted, and recover the object.
 *
 * This is the inverse of projection, and it is what makes projection safe on
 * contracts where the browser sends media back — a client that reposts a
 * rendered media URL must not persist a gateway URL into the database.
 */
export function resolveOwnMediaUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const origin = mediaPublicOrigin();
  if (!origin || url.origin !== origin) return null;
  if (!url.pathname.startsWith(`${MEDIA_PUBLIC_OBJECT_PATH}/`)) return null;
  const reference = url.pathname.slice(MEDIA_PUBLIC_OBJECT_PATH.length + 1);
  if (!reference || reference.includes("/")) return null;
  const parsed = parseObjectReference(reference);
  if (!parsed) return null;
  return { ...parsed, search: url.search };
}

// ─── Boot-time visibility ────────────────────────────────────────────────────
// The gateway fails soft, which means a misconfiguration is invisible unless it
// says so once. This is called from the router mount rather than at import so a
// script that imports the module does not log a warning it cannot act on.
export function logMediaGatewayConfiguration() {
  const origin = mediaPublicOrigin();
  const upstream = storageOrigin();
  if (!origin) {
    logger.warn(
      { hint: "set RORA_PUBLIC_MEDIA_ORIGIN, PUBLIC_API_URL or BASE_URL" },
      "[media] no public media origin configured — media projection is disabled and Storage URLs will still reach browsers",
    );
  }
  if (!signingKeys()) {
    logger.warn(
      { hint: "set RORA_MEDIA_REFERENCE_SECRET or SESSION_SECRET" },
      "[media] no media reference signing material — media projection is disabled",
    );
  }
  logger.info(
    {
      publicOrigin: origin,
      upstreamHost: upstream ? new URL(upstream).host : null,
      trustedStorageOrigins: trustedStorageOrigins().size,
      enabled: isMediaReferenceConfigured(),
    },
    "[media] gateway configuration",
  );
}
