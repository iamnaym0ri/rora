// Where the coach card sits and how much of its target stays lit. Pure
// geometry in layout pixels, so the contract test can pin it without a
// browser.

const MARGIN = 16;
const GAP = 14;
// A region with no shape of its own (a whole column, a stage) gets a little
// breathing room and soft corners.
export const HOLE_PADDING = 8;
const REGION_RADIUS = 16;
// A target with a shape of its own (a card, a pill, the dock's round button)
// is traced instead: the same corners, this far out — the distance Rora's
// focus rings keep (outline-offset: 2px).
export const SHAPE_PADDING = 3;
// Corners on an edge the light was cut at (the viewport, or the gap kept
// before the card) are nearly square: the target carries on past them.
const CUT_RADIUS = 6;
// A card floating over a whole-page target keeps this far from its edges.
const OVER_INSET = 24;
// Phones dock the card to the top or bottom edge, this far in (plus the
// safe area).
export const PHONE_EDGE = 12;
// A highlight cut down to the space the card leaves still reads as "this"
// only while enough of the target stays lit; below this the card covers it.
const MIN_LIT = 56;
// A phone keeps the START of a tall target lit (the card at the bottom)
// whenever that shows at least this much of it.
const START_LIT = 120;

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

// Corner order is CSS's: top-left, top-right, bottom-right, bottom-left.
const EDGE_CORNERS = { top: [0, 1], right: [1, 2], bottom: [2, 3], left: [3, 0] };

function squareEdge(radii, edge) {
  const next = [...radii];
  for (const corner of EDGE_CORNERS[edge]) next[corner] = Math.min(next[corner], CUT_RADIUS);
  return next;
}

/**
 * The highlighted hole: the target traced (or, shapeless, padded), kept
 * inside the viewport. `rect.radii` is the target's own shape when it has
 * one; `rect.cut` the edges the viewport already cut.
 */
export function padHole(rect, viewport, padding) {
  if (!rect) return null;
  const shaped = Array.isArray(rect.radii);
  // Spilled bounds already run to the edge of what is there, and its
  // neighbours start right after: barely any room is added.
  const pad = padding ?? (shaped ? SHAPE_PADDING : rect.spilled ? 2 : HOLE_PADDING);
  const left = clamp(rect.left - pad, 4, viewport.width - 8);
  const top = clamp(rect.top - pad, 4, viewport.height - 8);
  const right = clamp(rect.left + rect.width + pad, left + 4, viewport.width - 4);
  const bottom = clamp(rect.top + rect.height + pad, top + 4, viewport.height - 4);
  let radii = shaped
    ? rect.radii.map((radius) => (radius > 0 ? radius + pad : 0))
    : [REGION_RADIUS, REGION_RADIUS, REGION_RADIUS, REGION_RADIUS];
  for (const edge of Object.keys(EDGE_CORNERS)) {
    if (rect.cut?.[edge]) radii = squareEdge(radii, edge);
  }
  return { left, top, width: right - left, height: bottom - top, radii };
}

function overlaps(a, b) {
  return a.left < b.left + b.width
    && a.left + a.width > b.left
    && a.top < b.top + b.height
    && a.top + a.height > b.top;
}

/** How much of the hole's height falls inside a horizontal band. */
function litHeight(hole, band) {
  return Math.max(0, Math.min(hole.top + hole.height, band.bottom) - Math.max(hole.top, band.top));
}

function clipToBand(hole, band) {
  const top = Math.max(hole.top, band.top);
  const bottom = Math.min(hole.top + hole.height, band.bottom);
  let radii = hole.radii;
  if (top > hole.top) radii = squareEdge(radii, "top");
  if (bottom < hole.top + hole.height) radii = squareEdge(radii, "bottom");
  return { ...hole, top, height: bottom - top, radii };
}

/**
 * The strip of screen a docked phone card leaves free: where its target has
 * to be to stay lit. `edge` is the edge the card docks to.
 */
export function phoneFreeBand({ card, viewport, edge = "bottom", insets = {} }) {
  if (edge === "top") {
    return { top: PHONE_EDGE + (insets.top || 0) + card.height + GAP, bottom: viewport.height };
  }
  return { top: 0, bottom: viewport.height - PHONE_EDGE - (insets.bottom || 0) - card.height - GAP };
}

/**
 * Phones: a card beside a finger-sized target would be too narrow to read,
 * so it docks full-width. At the bottom (the thumb's side) whenever the
 * target can be lit above it, at the top when the target sits low (the
 * dock). A target taller than the free strip (a whole list) stays lit down
 * to a gap before the card, its start kept in the light whenever a useful
 * piece of it fits above a bottom card.
 */
function layoutPhone({ hole, card, viewport, insets, keep }) {
  const docked = (edge, lit, fit) => ({
    placement: `dock-${edge}`,
    left: PHONE_EDGE,
    top: edge === "top"
      ? PHONE_EDGE + (insets.top || 0)
      : viewport.height - PHONE_EDGE - (insets.bottom || 0) - card.height,
    width: viewport.width - PHONE_EDGE * 2,
    hole: lit,
    fit,
  });
  if (!hole) return docked("bottom", null, "none");
  const bands = {
    bottom: phoneFreeBand({ card, viewport, edge: "bottom", insets }),
    top: phoneFreeBand({ card, viewport, edge: "top", insets }),
  };
  for (const edge of ["bottom", "top"]) {
    if (litHeight(hole, bands[edge]) >= hole.height) return docked(edge, hole, "whole");
  }
  // A bottom card keeps the target's start lit, a top card its end.
  const litAbove = litHeight(hole, bands.bottom);
  const litBelow = litHeight(hole, bands.top);
  const edge = keep === "end"
    ? (litBelow >= START_LIT || litBelow >= litAbove ? "top" : "bottom")
    : (litAbove >= START_LIT || litAbove >= litBelow ? "bottom" : "top");
  if (litHeight(hole, bands[edge]) >= MIN_LIT) return docked(edge, clipToBand(hole, bands[edge]), "clipped");
  return docked(edge, hole, "covered");
}

/**
 * Larger screens: the card sits beside the hole — below, above, right, then
 * left — on the first side where the whole card fits without covering it.
 * When no side has room (the target is a whole column or region), the card
 * takes the target's lower or outer edge instead and the light ends a gap
 * before the card, on whichever seat leaves the most of the target lit.
 */
function layoutBeside({ hole, card, viewport, keep }) {
  const width = Math.min(card.width, viewport.width - MARGIN * 2);
  const height = card.height;

  if (!hole) {
    return {
      placement: "center",
      left: Math.round((viewport.width - width) / 2),
      top: Math.round(clamp((viewport.height - height) / 2, MARGIN, viewport.height - height - MARGIN)),
      width,
      hole: null,
      fit: "none",
    };
  }

  const centeredX = clamp(hole.left + hole.width / 2 - width / 2, MARGIN, viewport.width - width - MARGIN);
  const centeredY = clamp(hole.top + hole.height / 2 - height / 2, MARGIN, viewport.height - height - MARGIN);
  const finish = (seat, lit, fit) => ({
    placement: seat.placement,
    left: Math.round(seat.left),
    top: Math.round(seat.top),
    width,
    hole: lit,
    fit,
  });

  const beside = [
    { placement: "bottom", left: centeredX, top: hole.top + hole.height + GAP },
    { placement: "top", left: centeredX, top: hole.top - GAP - height },
    { placement: "right", left: hole.left + hole.width + GAP, top: centeredY },
    { placement: "left", left: hole.left - GAP - width, top: centeredY },
  ];
  for (const seat of beside) {
    const box = { left: seat.left, top: seat.top, width, height };
    const inside = box.left >= MARGIN - 0.5
      && box.top >= MARGIN - 0.5
      && box.left + width <= viewport.width - MARGIN + 0.5
      && box.top + height <= viewport.height - MARGIN + 0.5;
    if (inside && !overlaps(box, hole)) return finish(seat, hole, "whole");
  }

  const holeRight = hole.left + hole.width;
  const holeBottom = hole.top + hole.height;
  const seats = [
    // The seat that keeps the wanted end of the target lit comes first.
    keep === "end"
      ? { placement: "top", left: centeredX, top: MARGIN }
      : { placement: "bottom", left: centeredX, top: Math.max(MARGIN, viewport.height - MARGIN - height) },
    { placement: "right", left: viewport.width - MARGIN - width, top: centeredY },
    { placement: "left", left: MARGIN, top: centeredY },
  ].map((seat) => {
    let lit;
    if (seat.placement === "top") {
      const top = Math.max(hole.top, seat.top + height + GAP);
      lit = { ...hole, top, height: holeBottom - top };
      if (top > hole.top) lit.radii = squareEdge(hole.radii, "top");
    } else if (seat.placement === "bottom") {
      const bottom = Math.min(hole.top + hole.height, seat.top - GAP);
      lit = { ...hole, height: bottom - hole.top };
      if (bottom < hole.top + hole.height) lit.radii = squareEdge(hole.radii, "bottom");
    } else if (seat.placement === "right") {
      const right = Math.min(holeRight, seat.left - GAP);
      lit = { ...hole, width: right - hole.left };
      if (right < holeRight) lit.radii = squareEdge(hole.radii, "right");
    } else {
      const left = Math.max(hole.left, seat.left + width + GAP);
      lit = { ...hole, left, width: holeRight - left };
      if (left > hole.left) lit.radii = squareEdge(hole.radii, "left");
    }
    const extent = seat.placement === "top" || seat.placement === "bottom" ? lit.height : lit.width;
    return { seat, lit, extent, area: Math.max(0, lit.width) * Math.max(0, lit.height) };
  });
  // In line with it reads best (under a list, its start stays lit; over a
  // card, its signed end does), so a side seat has to light clearly more of
  // the target to win.
  const [inLine, ...sides] = seats;
  const side = sides.reduce((winner, seat) => (seat.area > winner.area ? seat : winner));
  const best = inLine.extent >= MIN_LIT && inLine.area >= side.area * 0.8 ? inLine : side;
  if (best.extent >= MIN_LIT && best.area >= hole.width * hole.height * 0.3) {
    return finish(best.seat, best.lit, "clipped");
  }

  return finish({
    placement: "over",
    left: centeredX,
    top: clamp(hole.top + hole.height - height - MARGIN * 2, MARGIN, viewport.height - height - MARGIN),
  }, hole, "covered");
}

/**
 * A whole page is never sliced: all of it stays lit and the card floats over
 * it — docked at the bottom on a phone, in the bottom-right corner elsewhere
 * (the quiet end of a page read from the top left).
 */
function layoutOver({ hole, card, viewport, phone, insets }) {
  if (phone) {
    return {
      placement: "dock-bottom",
      left: PHONE_EDGE,
      top: viewport.height - PHONE_EDGE - (insets.bottom || 0) - card.height,
      width: viewport.width - PHONE_EDGE * 2,
      hole,
      fit: "over",
    };
  }
  const width = Math.min(card.width, viewport.width - MARGIN * 2);
  return {
    placement: "over",
    left: Math.round(clamp(hole.left + hole.width - OVER_INSET - width, MARGIN, viewport.width - MARGIN - width)),
    top: Math.round(clamp(hole.top + hole.height - OVER_INSET - card.height, MARGIN, viewport.height - MARGIN - card.height)),
    width,
    hole,
    fit: "over",
  };
}

/**
 * Lay out one step. `target` is the target's visible rect with its shape
 * (or null for a centred card), `card` the card's size at its design width.
 * `keep` says which end of a target too large to show whole must stay lit:
 * "start" (a list begins at its top) or "end" (a Verse card signs its name
 * at the bottom). `place: "over"` is for a target that is a whole page: it
 * stays lit entire, with the card over its corner (`fit` is then "over").
 * Returns where the card goes and `hole`, the lit rect with its corner radii
 * — the traced target, or the part of it the card leaves free — with `fit`
 * saying which: "whole", "clipped", "covered" (nothing better was possible)
 * or "none".
 */
export function layoutStep({ target, card, viewport, phone = false, insets = {}, keep = "start", place = "beside" }) {
  const hole = target ? padHole(target, viewport) : null;
  if (hole && place === "over") return layoutOver({ hole, card, viewport, phone, insets });
  return phone
    ? layoutPhone({ hole, card, viewport, insets, keep })
    : layoutBeside({ hole, card, viewport, keep });
}
