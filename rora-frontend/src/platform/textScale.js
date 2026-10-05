/**
 * Larger text (8B Main closure). How much larger than Rora's design size the
 * platform draws text, marked on <html> while it is larger:
 *   <html data-rora-text-scale="1.35" style="--rora-text-scale: 1.35">
 * main.css keys its larger-text rules on that attribute (labels wrap or grow
 * instead of clipping; the section title keeps fitting its bar), so at the
 * design size nothing matches and the layout is exactly the default.
 *
 * One scale, read once, never multiplied:
 * - iOS: WKWebView does not follow the system text size by itself, so the
 *   native side (ios/App/App/SceneDelegate.swift, RoraTextSize) sets
 *   `document.documentElement.style.webkitTextSizeAdjust` to the size, 85-200 %,
 *   before the first paint and again live when the size changes, and clears
 *   it ('') at the default size. It says nothing else, so the scale is that
 *   inline percentage, followed live through <html>'s style attribute.
 * - Android: the WebView zooms text by the system font scale by itself and
 *   declares nothing, so a 16 px probe measures it (8B: font scale 2.0 gives
 *   2).
 * A declared percentage is the whole scale: the probe would only measure the
 * same adjustment again, so it is not read on top of it. This file never sets
 * a font size; it only marks <html>.
 */
export const DESIGN_PX = 16;
// Under this the text is the design size (rounding, font metrics).
export const LARGE_TEXT_FROM = 1.12;
export const TEXT_SCALE_ATTRIBUTE = "data-rora-text-scale";

/** The scale a 16 px probe measured at, to two decimals; 1 when unreadable. */
export function textScaleFrom(measuredPx, designPx = DESIGN_PX) {
  const scale = Number(measuredPx) / designPx;
  return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : 1;
}

/** The inline text-size-adjust on `root` ("135%" on iOS at a larger size; "" by default). */
export function declaredTextSizeAdjust(root) {
  const style = root?.style;
  if (!style) return "";
  const read = (name) => {
    try { return String(style.getPropertyValue?.(name) || "").trim(); } catch { return ""; }
  };
  return read("-webkit-text-size-adjust") || read("text-size-adjust")
    || String(style.webkitTextSizeAdjust || style.textSizeAdjust || "").trim();
}

/** The scale a text-size-adjust percentage declares, to two decimals; null when it declares none. */
export function textScaleFromAdjust(value) {
  const match = /^(\d+(?:\.\d+)?)%$/.exec(String(value || "").trim());
  if (!match) return null;
  const scale = Number(match[1]) / 100;
  return Number.isFinite(scale) && scale > 0 ? Math.round(scale * 100) / 100 : null;
}

export function isLargeText(scale) {
  return Number(scale) >= LARGE_TEXT_FROM;
}

/** Marks (or unmarks) `root` for a scale. Writes only when something changes. */
export function applyTextScale(root, scale) {
  if (!root) return;
  if (isLargeText(scale)) {
    const value = String(scale);
    if (root.getAttribute?.(TEXT_SCALE_ATTRIBUTE) !== value) root.setAttribute(TEXT_SCALE_ATTRIBUTE, value);
    if (root.style.getPropertyValue?.("--rora-text-scale") !== value) root.style.setProperty("--rora-text-scale", value);
  } else {
    if (root.hasAttribute?.(TEXT_SCALE_ATTRIBUTE) !== false) root.removeAttribute(TEXT_SCALE_ATTRIBUTE);
    if (root.style.getPropertyValue?.("--rora-text-scale") !== "") root.style.removeProperty("--rora-text-scale");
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

/** The platform's text scale: the declared percentage (iOS) or else the probe (Android). */
export function readTextScale(doc = typeof document !== "undefined" ? document : null) {
  return textScaleFromAdjust(declaredTextSizeAdjust(doc?.documentElement)) ?? measureTextScale(doc);
}

export function installTextScale(win = typeof window !== "undefined" ? window : null) {
  const doc = win?.document;
  const root = doc?.documentElement;
  if (!root) return () => {};
  let frame = 0;
  let adjust = declaredTextSizeAdjust(root);
  const update = () => {
    frame = 0;
    applyTextScale(root, readTextScale(doc));
  };
  const schedule = () => {
    if (!frame) frame = win.requestAnimationFrame(update);
  };
  const onVisible = () => { if (doc.visibilityState === "visible") schedule(); };
  // iOS changes the size on <html>'s style attribute, without an event. Only
  // a change of the declared size counts (not this file's own
  // --rora-text-scale write on the same attribute).
  const observer = typeof win.MutationObserver === "function"
    ? new win.MutationObserver(() => {
      const next = declaredTextSizeAdjust(root);
      if (next === adjust) return;
      adjust = next;
      schedule();
    })
    : null;
  observer?.observe(root, { attributes: true, attributeFilter: ["style"] });
  // Marked before the first paint where possible.
  update();
  win.addEventListener("resize", schedule);
  doc.addEventListener("visibilitychange", onVisible);
  return () => {
    if (frame) win.cancelAnimationFrame(frame);
    observer?.disconnect();
    win.removeEventListener("resize", schedule);
    doc.removeEventListener("visibilitychange", onVisible);
  };
}

if (typeof window !== "undefined" && typeof document !== "undefined") installTextScale(window);
