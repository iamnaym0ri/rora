/**
 * Was the last thing the person did a touch (or a click), or a key?
 *
 * The message-action trigger stays in the accessibility tree and the tab
 * order, and is revealed when focus reaches it. Focus can also reach it after
 * a tap: Android focuses a tapped control, and the menu hands focus back to
 * its trigger when it closes. Browsers disagree about whether focus that
 * follows a tap should show (WebKit can say yes), and on a phone the trigger
 * staying visible on an unselected row, or a ring around it, would be the only
 * visible trace of either.
 *
 * So the control asks this when focus arrives and marks itself
 * (`data-input="pointer"` in threadActions.css): its focus styling then shows
 * for keys and assistive technology only, and a touch user sees exactly what
 * they saw before. Only styling reads it, never where focus goes.
 */
let lastWasPointer = false;
let installed = false;

/** Record an input. `"pointer"` for a touch, pen or mouse press; anything else is a key. */
export function noteInput(kind) {
  lastWasPointer = kind === "pointer";
}

export function lastInputWasPointer() {
  return lastWasPointer;
}

/** The marker the control carries for the input that brought focus to it. */
export function inputMarker() {
  return lastWasPointer ? "pointer" : "keys";
}

/**
 * One capture-phase listener pair for the whole document, installed by the
 * first control that mounts. Capture, so a handler that stops propagation
 * cannot hide an input from it.
 */
export function trackInputModality(target = typeof window === "undefined" ? null : window) {
  if (installed || !target?.addEventListener) return;
  installed = true;
  target.addEventListener("pointerdown", () => noteInput("pointer"), true);
  target.addEventListener("keydown", () => noteInput("keys"), true);
}
