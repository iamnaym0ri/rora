/**
 * Larger text (8B Main closure). How much larger than Rora's design size the
 * platform draws text, measured, and marked on <html> while it is larger:
 *   <html data-rora-text-scale="1.3" style="--rora-text-scale: 1.3">
 * main.css keys its larger-text rules on that attribute (labels wrap or grow
 * instead of clipping; the section title keeps fitting its bar), so at the
 * design size nothing matches and the layout is exactly the default.
 *
 * Android: the WebView follows the system font size by zooming text (8B
 * round 2 measured a 16 px line at 1.3x), so this sees it on its own. iOS:
 * WKWebView does not follow Dynamic Type by itself (the iMac measured Rora at
 * 16 px with the system body at 40 px). The native side enlarges the page's
 * text however it decides (for example `-webkit-text-size-adjust` on <html>)
 * and dispatches `rora:text-scale`; this then measures the result, so both
 * platforms share one set of rules and nothing here guesses a factor.
 */
export const DESIGN_PX = 16;
// Under this the text is the design size (rounding, font metrics).
export const LARGE_TEXT_FROM = 1.12;
export const TEXT_SCALE_ATTRIBUTE = "data-rora-text-scale";
export const TEXT_SCALE_EVENT = "rora:text-scale";

/** The scale a 16 px probe measured at, to two decimals; 1 when unreadable. */
export function textScaleFrom(measuredPx, designPx = DESIGN_PX) {
  const scale = Number(measuredPx) / designPx;
  return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : 1;
}

export function isLargeText(scale) {
  return Number(scale) >= LARGE_TEXT_FROM;
}

/** Marks (or unmarks) `root` for a measured scale. */
export function applyTextScale(root, scale) {
  if (!root) return;
  if (isLargeText(scale)) {
    root.setAttribute(TEXT_SCALE_ATTRIBUTE, String(scale));
    root.style.setProperty("--rora-text-scale", String(scale));
  } else {
    root.removeAttribute(TEXT_SCALE_ATTRIBUTE);
    root.style.removeProperty("--rora-text-scale");
  }
}

// A block 16 px line with line-height 1 is exactly one font size tall, so its
// height is the size the platform really draws 16 px text at.
export function measureTextScale(doc = typeof document !== "undefined" ? document : null) {
  const root = doc?.documentElement;
  if (!root) return 1;
  const probe = doc.createElement("div");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText = "position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;"
    + "display:block;margin:0;padding:0;border:0;font-size:16px;line-height:1;white-space:nowrap;";
  probe.textContent = "M";
  root.appendChild(probe);
  const height = probe.getBoundingClientRect().height;
  probe.remove();
  return textScaleFrom(height);
}

export function installTextScale(win = typeof window !== "undefined" ? window : null) {
  const doc = win?.document;
  if (!doc?.documentElement) return () => {};
  let frame = 0;
  const update = () => {
    frame = 0;
    applyTextScale(doc.documentElement, measureTextScale(doc));
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  const onVisible = () => { if (doc.visibilityState === "visible") schedule(); };
  schedule();
  win.addEventListener("resize", schedule);
  win.addEventListener(TEXT_SCALE_EVENT, schedule);
  doc.addEventListener("visibilitychange", onVisible);
  return () => {
    if (frame) win.cancelAnimationFrame(frame);
    win.removeEventListener("resize", schedule);
    win.removeEventListener(TEXT_SCALE_EVENT, schedule);
    doc.removeEventListener("visibilitychange", onVisible);
  };
}

if (typeof window !== "undefined" && typeof document !== "undefined") installTextScale(window);
