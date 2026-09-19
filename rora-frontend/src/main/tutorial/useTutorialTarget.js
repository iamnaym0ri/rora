import { useEffect, useRef, useState } from "react";
import { readLayoutViewport, toLayoutRect } from "../../displayScale/displayScale.js";
import { TUTORIAL_ANCHOR_ATTRIBUTE } from "./tutorialStory.js";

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
 * The first rendered element for the first anchor name that has one,
 * considering only the first `depth` names (all of them by default).
 */
export function findTutorialAnchor(names = [], { depth = Infinity, root = globalThis.document } = {}) {
  if (!root || !Array.isArray(names)) return null;
  const limit = Math.min(names.length, Math.max(1, depth));
  for (let index = 0; index < limit; index += 1) {
    const name = names[index];
    const selector = `[${TUTORIAL_ANCHOR_ATTRIBUTE}="${escapeAttributeValue(name)}"]`;
    const candidates = root.querySelectorAll(selector);
    for (const candidate of candidates) {
      if (isRendered(candidate)) return { name, element: candidate, index };
    }
  }
  return null;
}

function sameRect(a, b) {
  if (!a || !b) return a === b;
  return Math.abs(a.left - b.left) < 0.5
    && Math.abs(a.top - b.top) < 0.5
    && Math.abs(a.width - b.width) < 0.5
    && Math.abs(a.height - b.height) < 0.5;
}

/**
 * Measure an element in LAYOUT pixels, clipped to the layout viewport. Under
 * large-display root zoom getBoundingClientRect() reports real pixels while a
 * fixed overlay is positioned in layout pixels, so the measurement is
 * converted before anything is drawn from it.
 */
function measure(element) {
  const raw = toLayoutRect(element.getBoundingClientRect());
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
  };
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
 */
export default function useTutorialTarget(names, { active = true, stepKey = "", reducedMotion = false } = {}) {
  const [result, setResult] = useState({ status: "idle", rect: null, anchor: null });
  const namesKey = Array.isArray(names) ? names.join("|") : "";
  const rectRef = useRef(null);

  useEffect(() => {
    if (!active || !namesKey || typeof document === "undefined") {
      rectRef.current = null;
      setResult({ status: "idle", rect: null, anchor: null });
      return undefined;
    }

    const anchorNames = namesKey.split("|");
    let cancelled = false;
    let element = null;
    let anchorName = null;
    let anchorIndex = 0;
    let pollTimer = null;
    let trackTimer = null;
    let frame = 0;
    let resizeObserver = null;
    let startedAt = Date.now();
    let reportedMissing = false;

    rectRef.current = null;
    setResult({ status: "searching", rect: null, anchor: null });

    const publish = () => {
      frame = 0;
      if (cancelled) return;
      if (!element || !isRendered(element)) {
        // The anchor went away (a section swapped trees at a breakpoint).
        // Look again rather than pointing at empty space.
        element = null;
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
      const next = measure(element);
      if (sameRect(rectRef.current, next)) return;
      rectRef.current = next;
      setResult({ status: "found", rect: next, anchor: anchorName });
    };

    const schedule = () => {
      if (frame || cancelled) return;
      frame = window.requestAnimationFrame(publish);
    };

    function stopTracking() {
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
        resizeObserver.observe(element);
      }
      trackTimer = window.setInterval(schedule, TARGET_TRACK_MS);
      schedule();
    }

    function attach(found) {
      element = found.element;
      anchorName = found.name;
      anchorIndex = found.index;
      if (needsScroll(element)) {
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
        if (elapsed < TARGET_WAIT_MS) {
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
      if (pollTimer) window.clearTimeout(pollTimer);
      if (frame) window.cancelAnimationFrame(frame);
      stopTracking();
    };
  }, [active, namesKey, stepKey, reducedMotion]);

  return result;
}
