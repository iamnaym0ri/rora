// Command Panel V2 — Phase 0. FOCUS CUSTODY FOR ONE EXECUTION.
//
// `runCommand` restored focus nowhere. Only Design Studio's host did it, and it
// did it by hand. A keyboard user ran a command and landed on `document.body`.
//
// Focus must return to the EXACT element that ran the command — not to a
// container, not to the panel, not to the body. Route state is serializable, so
// the element cannot live there; this module holds it for the lifetime of one
// execution and drops it when the result is reported.
//
// The `isConnected` guard is the reason this is a module and not a local
// variable: by the time a result lands, the panel that held the trigger has
// usually unmounted, so the captured node is detached. Focusing a detached node
// silently moves focus to `document.body` — the exact failure this exists to
// prevent — so a detached trigger is refused and the caller falls back to a
// named destination instead.
//
// Modelled on `channel-hub/profile/profileTriggerRegistry.js`, which solved the
// same problem for the profile overlay. Kept separate rather than shared: that
// one's lifetime is "one open profile", this one's is "one command execution",
// and collapsing them would make one command's focus custody depend on whether
// a profile happened to be open.

let pending = null;

/**
 * Capture the element that is focused right now — call this synchronously
 * inside the trigger's own click/keydown handler, before anything unmounts.
 */
export function captureCommandTrigger(element) {
  const node = element
    || (typeof document !== "undefined" ? document.activeElement : null);
  const body = typeof document !== "undefined" ? document.body : null;
  if (!node || node === body) {
    pending = null;
    return;
  }
  pending = node;
}

/**
 * Read the captured trigger, only if it can actually take focus.
 *
 * `isConnected` alone is NOT enough, and the browser spec is what proved it.
 * When the panel closes, its rows stay in the document for a moment but stop
 * being rendered — `display: none`, or an unmounted-but-not-yet-collected
 * subtree. Calling `.focus()` on such a node is a silent no-op that leaves
 * focus on `document.body`, which is the precise failure this module exists to
 * prevent, arriving through a check that looked sufficient.
 *
 * `getClientRects().length` is the cheap, layout-accurate test for "this
 * element is actually rendered".
 */
export function readCommandTrigger() {
  if (!pending || !pending.isConnected) return null;
  if (typeof pending.getClientRects === "function" && pending.getClientRects().length === 0) return null;
  return pending;
}

export function clearCommandTrigger() {
  pending = null;
}

/**
 * Restore focus to the captured trigger.
 * @returns {boolean} true when focus actually landed on the trigger.
 */
export function restoreCommandTrigger() {
  const node = readCommandTrigger();
  clearCommandTrigger();
  if (!node || typeof node.focus !== "function") return false;
  try {
    node.focus({ preventScroll: false });
  } catch {
    return false;
  }
  return typeof document !== "undefined" && document.activeElement === node;
}

/**
 * Focus fallback for a closed panel whose trigger is gone. Sends focus to the
 * Verse's command launcher when it is present, so a keyboard user lands on the
 * control that reopens the panel rather than at the top of the document.
 * @returns {boolean} true when focus landed somewhere named.
 */
export function focusCommandLauncher() {
  if (typeof document === "undefined") return false;
  const launcher = document.querySelector('[data-role="verse-command-launcher"]');
  if (!launcher || typeof launcher.focus !== "function") return false;
  try {
    launcher.focus();
  } catch {
    return false;
  }
  return document.activeElement === launcher;
}
