// Where the coach card sits relative to the spotlight. Pure geometry in layout
// pixels, so the contract test can pin it without a browser.

const MARGIN = 16;
const GAP = 14;
// Spotlights get a little breathing room around the element they frame.
export const HOLE_PADDING = 8;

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

/**
 * Place the card beside the hole: below, above, right, then left — the first
 * side where the whole card fits without covering the hole. When the hole is
 * so large that no side fits (a whole column), the card floats over the
 * lower part of it, which still reads as "about this".
 *
 * Phones are different: a card beside a finger-sized target would be too
 * narrow to read, so it docks full-width to whichever edge the target is
 * farthest from.
 */
export function placeCard({ hole, card, viewport, phone = false }) {
  const width = Math.min(card.width, viewport.width - MARGIN * 2);
  const height = card.height;

  if (phone) {
    const side = 12;
    const dockWidth = viewport.width - side * 2;
    const holeCenter = hole ? hole.top + hole.height / 2 : viewport.height;
    const atTop = Boolean(hole) && holeCenter > viewport.height * 0.55;
    return {
      placement: atTop ? "dock-top" : "dock-bottom",
      left: side,
      top: atTop ? side : Math.max(side, viewport.height - height - side),
      width: dockWidth,
    };
  }

  if (!hole) {
    return {
      placement: "center",
      left: Math.round((viewport.width - width) / 2),
      top: Math.round(clamp((viewport.height - height) / 2, MARGIN, viewport.height - height - MARGIN)),
      width,
    };
  }

  const centeredX = clamp(hole.left + hole.width / 2 - width / 2, MARGIN, viewport.width - width - MARGIN);
  const centeredY = clamp(hole.top + hole.height / 2 - height / 2, MARGIN, viewport.height - height - MARGIN);
  const candidates = [
    { placement: "bottom", left: centeredX, top: hole.top + hole.height + GAP },
    { placement: "top", left: centeredX, top: hole.top - GAP - height },
    { placement: "right", left: hole.left + hole.width + GAP, top: centeredY },
    { placement: "left", left: hole.left - GAP - width, top: centeredY },
  ];

  for (const candidate of candidates) {
    const box = { left: candidate.left, top: candidate.top, width, height };
    const inside = box.left >= MARGIN - 0.5
      && box.top >= MARGIN - 0.5
      && box.left + width <= viewport.width - MARGIN + 0.5
      && box.top + height <= viewport.height - MARGIN + 0.5;
    if (inside && !overlaps(box, hole)) {
      return { ...candidate, left: Math.round(candidate.left), top: Math.round(candidate.top), width };
    }
  }

  return {
    placement: "over",
    left: Math.round(centeredX),
    top: Math.round(clamp(hole.top + hole.height - height - MARGIN * 2, MARGIN, viewport.height - height - MARGIN)),
    width,
  };
}
