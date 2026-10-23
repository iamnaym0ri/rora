/**
 * The native back stack: which layer a hardware "back" press closes.
 *
 * One stack for the whole document. A layer registers when it opens and
 * unregisters when it closes; the hardware back handler dismisses the most
 * recently opened layer that is still open, and only navigates history when
 * nothing is registered. Overlays that were never taught about this stack are
 * covered by `escapeTopModal`, which addresses the topmost `aria-modal` dialog
 * with the same Escape key those overlays already handle.
 *
 * The stack is ordered by OPEN time. `registerNativeDismiss` returns the
 * unregister function and must be called again only when a layer re-opens —
 * re-registering a layer that is still open would move it above layers that
 * opened after it, which is why `useDismissLayer` holds the latest handler in
 * a ref instead of re-registering on every render.
 */
const dismissals = [];
// A Verse's home is the bottom of its back stack: Back there does nothing,
// because Exit Verse in the Command Panel is the only way out (owner, 23 Oct).
// Its layer says so through `atHome`, asked at the moment Back is pressed.
const homeChecks = new WeakMap();

export function registerNativeDismiss(dismiss, atHome = null) {
  dismissals.push(dismiss);
  if (atHome) homeChecks.set(dismiss, atHome);
  return () => { const i = dismissals.lastIndexOf(dismiss); if (i >= 0) dismissals.splice(i, 1); };
}

/** Whether a back press would go back a page: a layer is open and it is not a Verse home. */
export function nativeBackGoesBack() {
  const top = dismissals.at(-1);
  return Boolean(top) && !homeChecks.get(top)?.();
}

export function dismissNativeTop() {
  const dismiss = dismissals.at(-1);
  if (!dismiss) return false;
  dismiss();
  return true;
}

/** How many layers are registered — for tests and diagnostics only. */
export function nativeDismissDepth() {
  return dismissals.length;
}

/**
 * Close the topmost modal dialog that never registered with the stack.
 *
 * Dispatches an Escape keydown ON the dialog element so it bubbles through
 * React's root listener (element-level `onKeyDown` handlers) and on to the
 * document listeners the older dialogs use. Dispatching on `document` alone
 * — the previous behaviour — never reached an element-level handler, which is
 * how the Channel Hub context sheet and the alternative-layout drawers stayed
 * open under a hardware back press.
 *
 * Returns true when a modal was addressed. "Addressed" is not "closed": a
 * dialog that ignores Escape (a consent prompt, say) is deliberately left
 * open, which is the correct outcome for a hardware back press over a decision
 * someone has to make.
 */
export function escapeTopModal(doc = typeof document !== "undefined" ? document : null) {
  if (!doc) return false;
  const modals = Array.from(doc.querySelectorAll('[aria-modal="true"]'));
  // The topmost dialog that is actually showing. One that is mounted but not
  // showing is not a layer: addressing it swallowed the back press, so Back
  // did nothing anywhere once a closed sheet carried aria-modal (8B round 3).
  for (let index = modals.length - 1; index >= 0; index -= 1) {
    const modal = modals[index];
    if (!isShowing(modal)) continue;
    modal.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
    return true;
  }
  return false;
}

/**
 * Whether a dialog is on screen as a layer: connected, rendered and visible,
 * and not behind another dialog (the modal contract makes everything outside
 * the open dialog's layer inert, so an inert dialog is a lower one).
 */
function isShowing(element) {
  if (!element || element.isConnected === false) return false;
  if (typeof element.closest === "function" && element.closest('[inert], [aria-hidden="true"]')) return false;
  if (typeof element.checkVisibility === "function") {
    // `visibilityProperty` is the current name; older WebViews know `checkVisibilityCSS`.
    return element.checkVisibility({ visibilityProperty: true, checkVisibilityCSS: true });
  }
  const view = element.ownerDocument?.defaultView;
  if (typeof view?.getComputedStyle === "function" && view.getComputedStyle(element).visibility === "hidden") return false;
  if (typeof element.getClientRects === "function" && element.getClientRects().length === 0) return false;
  return true;
}
