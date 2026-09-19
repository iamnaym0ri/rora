// Where the coach card sits and how much of its target stays lit. Pure
// geometry in layout pixels, so the contract test can pin it without a
// browser.

const MARGIN = 16;
const GAP = 14;
// Spotlights get a little breathing room around the element they frame.
export const HOLE_PADDING = 8;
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

/** The highlighted hole: the target plus padding, kept inside the viewport. */
export function padHole(rect, viewport, padding = HOLE_PADDING) {
  if (!rect) return null;
  const left = clamp(rect.left - padding, 4, viewport.width - 8);
  const top = clamp(rect.top - padding, 4, viewport.height - 8);
  const right = clamp(rect.left + rect.width + padding, left + 4, viewport.width - 4);
  const bottom = clamp(rect.top + rect.height + padding, top + 4, viewport.height - 4);
  return { left, top, width: right - left, height: bottom - top };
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
  return { ...hole, top, height: Math.min(hole.top + hole.height, band.bottom) - top };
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
function layoutPhone({ hole, card, viewport, insets }) {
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
  const litAbove = litHeight(hole, bands.bottom);
  const litBelow = litHeight(hole, bands.top);
  const edge = litAbove >= START_LIT || litAbove >= litBelow ? "bottom" : "top";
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
function layoutBeside({ hole, card, viewport }) {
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
  const seats = [
    { placement: "bottom", left: centeredX, top: Math.max(MARGIN, viewport.height - MARGIN - height) },
    { placement: "right", left: viewport.width - MARGIN - width, top: centeredY },
    { placement: "left", left: MARGIN, top: centeredY },
  ].map((seat) => {
    let lit;
    if (seat.placement === "bottom") {
      lit = { ...hole, height: Math.min(hole.top + hole.height, seat.top - GAP) - hole.top };
    } else if (seat.placement === "right") {
      lit = { ...hole, width: Math.min(holeRight, seat.left - GAP) - hole.left };
    } else {
      const left = Math.max(hole.left, seat.left + width + GAP);
      lit = { ...hole, left, width: holeRight - left };
    }
    const extent = seat.placement === "bottom" ? lit.height : lit.width;
    return { seat, lit, extent, area: Math.max(0, lit.width) * Math.max(0, lit.height) };
  });
  // Under it reads best (the start of the region stays lit), so a side seat
  // has to light clearly more of the target to win.
  const [under, ...sides] = seats;
  const side = sides.reduce((winner, seat) => (seat.area > winner.area ? seat : winner));
  const best = under.extent >= MIN_LIT && under.area >= side.area * 0.8 ? under : side;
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
 * Lay out one step. `target` is the target's visible rect (or null for a
 * centred card), `card` the card's size at its design width. Returns where
 * the card goes and `hole`, the lit rect — the padded target, or the part of
 * it the card leaves free — with `fit` saying which: "whole", "clipped",
 * "covered" (nothing better was possible) or "none".
 */
export function layoutStep({ target, card, viewport, phone = false, insets = {} }) {
  const hole = target ? padHole(target, viewport) : null;
  return phone
    ? layoutPhone({ hole, card, viewport, insets })
    : layoutBeside({ hole, card, viewport });
}
