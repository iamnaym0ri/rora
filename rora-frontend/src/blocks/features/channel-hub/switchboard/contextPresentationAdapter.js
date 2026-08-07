// Channel Hub Switchboard — context presentation adapter (Phase 4A-R5B).
//
// ISOLATED + PURE. No React, no network, no Date.now, no Math.random. This is
// the sanctioned "small adapter between the controller snapshot and existing
// Switchboard view props" (R5B brief §8). It reads visible text ONLY from the
// reduced R5A `.presentation` projection and pulls the server-issued typed
// intent + a few safe authority flags (isSelf, profileAvailability, placement
// scope, access ownership) from the parsed `.data` by identity.
//
// Authority law: nothing here grants a capability. A row is clickable only when
// the server descriptor already carries a typed intent. Restricted references
// and unavailable resources produce inert rows. It never reads a URL, email,
// storage key, avatar URL, moderation reason, or cursor internals.

export const CONTEXT_VIEW_STATUS = Object.freeze({
  IDLE: "idle",
  LOADING: "loading",
  READY: "ready",
  EMPTY: "empty",
  STALE: "stale",
  OFFLINE: "offline",
  DENIED: "denied",
  UNAVAILABLE: "unavailable",
});

// Permanent, protected-content-clearing statuses (mirrors the R5A controller).
const PERMANENT_STATUSES = new Set([400, 401, 403, 404, 409]);

// New media uses the same-origin authenticated rendition gate. Historical
// inherited media may be a safe HTTPS/account-relative descriptor. The context
// contract validates it first; this adapter repeats the check immediately
// before a value can become an `img src`.
const RENDITION_GATE_RE = /^\/verses\/\d+\/resources\/[0-9a-f-]{36}\/renditions\/[A-Za-z0-9._-]{1,64}$/;

function safeHistoricalAvatarSrc(value) {
  if (typeof value !== "string" || !value || value.length > 2048) return null;
  if (value.startsWith("/") && !value.startsWith("//")) {
    return /[\s"'\\]/.test(value) ? null : value;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? value : null;
  } catch {
    return null;
  }
}

function safeRosterAvatar(row) {
  if (row?.avatarAvailable !== true) return null;
  const avatar = row.avatar;
  if (!avatar || typeof avatar.src !== "string") return null;
  if (typeof avatar.resourceId === "string" && avatar.resourceId && RENDITION_GATE_RE.test(avatar.src)) {
    return {
      resourceId: avatar.resourceId,
      renditionKey: avatar.renditionKey,
      src: avatar.src,
      ...(avatar.focalPoint ? { focalPoint: avatar.focalPoint } : {}),
    };
  }
  const src = safeHistoricalAvatarSrc(avatar.src);
  if (!src || !/^[0-9a-f]{16}$/.test(String(avatar.mediaRef || "")) || avatar.rendition !== "avatar.sq") return null;
  return {
    mediaRef: avatar.mediaRef,
    rendition: avatar.rendition,
    src,
    ...(avatar.focalPoint ? { focalPoint: avatar.focalPoint } : {}),
  };
}

function indexBy(list, key) {
  const map = new Map();
  for (const row of Array.isArray(list) ? list : []) {
    if (row && row[key] != null) map.set(String(row[key]), row);
  }
  return map;
}

// Common state derivation shared by all three concerns. `retriable` is true only
// for transient failures (network/503/429); permanent denials are never retried.
function baseView(pane) {
  const status = pane?.state || CONTEXT_VIEW_STATUS.IDLE;
  const httpStatus = Number.isFinite(pane?.error?.status) ? pane.error.status : null;
  const hasData = !!pane?.data;
  const inFlight = !!pane?.inFlight;
  const paginating = pane?.lastRefreshReason === "pagination";
  return {
    status,
    httpStatus,
    denied: httpStatus != null && PERMANENT_STATUSES.has(httpStatus),
    rateLimited: httpStatus === 429,
    retriable: httpStatus == null || !PERMANENT_STATUSES.has(httpStatus),
    hasData,
    inFlight,
    // A first-load skeleton belongs only to a pane that is loading with no rows.
    initialLoading: (status === CONTEXT_VIEW_STATUS.LOADING || status === CONTEXT_VIEW_STATUS.IDLE) && !hasData,
    // Existing rows remain visible during a transient refresh/pagination attempt.
    refreshing: inFlight && hasData && !paginating,
    appending: inFlight && hasData && paginating,
    nextCursor: typeof pane?.nextCursor === "string" ? pane.nextCursor : null,
    canAppend: typeof pane?.nextCursor === "string" && !inFlight,
    generatedAt: pane?.generatedAt || null,
  };
}

export function derivePeopleView(pane) {
  const base = baseView(pane);
  const presentation = pane?.presentation || null;
  const byId = indexBy(pane?.data?.members, "subaccountId");
  const members = (presentation?.members || []).map((member) => {
    const source = byId.get(String(member.subaccountId)) || {};
    const profileAvailable = source.profileAvailability === "available" && !!source.profileIntent;
    // Re-derived, never widened: this adapter cannot construct or sign an
    // avatar source, only re-admit one that still matches the managed gate or
    // bounded historical HTTPS shape. Availability with no descriptor stays
    // initials, the correct answer for absent, withheld, and denied alike. The
    // consumer is never told which of those it was.
    const avatar = safeRosterAvatar(source);
    return {
      subaccountId: member.subaccountId,
      displayName: member.displayName,
      role: member.role,
      presenceState: member.presenceState,
      isSelf: source.isSelf === true,
      avatar,
      profileAvailable,
      profileIntent: profileAvailable ? source.profileIntent : null,
    };
  });
  return {
    ...base,
    membershipCount: Number.isFinite(presentation?.membershipCount) ? presentation.membershipCount : null,
    activeCount: Number.isFinite(presentation?.activeCount) ? presentation.activeCount : 0,
    members,
    activeMembers: members.filter((member) => member.presenceState === "active"),
  };
}

export function deriveMaterialView(pane) {
  const base = baseView(pane);
  const presentation = pane?.presentation || null;
  const byId = indexBy(pane?.data?.resources, "resourceId");
  const resources = (presentation?.resources || []).map((resource) => {
    const source = byId.get(String(resource.resourceId)) || {};
    const openable = source.access?.owner === "resource_core"
      && source.access?.available === true
      && !!source.openIntent;
    return {
      resourceId: resource.resourceId,
      kind: resource.kind,
      title: resource.title,
      mediaType: resource.mediaType || null,
      placementScope: source.placement?.scope === "channel" || source.placement?.scope === "verse"
        ? source.placement.scope
        : null,
      openIntent: openable ? source.openIntent : null,
    };
  });
  return { ...base, resources };
}

export function deriveReferenceView(pane) {
  const base = baseView(pane);
  const presentation = pane?.presentation || null;
  const byId = indexBy(pane?.data?.references, "id");
  const references = (presentation?.references || []).map((reference) => {
    const source = byId.get(String(reference.id)) || {};
    const restricted = reference.state === "restricted";
    return {
      id: reference.id,
      kind: reference.kind,
      state: reference.state,
      label: reference.label,
      // Restricted targets are authorless tombstones: no excerpt, no open action.
      safeExcerpt: restricted ? null : (reference.safeExcerpt || null),
      openIntent: restricted ? null : (source.openIntent || null),
    };
  });
  return { ...base, references };
}

export function deriveContextView(paneKey, pane) {
  if (paneKey === "people") return derivePeopleView(pane);
  if (paneKey === "material") return deriveMaterialView(pane);
  if (paneKey === "reference") return deriveReferenceView(pane);
  return baseView(pane);
}

// Honest, bounded notice copy for a cleared/unavailable pane. Never suggests a
// per-card fallback and never leaks a raw status/policy/identifier.
export function contextNoticeForStatus(httpStatus) {
  switch (httpStatus) {
    case 400: return { tone: "reset", title: "This view couldn't be read", body: "The request looked invalid. Close and reopen to continue." };
    case 401: return { tone: "auth", title: "Sign-in needed", body: "Your session needs to be re-established to load this." };
    case 403: return { tone: "denied", title: "Not available to you", body: "You don't have access to this here." };
    case 404: return { tone: "denied", title: "Not available", body: "This isn't available anymore." };
    case 409: return { tone: "recipe", title: "Different presentation", body: "This Verse is running another Channel Hub presentation." };
    case 429: return { tone: "retry", title: "Too many requests", body: "This is refreshing too often — it will be ready again shortly." };
    default: return { tone: "unavailable", title: "Temporarily unavailable", body: "This couldn't be assembled right now. Try again in a moment." };
  }
}
