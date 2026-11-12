import useDismissLayer from "../platform/useDismissLayer.js";
// Command Panel — panel-native confirmation and consent.
//
// Phase 0 built the BOUNDARY and deliberately kept `window.confirm` as the
// widget, recording why. This is the widget replacement, and the two reasons
// Phase 0 gave are the two things this file has to solve rather than rediscover.
//
// ── TRAP 1: THE OVERLAY HOST ALREADY OWNS THE MODAL DIALOG ─────────────────
//
// Recorded during the 2026-08-03 Design Studio realignment: `Verse.jsx` renders
// `.v-overlay-root` with `role="dialog"` + `aria-modal`, the Command Panel root
// declares `role="dialog" aria-modal="true"` as well, and a third nested
// `aria-modal` is what that trap is about. `aria-modal="true"` tells a screen
// reader that everything OUTSIDE this node is hidden — declaring it on a node
// nested inside another modal makes two competing claims about what the
// document contains, and the panel behind it either double-reads or vanishes.
//
// Consequential actions use `role="alertdialog"`; calm consent steps use
// `role="dialog"`. Neither declares `aria-modal`. The panel's other children
// are marked `inert` while the question is open. `inert` removes them from the
// tab order AND from the accessibility tree, so this is the only thing
// reachable and announced — without a second modal claim.
//
// ── TRAP 2: REACT `stopPropagation` CANNOT STOP A NATIVE LISTENER ──────────
//
// Also recorded there. Escape has to resolve `cancelled` and leave the panel
// open, and there are three separate handlers that would otherwise fire:
//
//   * the panel's own React `onKeyDown` on the search input (synthetic);
//   * the Design Studio's NATIVE Escape listener on `.dsx`;
//   * `Verse.jsx`'s NATIVE `window` keydown, which opens the command panel on
//     Cmd/Ctrl+K from anywhere in the Verse — including from inside this
//     dialog, which is the concrete way a second command could be issued while
//     a confirmation is open.
//
// A React handler cannot stop any of the native ones, and `stopPropagation` in
// the bubble phase cannot stop a listener that already ran during capture. The
// only handler that beats all three is a NATIVE listener on `document` in the
// CAPTURE phase, calling `stopImmediatePropagation()`. Document-capture runs
// before every descendant listener in either phase, and before React's own
// root-container delegation.
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Link2 } from "lucide-react";
import { registerConfirmationHost } from "./commandConfirmation.js";
import { holdBackgroundInertAll } from "../utils/backgroundInert.js";

const FOCUSABLE = [
  "a[href]", "button:not([disabled])", "input:not([disabled])",
  "select:not([disabled])", "textarea:not([disabled])", "[tabindex]:not([tabindex='-1'])",
].join(",");

/**
 * The prompt copy is authored as a consequence sentence after a blank line —
 * "Detach X?\n\nIts read access and reading position are removed." Splitting on the first
 * blank line keeps the question as the accessible NAME and the consequence as
 * the accessible DESCRIPTION, which is how a screen reader should read the
 * confirmation surface. The copy itself is not altered: §5.3 requires the consequence to
 * still be stated, and it is, verbatim.
 */
function splitPrompt(prompt) {
  const text = String(prompt || "");
  const at = text.indexOf("\n\n");
  if (at === -1) return { question: text.trim(), consequence: "" };
  return { question: text.slice(0, at).trim(), consequence: text.slice(at + 2).trim() };
}

export default function ConfirmDestructiveDialog() {
  const [request, setRequest] = useState(null);
  const scrimRef = useRef(null);
  const dialogRef = useRef(null);
  const confirmRef = useRef(null);
  // The EXACT element that launched the confirmation. Restoring to "the panel"
  // or "the search input" would be a different behaviour: the operator was on a
  // specific row's button, and both accept and decline must put them back on it.
  const triggerRef = useRef(null);

  useEffect(() => registerConfirmationHost({
    open: (next) => {
      triggerRef.current = typeof document !== "undefined" && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      setRequest(next);
    },
    close: () => setRequest(null),
  }), []);

  const answer = useCallback((value) => {
    const trigger = triggerRef.current;
    request?.resolve(value);
    setRequest(null);
    // Restore AFTER React has removed the dialog, or focus lands on a node that
    // is about to be unmounted and the browser falls back to <body>. Identical
    // on accept and on decline — the operator is returned to where they were
    // either way.
    requestAnimationFrame(() => {
      if (trigger && trigger.isConnected) trigger.focus();
    });
  }, [request]);

  // A hardware back press is a decline, never an accept, and never a route
  // change underneath an open question.
  useDismissLayer(Boolean(request), () => answer(false));

  // Focus the confirming button, and make the rest of the panel inert.
  useEffect(() => {
    if (!request || typeof document === "undefined") return undefined;
    confirmRef.current?.focus();

    // The panel root is this component's own PARENT, because the component is
    // documented and mounted as a direct child of it. Finding it that way
    // rather than by `closest("[data-role='command-panel']")` keeps the dialog
    // from knowing anything about who hosts it — which is what lets the browser
    // harness mount the real component and exercise the real `inert` behaviour.
    const scrim = scrimRef.current;
    const panel = scrim?.parentElement || null;
    const siblings = panel
      ? Array.from(panel.children).filter((node) => node !== scrim)
      : [];
    // Release 2.2.17 (owner item 9, freezes): shared, counted holds; see utils/backgroundInert.js. This used to clear
    // `inert` unconditionally on close, which also cleared holds that other open overlays still owned.
    return holdBackgroundInertAll(siblings);
  }, [request]);

  // The native, document-capture key handler. See TRAP 2 above.
  useEffect(() => {
    if (!request || typeof document === "undefined") return undefined;
    const onKeyDownCapture = (event) => {
      if (event.key === "Escape") {
        // Resolves `cancelled`, and the panel STAYS OPEN. The operator is
        // mid-task and did not ask to leave.
        event.preventDefault();
        event.stopImmediatePropagation();
        answer(false);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && (event.key === "k" || event.key === "K")) {
        // Verse.jsx opens the command panel on this from anywhere. While a
        // question is open, it must not reach that listener.
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      if (event.key !== "Tab") return;
      // Containment. `inert` on the siblings already removes them from the tab
      // order, but the browser will still tab OUT of the panel entirely — into
      // the page behind it — without an explicit wrap.
      const nodes = Array.from(dialogRef.current?.querySelectorAll(FOCUSABLE) || []);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialogRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKeyDownCapture, true);
    return () => document.removeEventListener("keydown", onKeyDownCapture, true);
  }, [request, answer]);

  if (!request) return null;

  const { question, consequence } = splitPrompt(request.prompt);
  const severe = request.severity === "severe";
  const consent = request.presentation === "consent";
  const consequenceParagraphs = consequence.split(/\n\n+/).map((part) => part.trim()).filter(Boolean);

  return (
    <div
      ref={scrimRef}
      className="v-command-panel-confirm-scrim"
      data-role="command-panel-confirm"
      data-action={request.action}
      data-severity={request.severity}
      data-presentation={request.presentation || "consequence"}
      // A click on the scrim declines, matching the dialog's own Cancel and
      // Escape. It is not a way to dismiss without answering.
      onMouseDown={(event) => { if (event.target === event.currentTarget) answer(false); }}
    >
      <div
        ref={dialogRef}
        className="v-command-panel-confirm"
        data-role="command-panel-confirm-dialog"
        // Never nested aria-modal. See TRAP 1.
        role={consent ? "dialog" : "alertdialog"}
        aria-labelledby="v-cp-confirm-title"
        aria-describedby={consequence ? "v-cp-confirm-body" : undefined}
      >
        <div className="v-command-panel-confirm-head">
          <span
            className="v-command-panel-confirm-glyph"
            data-icon={consent ? "connection" : "warning"}
            aria-hidden="true"
          >
            {consent
              ? <Link2 size={18} strokeWidth={2} />
              : <AlertTriangle size={17} strokeWidth={2} />}
          </span>
          <h2 className="v-command-panel-confirm-title" id="v-cp-confirm-title">{question}</h2>
        </div>
        {consequence ? (
          <div className="v-command-panel-confirm-body" id="v-cp-confirm-body">
            {consequenceParagraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </div>
        ) : null}
        <div className="v-command-panel-confirm-actions">
          <button
            type="button"
            className="v-command-panel-confirm-cancel"
            data-role="command-panel-confirm-cancel"
            onClick={() => answer(false)}
          >
            {request.cancelLabel || "Cancel"}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="v-command-panel-confirm-accept"
            data-role="command-panel-confirm-accept"
            onClick={() => answer(true)}
          >
            {request.confirmLabel || (severe ? "Yes, do it" : "Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
