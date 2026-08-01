// Channel Hub Switchboard — contextual surface host (Phase 4A-R3A; R6A modal
// focus containment).
//
// Hosts People / Material / Reference. Never a permanent member rail: it exists
// only while a surface is open. Desktop (>= 1300px) docks it as a real column
// (non-modal, role="complementary"); narrower widths recompose it into an
// overlay / bottom sheet (modal, role="dialog", aria-modal). Focus moves into
// the surface on modal open and (via the shell) returns to the trigger on
// close. A docked pane leaves focus on its mast trigger, which is also its
// single visible close owner. Escape dismisses. While modal, Tab is contained
// (forward wraps last->first, reverse wraps first->last); while docked it is
// never trapped.
//
// Modality is SELF-DETECTED from the pane's own computed `position` so focus
// modality always matches the visual modality the responsive container queries
// produced — no JS breakpoint constant, no shell change. An explicit `modal`
// boolean overrides detection (used only by the deterministic harness).

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import SwitchboardPeopleView from "./SwitchboardPeopleView.jsx";
import SwitchboardMaterialView from "./SwitchboardMaterialView.jsx";
import SwitchboardReferenceView from "./SwitchboardReferenceView.jsx";
import {
  collectFocusableElements,
  resolveWrapTarget,
  isModalPosition,
  isolateModalBackground,
} from "./focusContainment.js";

const TITLES = { people: "People", material: "Material", reference: "Reference" };

export default function SwitchboardContextPane({
  openContext,
  mode = "pane", // "pane" (desktop) | "sheet" (compact/phone) — CSS class hint only
  modal = null, // optional explicit override; null => self-detect from layout
  people,
  material,
  reference,
  contextPanes = null, // R5B: { people, material, reference } controller pane snapshots
  contextActions = null, // R5B: { append(pane), refresh(pane), action(intent) }
  verseId,
  onClose,
  onIntent,
}) {
  const paneRef = useRef(null);
  const closeRef = useRef(null);
  const titleId = `sbw-ctx-title-${openContext}`;
  const [detectedModal, setDetectedModal] = useState(false);
  const detectedModalRef = useRef(false);
  const isModal = typeof modal === "boolean" ? modal : detectedModal;

  // A modal must receive focus because its mast controls are inert. The docked
  // desktop pane intentionally keeps focus on the mast trigger; its duplicate
  // local Close control is visually removed by CSS.
  useEffect(() => {
    if (openContext && isModal && closeRef.current) closeRef.current.focus();
  }, [openContext, isModal]);

  // The docked pane leaves focus on the mast control, outside this subtree, so
  // its local onKeyDown cannot observe Escape. Keep the standard dismiss
  // shortcut available without moving focus into a visually absent control.
  useEffect(() => {
    if (!openContext || isModal || typeof document === "undefined") return undefined;
    const onDocumentKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onDocumentKeyDown);
    return () => document.removeEventListener("keydown", onDocumentKeyDown);
  }, [isModal, onClose, openContext]);

  // Self-detect modality from the resolved layout. Read before paint so screen
  // readers never see the wrong role; re-read when the shell container or the
  // pane crosses the dock boundary. Skipped when an explicit override is given.
  useLayoutEffect(() => {
    if (!openContext || typeof modal === "boolean") return undefined;
    const el = paneRef.current;
    if (!el || typeof window === "undefined" || typeof window.getComputedStyle !== "function") return undefined;
    let disposed = false;
    const read = () => {
      if (disposed) return;
      const nextModal = isModalPosition(window.getComputedStyle(el).position);
      // The initial layout read, StrictMode's effect probe, the pane observer,
      // and the shell observer can all report the same resolved position in one
      // frame. Guard the dispatch itself so identical reports never become
      // redundant React work under mount/remount stress.
      if (detectedModalRef.current === nextModal) return;
      detectedModalRef.current = nextModal;
      setDetectedModal(nextModal);
    };
    read();
    let observer = null;
    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(read);
      observer.observe(el);
      const shell = typeof el.closest === "function" ? el.closest(".sbw-shell") : null;
      if (shell) observer.observe(shell);
    }
    window.addEventListener("resize", read);
    return () => {
      disposed = true;
      if (observer) observer.disconnect();
      window.removeEventListener("resize", read);
    };
  }, [openContext, modal]);

  // `aria-modal` is truthful only when the background cannot be interacted
  // with. Isolate the Switchboard-owned mast/wall/ribbon/stage before paint,
  // then restore their exact prior attributes on dock, close, or unmount.
  // External portal owners are intentionally outside this bounded shell set.
  useLayoutEffect(() => {
    if (!openContext || !isModal || !paneRef.current) return undefined;
    return isolateModalBackground(paneRef.current);
  }, [openContext, isModal]);

  // While modal, a state change that removes the focused row (denial, scope
  // clear, pagination replace) can drop focus to <body>. Pull it back to the
  // Close control so focus is never stranded behind the modal surface. Runs
  // after every render; only acts on genuine focus loss.
  useEffect(() => {
    if (!openContext || !isModal || typeof document === "undefined") return;
    if (document.activeElement === document.body && closeRef.current) closeRef.current.focus();
  });

  if (!openContext) return null;

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    // Keyboard containment applies ONLY while modal; a docked pane lets Tab flow
    // out naturally. Modal pointer/programmatic background access is blocked by
    // the reversible inert isolation above.
    if (!isModal || e.key !== "Tab") return;
    const elements = collectFocusableElements(paneRef.current);
    const target = resolveWrapTarget({
      elements,
      active: typeof document !== "undefined" ? document.activeElement : null,
      shiftKey: e.shiftKey,
    });
    if (target) {
      e.preventDefault();
      target.focus();
    }
  };

  // R5B live path: drive the views from the controller pane snapshot and route
  // pagination/refresh/typed-intent through the one controller + owner map.
  const live = contextPanes && contextActions
    ? {
        pane: contextPanes[openContext] || null,
        onAction: contextActions.action,
        onAppend: () => contextActions.append(openContext),
        onRetry: () => contextActions.refresh(openContext),
      }
    : null;

  const body =
    openContext === "people" ? (
      <SwitchboardPeopleView people={people} verseId={verseId} onIntent={onIntent} {...(live || {})} />
    ) : openContext === "material" ? (
      <SwitchboardMaterialView material={material} verseId={verseId} onIntent={onIntent} {...(live || {})} />
    ) : (
      <SwitchboardReferenceView references={reference} verseId={verseId} onIntent={onIntent} {...(live || {})} />
    );

  return (
    // A <div> with an explicit landmark/dialog role (not <aside>): the docked
    // pane is a `complementary` landmark; the overlay/sheet is a `dialog`.
    // Using <div> avoids the implicit aside-landmark vs dialog-role conflict.
    <div
      ref={paneRef}
      className={`sbw-context sbw-context-${mode}`}
      data-modal={isModal ? "true" : "false"}
      role={isModal ? "dialog" : "complementary"}
      aria-modal={isModal ? "true" : undefined}
      aria-labelledby={titleId}
      onKeyDown={onKeyDown}
    >
      <div className="sbw-context-head">
        <h2 id={titleId} className="sbw-context-title">{TITLES[openContext]}</h2>
        <button
          type="button"
          ref={closeRef}
          className="sbw-context-close"
          aria-label={`Close ${TITLES[openContext]} panel`}
          onClick={onClose}
        >
          <X size={16} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <div className="sbw-context-body">{body}</div>
    </div>
  );
}
