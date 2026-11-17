// The image decoder's work limits, in one place.
//
// Release 2.2.19g (brief B5.1): the disposable decoder (imageUploadWorker.mjs) and the Verse-creation picture
// check (verseCreationImages.js) read the same numbers, so a picture the check accepts is one the decoder will
// process, and a refusal can say which limit it crossed. The client mirrors them in
// rora-frontend/src/pages/verseAssembly/verseImageCheck.js.
//
// Width and frame height are each capped; the pixel cap counts every frame of an animated image (sharp reports
// an animated image's `height` as all frames stacked, `pageHeight` as one frame).
//
// Release 2.2.19h (brief H1): the GIF encoder needed about 0.29 s per million pixels on production and the decoder
// stops at 8 s, so the cap stayed 32 Mi then (docs/reports/release-2219h-2026-11-17.md section 3).
// Release 2.2.19i (owner brief I2, measured in the production API container 17 Nov): animated GIFs are now stored as
// lossless animated WebP, which re-encodes them far faster (typical banner content about 0.04 s per million pixels,
// full-motion clips about 0.12; the GIF encoder took up to 0.29), so the cap rises to 48 Mi: a 736 x 414 banner
// reaches about 165 frames. Full-motion clips at the cap (50 MB message files) took 5.8 s, inside the 8 s with room;
// within 12 MB their bytes stop them near 115 frames first. Still images: JPEG and PNG under 0.7 s and 0.5 GB at
// any of these sizes; a large WebP still fails as before (its lossless re-encode is cut off, about 0.8 GB at the cut).
export const IMAGE_MAX_SIDE = 8192;
export const IMAGE_MAX_PIXELS = 48 * 1024 * 1024;
// Release 2.2.19i (owner, 17 Nov: "we can cap gifs at 256 no problem"): 256 frames, the same as the screening
// worker's frame limit (RORA_ANIMATED_FRAME_LIMIT=256 on the media worker), so every accepted frame is screened
// automatically.
export const IMAGE_MAX_FRAMES = 256;
// Release 2.2.19j (owner brief J2, measured in the production API container at up to 8192 x 6144): a still WebP that
// is not lossy is re-encoded lossless (effort 3, as before). That costs from about 0.12 s per million pixels for a
// nearly blank picture (a screenshot) to 0.2 s for a detailed graphic (0.13 bytes per pixel and up), plus about 0.2 s
// per MB of upload for photo-like detail. One whose estimate passes 6.5 s (the decoder has 8) is refused at once,
// "too large to process", instead of failing after 8 to 12 s. A lossy still WebP is re-encoded lossy, as a JPEG
// still is, and is bounded only by IMAGE_MAX_PIXELS.
export const LOSSLESS_STILL_SECONDS_LIMIT = 6.5;

/** The estimated seconds to re-encode a lossless still WebP of this size, from its pixels and its upload bytes. */
export function losslessStillSeconds(width, height, bytes) {
  const pixels = Math.max(1, Number(width) * Number(height) || 0);
  const perMegapixel = 0.12 + 0.6 * Math.min((Number(bytes) || 0) / pixels, 0.13);
  return (pixels / 1e6) * perMegapixel + 0.2 * ((Number(bytes) || 0) / 1e6);
}

export function losslessStillFits(width, height, bytes) {
  return losslessStillSeconds(width, height, bytes) <= LOSSLESS_STILL_SECONDS_LIMIT;
}
