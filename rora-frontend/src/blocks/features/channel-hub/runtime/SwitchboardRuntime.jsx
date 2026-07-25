// Phase 4A-R3B — live orchestration container. Network, semantic history, and
// existing-owner bridges stay here; accepted R3A leaf components remain free of
// transport/config/session objects.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../../axios.jsx";
import { useVerse, useVerseRuntime } from "../../../../verseContext.js";
import { createVerseResourcesClient } from "../../../../api/verseResourcesCore.js";
import ChannelStageBlock from "../../channelStageBlock.jsx";
import { createHubFloorState, createHubResumeStorageAdapter } from "../contracts/semanticState.js";
import { HUB_ACTION_INTENT } from "../contracts/adapterContracts.js";
import { SwitchboardShell } from "../switchboard/index.js";
import { mapChatRuntimeToStage } from "./stageAdapter.js";
import { CHANNEL_HUB_PUBLIC_PRESENTATION } from "./presentationSelection.js";
import {
  useChannelHubContextSystems,
  adaptSetupControl,
  mapContextIntentToOwner,
} from "./context/index.js";
import {
  resolveHistorySwitchboardState,
  resolveInitialSwitchboardState,
  semanticSelection,
  stampCurrentSwitchboardHistory,
  writeSwitchboardHistory,
  nextSwitchboardState,
} from "./semanticNavigation.js";
import { useWallSummary } from "./useWallSummary.js";
import { useReliableComposer } from "./send/useReliableComposer.js";
import { useAttachmentAccess } from "./send/useAttachmentAccess.js";
import { useLiveDock } from "./dock/useLiveDock.js";

function positiveId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function roomChannelFromWall(wall, roomId, channelId) {
  for (const room of wall?.rooms || []) {
    if (Number(room.id) !== Number(roomId)) continue;
    const channel = (room.channels || []).find(
      (entry) => entry.access === "readable" && Number(entry.id) === Number(channelId),
    );
    if (channel) return { room, channel };
  }
  return null;
}

function loadingStage(verseId, state) {
  if (state?.view !== "channel") return null;
  return {
    version: 1,
    kind: "stage",
    verseId,
    roomId: state.primary.roomId,
    channelId: state.primary.channelId,
    messages: [],
    controls: [],
    nextCursor: null,
    messageState: "loading",
  };
}

function commandControl(verseId, enabled) {
  if (enabled === false) {
    return {
      truth: "honestly_unavailable",
      reason: "Command is unavailable for this Verse.",
      label: "Command",
    };
  }
  return {
    truth: "real",
    label: "Command",
    action: { intent: HUB_ACTION_INTENT.OPEN_COMMAND, target: { verseId } },
  };
}

export default function SwitchboardRuntime({ payload }) {
  const {
    emitIntent,
    rawPayload,
    verseManifest,
    recipeState,
  } = useVerse();
  const runtime = useVerseRuntime();
  // Runtime context owns the resolved numeric Verse identity. Compiled route
  // payloads may retain the Verse slug (especially older stored projections),
  // so they are only a validated fallback and can never shadow runtime truth.
  const verseId = positiveId(runtime.verseId) ?? positiveId(payload?.id);
  const actorUserId = positiveId(runtime.userId);
  const scopeKey = verseId && actorUserId ? `${actorUserId}:${verseId}` : null;
  const {
    scope: wallScope,
    wall,
    network,
    lifecycle: wallLifecycle,
    controller,
  } = useWallSummary({ verseId, actorUserId });
  const [semanticState, setSemanticState] = useState(() => createHubFloorState({ verseId }));
  const [dockEligible, setDockEligible] = useState(false);
  const [stageIdentity, setStageIdentity] = useState(null);
  const [stage, setStage] = useState(null);
  const hydratedScopeRef = useRef(null);
  const semanticGenerationRef = useRef(0);
  const lastValidatedHeadRef = useRef(null);

  const primaryDockScope = semanticState.view === "channel" ? semanticState.primary : null;
  const liveDock = useLiveDock({
    verseId,
    actorUserId,
    primaryRoomId: primaryDockScope?.roomId ?? null,
    primaryChannelId: primaryDockScope?.channelId ?? null,
    eligible: dockEligible,
    wallGeneratedAt: wall?.generatedAt || null,
    wallLifecycle,
  });
  const onDockCapabilityChange = useCallback((capability) => {
    setDockEligible(capability?.eligible === true);
  }, []);

  const resume = useMemo(() => {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return createHubResumeStorageAdapter(window.localStorage);
  }, []);

  const [isOnline, setIsOnline] = useState(() => (typeof navigator === "undefined" ? true : navigator.onLine !== false));
  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  // Mount exactly one reliable-send controller for this account/Verse lifecycle.
  // The controller owns action identity, drafts, transport, retry, attachment
  // lifecycle, and reconciliation; the composer only presents its view model.
  const composerChannel = semanticState.view === "channel" ? semanticState.primary : null;
  const { composer, actions: composerActions, observeCanonicalStage } = useReliableComposer({
    accountId: actorUserId,
    verseId,
    roomId: composerChannel ? positiveId(composerChannel.roomId) : null,
    channelId: composerChannel ? positiveId(composerChannel.channelId) : null,
    // Server/stage control truth only: `postingState === "enabled"` is the
    // sanctioned write capability (never a role/badge/route inference).
    canWrite: stageIdentity?.postingState === "enabled",
    online: isOnline,
  });

  // Authorized committed-attachment access (R4B §9.4): deliberate open only,
  // short-lived capability handed straight to the browser, no URL retained.
  const attachmentAccess = useAttachmentAccess({ verseId });

  // ── R5B: mount exactly ONE Context Systems controller for this account/Verse/
  // channel/presentation scope. It is lazy — construction issues zero requests;
  // People/Material/Reference load only on explicit open() from the shell. The
  // controller owns transport, generation/abort, pagination, freshness, and the
  // visibility/reconnect lifecycle. No second transport, cache, or poller here.
  const contextRoomId = composerChannel ? positiveId(composerChannel.roomId) : null;
  const contextChannelId = composerChannel ? positiveId(composerChannel.channelId) : null;
  const presentationKey = typeof recipeState?.presentationKey === "string" && recipeState.presentationKey.trim()
    ? recipeState.presentationKey.trim()
    : CHANNEL_HUB_PUBLIC_PRESENTATION.SWITCHBOARD_V2;
  const contextSystems = useChannelHubContextSystems({
    verseId,
    actorUserId,
    roomId: contextRoomId,
    channelId: contextChannelId,
    presentationKey,
  });
  const contextController = contextSystems.controller;

  // Resource Core deliberate-open owner: fetch a fresh access link at open time
  // and hand it straight to the browser. No URL is retained; a projected URL is
  // never navigated because the list projection carries none.
  const resourceClient = useMemo(() => createVerseResourcesClient(axios), []);
  const openResourceTarget = useCallback(async (target) => {
    if (!target?.verseId || !target?.resourceId) return;
    try {
      const out = await resourceClient.getResourceAccess(target.verseId, target.resourceId);
      const url = out?.access?.url;
      if (url && typeof window !== "undefined") window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      // No toast owner at this boundary; a denied/absent target fails closed.
    }
  }, [resourceClient]);

  // Every context action routes through the R5A owner map to an EXISTING owner:
  // profile → OPEN_CHANNEL_HUB_ACCOUNT, reference → OPEN_PINNED_PANEL, resource →
  // Resource Core deliberate open. Unsupported/absent intents route nowhere.
  const onContextAction = useCallback((intent) => {
    const peopleData = contextController.getSnapshot().panes.people?.data || null;
    const routed = mapContextIntentToOwner({ intent, people: peopleData });
    if (!routed) return;
    if (routed.owner === "verse_intent" && routed.dispatch) {
      void emitIntent({
        type: routed.dispatch.type,
        from: "SwitchboardRuntime.context",
        payload: routed.dispatch.payload || {},
      });
      return;
    }
    if (routed.owner === "resource_core" && routed.operation === "deliberate_open") {
      void openResourceTarget(routed.target);
    }
  }, [contextController, emitIntent, openResourceTarget]);

  const contextActions = useMemo(() => ({
    open: (pane) => { void contextController.open(pane); },
    close: () => { contextController.close(); },
    append: (pane) => { void contextController.append(pane); },
    refresh: (pane) => { void contextController.refresh(pane); },
    action: onContextAction,
  }), [contextController, onContextAction]);

  // Trigger availability is scope-driven, not data-presence: People/Material/
  // Reference are offered together only in the channel stage (exact room/channel
  // scope present). The Floor exposes no context triggers.
  const hasChannelScope = !!(verseId && actorUserId && contextRoomId != null && contextChannelId != null);
  const contextForShell = useMemo(() => ({
    availability: {
      people: hasChannelScope,
      material: hasChannelScope,
      reference: hasChannelScope,
    },
    panes: contextSystems.panes,
    actions: contextActions,
  }), [hasChannelScope, contextSystems.panes, contextActions]);

  const authorizeTarget = useCallback(async ({ roomId, channelId }) => {
    const result = await controller.ensureTarget({ roomId, channelId });
    return result.authorized
      ? { authorized: true, verseId, roomId: result.roomId, channelId: result.channelId }
      : { authorized: false, reason: result.reason || "target_unavailable" };
  }, [controller, verseId]);

  const findIdentity = useCallback((state) => {
    if (state?.view !== "channel") return null;
    return controller.findTarget(state.primary.roomId, state.primary.channelId);
  }, [controller]);

  const syncExistingSelectionOwner = useCallback((state, identity) => {
    if (state.view !== "channel" || !identity) {
      void emitIntent({
        type: "SELECT_CHANNEL",
        from: "SwitchboardRuntime",
        payload: { clear: true },
      });
      return;
    }
    const fromHead = roomChannelFromWall(wall, state.primary.roomId, state.primary.channelId);
    const roomName = fromHead?.room?.name || identity.roomName || "Room";
    const channel = fromHead?.channel || {
      id: state.primary.channelId,
      room_id: state.primary.roomId,
      slug: identity.slug,
      name: identity.name,
      kind: identity.kind,
    };
    void emitIntent({
      type: "SELECT_CHANNEL",
      from: "SwitchboardRuntime",
      payload: {
        roomId: state.primary.roomId,
        roomKey: roomName.toLowerCase(),
        roomLabel: roomName,
        room: fromHead?.room || { id: state.primary.roomId, name: roomName },
        channelId: state.primary.channelId,
        channelKey: `${roomName.toLowerCase()}:${identity.slug || state.primary.channelId}`,
        channelSlug: identity.slug || null,
        chatroomSlug: roomName.toLowerCase(),
        channel,
      },
    });
  }, [emitIntent, wall]);

  const commitSemanticState = useCallback((next, {
    cause,
    identity = null,
    historyWrite = true,
  } = {}) => {
    setSemanticState(next);
    setStageIdentity(next.view === "channel" ? identity : null);
    setStage(next.view === "channel" && identity ? loadingStage(verseId, next) : null);
    syncExistingSelectionOwner(next, identity);

    if (next.view === "channel" && resume && scopeKey) {
      resume.save({ userId: actorUserId, verseId }, next.resume);
    }
    if (historyWrite && typeof window !== "undefined") {
      const decision = writeSwitchboardHistory({
        history: window.history,
        location: window.location,
        fromSearch: window.location.search,
        state: next,
        cause,
      });
      if (decision.method === "none" && cause !== "history_traversal") {
        stampCurrentSwitchboardHistory({
          history: window.history,
          location: window.location,
          state: next,
        });
      }
    }
  }, [actorUserId, resume, scopeKey, syncExistingSelectionOwner, verseId]);

  useEffect(() => {
    semanticGenerationRef.current += 1;
    hydratedScopeRef.current = null;
    lastValidatedHeadRef.current = null;
    setSemanticState(createHubFloorState({ verseId }));
    setStageIdentity(null);
    setStage(null);
  }, [scopeKey, verseId]);

  useEffect(() => {
    if (!scopeKey || hydratedScopeRef.current === scopeKey) return;
    if (wallScope?.verseId !== verseId || wallScope?.actorUserId !== actorUserId) return;
    if (network.state === "initial" || network.state === "loading") return;
    hydratedScopeRef.current = scopeKey;
    const generation = ++semanticGenerationRef.current;
    const resumePointer = resume?.load({ userId: actorUserId, verseId }) || null;

    void resolveInitialSwitchboardState({
      verseId,
      search: typeof window === "undefined" ? "" : window.location.search,
      resumePointer,
      authorizeTarget,
    }).then((next) => {
      if (generation !== semanticGenerationRef.current) return;
      const identity = findIdentity(next);
      if (next.view === "channel" && !identity) return;
      if (next.view === "floor" && resumePointer && next.entry?.fallbackReason) {
        resume?.clear({ userId: actorUserId, verseId });
      }
      lastValidatedHeadRef.current = wall?.generatedAt || null;
      commitSemanticState(next, { cause: "canonical_hydration", identity });
    });
  }, [actorUserId, authorizeTarget, commitSemanticState, findIdentity, network.state, resume, scopeKey, verseId, wall?.generatedAt, wallScope?.actorUserId, wallScope?.verseId]);

  useEffect(() => {
    if (typeof window === "undefined" || !scopeKey) return undefined;
    const onPopState = () => {
      const generation = ++semanticGenerationRef.current;
      void resolveHistorySwitchboardState({
        verseId,
        search: window.location.search,
        authorizeTarget,
      }).then((next) => {
        if (generation !== semanticGenerationRef.current) return;
        const identity = findIdentity(next);
        if (next.view === "channel" && !identity) return;
        commitSemanticState(next, {
          cause: "history_traversal",
          identity,
          historyWrite: false,
        });
      });
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [authorizeTarget, commitSemanticState, findIdentity, scopeKey, verseId]);

  useEffect(() => {
    if (
      !scopeKey
      || hydratedScopeRef.current !== scopeKey
      || semanticState.view !== "channel"
      || !wall?.generatedAt
      || lastValidatedHeadRef.current === wall.generatedAt
    ) return;
    lastValidatedHeadRef.current = wall.generatedAt;
    const generation = ++semanticGenerationRef.current;
    const roomId = semanticState.primary.roomId;
    const channelId = semanticState.primary.channelId;
    const cached = controller.findTarget(roomId, channelId);
    if (cached) {
      setStageIdentity(cached);
      return;
    }
    void controller.ensureTarget({ roomId, channelId }).then((result) => {
      if (generation !== semanticGenerationRef.current) return;
      if (result.authorized) {
        setStageIdentity(result.identity);
        return;
      }
      const floor = createHubFloorState({ verseId, fallbackReason: result.reason || "target_unavailable" });
      commitSemanticState(floor, { cause: "canonical_fallback", identity: null });
    });
  }, [commitSemanticState, controller, scopeKey, semanticState, verseId, wall?.generatedAt]);

  const onShellIntent = useCallback((action) => {
    if (!action || action.intent === HUB_ACTION_INTENT.OPEN_COMMAND) return;
    if (action.intent === HUB_ACTION_INTENT.OPEN_FLOOR) {
      const next = nextSwitchboardState(semanticState, { view: "floor" });
      commitSemanticState(next, { cause: "user_navigation", identity: null });
      return;
    }
    if (action.intent !== HUB_ACTION_INTENT.OPEN_CHANNEL) return;
    const identity = controller.findTarget(action.target?.roomId, action.target?.channelId);
    if (!identity) return;
    const next = nextSwitchboardState(semanticState, {
      view: "channel",
      roomId: action.target.roomId,
      channelId: action.target.channelId,
    });
    commitSemanticState(next, { cause: "user_navigation", identity });
  }, [commitSemanticState, controller, semanticState]);

  const onStageRuntime = useCallback((messageRuntime) => {
    if (semanticState.view !== "channel") return;
    const mapped = mapChatRuntimeToStage(messageRuntime, {
      verseId,
      roomId: semanticState.primary.roomId,
      channelId: semanticState.primary.channelId,
    });
    if (mapped) {
      setStage(mapped);
      // Feed canonical committed-message IDs to the controller so a pending
      // send settles against the existing selected-stage source (no duplicate
      // bubble, no second poller).
      observeCanonicalStage(mapped);
    }
  }, [semanticState, verseId, observeCanonicalStage]);

  const selection = semanticSelection(semanticState);
  const fallbackReason = selection.fallbackReason;
  const shellNetwork = fallbackReason && ["ready", "empty"].includes(network.state)
    ? { state: "typed_denial", fallbackReason }
    : network;
  const verse = rawPayload?.verse || {};
  const domain = {
    verseId,
    name: String(verse.name || runtime.verseName || "This Verse"),
    descriptor: typeof verse.description === "string"
      ? verse.description
      : typeof payload?.description === "string"
        ? payload.description
        : undefined,
  };
  const commandEnabled = verseManifest?.runtime?.commandPanel?.enabled !== false;
  const selectedComposer = semanticState.view === "channel"
    ? { composer, actions: composerActions }
    : null;

  // Owner-only first-run setup cue, derived from already-owned recipe state +
  // manifest (no fourth context endpoint). It is transient — it disappears once
  // resolved — and, when present, routes only to the one universal Command Panel.
  const setup = adaptSetupControl({ verseId, recipeState, manifest: verseManifest });
  const ownerSetupControl = setup.visible
    ? {
        truth: "real",
        label: "Set up your Verse",
        action: { intent: HUB_ACTION_INTENT.OPEN_COMMAND, target: { verseId } },
      }
    : null;

  const shell = (
    <SwitchboardShell
      domain={domain}
      wall={wall}
      stage={stage}
      context={contextForShell}
      dock={liveDock}
      presence={null}
      selection={selection}
      stageIdentity={stageIdentity}
      network={shellNetwork}
      composerState={selectedComposer}
      attachmentAccess={attachmentAccess}
      commandControl={commandControl(verseId, commandEnabled)}
      exitControl={null}
      inviteControl={null}
      createControl={null}
      ownerSetupControl={ownerSetupControl}
      onIntent={onShellIntent}
      onDockCapabilityChange={onDockCapabilityChange}
      onOpenCommand={(section) => {
        void emitIntent({
          type: "OPEN_COMMAND_PANEL",
          from: "SwitchboardRuntime",
          payload: typeof section === "string" && section ? { initialSection: section } : {},
        });
      }}
      onExit={() => {
        void emitIntent({ type: "EXIT_VERSE", from: "SwitchboardRuntime", payload: {} });
      }}
    />
  );

  return (
    <>
      {shell}
      {semanticState.view === "channel" && stageIdentity ? (
        <ChannelStageBlock headless runtimeObserver={onStageRuntime} />
      ) : null}
    </>
  );
}
