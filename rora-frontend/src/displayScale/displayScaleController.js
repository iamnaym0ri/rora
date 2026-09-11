// Adaptive large-display scaling — the controller.
//
// Mechanism: standardized CSS `zoom` on the document root (Chromium 128+,
// Firefox 126+, WebKit with the same semantics). Under root zoom the document
// keeps its scroll root, fixed and sticky boxes, native dialog/popover top
// layer, portals into <body> and internal scrollers exactly as they are; only
// the coordinate space is multiplied by `s`. What root zoom does NOT do is
// shrink the CSS viewport: media queries, viewport units and
// window.innerWidth/innerHeight still describe the real viewport. The scoped
// stylesheet (displayScale.css) pins the root font-size and re-bases the
// viewport-unit tokens the build adapter routes every vh/vw through; this file
// owns the single number they all derive from.
//
// User zoom: browser page zoom (Ctrl +/−) shrinks the CSS viewport AND changes
// devicePixelRatio in the same resize; a window resize never changes
// devicePixelRatio. A resize that arrives with a devicePixelRatio change is
// therefore treated as zoom (or a move to a display of different density) and
// keeps the last stable fit, so the user's magnification lands on top of the
// fit instead of being cancelled by an inverse re-fit. Pinch zoom moves only
// the visual viewport, which this controller never reads.
//
// Disable path (no UI): localStorage "rora.displayScale" = "off", or
// window.__roraDisplayScale.disable() from the console. Both remove the root
// attribute and custom property, so no zoom, override or token remains.

import {
  DISPLAY_SCALE_ATTRIBUTE,
  DISPLAY_SCALE_PROPERTY,
  computeDisplayScale,
  formatDisplayScale,
  getDisplayScale,
  publishDisplayScale,
} from "./displayScale.js";

export const DISPLAY_SCALE_STORAGE_KEY = "rora.displayScale";
export const DISPLAY_SCALE_DIAGNOSTIC = "__roraDisplayScale";
const UNSUPPORTED_REASON = "standardized CSS zoom is not available in this browser; the interface runs at scale 1";

export function isDisplayScaleSupported(win) {
  try {
    const root = win?.document?.documentElement;
    return Boolean(
      root
      && win.CSS
      && typeof win.CSS.supports === "function"
      && win.CSS.supports("zoom", "2")
      && "currentCSSZoom" in root
      && typeof win.requestAnimationFrame === "function",
    );
  } catch {
    return false;
  }
}

function readDisabled(win) {
  try {
    return win.localStorage?.getItem(DISPLAY_SCALE_STORAGE_KEY) === "off";
  } catch {
    return false;
  }
}

function writeDisabled(win, disabled) {
  try {
    if (disabled) win.localStorage?.setItem(DISPLAY_SCALE_STORAGE_KEY, "off");
    else win.localStorage?.removeItem(DISPLAY_SCALE_STORAGE_KEY);
  } catch { /* storage may be unavailable; the in-memory flag still applies */ }
}

function snapshotScrollPositions(win, doc) {
  const entries = [];
  try {
    const x = Number(win.scrollX) || 0;
    const y = Number(win.scrollY) || 0;
    if (x || y) entries.push({ target: win, left: x, top: y });
    if (typeof doc.querySelectorAll === "function") {
      for (const el of doc.querySelectorAll("*")) {
        const top = Number(el.scrollTop) || 0;
        const left = Number(el.scrollLeft) || 0;
        if (top || left) entries.push({ target: el, left, top });
      }
    }
  } catch { /* measurement must never break the layer */ }
  return entries;
}

function restoreScrollPositions(entries) {
  for (const { target, left, top } of entries) {
    try {
      const currentTop = Number(target === target.window ? target.scrollY : target.scrollTop) || 0;
      const currentLeft = Number(target === target.window ? target.scrollX : target.scrollLeft) || 0;
      if (currentTop === top && currentLeft === left) continue;
      if (typeof target.scrollTo === "function") target.scrollTo({ top, left, behavior: "instant" });
      else { target.scrollTop = top; target.scrollLeft = left; }
    } catch { /* ignore detached or read-only targets */ }
  }
}

/**
 * Installs the controller on `win`/`doc` and returns an uninstall function.
 * Safe to call before the application renders: the first fit is written
 * synchronously, so the root is already scaled when the first frame paints.
 */
export function installDisplayScale({ win = globalThis.window, doc = win?.document } = {}) {
  const root = doc?.documentElement;
  if (!win || !root) return () => {};

  const supported = isDisplayScaleSupported(win);
  const state = {
    supported,
    disabled: readDisabled(win),
    scale: 1,
    viewport: { width: 0, height: 0 },
    devicePixelRatio: Number(win.devicePixelRatio) || 1,
    reason: supported ? "" : UNSUPPORTED_REASON,
  };
  let frame = 0;

  const write = (scale) => {
    // Scroll offsets are layout lengths. Chromium keeps them across a root zoom
    // change; Gecko keeps the device-pixel offset instead, which would move
    // every scrolled list by the scale ratio. Snapshot before, restore after,
    // so the content position is continuous in both engines.
    const scrolled = snapshotScrollPositions(win, doc);
    if (scale === 1) {
      root.removeAttribute(DISPLAY_SCALE_ATTRIBUTE);
      root.style.removeProperty(DISPLAY_SCALE_PROPERTY);
    } else {
      const text = formatDisplayScale(scale);
      root.setAttribute(DISPLAY_SCALE_ATTRIBUTE, text);
      root.style.setProperty(DISPLAY_SCALE_PROPERTY, text);
    }
    restoreScrollPositions(scrolled);
    publishDisplayScale(scale);
    state.scale = scale;
  };

  const fit = ({ force = false } = {}) => {
    frame = 0;
    const width = Number(win.innerWidth) || 0;
    const height = Number(win.innerHeight) || 0;
    const dpr = Number(win.devicePixelRatio) || 1;
    const densityChanged = dpr !== state.devicePixelRatio;
    state.devicePixelRatio = dpr;
    state.viewport = { width, height };
    if (!supported) return;
    if (state.disabled) {
      if (getDisplayScale() !== 1) write(1);
      return;
    }
    if (densityChanged && !force) return; // zoom or display change: keep the last stable fit
    const next = computeDisplayScale(width, height);
    if (next !== getDisplayScale()) write(next);
  };

  const schedule = () => {
    if (frame) return;
    frame = win.requestAnimationFrame(() => fit());
  };
  const onStorage = (event) => {
    if (event?.key && event.key !== DISPLAY_SCALE_STORAGE_KEY) return;
    state.disabled = readDisabled(win);
    schedule();
  };

  fit({ force: true });
  win.addEventListener("resize", schedule);
  win.addEventListener("storage", onStorage);

  const diagnostic = {
    get state() { return { ...state, viewport: { ...state.viewport } }; },
    disable() { state.disabled = true; writeDisabled(win, true); fit({ force: true }); },
    enable() { state.disabled = false; writeDisabled(win, false); fit({ force: true }); },
    refit() { fit({ force: true }); },
  };
  try {
    Object.defineProperty(win, DISPLAY_SCALE_DIAGNOSTIC, { value: diagnostic, configurable: true, writable: true, enumerable: false });
  } catch { /* diagnostics are optional */ }
  if (!supported && typeof win.console?.info === "function") {
    win.console.info(`[rora display scale] inactive: ${UNSUPPORTED_REASON}.`);
  }

  return function uninstallDisplayScale() {
    if (frame) win.cancelAnimationFrame?.(frame);
    frame = 0;
    win.removeEventListener("resize", schedule);
    win.removeEventListener("storage", onStorage);
    write(1);
    try { delete win[DISPLAY_SCALE_DIAGNOSTIC]; } catch { /* ignore */ }
  };
}
