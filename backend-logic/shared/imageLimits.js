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
// Release 2.2.19h (owner, 17 Nov: "if its above 200 then lets set it"; brief H1, measured before shipping): GIFs may
// have up to 300 frames, and the pixel cap stays at 32 Mi. On production hardware the decoder needs about 0.29 s per
// million pixels to re-encode a typical animated GIF (decoding is under 1 s; the GIF encoder is the cost), and it
// stops at 8 s, so a 736 x 414 x 220 banner (67 M pixels) took 19 s: a 64 Mi cap would accept GIFs it then refuses.
// An 8,192 x 8,192 WebP still peaked at 2 GB in the same run. The frame count adds no time of its own (the cost is
// per pixel), so 300 frames is safe within this cap: up to 300 frames at about 400 x 280, about 110 at 736 x 414.
// Evidence: docs/reports/release-2219h-2026-11-17.md section 3.
export const IMAGE_MAX_SIDE = 8192;
export const IMAGE_MAX_PIXELS = 32 * 1024 * 1024;
export const IMAGE_MAX_FRAMES = 300;
