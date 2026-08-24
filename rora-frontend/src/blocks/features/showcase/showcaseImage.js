// SHOWCASE — work image source resolution.
//
// The server decides what a viewer may see and projects one of exactly three
// descriptor kinds. This module only turns that descriptor into an `<img>` src;
// it never invents a URL, never resolves a Resource id, and treats anything it
// does not recognise as unavailable rather than guessing.
//
//   resource       → a backend gate path. The gate re-proves the WORK's
//                    visibility at request time and redirects to a short-lived
//                    URL, so the path in the DOM grants nothing on its own.
//   legacy_public  → a historical world-readable object on a public work.
//   unavailable    → render the tombstone. Never a broken picture.

import { resolveMediaUrl } from "./showcaseMedia.js";

function safeSource(value) {
  const source = typeof value === "string" ? value : "";
  if (!source || source.length > 2048) return "";
  if (source.startsWith("/") && !source.startsWith("//")) {
    return /[\s"'\\]/.test(source) ? "" : source;
  }
  try {
    const parsed = new URL(source);
    return ["http:", "https:"].includes(parsed.protocol) && !parsed.username && !parsed.password ? source : "";
  } catch {
    return "";
  }
}

export function workImageSrc(image) {
  if (!image || typeof image !== "object") return "";
  // The gate path is relative to the API ORIGIN, not to the app origin. Those are
  // the same host only under the dev proxy; in production the app is served from
  // its own domain, where an unresolved `/verses/…/image` is swallowed by the SPA
  // rewrite and every work renders as a broken picture. Validate the path first
  // (it must stay a clean absolute path), then resolve it against the API base.
  if (image.kind === "resource") return resolveMediaUrl(safeSource(image.src));
  if (image.kind === "legacy_public") return safeSource(resolveMediaUrl(image.src));
  return "";
}

/**
 * The artist avatar DESCRIPTOR turned into an `<img>` src.
 *
 * `identity.artist.avatar` is `{ src, resourceId?, renditionKey? }` or null — it
 * is never a bare string, so `src={artist.avatar}` renders `[object Object]` and
 * the browser draws a broken picture instead of the initial-letter fallback.
 * A Resource-backed avatar's `src` is a backend gate path relative to the API
 * ORIGIN, exactly like work media, so it is resolved the same way; an absolute
 * profile URL passes through untouched.
 */
export function artistAvatarSrc(artist) {
  const source = safeSource(artist?.avatar?.src);
  return source ? resolveMediaUrl(source) : "";
}

/**
 * Intrinsic size for the `<img>` width/height attributes.
 *
 * Present only for Resource-owned media, where the dimensions were read from the
 * uploaded bytes at intake. Supplying them lets the browser reserve the correct
 * box before the picture arrives instead of reflowing the wall as each work
 * decodes. Legacy URL media has no recorded intrinsic size, so it gets none.
 */
export function workImageSizing(image) {
  const width = Number(image?.width);
  const height = Number(image?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return {};
  return { width, height };
}

/**
 * Coarse orientation of the projected media, for crop/focal decisions.
 *
 * Derived ONLY from the intrinsic size the server already recorded at intake —
 * this never fetches, decodes or measures anything, so a descriptor without
 * dimensions (legacy URL media) simply gets no opinion and the default centre
 * crop applies.
 */
export function workImageOrientation(image) {
  const width = Number(image?.width);
  const height = Number(image?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return "";
  const ratio = width / height;
  if (ratio >= 1.15) return "landscape";
  if (ratio <= 0.87) return "portrait";
  return "square";
}

export function workImageUnavailableReason(image) {
  if (!image || image.kind !== "unavailable") return "";
  if (image.reason === "legacy_protected") return "This work's image is being moved to protected storage.";
  if (image.reason === "media_unavailable") return "This work's image is unavailable.";
  return "";
}
