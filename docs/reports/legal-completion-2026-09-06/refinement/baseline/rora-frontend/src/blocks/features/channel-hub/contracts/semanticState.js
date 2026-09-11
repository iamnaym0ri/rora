// Channel Hub semantic-state contract v1 (Phase 4A-R1A).
// Pure and presentation-independent: URL candidates are untrusted until the
// injected server-authority resolver returns the exact same Verse/room/channel.

export const HUB_SEMANTIC_STATE_VERSION = 1;
export const HUB_ROUTE_PATH = "/messages";
export const HUB_URL_PARAMS = Object.freeze({ room: "room", channel: "channel" });

export const HUB_VIEW = Object.freeze({ FLOOR: "floor", CHANNEL: "channel" });
export const HUB_ENTRY_MODE = Object.freeze({
  FIRST: "first",
  RESUME: "resume",
  DEEP_LINK: "deep_link",
});
export const HUB_DOCK_INACTIVE = Object.freeze({ status: "inactive", target: null });

export const HUB_FALLBACK_REASON = Object.freeze({
  INVALID_ID: "invalid_id",
  MISSING_TARGET: "missing_target",
  ARCHIVED_TARGET: "archived_target",
  CROSS_VERSE_TARGET: "cross_verse_target",
  PRIVATE_DENIED: "private_denied",
  TARGET_UNAVAILABLE: "target_unavailable",
  RESUME_INVALID: "resume_invalid",
});

const AUTHORITY_REASON_ALLOWLIST = new Set([
  HUB_FALLBACK_REASON.MISSING_TARGET,
  HUB_FALLBACK_REASON.ARCHIVED_TARGET,
  HUB_FALLBACK_REASON.CROSS_VERSE_TARGET,
  HUB_FALLBACK_REASON.PRIVATE_DENIED,
  HUB_FALLBACK_REASON.TARGET_UNAVAILABLE,
]);
const STATE_REASON_ALLOWLIST = new Set(Object.values(HUB_FALLBACK_REASON));

function positiveSafeInteger(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? value : null;
  }
  const raw = String(value ?? "").trim();
  if (!/^\d+$/.test(raw)) return null;
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function stableMessageId(value) {
  if (value == null || value === "") return null;
  const numeric = positiveSafeInteger(value);
  if (numeric != null) return String(numeric);
  const raw = String(value).trim().toLowerCase();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(raw)
    ? raw
    : null;
}

function safeFallbackReason(value, fallback = HUB_FALLBACK_REASON.TARGET_UNAVAILABLE) {
  return AUTHORITY_REASON_ALLOWLIST.has(value) ? value : fallback;
}

function safeStateFallbackReason(value) {
  if (value == null) return null;
  return STATE_REASON_ALLOWLIST.has(value)
    ? value
    : HUB_FALLBACK_REASON.TARGET_UNAVAILABLE;
}

function onlyKeys(value, allowed) {
  return !!value
    && typeof value === "object"
    && !Array.isArray(value)
    && Object.keys(value).every((key) => allowed.has(key));
}

function emptyPrimary() {
  return {
    roomId: null,
    channelId: null,
    replyToMessageId: null,
    scrollAnchorId: null,
    pendingJump: null,
  };
}

export function createHubFloorState({ verseId, fallbackReason = null } = {}) {
  const normalizedVerseId = positiveSafeInteger(verseId);
  if (!normalizedVerseId) {
    const error = new Error("verseId must be a positive safe integer");
    error.code = "invalid_verse_id";
    throw error;
  }
  return {
    version: HUB_SEMANTIC_STATE_VERSION,
    verseId: normalizedVerseId,
    view: HUB_VIEW.FLOOR,
    primary: emptyPrimary(),
    entry: { mode: HUB_ENTRY_MODE.FIRST, fallbackReason: safeStateFallbackReason(fallbackReason) },
    resume: { lastValidRoomId: null, lastValidChannelId: null },
    dock: { ...HUB_DOCK_INACTIVE },
  };
}

export function parseHubUrlCandidate(search = "") {
  const params = search instanceof URLSearchParams
    ? search
    : new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const roomRaw = params.get(HUB_URL_PARAMS.room);
  const channelRaw = params.get(HUB_URL_PARAMS.channel);
  if (roomRaw == null && channelRaw == null) {
    return { present: false, valid: true, roomId: null, channelId: null, reason: null };
  }
  const roomId = positiveSafeInteger(roomRaw);
  const channelId = positiveSafeInteger(channelRaw);
  if (!roomId || !channelId) {
    return {
      present: true,
      valid: false,
      roomId: null,
      channelId: null,
      reason: HUB_FALLBACK_REASON.INVALID_ID,
    };
  }
  return { present: true, valid: true, roomId, channelId, reason: null };
}

export function serializeHubUrlTarget(target = null) {
  if (!target || target.view === HUB_VIEW.FLOOR) return "";
  const roomId = positiveSafeInteger(target.roomId ?? target.primary?.roomId);
  const channelId = positiveSafeInteger(target.channelId ?? target.primary?.channelId);
  if (!roomId || !channelId) {
    const error = new Error("A channel URL requires positive room and channel IDs");
    error.code = "invalid_channel_target";
    throw error;
  }
  const params = new URLSearchParams();
  params.set(HUB_URL_PARAMS.room, String(roomId));
  params.set(HUB_URL_PARAMS.channel, String(channelId));
  return `?${params.toString()}`;
}

export function normalizeHubResumePointer(pointer) {
  const roomId = positiveSafeInteger(pointer?.roomId ?? pointer?.lastValidRoomId);
  const channelId = positiveSafeInteger(pointer?.channelId ?? pointer?.lastValidChannelId);
  return roomId && channelId ? { roomId, channelId } : null;
}

function normalizeTransientPrimary(transient, target) {
  const targetRoomId = positiveSafeInteger(transient?.roomId);
  const targetChannelId = positiveSafeInteger(transient?.channelId);
  if (
    targetRoomId !== target.roomId
    || targetChannelId !== target.channelId
  ) {
    return {
      ...emptyPrimary(),
      roomId: target.roomId,
      channelId: target.channelId,
    };
  }
  const pendingId = stableMessageId(transient?.pendingJump?.messageId);
  const pendingType = transient?.pendingJump?.type;
  const pendingJump = pendingType === "unread"
    ? { type: "unread", messageId: pendingId }
    : pendingType === "message" && pendingId
      ? { type: "message", messageId: pendingId }
      : null;
  return {
    roomId: target.roomId,
    channelId: target.channelId,
    replyToMessageId: stableMessageId(transient?.replyToMessageId),
    scrollAnchorId: stableMessageId(transient?.scrollAnchorId),
    pendingJump,
  };
}

async function authorizeCandidate({ verseId, candidate, authorizeTarget }) {
  const candidateRoomId = positiveSafeInteger(candidate?.roomId);
  const candidateChannelId = positiveSafeInteger(candidate?.channelId);
  if (!candidate?.valid || !candidateRoomId || !candidateChannelId) {
    return { authorized: false, reason: HUB_FALLBACK_REASON.INVALID_ID };
  }
  try {
    const result = await authorizeTarget({
      verseId,
      roomId: candidateRoomId,
      channelId: candidateChannelId,
    });
    const resolvedVerseId = positiveSafeInteger(result?.verseId ?? verseId);
    const resolvedRoomId = positiveSafeInteger(result?.roomId);
    const resolvedChannelId = positiveSafeInteger(result?.channelId);
    const exact = result?.authorized === true
      && resolvedVerseId === verseId
      && resolvedRoomId === candidateRoomId
      && resolvedChannelId === candidateChannelId;
    return exact
      ? { authorized: true, roomId: resolvedRoomId, channelId: resolvedChannelId }
      : {
          authorized: false,
          reason: safeFallbackReason(result?.reason),
        };
  } catch {
    return { authorized: false, reason: HUB_FALLBACK_REASON.TARGET_UNAVAILABLE };
  }
}

function channelState({ verseId, target, entryMode, fallbackReason, transientPrimary }) {
  return {
    version: HUB_SEMANTIC_STATE_VERSION,
    verseId,
    view: HUB_VIEW.CHANNEL,
    primary: normalizeTransientPrimary(transientPrimary, target),
    entry: { mode: entryMode, fallbackReason: fallbackReason || null },
    resume: {
      lastValidRoomId: target.roomId,
      lastValidChannelId: target.channelId,
    },
    dock: { ...HUB_DOCK_INACTIVE },
  };
}

// Precedence: authorized deep link -> authorized resume -> first-entry floor.
// authorizeTarget is the only authority input and must call the existing server
// resolver; no URL/cache/fixture value can grant access.
export async function resolveHubSemanticState({
  verseId,
  urlCandidate,
  resumePointer = null,
  transientPrimary = null,
  authorizeTarget,
} = {}) {
  const normalizedVerseId = positiveSafeInteger(verseId);
  if (!normalizedVerseId) {
    const error = new Error("verseId must be a positive safe integer");
    error.code = "invalid_verse_id";
    throw error;
  }
  if (typeof authorizeTarget !== "function") {
    const error = new Error("authorizeTarget is required");
    error.code = "authority_resolver_required";
    throw error;
  }

  const deep = typeof urlCandidate === "string" || urlCandidate instanceof URLSearchParams
    ? parseHubUrlCandidate(urlCandidate)
    : (urlCandidate || { present: false, valid: true });
  let fallbackReason = null;

  if (deep.present) {
    const deepResult = await authorizeCandidate({
      verseId: normalizedVerseId,
      candidate: deep,
      authorizeTarget,
    });
    if (deepResult.authorized) {
      return channelState({
        verseId: normalizedVerseId,
        target: deepResult,
        entryMode: HUB_ENTRY_MODE.DEEP_LINK,
        fallbackReason: null,
        transientPrimary,
      });
    }
    fallbackReason = deepResult.reason;
  }

  const resume = normalizeHubResumePointer(resumePointer);
  if (resume) {
    const resumeResult = await authorizeCandidate({
      verseId: normalizedVerseId,
      candidate: { present: true, valid: true, ...resume },
      authorizeTarget,
    });
    if (resumeResult.authorized) {
      return channelState({
        verseId: normalizedVerseId,
        target: resumeResult,
        entryMode: HUB_ENTRY_MODE.RESUME,
        fallbackReason,
        transientPrimary,
      });
    }
    fallbackReason = fallbackReason || resumeResult.reason || HUB_FALLBACK_REASON.RESUME_INVALID;
  } else if (resumePointer != null && fallbackReason == null) {
    fallbackReason = HUB_FALLBACK_REASON.RESUME_INVALID;
  }

  return createHubFloorState({
    verseId: normalizedVerseId,
    fallbackReason,
  });
}

export function transitionHubTarget(state, nextTarget = null) {
  const verseId = positiveSafeInteger(state?.verseId);
  if (!verseId || state?.version !== HUB_SEMANTIC_STATE_VERSION) {
    const error = new Error("A valid Channel Hub state is required");
    error.code = "semantic_state_invalid";
    throw error;
  }
  if (!nextTarget || nextTarget.view === HUB_VIEW.FLOOR) {
    return createHubFloorState({ verseId });
  }
  const roomId = positiveSafeInteger(nextTarget.roomId);
  const channelId = positiveSafeInteger(nextTarget.channelId);
  if (!roomId || !channelId) {
    const error = new Error("A channel transition requires positive IDs");
    error.code = "invalid_channel_target";
    throw error;
  }
  const sameChannel = state.view === HUB_VIEW.CHANNEL
    && state.primary?.roomId === roomId
    && state.primary?.channelId === channelId;
  return {
    ...state,
    view: HUB_VIEW.CHANNEL,
    primary: sameChannel
      ? { ...state.primary, roomId, channelId }
      : { ...emptyPrimary(), roomId, channelId },
    entry: { mode: HUB_ENTRY_MODE.DEEP_LINK, fallbackReason: null },
    resume: { lastValidRoomId: roomId, lastValidChannelId: channelId },
    dock: { ...HUB_DOCK_INACTIVE },
  };
}

export function validateHubSemanticState(value) {
  const issues = [];
  if (!onlyKeys(value, new Set(["version", "verseId", "view", "primary", "entry", "resume", "dock"]))) {
    issues.push("state_shape_invalid");
  }
  if (value?.version !== HUB_SEMANTIC_STATE_VERSION) issues.push("unsupported_version");
  if (!positiveSafeInteger(value?.verseId)) issues.push("invalid_verse_id");
  if (![HUB_VIEW.FLOOR, HUB_VIEW.CHANNEL].includes(value?.view)) issues.push("invalid_view");
  if (!onlyKeys(value?.primary, new Set([
    "roomId",
    "channelId",
    "replyToMessageId",
    "scrollAnchorId",
    "pendingJump",
  ]))) {
    issues.push("primary_shape_invalid");
  }
  if (!onlyKeys(value?.entry, new Set(["mode", "fallbackReason"]))) {
    issues.push("entry_shape_invalid");
  }
  if (!Object.values(HUB_ENTRY_MODE).includes(value?.entry?.mode)) issues.push("invalid_entry_mode");
  if (value?.entry?.fallbackReason != null && !STATE_REASON_ALLOWLIST.has(value.entry.fallbackReason)) {
    issues.push("invalid_fallback_reason");
  }
  if (!onlyKeys(value?.resume, new Set(["lastValidRoomId", "lastValidChannelId"]))) {
    issues.push("resume_shape_invalid");
  }
  if (!onlyKeys(value?.dock, new Set(["status", "target"]))) {
    issues.push("dock_shape_invalid");
  }
  if (value?.dock?.status !== "inactive" || value?.dock?.target !== null) {
    issues.push("dock_must_be_inactive");
  }
  if (value?.view === HUB_VIEW.CHANNEL) {
    if (!positiveSafeInteger(value?.primary?.roomId)) issues.push("invalid_room_id");
    if (!positiveSafeInteger(value?.primary?.channelId)) issues.push("invalid_channel_id");
    if (value?.resume?.lastValidRoomId !== value?.primary?.roomId) issues.push("resume_room_mismatch");
    if (value?.resume?.lastValidChannelId !== value?.primary?.channelId) issues.push("resume_channel_mismatch");
  } else if (
    value?.primary?.roomId != null
    || value?.primary?.channelId != null
    || value?.primary?.replyToMessageId != null
    || value?.primary?.scrollAnchorId != null
    || value?.primary?.pendingJump != null
  ) {
    issues.push("floor_primary_must_be_empty");
  } else if (
    value?.resume?.lastValidRoomId != null
    || value?.resume?.lastValidChannelId != null
  ) {
    issues.push("floor_resume_must_be_empty");
  }
  if (
    value?.primary?.replyToMessageId != null
    && stableMessageId(value.primary.replyToMessageId) !== value.primary.replyToMessageId
  ) {
    issues.push("invalid_reply_target");
  }
  if (
    value?.primary?.scrollAnchorId != null
    && stableMessageId(value.primary.scrollAnchorId) !== value.primary.scrollAnchorId
  ) {
    issues.push("invalid_scroll_anchor");
  }
  if (value?.primary?.pendingJump != null) {
    if (!onlyKeys(value.primary.pendingJump, new Set(["type", "messageId"]))) {
      issues.push("pending_jump_shape_invalid");
    } else if (
      value.primary.pendingJump.type !== "unread"
      && value.primary.pendingJump.type !== "message"
    ) {
      issues.push("pending_jump_type_invalid");
    } else if (
      value.primary.pendingJump.messageId != null
      && stableMessageId(value.primary.pendingJump.messageId) !== value.primary.pendingJump.messageId
    ) {
      issues.push("pending_jump_message_invalid");
    } else if (
      value.primary.pendingJump.type === "message"
      && value.primary.pendingJump.messageId == null
    ) {
      issues.push("pending_jump_message_required");
    }
  }
  return { ok: issues.length === 0, issues };
}

export function decideHubHistoryTransition({ fromSearch = "", toState, cause } = {}) {
  const toSearch = serializeHubUrlTarget(toState);
  const normalizedFrom = String(fromSearch || "").replace(/^\?/, "");
  const normalizedTo = toSearch.replace(/^\?/, "");
  if (cause === "history_traversal" || cause === "global_exit") {
    return {
      method: "none",
      search: toSearch,
      trapBack: false,
      allowGlobalExit: true,
    };
  }
  if (normalizedFrom === normalizedTo) {
    return { method: "none", search: toSearch, trapBack: false, allowGlobalExit: true };
  }
  const method = cause === "user_navigation" ? "push" : "replace";
  return { method, search: toSearch, trapBack: false, allowGlobalExit: true };
}

export function hubResumeStorageKey({ userId, verseId } = {}) {
  const normalizedUserId = positiveSafeInteger(userId);
  const normalizedVerseId = positiveSafeInteger(verseId);
  if (!normalizedUserId || !normalizedVerseId) {
    const error = new Error("Resume storage requires positive user and Verse IDs");
    error.code = "resume_scope_invalid";
    throw error;
  }
  return `rora:channel-hub:v1:resume:u${normalizedUserId}:v${normalizedVerseId}`;
}

export function createHubResumeStorageAdapter(storage) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new Error("A Storage-compatible adapter is required");
  }
  return {
    load(scope) {
      const key = hubResumeStorageKey(scope);
      try {
        const parsed = JSON.parse(storage.getItem(key) || "null");
        return parsed?.version === HUB_SEMANTIC_STATE_VERSION
          ? normalizeHubResumePointer(parsed)
          : null;
      } catch {
        return null;
      }
    },
    save(scope, pointer) {
      const normalized = normalizeHubResumePointer(pointer);
      if (!normalized) return false;
      storage.setItem(hubResumeStorageKey(scope), JSON.stringify({
        version: HUB_SEMANTIC_STATE_VERSION,
        roomId: normalized.roomId,
        channelId: normalized.channelId,
      }));
      return true;
    },
    clear(scope) {
      storage.removeItem?.(hubResumeStorageKey(scope));
    },
  };
}

// Drafts are intentionally memory-only in R1A. No localStorage/sessionStorage
// object is accepted, and only the exact user/Verse/channel scope can retrieve a
// draft. R4 may later bind this contract to the production composer.
export function createHubDraftMemoryAdapter() {
  const drafts = new Map();
  function key(scope) {
    const userId = positiveSafeInteger(scope?.userId);
    const verseId = positiveSafeInteger(scope?.verseId);
    const channelId = positiveSafeInteger(scope?.channelId);
    if (!userId || !verseId || !channelId) {
      const error = new Error("Draft scope requires positive user, Verse, and channel IDs");
      error.code = "draft_scope_invalid";
      throw error;
    }
    return `${userId}:${verseId}:${channelId}`;
  }
  return {
    load(scope) { return drafts.get(key(scope)) || ""; },
    save(scope, body) {
      const value = String(body ?? "");
      if (value.length > 8000) {
        const error = new Error("Draft exceeds the R1A memory contract");
        error.code = "draft_too_long";
        throw error;
      }
      drafts.set(key(scope), value);
    },
    clear(scope) { drafts.delete(key(scope)); },
  };
}
