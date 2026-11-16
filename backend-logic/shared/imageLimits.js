// The image decoder's work limits, in one place.
//
// Release 2.2.19g (brief B5.1): the disposable decoder (imageUploadWorker.mjs) and the Verse-creation picture
// check (verseCreationImages.js) read the same numbers, so a picture the check accepts is one the decoder will
// process, and a refusal can say which limit it crossed. The client mirrors them in
// rora-frontend/src/pages/verseAssembly/verseImageCheck.js.
//
// Width and frame height are each capped; the pixel cap counts every frame of an animated image (sharp reports
// an animated image's `height` as all frames stacked, `pageHeight` as one frame).
export const IMAGE_MAX_SIDE = 8192;
export const IMAGE_MAX_PIXELS = 32 * 1024 * 1024;
export const IMAGE_MAX_FRAMES = 100;
