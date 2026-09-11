// Phase 4A-R5A — strict, dependency-free parsers for the three lazy Channel
// Hub context projections. Response objects never flow to presentation by
// reference, and Resource Core capability metadata is deliberately stripped
// by the presentation adapters below.

const LIMITS = Object.freeze({
  PAGE: 50,
  CURSOR: 1024,
  DISPLAY_NAME: 96,
  TITLE: 200,
  SUMMARY: 500,
  MEDIA_TYPE: 128,
});

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ISO_OFFSET_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const ROLES = new Set(["owner", "moderator", "member"]);
const RESOURCE_KINDS = new Set(["link", "text", "file", "image", "pdf"]);
const VISIBILITIES = new Set(["public", "members", "owner_only"]);
const REFERENCE_KINDS = new Set(["message", "note", "rule"]);

export class ChannelHubContextContractError extends Error {
  constructor(issue) {
    super("Channel Hub context response did not match the locked frontend contract");
    this.name = "ChannelHubContextContractError";
    this.code = "CHANNEL_HUB_CONTEXT_CONTRACT_INVALID";
    this.issue = issue;
  }
}

function fail(issue) {
  throw new ChannelHubContextContractError(issue);
}

function isObject(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function exactObject(value, fields, path) {
  if (!isObject(value)) fail(`${path}:object_required`);
  for (const key of Object.keys(value)) {
    if (!fields.has(key)) fail(`${path}.${key}:unknown_field`);
  }
  return value;
}

function positiveId(value, path) {
  if (!Number.isSafeInteger(value) || value <= 0) fail(`${path}:positive_id_required`);
  return value;
}

function boundedInteger(value, min, max, path) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    fail(`${path}:bounded_integer_required`);
  }
  return value;
}

function boundedText(value, max, path, { optional = false } = {}) {
  if (value == null && optional) return undefined;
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

function uuid(value, path) {
  if (typeof value !== "string" || !UUID_RE.test(value)) fail(`${path}:uuid_required`);
  return value.toLowerCase();
}

function referenceId(value, path) {
  if (Number.isSafeInteger(value) && value > 0) return value;
  return uuid(value, path);
}

function cursor(value, path) {
  if (value === null) return null;
  if (typeof value !== "string" || value.length < 1 || value.length > LIMITS.CURSOR) {
    fail(`${path}:cursor_required`);
  }
  return value;
}

const AVATAR_RENDITION = "avatar.sq";
// Managed media uses the same-origin authenticated rendition gate. Historical
// inherited media may use the bounded HTTPS/account-relative shape already
// accepted by the individual profile surface. The client re-derives both
// rather than trusting the server's own check.
const RENDITION_GATE_RE = /^\/verses\/\d+\/resources\/[0-9a-f-]{36}\/renditions\/[A-Za-z0-9._-]{1,64}$/;

function historicalAvatarSrc(value, path) {
  if (typeof value !== "string" || !value || value.length > 2048) fail(`${path}:unsafe_source`);
  if (value.startsWith("/") && !value.startsWith("//")) {
    if (/[\s"'\\]/.test(value)) fail(`${path}:unsafe_source`);
    return value;
  }
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) fail(`${path}:unsafe_source`);
    return value;
  } catch (err) {
    if (err instanceof ChannelHubContextContractError) throw err;
    fail(`${path}:unsafe_source`);
  }
  return null;
}

function unitInterval(value, path) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    fail(`${path}:unit_interval_required`);
  }
  return value;
}

/**
 * A roster avatar, rebuilt key by key. A bare `src` with no Resource identity
 * or one-way historical mediaRef is not renderable.
 */
function parseRosterAvatar(value, path) {
  if (!isObject(value)) fail(`${path}:object_required`);
  const managed = Object.prototype.hasOwnProperty.call(value, "resourceId");
  const row = exactObject(value, managed
    ? new Set(["resourceId", "renditionKey", "src", "focalPoint"])
    : new Set(["mediaRef", "rendition", "src", "focalPoint"]), path);
  let out;
  if (managed) {
    if (typeof row.src !== "string" || !RENDITION_GATE_RE.test(row.src)) fail(`${path}.src:unsafe_source`);
    if (row.renditionKey !== AVATAR_RENDITION) fail(`${path}.renditionKey:invalid`);
    out = {
      resourceId: uuid(row.resourceId, `${path}.resourceId`),
      renditionKey: row.renditionKey,
      src: row.src,
    };
  } else {
    if (typeof row.mediaRef !== "string" || !/^[0-9a-f]{16}$/.test(row.mediaRef)) {
      fail(`${path}.mediaRef:invalid`);
    }
    if (row.rendition !== AVATAR_RENDITION) fail(`${path}.rendition:invalid`);
    out = {
      mediaRef: row.mediaRef,
      rendition: row.rendition,
      src: historicalAvatarSrc(row.src, `${path}.src`),
    };
  }
  if (row.focalPoint != null) {
    const point = exactObject(row.focalPoint, new Set(["x", "y"]), `${path}.focalPoint`);
    out.focalPoint = {
      x: unitInterval(point.x, `${path}.focalPoint.x`),
      y: unitInterval(point.y, `${path}.focalPoint.y`),
    };
  }
  return out;
}

function scope(root, expected, kind) {
  if (root.version !== 1) fail(`${kind}.version:unsupported`);
  if (root.kind !== kind) fail(`${kind}.kind:invalid`);
  const verseId = positiveId(root.verseId, `${kind}.verseId`);
  if (expected?.verseId != null && verseId !== positiveId(expected.verseId, "scope.verseId")) {
    fail(`${kind}.verseId:scope_mismatch`);
  }
  return verseId;
}

function parseProfileIntent(value, path, verseId, subaccountId) {
  const intent = exactObject(value, new Set(["intent", "target"]), path);
  if (intent.intent !== "open_profile") fail(`${path}.intent:invalid`);
  const target = exactObject(intent.target, new Set(["verseId", "subaccountId"]), `${path}.target`);
  if (
    positiveId(target.verseId, `${path}.target.verseId`) !== verseId
    || positiveId(target.subaccountId, `${path}.target.subaccountId`) !== subaccountId
  ) fail(`${path}.target:scope_mismatch`);
  return {
    intent: "open_profile",
    target: { verseId, subaccountId },
  };
}

function parseResourceIntent(value, path, verseId, resourceId) {
  const intent = exactObject(value, new Set(["intent", "target"]), path);
  if (intent.intent !== "open_resource") fail(`${path}.intent:invalid`);
  const target = exactObject(intent.target, new Set(["verseId", "resourceId"]), `${path}.target`);
  if (
    positiveId(target.verseId, `${path}.target.verseId`) !== verseId
    || uuid(target.resourceId, `${path}.target.resourceId`) !== resourceId
  ) fail(`${path}.target:scope_mismatch`);
  return {
    intent: "open_resource",
    target: { verseId, resourceId },
  };
}

function parseReferenceIntent(value, path, expected) {
  const intent = exactObject(value, new Set(["intent", "target"]), path);
  if (intent.intent !== "open_reference") fail(`${path}.intent:invalid`);
  const target = exactObject(
    intent.target,
    new Set(["verseId", "roomId", "channelId", "referenceId", "messageId"]),
    `${path}.target`,
  );
  const parsed = {
    verseId: positiveId(target.verseId, `${path}.target.verseId`),
    roomId: positiveId(target.roomId, `${path}.target.roomId`),
    channelId: positiveId(target.channelId, `${path}.target.channelId`),
    referenceId: referenceId(target.referenceId, `${path}.target.referenceId`),
  };
  if (
    parsed.verseId !== expected.verseId
    || parsed.roomId !== expected.roomId
    || parsed.channelId !== expected.channelId
    || parsed.referenceId !== expected.referenceId
  ) fail(`${path}.target:scope_mismatch`);
  if (target.messageId != null) parsed.messageId = uuid(target.messageId, `${path}.target.messageId`);
  return { intent: "open_reference", target: parsed };
}

export function parsePeopleContextPayload(input, expected = {}) {
  const root = exactObject(input, new Set([
    "version", "kind", "verseId", "generatedAt", "presenceWindowSeconds",
    "membershipCount", "activePresence", "members", "nextCursor",
  ]), "people");
  const verseId = scope(root, expected, "people");
  const active = exactObject(root.activePresence, new Set(["count", "expiresAt"]), "people.activePresence");
  if (!Array.isArray(root.members) || root.members.length > LIMITS.PAGE) {
    fail("people.members:bounded_array_required");
  }
  const seen = new Set();
  const members = root.members.map((value, index) => {
    const path = `people.members[${index}]`;
    const row = exactObject(value, new Set([
      "subaccountId", "displayName", "avatarAvailable", "avatar", "role", "membershipState",
      "isSelf", "presence", "profileAvailability", "profileIntent",
    ]), path);
    const subaccountId = positiveId(row.subaccountId, `${path}.subaccountId`);
    if (seen.has(subaccountId)) fail(`${path}.subaccountId:duplicate`);
    seen.add(subaccountId);
    if (!ROLES.has(row.role)) fail(`${path}.role:invalid`);
    if (row.membershipState !== "active") fail(`${path}.membershipState:invalid`);
    if (typeof row.avatarAvailable !== "boolean" || typeof row.isSelf !== "boolean") {
      fail(`${path}:boolean_field_required`);
    }
    if (!new Set(["available", "narrow"]).has(row.profileAvailability)) {
      fail(`${path}.profileAvailability:invalid`);
    }
    const presence = exactObject(row.presence, new Set(["state", "expiresAt"]), `${path}.presence`);
    if (!new Set(["active", "offline"]).has(presence.state)) fail(`${path}.presence.state:invalid`);
    const parsedPresence = { state: presence.state };
    if (presence.expiresAt != null) {
      parsedPresence.expiresAt = timestamp(presence.expiresAt, `${path}.presence.expiresAt`);
    }
    if (presence.state === "active" && parsedPresence.expiresAt == null) {
      fail(`${path}.presence.expiresAt:required_for_active`);
    }
    const out = {
      subaccountId,
      avatarAvailable: row.avatarAvailable,
      role: row.role,
      membershipState: "active",
      isSelf: row.isSelf,
      presence: parsedPresence,
      profileAvailability: row.profileAvailability,
      profileIntent: parseProfileIntent(row.profileIntent, `${path}.profileIntent`, verseId, subaccountId),
    };
    if (row.displayName != null) {
      out.displayName = boundedText(row.displayName, LIMITS.DISPLAY_NAME, `${path}.displayName`);
    }
    // The picture only survives when the server ALSO said the avatar is
    // available. A descriptor arriving without that flag is a contradiction,
    // and the answer to a contradiction is the fallback, not the picture.
    if (row.avatar != null && out.avatarAvailable) {
      out.avatar = parseRosterAvatar(row.avatar, `${path}.avatar`);
    }
    return out;
  });
  const output = {
    version: 1,
    kind: "people",
    verseId,
    generatedAt: timestamp(root.generatedAt, "people.generatedAt"),
    presenceWindowSeconds: boundedInteger(root.presenceWindowSeconds, 10, 300, "people.presenceWindowSeconds"),
    membershipCount: boundedInteger(root.membershipCount, 0, 1_000_000, "people.membershipCount"),
    activePresence: {
      count: boundedInteger(active.count, 0, 1_000_000, "people.activePresence.count"),
    },
    members,
    nextCursor: cursor(root.nextCursor, "people.nextCursor"),
  };
  if (active.expiresAt != null) {
    output.activePresence.expiresAt = timestamp(active.expiresAt, "people.activePresence.expiresAt");
  }
  return output;
}

export function parseMaterialContextPayload(input, expected = {}) {
  const root = exactObject(input, new Set([
    "version", "kind", "verseId", "roomId", "channelId", "generatedAt",
    "resources", "nextCursor",
  ]), "material");
  const verseId = scope(root, expected, "material");
  const roomId = positiveId(root.roomId, "material.roomId");
  const channelId = positiveId(root.channelId, "material.channelId");
  if (
    (expected.roomId != null && roomId !== positiveId(expected.roomId, "scope.roomId"))
    || (expected.channelId != null && channelId !== positiveId(expected.channelId, "scope.channelId"))
  ) fail("material:scope_mismatch");
  if (!Array.isArray(root.resources) || root.resources.length > LIMITS.PAGE) {
    fail("material.resources:bounded_array_required");
  }
  const seen = new Set();
  const resources = root.resources.map((value, index) => {
    const path = `material.resources[${index}]`;
    const row = exactObject(value, new Set([
      "resourceId", "kind", "title", "summary", "mediaType", "placement",
      "visibility", "access", "openIntent",
    ]), path);
    const resourceId = uuid(row.resourceId, `${path}.resourceId`);
    if (seen.has(resourceId)) fail(`${path}.resourceId:duplicate`);
    seen.add(resourceId);
    if (!RESOURCE_KINDS.has(row.kind)) fail(`${path}.kind:invalid`);
    if (!VISIBILITIES.has(row.visibility)) fail(`${path}.visibility:invalid`);
    const placement = exactObject(row.placement, new Set(["scope", "channelId"]), `${path}.placement`);
    if (!new Set(["verse", "channel"]).has(placement.scope)) fail(`${path}.placement.scope:invalid`);
    const parsedPlacement = { scope: placement.scope };
    if (placement.scope === "channel") {
      parsedPlacement.channelId = positiveId(placement.channelId, `${path}.placement.channelId`);
      if (parsedPlacement.channelId !== channelId) fail(`${path}.placement.channelId:scope_mismatch`);
    } else if (placement.channelId != null) {
      fail(`${path}.placement.channelId:verse_scope_forbidden`);
    }
    const access = exactObject(
      row.access,
      new Set(["owner", "available", "requiresDeliberateOpen", "fileAccess"]),
      `${path}.access`,
    );
    if (
      access.owner !== "resource_core"
      || access.available !== true
      || access.requiresDeliberateOpen !== true
      || !new Set(["not_file", "public", "signed_private"]).has(access.fileAccess)
    ) fail(`${path}.access:invalid`);
    const out = {
      resourceId,
      kind: row.kind,
      title: boundedText(row.title, LIMITS.TITLE, `${path}.title`),
      placement: parsedPlacement,
      visibility: row.visibility,
      access: {
        owner: "resource_core",
        available: true,
        requiresDeliberateOpen: true,
        fileAccess: access.fileAccess,
      },
      openIntent: parseResourceIntent(row.openIntent, `${path}.openIntent`, verseId, resourceId),
    };
    if (row.summary != null) out.summary = boundedText(row.summary, LIMITS.SUMMARY, `${path}.summary`);
    if (row.mediaType != null) {
      out.mediaType = boundedText(row.mediaType, LIMITS.MEDIA_TYPE, `${path}.mediaType`);
    }
    return out;
  });
  return {
    version: 1,
    kind: "material",
    verseId,
    roomId,
    channelId,
    generatedAt: timestamp(root.generatedAt, "material.generatedAt"),
    resources,
    nextCursor: cursor(root.nextCursor, "material.nextCursor"),
  };
}

export function parseReferenceContextPayload(input, expected = {}) {
  const root = exactObject(input, new Set([
    "version", "kind", "verseId", "roomId", "channelId", "generatedAt",
    "references", "nextCursor",
  ]), "references");
  const verseId = scope(root, expected, "references");
  const roomId = positiveId(root.roomId, "references.roomId");
  const channelId = positiveId(root.channelId, "references.channelId");
  if (
    (expected.roomId != null && roomId !== positiveId(expected.roomId, "scope.roomId"))
    || (expected.channelId != null && channelId !== positiveId(expected.channelId, "scope.channelId"))
  ) fail("references:scope_mismatch");
  if (!Array.isArray(root.references) || root.references.length > LIMITS.PAGE) {
    fail("references.references:bounded_array_required");
  }
  const seen = new Set();
  const references = root.references.map((value, index) => {
    const path = `references.references[${index}]`;
    const row = exactObject(value, new Set([
      "id", "kind", "state", "label", "safeExcerpt", "pinnedAt", "openIntent",
    ]), path);
    const id = referenceId(row.id, `${path}.id`);
    const identity = String(id);
    if (seen.has(identity)) fail(`${path}.id:duplicate`);
    seen.add(identity);
    if (!REFERENCE_KINDS.has(row.kind)) fail(`${path}.kind:invalid`);
    if (!new Set(["available", "restricted"]).has(row.state)) fail(`${path}.state:invalid`);
    if (row.state === "restricted" && row.safeExcerpt != null) {
      fail(`${path}.safeExcerpt:restricted_content_forbidden`);
    }
    const openIntent = parseReferenceIntent(row.openIntent, `${path}.openIntent`, {
      verseId,
      roomId,
      channelId,
      referenceId: id,
    });
    if (row.state === "restricted" && openIntent.target.messageId != null) {
      fail(`${path}.openIntent.target.messageId:restricted_target_forbidden`);
    }
    const out = {
      id,
      kind: row.kind,
      state: row.state,
      label: boundedText(row.label, LIMITS.TITLE, `${path}.label`),
      pinnedAt: timestamp(row.pinnedAt, `${path}.pinnedAt`),
      openIntent,
    };
    if (row.safeExcerpt != null) {
      out.safeExcerpt = boundedText(row.safeExcerpt, LIMITS.SUMMARY, `${path}.safeExcerpt`);
    }
    return out;
  });
  return {
    version: 1,
    kind: "references",
    verseId,
    roomId,
    channelId,
    generatedAt: timestamp(root.generatedAt, "references.generatedAt"),
    references,
    nextCursor: cursor(root.nextCursor, "references.nextCursor"),
  };
}

export function parseChannelHubContextPayload(pane, input, expected = {}) {
  if (pane === "people") return parsePeopleContextPayload(input, expected);
  if (pane === "material") return parseMaterialContextPayload(input, expected);
  if (pane === "reference") return parseReferenceContextPayload(input, expected);
  fail("context.pane:invalid");
}

export function expirePeoplePresence(people, nowMs = Date.now()) {
  if (!people) return people;
  let changed = false;
  const members = people.members.map((member) => {
    if (member.presence.state !== "active") return member;
    const expiry = Date.parse(member.presence.expiresAt || "");
    if (Number.isFinite(expiry) && expiry > nowMs) return member;
    changed = true;
    return { ...member, presence: { state: "offline" } };
  });
  const activeCount = members.filter((member) => member.presence.state === "active").length;
  if (activeCount !== people.activePresence.count) changed = true;
  return changed
    ? { ...people, members, activePresence: { count: activeCount } }
    : people;
}

export function adaptPeopleContextToPresentation(people, nowMs = Date.now()) {
  const live = expirePeoplePresence(people, nowMs);
  return {
    version: 1,
    verseId: live.verseId,
    membershipCount: live.membershipCount,
    activeCount: live.activePresence.count,
    members: live.members.map((member) => ({
      subaccountId: member.subaccountId,
      displayName: member.displayName || "Member",
      role: member.role,
      membershipState: member.membershipState,
      presenceState: member.presence.state,
    })),
  };
}

export function adaptMaterialContextToPresentation(material) {
  return {
    version: 1,
    verseId: material.verseId,
    roomId: material.roomId,
    channelId: material.channelId,
    resources: material.resources.map((resource) => ({
      resourceId: resource.resourceId,
      kind: resource.kind,
      title: resource.title,
      ...(resource.mediaType ? { mediaType: resource.mediaType } : {}),
    })),
  };
}

export function adaptReferenceContextToPresentation(reference) {
  return {
    version: 1,
    verseId: reference.verseId,
    roomId: reference.roomId,
    channelId: reference.channelId,
    references: reference.references.map((entry) => ({
      id: entry.id,
      kind: entry.kind,
      state: entry.state,
      label: entry.label,
      ...(entry.safeExcerpt ? { safeExcerpt: entry.safeExcerpt } : {}),
    })),
  };
}
