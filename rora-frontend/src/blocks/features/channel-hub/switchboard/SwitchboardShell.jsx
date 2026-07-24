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
import "./switchboard.dock.css";
import "./switchboard.states.css";
import "./switchboard.responsive.css";

import SwitchboardDomainMast from "./SwitchboardDomainMast.jsx";
import SwitchboardWall from "./SwitchboardWall.jsx";
import SwitchboardChannelRibbon from "./SwitchboardChannelRibbon.jsx";
import SwitchboardStage from "./SwitchboardStage.jsx";
import SwitchboardContextPane from "./SwitchboardContextPane.jsx";
import SwitchboardLiveDock from "./SwitchboardLiveDock.jsx";
import SwitchboardStatus from "./SwitchboardStatus.jsx";
import SwitchboardSkeleton from "./SwitchboardSkeleton.jsx";
import { channelIsReadable, makeIntent, INTENT, NETWORK_STATE } from "./switchboardViewModel.js";

function findChannel(wall, channelId) {
  if (channelId == null || !wall) return null;
  for (const room of wall.rooms || []) {
    for (const ch of room.channels || []) {
      if (channelIsReadable(ch) && ch.id === channelId) return { channel: ch, roomId: room.id };
    }
  }
  return null;
}

function readDockCapacity(root, openContext) {
  const body = root?.querySelector(".sbw-body");
  const style = body && typeof window !== "undefined"
    ? window.getComputedStyle(body)
    : null;
  const capable = style?.getPropertyValue("--sbw-dock-capable").trim() === "1";
  const contextCoexist = style?.getPropertyValue("--sbw-dock-context-coexist").trim() === "1";
  return {
    capable,
    contextCoexist,
    eligible: capable && (!openContext || contextCoexist),
  };
}

export default function SwitchboardShell({
  domain,
  wall = null,
  stage = null,
  people = null,
  material = null,
  reference = null,
  context = null, // R5B: { availability, panes, actions } from the one context controller
  dock = null, // R7: one read-only live projection/controller view
  presence = null,
  selection = null,
  stageIdentity = null,
  network = { state: NETWORK_STATE.READY },
  composerState = null,
  attachmentAccess = null,
  commandControl = null,
  exitControl = null,
  inviteControl = null,
  createControl = null,
  ownerSetupControl = null,
  nowMs = null,
  onIntent,
  onDockCapabilityChange,
  onOpenCommand,
  onExit,
}) {
  const verseId = domain?.verseId;

  const [view, setView] = useState(() => (selection?.view === "channel" ? "channel" : "floor"));
  const [selectedChannelId, setSelectedChannelId] = useState(() => selection?.channelId ?? null);
  const [openContext, setOpenContext] = useState(null);
  const returnFocusRef = useRef(null);
  const dockReturnFocusRef = useRef(null);
  const suppressDockReturnRef = useRef(false);
  const shellRef = useRef(null);
  const [dockCapacity, setDockCapacity] = useState({
    capable: false,
    contextCoexist: false,
  });
  // Latest context ownership (actions) without re-creating open/close handlers.
  const contextRef = useRef(context);
  contextRef.current = context;
  const priorOwnedSelectionRef = useRef({
    view: selection?.view === "channel" ? "channel" : "floor",
    channelId: selection?.channelId ?? null,
  });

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
    // Scope change (leaving Switchboard channel view OR switching channels) must
    // never leave the old channel's People/Material/Reference content visible.
    // The controller re-binds and clears on scope change; the surface closes so
    // no stale cross-scope content lingers. Re-open reloads the new scope.
    const channelChanged = prior.channelId !== (selection?.channelId ?? null);
    if (nextView === "floor" || channelChanged) {
      setOpenContext(null);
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
        const target = [
          '.sbw-node[tabindex="0"]',
          ".sbw-ribbon-floor",
          '[data-sbw-command="true"]',
          '[data-sbw-exit="true"]',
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
    if (id) {
      returnFocusRef.current = typeof document !== "undefined" ? document.activeElement : null;
      setOpenContext(id);
      // Lazy-open exactly this pane on the one controller (no eager fetch until
      // here). Duplicate opens coalesce inside the controller.
      contextRef.current?.actions?.open?.(id);
    } else {
      setOpenContext(null);
      contextRef.current?.actions?.close?.();
      const el = returnFocusRef.current;
      if (el && typeof el.focus === "function") el.focus();
    }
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
  const dockEligible = dockCapacity.capable && (!openContext || dockCapacity.contextCoexist);
  const dockMode = dock?.selection
    ? dockEligible ? "active" : "suspended"
    : "none";
  const previousDockSelectionRef = useRef(dock?.selection || null);

  useEffect(() => {
    const root = shellRef.current;
    if (!root) return undefined;
    if (!dock?.selection) {
      if (typeof onDockCapabilityChange === "function") {
        onDockCapabilityChange({ capable: false, contextCoexist: false, eligible: false });
      }
      return undefined;
    }
    const readCapacity = () => {
      const next = readDockCapacity(root, openContext);
      setDockCapacity((prior) => (
        prior.capable === next.capable && prior.contextCoexist === next.contextCoexist
          ? prior
          : next
      ));
      if (typeof onDockCapabilityChange === "function") {
        onDockCapabilityChange(next);
      }
    };
    readCapacity();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(readCapacity);
    observer.observe(root);
    return () => observer.disconnect();
  }, [dock?.selection, isLoading, onDockCapabilityChange, openContext]);

  useEffect(() => {
    const previous = previousDockSelectionRef.current;
    const current = dock?.selection || null;
    previousDockSelectionRef.current = current;
    if (!previous || current) return undefined;
    if (typeof window === "undefined") return undefined;
    const frame = window.requestAnimationFrame(() => {
      const stageTarget = shellRef.current?.querySelector(".sbw-stage-mast-name");
      const returnTarget = suppressDockReturnRef.current
        ? stageTarget
        : dockReturnFocusRef.current;
      suppressDockReturnRef.current = false;
      if (returnTarget?.isConnected && returnTarget.getClientRects().length > 0) {
        returnTarget.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [dock?.selection]);

  const handleDockChannel = useCallback((_intent, target, trigger) => {
    const capability = readDockCapacity(shellRef.current, openContext);
    setDockCapacity({
      capable: capability.capable,
      contextCoexist: capability.contextCoexist,
    });
    if (typeof onDockCapabilityChange === "function") {
      onDockCapabilityChange(capability);
    }
    if (!capability.eligible) return;
    const accepted = dock?.actions?.select?.(target);
    if (accepted) dockReturnFocusRef.current = trigger || null;
  }, [dock?.actions, onDockCapabilityChange, openContext]);

  const closeDock = useCallback(() => {
    dock?.actions?.close?.("user");
  }, [dock?.actions]);

  const openDockInStage = useCallback(() => {
    const target = dock?.selection;
    if (!target || typeof onIntent !== "function") return;
    suppressDockReturnRef.current = true;
    onIntent(makeIntent(INTENT.OPEN_CHANNEL, {
      verseId,
      roomId: target.roomId,
      channelId: target.channelId,
    }));
  }, [dock?.selection, onIntent, verseId]);

  return (
    <div
      ref={shellRef}
      className="sbw sbw-shell"
      data-phone-view={stageView}
      data-context={openContext || "none"}
      data-dock={dockMode}
      data-network={network?.state}
    >
      <SwitchboardDomainMast
        domain={domain}
        presence={presence}
        commandControl={commandControl}
        inviteControl={inviteControl}
        exitControl={exitControl}
        contextLabel={stageView === "channel" ? identity?.name : "The Floor"}
        onIntent={onIntent}
        onOpenCommand={onOpenCommand}
        onExit={onExit}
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
            onDockChannel={handleDockChannel}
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
                contextAvailability={contextAvailability}
                openContext={openContext}
                onOpenContext={handleContext}
                onIntent={onIntent}
                onOpenCommand={onOpenCommand}
                nowMs={nowMs}
              />
            )}
          </div>

          {dock?.selection && dockEligible ? (
            <SwitchboardLiveDock
              dock={dock}
              nowMs={nowMs}
              onClose={closeDock}
              onOpenInStage={openDockInStage}
            />
          ) : null}

          <SwitchboardContextPane
            openContext={openContext}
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
