import { z } from "zod";
import { CHANNEL_HUB_DOCK_LIMITS } from "./dockLimits.js";

export const CHANNEL_HUB_DOCK_VERSION = 1;

const positiveId = z.number().int().positive().safe();
const isoTimestamp = z.string().datetime({ offset: true });
const boundedText = (max) => z.string().min(1).max(max);

const memberMiniSchema = z.object({
  subaccountId: positiveId,
  displayName: boundedText(96),
}).strict();

const attachmentSchema = z.object({
  id: z.string().uuid(),
  name: boundedText(240),
  mediaClass: z.enum(["image", "document"]),
  mimeType: boundedText(128),
  sizeBytes: z.number().int().min(0).max(250_000_000),
  access: z.object({
    available: z.literal(true),
  }).strict(),
}).strict();

const visibleActivitySchema = z.object({
  messageId: boundedText(128),
  createdAt: isoTimestamp,
  state: z.literal("visible"),
  safeText: boundedText(2_000).optional(),
  author: memberMiniSchema.optional(),
  attachments: z.array(attachmentSchema)
    .max(CHANNEL_HUB_DOCK_LIMITS.MAX_ATTACHMENTS_PER_MESSAGE)
    .optional(),
}).strict();

const removedActivitySchema = z.object({
  messageId: boundedText(128),
  createdAt: isoTimestamp,
  state: z.literal("removed"),
}).strict();

export const channelHubDockProjectionSchema = z.object({
  version: z.literal(CHANNEL_HUB_DOCK_VERSION),
  kind: z.literal("dock"),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  generatedAt: isoTimestamp,
  channel: z.object({
    name: boundedText(120),
    kind: boundedText(48),
    topic: boundedText(500).optional(),
    readPolicy: z.enum(["members", "mod", "owner"]),
    postingState: z.enum(["enabled", "read_only"]),
    // PHASE 7.2 §5.3 — the same additive pair as the wall contract. The dock is
    // the surface a member is looking at WHILE the composer is disabled, so if
    // either of the two had to name the restriction it is this one.
    postingRestriction: z.enum(["channel_policy", "muted", "role_cannot_post"]).optional(),
    postingRestrictedUntil: isoTimestamp.optional(),
  }).strict(),
  unreadCount: z.number().int().min(0).max(CHANNEL_HUB_DOCK_LIMITS.MAX_UNREAD_COUNT),
  presence: z.object({
    activeCount: z.number().int().min(0).max(100_000),
    members: z.array(memberMiniSchema).max(CHANNEL_HUB_DOCK_LIMITS.MAX_MEMBER_MINIS).optional(),
    expiresAt: isoTimestamp.optional(),
  }).strict(),
  activity: z.array(z.discriminatedUnion("state", [
    visibleActivitySchema,
    removedActivitySchema,
  ])).max(CHANNEL_HUB_DOCK_LIMITS.ACTIVITY_ROWS),
}).strict();
