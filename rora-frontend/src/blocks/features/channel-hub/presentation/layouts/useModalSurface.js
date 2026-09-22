import useDismissLayer from "../../../../../platform/useDismissLayer.js";
// Channel Hub alternative layouts — the shared modal-surface discipline.
//
// One implementation of the rule both alternatives obey for every SUMMONED
// surface they own (Stage rail's navigator drawer and phone sheets, Community
// map's room-map dialog and phone sheets):
//
//   · modality is SEMANTIC — the layout decides it and says so in `role` /
//     `aria-modal`; nothing is inferred from computed CSS (blueprint P-3);
//   · the surface's own background inside the layout root becomes `inert` +
//     `aria-hidden`, reversibly, using the SAME helper the canonical context
//     pane uses. Nothing outside the layout root is ever touched, so external
//     portal owners (Command Panel, account, Resource) keep working;
//   · Tab is contained while modal (forward wraps last→first, reverse wraps
//     first→last) through the SAME pure resolver the canonical pane uses;
//   · Escape dismisses, and never navigates away from a channel or discards a
//     draft;
//   · focus moves into the surface on open and returns to the EXACT element
//     that opened it on close. These surfaces have no exit transition — they
//     unmount immediately — so the return is immediate, which is the same rule
//     the canonical context pane applies once ITS exit phase has finished.
//
// No second overlay manager, no framework, no portal: the surface renders
// inside the layout root that owns it.

import { useCallback, useEffect, useRef } from "react";

import {
  collectFocusableElements,
  resolveWrapTarget,
  isolateModalBackground,
} from "../../switchboard/focusContainment.js";

export function useModalSurface({ active, surfaceRef, rootSelector, onDismiss }) {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  // Hardware back dismisses the summoned surface exactly as Escape does.
  useDismissLayer(Boolean(active), () => dismissRef.current?.());

  // ONE effect, because the ORDER matters and separate effects cannot express
  // it: the trigger must be captured before focus moves in, and focus must go
  // back only AFTER the background has been made interactive again. Restoring
  // first would aim `.focus()` at an element that is still inside an `inert`
  // subtree, which silently strands focus on <body> — the same rule the
  // canonical context pane follows across its 240ms exit.
  useEffect(() => {
    if (!active) return undefined;
    const surface = surfaceRef.current;
    if (!surface || typeof document === "undefined") return undefined;

    const trigger = document.activeElement;
    const [first] = collectFocusableElements(surface);
    if (first) first.focus();
    const release = isolateModalBackground(surface, rootSelector);

    return () => {
      release();
      if (
        trigger?.isConnected
        && typeof trigger.focus === "function"
        && trigger.getClientRects().length > 0
      ) {
        trigger.focus();
      }
    };
  }, [active, rootSelector, surfaceRef]);

  // While modal, a state change that removes the focused row can drop focus to
  // <body>. Pull it back into the surface so it is never stranded behind it.
  useEffect(() => {
    if (!active || typeof document === "undefined") return;
    if (document.activeElement !== document.body) return;
    const [first] = collectFocusableElements(surfaceRef.current);
    if (first) first.focus();
  });

  const onKeyDown = useCallback((event) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      dismissRef.current?.();
      return;
    }
    if (event.key !== "Tab") return;
    const elements = collectFocusableElements(surfaceRef.current);
    const target = resolveWrapTarget({
      elements,
      active: typeof document !== "undefined" ? document.activeElement : null,
      shiftKey: event.shiftKey,
    });
    if (target) {
      event.preventDefault();
      target.focus();
    }
  }, [surfaceRef]);

  return { onKeyDown };
}

export default useModalSurface;
