import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import { HOLE_PADDING } from "./tutorialPlacement.js";
import { TUTORIAL_ANCHOR_ATTRIBUTE, TUTORIAL_GROUP_ATTRIBUTE } from "./tutorialStory.js";

// How long a step waits for its anchor before settling for a centred card.
// Sections fetch on mount, and a list anchor only exists once its rows do, so
// this has to cover a cold request — but a tour that hangs on a missing
// element is worse than one that explains without pointing.
const TARGET_WAIT_MS = 3200;
const TARGET_POLL_MS = 120;
// A step lists anchors most specific first; a fallback (the dock button for a
// section, say) is always on screen and would win the first poll while the
// section it stands in for is still fading in. Each later name therefore
// waits this much longer than the one before it.
const FALLBACK_STAGGER_MS = 700;
// After settling for a centred card, keep looking (slowly) for a while: on a
// slow connection a section's data can land after the wait, and the light
// should still find it.
const LATE_POLL_MS = 800;
const LATE_WAIT_MS = 15000;
// Layout keeps moving after an anchor appears (images, late rows, the phone
// section-enter animation), so a found target is re-measured on a slow tick
// as well as on scroll and resize.
const TARGET_TRACK_MS = 400;
// Right after an anchor is found it can still be sliding in with its section
// (the phone section transition moves it by transform, which neither scroll
// nor resize events report), so it is followed frame by frame this long.
const TARGET_SETTLE_MS = 700;
// A target scrolled into the space a docked card leaves keeps this much room
// from the band's edges: the highlight's padding plus a little air.
const FIT_PAD = HOLE_PADDING + 4;
// Scrolls a step may make to fit its target beside the card: one when it is
// found, one when it has come to rest, one when the card's height settles.
const MAX_FIT_SCROLLS = 3;

function escapeAttributeValue(value) {
  return String(value).replace(/["\\]/g, "\\$&");
}

function isRendered(element) {
  if (!element || !element.isConnected) return false;
  if (typeof element.checkVisibility === "function"
    && !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) {
    return false;
  }
  const rect = element.getBoundingClientRect();
  return rect.width >= 4 && rect.height >= 4;
}

/**
 * The target for the first name that has one, considering only the first
 * `depth` names (all of them by default): the first rendered element anchored
 * with that name, or — for a page made of several boxes — every rendered
 * member of the group of that name (`members`; `element` is the first).
 */
export function findTutorialAnchor(names = [], { depth = Infinity, root = globalThis.document } = {}) {
  if (!root || !Array.isArray(names)) return null;
  const limit = Math.min(names.length, Math.max(1, depth));
  for (let index = 0; index < limit; index += 1) {
    const name = names[index];
    const value = escapeAttributeValue(name);
    for (const candidate of root.querySelectorAll(`[${TUTORIAL_ANCHOR_ATTRIBUTE}="${value}"]`)) {
      if (isRendered(candidate)) return { name, element: candidate, members: [candidate], index };
    }
    const members = [...root.querySelectorAll(`[${TUTORIAL_GROUP_ATTRIBUTE}="${value}"]`)].filter(isRendered);
    if (members.length > 0) return { name, element: members[0], members, index };
  }
  return null;
}

function sameRect(a, b) {
  if (!a || !b) return a === b;
  return Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.top - b.top) < 0.5
    && Math.abs(a.width - b.width) < 0.5
    && Math.abs(a.height - b.height) < 0.5
    && String(a.radii) === String(b.radii);
}

const CORNERS = ["borderTopLeftRadius", "borderTopRightRadius", "borderBottomRightRadius", "borderBottomLeftRadius"];

function cornerRadii(element, box) {
  const style = window.getComputedStyle(element);
  const limit = Math.min(box.width, box.height) / 2;
  return CORNERS.map((corner) => {
    const raw = String(style[corner] || "0").split(" ")[0];
    const value = parseFloat(raw) || 0;
    return Math.round(Math.min(raw.endsWith("%") ? (value / 100) * Math.min(box.width, box.height) : value, limit));
  });
}

/**
 * The target's own shape — its corner radii, clockwise from the top left — so
 * the highlight can trace the element instead of boxing it. A plain wrapper
 * takes the shape of the child that fills it (a card inside a positioning
 * shell). Null for a region with no shape of its own.
 */
function readShape(element) {
  const box = element.getBoundingClientRect();
  const own = cornerRadii(element, box);
  if (own.some((radius) => radius > 0)) return own;
  for (const child of element.children) {
    const inner = child.getBoundingClientRect();
    const fills = Math.abs(inner.left - box.left) <= 2
      && Math.abs(inner.top - box.top) <= 2
      && Math.abs(inner.width - box.width) <= 4
      && Math.abs(inner.height - box.height) <= 4;
    if (!fills) continue;
    const radii = cornerRadii(child, inner);
    if (radii.some((radius) => radius > 0)) return radii;
  }
  return null;
}

// Content that overhangs its own box by less than this is ignored (a badge on
// a button's corner); more, and the highlight takes in what is really there.
const SPILL_MIN = 12;
// …but never reaches further than this share of the box's own size: a stray
// decoration far away is not part of the target.
const SPILL_REACH = 0.3;

// A positioning wrapper is as big as its slot, not as what it shows: follow
// only-children down to the box that is actually painted.
function paintedBox(element) {
  let node = element;
  for (let depth = 0; depth < 3; depth += 1) {
    const kids = [...node.children].filter(isRendered);
    if (kids.length !== 1) break;
    [node] = kids;
  }
  return node.getBoundingClientRect();
}

/**
 * The box a person would call "that thing". Most elements are their own box;
 * a few lay children out past it without clipping (Overview's orbit hangs its
 * cards over both sides), and lighting only the box would slice them.
 */
function visualBounds(element) {
  const own = element.getBoundingClientRect();
  const style = window.getComputedStyle(element);
  if (style.overflowX !== "visible" || style.overflowY !== "visible") return { box: own, spilled: false };
  const reachX = own.width * SPILL_REACH;
  const reachY = own.height * SPILL_REACH;
  let { left, top, right, bottom } = own;
  for (const child of element.children) {
    if (!isRendered(child)) continue;
    const box = paintedBox(child);
    left = Math.min(left, Math.max(box.left, own.left - reachX));
    top = Math.min(top, Math.max(box.top, own.top - reachY));
    right = Math.max(right, Math.min(box.right, own.right + reachX));
    bottom = Math.max(bottom, Math.min(box.bottom, own.bottom + reachY));
  }
  const spilled = own.left - left > SPILL_MIN
    || own.top - top > SPILL_MIN
    || right - own.right > SPILL_MIN
    || bottom - own.bottom > SPILL_MIN;
  if (!spilled) return { box: own, spilled: false };
  return { box: { left, top, width: right - left, height: bottom - top }, spilled: true };
}

/**
 * What an ancestor's `overflow` leaves of a box: the orbit's outer cards run
 * past the Overview page's frame, which cuts them, and the light should end
 * where they do.
 */
function clipToAncestors(element, box) {
  let { left, top } = box;
  let right = box.left + box.width;
  let bottom = box.top + box.height;
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    const clipsX = style.overflowX !== "visible";
    const clipsY = style.overflowY !== "visible";
    if (!clipsX && !clipsY) continue;
    const frame = node.getBoundingClientRect();
    if (clipsX) {
      left = Math.max(left, frame.left);
      right = Math.min(right, frame.right);
    }
    if (clipsY) {
      top = Math.max(top, frame.top);
      bottom = Math.min(bottom, frame.bottom);
    }
  }
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

/** One box round every member of a target (usually there is only one). */
function groupBounds(members) {
  if (members.length === 1) {
    const bounds = visualBounds(members[0]);
    // Only content that spilled can have been cut by a frame further up; an
    // element's own box is left alone (a scroller is fitted, not trimmed).
    return bounds.spilled ? { ...bounds, box: clipToAncestors(members[0], bounds.box) } : bounds;
  }
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const member of members) {
    const bounds = visualBounds(member);
    const box = bounds.spilled ? clipToAncestors(member, bounds.box) : bounds.box;
    left = Math.min(left, box.left);
    top = Math.min(top, box.top);
    right = Math.max(right, box.left + box.width);
    bottom = Math.max(bottom, box.top + box.height);
  }
  // The parts sit edge to edge with their neighbours, like spilled content.
  return { box: { left, top, width: right - left, height: bottom - top }, spilled: true };
}

/**
 * Measure a target in LAYOUT pixels, clipped to the layout viewport. Under
 * large-display root zoom getBoundingClientRect() reports real pixels while a
 * fixed overlay is positioned in layout pixels, so the measurement is
 * converted before anything is drawn from it.
 */
function measure(members) {
  const bounds = groupBounds(members);
  const raw = toLayoutRect(bounds.box);
  const viewport = readLayoutViewport();
  const left = Math.max(0, raw.left);
  const top = Math.max(0, raw.top);
  const right = Math.min(viewport.width, raw.left + raw.width);
  const bottom = Math.min(viewport.height, raw.top + raw.height);
  return {
    left,
    top,
    width: Math.max(0, right - left),
    height: Math.max(0, bottom - top),
    // Which edges the viewport cut, so the highlight squares those corners.
    cut: {
      left: raw.left < 0,
      top: raw.top < 0,
      right: raw.left + raw.width > viewport.width,
      bottom: raw.top + raw.height > viewport.height,
    },
    // Spilled content, or several boxes lit as one, have no single outline
    // to trace.
    radii: bounds.spilled || members.length > 1 ? null : readShape(members[0]),
    spilled: bounds.spilled,
  };
}

function findScroller(element) {
  let node = element.parentElement;
  while (node && node !== document.body && node !== document.documentElement) {
    const { overflowY } = window.getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
    node = node.parentElement;
  }
  return null;
}

/**
 * How far to scroll `element`'s scroller so it sits inside one of `bands`
 * (the strips a docked card leaves free, preferred first), or null when it
 * already does or nothing can move it. Only as far as needed; a target
 * taller than the strip is brought up to show its start.
 */
function planFitScroll(element, bands) {
  const scroller = findScroller(element);
  if (!scroller) return null;
  const rect = toLayoutRect(element.getBoundingClientRect());
  const box = toLayoutRect(scroller.getBoundingClientRect());
  const usable = bands
    .map((band) => ({
      top: Math.max(band.top, box.top) + FIT_PAD,
      bottom: Math.min(band.bottom, box.top + box.height) - FIT_PAD,
    }))
    .filter((band) => band.bottom - band.top >= 40);
  if (!usable.length) return null;
  const bottom = rect.top + rect.height;
  if (usable.some((band) => rect.top >= band.top && bottom <= band.bottom)) return null;
  const band = usable[0];
  let delta = 0;
  if (rect.height > band.bottom - band.top) {
    if (Math.abs(rect.top - band.top) > 24) delta = rect.top - band.top;
  } else if (rect.top < band.top) {
    delta = rect.top - band.top;
  } else if (bottom > band.bottom) {
    delta = bottom - band.bottom;
  }
  return Math.abs(delta) >= 1 ? { scroller, delta } : null;
}

function needsScroll(element) {
  const rect = toLayoutRect(element.getBoundingClientRect());
  const viewport = readLayoutViewport();
  // Big regions (a whole hub column) can never fit; only bring them in when
  // their top edge is out of sight, and never fight a region already showing.
  if (rect.height >= viewport.height * 0.8) return rect.top < 0 || rect.top > viewport.height * 0.5;
  return rect.top < 8 || rect.bottom > viewport.height - 8;
}

/**
 * Resolve and track the spotlight target for a step.
 *
 * Returns { status, rect, anchor } where status is "idle" (no target wanted),
 * "searching", "found" or "missing". `stepKey` changes whenever the step does,
 * so the same anchor names on two consecutive steps still restart the search.
 *
 * `fitBands` (phones) lists the strips of screen the docked card leaves free,
 * preferred first. A target outside all of them is scrolled into the first
 * one when its scroller allows, instead of being centred on screen.
 * `missingWhen` names anchors whose presence proves the target is not coming
 * (an empty state), which ends the wait at once.
 */
export default function useTutorialTarget(names, {
  active = true,
  stepKey = "",
  reducedMotion = false,
  fitBands = null,
  missingWhen = null,
} = {}) {
  const [result, setResult] = useState({ status: "idle", rect: null, anchor: null });
  const namesKey = Array.isArray(names) ? names.join("|") : "";
  const missingKey = Array.isArray(missingWhen) ? missingWhen.join("|") : "";
  const rectRef = useRef(null);
  const bandsRef = useRef(fitBands);
  const fitRef = useRef(() => {});
  useLayoutEffect(() => {
    bandsRef.current = fitBands;
  }, [fitBands]);

  useEffect(() => {
    if (!active || !namesKey || typeof document === "undefined") {
      rectRef.current = null;
      setResult({ status: "idle", rect: null, anchor: null });
      return undefined;
    }

    const anchorNames = namesKey.split("|");
    const missingNames = missingKey ? missingKey.split("|") : [];
    let cancelled = false;
    let element = null;
    let members = [];
    let anchorName = null;
    let anchorIndex = 0;
    let pollTimer = null;
    let trackTimer = null;
    let frame = 0;
    let resizeObserver = null;
    let startedAt = Date.now();
    let reportedMissing = false;
    let settleFrame = 0;
    let fitScrolls = 0;

    rectRef.current = null;
    setResult({ status: "searching", rect: null, anchor: null });

    const publish = () => {
      frame = 0;
      if (cancelled) return;
      if (!element || !members.every(isRendered)) {
        // The anchor went away (a section swapped trees at a breakpoint).
        // Look again rather than pointing at empty space.
        element = null;
        members = [];
        stopTracking();
        startSearch();
        return;
      }
      if (anchorIndex > 0) {
        // Settled for a fallback; move up if the preferred anchor has since
        // arrived (a list that rendered after its data loaded).
        const better = findTutorialAnchor(anchorNames, { depth: anchorIndex });
        if (better) {
          stopTracking();
          attach(better);
          return;
        }
      }
      const next = measure(members);
      if (sameRect(rectRef.current, next)) return;
      rectRef.current = next;
      setResult({ status: "found", rect: next, anchor: anchorName });
    };

    const schedule = () => {
      if (frame || cancelled) return;
      frame = window.requestAnimationFrame(publish);
    };

    function stopTracking() {
      if (settleFrame) {
        window.cancelAnimationFrame(settleFrame);
        settleFrame = 0;
      }
      window.removeEventListener("scroll", schedule, true);
      window.removeEventListener("resize", schedule);
      if (resizeObserver) {
        resizeObserver.disconnect();
        resizeObserver = null;
      }
      if (trackTimer) {
        window.clearInterval(trackTimer);
        trackTimer = null;
      }
    }

    function track() {
      window.addEventListener("scroll", schedule, true);
      window.addEventListener("resize", schedule);
      if (typeof ResizeObserver === "function") {
        resizeObserver = new ResizeObserver(schedule);
        for (const member of members) resizeObserver.observe(member);
      }
      trackTimer = window.setInterval(schedule, TARGET_TRACK_MS);
      const settleUntil = Date.now() + TARGET_SETTLE_MS;
      const settle = () => {
        settleFrame = 0;
        if (cancelled || !element) return;
        schedule();
        if (Date.now() < settleUntil) settleFrame = window.requestAnimationFrame(settle);
        // Where it came to rest is where it is judged: a fit made while it
        // was still moving in may need finishing.
        else fitIntoBands();
      };
      settleFrame = window.requestAnimationFrame(settle);
    }

    // Move the target into the space the card leaves, when it is outside
    // it and its scroller can take it there.
    function fitIntoBands() {
      const bands = bandsRef.current;
      if (cancelled || !element || !bands?.length || fitScrolls >= MAX_FIT_SCROLLS) return false;
      const plan = planFitScroll(element, bands);
      if (!plan) return false;
      fitScrolls += 1;
      try {
        plan.scroller.scrollBy({ top: plan.delta, behavior: reducedMotion ? "auto" : "smooth" });
      } catch {
        plan.scroller.scrollTop += plan.delta;
      }
      return true;
    }
    fitRef.current = fitIntoBands;

    function attach(found) {
      element = found.element;
      members = found.members;
      anchorName = found.name;
      anchorIndex = found.index;
      if (bandsRef.current?.length) {
        fitIntoBands();
      } else if (needsScroll(element)) {
        try {
          element.scrollIntoView({
            block: "center",
            inline: "nearest",
            behavior: reducedMotion ? "auto" : "smooth",
          });
        } catch {
          element.scrollIntoView();
        }
      }
      track();
    }

    function startSearch() {
      startedAt = Date.now();
      reportedMissing = false;
      const attempt = () => {
        pollTimer = null;
        if (cancelled) return;
        const elapsed = Date.now() - startedAt;
        const found = findTutorialAnchor(anchorNames, { depth: 1 + Math.floor(elapsed / FALLBACK_STAGGER_MS) });
        if (found) {
          attach(found);
          return;
        }
        // An empty state on screen is proof the target is not coming: stop
        // waiting now (and keep the slow look-out below, in case it fills).
        const ruledOut = missingNames.length > 0 && Boolean(findTutorialAnchor(missingNames));
        if (elapsed < TARGET_WAIT_MS && !ruledOut) {
          pollTimer = window.setTimeout(attempt, TARGET_POLL_MS);
          return;
        }
        if (!reportedMissing) {
          reportedMissing = true;
          rectRef.current = null;
          setResult({ status: "missing", rect: null, anchor: null });
        }
        if (elapsed < LATE_WAIT_MS) pollTimer = window.setTimeout(attempt, LATE_POLL_MS);
      };
      attempt();
    }

    startSearch();

    return () => {
      cancelled = true;
      fitRef.current = () => {};
      if (pollTimer) window.clearTimeout(pollTimer);
      if (frame) window.cancelAnimationFrame(frame);
      stopTracking();
    };
  }, [active, missingKey, namesKey, stepKey, reducedMotion]);

  // The card settles its height after the target is found (and again when a
  // step's words change), which moves the free strip: fit again then.
  const bandsKey = Array.isArray(fitBands)
    ? fitBands.map((band) => `${Math.round(band.top)}:${Math.round(band.bottom)}`).join("|")
    : "";
  useEffect(() => {
    if (bandsKey) fitRef.current();
  }, [bandsKey]);

  return result;
}
