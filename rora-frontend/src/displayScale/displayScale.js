// Adaptive large-display scaling — shared scale value and pure math.
//
// One uniform factor `s` enlarges the existing desktop composition on browser
// viewports that exceed the 1920 × 1080 CSS-pixel reference in BOTH
// dimensions. Every other viewport — the protected desktop sizes, tablets and
// phones — runs at exactly 1, where each helper in this file is the identity.
//
// The factor is the contain fit s = min(W / 1920, H / 1080): a taller-than-
// reference display is bounded by its width, a wider-than-reference display
// (ultrawide, or a wide short window) by its height, so nothing is cropped and
// a wide short window is never over-enlarged. The remaining logical room is
// handled by the application's own fluid desktop rules, exactly as an unscaled
// window of that logical size is today.

export const DISPLAY_SCALE_REFERENCE = Object.freeze({ width: 1920, height: 1080 });
export const DISPLAY_SCALE_ATTRIBUTE = "data-rora-display-scale";
export const DISPLAY_SCALE_PROPERTY = "--rora-display-scale";

const PRECISION = 4;
const FACTOR = 10 ** PRECISION;

/**
 * The uniform scale for a CSS-pixel viewport. Returns exactly 1 unless both
 * dimensions exceed the reference; the value is floored to four decimals so
 * the layout viewport (viewport ÷ s) never falls below the reference and so a
 * one-pixel window resize does not churn the DOM.
 */
export function computeDisplayScale(width, height, reference = DISPLAY_SCALE_REFERENCE) {
  const w = Number(width);
  const h = Number(height);
  if (!Number.isFinite(w) || !Number.isFinite(h)) return 1;
  if (w <= reference.width || h <= reference.height) return 1;
  const contain = Math.min(w / reference.width, h / reference.height);
  const quantized = Math.floor(contain * FACTOR) / FACTOR;
  return quantized > 1 ? quantized : 1;
}

/** Canonical text for the attribute and custom property: "2", "1.3333". */
export function formatDisplayScale(scale) {
  const text = Number(scale).toFixed(PRECISION);
  return text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text;
}

let currentScale = 1;
const listeners = new Set();

/** The scale currently applied to the document root (1 when inactive). */
export function getDisplayScale() {
  return currentScale;
}

/** Controller-only: record the applied scale and notify subscribers. */
export function publishDisplayScale(scale) {
  const next = Number(scale) > 1 ? Number(scale) : 1;
  if (next === currentScale) return;
  currentScale = next;
  for (const listener of listeners) {
    try { listener(next); } catch { /* a listener must never break the layer */ }
  }
}

export function subscribeDisplayScale(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Helpers for code that mixes measured viewport coordinates with layout
 * lengths. Under root zoom, getBoundingClientRect(), MouseEvent.clientX/Y and
 * window.innerWidth/innerHeight report real viewport pixels, while a style
 * length written to an element is interpreted in layout pixels (real ÷ s).
 * Converting the measured side keeps the existing arithmetic intact.
 */
export function toLayoutLength(realPx) {
  return currentScale === 1 ? realPx : realPx / currentScale;
}

export function toLayoutRect(rect) {
  if (!rect || currentScale === 1) return rect;
  const s = currentScale;
  const left = rect.left / s;
  const top = rect.top / s;
  const width = rect.width / s;
  const height = rect.height / s;
  return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height };
}

export function readLayoutViewport(win = globalThis.window) {
  const width = Number(win?.innerWidth) || 0;
  const height = Number(win?.innerHeight) || 0;
  return currentScale === 1
    ? { width, height }
    : { width: width / currentScale, height: height / currentScale };
}
