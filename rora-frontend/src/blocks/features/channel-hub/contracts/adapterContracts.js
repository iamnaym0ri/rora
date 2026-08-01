// Presentation-facing adapter contracts for R1B/R2. These shapes carry safe
// data and typed intents only; capability decisions remain server-owned.

export const HUB_ADAPTER_VERSION = 1;

export const HUB_ADAPTER_KIND = Object.freeze({
  WALL: "wall",
  STAGE: "stage",
  PEOPLE: "people",
  PRESENCE: "presence",
  MATERIAL: "material",
  REFERENCES: "references",
  COMMAND: "command",
});

export const HUB_ACTION_INTENT = Object.freeze({
  OPEN_FLOOR: "open_floor",
  OPEN_CHANNEL: "open_channel",
  DOCK_CHANNEL: "dock_channel",
  SEND_MESSAGE: "send_message",
  MARK_READ: "mark_read",
  OPEN_PROFILE: "open_profile",
  OPEN_RESOURCE: "open_resource",
  OPEN_REFERENCE: "open_reference",
  OPEN_COMMAND: "open_command",
  REPORT_TARGET: "report_target",
});

export const HUB_CONTROL_TRUTH = Object.freeze({
  REAL: "real",
  PERMISSION_HIDDEN: "permission_hidden",
  HONESTLY_UNAVAILABLE: "honestly_unavailable",
  DEFERRED: "deferred",
  RETRY: "retry",
  ERROR: "error",
});

export const HUB_MEMBER_ROLE = Object.freeze(["owner", "moderator", "member"]);
export const HUB_MEMBERSHIP_STATE = Object.freeze(["active", "inactive"]);
export const HUB_PRESENCE_STATE = Object.freeze(["active", "recent", "offline", "unknown"]);

const MAX_STRING = 8192;
const MAX_ARRAY = 500;
const MAX_DEPTH = 8;
const BANNED_AUTHORITY_KEYS = new Set([
  "canread",
  "canwrite",
  "canmanage",
  "permissions",
  "capabilities",
  "grants",
  "runtimeflags",
  "policydetails",
  "rawurl",
  "storagepath",
  "servicerole",
  "token",
  "secret",
  "fixtureonly",
  "responsive",
  "presentation",
]);
const LOCKED_CONTENT_KEYS = new Set([
  "name",
  "slug",
  "topic",
  "latest",
  "recent",
  "author",
  "members",
  "presence",
  "mediaPreview",
  "resources",
  "references",
  "unreadCount",
]);

function positiveId(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

function resourceId(value) {
  return positiveId(value)
    || (typeof value === "string"
      && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}

function inspectBoundedValue(value, path, depth, issues) {
  if (depth > MAX_DEPTH) {
    issues.push(`${path}:depth_exceeded`);
    return;
  }
  if (typeof value === "string") {
    if (value.length > MAX_STRING) issues.push(`${path}:string_unbounded`);
    return;
  }
  if (value == null || typeof value === "number" || typeof value === "boolean") return;
  if (Array.isArray(value)) {
    if (value.length > MAX_ARRAY) issues.push(`${path}:array_unbounded`);
    value.slice(0, MAX_ARRAY).forEach((entry, index) => {
      inspectBoundedValue(entry, `${path}[${index}]`, depth + 1, issues);
    });
    return;
  }
  if (typeof value !== "object") {
    issues.push(`${path}:unsupported_value`);
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (BANNED_AUTHORITY_KEYS.has(normalizedKey)) issues.push(`${path}.${key}:authority_field_forbidden`);
    inspectBoundedValue(entry, `${path}.${key}`, depth + 1, issues);
  }
}

export function validateHubActionIntent(value) {
  const issues = [];
  if (!Object.values(HUB_ACTION_INTENT).includes(value?.intent)) issues.push("invalid_intent");
  if (!value?.target || typeof value.target !== "object" || Array.isArray(value.target)) {
    issues.push("target_required");
  } else {
    for (const key of ["verseId", "roomId", "channelId", "subaccountId", "resourceId"]) {
      if (
        value.target[key] != null
        && !(key === "resourceId" ? resourceId(value.target[key]) : positiveId(value.target[key]))
      ) issues.push(`invalid_${key}`);
    }
    if (!positiveId(value.target.verseId)) issues.push("invalid_verseId");
    if (
      [
        HUB_ACTION_INTENT.OPEN_CHANNEL,
        HUB_ACTION_INTENT.DOCK_CHANNEL,
        HUB_ACTION_INTENT.SEND_MESSAGE,
        HUB_ACTION_INTENT.MARK_READ,
        HUB_ACTION_INTENT.OPEN_REFERENCE,
        HUB_ACTION_INTENT.REPORT_TARGET,
      ].includes(value?.intent)
      && (!positiveId(value.target.roomId) || !positiveId(value.target.channelId))
    ) {
      issues.push("exact_channel_target_required");
    }
    if (value?.intent === HUB_ACTION_INTENT.OPEN_PROFILE && !positiveId(value.target.subaccountId)) {
      issues.push("subaccount_target_required");
    }
    if (value?.intent === HUB_ACTION_INTENT.OPEN_RESOURCE && !resourceId(value.target.resourceId)) {
      issues.push("resource_target_required");
    }
  }
  inspectBoundedValue(value, "action", 0, issues);
  return { ok: issues.length === 0, issues };
}

export function validateHubControlDescriptor(value) {
  const issues = [];
  if (!Object.values(HUB_CONTROL_TRUTH).includes(value?.truth)) issues.push("invalid_control_truth");
  const active = value?.truth === HUB_CONTROL_TRUTH.REAL || value?.truth === HUB_CONTROL_TRUTH.RETRY;
  if (active) {
    const action = validateHubActionIntent(value?.action);
    issues.push(...action.issues.map((issue) => `action.${issue}`));
  } else if (value?.action != null) {
    issues.push("inactive_control_cannot_have_action");
  }
  if (
    [HUB_CONTROL_TRUTH.HONESTLY_UNAVAILABLE, HUB_CONTROL_TRUTH.DEFERRED, HUB_CONTROL_TRUTH.ERROR]
      .includes(value?.truth)
    && (typeof value?.reason !== "string" || !value.reason.trim())
  ) {
    issues.push("inactive_control_reason_required");
  }
  inspectBoundedValue(value, "control", 0, issues);
  return { ok: issues.length === 0, issues };
}

function inspectLockedPlaceholders(value, path, issues) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => inspectLockedPlaceholders(entry, `${path}[${index}]`, issues));
    return;
  }
  if (!value || typeof value !== "object") return;
  if (value.access === "locked" || value.visibility === "locked" || value.locked === true) {
    const lockedIdentityKeys = new Set(["access", "visibility", "locked", "id", "roomId"]);
    for (const key of Object.keys(value)) {
      if (LOCKED_CONTENT_KEYS.has(key) || !lockedIdentityKeys.has(key)) {
        issues.push(`${path}.${key}:locked_content_forbidden`);
      }
    }
  }
  for (const [key, entry] of Object.entries(value)) {
    inspectLockedPlaceholders(entry, `${path}.${key}`, issues);
  }
}

export function validateHubAdapterEnvelope(kind, value) {
  const issues = [];
  if (!Object.values(HUB_ADAPTER_KIND).includes(kind)) issues.push("invalid_adapter_kind");
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, issues: [...issues, "adapter_must_be_object"] };
  }
  if (value.version !== HUB_ADAPTER_VERSION) issues.push("unsupported_version");
  if (!positiveId(value.verseId)) issues.push("invalid_verse_id");

  if (kind === HUB_ADAPTER_KIND.WALL && !Array.isArray(value.rooms)) issues.push("rooms_required");
  if (kind === HUB_ADAPTER_KIND.STAGE) {
    if (!positiveId(value.roomId)) issues.push("invalid_room_id");
    if (!positiveId(value.channelId)) issues.push("invalid_channel_id");
    if (!Array.isArray(value.messages)) issues.push("messages_required");
  }
  if (kind === HUB_ADAPTER_KIND.PEOPLE && !Array.isArray(value.members)) issues.push("members_required");
  if (kind === HUB_ADAPTER_KIND.PRESENCE && !Number.isInteger(value.activeCount)) issues.push("active_count_required");
  if (kind === HUB_ADAPTER_KIND.MATERIAL && !Array.isArray(value.resources)) issues.push("resources_required");
  if (kind === HUB_ADAPTER_KIND.REFERENCES && !Array.isArray(value.references)) issues.push("references_required");
  if (kind === HUB_ADAPTER_KIND.COMMAND) {
    const action = validateHubActionIntent(value.action);
    issues.push(...action.issues.map((issue) => `action.${issue}`));
  }

  inspectBoundedValue(value, "adapter", 0, issues);
  inspectLockedPlaceholders(value, "adapter", issues);
  return { ok: issues.length === 0, issues };
}

// Minimal fixtures prove the interfaces are importable without live services.
// R1B owns the complete deterministic fixture catalog.
export const HUB_ADAPTER_EXAMPLES = Object.freeze({
  wall: Object.freeze({
    version: 1,
    verseId: 41,
    generatedAt: "2026-07-21T00:00:00.000Z",
    cursor: null,
    nextCursor: null,
    rooms: Object.freeze([]),
  }),
  people: Object.freeze({
    version: 1,
    verseId: 41,
    members: Object.freeze([
      Object.freeze({
        subaccountId: 7,
        role: "member",
        membershipState: "active",
        presenceState: "offline",
      }),
    ]),
  }),
});
