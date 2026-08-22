import { z } from "zod";

// Phase 4A-R1A handoff schemas. These validate bounded presentation data and
// typed intents; they never grant permission or replace an authoritative
// Channel Hub/Resource/Command service check.

export const SWITCHBOARD_ADAPTER_VERSION = 1;

export const SWITCHBOARD_ADAPTER_KIND = Object.freeze({
  WALL: "wall",
  STAGE: "stage",
  PEOPLE: "people",
  PRESENCE: "presence",
  MATERIAL: "material",
  REFERENCES: "references",
  COMMAND: "command",
});

export const SWITCHBOARD_CONTROL_TRUTH = Object.freeze({
  REAL: "real",
  PERMISSION_HIDDEN: "permission_hidden",
  UNAVAILABLE: "unavailable",
  DEFERRED: "deferred",
  RETRY: "retry",
  ERROR: "error",
});

export const SWITCHBOARD_ACTION_INTENT = Object.freeze({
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

const positiveId = z.number().int().positive().safe();
const boundedId = z.union([positiveId, z.string().uuid()]);
const boundedText = (max) => z.string().max(max);
const optionalSafeUrl = z.string().url().max(2048).refine((value) => {
  const protocol = new URL(value).protocol;
  return protocol === "https:" || protocol === "http:";
}, "Only HTTP(S) presentation URLs are allowed");
const isoTimestamp = z.string().datetime({ offset: true });

const memberMiniSchema = z.object({
  subaccountId: positiveId,
  displayName: boundedText(96),
  avatarUrl: optionalSafeUrl.nullable().optional(),
}).strict();

const actionTargetSchema = z.object({
  verseId: positiveId,
  roomId: positiveId.optional(),
  channelId: positiveId.optional(),
  entityId: boundedId.optional(),
}).strict();

export const switchboardActionIntentSchema = z.object({
  type: z.enum(Object.values(SWITCHBOARD_ACTION_INTENT)),
  target: actionTargetSchema,
  commandId: boundedText(160).optional(),
}).strict().superRefine((value, ctx) => {
  const channelScoped = new Set([
    SWITCHBOARD_ACTION_INTENT.OPEN_CHANNEL,
    SWITCHBOARD_ACTION_INTENT.DOCK_CHANNEL,
    SWITCHBOARD_ACTION_INTENT.JUMP_MESSAGE,
    SWITCHBOARD_ACTION_INTENT.SEND_MESSAGE,
    SWITCHBOARD_ACTION_INTENT.MARK_READ,
    SWITCHBOARD_ACTION_INTENT.OPEN_REFERENCE,
    SWITCHBOARD_ACTION_INTENT.REPORT_CONTENT,
    SWITCHBOARD_ACTION_INTENT.PIN_CONTENT,
  ]);
  if (channelScoped.has(value.type) && (!value.target.roomId || !value.target.channelId)) {
    ctx.addIssue({ code: "custom", message: "Channel-scoped intent requires roomId and channelId" });
  }
  if (value.type === SWITCHBOARD_ACTION_INTENT.OPEN_COMMAND && !value.commandId) {
    ctx.addIssue({ code: "custom", message: "Command intent requires commandId" });
  }
});

export const switchboardControlSchema = z.object({
  id: boundedText(120),
  label: boundedText(160),
  truth: z.enum(Object.values(SWITCHBOARD_CONTROL_TRUTH)),
  reason: boundedText(240).optional(),
  action: switchboardActionIntentSchema.nullable(),
}).strict().superRefine((value, ctx) => {
  const actionable = value.truth === SWITCHBOARD_CONTROL_TRUTH.REAL
    || value.truth === SWITCHBOARD_CONTROL_TRUTH.RETRY;
  if (actionable && value.action == null) {
    ctx.addIssue({ code: "custom", message: "Actionable control requires a typed intent" });
  }
  if (!actionable && value.action != null) {
    ctx.addIssue({ code: "custom", message: "Non-actionable control cannot carry an effect" });
  }
  if (
    [
      SWITCHBOARD_CONTROL_TRUTH.UNAVAILABLE,
      SWITCHBOARD_CONTROL_TRUTH.DEFERRED,
      SWITCHBOARD_CONTROL_TRUTH.ERROR,
    ].includes(value.truth)
    && !value.reason
  ) {
    ctx.addIssue({ code: "custom", message: "Unavailable/deferred/error control requires a reason" });
  }
});

const safeLatestMessageSchema = z.object({
  messageId: boundedId,
  createdAt: isoTimestamp,
  safeText: boundedText(500).optional(),
  author: memberMiniSchema.optional(),
}).strict();

const boundedPresenceSchema = z.object({
  activeCount: z.number().int().min(0).max(100_000),
  members: z.array(memberMiniSchema).max(12).optional(),
  expiresAt: isoTimestamp.optional(),
}).strict();

const safeMediaPreviewSchema = z.object({
  kind: z.enum(["image", "video", "audio", "document", "other"]),
  resourceId: boundedId,
  safePreviewUrl: optionalSafeUrl.optional(),
  mediaType: boundedText(128).optional(),
}).strict();

export const switchboardReadableChannelSummarySchema = z.object({
  access: z.literal("readable"),
  id: positiveId,
  roomId: positiveId,
  slug: boundedText(120),
  name: boundedText(120),
  kind: boundedText(48),
  topic: boundedText(500).optional(),
  readPolicy: z.enum(["members", "mod", "owner"]),
  postingState: z.enum(["enabled", "read_only", "disabled"]),
  // PHASE 7.2 §5.3 — ADDITIVE, AND OPTIONAL BY DESIGN.
  //
  // 7.1 §F2 stopped exactly here: this object is `.strict()`, so a reason field
  // could not be added without widening the contract on purpose. This is that
  // widening, done additively — `postingState` is unchanged and still the field
  // every existing reader gates on, so a client that ignores these two behaves
  // precisely as it did before.
  //
  // `.optional()` is not laziness. A restriction only EXISTS when
  // `postingState` is `read_only`, and an enabled composer carrying
  // `restriction: null` would invite a reader to branch on a field that is
  // always null on the happy path.
  postingRestriction: z.enum(["channel_policy", "muted", "role_cannot_post"]).optional(),
  // Present only for a restriction that EXPIRES. Its absence on a `muted`
  // summary means the expiry could not be read, not that the mute is permanent.
  postingRestrictedUntil: isoTimestamp.optional(),
  latest: safeLatestMessageSchema.optional(),
  // Bounded newest-last activity stream shown inline on the wall node card
  // (the R7 live-dock replacement). Same safe shape as `latest`: a moderated /
  // restricted entry degrades to the authorless, content-free tombstone.
  recent: z.array(safeLatestMessageSchema).max(3).optional(),
  unreadCount: z.number().int().min(0).max(1_000_000).optional(),
  presence: boundedPresenceSchema.optional(),
  mediaPreview: safeMediaPreviewSchema.optional(),
  activityAt: isoTimestamp.optional(),
}).strict();

// Deliberately content-free. Product should normally omit denied channels;
// this shape exists only for an explicitly authorized locked placeholder.
export const switchboardLockedChannelSummarySchema = z.object({
  access: z.literal("locked"),
  id: positiveId,
  roomId: positiveId,
}).strict();

export const switchboardWallSummarySchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.WALL),
  verseId: positiveId,
  generatedAt: isoTimestamp,
  cursor: boundedText(1024).nullable().optional(),
  nextCursor: boundedText(1024).nullable().optional(),
  rooms: z.array(z.object({
    id: positiveId,
    name: boundedText(120),
    channels: z.array(z.union([
      switchboardReadableChannelSummarySchema,
      switchboardLockedChannelSummarySchema,
    ])).max(100),
  }).strict()).max(50),
}).strict();

const stageMessageSchema = z.object({
  id: boundedId,
  roomId: positiveId,
  channelId: positiveId,
  createdAt: isoTimestamp,
  safeText: boundedText(2000).optional(),
  author: memberMiniSchema.optional(),
  attachment: safeMediaPreviewSchema.optional(),
}).strict();

export const switchboardStageAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.STAGE),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  messages: z.array(stageMessageSchema).max(100),
  controls: z.array(switchboardControlSchema).max(24),
  nextCursor: boundedText(1024).nullable().optional(),
}).strict();

const membershipMiniSchema = memberMiniSchema.extend({
  role: z.enum(["owner", "moderator", "member"]),
}).strict();

export const switchboardPeopleAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.PEOPLE),
  verseId: positiveId,
  membership: z.object({
    count: z.number().int().min(0).max(1_000_000),
    members: z.array(membershipMiniSchema).max(100),
  }).strict(),
  activePresence: boundedPresenceSchema.optional(),
  controls: z.array(switchboardControlSchema).max(24).optional(),
}).strict();

export const switchboardPresenceAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.PRESENCE),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  source: z.literal("chat_active"),
  presence: boundedPresenceSchema,
}).strict();

const materialItemSchema = z.object({
  resourceId: boundedId,
  kind: boundedText(64),
  title: boundedText(200),
  safePreviewUrl: optionalSafeUrl.optional(),
  mediaType: boundedText(128).optional(),
}).strict();

export const switchboardMaterialAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.MATERIAL),
  verseId: positiveId,
  roomId: positiveId.optional(),
  channelId: positiveId.optional(),
  resources: z.array(materialItemSchema).max(100),
  controls: z.array(switchboardControlSchema).max(24).optional(),
  nextCursor: boundedText(1024).nullable().optional(),
}).strict();

const referenceItemSchema = z.object({
  id: boundedId,
  kind: z.enum(["message", "resource", "rule", "policy"]),
  label: boundedText(200),
  safeExcerpt: boundedText(500).optional(),
  target: actionTargetSchema,
}).strict();

export const switchboardReferencesAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.REFERENCES),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  references: z.array(referenceItemSchema).max(100),
  controls: z.array(switchboardControlSchema).max(24).optional(),
}).strict();

export const switchboardCommandAdapterSchema = z.object({
  version: z.literal(SWITCHBOARD_ADAPTER_VERSION),
  kind: z.literal(SWITCHBOARD_ADAPTER_KIND.COMMAND),
  verseId: positiveId,
  provider: z.literal("universal_command"),
  commands: z.array(z.object({
    id: boundedText(160),
    label: boundedText(160),
    intent: switchboardActionIntentSchema,
  }).strict()).max(100),
}).strict();

export const switchboardAdapterSchema = z.discriminatedUnion("kind", [
  switchboardWallSummarySchema,
  switchboardStageAdapterSchema,
  switchboardPeopleAdapterSchema,
  switchboardPresenceAdapterSchema,
  switchboardMaterialAdapterSchema,
  switchboardReferencesAdapterSchema,
  switchboardCommandAdapterSchema,
]);

export function parseSwitchboardAdapter(input) {
  return switchboardAdapterSchema.parse(input);
}
