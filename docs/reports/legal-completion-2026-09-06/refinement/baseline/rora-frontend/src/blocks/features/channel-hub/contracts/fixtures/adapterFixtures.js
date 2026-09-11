// Channel Hub Switchboard — deterministic adapter fixtures (Phase 4A-R1B).
//
// FIXTURE_ONLY. These builders produce bounded, synthetic adapter payloads shaped
// to the locked R1A contracts. Where the frontend presentation-envelope shape and
// the backend Zod producer shape agree, one payload validates against both
// (WALL, STAGE, MATERIAL, REFERENCES). Where they intentionally diverge, separate
// frontend-shape and backend-shape builders are provided (PEOPLE, PRESENCE,
// COMMAND). See the R1B report §"Adapter shape map" for the R3 adapter obligation.
//
// This module imports only the R1A frontend contracts. It never imports a backend
// module, a live service, `zod`, or production runtime code.

import { HUB_ADAPTER_KIND, HUB_ACTION_INTENT, HUB_CONTROL_TRUTH } from "../adapterContracts.js";
import { createHubSendAction, HUB_SEND_CONTRACT_VERSION, HUB_SEND_STATUS } from "../sendRetryContract.js";
import {
  stableUuid,
  stableTimestamp,
  stableCursor,
  intIn,
  syntheticChannelName,
  syntheticChannelKind,
  syntheticRoomName,
  syntheticDisplayName,
  syntheticSafeText,
  syntheticTopic,
  syntheticResourceTitle,
  syntheticReferenceLabel,
  longSyntheticName,
  longSyntheticPreview,
  longSyntheticMessage,
} from "./fixtureFactory.js";

export const ADAPTER_VERSION = 1;

// Backend wire vocabulary mirrored for backend-shaped fixtures. The R1B backend
// schema proof asserts these equal the real Zod enums, so drift is caught.
export const BACKEND_CONTROL_TRUTH = Object.freeze({
  REAL: "real",
  PERMISSION_HIDDEN: "permission_hidden",
  UNAVAILABLE: "unavailable",
  DEFERRED: "deferred",
  RETRY: "retry",
  ERROR: "error",
});

export const BACKEND_ACTION_INTENT = Object.freeze({
  OPEN_FLOOR: "open_floor",
  OPEN_CHANNEL: "open_channel",
  DOCK_CHANNEL: "dock_channel",
  JUMP_MESSAGE: "jump_message",
  SEND_MESSAGE: "send_message",
  MARK_READ: "mark_read",
  OPEN_MEMBER_PROFILE: "open_member_profile",
  OPEN_RESOURCE: "open_resource",
  OPEN_REFERENCE: "open_reference",
  OPEN_COMMAND: "open_command",
  REPORT_CONTENT: "report_content",
  PIN_CONTENT: "pin_content",
  CREATE_CHANNEL: "create_channel",
});

// Frontend <-> backend control-truth alignment (honestly_unavailable <-> unavailable).
export const CONTROL_TRUTH_LAYER_MAP = Object.freeze({
  real: "real",
  permission_hidden: "permission_hidden",
  honestly_unavailable: "unavailable",
  deferred: "deferred",
  retry: "retry",
  error: "error",
});

// Frontend <-> backend intent alignment. Backend adds jump/pin/create; the
// frontend intent set is intentionally narrower.
export const ACTION_INTENT_LAYER_MAP = Object.freeze({
  open_floor: "open_floor",
  open_channel: "open_channel",
  send_message: "send_message",
  mark_read: "mark_read",
  open_profile: "open_member_profile",
  open_resource: "open_resource",
  open_reference: "open_reference",
  open_command: "open_command",
  report_target: "report_content",
});

// ---------------------------------------------------------------------------
// Small shared primitives.
// ---------------------------------------------------------------------------

function memberMini(ctx, i) {
  return {
    subaccountId: ctx.ids.subaccount(i),
    displayName: syntheticDisplayName(ctx.sceneId, "member", i),
  };
}

function safeLatest(ctx, roomIndex, channelIndex, { long = false } = {}) {
  const seed = [ctx.sceneId, "latest", roomIndex, channelIndex];
  return {
    messageId: stableUuid(...seed),
    createdAt: stableTimestamp(...seed),
    safeText: long
      ? longSyntheticPreview(...seed)
      : syntheticSafeText(...seed),
    author: memberMini(ctx, intIn(0, 5, ...seed)),
  };
}

// The wall node's inline activity stream: up to 3 safe lines, oldest first,
// whose newest entry is the channel's `latest`. A removed channel's stream is
// the same authorless tombstone shape, never recovered content.
function safeRecent(ctx, roomIndex, channelIndex, { long = false, removed = false, depth = 3 } = {}) {
  const newest = removed
    ? {
        messageId: stableUuid(ctx.sceneId, "ch", roomIndex, channelIndex, "removed"),
        createdAt: stableTimestamp(ctx.sceneId, "ch", roomIndex, channelIndex, "removed"),
        safeText: "[fixture-only: message removed]",
      }
    : safeLatest(ctx, roomIndex, channelIndex, { long });
  const older = [];
  for (let i = Math.max(0, Math.min(depth, 3) - 1); i > 0; i -= 1) {
    const seed = [ctx.sceneId, "recent", roomIndex, channelIndex, i];
    older.push({
      messageId: stableUuid(...seed),
      createdAt: stableTimestamp(...seed),
      safeText: syntheticSafeText(...seed),
      author: memberMini(ctx, intIn(0, 5, ...seed)),
    });
  }
  return [...older, newest];
}

function boundedPresence(ctx, seed, { activeCount = 3, miniCount = 3 } = {}) {
  const count = Math.max(0, activeCount);
  const minis = Math.min(miniCount, 12, count);
  const members = [];
  for (let i = 0; i < minis; i += 1) members.push(memberMini(ctx, i + 1));
  const presence = { activeCount: count };
  if (members.length) presence.members = members;
  presence.expiresAt = stableTimestamp(ctx.sceneId, "presence-exp", ...seed);
  return presence;
}

function safeMediaPreview(ctx, i, kind = "image") {
  // Metadata only — no signed/raw URL is ever invented.
  return {
    kind,
    resourceId: ctx.ids.resource(i),
    mediaType: kind === "image" ? "image/png" : "application/octet-stream",
  };
}

// ---------------------------------------------------------------------------
// Channel summary (wall node) — dual-valid.
// ---------------------------------------------------------------------------

export function buildReadableChannel(ctx, roomIndex, channelIndex, opts = {}) {
  const {
    readPolicy = "members",
    postingState = "enabled",
    long = false,
    withLatest = true,
    withPresence = true,
    withUnread = false,
    withMedia = false,
    quiet = false,
    removed = false,
  } = opts;
  const roomId = ctx.ids.room(roomIndex);
  const channelId = ctx.ids.channel(roomIndex, channelIndex);
  const seed = [ctx.sceneId, "ch", roomIndex, channelIndex];
  const channel = {
    access: "readable",
    id: channelId,
    roomId,
    slug: long ? longSyntheticName(...seed) : syntheticChannelName(...seed),
    name: long ? longSyntheticName("name", ...seed) : syntheticChannelName("name", ...seed),
    kind: syntheticChannelKind(...seed),
    readPolicy,
    postingState,
  };
  channel.topic = syntheticTopic(...seed);
  if (withLatest && !quiet) {
    channel.latest = removed
      ? {
          // Honest tombstone: authorless, synthetic marker, no removed content.
          messageId: stableUuid(...seed, "removed"),
          createdAt: stableTimestamp(...seed, "removed"),
          safeText: "[fixture-only: message removed]",
        }
      : safeLatest(ctx, roomIndex, channelIndex, { long });
    channel.recent = safeRecent(ctx, roomIndex, channelIndex, { long, removed });
  }
  if (withUnread && !quiet) channel.unreadCount = intIn(1, 240, ...seed, "unread");
  if (withPresence && !quiet) {
    channel.presence = boundedPresence(ctx, [roomIndex, channelIndex], {
      activeCount: intIn(1, 9, ...seed, "active"),
      miniCount: 3,
    });
  }
  if (withMedia && !quiet) channel.mediaPreview = safeMediaPreview(ctx, channelIndex + 1);
  if (!quiet) channel.activityAt = stableTimestamp(...seed, "activity");
  return channel;
}

// Content-free locked placeholder (private outsider). Only identity keys.
export function buildLockedChannel(ctx, roomIndex, channelIndex) {
  return {
    access: "locked",
    id: ctx.ids.channel(roomIndex, channelIndex),
    roomId: ctx.ids.room(roomIndex),
  };
}

// spec.rooms: [{ channels: [ channelSpec ] }] where a channelSpec is either
// { locked: true } or an options object for buildReadableChannel.
export function buildWallAdapter(ctx, spec = {}) {
  const { rooms = [], cursor = null, nextCursor = null, page = 0 } = spec;
  const wall = {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.WALL,
    verseId: ctx.verseId,
    generatedAt: stableTimestamp(ctx.sceneId, "wall-generated", page),
    rooms: rooms.map((room, roomIndex) => ({
      id: ctx.ids.room(roomIndex),
      name: syntheticRoomName(ctx.sceneId, "room", roomIndex),
      channels: (room.channels || []).map((chSpec, channelIndex) =>
        chSpec && chSpec.locked
          ? buildLockedChannel(ctx, roomIndex, channelIndex)
          : buildReadableChannel(ctx, roomIndex, channelIndex, chSpec || {})),
    })),
  };
  if (cursor != null) wall.cursor = cursor === true ? stableCursor(ctx.sceneId, page) : cursor;
  if (nextCursor != null) {
    wall.nextCursor = nextCursor === true ? stableCursor(ctx.sceneId, page + 1) : nextCursor;
  }
  return wall;
}

// ---------------------------------------------------------------------------
// Stage — dual-valid. Controls use BACKEND control-truth vocabulary.
// ---------------------------------------------------------------------------

export function buildStageMessage(ctx, roomIndex, channelIndex, i, opts = {}) {
  const { long = false, removed = false, withAttachment = false } = opts;
  const roomId = ctx.ids.room(roomIndex);
  const channelId = ctx.ids.channel(roomIndex, channelIndex);
  const seed = [ctx.sceneId, "msg", roomIndex, channelIndex, i];
  const message = {
    id: stableUuid(...seed),
    roomId,
    channelId,
    createdAt: stableTimestamp(...seed),
  };
  if (removed) {
    // Tombstone: no author, synthetic marker only.
    message.safeText = "[fixture-only: message removed]";
    return message;
  }
  message.safeText = long ? longSyntheticMessage(...seed) : syntheticSafeText(...seed);
  message.author = memberMini(ctx, intIn(0, 5, ...seed));
  if (withAttachment) message.attachment = safeMediaPreview(ctx, i + 1);
  return message;
}

export function buildStageAdapter(ctx, spec = {}) {
  const {
    roomIndex = 0,
    channelIndex = 0,
    messageCount = 6,
    long = false,
    removed = false,
    withAttachment = false,
    controls = [],
    nextCursor = null,
  } = spec;
  const count = Math.min(Math.max(messageCount, 0), 100);
  const messages = [];
  for (let i = 0; i < count; i += 1) {
    messages.push(buildStageMessage(ctx, roomIndex, channelIndex, i, {
      long: long && i === count - 1,
      removed: removed && i === count - 1,
      withAttachment: withAttachment && i === count - 1,
    }));
  }
  const stage = {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.STAGE,
    verseId: ctx.verseId,
    roomId: ctx.ids.room(roomIndex),
    channelId: ctx.ids.channel(roomIndex, channelIndex),
    messages,
    controls: controls.map((control, i) => backendControl(ctx, roomIndex, channelIndex, control, i)),
  };
  if (nextCursor != null) {
    stage.nextCursor = nextCursor === true ? stableCursor(ctx.sceneId, 1) : nextCursor;
  }
  return stage;
}

// ---------------------------------------------------------------------------
// People — DIVERGENT. Frontend flat list vs backend nested membership+presence.
// ---------------------------------------------------------------------------

const PEOPLE_ROLES = ["owner", "moderator", "member"];
const MEMBERSHIP_STATES = ["active", "inactive"];
const PRESENCE_STATES = ["active", "recent", "offline", "unknown"];

function roleForIndex(i) {
  if (i === 0) return "owner";
  if (i === 1) return "moderator";
  return "member";
}

export function buildPeopleFrontend(ctx, spec = {}) {
  const { memberCount = 6, includeInactive = false } = spec;
  const members = [];
  const count = Math.min(Math.max(memberCount, 1), 100);
  for (let i = 0; i < count; i += 1) {
    const seed = [ctx.sceneId, "fe-people", i];
    members.push({
      subaccountId: ctx.ids.subaccount(i + 1),
      displayName: syntheticDisplayName(...seed),
      role: roleForIndex(i),
      membershipState: includeInactive && i === count - 1 ? "inactive" : "active",
      presenceState: PRESENCE_STATES[intIn(0, PRESENCE_STATES.length - 1, ...seed)],
    });
  }
  return { version: ADAPTER_VERSION, verseId: ctx.verseId, members };
}

export function buildPeopleBackend(ctx, spec = {}) {
  const {
    memberCount = 6,
    activeCount = 3,
    activeMiniCount = 3,
    controls = [],
  } = spec;
  const count = Math.min(Math.max(memberCount, 0), 100);
  const members = [];
  for (let i = 0; i < count; i += 1) {
    members.push({
      subaccountId: ctx.ids.subaccount(i + 1),
      displayName: syntheticDisplayName(ctx.sceneId, "be-people", i),
      role: roleForIndex(i),
    });
  }
  const people = {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.PEOPLE,
    verseId: ctx.verseId,
    membership: { count, members },
  };
  const active = boundedPresence(ctx, ["people"], { activeCount, miniCount: activeMiniCount });
  people.activePresence = active;
  if (controls.length) {
    people.controls = controls.map((c, i) => backendControl(ctx, 0, 0, c, i));
  }
  return people;
}

// ---------------------------------------------------------------------------
// Presence — DIVERGENT. Frontend top-level activeCount vs backend nested.
// ---------------------------------------------------------------------------

export function buildPresenceFrontend(ctx, spec = {}) {
  const { activeCount = 4, miniCount = 3 } = spec;
  const minis = Math.min(miniCount, 12, activeCount);
  const members = [];
  for (let i = 0; i < minis; i += 1) members.push(memberMini(ctx, i + 1));
  const presence = { version: ADAPTER_VERSION, verseId: ctx.verseId, activeCount };
  if (members.length) presence.members = members;
  return presence;
}

export function buildPresenceBackend(ctx, spec = {}) {
  const { roomIndex = 0, channelIndex = 0, activeCount = 4, miniCount = 3 } = spec;
  return {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.PRESENCE,
    verseId: ctx.verseId,
    roomId: ctx.ids.room(roomIndex),
    channelId: ctx.ids.channel(roomIndex, channelIndex),
    source: "chat_active",
    presence: boundedPresence(ctx, ["presence", roomIndex, channelIndex], {
      activeCount,
      miniCount,
    }),
  };
}

// ---------------------------------------------------------------------------
// Material (Resource placements) — dual-valid.
// ---------------------------------------------------------------------------

export function buildMaterialAdapter(ctx, spec = {}) {
  const { count = 3, roomIndex = null, channelIndex = null, controls = [] } = spec;
  const resources = [];
  const n = Math.min(Math.max(count, 0), 100);
  for (let i = 0; i < n; i += 1) {
    const seed = [ctx.sceneId, "material", i];
    resources.push({
      resourceId: ctx.ids.resource(i + 1),
      kind: "file",
      title: syntheticResourceTitle(...seed),
      mediaType: "application/pdf",
    });
  }
  const material = {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.MATERIAL,
    verseId: ctx.verseId,
    resources,
  };
  if (roomIndex != null) material.roomId = ctx.ids.room(roomIndex);
  if (channelIndex != null && roomIndex != null) {
    material.channelId = ctx.ids.channel(roomIndex, channelIndex);
  }
  if (controls.length) {
    material.controls = controls.map((c, i) => backendControl(ctx, roomIndex || 0, channelIndex || 0, c, i));
  }
  return material;
}

// ---------------------------------------------------------------------------
// References (pins/rules) — dual-valid. Distinct from Resources and messages.
// ---------------------------------------------------------------------------

export function buildReferencesAdapter(ctx, spec = {}) {
  const { roomIndex = 0, channelIndex = 0, count = 3, controls = [] } = spec;
  const references = [];
  const n = Math.min(Math.max(count, 0), 100);
  const kinds = ["message", "resource", "rule", "policy"];
  for (let i = 0; i < n; i += 1) {
    const seed = [ctx.sceneId, "reference", i];
    const kind = kinds[i % kinds.length];
    const target = { verseId: ctx.verseId, roomId: ctx.ids.room(roomIndex), channelId: ctx.ids.channel(roomIndex, channelIndex) };
    if (kind === "resource") target.entityId = ctx.ids.resource(i + 1);
    references.push({
      id: stableUuid(...seed),
      kind,
      label: syntheticReferenceLabel(...seed),
      safeExcerpt: syntheticSafeText(...seed),
      target,
    });
  }
  const refs = {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.REFERENCES,
    verseId: ctx.verseId,
    roomId: ctx.ids.room(roomIndex),
    channelId: ctx.ids.channel(roomIndex, channelIndex),
    references,
  };
  if (controls.length) {
    refs.controls = controls.map((c, i) => backendControl(ctx, roomIndex, channelIndex, c, i));
  }
  return refs;
}

// ---------------------------------------------------------------------------
// Command — DIVERGENT. Frontend single typed action vs backend command list.
// ---------------------------------------------------------------------------

export function buildCommandFrontend(ctx, spec = {}) {
  const { intent = HUB_ACTION_INTENT.OPEN_COMMAND } = spec;
  return {
    version: ADAPTER_VERSION,
    verseId: ctx.verseId,
    action: frontendIntent(ctx, 0, 0, intent),
  };
}

export function buildCommandBackend(ctx, spec = {}) {
  const { commandCount = 3, roomIndex = 0, channelIndex = 0 } = spec;
  const commands = [];
  const templates = [
    { id: "fixture.command.search", label: "Search channels", intent: backendIntent(ctx, roomIndex, channelIndex, BACKEND_ACTION_INTENT.OPEN_CHANNEL) },
    { id: "fixture.command.open", label: "Open Command", intent: backendIntent(ctx, roomIndex, channelIndex, BACKEND_ACTION_INTENT.OPEN_COMMAND) },
    { id: "fixture.command.create", label: "Create channel", intent: backendIntent(ctx, roomIndex, channelIndex, BACKEND_ACTION_INTENT.CREATE_CHANNEL) },
    { id: "fixture.command.members", label: "Open profile", intent: backendIntent(ctx, roomIndex, channelIndex, BACKEND_ACTION_INTENT.OPEN_MEMBER_PROFILE) },
  ];
  const n = Math.min(Math.max(commandCount, 1), templates.length);
  for (let i = 0; i < n; i += 1) commands.push(templates[i]);
  return {
    version: ADAPTER_VERSION,
    kind: HUB_ADAPTER_KIND.COMMAND,
    verseId: ctx.verseId,
    provider: "universal_command",
    commands,
  };
}

// ---------------------------------------------------------------------------
// Typed intents.
// ---------------------------------------------------------------------------

export function frontendIntent(ctx, roomIndex, channelIndex, intent = HUB_ACTION_INTENT.OPEN_CHANNEL) {
  const target = { verseId: ctx.verseId };
  const channelScoped = new Set([
    HUB_ACTION_INTENT.OPEN_CHANNEL,
    HUB_ACTION_INTENT.DOCK_CHANNEL,
    HUB_ACTION_INTENT.SEND_MESSAGE,
    HUB_ACTION_INTENT.MARK_READ,
    HUB_ACTION_INTENT.OPEN_REFERENCE,
    HUB_ACTION_INTENT.REPORT_TARGET,
  ]);
  if (channelScoped.has(intent)) {
    target.roomId = ctx.ids.room(roomIndex);
    target.channelId = ctx.ids.channel(roomIndex, channelIndex);
  }
  if (intent === HUB_ACTION_INTENT.OPEN_PROFILE) target.subaccountId = ctx.ids.subaccount(1);
  if (intent === HUB_ACTION_INTENT.OPEN_RESOURCE) target.resourceId = ctx.ids.resource(1);
  return { intent, target };
}

export function backendIntent(ctx, roomIndex, channelIndex, type = BACKEND_ACTION_INTENT.OPEN_CHANNEL) {
  const target = { verseId: ctx.verseId };
  const channelScoped = new Set([
    BACKEND_ACTION_INTENT.OPEN_CHANNEL,
    BACKEND_ACTION_INTENT.DOCK_CHANNEL,
    BACKEND_ACTION_INTENT.JUMP_MESSAGE,
    BACKEND_ACTION_INTENT.SEND_MESSAGE,
    BACKEND_ACTION_INTENT.MARK_READ,
    BACKEND_ACTION_INTENT.OPEN_REFERENCE,
    BACKEND_ACTION_INTENT.REPORT_CONTENT,
    BACKEND_ACTION_INTENT.PIN_CONTENT,
  ]);
  if (channelScoped.has(type) || type === BACKEND_ACTION_INTENT.CREATE_CHANNEL) {
    target.roomId = ctx.ids.room(roomIndex);
    target.channelId = ctx.ids.channel(roomIndex, channelIndex);
  }
  if (type === BACKEND_ACTION_INTENT.OPEN_MEMBER_PROFILE) target.entityId = ctx.ids.subaccount(1);
  if (type === BACKEND_ACTION_INTENT.OPEN_RESOURCE) target.entityId = ctx.ids.resource(1);
  const intent = { type, target };
  if (type === BACKEND_ACTION_INTENT.OPEN_COMMAND) intent.commandId = "fixture.command.open";
  return intent;
}

// ---------------------------------------------------------------------------
// Control descriptors.
// A control spec: { truth, intent?, reason? } (truth is a frontend truth value).
// ---------------------------------------------------------------------------

export function frontendControl(ctx, roomIndex, channelIndex, spec = {}) {
  const { truth = HUB_CONTROL_TRUTH.REAL, intent = HUB_ACTION_INTENT.OPEN_CHANNEL, reason } = spec;
  const active = truth === HUB_CONTROL_TRUTH.REAL || truth === HUB_CONTROL_TRUTH.RETRY;
  const control = { truth };
  if (active) {
    control.action = frontendIntent(ctx, roomIndex, channelIndex, intent);
  }
  if ([HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE, HUB_CONTROL_TRUTH.DEFERRED, HUB_CONTROL_TRUTH.ERROR].includes(truth)) {
    control.reason = reason || "Fixture: no authoritative effect exists in this phase.";
  }
  return control;
}

export function backendControl(ctx, roomIndex, channelIndex, spec = {}, i = 0) {
  const {
    truth = BACKEND_CONTROL_TRUTH.REAL,
    intent = BACKEND_ACTION_INTENT.OPEN_CHANNEL,
    reason,
    id,
    label,
  } = spec;
  const mapped = CONTROL_TRUTH_LAYER_MAP[truth] || truth; // accept fe or be truth
  const active = mapped === BACKEND_CONTROL_TRUTH.REAL || mapped === BACKEND_CONTROL_TRUTH.RETRY;
  const mappedIntent = ACTION_INTENT_LAYER_MAP[intent] || intent; // accept fe or be intent
  const control = {
    id: id || `fixture.control.${roomIndex}.${channelIndex}.${i}`,
    label: label || "Fixture control",
    truth: mapped,
    action: active ? backendIntent(ctx, roomIndex, channelIndex, mappedIntent) : null,
  };
  if ([BACKEND_CONTROL_TRUTH.UNAVAILABLE, BACKEND_CONTROL_TRUTH.DEFERRED, BACKEND_CONTROL_TRUTH.ERROR].includes(mapped)) {
    control.reason = reason || "Fixture: no authoritative effect exists in this phase.";
  }
  return control;
}

// ---------------------------------------------------------------------------
// Send action + receipt (R4 reservation).
// Frontend createHubSendAction output also validates against the backend request
// schema (dual-valid). Retry reuses the same actionKey/target/reply/attachment.
// ---------------------------------------------------------------------------

export function buildSendAction(ctx, spec = {}) {
  const { roomIndex = 0, channelIndex = 0, body = "Synthetic fixture send body.", reply = false, attach = false, seed = "send" } = spec;
  const s = [ctx.sceneId, seed, roomIndex, channelIndex];
  return createHubSendAction({
    actionKey: stableUuid(...s, "action-key"),
    verseId: ctx.verseId,
    roomId: ctx.ids.room(roomIndex),
    channelId: ctx.ids.channel(roomIndex, channelIndex),
    body,
    replyToMessageId: reply ? stableUuid(...s, "reply") : null,
    attachments: attach
      ? [{
          clientAttachmentId: stableUuid(...s, "attachment"),
          name: "fixture-attachment.png",
          mediaType: "image/png",
        }]
      : [],
  });
}

export function buildSendReceipt(ctx, spec = {}) {
  const { actionKey, status = HUB_SEND_STATUS.SUCCEEDED } = spec;
  const key = actionKey || stableUuid(ctx.sceneId, "receipt-key");
  if (status === HUB_SEND_STATUS.FAILED || status === "failed") {
    return { version: HUB_SEND_CONTRACT_VERSION, actionKey: key, status: "failed", messageId: null, retryable: true };
  }
  const mapped = status === HUB_SEND_STATUS.SUCCEEDED || status === "succeeded" ? "created" : status;
  return {
    version: HUB_SEND_CONTRACT_VERSION,
    actionKey: key,
    status: mapped === "duplicate" ? "duplicate" : "created",
    messageId: stableUuid(ctx.sceneId, "receipt-message"),
    retryable: false,
  };
}
