// CS-1 (PS-SAFE-API-906): THE EXPLICIT LIST OF FILE TYPES THE PIPELINE CAN SCAN.
// ============================================================================
// Uploads are accepted only from this list. Each type names how its imagery
// reaches the known-content matchers (pipeline L1) and the nudity check (L2):
//
//   direct  the file is an image: scanned as uploaded
//   video   the file (its frames) as uploaded, plus every cover picture the
//           container carries (MP4/MOV `covr`, WebM image attachments)
//   pdf     every embedded image (drawn or not) and every page rendered
//   audio   every embedded picture (ID3 APIC in MP3 and WAV, Vorbis/Opus
//           picture blocks in OGG); the sound itself is not scanned (the
//           matchers work on imagery only; harmful audio goes through reports)
//   text    plain text, Markdown, CSV and JSON carry no picture; one that
//           embeds an image as a data: URI is refused
//
// A type that is not here is refused (unsupported_media_type), whatever a
// surface's parser admits: archives and office documents can carry images
// this pipeline cannot open, so they never enter. A PDF or container over a
// limit is refused (file_too_large_to_check), never delivered unscanned.

export const SCAN_PLAN = Object.freeze({
  "image/jpeg": "direct",
  "image/png": "direct",
  "image/webp": "direct",
  "image/gif": "direct",
  "video/mp4": "video",
  "video/quicktime": "video",
  "video/webm": "video",
  "audio/mpeg": "audio",
  "audio/wav": "audio",
  "audio/ogg": "audio",
  "application/pdf": "pdf",
  "text/plain": "text",
  "text/markdown": "text",
  "text/csv": "text",
  "application/json": "text",
});

/** The scan plan of a (normalized) MIME type, or null when it isn't on the list. */
export function scanPlanFor(mime) {
  const key = String(mime || "").split(";", 1)[0].trim().toLowerCase();
  return Object.hasOwn(SCAN_PLAN, key) ? SCAN_PLAN[key] : null;
}

/**
 * The scanning limits (owner decision: the server proposes them; PS-SAFE-API-906).
 * Each bounds work an untrusted file can force; over any of them the upload is
 * refused with "This file is too large to check".
 */
export const PART_LIMITS = Object.freeze({
  pdf: Object.freeze({
    maxInputBytes: 20 * 1024 * 1024, // every PDF surface allows at most 12 MB today (resources), 10 MB (Channel Hub)
    maxPages: 30,                     // every page is rendered and scanned
    maxImageStreams: 200,             // image streams in the file (every revision)
    maxImageObjects: 300,             // images drawn on pages, in forms and in annotations
    maxImagePixels: 40_000_000,       // one decoded image
    minImagePixels: 576,              // below 24×24 there is no picture to match; the page render still shows it
    maxParts: 120,                    // distinct images scanned (identical images count once)
    renderScale: 2,                   // 144 DPI
    maxRenderPixels: 4_000_000,       // one rendered page
    maxPartEdge: 2000,                // long edge of every scanned image
    maxDecodedBytes: 160 * 1024 * 1024,
    timeMs: 45_000,
    maxRssBytes: 768 * 1024 * 1024,
    maxOutputBytes: 96 * 1024 * 1024,
  }),
  audio: Object.freeze({
    maxInputBytes: 50_000_000,
    maxPictures: 16,
    maxImagePixels: 40_000_000,
    minImagePixels: 1,
    maxParts: 16,
    maxPartEdge: 2000,
    timeMs: 20_000,
    maxRssBytes: 512 * 1024 * 1024,
    maxOutputBytes: 48 * 1024 * 1024,
  }),
  video: Object.freeze({
    maxInputBytes: 50_000_000,
    maxPictures: 16,
    maxImagePixels: 40_000_000,
    minImagePixels: 1,
    maxParts: 16,
    maxPartEdge: 2000,
    timeMs: 20_000,
    maxRssBytes: 512 * 1024 * 1024,
    maxOutputBytes: 48 * 1024 * 1024,
  }),
});

/** Concurrent part scans per upload (each part goes to every enabled matcher). */
export const PART_SCAN_CONCURRENCY = 4;

/** True when text bytes embed an image as a data: URI (Markdown and HTML render those). */
export function textEmbedsImage(bytes) {
  if (!Buffer.isBuffer(bytes)) return false;
  return /data\s*:\s*image\s*\//i.test(bytes.toString("latin1"));
}
