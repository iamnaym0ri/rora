// ONE MEDIA-CLASS TABLE (media safety M02.1, launch policy mediaSafety.v1)
// ============================================================================
// Every upload surface reads the same table: the multer parsers decide what a
// request may carry, `prepareUploadBytes` validates the bytes, `stageMediaUpload`
// refuses anything the table does not know, and media admission derives the
// class and the required screening capabilities from it. Before this table the
// chat parser and the byte validator accepted video/quicktime while the storage
// bucket refused it, and the refusal surfaced as a generic 500 (iPhone incident
// 779e7900…). A MIME type is admitted end to end only when it is listed here AND
// the private bucket's allowlist carries it (DB workstream migration).
//
// Classes follow IMPLEMENTATION-CONTRACTS.md §1. `animated_image` is not a MIME
// property: it is decided from the bytes (GIF frame count, WebP ANIM flag).
// The worker reads `framesTotal` from its own decoder; the class here only
// labels the admission object.

export const MEDIA_CLASS = Object.freeze({
  IMAGE: "image",
  ANIMATED_IMAGE: "animated_image",
  VIDEO: "video",
  AUDIO: "audio",
  PDF: "pdf",
  TEXT: "text",
});

/** Canonical MIME → { class, ext }. Aliases normalize to their canonical key. */
const TABLE = Object.freeze({
  "image/jpeg": { class: MEDIA_CLASS.IMAGE, ext: ".jpg", format: "jpeg" },
  "image/png": { class: MEDIA_CLASS.IMAGE, ext: ".png", format: "png" },
  "image/webp": { class: MEDIA_CLASS.IMAGE, ext: ".webp", format: "webp", mayAnimate: true },
  "image/gif": { class: MEDIA_CLASS.IMAGE, ext: ".gif", format: "gif", mayAnimate: true },
  "video/mp4": { class: MEDIA_CLASS.VIDEO, ext: ".mp4" },
  "video/quicktime": { class: MEDIA_CLASS.VIDEO, ext: ".mov" },
  "video/webm": { class: MEDIA_CLASS.VIDEO, ext: ".webm" },
  "audio/mpeg": { class: MEDIA_CLASS.AUDIO, ext: ".mp3" },
  "audio/wav": { class: MEDIA_CLASS.AUDIO, ext: ".wav" },
  "audio/ogg": { class: MEDIA_CLASS.AUDIO, ext: ".ogg" },
  "application/pdf": { class: MEDIA_CLASS.PDF, ext: ".pdf" },
  "text/plain": { class: MEDIA_CLASS.TEXT, ext: ".txt" },
  "text/markdown": { class: MEDIA_CLASS.TEXT, ext: ".md" },
  "text/csv": { class: MEDIA_CLASS.TEXT, ext: ".csv" },
  "application/json": { class: MEDIA_CLASS.TEXT, ext: ".json" },
});

const ALIASES = Object.freeze({ "image/jpg": "image/jpeg", "audio/mp3": "audio/mpeg" });

/** Lower-cased, parameter-free, alias-resolved MIME, or "" when absent. */
export function normalizeMime(value) {
  const base = String(value || "").split(";", 1)[0].trim().toLowerCase();
  return ALIASES[base] || base;
}

export function mediaEntry(mime) {
  return TABLE[normalizeMime(mime)] || null;
}

/** The static class of a MIME type (never `animated_image`), or null when unknown. */
export function mediaClassForMime(mime) {
  return mediaEntry(mime)?.class || null;
}

export function extensionForMime(mime) {
  return mediaEntry(mime)?.ext || "";
}

// ─── Surface allowlists (raw header values, aliases included where a surface
//     historically accepted them, so no existing client request changes) ─────

const withAliases = (canonical) => Object.freeze(new Set([
  ...canonical,
  ...Object.entries(ALIASES).filter(([, target]) => canonical.includes(target)).map(([alias]) => alias),
]));

export const IMAGE_MIME = Object.freeze(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export const SURFACE_MIME = Object.freeze({
  // Main posts and the legacy post uploader (publication gate owns screening).
  post: Object.freeze(new Set([...IMAGE_MIME, "video/mp4", "video/webm"])),
  // Main DMs, Look Into, Verse DM and Verse chat: images and video only.
  // QuickTime is admitted together with private admission (the bucket
  // allowlist change ships with it). Audio, PDF and plain text are refused at
  // the parser (D-010): the private `rora-media` bucket has never accepted
  // them, so they never worked, and no automated screening exists for them.
  // Enabling them later is a deliberate owner decision (bucket allowlist +
  // this set + a human-review admission policy), not a side effect.
  chat: withAliases([...IMAGE_MIME, "video/mp4", "video/webm", "video/quicktime"]),
  resource: withAliases([...IMAGE_MIME, "application/pdf", "text/plain", "text/markdown", "text/csv", "application/json"]),
  verseGeneration: withAliases([...IMAGE_MIME]),
  channelHub: Object.freeze(new Set([...IMAGE_MIME, "application/pdf", "text/plain"])),
  // Profile picture/banner/background and group avatars: still images only.
  // Video on a profile field is refused (M04.4).
  profileImage: withAliases([...IMAGE_MIME]),
});

/**
 * Release 2.2.19i: whether a stored upload is the type its client declared. The decoder stores an uploaded ANIMATED
 * GIF as animated WebP (shared/uploadBytes.js), so a stage declared `image/gif` whose stored object is `image/webp`
 * of class `animated_image` is the same upload. Every other pair must match exactly.
 */
export function storedMimeMatches(stored, declared, mediaClass) {
  const s = normalizeMime(stored), d = normalizeMime(declared);
  return Boolean(s) && (s === d || (d === "image/gif" && s === "image/webp" && mediaClass === MEDIA_CLASS.ANIMATED_IMAGE));
}

export function surfaceAllows(surface, mime) {
  const set = SURFACE_MIME[surface];
  if (!set) return false;
  const raw = String(mime || "").trim().toLowerCase();
  return Boolean(raw) && set.has(raw);
}

// ─── Required capabilities (launch policy mediaSafety.v1, contract §1) ───────

export const MEDIA_POLICY = "mediaSafety.v1";

const REQUIRED = Object.freeze({
  [MEDIA_CLASS.IMAGE]: Object.freeze(["suitability.image"]),
  [MEDIA_CLASS.ANIMATED_IMAGE]: Object.freeze(["suitability.image"]),
  [MEDIA_CLASS.VIDEO]: Object.freeze(["suitability.video"]),
  [MEDIA_CLASS.AUDIO]: Object.freeze([]),
  [MEDIA_CLASS.PDF]: Object.freeze([]),
  [MEDIA_CLASS.TEXT]: Object.freeze([]),
});

/** Classes with no automated screening at launch: held for human review. */
export const UNSUPPORTED_SCREENING_CLASSES = Object.freeze(new Set([MEDIA_CLASS.AUDIO, MEDIA_CLASS.PDF, MEDIA_CLASS.TEXT]));

export function requiredCapabilitiesFor(mediaClass) {
  return [...(REQUIRED[mediaClass] || [])];
}

// ─── Animation detection from bytes ──────────────────────────────────────────

function skipSubBlocks(bytes, offset) {
  let p = offset;
  while (p < bytes.length) {
    const size = bytes[p];
    p += 1;
    if (size === 0) return p;
    p += size;
  }
  return p;
}

/** Image descriptors in a GIF, counted up to `cap`. Malformed input counts what it can. */
export function gifFrameCount(bytes, cap = 2) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 13 || bytes.toString("ascii", 0, 3) !== "GIF") return 0;
  let p = 13;
  const flags = bytes[10];
  if (flags & 0x80) p += 3 * (1 << ((flags & 0x07) + 1));
  let frames = 0;
  while (p < bytes.length) {
    const marker = bytes[p];
    if (marker === 0x2c) {
      frames += 1;
      if (frames >= cap) return frames;
      if (p + 10 > bytes.length) return frames;
      const local = bytes[p + 9];
      p += 10;
      if (local & 0x80) p += 3 * (1 << ((local & 0x07) + 1));
      p = skipSubBlocks(bytes, p + 1);
    } else if (marker === 0x21) {
      p = skipSubBlocks(bytes, p + 2);
    } else {
      break;
    }
  }
  return frames;
}

export function webpIsAnimated(bytes) {
  return Buffer.isBuffer(bytes) && bytes.length >= 21
    && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP"
    && bytes.toString("ascii", 12, 16) === "VP8X" && (bytes[20] & 0x02) === 0x02;
}

/**
 * Release 2.2.19j (owner brief J2): how a WebP's picture is compressed. "lossy" (a VP8 frame, with or without an
 * alpha channel), "lossless" (a VP8L frame), "animated" (ANIM/ANMF frames), or null when the bytes are not a WebP
 * this can read. Bounded: at most 64 chunks are walked, and every size is checked against the buffer.
 */
export function webpEncoding(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 20 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return null;
  let offset = 12;
  for (let i = 0; i < 64 && offset + 8 <= bytes.length; i++) {
    const fourcc = bytes.toString("ascii", offset, offset + 4);
    const size = bytes.readUInt32LE(offset + 4);
    if (fourcc === "VP8 ") return "lossy";
    if (fourcc === "VP8L") return "lossless";
    if (fourcc === "ANIM" || fourcc === "ANMF") return "animated";
    const next = offset + 8 + size + (size % 2);
    if (next <= offset || next > bytes.length) return null;
    offset = next;
  }
  return null;
}

/** The admission class of prepared bytes: `animated_image` for multi-frame GIF/WebP. */
export function admissionClassFor({ mime, buffer }) {
  const entry = mediaEntry(mime);
  if (!entry) return null;
  if (entry.mayAnimate) {
    const normalized = normalizeMime(mime);
    if (normalized === "image/gif" && gifFrameCount(buffer) > 1) return MEDIA_CLASS.ANIMATED_IMAGE;
    if (normalized === "image/webp" && webpIsAnimated(buffer)) return MEDIA_CLASS.ANIMATED_IMAGE;
  }
  return entry.class;
}
