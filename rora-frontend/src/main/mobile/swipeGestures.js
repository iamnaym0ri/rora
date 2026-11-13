import { useCallback, useEffect, useRef } from "react";
import { isNativeTrial } from "../../platform/native.js";
import { prefersReducedMotion } from "../../platform/motionPreference.js";

/*
 * Sideways swipes on a phone.
 *
 * Swipe right to go back: a full-screen page with somewhere to go back to (a
 * DM thread, Settings, someone else's profile, a Verse preview) registers its
 * element and its back action through `useSwipeBack`, and the most recently
 * registered page answers. The page follows the finger and slides away when
 * the swipe is long or quick enough; otherwise it settles back. Its back
 * button and Android's Back go back the same way, as a finished swipe
 * (`animateSwipeBack`, the hook's `goBack`).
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

// Release 2.2.18 (owner item 16): `page` is the page being swiped. A page that is itself a dialog (the Aesthetic
// profile's post view) or sits inside one doesn't block its own swipe; any other overlay over it still does.
export function overlayOpen(page = null) {
  return [...document.querySelectorAll(OPEN_OVERLAY)].some((node) => node.getClientRects().length > 0
    && !(page && (node === page || node.contains(page))));
}

// Whether a touch on `target` starts on something, below `boundary`, that
// handles sideways movement itself. `extra` adds a page's own selectors.
// Release 2.2.18 (owner item 16): with `backward`, as the back swipe asks, a sideways scroller that is already at its
// start doesn't count: a swipe right can't scroll it, so the edge swipe goes back there (iOS and Instagram do the
// same over a photo carousel). Other sideways gestures, which go both ways, keep the plain rule.
export function startsOnSideways(target, boundary, extra = "", { backward = false } = {}) {
  const selector = extra ? `${SELF_SWIPING}, ${extra}` : SELF_SWIPING;
  let node = target instanceof Element ? target : target?.parentElement || null;
  for (; node && node !== boundary; node = node.parentElement) {
    if (node.matches(selector)) return true;
    if (node.scrollWidth > node.clientWidth + 1) {
      const overflowX = getComputedStyle(node).overflowX;
      if ((overflowX === "auto" || overflowX === "scroll") && (!backward || node.scrollLeft > 1)) return true;
    }
  }
  return false;
}

// Follows one finger moving sideways on `target`. A gesture that sets off
// mostly vertically is let go, so scrolling is untouched; one that sets off
// sideways keeps the page from scrolling under it. `onRelease` gets the
// distance and the finger's speed over its last few moves, in px/ms (the
// speed at the moment of release, not the average since the start, so a slow
// drag finished with a flick reads as a flick).
//
// A touch's later events all go to the element it began on, even once that
// element has left the page, and from there they never reach `target`: React
// swapping an inbox section's loading rows for its rows under the finger lost
// the rest of the swipe and left the list part-way across. So a followed
// touch is also heard on that element, which takes an event only when it is
// no longer inside `target`; until then everything happens on `target`.
export function trackSidewaysSwipe(target, { canStart, onDrag, onRelease }) {
  let track = null;
  let origin = null;
  const start = (event) => {
    unfollow();
    track = null;
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (canStart && !canStart(event.target, touch)) return;
    track = { x: touch.clientX, y: touch.clientY, time: event.timeStamp, sideways: null, dx: 0, samples: [[touch.clientX, event.timeStamp]] };
    follow(event.target);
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
        unfollow();
        return;
      }
    }
    if (event.cancelable) event.preventDefault();
    track.dx = dx;
    track.samples.push([touch.clientX, event.timeStamp]);
    if (track.samples.length > 5) track.samples.shift();
    onDrag?.(dx);
  };
  const end = (event) => {
    if (!track) return;
    const { sideways, dx, time, samples } = track;
    track = null;
    unfollow();
    if (!sideways) return;
    const [first, last] = [samples[0], samples[samples.length - 1]];
    const recent = last[1] - first[1] > 8 ? Math.abs(last[0] - first[0]) / (last[1] - first[1]) : 0;
    onRelease?.(dx, Math.max(recent, Math.abs(dx) / Math.max(1, event.timeStamp - time)));
  };
  const cancel = () => {
    if (track?.sideways) onRelease?.(0, 0);
    track = null;
    unfollow();
  };
  const away = (handler) => (event) => {
    if (origin && !target.contains(origin)) handler(event);
  };
  const awayMove = away(move);
  const awayEnd = away(end);
  const awayCancel = away(cancel);
  const follow = (node) => {
    if (!node || node === target) return;
    origin = node;
    origin.addEventListener("touchmove", awayMove, { passive: false });
    origin.addEventListener("touchend", awayEnd, { passive: true });
    origin.addEventListener("touchcancel", awayCancel, { passive: true });
  };
  const unfollow = () => {
    if (!origin) return;
    origin.removeEventListener("touchmove", awayMove);
    origin.removeEventListener("touchend", awayEnd);
    origin.removeEventListener("touchcancel", awayCancel);
    origin = null;
  };
  target.addEventListener("touchstart", start, { passive: true });
  target.addEventListener("touchmove", move, { passive: false });
  target.addEventListener("touchend", end, { passive: true });
  target.addEventListener("touchcancel", cancel, { passive: true });
  return () => {
    unfollow();
    target.removeEventListener("touchstart", start);
    target.removeEventListener("touchmove", move);
    target.removeEventListener("touchend", end);
    target.removeEventListener("touchcancel", cancel);
  };
}

// Eases `element` to `x` and then calls `after` (also if the transition
// never reports its end). With motion reduced it is there at once: the page
// followed the finger, but nothing slides on by itself (motionPreference.js).
export function settleTranslate(element, x, after, duration = 220) {
  if (prefersReducedMotion()) {
    element.style.transition = "none";
    element.style.translate = `${x}px 0`;
    after?.();
    return;
  }
  element.style.transition = `translate ${Math.round(duration)}ms cubic-bezier(.32, .72, 0, 1)`;
  element.style.translate = `${x}px 0`;
  let done = false;
  const finish = (event) => {
    // Only the element's own slide: a transition ending inside it bubbles here
    // too (a pressed back button's background), which ended the slide early.
    if (done || (event && event.target !== element)) return;
    done = true;
    element.removeEventListener("transitionend", finish);
    after?.();
  };
  element.addEventListener("transitionend", finish);
  window.setTimeout(finish, duration + 60);
}

export function clearTranslate(element) {
  element.style.transition = "";
  element.style.translate = "";
}

const pages = [];
let stopListening = null;
let active = null;
// The page on its way back (a released swipe or animateSwipeBack), until it
// has settled: one back at a time, so a second press does nothing.
let leaving = null;

// In the app a swipe from the left edge always means back, even where the
// page lets its own content take sideways swipes (a DM's swipe-to-reply).
// Fields and things that scroll sideways keep the gesture anywhere.
const BACK_EDGE_PX = 32;

// A page's element: the element itself, a ref, or a function returning it.
function resolveElement(source) {
  if (typeof source === "function") return source() || null;
  if (source && typeof source === "object" && "current" in source) return source.current || null;
  return source || null;
}

function elementOf(page) {
  return resolveElement(page?.element);
}

// What the rest of the screen does while a page is swiped (main.css, "swipe
// back"): the page casts a shadow over what it reveals, a DM's list shows
// through underneath, and a profile's banner leaves with the profile.
function showSwipe(element, progress) {
  const root = document.documentElement;
  element.classList.add("rora-swipe-page");
  root.classList.add("is-swipe-back-active");
  root.style.setProperty("--swipe-back-progress", Math.min(1, Math.max(0, progress)).toFixed(3));
}

function endSwipe(element) {
  const root = document.documentElement;
  element.classList.remove("rora-swipe-page");
  root.classList.remove("is-swipe-back-active");
  root.style.removeProperty("--swipe-back-progress");
}

// How far a page's shadow (.rora-swipe-page in main.css) reaches past its
// left edge. A page that goes back moves this much further than the screen,
// so no sliver of it or its shadow stays in view while the next screen is
// drawn (a profile is inset 8px: moved by its own width, 8px of it stayed).
const SHADOW_REACH_PX = 56;
// rora-swipe-return in main.css.
const RETURN_SLIDE_MS = 300;
// A back button's slide off the screen: an iOS navigation pop.
const BACK_SLIDE_MS = 300;
// A page still showing this long after `back()` is brought back anyway.
const SWAP_WAIT_MS = 1200;

// After going back the page stays where the swipe left it, off the screen to
// the right, until React has swapped it out: unmounted, or hidden by its
// section. Clearing it straight after `back()`, as before, let the old page
// flash back into place while React was still swapping screens, which takes a
// third of a second from a profile to Messages. A page that said it stays
// (useSwipeBack's `stays`: Settings closing a section onto its list, a profile
// going back to the profile before it) comes back in from the left with its
// new content, the way a previous screen returns. Only the page can say so: a
// profile going back to Messages also re-renders before React swaps it out.
function settleAfterBack(element, stays) {
  let settled = false;
  let observer = null;
  let timer = 0;
  const gone = () => !element.isConnected || element.getClientRects().length === 0;
  const settle = (reused) => {
    if (settled) return;
    settled = true;
    observer?.disconnect();
    window.clearTimeout(timer);
    clearTranslate(element);
    endSwipe(element);
    if (leaving === element) leaving = null;
    if (!reused) {
      // The screen it went back to is arriving now: let its slide finish.
      endReturning(RETURN_SLIDE_MS + 40);
      return;
    }
    // Its own return is the whole arrival: no second, screen-wide one.
    endReturning(0);
    if (prefersReducedMotion()) return;
    element.animate?.(
      [{ translate: "-22% 0", opacity: 0.55 }, { translate: "0 0", opacity: 1 }],
      { duration: 280, easing: "cubic-bezier(.32, .72, 0, 1)" },
    );
  };
  // A page that stays returns once React has drawn its new content, unless it
  // turns out hidden a frame or two later after all.
  const confirm = (frames = 2) => {
    if (settled) return;
    if (gone()) settle(false);
    else if (frames > 0) window.requestAnimationFrame(() => confirm(frames - 1));
    else settle(true);
  };
  const watch = () => {
    if (settled) return;
    if (gone()) settle(false);
    else window.requestAnimationFrame(watch);
  };
  if (gone()) {
    settle(false);
    return;
  }
  if (stays) {
    observer = new MutationObserver(() => {
      observer.disconnect();
      confirm();
    });
    observer.observe(element, { childList: true, subtree: true, characterData: true });
  }
  window.requestAnimationFrame(watch);
  timer = window.setTimeout(() => settle(!gone()), SWAP_WAIT_MS);
}

// While a whole screen goes back, the screen it goes back to slides in
// (main.css). A pane (an open DM) uncovers what was already showing under it
// instead, which takes the screen without replaying its own entrance. The
// class stays until that slide has run (settleAfterBack); the timer here is
// only a backstop.
let returningTimer = 0;
function markReturning(wholeScreen = true) {
  window.clearTimeout(returningTimer);
  document.documentElement.classList.add(wholeScreen ? "is-swipe-back-returning" : "is-swipe-back-uncovering");
  returningTimer = window.setTimeout(() => endReturning(0), SWAP_WAIT_MS + RETURN_SLIDE_MS + 200);
}

function endReturning(after) {
  window.clearTimeout(returningTimer);
  returningTimer = window.setTimeout(() => document.documentElement.classList.remove("is-swipe-back-returning", "is-swipe-back-uncovering"), after);
}

// How far a page at `left` moves to leave the screen, shadow included.
function awayFrom(left) {
  return Math.ceil(window.innerWidth - left) + SHADOW_REACH_PX;
}

// Once a page is off the screen, swiped or pressed: it goes back, and stays
// off until React has swapped it out (settleAfterBack). A whole screen (a
// profile, a Verse preview) goes back to another screen, which slides in as it
// arrives (main.css). A pane inside a section (an open DM) uncovers its own
// list instead, already showing.
// True only while a finished swipe (or an animated back) is running its page's back action.
let finishing = false;

function goneBack(element, page) {
  const section = element.closest(".main-section");
  const wholeScreen = !section || section === element;
  const stays = page.stays();
  if (!wholeScreen) markReturning(false);
  else if (!stays) markReturning();
  try {
    finishing = true;
    page.back();
  } finally {
    finishing = false;
    settleAfterBack(element, stays);
  }
}

// Release 2.2.18 (owner item 13): a page whose back action is reached both from its own swipe and from Android's
// Back (through the native back stack, as the Aesthetic Verse's pages are) asks this. True means a finished swipe
// has already slid the page off and it only closes; otherwise it plays the slide with animateSwipeBack.
export function swipeBackFinishing() {
  return finishing;
}

// Goes back from a page the way a finished swipe does, from its start: for
// its back button and Android's Back. The page slides off to the right,
// shadow and all, while what it uncovers comes in from the left and brightens
// exactly as under a finger (main.css reads --swipe-back-progress from where
// the page is each frame), then it goes back as a released swipe does.
// `element` is the page (an element, a ref or a function returning one),
// `back` its back action, `stays` (a boolean, or a function asked just before
// going back) useSwipeBack's. With motion reduced, or no page showing, it goes
// back at once; while a back is under way another press does nothing.
export function animateSwipeBack({ element, back, stays = false } = {}) {
  if (leaving) return;
  const page = {
    back: () => back?.(),
    stays: () => Boolean(typeof stays === "function" ? stays() : stays),
  };
  const node = resolveElement(element);
  const rect = node?.isConnected ? node.getBoundingClientRect() : null;
  if (!rect?.width || !rect.height || prefersReducedMotion()) {
    page.back();
    return;
  }
  leaving = node;
  // A drag on the page (a finger down when Back was pressed) is let go.
  active = null;
  const from = Math.max(0, parseFloat(node.style.translate) || 0);
  const left = rect.left - from;
  node.style.transition = "none";
  node.style.translate = `${from}px 0`;
  showSwipe(node, from / rect.width);
  // The start is drawn as it is, so the slide runs from it.
  node.getBoundingClientRect();
  let frame = 0;
  const follow = () => {
    const x = parseFloat(window.getComputedStyle(node).translate) || 0;
    showSwipe(node, x / rect.width);
    frame = window.requestAnimationFrame(follow);
  };
  frame = window.requestAnimationFrame(follow);
  settleTranslate(node, awayFrom(left), () => {
    window.cancelAnimationFrame(frame);
    // The page left on its own meanwhile: nothing goes back from elsewhere.
    if (!node.isConnected) {
      clearTranslate(node);
      endSwipe(node);
      leaving = null;
      return;
    }
    showSwipe(node, 1);
    goneBack(node, page);
  }, BACK_SLIDE_MS);
}

function listen() {
  if (stopListening || typeof document === "undefined") return;
  stopListening = trackSidewaysSwipe(document, {
    canStart(target, touch) {
      active = null;
      if (leaving) return false;
      const page = pages[pages.length - 1];
      const element = elementOf(page);
      if (!element || !(target instanceof Node)) return false;
      const rect = element.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      // Inset full pages leave a narrow strip of their containing stage at
      // the physical edge. It belongs to the same back gesture, but a sibling
      // control or anything above/below the page does not.
      const gutter = target.contains(element) && rect.left <= BACK_EDGE_PX
        && touch.clientX >= 0 && touch.clientX < rect.left
        && touch.clientY >= rect.top && touch.clientY <= rect.bottom;
      if (!element.contains(target) && !gutter) return false;
      // On the website the browser's own edge swipe already goes back.
      if (!isNativeTrial() && touch.clientX < 24) return false;
      if (touch.clientX > BACK_EDGE_PX) return false;
      if (overlayOpen(element) || startsOnSideways(target, element, page.ignore, { backward: true })) return false;
      active = { page, element, width: rect.width || window.innerWidth, left: rect.left };
      return true;
    },
    onDrag(dx) {
      if (!active) return;
      const x = Math.max(0, dx);
      active.element.style.transition = "none";
      active.element.style.translate = `${x}px 0`;
      showSwipe(active.element, x / active.width);
    },
    onRelease(dx, speed) {
      if (!active) return;
      const { page, element, width, left } = active;
      active = null;
      // The page left while the finger was down (its touch is followed to the
      // end): only what the drag showed is undone, and nothing goes back.
      if (!element.isConnected) {
        endSwipe(element);
        return;
      }
      if (dx > Math.min(120, width * 0.3) || (dx > 40 && speed > 0.5)) {
        // The rest of the way off the screen, shadow included, at the
        // finger's own pace within reason.
        const away = awayFrom(left);
        const duration = Math.min(260, Math.max(140, (away - dx) / Math.max(speed, 1.1)));
        leaving = element;
        showSwipe(element, 1);
        settleTranslate(element, away, () => goneBack(element, page), duration);
      } else {
        showSwipe(element, 0);
        settleTranslate(element, 0, () => {
          clearTranslate(element);
          endSwipe(element);
        });
      }
    },
  });
}

// Registers a full-screen page for swipe-right-to-go-back. `element` is a ref
// or a stable function returning the page's element; `ignore` adds selectors a
// swipe must not start on; `stays`, asked just before going back, says whether
// this same page then shows where it went back to (settleAfterBack).
//
// Returns `goBack`, a stable function for the page's back button and its
// Android Back (useDismissLayer): it slides the page away as a finished swipe
// does, then calls `onBack`. While the hook is not enabled (no phone) it only
// calls `onBack`. A swipe still calls `onBack` itself, so `onBack` stays the
// plain close: the swipe has already moved the page off.
export function useSwipeBack({ enabled = true, element, onBack, ignore = "", stays = null }) {
  const latest = useRef({ enabled, element, onBack, stays });
  useEffect(() => {
    latest.current = { enabled, element, onBack, stays };
  });
  useEffect(() => {
    if (!enabled) return undefined;
    const page = {
      element,
      ignore,
      back: () => latest.current.onBack?.(),
      stays: () => Boolean(latest.current.stays?.()),
    };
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
  return useCallback(() => {
    const now = latest.current;
    if (!now.enabled) {
      now.onBack?.();
      return;
    }
    animateSwipeBack({
      element: now.element,
      back: () => latest.current.onBack?.(),
      stays: () => Boolean(latest.current.stays?.()),
    });
  }, []);
}
