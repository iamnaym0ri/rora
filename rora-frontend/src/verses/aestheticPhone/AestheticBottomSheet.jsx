import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import useBodyScrollLock from "../../main/mobile/useBodyScrollLock.js";
import useAnchoredSheetKeyboard from "../../main/mobile/useAnchoredSheetKeyboard.js";

const SHEET_EXIT_MS = 180;
const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(",");

// Sheets can briefly overlap while one exits and another opens. A tiny module-
// local stack gives Escape, backdrop clicks, and focus trapping one clear owner
// instead of letting every mounted sheet respond to the same input.
const activeSheets = [];
const runtimeLocks = new WeakMap();

function cx(...parts) {
  return parts.filter(Boolean).join(" ");
}

function syncSheetStack() {
  activeSheets.forEach((entry, index) => {
    entry.update({
      index,
      isTopmost: index === activeSheets.length - 1,
    });
  });
}

function registerSheet(entry) {
  activeSheets.push(entry);
  syncSheetStack();

  return () => {
    const wasTopmost = activeSheets[activeSheets.length - 1]?.id === entry.id;
    const index = activeSheets.findIndex((candidate) => candidate.id === entry.id);
    if (index >= 0) activeSheets.splice(index, 1);
    syncSheetStack();

    // Wait until same-commit replacement sheets have registered before deciding
    // where focus belongs. This prevents an actions -> save handoff from briefly
    // returning focus to the obscured Post Focus trigger.
    window.setTimeout(() => {
      const nextTop = activeSheets[activeSheets.length - 1];
      if (nextTop?.card?.isConnected) {
        if (wasTopmost && !nextTop.card.contains(document.activeElement)) {
          nextTop.card.focus({ preventScroll: true });
        }
        return;
      }
      if (wasTopmost && entry.restoreFocus?.isConnected) {
        entry.restoreFocus.focus({ preventScroll: true });
      }
    }, 0);
  };
}

function acquireRuntimeLock(root) {
  if (!root) return () => {};
  const current = runtimeLocks.get(root);
  if (current) {
    current.count += 1;
    root.setAttribute("data-av-sheet-open", String(current.count));
    return () => releaseRuntimeLock(root);
  }

  const siblings = Array.from(root.children)
    .filter((node) => !node.hasAttribute("data-av-sheet-surface"))
    .map((node) => ({
      node,
      inert: Boolean(node.inert),
      hadAriaHidden: node.hasAttribute("aria-hidden"),
      ariaHidden: node.getAttribute("aria-hidden"),
    }));

  siblings.forEach(({ node }) => {
    node.inert = true;
    node.setAttribute("aria-hidden", "true");
  });

  runtimeLocks.set(root, { count: 1, siblings });
  root.setAttribute("data-av-sheet-open", "1");
  root.setAttribute("data-av-sheet-host", "true");
  return () => releaseRuntimeLock(root);
}

function releaseRuntimeLock(root) {
  const current = runtimeLocks.get(root);
  if (!current) return;
  current.count -= 1;
  if (current.count > 0) {
    root.setAttribute("data-av-sheet-open", String(current.count));
    return;
  }

  current.siblings.forEach(({ node, inert, hadAriaHidden, ariaHidden }) => {
    if (!node.isConnected) return;
    node.inert = inert;
    if (hadAriaHidden) node.setAttribute("aria-hidden", ariaHidden || "true");
    else node.removeAttribute("aria-hidden");
  });
  root.removeAttribute("data-av-sheet-open");
  root.removeAttribute("data-av-sheet-host");
  runtimeLocks.delete(root);
}

function getFocusableElements(card) {
  if (!card) return [];
  return Array.from(card.querySelectorAll(FOCUSABLE_SELECTOR)).filter((node) => {
    if (!(node instanceof HTMLElement)) return false;
    if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
    return node.getClientRects().length > 0;
  });
}

/**
 * Shared bottom sheet for the Aesthetic phone verse. The primitive owns the
 * complete modal contract: viewport portal, one top layer, focus containment,
 * reference-safe page locking, internal scrolling, swipe dismissal, and a
 * short retained exit state.
 *
 * `bodyScroll={false}` is for callers that already provide a pinned header and
 * their own inner scroller (Post Focus comments is the main example).
 */
export default function AestheticBottomSheet({
  open = false,
  onClose,
  ariaLabel,
  role = "dialog",
  dataRole,
  cardClassName = "",
  bodyClassName = "",
  bodyScroll = true,
  header = null,
  footer = null,
  children,
}) {
  const dragRef = useRef(null);
  const sheetRef = useRef(null);
  const cardRef = useRef(null);
  const instanceRef = useRef(Symbol("aesthetic-bottom-sheet"));
  const restoreFocusRef = useRef(null);
  const closeRef = useRef(onClose);
  const focusPlacedRef = useRef(false);
  const [dragY, setDragY] = useState(0);
  const [mountNode, setMountNode] = useState(null);
  const [present, setPresent] = useState(open);
  const [phase, setPhase] = useState(open ? "opening" : "closed");
  const [stackState, setStackState] = useState({ index: 0, isTopmost: false });

  closeRef.current = onClose;
  useBodyScrollLock(present);
  useAnchoredSheetKeyboard(cardRef, present, mountNode);

  // Retain the portal just long enough to render its exit transition. Callers
  // that unmount the component outright still get safe cleanup; callers that
  // keep it mounted with open=false get the full closing state.
  useEffect(() => {
    let firstFrame = 0;
    let secondFrame = 0;
    let exitTimer = 0;

    if (open) {
      setPresent(true);
      setPhase("opening");
      setDragY(0);
      focusPlacedRef.current = false;
      firstFrame = window.requestAnimationFrame(() => {
        secondFrame = window.requestAnimationFrame(() => setPhase("open"));
      });
    } else if (present) {
      setPhase("closing");
      setDragY(0);
      const exitDuration = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches
        ? 0
        : SHEET_EXIT_MS;
      exitTimer = window.setTimeout(() => {
        setPresent(false);
        setPhase("closed");
      }, exitDuration);
    }

    return () => {
      if (firstFrame) window.cancelAnimationFrame(firstFrame);
      if (secondFrame) window.cancelAnimationFrame(secondFrame);
      if (exitTimer) window.clearTimeout(exitTimer);
    };
  }, [open, present]);

  // Resolve the runtime that owns the trigger first. Falling back to the first
  // phone runtime is only for programmatic opens where nothing inside the
  // runtime currently has focus.
  useEffect(() => {
    if (!present || typeof document === "undefined") {
      setMountNode(null);
      return undefined;
    }
    const activeElement = document.activeElement;
    restoreFocusRef.current = activeElement instanceof HTMLElement ? activeElement : null;
    const owner =
      activeElement?.closest?.('.rora-verse-runtime.is-phone[data-archetype="aesthetic"]') ||
      document.querySelector('.rora-verse-runtime.is-phone[data-archetype="aesthetic"]') ||
      document.querySelector(".rora-verse-runtime.is-phone") ||
      document.querySelector(".rora-verse-runtime") ||
      document.body;
    setMountNode(owner || null);
    return undefined;
  }, [present]);

  // Register after the portal node and its card exist. Runtime siblings become
  // inert while at least one sheet remains, and are restored exactly once when
  // the final sheet exits.
  useEffect(() => {
    if (!present || !mountNode || !sheetRef.current || !cardRef.current) return undefined;
    const releaseRuntime = acquireRuntimeLock(mountNode);
    const unregister = registerSheet({
      id: instanceRef.current,
      card: cardRef.current,
      restoreFocus: restoreFocusRef.current,
      update: setStackState,
    });
    return () => {
      unregister();
      releaseRuntime();
    };
  }, [mountNode, present]);

  // Give the modal a stable, non-keyboard-opening initial focus target. When a
  // lower sheet becomes topmost after a nested sheet exits, re-contain focus.
  useEffect(() => {
    if (!present || !stackState.isTopmost || !cardRef.current) return;
    if (focusPlacedRef.current && cardRef.current.contains(document.activeElement)) return;
    cardRef.current.focus({ preventScroll: true });
    focusPlacedRef.current = true;
  }, [present, stackState.isTopmost]);

  const requestClose = useCallback(() => {
    if (!open || phase === "closing" || !stackState.isTopmost) return;
    closeRef.current?.();
  }, [open, phase, stackState.isTopmost]);

  // Only the top sheet handles Escape and Tab. Capture prevents the Post Focus
  // route's own Escape listener from closing an additional layer.
  useEffect(() => {
    if (!present || !stackState.isTopmost) return undefined;
    const onKey = (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        requestClose();
        return;
      }
      if (event.key !== "Tab" || phase === "closing") return;

      const card = cardRef.current;
      const focusable = getFocusableElements(card);
      if (!card || !focusable.length) {
        event.preventDefault();
        card?.focus({ preventScroll: true });
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !card.contains(active))) {
        event.preventDefault();
        last.focus({ preventScroll: true });
      } else if (!event.shiftKey && (active === last || !card.contains(active))) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [phase, present, requestClose, stackState.isTopmost]);

  // Swipe-down-to-close is captured on the grip so it never competes with an
  // internally scrolling sheet body.
  const handleGripDown = useCallback((event) => {
    if (!stackState.isTopmost || phase === "closing") return;
    dragRef.current = { startY: event.clientY, time: Date.now() };
    try { event.currentTarget.setPointerCapture?.(event.pointerId); } catch { /* best effort */ }
  }, [phase, stackState.isTopmost]);
  const handleGripMove = useCallback((event) => {
    const start = dragRef.current;
    if (!start) return;
    const dy = event.clientY - start.startY;
    setDragY(dy > 0 ? dy : 0);
  }, []);
  const handleGripEnd = useCallback((event) => {
    const start = dragRef.current;
    dragRef.current = null;
    if (!start) return;
    const dy = event.clientY - start.startY;
    const velocity = dy / Math.max(1, Date.now() - start.time);
    if (dy > 90 || velocity > 0.55) requestClose();
    else setDragY(0);
  }, [requestClose]);

  if (!present || !mountNode) return null;

  const cardStyle = dragY > 0
    ? { transform: `translateY(${dragY}px)`, transition: "none" }
    : undefined;

  const sheet = (
    <div
      ref={sheetRef}
      className="av-sheet"
      data-role={dataRole || "sheet"}
      data-av-sheet-surface="true"
      data-av-sheet-owner="aesthetic-phone-runtime"
      data-state={phase}
      data-top-layer={stackState.isTopmost ? "true" : "false"}
      role={role}
      aria-modal={stackState.isTopmost ? "true" : undefined}
      aria-hidden={stackState.isTopmost ? undefined : "true"}
      aria-label={ariaLabel}
      inert={stackState.isTopmost ? undefined : true}
      style={{ "--av-sheet-stack-index": stackState.index }}
    >
      <button
        type="button"
        className="av-sheet__backdrop"
        aria-label={`Close ${ariaLabel || "sheet"}`}
        data-role="sheet-backdrop"
        tabIndex={-1}
        onClick={requestClose}
      />
      <div
        ref={cardRef}
        className={cx("av-sheet__card", cardClassName)}
        data-role="sheet-body"
        data-av-sheet-card="true"
        data-dragging={dragY > 0 ? "true" : "false"}
        tabIndex={-1}
        style={cardStyle}
      >
        <div
          className="av-sheet__grip"
          data-role="sheet-grip"
          aria-hidden="true"
          onPointerDown={handleGripDown}
          onPointerMove={handleGripMove}
          onPointerUp={handleGripEnd}
          onPointerCancel={handleGripEnd}
        >
          <span />
        </div>
        {header}
        {bodyScroll ? (
          <div className={cx("av-sheet__body", bodyClassName)}>{children}</div>
        ) : (
          children
        )}
        {footer}
      </div>
    </div>
  );

  return createPortal(sheet, mountNode);
}
