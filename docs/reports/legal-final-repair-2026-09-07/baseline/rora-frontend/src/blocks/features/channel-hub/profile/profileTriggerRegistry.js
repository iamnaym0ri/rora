// Channel Hub Profile Overlay — exact-trigger focus custody.
//
// Focus must return to the EXACT element that opened the profile, not to a
// container and not to the body. Route state is serializable, so the element
// itself cannot live there; this module holds it for the lifetime of one open.
//
// Exactly one element is held, for the duration of one open, and it is dropped
// on close. If the trigger is unmounted while the profile is open (a member row
// that scrolled out of a virtualized list, a message that was deleted), the
// `isConnected` guard refuses it and focus falls back to the caller's own
// handling rather than landing on a detached node.

let pending = null;

/** Capture the element that is focused right now — the click target. */
export function captureProfileTrigger(element) {
  const node = element
    || (typeof document !== "undefined" ? document.activeElement : null);
  if (!node || node === (typeof document !== "undefined" ? document.body : null)) {
    pending = null;
    return;
  }
  pending = node;
}

/** Read the captured trigger, if it is still in the document. */
export function readProfileTrigger() {
  if (!pending || !pending.isConnected) return null;
  return pending;
}

export function clearProfileTrigger() {
  pending = null;
}
