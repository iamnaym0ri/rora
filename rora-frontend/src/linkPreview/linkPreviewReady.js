// Release 2.2.19k (contract S7 "Ready signal"): a render page says when it is ready to be captured.
//
// Ready means every picture inside #rora-preview-root has loaded or failed, and the fonts are ready
// (document.fonts.ready); then the page sets document.documentElement.dataset.previewReady = "1". A refused or missing
// model sets "refused" instead and draws nothing (the server then uses its black image). The server waits 8 s at most.
// DOM-agnostic and pure where it can be, so node --test runs it with stand-in elements.

export const PREVIEW_READY = "1";
export const PREVIEW_REFUSED = "refused";

/** Says the page's state to the capturer. */
export function markPreview(doc, state) {
  if (doc?.documentElement?.dataset) doc.documentElement.dataset.previewReady = state;
}

/** Resolves once one picture has loaded or failed (at once when it already has). */
export function imageSettled(img) {
  return new Promise((resolve) => {
    if (!img || img.complete) {
      resolve();
      return;
    }
    const done = () => {
      img.removeEventListener("load", done);
      img.removeEventListener("error", done);
      resolve();
    };
    img.addEventListener("load", done);
    img.addEventListener("error", done);
  });
}

/**
 * Waits for every picture inside `root` to load or fail. A lazy picture is asked for at once (the frame is all there is
 * to see), and pictures that appear while the first ones settle are waited for too, a few rounds at most.
 */
export async function settleImages(root, { rounds = 4 } = {}) {
  for (let round = 0; round < rounds; round += 1) {
    const images = Array.from(root?.querySelectorAll?.("img") || []);
    for (const img of images) {
      if (img.loading === "lazy") img.loading = "eager";
    }
    const pending = images.filter((img) => !img.complete);
    if (!pending.length) return true;
    await Promise.all(pending.map(imageSettled));
  }
  return Array.from(root?.querySelectorAll?.("img") || []).every((img) => img.complete);
}

/**
 * Settles the frame: pictures, then fonts (which can reflow the text), then pictures again, then `beforeReady` (the
 * page fits its card here, now that sizes are final), then two frames so what is captured is what was painted.
 */
export async function settlePreview({ root, fonts, nextFrame, beforeReady } = {}) {
  await settleImages(root);
  try { await fonts?.ready; } catch { /* fonts that fail still leave a drawable page */ }
  await settleImages(root);
  beforeReady?.();
  if (nextFrame) {
    await nextFrame();
    await nextFrame();
  }
}
