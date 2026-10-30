// VERSE RESOURCES — R1 Resource Type Registry (backend, PURE code-config)
// Owner: the single source of truth for the v1 resource type vocabulary and
// each type's input/storage/MIME policy. This is a CODE config module, NOT a
// DB-backed type table (R0 §5.14 / brief §6.1).
//
// V1 resource types: link, text, file, image, pdf.
// `file`, `image`, and `pdf` are PUBLIC-SAFE ONLY — there is no signed/private
// URL layer in v1, so their bytes are world-readable by public URL. Visibility
// gates listing/discovery, never the raw bytes. (R1 report §9 Storage Stance.)

import { normalizeChannelHubAccountUrl } from "../schemas/channelHubAccountUrlPolicy.js";

export const RESOURCE_TYPES = Object.freeze(["link", "text", "file", "image", "pdf"]);

export const RESOURCE_VISIBILITIES = Object.freeze(["owner_only", "members", "public"]);
export const RESOURCE_STATUSES = Object.freeze(["active", "archived", "deleted"]);
export const RESOURCE_MODERATION_STATUSES = Object.freeze(["clean", "removed"]);

// Default, deliberately constrained v1 file ceiling. Resources get their OWN
// limit — they do NOT silently inherit the 8 MB post cap or the 3-file chat
// cap (R0 §6 Storage limits / brief §6.6). Mirrored by `uploadResource` multer.
export const RESOURCE_MAX_SIZE_BYTES = 12 * 1024 * 1024; // 12 MB

const IMAGE_MIME = Object.freeze([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
]);

// Constrained, safe generic-file set. No executables, no html, no svg (svg can
// carry script). pdf is its own type below.
const FILE_MIME = Object.freeze([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "application/json",
]);

const PDF_MIME = Object.freeze(["application/pdf"]);

// Canonical per-type policy. previewKind is an advisory hint for later UI
// phases (R2/R3); R1 stores it but renders nothing.
const REGISTRY = Object.freeze({
  link: Object.freeze({
    key: "link",
    label: "Link",
    requiresUrl: true,
    requiresText: false,
    requiresStorage: false,
    allowedMimeTypes: Object.freeze([]),
    maxSizeBytes: null,
    publicSafeOnly: false,
    previewKind: "link",
  }),
  text: Object.freeze({
    key: "text",
    label: "Text note",
    requiresUrl: false,
    requiresText: true,
    requiresStorage: false,
    allowedMimeTypes: Object.freeze([]),
    maxSizeBytes: null,
    publicSafeOnly: false,
    previewKind: "text",
  }),
  file: Object.freeze({
    key: "file",
    label: "File",
    requiresUrl: false,
    requiresText: false,
    requiresStorage: true,
    allowedMimeTypes: FILE_MIME,
    maxSizeBytes: RESOURCE_MAX_SIZE_BYTES,
    publicSafeOnly: true,
    previewKind: "download",
  }),
  image: Object.freeze({
    key: "image",
    label: "Image",
    requiresUrl: false,
    requiresText: false,
    requiresStorage: true,
    allowedMimeTypes: IMAGE_MIME,
    maxSizeBytes: RESOURCE_MAX_SIZE_BYTES,
    publicSafeOnly: true,
    previewKind: "image",
  }),
  pdf: Object.freeze({
    key: "pdf",
    label: "PDF",
    requiresUrl: false,
    requiresText: false,
    requiresStorage: true,
    allowedMimeTypes: PDF_MIME,
    maxSizeBytes: RESOURCE_MAX_SIZE_BYTES,
    publicSafeOnly: true,
    previewKind: "pdf",
  }),
});

export function isKnownResourceType(type) {
  return typeof type === "string" && Object.prototype.hasOwnProperty.call(REGISTRY, type);
}

export function getResourceTypeDef(type) {
  return isKnownResourceType(type) ? REGISTRY[type] : null;
}

export function listResourceTypeDefs() {
  return RESOURCE_TYPES.map((t) => REGISTRY[t]);
}

// The union of every storage-backed type's allowed MIME set. `uploadResource`
// multer enforces this at the edge; the service re-checks per-type below.
export function allAllowedStorageMimeTypes() {
  const set = new Set();
  for (const t of RESOURCE_TYPES) {
    for (const m of REGISTRY[t].allowedMimeTypes) set.add(String(m).toLowerCase());
  }
  return Array.from(set);
}

export function isMimeAllowedForType(type, mime) {
  const def = getResourceTypeDef(type);
  if (!def || !def.requiresStorage) return false;
  const normalized = String(mime || "").toLowerCase().trim();
  if (!normalized) return false;
  return def.allowedMimeTypes.includes(normalized);
}

export function requiresStorage(type) {
  const def = getResourceTypeDef(type);
  return !!def && def.requiresStorage === true;
}

export function isPublicSafeOnly(type) {
  const def = getResourceTypeDef(type);
  return !!def && def.publicSafeOnly === true;
}

// Validate that a (already-resolved) resource shape satisfies its type's
// content requirement. PURE — no DB, no upload. `hasText` lets the caller
// account for a text body carried in metadata as well as description.
export function validateResourceTypeContent(type, { url = null, hasText = false, hasStorage = false } = {}) {
  const def = getResourceTypeDef(type);
  if (!def) return { ok: false, code: "UNKNOWN_RESOURCE_TYPE", error: `unknown resource_type "${type}"` };

  if (def.requiresUrl && !(typeof url === "string" && url.trim().length > 0)) {
    return { ok: false, code: "URL_REQUIRED", error: "link resources require a url" };
  }
  // PS-SEC-API-056 (server half of android PS-SEC-WEB-402): a link opens
  // outside Rora, so only an absolute http(s) address without credentials is
  // stored. javascript:, data:, file:, scheme-relative and malformed values fail.
  if (def.requiresUrl && !safeResourceUrl(url)) {
    return { ok: false, code: "URL_INVALID", error: "link resources need an http or https address without credentials" };
  }
  if (def.requiresText && !hasText) {
    return { ok: false, code: "TEXT_REQUIRED", error: "text resources require a body (description or metadata.body)" };
  }
  if (def.requiresStorage && !hasStorage) {
    return { ok: false, code: "STORAGE_REQUIRED", error: `${type} resources require an uploaded file` };
  }
  return { ok: true };
}

/**
 * PS-SEC-API-056: the link address a resource may carry or project, or null.
 * The Channel Hub account-link policy (absolute http/https, no credentials, no
 * control or unsafe characters), so every Verse link follows one rule.
 */
export function safeResourceUrl(url) {
  if (typeof url !== "string") return null;
  const normalized = normalizeChannelHubAccountUrl(url, { allowRelative: false });
  return normalized || null;
}
