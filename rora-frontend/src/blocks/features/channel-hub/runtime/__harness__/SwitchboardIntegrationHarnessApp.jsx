// Phase 4A-R3B — test-only live integration harness. It mounts the real
// Verse presentation branch, runtime container, R3A shell, and shared
// message owner. Playwright supplies deterministic HTTP responses.

import { useCallback, useEffect, useMemo, useState } from "react";
import Verse from "../../../../../Verse.jsx";
import { VerseContext } from "../../../../../verseContext.js";

function params() {
  const search = new URLSearchParams(window.location.search);
  return {
    presentationKey: search.get("presentation") || null,
    verseId: Number(search.get("verseId") || 41),
    actorUserId: Number(search.get("actor") || 7),
    role: search.get("role") === "member" ? "member" : "owner",
    presentationStatus: search.get("presentationStatus") || "ready",
    legacyPayloadId: search.get("legacyPayloadId") === "1",
    // R5B: exercise the owner-only setup cue (default off — existing R3B/R4B
    // specs are unaffected).
    setup: search.get("setup") === "1",
  };
}

function roomFixture() {
  return {
    id: 501,
    name: "Workshop",
    status: "active",
    channels: [
      { id: 9001, room_id: 501, slug: "general", name: "general", kind: "talk", status: "active" },
      { id: 9002, room_id: 501, slug: "questions", name: "questions", kind: "talk", status: "active" },
    ],
  };
}

export default function SwitchboardIntegrationHarnessApp() {
  const initial = useMemo(params, []);
  const [presentationKey, setPresentationKey] = useState(initial.presentationKey);
  const [presentationStatus, setPresentationStatus] = useState(initial.presentationStatus);
  const [actorUserId, setActorUserId] = useState(initial.actorUserId);
  const [routeState, setRouteState] = useState({});
  const [intentLog, setIntentLog] = useState([]);
  const room = useMemo(roomFixture, []);

  const emitIntent = useCallback(async (intent) => {
    setIntentLog((current) => [...current, intent]);
    if (intent?.type === "SELECT_CHANNEL") {
      const payload = intent.payload || {};
      setRouteState((current) => payload.clear
        ? {
            ...current,
            activeRoomId: null,
            activeRoomKey: null,
            activeRoomLabel: null,
            activeRoom: null,
            activeChatroomSlug: null,
            activeChannelId: null,
            activeChannelKey: null,
            activeChannelSlug: null,
            activeChannel: null,
          }
        : {
            ...current,
            activeRoomId: payload.roomId,
            activeRoomKey: payload.roomKey,
            activeRoomLabel: payload.roomLabel,
            activeRoom: payload.room,
            activeChatroomSlug: payload.chatroomSlug,
            activeChannelId: payload.channelId,
            activeChannelKey: payload.channelKey,
            activeChannelSlug: payload.channelSlug,
            activeChannel: payload.channel,
          });
    }
  }, []);

  const manifest = useMemo(() => ({
    kind: "self-verse",
    verseType: "channel_hub",
    recipe: {
      key: "channel_hub",
      firstRunTasks: initial.setup
        ? [
            { key: "welcome", label: "Welcome your members", hint: "Say hello in a channel." },
            { key: "pin-rules", label: "Pin the community rules", hint: "Keep expectations easy to find." },
          ]
        : [],
    },
    runtime: {
      blockMode: "self_verse",
      defaultSurface: "messages",
      commandPanel: { enabled: true },
      regionPolicy: { shape: "four_region_chat", regions: [], acceptedBlockRoles: [], sharedDataHints: [] },
      designTokens: {},
    },
    behaviors: [],
  }), [initial.setup]);

  const rawPayload = useMemo(() => ({
    verseType: "channel_hub",
    manifest,
    verse: {
      id: initial.verseId,
      name: "Fixture Verse · Workshop",
      description: "Deterministic R3B integration proof.",
      owner_user_id: actorUserId,
      rooms: [room],
      manifest,
    },
  }), [actorUserId, initial.verseId, manifest, room]);

  const context = useMemo(() => ({
    verseName: "fixture-workshop",
    verseId: initial.verseId,
    routeState,
    setRouteState,
    emitIntent,
    verseSettings: {},
    isAestheticTablet: false,
    currentUserRole: initial.role,
    verseRooms: [room],
    rawPayload,
    recipeState: {
      presentationKey,
      ...(initial.setup
        ? {
            setup_control: {
              status: "available",
              owner: "command_panel",
              intent: { type: "OPEN_COMMAND_PANEL", payload: { initialSection: "setup" } },
            },
            setup_tasks: [],
          }
        : {}),
    },
    recipeStateStatus: presentationStatus,
    refreshRecipeState: async () => null,
    verseManifest: manifest,
    verseRuntime: {
      userId: actorUserId,
      verseId: initial.verseId,
      verseName: "fixture-workshop",
      verseType: "channel_hub",
      subaccountId: 7001,
      subaccount: { id: 7001, user_id: actorUserId, profiledata: { username: "fixture-owner", name: "Fixture Owner" } },
      mode: "self-verse",
    },
    markChannelRead: async () => {},
  }), [actorUserId, emitIntent, initial.role, initial.setup, initial.verseId, manifest, presentationKey, presentationStatus, rawPayload, room, routeState]);

  const payload = useMemo(() => ({
    id: initial.legacyPayloadId ? "fixture-workshop" : initial.verseId,
    tone: "dark",
    layout: { type: "chat_hub" },
    regions: { topbar: {}, rail: {}, left: {}, center: {}, right: {}, footer: {} },
    features: [],
  }), [initial.legacyPayloadId, initial.verseId]);

  useEffect(() => {
    window.__R3B_INTENTS__ = intentLog;
    window.__R3B_SET_PRESENTATION__ = (value) => {
      setPresentationKey(value);
      setPresentationStatus("ready");
    };
    window.__R3B_SET_ACTOR__ = setActorUserId;
    return () => {
      delete window.__R3B_INTENTS__;
      delete window.__R3B_SET_PRESENTATION__;
      delete window.__R3B_SET_ACTOR__;
    };
  }, [intentLog]);

  return (
    <VerseContext.Provider value={context}>
      <Verse payload={payload} />
    </VerseContext.Provider>
  );
}
