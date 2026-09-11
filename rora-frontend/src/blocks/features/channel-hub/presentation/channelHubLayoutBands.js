// Channel Hub alternative layouts — the shared responsive band vocabulary.
//
// ISOLATED + PURE (the hook below is the only React in the file).
//
// Both alternative layouts recompose against the ROOT ELEMENT'S OWN INLINE SIZE,
// never the viewport: the same principle the canonical Switchboard applies with
// `container-type: inline-size`. That is what makes 640 CSS px at 200% zoom land
// on the TABLET composition (B5) rather than the phone one, and what keeps the
// layouts correct wherever the Verse shell embeds them.
//
// CSS owns every purely visual recomposition through `@container chx (...)`.
// This module exists for the decisions CSS cannot express honestly:
//
//   · whether the navigator is IN THE FLOW or is a summoned MODAL surface;
//   · whether the context surface is a docked complementary region, a modal
//     dialog, or a bottom sheet.
//
// Modality must be semantic (blueprint P-3): a new layout never infers
// `aria-modal` or inertness from computed CSS. The band boundaries below are the
// single source of truth and are asserted against the stylesheets by
// `channelHubLayoutBands.contract.mjs`, so JS and CSS cannot drift apart.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toLayoutLength } from "../../../../displayScale/displayScale.js";

export const CHANNEL_HUB_BAND = Object.freeze({
  B1: "b1", // >= 1360 — widest desktop
  B2: "b2", // 1200–1359.98
  B3: "b3", // 980–1199.98
  B4: "b4", // 700–979.98
  B5: "b5", // 620–699.98 — the 200% zoom band; TABLET architecture, not phone
  B6: "b6", // 360.02–619.98 — phone
  B7: "b7", // <= 360 — small phone
});

// Lower bound (inclusive) of each band, widest first. The CSS mirrors these
// exactly; the contract test parses both stylesheets to prove it.
export const CHANNEL_HUB_BAND_MIN = Object.freeze([
  [CHANNEL_HUB_BAND.B1, 1360],
  [CHANNEL_HUB_BAND.B2, 1200],
  [CHANNEL_HUB_BAND.B3, 980],
  [CHANNEL_HUB_BAND.B4, 700],
  [CHANNEL_HUB_BAND.B5, 620],
  [CHANNEL_HUB_BAND.B6, 360.02],
  [CHANNEL_HUB_BAND.B7, 0],
]);

export function bandForWidth(width) {
  const w = typeof width === "number" && Number.isFinite(width) ? width : 0;
  for (const [band, min] of CHANNEL_HUB_BAND_MIN) {
    if (w >= min) return band;
  }
  return CHANNEL_HUB_BAND.B7;
}

/** Rank 1..7, widest first. Useful for `rank <= 3` style predicates. */
export function bandRank(band) {
  const index = CHANNEL_HUB_BAND_MIN.findIndex(([id]) => id === band);
  return index === -1 ? CHANNEL_HUB_BAND_MIN.length : index + 1;
}

export function isPhoneBand(band) {
  return band === CHANNEL_HUB_BAND.B6 || band === CHANNEL_HUB_BAND.B7;
}

/**
 * Observe a layout root's own inline size and report its band.
 *
 * Reads before paint so the first commit is already correct, then tracks with a
 * ResizeObserver. Environments without ResizeObserver fall back to `resize`,
 * which is still an element measurement — the element is simply re-measured.
 */
export function useChannelHubLayoutBand(rootRef, { initial = CHANNEL_HUB_BAND.B1 } = {}) {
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
    // A detached / not-yet-laid-out root measures 0. Reporting B7 there would
    // flash the phone composition into a desktop mount, so hold the last band.
    if (!(width > 0)) return;
    const next = bandForWidth(width);
    if (bandRef.current === next) return;
    bandRef.current = next;
    setBand(next);
  }, [rootRef]);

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
