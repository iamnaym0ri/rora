// Phase 4A-R3B — dependency-free frontend parser for the locked R2 wall
// contract. It rejects unknown/malformed fields and returns a fresh bounded
// presentation object so response objects never flow through by reference.

const LIMITS = Object.freeze({
  CURSOR: 1024,
  ROOMS: 50,
  CHANNELS_PER_ROOM: 100,
  NAME: 120,
  TOPIC: 500,
  KIND: 48,
  LATEST_TEXT: 500,
  DISPLAY_NAME: 96,
  PRESENCE_MEMBERS: 12,
  URL: 2048,
  MEDIA_TYPE: 128,
  RECENT: 3,
});

const READ_POLICIES = new Set(["members", "mod", "owner"]);
const POSTING_STATES = new Set(["enabled", "read_only", "disabled"]);
// PHASE 7.2 §5.3 widened `switchboardReadableChannelSummarySchema` with the
// REASON a composer is read-only, and its own comment reasoned that "a client
// that ignores these two behaves precisely as it did before". THIS PARSER DOES
// NOT IGNORE UNKNOWN KEYS — `exactObject` rejects them — so the widening threw
// `WALL_SUMMARY_CONTRACT_INVALID` on every payload that carried one, the
// transport mapped that to a synthetic 503, and the whole wall rendered
// "temporarily unavailable" with zero channels.
//
// It was invisible to an OWNER, who is never restricted and therefore never
// receives the field, and invisible to every backend suite, because the server
// was correct. Only a MEMBER of a Verse with an owner-write channel could see
// it — which is every Channel Hub instance, since the starter manifest ships
// `start-here`, `announcements` and `rules` as `write_policy: owner`.
const POSTING_RESTRICTIONS = new Set(["channel_policy", "muted", "role_cannot_post"]);
const MEDIA_KINDS = new Set(["image", "video", "audio", "document", "other"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_OFFSET_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

export class WallSummaryContractError extends Error {
  constructor(issue) {
    super("Wall summary response did not match the locked frontend contract");
    this.name = "WallSummaryContractError";
    this.code = "WALL_SUMMARY_CONTRACT_INVALID";
    this.issue = issue;
  }
}

function fail(issue) {
  throw new WallSummaryContractError(issue);
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function exactObject(value, allowed, path) {
  if (!isObject(value)) fail(`${path}:object_required`);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`${path}.${key}:unknown_field`);
  }
  return value;
}

function positiveId(value, path) {
  if (!Number.isSafeInteger(value) || value <= 0) fail(`${path}:positive_id_required`);
  return value;
}

function boundedNumber(value, { min, max }, path) {
  if (!Number.isInteger(value) || value < min || value > max) fail(`${path}:number_out_of_range`);
  return value;
}

function boundedText(value, max, path, { optional = false } = {}) {
  if (value == null && optional) return undefined;
  if (typeof value !== "string" || value.length > max) fail(`${path}:bounded_text_required`);
  return value;
}

function timestamp(value, path) {
  if (typeof value !== "string" || !ISO_OFFSET_RE.test(value) || !Number.isFinite(Date.parse(value))) {
    fail(`${path}:iso_timestamp_required`);
  }
  return value;
}

function boundedId(value, path) {
  if (Number.isSafeInteger(value) && value > 0) return value;
  if (typeof value === "string" && UUID_RE.test(value)) return value.toLowerCase();
  fail(`${path}:bounded_id_required`);
}

function safeUrl(value, path) {
  const text = boundedText(value, LIMITS.URL, path);
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    fail(`${path}:url_required`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") fail(`${path}:http_url_required`);
  return text;
}

function optional(value, mapper) {
  return value == null ? undefined : mapper(value);
}

function parseMember(value, path) {
  const row = exactObject(value, new Set(["subaccountId", "displayName", "avatarUrl"]), path);
  const out = {
    subaccountId: positiveId(row.subaccountId, `${path}.subaccountId`),
    displayName: boundedText(row.displayName, LIMITS.DISPLAY_NAME, `${path}.displayName`),
  };
  // R3B has no sanctioned image-URL presentation owner. Validate an optional
  // R2 value but deliberately do not forward it into Switchboard props.
  if (row.avatarUrl != null) safeUrl(row.avatarUrl, `${path}.avatarUrl`);
  return out;
}

function parseLatest(value, path) {
  const row = exactObject(value, new Set(["messageId", "createdAt", "safeText", "author"]), path);
  const out = {
    messageId: boundedId(row.messageId, `${path}.messageId`),
    createdAt: timestamp(row.createdAt, `${path}.createdAt`),
  };
  const safeText = optional(row.safeText, (entry) => boundedText(entry, LIMITS.LATEST_TEXT, `${path}.safeText`));
  if (safeText !== undefined) out.safeText = safeText;
  const author = optional(row.author, (entry) => parseMember(entry, `${path}.author`));
  if (author !== undefined) out.author = author;
  return out;
}

function parsePresence(value, path) {
  const row = exactObject(value, new Set(["activeCount", "members", "expiresAt"]), path);
  const out = {
    activeCount: boundedNumber(row.activeCount, { min: 0, max: 100_000 }, `${path}.activeCount`),
  };
  if (row.members != null) {
    if (!Array.isArray(row.members) || row.members.length > LIMITS.PRESENCE_MEMBERS) {
      fail(`${path}.members:bounded_array_required`);
    }
    out.members = row.members.map((member, index) => parseMember(member, `${path}.members[${index}]`));
  }
  if (row.expiresAt != null) out.expiresAt = timestamp(row.expiresAt, `${path}.expiresAt`);
  return out;
}

function parseMedia(value, path) {
  const row = exactObject(value, new Set(["kind", "resourceId", "safePreviewUrl", "mediaType"]), path);
  if (!MEDIA_KINDS.has(row.kind)) fail(`${path}.kind:invalid_media_kind`);
  const out = {
    kind: row.kind,
    resourceId: boundedId(row.resourceId, `${path}.resourceId`),
  };
  // The accepted node currently renders only a media-kind label. R4/R5 own
  // preview URL lifecycle, so an R2 URL is validated then omitted here.
  if (row.safePreviewUrl != null) safeUrl(row.safePreviewUrl, `${path}.safePreviewUrl`);
  if (row.mediaType != null) out.mediaType = boundedText(row.mediaType, LIMITS.MEDIA_TYPE, `${path}.mediaType`);
  return out;
}

function parseChannel(value, path, expectedRoomId) {
  if (!isObject(value)) fail(`${path}:object_required`);
  if (value.access === "locked") {
    const row = exactObject(value, new Set(["access", "id", "roomId"]), path);
    const roomId = positiveId(row.roomId, `${path}.roomId`);
    if (roomId !== expectedRoomId) fail(`${path}.roomId:room_mismatch`);
    return {
      access: "locked",
      id: positiveId(row.id, `${path}.id`),
      roomId,
    };
  }
  const row = exactObject(value, new Set([
    "access", "id", "roomId", "slug", "name", "kind", "topic",
    "readPolicy", "postingState", "postingRestriction", "postingRestrictedUntil",
    "latest", "recent", "unreadCount", "presence",
    "mediaPreview", "activityAt",
  ]), path);
  if (row.access !== "readable") fail(`${path}.access:invalid_access`);
  const roomId = positiveId(row.roomId, `${path}.roomId`);
  if (roomId !== expectedRoomId) fail(`${path}.roomId:room_mismatch`);
  if (!READ_POLICIES.has(row.readPolicy)) fail(`${path}.readPolicy:invalid_policy`);
  if (!POSTING_STATES.has(row.postingState)) fail(`${path}.postingState:invalid_posting_state`);
  const out = {
    access: "readable",
    id: positiveId(row.id, `${path}.id`),
    roomId,
    slug: boundedText(row.slug, LIMITS.NAME, `${path}.slug`),
    name: boundedText(row.name, LIMITS.NAME, `${path}.name`),
    kind: boundedText(row.kind, LIMITS.KIND, `${path}.kind`),
    readPolicy: row.readPolicy,
    postingState: row.postingState,
  };
  // Both are optional by the server's design: a restriction only exists when
  // `postingState` is `read_only`, and the expiry only when it lifts by itself.
  // They are carried through rather than dropped because
  // `switchboardViewModel.postingRestrictionLabel` already reads them — until
  // now it never received one.
  if (row.postingRestriction != null) {
    if (!POSTING_RESTRICTIONS.has(row.postingRestriction)) {
      fail(`${path}.postingRestriction:invalid_posting_restriction`);
    }
    out.postingRestriction = row.postingRestriction;
  }
  if (row.postingRestrictedUntil != null) {
    out.postingRestrictedUntil = timestamp(row.postingRestrictedUntil, `${path}.postingRestrictedUntil`);
  }
  if (row.topic != null) out.topic = boundedText(row.topic, LIMITS.TOPIC, `${path}.topic`);
  if (row.latest != null) out.latest = parseLatest(row.latest, `${path}.latest`);
  if (row.recent != null) {
    if (!Array.isArray(row.recent) || row.recent.length > LIMITS.RECENT) {
      fail(`${path}.recent:bounded_array_required`);
    }
    out.recent = row.recent.map((entry, index) => parseLatest(entry, `${path}.recent[${index}]`));
  }
  if (row.unreadCount != null) {
    out.unreadCount = boundedNumber(row.unreadCount, { min: 0, max: 1_000_000 }, `${path}.unreadCount`);
  }
  if (row.presence != null) out.presence = parsePresence(row.presence, `${path}.presence`);
  if (row.mediaPreview != null) out.mediaPreview = parseMedia(row.mediaPreview, `${path}.mediaPreview`);
  if (row.activityAt != null) out.activityAt = timestamp(row.activityAt, `${path}.activityAt`);
  return out;
}

function parseCursor(value, path) {
  if (value === null) return null;
  return boundedText(value, LIMITS.CURSOR, path);
}

export function parseWallSummaryPayload(input, { verseId } = {}) {
  const root = exactObject(
    input,
    new Set(["version", "kind", "verseId", "generatedAt", "cursor", "nextCursor", "rooms"]),
    "wall",
  );
  if (root.version !== 1) fail("wall.version:unsupported");
  if (root.kind !== "wall") fail("wall.kind:invalid");
  const parsedVerseId = positiveId(root.verseId, "wall.verseId");
  if (verseId != null && parsedVerseId !== positiveId(verseId, "scope.verseId")) {
    fail("wall.verseId:scope_mismatch");
  }
  if (!Array.isArray(root.rooms) || root.rooms.length > LIMITS.ROOMS) {
    fail("wall.rooms:bounded_array_required");
  }

  const roomIds = new Set();
  const channelIds = new Set();
  const rooms = root.rooms.map((value, roomIndex) => {
    const path = `wall.rooms[${roomIndex}]`;
    const room = exactObject(value, new Set(["id", "name", "channels"]), path);
    const roomId = positiveId(room.id, `${path}.id`);
    if (roomIds.has(roomId)) fail(`${path}.id:duplicate`);
    roomIds.add(roomId);
    if (!Array.isArray(room.channels) || room.channels.length > LIMITS.CHANNELS_PER_ROOM) {
      fail(`${path}.channels:bounded_array_required`);
    }
    const channels = room.channels.map((channel, channelIndex) => {
      const parsed = parseChannel(channel, `${path}.channels[${channelIndex}]`, roomId);
      if (channelIds.has(parsed.id)) fail(`${path}.channels[${channelIndex}].id:duplicate`);
      channelIds.add(parsed.id);
      return parsed;
    });
    return {
      id: roomId,
      name: boundedText(room.name, LIMITS.NAME, `${path}.name`),
      channels,
    };
  });

  const out = {
    version: 1,
    kind: "wall",
    verseId: parsedVerseId,
    generatedAt: timestamp(root.generatedAt, "wall.generatedAt"),
    rooms,
  };
  if (root.cursor !== undefined) out.cursor = parseCursor(root.cursor, "wall.cursor");
  if (root.nextCursor !== undefined) out.nextCursor = parseCursor(root.nextCursor, "wall.nextCursor");
  return out;
}
