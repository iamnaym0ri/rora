// Variant Layer — Design Studio — the plate and its composition modes.
//
// The Studio composes against ITS OWN PLATE, never against the browser window.
// That distinction is the whole point of the realignment: the old build switched
// layout on `window.innerWidth` while occupying the entire viewport, so the two
// happened to agree. Now the plate is a bounded overlay panel, and a 720px-wide
// window and a 720px-wide plate inside a 1920px window must compose identically.
//
// Measurement is a ResizeObserver writing `data-mode`, rather than a container
// query, because the same numbers have to be readable from JavaScript: the modes
// decide which regions exist at all, not merely how they are painted.

import { useEffect, useLayoutEffect, useRef, useState } from "react";

export const STUDIO_MODES = Object.freeze({
  WIDE: "wide",
  SPLIT: "split",
  STACK: "stack",
  FLOW: "flow",
});

// `flow` is for phone-width plates only. A SHORT plate (a desktop at 200% zoom,
// 662 × 396) deliberately stays `split`: stacking a context row, a tab row, a
// toolbar and a truth strip onto 396px of height is exactly what produced the
// 35px preview bench, and two columns spend that height on the specimen instead.
export function studioModeFor(width, height) {
  if (width < 620) return STUDIO_MODES.FLOW;
  if (width >= 1100) return STUDIO_MODES.WIDE;
  if (width >= 880) return STUDIO_MODES.SPLIT;
  return height >= 640 ? STUDIO_MODES.STACK : STUDIO_MODES.SPLIT;
}

// Touch sizing follows the INPUT context, not the composition. Phone sheets and
// tablet-shaped plates raise every target to 44px; a 200%-zoom desktop plate is
// short AND fine-pointered, so it keeps desktop density and spends the height it
// saves on the bench. A genuinely coarse pointer always wins.
export function studioTouchFor(mode, width, height, coarsePointer) {
  if (coarsePointer) return true;
  if (mode === STUDIO_MODES.FLOW || mode === STUDIO_MODES.STACK) return true;
  return mode === STUDIO_MODES.SPLIT && width < 1000 && height >= 640;
}

const SHORT_PLATE_HEIGHT = 520;

function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(pointer: coarse)");
    const sync = () => setCoarse(query.matches);
    sync();
    // Safari < 14 only has the deprecated listener API.
    if (query.addEventListener) {
      query.addEventListener("change", sync);
      return () => query.removeEventListener("change", sync);
    }
    query.addListener(sync);
    return () => query.removeListener(sync);
  }, []);
  return coarse;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    if (query.addEventListener) {
      query.addEventListener("change", sync);
      return () => query.removeEventListener("change", sync);
    }
    query.addListener(sync);
    return () => query.removeListener(sync);
  }, []);
  return reduced;
}

/**
 * Measures a plate element and derives its composition. Exported on its own so
 * certification can drive the same derivation the component uses.
 */
export function usePlateComposition(ref, { forcedMode = null } = {}) {
  const coarsePointer = useCoarsePointer();
  const [size, setSize] = useState({ width: 0, height: 0 });

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    // `clientWidth`/`clientHeight` are the plate's own content box. They exclude
    // its border, which is what the interior actually gets to lay out inside.
    const measure = () => {
      const width = node.clientWidth;
      const height = node.clientHeight;
      if (width <= 0 || height <= 0) return;
      setSize((current) => (current.width === width && current.height === height
        ? current
        : { width, height }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);

  const { width, height } = size;
  // Before the first measurement there is nothing honest to say about the plate,
  // so the composition stays unresolved rather than flashing a desktop rail into
  // a phone sheet. `null` renders the spine and no region-specific chrome.
  const measured = width > 0 && height > 0;
  const mode = forcedMode || (measured ? studioModeFor(width, height) : null);
  return {
    measured,
    width,
    height,
    mode,
    touch: mode ? studioTouchFor(mode, width, height, coarsePointer) : coarsePointer,
    short: measured && height < SHORT_PLATE_HEIGHT,
    coarsePointer,
  };
}

/**
 * The plate itself: a bounded flex spine of header · body · action bar.
 *
 * `.dsx` deliberately does NOT carry `role="dialog"` / `aria-modal`. The shared
 * overlay host in `Verse.jsx` already owns those on `.v-overlay-root`, and two
 * nested modal dialogs is one accessibility tree too many.
 */
export function StudioPlate({
  plateRef,
  composition,
  reducedMotion = false,
  className = "",
  children,
  ...rest
}) {
  const systemReduced = useReducedMotion();
  const reduced = reducedMotion || systemReduced;
  return (
    <div
      className={`dsx${className ? ` ${className}` : ""}`}
      ref={plateRef}
      data-studio-root
      data-mode={composition.mode || undefined}
      data-touch={composition.touch ? "1" : "0"}
      data-short={composition.short ? "1" : "0"}
      data-reduced={reduced ? "1" : "0"}
      // Flips exactly once, on the first measured commit. The reveal is a
      // one-shot CSS animation hung off it, so nothing re-plays on resize.
      data-ready={composition.measured ? "1" : "0"}
      data-plate-width={composition.measured ? String(composition.width) : undefined}
      data-plate-height={composition.measured ? String(composition.height) : undefined}
      {...rest}
    >
      {children}
    </div>
  );
}

/**
 * The body frame. Every composition is `header · body · bar`; only the body's
 * internal allocation changes, and each variant sets its own containment so a
 * region can never grow the plate.
 */
export function StudioBody({ mode, menu, rail, tabs, children }) {
  const column = mode === STUDIO_MODES.STACK
    || mode === STUDIO_MODES.FLOW
    || mode === STUDIO_MODES.SPLIT;
  return (
    <div className="dsx-body" data-body-mode={mode || undefined}>
      {mode === STUDIO_MODES.WIDE && rail}
      {column && menu}
      {tabs}
      <div className="dsx-work">{children}</div>
    </div>
  );
}

export function useStudioPlate(options) {
  const ref = useRef(null);
  const composition = usePlateComposition(ref, options);
  return { plateRef: ref, composition };
}

/**
 * The boot frame.
 *
 * The Studio cannot render its composition until the plate has been measured —
 * the mode decides which regions exist at all, so guessing would mean mounting a
 * rail and then throwing it away. That single pre-measurement commit used to
 * paint an empty plate, which read as a broken overlay for exactly as long as it
 * took the ResizeObserver to fire.
 *
 * This is what it paints instead: the SHAPE the composition is about to take, at
 * the size it is about to take it, with a slow shimmer that says "loading"
 * without claiming any particular content. It is `aria-hidden` with a polite
 * status line beside it, so a screen reader is told once, in words, rather than
 * being walked through a dozen meaningless placeholder boxes.
 */
export function StudioBoot({ mode = STUDIO_MODES.WIDE }) {
  const rail = mode === STUDIO_MODES.WIDE;
  return (
    <div className="dsx-body dsx-boot" data-body-mode={mode || undefined}>
      <span className="dsx-sr" role="status">Design Studio is opening.</span>
      {rail && (
        <div className="dsx-boot-rail" aria-hidden="true">
          <span className="dsx-sk t" />
          {[0, 1, 2, 3, 4, 5].map((row) => (
            <span className="dsx-sk r" key={row} style={{ animationDelay: `${row * 55}ms` }} />
          ))}
        </div>
      )}
      <div className="dsx-work" aria-hidden="true">
        <div className="dsx-boot-stage">
          <span className="dsx-sk bar" />
          <span className="dsx-sk canvas" />
        </div>
        <div className="dsx-boot-insp">
          <span className="dsx-sk t" />
          {[0, 1, 2].map((card) => (
            <span className="dsx-sk card" key={card} style={{ animationDelay: `${card * 90}ms` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
