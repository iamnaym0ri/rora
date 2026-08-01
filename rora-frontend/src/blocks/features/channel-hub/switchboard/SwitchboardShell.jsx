// Channel Hub Switchboard — presentation shell (Phase 4A-R3A).
//
// THE public presentation entrypoint. It consumes presentation envelopes + typed
// intent callbacks ONLY. It never accepts or infers raw role/permission,
// runtime_flags, builder/config docs, backend models, session objects, Supabase
// clients, route objects, unbounded arrays, signed URLs, or live-refresh
// ownership. It calls no API, wires no presentationKey/history, and edits no
// shared runtime owner.
//
// Responsive recomposition is CSS/container-query owned (switchboard.responsive
// .css). Component state selects only phone floor/stage view and the open
// context surface; layout stays deterministic and testable via data attributes.
//
// See ./index.js for the documented prop contract.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import "./switchboard.tokens.css";
import "./switchboard.shell.css";
import "./switchboard.mast.css";
import "./switchboard.wall.css";
import "./switchboard.stage.css";
import "./switchboard.context.css";
import "./switchboard.states.css";
import "./switchboard.responsive.css";
/* Loaded last so the recipe-owned Design Studio projection can override the
 * accepted literals. Every declaration falls back to those literals, so an
 * unbound Verse is byte-identical to the accepted baseline. */
import "./switchboard.design.css";

import SwitchboardDomainMast from "./SwitchboardDomainMast.jsx";
import SwitchboardWall from "./SwitchboardWall.jsx";
import SwitchboardChannelRibbon from "./SwitchboardChannelRibbon.jsx";
import SwitchboardStage from "./SwitchboardStage.jsx";
import SwitchboardContextPane from "./SwitchboardContextPane.jsx";
import SwitchboardStatus from "./SwitchboardStatus.jsx";
import SwitchboardSkeleton from "./SwitchboardSkeleton.jsx";
import { channelIsReadable, makeIntent, INTENT, NETWORK_STATE } from "./switchboardViewModel.js";

// Must stay in step with the context island/pane exit transition in
// switchboard.context.css. The pane keeps rendering for exactly this long after
// close so the surface can animate out while the stage reclaims its width.
const CONTEXT_EXIT_MS = 240;

function findChannel(wall, channelId) {
  if (channelId == null || !wall) return null;
  for (const room of wall.rooms || []) {
    for (const ch of room.channels || []) {
      if (channelIsReadable(ch) && ch.id === channelId) return { channel: ch, roomId: room.id };
    }
  }
  return null;
}

export default function SwitchboardShell({
  /* DS-R5 — a bounded `{ "--chdz-*": value }` map produced by the recipe's own
     token projection from an already-resolved, server-validated presentation.
     It is presentation VALUES only: the shell reads nothing from it, branches
     on nothing in it, and passes it straight to the root element's style so the
     recipe stylesheets can consume it. `null` (every unbound Verse) changes
     nothing at all; a BOUND Verse always supplies a complete map, even with no
     durable override, and is marked `data-design-bound="true"` so the two
     states are distinguishable without inspecting inline-style text. No
     stylesheet keys off that marker — the tokens remain the single authority. */
  designStyle = null,
  domain,
  wall = null,
  stage = null,
  people = null,
  material = null,
  reference = null,
  context = null, // R5B: { availability, panes, actions } from the one context controller
  presence = null,
  selection = null,
  stageIdentity = null,
  network = { state: NETWORK_STATE.READY },
  composerState = null,
  attachmentAccess = null,
  inviteControl = null,
  createControl = null,
  ownerSetupControl = null,
  nowMs = null,
  onIntent,
  onMarkChannelRead,
  onOpenCommand,
}) {
  const verseId = domain?.verseId;

  const [view, setView] = useState(() => (selection?.view === "channel" ? "channel" : "floor"));
  const [selectedChannelId, setSelectedChannelId] = useState(() => selection?.channelId ?? null);
  const [openContext, setOpenContext] = useState(null);
  // The pane that is animating out. It renders (docked, fading) until the exit
  // transition finishes, so closing never snaps a whole column out of existence.
  const [closingContext, setClosingContext] = useState(null);
  const exitTimerRef = useRef(null);
  const returnFocusRef = useRef(null);
  const pendingFocusReturnRef = useRef(null);
  const shellRef = useRef(null);
  // Latest context ownership (actions) without re-creating open/close handlers.
  const contextRef = useRef(context);
  contextRef.current = context;
  const priorOwnedSelectionRef = useRef({
    view: selection?.view === "channel" ? "channel" : "floor",
    channelId: selection?.channelId ?? null,
  });

  useEffect(() => () => {
    if (exitTimerRef.current) clearTimeout(exitTimerRef.current);
  }, []);

  // R3B keeps the shell presentational but permits its owner to drive semantic
  // Back/Forward and target invalidation through the existing selection prop.
  useEffect(() => {
    const nextView = selection?.view === "channel" ? "channel" : "floor";
    const prior = priorOwnedSelectionRef.current;
    const focusWasInRemovedStage = prior.view === "channel"
      && nextView === "floor"
      && shellRef.current?.querySelector(".sbw-stage")?.contains(document.activeElement);
    setView(nextView);
    setSelectedChannelId(nextView === "channel" ? (selection?.channelId ?? null) : null);
    // Leaving the Switchboard channel view drops the context surface outright:
    // the Floor has no channel scope, so People/Material/Reference have nothing
    // truthful to describe.
    //
    // Switching BETWEEN channels keeps the surface open and re-scopes it. That
    // is safe because the one context controller clears every pane when its
    // owner re-binds the scope, so no cross-scope content can survive the
    // switch — the pane re-loads for the newly selected channel instead. The
    // re-open is issued by the controller's owner (after its re-bind), never
    // from here, so it can never race ahead of the new scope.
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
    // the disappearing stage, recover to the first visible Switchboard
    // navigation control. User-clicked Floor remains focused and is untouched.
    if (prior.view === "channel" && nextView === "floor" && typeof window !== "undefined") {
      const frame = window.requestAnimationFrame(() => {
        const root = shellRef.current;
        const active = document.activeElement;
        const hasVisibleOwnedFocus = active
          && active !== document.body
          && root?.contains(active)
          && active.getClientRects().length > 0;
        if (hasVisibleOwnedFocus && !focusWasInRemovedStage) return;
        // Recovery stays INSIDE the shell. The mast no longer owns Command /
        // Exit buttons (those are global chrome now), so the always-rendered
        // floor stage is the guaranteed last-resort target.
        const target = [
          '.sbw-node[tabindex="0"]',
          ".sbw-ribbon-floor",
          ".sbw-floor-setup",
          ".sbw-stage-floor",
        ]
          .map((selector) => root?.querySelector(selector))
          .find((candidate) => candidate?.getClientRects().length > 0);
        target?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [selection?.channelId, selection?.view]);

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
    // modal pane makes the mast inert while it is on screen, so returning focus
    // mid-exit would silently land on <body>.
    pendingFocusReturnRef.current = returnFocusRef.current;
    returnFocusRef.current = null;
    exitTimerRef.current = setTimeout(() => {
      exitTimerRef.current = null;
      setClosingContext(null);
    }, CONTEXT_EXIT_MS);
  }, []);

  // The open channel's identity comes from the wall when it is on the current
  // wall page; otherwise from the supplied stageIdentity (the wall is paginated,
  // so the open channel may not be on it). This keeps the stage independent of
  // wall presence.
  const selected = useMemo(() => findChannel(wall, selectedChannelId), [wall, selectedChannelId]);
  const identity = selected
    ? {
        name: selected.channel.name,
        kind: selected.channel.kind,
        topic: selected.channel.topic,
        postingState: selected.channel.postingState,
        readPolicy: selected.channel.readPolicy,
      }
    : (view === "channel" ? stageIdentity : null);

  // R5B: trigger availability is scope-driven (from the controller owner), not
  // data-presence. Legacy harness falls back to envelope presence.
  const contextAvailability = context?.availability || {
    people: !!people,
    material: !!material,
    reference: !!reference,
  };

  const wallHasChannels = useMemo(
    () => (wall?.rooms || []).some((r) => (r.channels || []).some(channelIsReadable)),
    [wall],
  );
  const hasContent = wallHasChannels || (stage?.messages?.length || 0) > 0;

  // "loading" always skeletons. "initial" is first-entry: it skeletons only
  // while there is genuinely no content yet (a populated first entry renders
  // its content, not a skeleton).
  const isLoading =
    network?.state === NETWORK_STATE.LOADING
    || (network?.state === NETWORK_STATE.INITIAL && !hasContent);
  const showFullStatusPanel =
    !hasContent && (network?.httpError || network?.state === NETWORK_STATE.TYPED_DENIAL || network?.state === NETWORK_STATE.RECOVERABLE_ERROR);
  const showBanner =
    !showFullStatusPanel
    && (network?.httpError
      || [NETWORK_STATE.STALE, NETWORK_STATE.OFFLINE, NETWORK_STATE.RECOVERABLE_ERROR, NETWORK_STATE.TYPED_DENIAL].includes(network?.state));

  const stageView = view === "channel" && identity ? "channel" : "floor";
  const wallSelection = view === "channel" ? selectedChannelId : null;
  const renderedContext = openContext || closingContext;
  const contextPhase = openContext ? "open" : closingContext ? "closing" : "none";

  // Return focus to the trigger once the surface has finished leaving (and its
  // modal isolation of the mast has been reverted).
  useEffect(() => {
    if (contextPhase !== "none") return;
    const el = pendingFocusReturnRef.current;
    pendingFocusReturnRef.current = null;
    if (el?.isConnected && typeof el.focus === "function" && el.getClientRects().length > 0) {
      el.focus();
    }
  }, [contextPhase]);

  return (
    <div
      ref={shellRef}
      className="sbw sbw-shell"
      style={designStyle || undefined}
      data-design-bound={designStyle ? "true" : undefined}
      data-phone-view={stageView}
      data-context={openContext || "none"}
      data-context-phase={contextPhase}
      data-network={network?.state}
    >
      <SwitchboardDomainMast
        domain={domain}
        presence={presence}
        inviteControl={inviteControl}
        contextLabel={stageView === "channel" ? identity?.name : "The Floor"}
        /* The island is the mast-level head of the dock island below it: it
           names the channel every panel it opens belongs to. */
        contextAvailability={stageView === "channel" ? contextAvailability : null}
        contextTitle={stageView === "channel" ? identity?.name : null}
        openContext={openContext}
        onOpenContext={handleContext}
        onIntent={onIntent}
      />

      {isLoading ? (
        <SwitchboardSkeleton />
      ) : (
        <div className="sbw-body">
          <SwitchboardChannelRibbon
            wall={wall}
            verseId={verseId}
            view={view}
            selectedChannelId={selectedChannelId}
            onSelectChannel={selectChannel}
            onFloor={goFloor}
          />

          <SwitchboardWall
            wall={wall}
            verseId={verseId}
            selectedChannelId={wallSelection}
            createControl={createControl}
            nowMs={nowMs}
            onOpenCommand={onOpenCommand}
            hasNextPage={!!wall?.nextCursor}
            /* Node selection routes through the shell so phone view + highlight
               stay in sync; generic intents (e.g. +Channel) are recorded. */
            onSelectChannel={selectChannel}
            onMarkChannelRead={onMarkChannelRead}
            onIntent={onIntent}
          />

          <div className="sbw-stagewrap">
            {(showBanner || showFullStatusPanel) && (
              <SwitchboardStatus
                network={network}
                fallbackReason={network?.fallbackReason || selection?.fallbackReason || null}
                generatedAt={wall?.generatedAt || network?.generatedAt || null}
                nowMs={nowMs}
                variant={showFullStatusPanel ? "panel" : "banner"}
                reconnecting={network?.state === NETWORK_STATE.OFFLINE}
              />
            )}
            {!showFullStatusPanel && (
              <SwitchboardStage
                view={stageView}
                stage={stage}
                identity={identity}
                composerState={composerState}
                attachmentAccess={attachmentAccess}
                domain={domain}
                ownerSetupControl={ownerSetupControl}
                onIntent={onIntent}
                onOpenCommand={onOpenCommand}
                nowMs={nowMs}
              />
            )}
          </div>

          <SwitchboardContextPane
            openContext={renderedContext}
            people={people}
            material={material}
            reference={reference}
            contextPanes={context?.panes || null}
            contextActions={context?.actions || null}
            verseId={verseId}
            onClose={() => handleContext(null)}
            onIntent={onIntent}
          />
        </div>
      )}
    </div>
  );
}
