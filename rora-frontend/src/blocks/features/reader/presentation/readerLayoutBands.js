// Reader alternative layouts — the shared responsive band vocabulary.
//
// ISOLATED + PURE (the hook below is the only React in the file).
//
// Both alternative roots recompose against the ROOT ELEMENT'S OWN INLINE SIZE,
// never the viewport. That is what makes the 640 CSS-px reflow at 200% zoom land
// on the phone composition deterministically, and what keeps the layouts correct
// wherever the Verse shell embeds them.
//
// CSS owns every purely visual recomposition. This module exists for the two
// decisions CSS cannot express honestly:
//
//   · whether the destination index is IN THE FLOW (a standing column) or is a
//     summoned MODAL sheet;
//   · whether the phone dock bar exists at all.
//
// Modality must be semantic: a root never infers `aria-modal` or inertness from
// computed CSS. The band boundaries below are the single source of truth and are
// asserted against the stylesheets by `readerLayoutBands.contract.mjs`, so JS
// and CSS cannot drift apart.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toLayoutLength } from "../../../../displayScale/displayScale.js";

export const READER_BAND = Object.freeze({
  B1: "b1",
  B2: "b2",
  B3: "b3",
  B4: "b4",
  B5: "b5",
  B6: "b6",
});

// Lower bound (inclusive) of each band, widest first, per layout. The layout
// stylesheets mirror these exactly.
//
// Reading Room — content pressure: the standing index survives to 980, becomes a
// summoned left sheet at 700–979, and the phone dock bar appears below 700.
export const READING_ROOM_BAND_MIN = Object.freeze([
  [READER_BAND.B1, 1360],
  [READER_BAND.B2, 1180],
  [READER_BAND.B3, 980],
  [READER_BAND.B4, 700],
  [READER_BAND.B5, 380],
  [READER_BAND.B6, 0],
]);

// Broadsheet — the lead stage loses its folio rail at 1200, its marginalia
// column at 1000, and becomes a single editorial column at 700; the catalogue
// steps 3 → 2 → 1 columns; the ribbon wraps to two rows below 360.
export const BROADSHEET_BAND_MIN = Object.freeze([
  [READER_BAND.B1, 1400],
  [READER_BAND.B2, 1200],
  [READER_BAND.B3, 1000],
  [READER_BAND.B4, 700],
  [READER_BAND.B5, 360],
  [READER_BAND.B6, 0],
]);

export function bandForWidth(width, table) {
  const w = typeof width === "number" && Number.isFinite(width) ? width : 0;
  for (const [band, min] of table) {
    if (w >= min) return band;
  }
  return READER_BAND.B6;
}

/** Rank 1..6, widest first. Useful for `rank >= 4` style predicates. */
export function bandRank(band) {
  const index = READING_ROOM_BAND_MIN.findIndex(([id]) => id === band);
  return index === -1 ? READING_ROOM_BAND_MIN.length : index + 1;
}

/**
 * Observe a layout root's own inline size and report its band.
 *
 * Reads before paint so the first commit is already correct, then tracks with a
 * ResizeObserver. Environments without ResizeObserver fall back to `resize`,
 * which is still an element measurement — the element is simply re-measured.
 */
export function useReaderLayoutBand(rootRef, table, { initial = READER_BAND.B1 } = {}) {
  const [band, setBand] = useState(initial);
  const bandRef = useRef(initial);

  const measure = useCallback(() => {
    const el = rootRef?.current;
    if (!el) return;
    // Band thresholds are layout pixels; a rect is viewport pixels, so
    // convert it (identity unless large-display root zoom is active).
    const width = el.getBoundingClientRect
      ? toLayoutLength(el.getBoundingClientRect().width)
      : el.clientWidth || 0;
    // A detached / not-yet-laid-out root measures 0. Reporting the narrowest
    // band there would flash the phone composition into a desktop mount, so
    // hold the last band.
    if (!(width > 0)) return;
    const next = bandForWidth(width, table);
    if (bandRef.current === next) return;
    bandRef.current = next;
    setBand(next);
  }, [rootRef, table]);

  useLayoutEffect(() => {
    measure();
  });

  useEffect(() => {
    const el = rootRef?.current;
    if (!el || typeof window === "undefined") return undefined;
    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(measure);
      observer.observe(el);
    }
    window.addEventListener("resize", measure);
    return () => {
      if (observer) observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [measure, rootRef]);

  return band;
}
