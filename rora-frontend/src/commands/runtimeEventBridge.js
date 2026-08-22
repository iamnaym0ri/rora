// Command Panel V2 — Phase 0. ACKNOWLEDGED RUNTIME DISPATCH.
//
// THE DEFECT THIS CLOSES. Showcase, Collection Atlas and Discovery Loop command
// rows — 34 of the 197 frozen rows — reached their runtime through
// `window.dispatchEvent(new CustomEvent(...))`. A window event has no listener
// count, no acknowledgement and no rejection. When the wall was not mounted the
// event went nowhere, the panel closed, and the user saw nothing at all. It is
// the exact case Phase 0a could not test: the freeze proves a listener exists in
// SOURCE; it cannot prove one is MOUNTED when the event fires.
//
// HOW IT IS CLOSED, WITHOUT A TIMER. `dispatchEvent` is synchronous — every
// listener runs to completion before it returns. So the dispatcher can hand the
// listener a mutable acknowledgement slot on the event detail and read it the
// moment dispatch returns. A mounted listener stamps it; an unmounted one
// cannot, because it is not there to run. There is no race, no timeout, and no
// window in which "slow" is mistaken for "absent".
//
// Reader already had this property for a different reason: it dispatches through
// a generation-scoped registry (`recipeRuntimeActionRegistry`) that returns
// `{ handled, reason }`. This gives the three window-event recipes the same
// guarantee without moving them onto a registry, which would be a runtime
// rewrite in three recipes and is not Phase 0's scope.

/** The acknowledgement slot's key on `event.detail`. */
export const RUNTIME_ACK_KEY = "__roraRuntimeAck";

/**
 * Dispatch a recipe runtime action as a window event and report whether a
 * mounted listener actually took it.
 *
 * @param {string} eventName  e.g. "rora:showcase-action"
 * @param {object} detail     the action payload
 * @returns {{handled: boolean, reason: string|null}}
 */
export function dispatchRuntimeWindowAction(eventName, detail = {}) {
  if (typeof window === "undefined" || typeof CustomEvent !== "function") {
    return { handled: false, reason: "no_window" };
  }
  const ack = { handled: false, by: null };
  try {
    window.dispatchEvent(new CustomEvent(eventName, {
      detail: { ...detail, [RUNTIME_ACK_KEY]: ack },
    }));
  } catch {
    return { handled: false, reason: "dispatch_threw" };
  }
  return ack.handled === true
    ? { handled: true, reason: null, by: ack.by }
    : { handled: false, reason: "no_listener" };
}

/**
 * Called by a runtime listener to claim an action it is handling.
 *
 * Call it only once the listener has decided it WILL act — claiming an action
 * and then ignoring it rebuilds the silent failure one layer in. A listener
 * that recognises the event but rejects the specific action (unknown action
 * name, wrong view) must NOT acknowledge: "mounted but cannot do this" and
 * "not mounted" are both honestly `unavailable` to the caller.
 *
 * Safe to call from a listener running under an unacknowledged dispatch (an
 * event fired by something other than the panel) — it simply does nothing.
 *
 * @param {CustomEvent} event
 * @param {string} [by]  the acknowledging surface, for diagnosis
 */
export function acknowledgeRuntimeAction(event, by = null) {
  const ack = event?.detail?.[RUNTIME_ACK_KEY];
  if (!ack || typeof ack !== "object") return false;
  ack.handled = true;
  if (by) ack.by = String(by);
  return true;
}
