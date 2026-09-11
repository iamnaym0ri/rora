import { z } from "zod";

import { PROFILE_MEDIA_RENDITIONS } from "../profile/profileMedia.js";

export const CHANNEL_HUB_CONTEXT_VERSION = 1;

const positiveId = z.number().int().positive().safe();
const uuid = z.string().uuid();
const isoTimestamp = z.string().datetime({ offset: true });
const boundedText = (max) => z.string().min(1).max(max);

// New avatar writes are Resource identities plus the same-origin authenticated
// gate. A historical subaccount snapshot may instead carry the same bounded
// mediaRef/https descriptor accepted by the individual profile surface.
const renditionGatePath = z.string().max(512).regex(
  /^\/verses\/\d+\/resources\/[0-9a-f-]{36}\/renditions\/[A-Za-z0-9._-]{1,64}$/,
  "A roster avatar source must be the authenticated rendition gate path",
);

const focalPoint = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
}).strict();

const rosterAvatarSchema = z.object({
  resourceId: uuid,
  renditionKey: z.literal(PROFILE_MEDIA_RENDITIONS.AVATAR),
  src: renditionGatePath,
  focalPoint: focalPoint.optional(),
}).strict().or(z.object({
  mediaRef: z.string().regex(/^[0-9a-f]{16}$/),
  rendition: z.literal(PROFILE_MEDIA_RENDITIONS.AVATAR),
  src: z.string().max(2048).refine((value) => {
    if (value.startsWith("/") && !value.startsWith("//")) return !/[\s"'\\]/.test(value);
    try {
      const parsed = new URL(value);
      return parsed.protocol === "https:" && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }, "A historical roster avatar source must be a safe HTTPS or same-origin path"),
  focalPoint: focalPoint.optional(),
}).strict());

const profileIntentSchema = z.object({
  intent: z.literal("open_profile"),
  target: z.object({
    verseId: positiveId,
    subaccountId: positiveId,
  }).strict(),
}).strict();

const resourceIntentSchema = z.object({
  intent: z.literal("open_resource"),
  target: z.object({
    verseId: positiveId,
    resourceId: uuid,
  }).strict(),
}).strict();

const referenceIntentSchema = z.object({
  intent: z.literal("open_reference"),
  target: z.object({
    verseId: positiveId,
    roomId: positiveId,
    channelId: positiveId,
    referenceId: z.union([positiveId, uuid]),
    messageId: uuid.optional(),
  }).strict(),
}).strict();

export const channelHubPeopleContextSchema = z.object({
  version: z.literal(CHANNEL_HUB_CONTEXT_VERSION),
  kind: z.literal("people"),
  verseId: positiveId,
  generatedAt: isoTimestamp,
  presenceWindowSeconds: z.number().int().min(10).max(300),
  membershipCount: z.number().int().min(0).max(1_000_000),
  activePresence: z.object({
    count: z.number().int().min(0).max(1_000_000),
    expiresAt: isoTimestamp.optional(),
  }).strict(),
  members: z.array(z.object({
    subaccountId: positiveId,
    displayName: boundedText(96).optional(),
    avatarAvailable: z.boolean(),
    // Present only when `avatarAvailable` is true and the stored value maps to
    // either the authenticated Resource gate or the bounded historical lane.
    avatar: rosterAvatarSchema.optional(),
    role: z.enum(["owner", "moderator", "member"]),
    membershipState: z.literal("active"),
    isSelf: z.boolean(),
    presence: z.object({
      state: z.enum(["active", "offline"]),
      expiresAt: isoTimestamp.optional(),
    }).strict(),
    profileAvailability: z.enum(["available", "narrow"]),
    profileIntent: profileIntentSchema,
  }).strict()).max(50),
  nextCursor: z.string().max(1024).nullable(),
}).strict();

export const channelHubMaterialContextSchema = z.object({
  version: z.literal(CHANNEL_HUB_CONTEXT_VERSION),
  kind: z.literal("material"),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  generatedAt: isoTimestamp,
  resources: z.array(z.object({
    resourceId: uuid,
    kind: z.enum(["link", "text", "file", "image", "pdf"]),
    title: boundedText(200),
    summary: boundedText(500).optional(),
    mediaType: boundedText(128).optional(),
    placement: z.object({
      scope: z.enum(["verse", "channel"]),
      channelId: positiveId.optional(),
    }).strict(),
    visibility: z.enum(["public", "members", "owner_only"]),
    access: z.object({
      owner: z.literal("resource_core"),
      available: z.literal(true),
      requiresDeliberateOpen: z.literal(true),
      fileAccess: z.enum(["not_file", "public", "signed_private"]),
    }).strict(),
    openIntent: resourceIntentSchema,
  }).strict()).max(50),
  nextCursor: z.string().max(1024).nullable(),
}).strict();

export const channelHubReferenceContextSchema = z.object({
  version: z.literal(CHANNEL_HUB_CONTEXT_VERSION),
  kind: z.literal("references"),
  verseId: positiveId,
  roomId: positiveId,
  channelId: positiveId,
  generatedAt: isoTimestamp,
  references: z.array(z.object({
    id: z.union([positiveId, uuid]),
    kind: z.enum(["message", "note", "rule"]),
    state: z.enum(["available", "restricted"]),
    label: boundedText(200),
    safeExcerpt: boundedText(500).optional(),
    pinnedAt: isoTimestamp,
    openIntent: referenceIntentSchema,
  }).strict()).max(50),
  nextCursor: z.string().max(1024).nullable(),
}).strict();

export function parseChannelHubContextProjection(value) {
  if (value?.kind === "people") return channelHubPeopleContextSchema.parse(value);
  if (value?.kind === "material") return channelHubMaterialContextSchema.parse(value);
  if (value?.kind === "references") return channelHubReferenceContextSchema.parse(value);
  throw new TypeError(`Unknown Channel Hub context projection: ${String(value?.kind)}`);
}
