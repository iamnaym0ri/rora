// Where the first-steps button floats. Pure geometry in layout pixels, so the
// contract test can pin it without a browser.
//
// A position is an offset from the screen corner the button is nearest to:
//   { h: "left" | "right", v: "top" | "bottom", dx, dy }
// so it keeps its place when the window changes size, and the list can open
// out of that same corner.

const MARGIN = 8; // the closest the button gets to a screen edge
const EDGE = 16; // where it starts, and the list's own margin
const DOCK_GAP = 12;

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

function toBox(position, { size, viewport }) {
  const left = position.h === "left" ? position.dx : viewport.width - position.dx - size;
  const top = position.v === "top" ? position.dy : viewport.height - position.dy - size;
  return { left, top, right: left + size, bottom: top + size };
}

function meets(box, rect) {
  return Boolean(rect)
    && box.left < rect.left + rect.width
    && box.right > rect.left
    && box.top < rect.top + rect.height
    && box.bottom > rect.top;
}

/** The position for a button whose top-left corner is at `point`. */
export function positionFromPoint(point, { size, viewport }) {
  const h = point.left + size / 2 <= viewport.width / 2 ? "left" : "right";
  const v = point.top + size / 2 <= viewport.height / 2 ? "top" : "bottom";
  return {
    h,
    v,
    dx: Math.round(h === "left" ? point.left : viewport.width - point.left - size),
    dy: Math.round(v === "top" ? point.top : viewport.height - point.top - size),
  };
}

/**
 * Keep a position on screen and off the shell's fixed chrome: never under the
 * phone's top bar, never on the dock (it would cover the way around Rora).
 */
export function clampButtonPosition(position, { size, viewport, dock = null, topbar = null }) {
  let next = {
    ...position,
    dx: clamp(position.dx, MARGIN, viewport.width - size - MARGIN),
    dy: clamp(position.dy, MARGIN, viewport.height - size - MARGIN),
  };
  let box = toBox(next, { size, viewport });
  if (topbar && box.top < topbar.top + topbar.height + MARGIN) {
    next = positionFromPoint({ left: box.left, top: topbar.top + topbar.height + MARGIN }, { size, viewport });
    box = toBox(next, { size, viewport });
  }
  if (meets(box, dock)) {
    next = positionFromPoint({ left: box.left, top: dock.top - DOCK_GAP - size }, { size, viewport });
  }
  return next;
}

/** Where the button starts: the bottom-left corner, above the dock if they would meet. */
export function dockedPosition({ size, inset = EDGE, viewport, dock = null, topbar = null }) {
  return clampButtonPosition({ h: "left", v: "bottom", dx: inset, dy: EDGE }, { size, viewport, dock, topbar });
}

/**
 * The open list keeps the button's corner but moves in from it as far as it
 * needs to fit: a button parked mid-screen must not squeeze the list into
 * the strip above it. `floor` is the room it leaves at its far end: the
 * list's own margin, or the dock when the list would otherwise come down on it.
 */
export function panelAnchor(position, { viewport, width, height, dock = null }) {
  const wanted = Math.min(height, viewport.height - EDGE * 2);
  let dy = clamp(position.dy, EDGE, Math.max(EDGE, viewport.height - wanted - EDGE));
  let floor = EDGE;
  const dx = clamp(position.dx, EDGE, Math.max(EDGE, viewport.width - width - EDGE));
  const left = position.h === "left" ? dx : viewport.width - dx - width;
  const crossesDock = Boolean(dock) && left < dock.left + dock.width && left + width > dock.left;
  if (crossesDock) {
    const overDock = Math.round(viewport.height - dock.top + DOCK_GAP);
    if (position.v === "bottom") {
      // A list opening from the bottom stands on the dock's top.
      dy = Math.max(dy, overDock);
    } else {
      // One hanging from the top moves up to end above the dock, and where
      // the screen is too short for that it stops there and scrolls inside.
      dy = clamp(dy, EDGE, Math.max(EDGE, dock.top - DOCK_GAP - wanted));
      floor = overDock;
    }
  }
  return { ...position, dx: Math.round(dx), dy: Math.round(dy), floor };
}
