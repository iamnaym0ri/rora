const LIMITS = Object.freeze({
  ACTIVITY: 16,
  ATTACHMENTS: 4,
  PRESENCE_MEMBERS: 12,
  NAME: 120,
  KIND: 48,
  TOPIC: 500,
  SAFE_TEXT: 2_000,
  DISPLAY_NAME: 96,
  MESSAGE_ID: 128,
  ATTACHMENT_NAME: 240,
  MIME_TYPE: 128,
  UNREAD: 1_000_000,
});

const ISO_OFFSET_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const READ_POLICIES = new Set(["members", "mod", "owner"]);
const POSTING_STATES = new Set(["enabled", "read_only"]);
const MEDIA_CLASSES = new Set(["image", "document"]);

export class DockContractError extends Error {
  constructor(issue) {
    super("Live dock response did not match the locked frontend contract");
    this.name = "DockContractError";
    this.code = "DOCK_CONTRACT_INVALID";
    this.issue = issue;
  }
}

function fail(issue) {
  throw new DockContractError(issue);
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

function integer(value, min, max, path) {
  if (!Number.isInteger(value) || value < min || value > max) fail(`${path}:integer_out_of_range`);
  return value;
}

function text(value, max, path) {
  if (typeof value !== "string" || value.length < 1 || value.length > max) {
    fail(`${path}:bounded_text_required`);
  }
  return value;
}

function timestamp(value, path) {
  if (
    typeof value !== "string"
    || !ISO_OFFSET_RE.test(value)
    || !Number.isFinite(Date.parse(value))
  ) fail(`${path}:iso_timestamp_required`);
  return value;
}

function parseMember(value, path) {
  const row = exactObject(value, new Set(["subaccountId", "displayName"]), path);
  return {
    subaccountId: positiveId(row.subaccountId, `${path}.subaccountId`),
    displayName: text(row.displayName, LIMITS.DISPLAY_NAME, `${path}.displayName`),
  };
}

function parseAttachment(value, path) {
  const row = exactObject(
    value,
    new Set(["id", "name", "mediaClass", "mimeType", "sizeBytes", "access"]),
    path,
  );
  if (typeof row.id !== "string" || !UUID_RE.test(row.id)) fail(`${path}.id:uuid_required`);
  if (!MEDIA_CLASSES.has(row.mediaClass)) fail(`${path}.mediaClass:invalid`);
  const access = exactObject(row.access, new Set(["available"]), `${path}.access`);
  if (access.available !== true) fail(`${path}.access.available:must_be_true`);
  return {
    id: row.id.toLowerCase(),
    name: text(row.name, LIMITS.ATTACHMENT_NAME, `${path}.name`),
    mediaClass: row.mediaClass,
    mimeType: text(row.mimeType, LIMITS.MIME_TYPE, `${path}.mimeType`),
    sizeBytes: integer(row.sizeBytes, 0, 250_000_000, `${path}.sizeBytes`),
    access: { available: true },
  };
}

function parseActivity(value, path) {
  if (!isObject(value)) fail(`${path}:object_required`);
  const state = value.state;
  if (state === "removed") {
    const row = exactObject(value, new Set(["messageId", "createdAt", "state"]), path);
    return {
      messageId: text(row.messageId, LIMITS.MESSAGE_ID, `${path}.messageId`),
      createdAt: timestamp(row.createdAt, `${path}.createdAt`),
      state: "removed",
    };
  }
  if (state !== "visible") fail(`${path}.state:invalid`);
  const row = exactObject(
    value,
    new Set(["messageId", "createdAt", "state", "safeText", "author", "attachments"]),
    path,
  );
  const out = {
    messageId: text(row.messageId, LIMITS.MESSAGE_ID, `${path}.messageId`),
    createdAt: timestamp(row.createdAt, `${path}.createdAt`),
    state: "visible",
  };
  if (row.safeText != null) out.safeText = text(row.safeText, LIMITS.SAFE_TEXT, `${path}.safeText`);
  if (row.author != null) out.author = parseMember(row.author, `${path}.author`);
  if (row.attachments != null) {
    if (!Array.isArray(row.attachments) || row.attachments.length > LIMITS.ATTACHMENTS) {
      fail(`${path}.attachments:bounded_array_required`);
    }
    out.attachments = row.attachments.map(
      (attachment, index) => parseAttachment(attachment, `${path}.attachments[${index}]`),
    );
  }
  return out;
}

function parsePresence(value, path) {
  const row = exactObject(value, new Set(["activeCount", "members", "expiresAt"]), path);
  const out = {
    activeCount: integer(row.activeCount, 0, 100_000, `${path}.activeCount`),
  };
  if (row.members != null) {
    if (!Array.isArray(row.members) || row.members.length > LIMITS.PRESENCE_MEMBERS) {
      fail(`${path}.members:bounded_array_required`);
    }
    out.members = row.members.map(
      (member, index) => parseMember(member, `${path}.members[${index}]`),
    );
  }
  if (row.expiresAt != null) out.expiresAt = timestamp(row.expiresAt, `${path}.expiresAt`);
  return out;
}

export function parseDockProjection(input, expected = {}) {
  const root = exactObject(
    input,
    new Set([
      "version", "kind", "verseId", "roomId", "channelId", "generatedAt",
      "channel", "unreadCount", "presence", "activity",
    ]),
    "dock",
  );
  if (root.version !== 1) fail("dock.version:unsupported");
  if (root.kind !== "dock") fail("dock.kind:invalid");
  const verseId = positiveId(root.verseId, "dock.verseId");
  const roomId = positiveId(root.roomId, "dock.roomId");
  const channelId = positiveId(root.channelId, "dock.channelId");
  if (expected.verseId != null && verseId !== positiveId(expected.verseId, "scope.verseId")) {
    fail("dock.verseId:scope_mismatch");
  }
  if (expected.roomId != null && roomId !== positiveId(expected.roomId, "scope.roomId")) {
    fail("dock.roomId:scope_mismatch");
  }
  if (
    expected.channelId != null
    && channelId !== positiveId(expected.channelId, "scope.channelId")
  ) fail("dock.channelId:scope_mismatch");

  const channel = exactObject(
    root.channel,
    new Set(["name", "kind", "topic", "readPolicy", "postingState"]),
    "dock.channel",
  );
  if (!READ_POLICIES.has(channel.readPolicy)) fail("dock.channel.readPolicy:invalid");
  if (!POSTING_STATES.has(channel.postingState)) fail("dock.channel.postingState:invalid");
  if (!Array.isArray(root.activity) || root.activity.length > LIMITS.ACTIVITY) {
    fail("dock.activity:bounded_array_required");
  }
  const out = {
    version: 1,
    kind: "dock",
    verseId,
    roomId,
    channelId,
    generatedAt: timestamp(root.generatedAt, "dock.generatedAt"),
    channel: {
      name: text(channel.name, LIMITS.NAME, "dock.channel.name"),
      kind: text(channel.kind, LIMITS.KIND, "dock.channel.kind"),
      readPolicy: channel.readPolicy,
      postingState: channel.postingState,
    },
    unreadCount: integer(root.unreadCount, 0, LIMITS.UNREAD, "dock.unreadCount"),
    presence: parsePresence(root.presence, "dock.presence"),
    activity: root.activity.map((row, index) => parseActivity(row, `dock.activity[${index}]`)),
  };
  if (channel.topic != null) out.channel.topic = text(channel.topic, LIMITS.TOPIC, "dock.channel.topic");
  return out;
}

export const __test = Object.freeze({ LIMITS });
