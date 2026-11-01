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
import ChannelHubPresentationHost from "../presentation/ChannelHubPresentationHost.jsx";
import ChannelHubSetupChecklist from "../setup/ChannelHubSetupChecklist.jsx";
import { channelHubLayoutIdFromProjection } from "../presentation/channelHubLayoutCatalog.js";
import { mapChatRuntimeToStage, stageMessageSnippet } from "./stageAdapter.js";
import { CHANNEL_HUB_PUBLIC_PRESENTATION } from "./presentationSelection.js";
import { channelHubPresentationStyle } from "./channelHubPresentationTokens.js";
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
import useChannelFailureRecovery from './send/useChannelFailureRecovery.jsx';
import { useAttachmentAccess } from "./send/useAttachmentAccess.js";
import { apiOrigin } from "../../../../platform/nativeMedia.js";

function positiveId(value) {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

function withReplyTarget(composerState, replyTarget) {
  return replyTarget
    ? { ...composerState, composer: { ...composerState.composer, replyTarget } }
    : composerState;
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

export default function SwitchboardRuntime({ payload }) {
  const {
    emitIntent,
    rawPayload,
    verseManifest,
    recipeState,
    markChannelRead,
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
    controller,
  } = useWallSummary({ verseId, actorUserId });
  const [semanticState, setSemanticState] = useState(() => createHubFloorState({ verseId }));
  const [stageIdentity, setStageIdentity] = useState(null);
  const [stage, setStage] = useState(null);
  const [messageActions, setMessageActions] = useState(null);
  // Channels the actor has explicitly acknowledged from the wall, as
  // `channelId -> acknowledgedAtMs`. The server is still the authority on
  // unread: an ack only suppresses the marker until a wall page generated AFTER
  // the ack lands, at which point the server's own count takes over again.
  const [readAcks, setReadAcks] = useState(() => new Map());
  const hydratedScopeRef = useRef(null);
  const semanticGenerationRef = useRef(0);
  const lastValidatedHeadRef = useRef(null);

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
  const failureRecovery = useChannelFailureRecovery({
    enabled: Boolean(composerChannel && actorUserId && runtime.subaccountId), account: actorUserId, verseId,
    roomId: composerChannel?.roomId, channelId: composerChannel?.channelId, self: positiveId(runtime.subaccountId),
    refresh: messageActions?.showLatest,
    restoreDraft: composerActions.restoreDraft,
  });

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

  // The pane the shell wants open, held here rather than in the shell so the
  // actual `open()` can be issued AFTER the controller re-binds a new channel
  // scope. Effects run child-first, so a shell-issued re-open on a channel
  // switch would fire against the OLD scope and then be wiped by the re-bind.
  const [requestedPane, setRequestedPane] = useState(null);
  const contextActions = useMemo(() => ({
    open: (pane) => { setRequestedPane(pane); },
    close: () => { setRequestedPane(null); contextController.close(); },
    append: (pane) => { void contextController.append(pane); },
    refresh: (pane) => { void contextController.refresh(pane); },
    action: onContextAction,
  }), [contextController, onContextAction]);

  // Declared after useChannelHubContextSystems so it runs after that hook's
  // bind effect in the same commit: on a channel switch the controller is
  // already re-bound (and every pane cleared) before this re-opens the same
  // concern for the newly selected channel.
  useEffect(() => {
    if (!requestedPane) return;
    void contextController.open(requestedPane);
  }, [contextController, contextRoomId, contextChannelId, requestedPane]);

  // Leaving the channel stage drops the request outright — the Floor has no
  // channel scope for People/Material/Reference to describe.
  useEffect(() => {
    if (contextChannelId == null) setRequestedPane(null);
  }, [contextChannelId]);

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

  // The wall's unread marker is a real control. Acknowledging one routes to the
  // EXISTING read-marker owner (verseNav's markChannelRead → the channel read
  // endpoint); this container never writes a read row itself. The local ack
  // only hides the marker until the next wall page proves the server agrees.
  const onMarkChannelRead = useCallback((_intent, channelId) => {
    const id = positiveId(channelId);
    if (!id) return;
    setReadAcks((prior) => {
      const next = new Map(prior);
      next.set(id, Date.now());
      return next;
    });
    if (typeof markChannelRead === "function") void markChannelRead(id);
  }, [markChannelRead]);

  // Drop acks the server has already accounted for, so a channel that goes
  // unread again after an ack shows its marker on the very next page.
  const wallForShell = useMemo(() => {
    if (!wall || readAcks.size === 0) return wall;
    const generatedAtMs = Date.parse(wall.generatedAt || "");
    let changed = false;
    const rooms = wall.rooms.map((room) => {
      let roomChanged = false;
      const channels = room.channels.map((channel) => {
        const ackedAt = readAcks.get(Number(channel.id));
        if (ackedAt == null || !(channel.unreadCount > 0)) return channel;
        if (Number.isFinite(generatedAtMs) && generatedAtMs > ackedAt) return channel;
        changed = true;
        roomChanged = true;
        return { ...channel, unreadCount: 0 };
      });
      return roomChanged ? { ...room, channels } : room;
    });
    return changed ? { ...wall, rooms } : wall;
  }, [wall, readAcks]);

  // Retire each ack once a wall page generated after it has landed, so the map
  // stays bounded and the server resumes being the only unread authority.
  useEffect(() => {
    const generatedAtMs = Date.parse(wall?.generatedAt || "");
    if (!Number.isFinite(generatedAtMs)) return;
    setReadAcks((prior) => {
      if (prior.size === 0) return prior;
      const next = new Map(prior);
      for (const [id, ackedAt] of prior) {
        if (generatedAtMs > ackedAt) next.delete(id);
      }
      return next.size === prior.size ? prior : next;
    });
  }, [wall?.generatedAt]);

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
    setMessageActions(null);
    setReadAcks(new Map());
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
      actorSubaccountId: runtime.subaccountId,
    });
    if (mapped) {
      setStage(mapped);
      setMessageActions(messageRuntime?.actions || null);
      // Feed canonical committed-message IDs to the controller so a pending
      // send settles against the existing selected-stage source (no duplicate
      // bubble, no second poller).
      observeCanonicalStage(mapped);
    }
  }, [semanticState, verseId, runtime.subaccountId, observeCanonicalStage]);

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
  // Reply names what it answers above the composer; a message out of view is
  // still "a message" rather than nothing.
  const replyToMessageId = composer?.replyToMessageId || null;
  const replyTarget = useMemo(() => {
    if (!replyToMessageId) return null;
    const parent = stage?.messages?.find((message) => String(message.id) === String(replyToMessageId));
    return {
      messageId: replyToMessageId,
      name: parent?.author?.displayName || "a message",
      snippet: stageMessageSnippet(parent),
    };
  }, [replyToMessageId, stage]);
  const selectedComposer = useMemo(() => (semanticState.view === "channel"
    ? withReplyTarget({ composer, actions: composerActions }, replyTarget)
    : null), [semanticState.view, composer, composerActions, replyTarget]);
  // The message menu: Reply where this member can post, and Save through the
  // attachment's own byte route, which checks access again on every read.
  const canReply = semanticState.view === "channel" && composer?.writable === true;
  const stageMessageActions = useMemo(() => (messageActions ? {
    ...messageActions,
    failureControls: failureRecovery.controls,
    recoveryRows: failureRecovery.recoveryRows,
    reply: canReply ? (messageId) => composerActions.setReply(messageId) : null,
    attachmentContentUrl: (messageId, attachmentId) => {
      const origin = apiOrigin();
      return origin && verseId
        ? `${origin}/verses/${Number(verseId)}/channel-hub/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(attachmentId)}/content`
        : null;
    },
  } : null), [messageActions, canReply, composerActions, verseId, failureRecovery.controls, failureRecovery.recoveryRows]);

  // Owner-only first-run setup cue, derived from already-owned recipe state +
  // manifest (no fourth context endpoint). It is transient — it disappears once
  // resolved — and, when present, routes only to the one universal Command Panel.
  // A Verse whose manifest disables the Command Panel has nowhere to route it,
  // so the cue stays hidden there rather than offering a dead end.
  const setup = adaptSetupControl({ verseId, recipeState, manifest: verseManifest });
  const ownerSetupControl = setup.visible && commandEnabled
    ? {
        truth: "real",
        label: "Set up your Verse",
        action: { intent: HUB_ACTION_INTENT.OPEN_COMMAND, target: { verseId } },
      }
    : null;

  // DS-R5 — the recipe's own semantic projection. `recipeState.presentation` is
  // supplied by the server ONLY for a Verse whose recipe instance carries an
  // exact frozen Shape Contract binding; every unbound Verse leaves it absent,
  // the style is null, and the accepted presentation renders untouched. The
  // projection emits values, never CSS property names of its own choosing, and
  // it never decides which responsive class is live — the container query in
  // switchboard.design.css owns that.
  const designStyle = useMemo(
    () => channelHubPresentationStyle(recipeState?.presentation?.surfaces),
    [recipeState?.presentation],
  );

  const shell = (
    <ChannelHubPresentationHost
      /* PRODUCTION AUTHORITY: the server. `recipeState.layoutKey` is projected
         by the canonical Verse bootstrap from this Verse's own recipe instance,
         which the create boundary validated and wrote. This container adds NO
         authority of its own — it reads no storage, no cookie, no query
         parameter, no owner preference, no role and no viewport, and it names no
         alternative layout. An absent projection resolves to the canonical
         Switchboard (so every Verse created before this coordinate existed is
         unchanged); anything the fixed registry does not recognize fails closed
         onto the typed unavailable surface. */
      layoutId={channelHubLayoutIdFromProjection(recipeState?.layoutKey)}
      designStyle={designStyle}
      domain={domain}
      wall={wallForShell}
      stage={stage}
      context={contextForShell}
      presence={null}
      selection={selection}
      stageIdentity={stageIdentity}
      network={shellNetwork}
      composerState={selectedComposer}
      attachmentAccess={attachmentAccess}
      messageActions={stageMessageActions}
      inviteControl={null}
      createControl={null}
      ownerSetupControl={ownerSetupControl}
      /* No self-profile entry is offered by the recipe. Opening a profile needs
         a real subaccount identity, which this container does not resolve, and a
         control with no real effect must be ABSENT rather than dead. The global
         Command Panel remains the viewer's own entry point. */
      selfProfileControl={null}
      onIntent={onShellIntent}
      onMarkChannelRead={onMarkChannelRead}
      onLoadRooms={() => controller.append()}
      onRetryRooms={() => controller.refresh()}
      /* The Switchboard owns NO Command button and NO Exit button. The global
         SelfVerseCommandLauncher (Verse.jsx) is the only entry to the Command
         Panel, and Exit Verse lives inside that panel. This callback exists
         solely so contextual task cues (owner first-run setup) can deep-link
         into a section of that same panel. */
      onOpenCommand={(section) => {
        void emitIntent({
          type: "OPEN_COMMAND_PANEL",
          from: "SwitchboardRuntime",
          payload: typeof section === "string" && section ? { initialSection: section } : {},
        });
      }}
    />
  );

  return (
    <>
      {shell}
      {semanticState.view === "channel" && stageIdentity ? (
        <ChannelStageBlock headless runtimeObserver={onStageRuntime} />
      ) : null}
      {/* The floating setup checklist. A SIBLING of the layout root, exactly
          like the global Command launcher, for the same reason: it is
          `position: fixed`, and mounting it inside a layout would tie its
          anchor to whichever of the three layouts happened to be live. It
          renders nothing for a non-owner and nothing once every step is
          finished, so no Verse carries a permanent badge about homework. */}
      <ChannelHubSetupChecklist />
    </>
  );
}
