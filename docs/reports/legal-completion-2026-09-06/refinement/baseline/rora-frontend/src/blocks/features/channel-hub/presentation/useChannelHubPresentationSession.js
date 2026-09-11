// Channel Hub — the ONE presentation-session state owner (alternative layouts).
//
// This hook is mounted by `ChannelHubPresentationHost`, ABOVE the layout branch,
// so Switchboard, Stage rail and Community map share a single owner for:
//
//   view · selectedChannelId · openContext · closingContext
//
// plus the two-phase context exit and its focus-return rule. Every behaviour in
// here was lifted verbatim from `SwitchboardShell`; the only generalization is
// that the focus-recovery selectors are supplied by the mounted layout instead
// of being hard-coded to `.sbw-*`.
//
// It owns NO transport, NO permission, NO history and NO durable state. Wall
// pagination, profile intent/draft and composer state stay where they already
// are — in the runtime above this hook — so switching layouts cannot recreate
// them.

import { useCallback, useEffect, useRef, useState } from "react";

import { makeIntent, INTENT } from "../switchboard/switchboardViewModel.js";

// Must stay in step with the context pane's exit transition. The pane keeps
// rendering for exactly this long after close so the surface can animate out
// while the layout reclaims its space.
export const CONTEXT_EXIT_MS = 240;

/**
 * @param {object}   options
 * @param {object}   options.selection     owner-driven display state (not authority)
 * @param {object}   options.context       the one context controller's `{ availability, panes, actions }`
 * @param {number}   options.verseId
 * @param {Function} options.onIntent      typed-intent sink
 * @param {object}   options.rootRef       ref to the MOUNTED layout root element
 * @param {object}   options.focusRecovery `{ stageSelector, targets: string[] }` — the
 *                   layout's own recovery order when an owner refresh invalidates
 *                   the open channel while focus was inside the disappearing stage.
 */
export function useChannelHubPresentationSession({
  selection = null,
  context = null,
  verseId = null,
  onIntent = null,
  rootRef,
  focusRecovery = null,
}) {
  const [view, setView] = useState(() => (selection?.view === "channel" ? "channel" : "floor"));
  const [selectedChannelId, setSelectedChannelId] = useState(() => selection?.channelId ?? null);
  const [openContext, setOpenContext] = useState(null);
  // The pane that is animating out. It renders (in place, fading) until the exit
  // transition finishes, so closing never snaps a whole column out of existence.
  const [closingContext, setClosingContext] = useState(null);

  const exitTimerRef = useRef(null);
  const returnFocusRef = useRef(null);
  const pendingFocusReturnRef = useRef(null);
  // Latest context ownership (actions) without re-creating open/close handlers.
  const contextRef = useRef(context);
  contextRef.current = context;
  // Latest recovery description without re-running the selection effect.
  const recoveryRef = useRef(focusRecovery);
  recoveryRef.current = focusRecovery;

  const priorOwnedSelectionRef = useRef({
    view: selection?.view === "channel" ? "channel" : "floor",
    channelId: selection?.channelId ?? null,
  });

  useEffect(() => () => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
  }, []);

  // The owner drives semantic Back/Forward and target invalidation through the
  // `selection` prop; the session mirrors it without becoming an authority.
  useEffect(() => {
    const nextView = selection?.view === "channel" ? "channel" : "floor";
    const prior = priorOwnedSelectionRef.current;
    const recovery = recoveryRef.current;
    const stageSelector = recovery?.stageSelector || null;
    const focusWasInRemovedStage = prior.view === "channel"
      && nextView === "floor"
      && !!stageSelector
      && !!rootRef?.current?.querySelector(stageSelector)?.contains(document.activeElement);

    setView(nextView);
    setSelectedChannelId(nextView === "channel" ? (selection?.channelId ?? null) : null);

    // Leaving the channel view drops the context surface outright: the Floor has
    // no channel scope, so People/Material/Reference have nothing truthful to
    // describe. Switching BETWEEN channels keeps the surface open and re-scopes
    // it, because the one context controller clears every pane when its owner
    // re-binds the scope.
    if (nextView === "floor") {
      setOpenContext(null);
      setClosingContext(null);
      contextRef.current?.actions?.close?.();
    }
    priorOwnedSelectionRef.current = {
      view: nextView,
      channelId: selection?.channelId ?? null,
    };

    // If an owner refresh invalidates the active channel while focus was inside
    // the disappearing stage, recover to the first visible navigation control
    // owned by the MOUNTED layout. A user-clicked Floor control stays focused.
    if (prior.view === "channel" && nextView === "floor" && typeof window !== "undefined") {
      const frame = window.requestAnimationFrame(() => {
        const root = rootRef?.current;
        const active = document.activeElement;
        const hasVisibleOwnedFocus = active
          && active !== document.body
          && root?.contains(active)
          && active.getClientRects().length > 0;
        if (hasVisibleOwnedFocus && !focusWasInRemovedStage) return;
        const target = (recoveryRef.current?.targets || [])
          .map((selector) => root?.querySelector(selector))
          .find((candidate) => candidate?.getClientRects().length > 0);
        target?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [rootRef, selection?.channelId, selection?.view]);

  const selectChannel = useCallback(
    (intent, channelId) => {
      const id = channelId ?? intent?.target?.channelId ?? null;
      setSelectedChannelId(id);
      setView("channel");
      if (typeof onIntent === "function") onIntent(intent);
    },
    [onIntent],
  );

  const goFloor = useCallback(() => {
    setView("floor");
    setSelectedChannelId(null);
    if (typeof onIntent === "function") {
      onIntent(makeIntent(INTENT.OPEN_FLOOR, { verseId }));
    }
  }, [onIntent, verseId]);

  const handleContext = useCallback((id) => {
    if (exitTimerRef.current) {
      clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (id) {
      returnFocusRef.current = typeof document !== "undefined" ? document.activeElement : null;
      setClosingContext(null);
      setOpenContext(id);
      // Lazy-open exactly this pane on the one controller (no eager fetch until
      // here). Duplicate opens coalesce inside the controller.
      contextRef.current?.actions?.open?.(id);
      return;
    }
    setOpenContext((prior) => {
      if (prior) setClosingContext(prior);
      return null;
    });
    contextRef.current?.actions?.close?.();
    // Focus goes back to the trigger only once the surface is really gone: a
    // modal pane makes its background inert while it is on screen, so returning
    // focus mid-exit would silently land on <body>.
    pendingFocusReturnRef.current = returnFocusRef.current;
    returnFocusRef.current = null;
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = null;
      setClosingContext(null);
    }, CONTEXT_EXIT_MS);
  }, []);

  const renderedContext = openContext || closingContext;
  const contextPhase = openContext ? "open" : closingContext ? "closing" : "none";

  // Return focus to the trigger once the surface has finished leaving (and its
  // modal isolation of the background has been reverted).
  useEffect(() => {
    if (contextPhase !== "none") return;
    const el = pendingFocusReturnRef.current;
    pendingFocusReturnRef.current = null;
    if (el?.isConnected && typeof el.focus === "function" && el.getClientRects().length > 0) {
      el.focus();
    }
  }, [contextPhase]);

  return {
    view,
    selectedChannelId,
    openContext,
    closingContext,
    renderedContext,
    contextPhase,
    selectChannel,
    goFloor,
    handleContext,
  };
}

export default useChannelHubPresentationSession;
