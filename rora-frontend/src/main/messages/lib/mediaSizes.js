import { nativeSessionBoundary } from "../../../platform/sessionBoundary.js";

// The size of a DM picture or video before its bytes arrive (refinement list
// 02 A2 and A8b), so its box is drawn at its final size on the first frame and
// the list never jumps as it decodes: the message's own width and height (a
// GIF from the picker carries them), or the size it had when last seen this
// app session. Kept in memory only, and forgotten on a session reset.
const MAX_SIZES = 600;
const sizes = new Map();
nativeSessionBoundary.onReset(() => sizes.clear());

export function knownSize(width, height) {
  const w = Number(width);
  const h = Number(height);
  return Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0 ? { width: w, height: h } : null;
}

export function rememberMediaSize(url, width, height) {
  const size = knownSize(width, height);
  if (!url || !size || /^(blob|data):/i.test(String(url))) return;
  const key = String(url);
  sizes.delete(key);
  sizes.set(key, size);
  while (sizes.size > MAX_SIZES) sizes.delete(sizes.keys().next().value);
}

export function mediaSize(url) {
  return url ? sizes.get(String(url)) || null : null;
}

/** The message's size, else the remembered one, else null. */
export function sizeOf(item) {
  return knownSize(item?.width, item?.height) || mediaSize(item?.url);
}

// The box a picture of this size takes: its own width, at its aspect ratio
// (what `width: auto; max-width: 100%; height: auto` gives once the bytes are
// in). A pixel width, not a percentage: on our own rows the media grid
// shrink-wraps its content, and a percentage there resolves against nothing
// until the bytes arrive (the A16 showed a 1.4 px GIF box). The CSS
// `max-width: 100%` (and the button's 460 px cap) still keep it inside the
// row; the button keeps its 210 px minimum.
export function sizedImageStyle(size) {
  return size ? { width: `${size.width}px`, height: "auto", aspectRatio: `${size.width} / ${size.height}` } : undefined;
}

export function sizedFrameStyle(size) {
  return size ? { width: `${Math.max(210, size.width)}px` } : undefined;
}
