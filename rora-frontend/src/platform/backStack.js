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

export function registerNativeDismiss(dismiss) {
  dismissals.push(dismiss);
  return () => { const i = dismissals.lastIndexOf(dismiss); if (i >= 0) dismissals.splice(i, 1); };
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
  const modals = doc.querySelectorAll('[aria-modal="true"]');
  const top = modals[modals.length - 1];
  if (!top) return false;
  top.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
  return true;
}
