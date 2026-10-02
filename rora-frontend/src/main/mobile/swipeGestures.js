import { useEffect, useRef } from "react";
import { isNativeTrial } from "../../platform/native.js";

/*
 * Sideways swipes on a phone.
 *
 * Swipe right to go back: a full-screen page with somewhere to go back to (a
 * DM thread, Settings, someone else's profile, a Verse preview) registers its
 * element and its back action through `useSwipeBack`, and the most recently
 * registered page answers. The page follows the finger and slides away when
 * the swipe is long or quick enough; otherwise it settles back.
 *
 * Overlays are not pages: nothing happens while one is open, and a swipe never
 * starts on something that moves sideways itself (a horizontal shelf or
 * carousel, a slider, a text field), so those keep working as they did.
 *
 * Pages move with the `translate` property rather than `transform`, so an
 * entry animation that fills `transform` can't hold them in place.
 */

const OPEN_OVERLAY = '[aria-modal="true"], .main-mobile-sheet-layer, .main-mobile-drawer-layer, .rora-device-overlay';
const SELF_SWIPING = 'input, textarea, select, [contenteditable="true"], [data-swipe-ignore], .main-mobile-sheet';

export function overlayOpen() {
  return [...document.querySelectorAll(OPEN_OVERLAY)].some((node) => node.getClientRects().length > 0);
}

// Whether a touch on `target` starts on something, below `boundary`, that
// handles sideways movement itself. `extra` adds a page's own selectors.
export function startsOnSideways(target, boundary, extra = "") {
  const selector = extra ? `${SELF_SWIPING}, ${extra}` : SELF_SWIPING;
  let node = target instanceof Element ? target : target?.parentElement || null;
  for (; node && node !== boundary; node = node.parentElement) {
    if (node.matches(selector)) return true;
    if (node.scrollWidth > node.clientWidth + 1) {
      const overflowX = getComputedStyle(node).overflowX;
      if (overflowX === "auto" || overflowX === "scroll") return true;
    }
  }
  return false;
}

// Follows one finger moving sideways on `target`. A gesture that sets off
// mostly vertically is let go, so scrolling is untouched; one that sets off
// sideways keeps the page from scrolling under it. `onRelease` gets the
// distance and the average speed in px/ms.
export function trackSidewaysSwipe(target, { canStart, onDrag, onRelease }) {
  let track = null;
  const start = (event) => {
    track = null;
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (canStart && !canStart(event.target, touch)) return;
    track = { x: touch.clientX, y: touch.clientY, time: event.timeStamp, sideways: null, dx: 0 };
  };
  const move = (event) => {
    if (!track) return;
    if (event.touches.length !== 1) {
      cancel();
      return;
    }
    const touch = event.touches[0];
    const dx = touch.clientX - track.x;
    const dy = touch.clientY - track.y;
    if (track.sideways === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      track.sideways = Math.abs(dx) > Math.abs(dy) * 1.2;
      if (!track.sideways) {
        track = null;
        return;
      }
    }
    if (event.cancelable) event.preventDefault();
    track.dx = dx;
    onDrag?.(dx);
  };
  const end = (event) => {
    if (!track) return;
    const { sideways, dx, time } = track;
    track = null;
    if (sideways) onRelease?.(dx, Math.abs(dx) / Math.max(1, event.timeStamp - time));
  };
  const cancel = () => {
    if (track?.sideways) onRelease?.(0, 0);
    track = null;
  };
  target.addEventListener("touchstart", start, { passive: true });
  target.addEventListener("touchmove", move, { passive: false });
  target.addEventListener("touchend", end, { passive: true });
  target.addEventListener("touchcancel", cancel, { passive: true });
  return () => {
    target.removeEventListener("touchstart", start);
    target.removeEventListener("touchmove", move);
    target.removeEventListener("touchend", end);
    target.removeEventListener("touchcancel", cancel);
  };
}

// Eases `element` to `x` and then calls `after` (also if the transition
// never reports its end).
export function settleTranslate(element, x, after) {
  element.style.transition = "translate .22s cubic-bezier(.32, .72, 0, 1)";
  element.style.translate = `${x}px 0`;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    element.removeEventListener("transitionend", finish);
    after?.();
  };
  element.addEventListener("transitionend", finish);
  window.setTimeout(finish, 280);
}

export function clearTranslate(element) {
  element.style.transition = "";
  element.style.translate = "";
}

const pages = [];
let stopListening = null;
let active = null;

function elementOf(page) {
  const source = page?.element;
  return (typeof source === "function" ? source() : source?.current) || null;
}

function listen() {
  if (stopListening || typeof document === "undefined") return;
  stopListening = trackSidewaysSwipe(document, {
    canStart(target, touch) {
      active = null;
      const page = pages[pages.length - 1];
      const element = elementOf(page);
      if (!element || !(target instanceof Node) || !element.contains(target)) return false;
      // On the website the browser's own edge swipe already goes back.
      if (!isNativeTrial() && touch.clientX < 24) return false;
      if (overlayOpen() || startsOnSideways(target, element, page.ignore)) return false;
      active = { page, element };
      return true;
    },
    onDrag(dx) {
      if (!active) return;
      active.element.style.transition = "none";
      active.element.style.translate = `${Math.max(0, dx)}px 0`;
    },
    onRelease(dx, speed) {
      if (!active) return;
      const { page, element } = active;
      active = null;
      const width = element.getBoundingClientRect().width || window.innerWidth;
      if (dx > Math.min(120, width * 0.3) || (dx > 40 && speed > 0.5)) {
        settleTranslate(element, width, () => {
          page.back();
          window.requestAnimationFrame(() => clearTranslate(element));
        });
      } else {
        settleTranslate(element, 0, () => clearTranslate(element));
      }
    },
  });
}

// Registers a full-screen page for swipe-right-to-go-back. `element` is a ref
// or a stable function returning the page's element; `ignore` adds selectors a
// swipe must not start on.
export function useSwipeBack({ enabled = true, element, onBack, ignore = "" }) {
  const latest = useRef(onBack);
  useEffect(() => {
    latest.current = onBack;
  });
  useEffect(() => {
    if (!enabled) return undefined;
    const page = { element, ignore, back: () => latest.current?.() };
    pages.push(page);
    listen();
    return () => {
      const index = pages.indexOf(page);
      if (index >= 0) pages.splice(index, 1);
      if (!pages.length && stopListening) {
        stopListening();
        stopListening = null;
      }
    };
  }, [enabled, element, ignore]);
}
