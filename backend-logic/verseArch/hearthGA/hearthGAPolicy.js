// HYBRID CLUB — Phase 4 Hearth GA Policy (backend, PURE)
// Owner: Hearth-specific GA decisions that do not need a database: soft-drop
// validation, pin target vocabulary, owner/member permission gates, public row
// shaping, moderation-target payloads, support-state summary, and event keys.
//
// Hearth GA stays narrow by design. It does not introduce Cadence/Scheduler,
// archive/streaks, Verse Resources, or a generic polymorphic resource system.

import { SELF_VERSE_TEMPLATE_KEY } from "../shared/verseInstanceRef.js";

import {
  readCustomRoleId,
  BUILT_IN_ROLE_BUNDLES,
  VERSE_CAPABILITY,
  VERSE_ROLE_KEYS,
  can,
  resolveVerseActor,
} from "../authority/verseAuthority.js";

export const HEARTH_DROP_KINDS = Object.freeze(["note", "link"]);
export const HEARTH_DROP_STATUSES = Object.freeze(["visible", "hidden", "deleted"]);
export const HEARTH_PIN_TARGET_TYPES = Object.freeze(["prompt_response", "presence_trace", "hearth_drop"]);
export const HEARTH_PIN_STATUSES = Object.freeze(["active", "removed"]);

export const HEARTH_LIMITS = Object.freeze({
  dropBody: 280,
  linkLabel: 180,
  url: 500,
  pinLabel: 120,
  recentDrops: 20,
});

export const HEARTH_EVENTS = Object.freeze({
  DROP_CREATED: "hearth_drop_created",
  DROP_EDITED: "hearth_drop_edited",
  DROP_REMOVED: "hearth_drop_removed",
  DROP_HIDDEN: "hearth_drop_hidden",
  DROP_PINNED: "hearth_drop_pinned",
  DROP_UNPINNED: "hearth_drop_unpinned",
  HOST_PANEL_VIEWED: "hearth_host_panel_viewed",
  LOUNGE_VIEWED: "hearth_lounge_viewed",
  INVITE_ACTION: "hearth_invite_action",
});

// COMMAND PANEL V2 — Phase 1. This was one of five byte-identical copies of the
// same six-role array. `admin`, `cohost` and `co_host` are not roles this
// platform can write to `verse_memberships.role` and do not appear on any live
// membership row; the accepted set is now derived from the shared authority as
// exactly the roles whose bundle carries `verse.recipe.configure`. The export is
// kept because the recipe contracts read it.
export const HEARTH_HOST_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RECIPE_CONFIGURE)),
);

export function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}

export function text(value, max = null) {
  const s = String(value == null ? "" : value).trim();
  return max && s.length > max ? s.slice(0, max) : s;
}

export function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

export function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

export function canManageHearth(membership, customRoles = null) {
  // PHASE 6 — `customRoles` is the Verse's `governance.roles[]`, supplied by the
  // service (which already holds the verse row). `verse.recipe.configure` is not
  // owner-exclusive, so a custom role may carry it; without the definitions here
  // the holder's grade resolves to `guest` and the panel would offer a control
  // this policy refuses. Omitting the argument is unchanged behaviour.

  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  // Resolved through the shared authority so a spelling variant (`moderator`)
  // still answers, and an unrecognised value still fails closed.
  return can(
    resolveVerseActor({
      membershipRole: membership.role,
      membershipStatus: membership.status,
      customRoleId: readCustomRoleId(membership),
      customRoles,
    }),
    VERSE_CAPABILITY.RECIPE_CONFIGURE,
  );
}

export function canCreateHearthDrop(membership) {
  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  return coerceId(membership.subaccount_id ?? membership.subaccountId) != null;
}

export function normalizeDropKind(kind) {
  const k = lower(kind || "note");
  return HEARTH_DROP_KINDS.includes(k) ? k : null;
}

export function normalizePinTargetType(targetType) {
  const t = lower(targetType);
  return HEARTH_PIN_TARGET_TYPES.includes(t) ? t : null;
}

export function normalizeDropUrl(value) {
  const raw = text(value, HEARTH_LIMITS.url);
  if (!raw) return null;
  try {
    const u = new URL(raw);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function validateDropInput({ kind = "note", body = null, url = null } = {}) {
  const k = normalizeDropKind(kind);
  if (!k) return { ok: false, code: "INVALID_DROP_KIND", error: "drop kind must be note or link" };

  const b = text(body, k === "link" ? HEARTH_LIMITS.linkLabel : HEARTH_LIMITS.dropBody);
  if (k === "note") {
    if (!b) return { ok: false, code: "EMPTY_DROP", error: "drop text is required" };
    if (String(body || "").trim().length > HEARTH_LIMITS.dropBody) {
      return { ok: false, code: "DROP_TOO_LONG", error: `drop text exceeds ${HEARTH_LIMITS.dropBody} characters` };
    }
    return { ok: true, value: { kind: "note", body: b, url: null } };
  }

  const u = normalizeDropUrl(url);
  if (!u) return { ok: false, code: "INVALID_URL", error: "link drops require a valid http(s) URL" };
  if (String(url || "").trim().length > HEARTH_LIMITS.url) {
    return { ok: false, code: "URL_TOO_LONG", error: `drop URL exceeds ${HEARTH_LIMITS.url} characters` };
  }
  return { ok: true, value: { kind: "link", body: b || null, url: u } };
}

export function isDropVisible(drop) {
  return !!drop && lower(drop.status) === "visible";
}

export function validatePinInput({ targetType, targetId, label = null } = {}) {
  const type = normalizePinTargetType(targetType);
  if (!type) return { ok: false, code: "INVALID_PIN_TARGET", error: "pin target must be prompt_response, presence_trace, or hearth_drop" };
  const id = text(targetId);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return { ok: false, code: "INVALID_TARGET_ID", error: "pin target id must be a uuid" };
  }
  return { ok: true, value: { targetType: type, targetId: id, label: text(label, HEARTH_LIMITS.pinLabel) || null } };
}

export function shapeDrop(row, viewerSubaccountId = null) {
  if (!row) return null;
  return {
    id: String(row.id),
    verseId: coerceId(row.verse_id),
    recipeInstanceId: row.recipe_instance_id ? String(row.recipe_instance_id) : null,
    subaccountId: coerceId(row.subaccount_id),
    kind: normalizeDropKind(row.kind) || "note",
    body: row.body || null,
    url: row.url || null,
    status: lower(row.status) || "visible",
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    editedAt: row.edited_at || null,
    isOwn: viewerSubaccountId != null && Number(row.subaccount_id) === Number(viewerSubaccountId),
  };
}

export function targetTypeLabel(targetType) {
  const t = normalizePinTargetType(targetType);
  if (t === "prompt_response") return "Prompt answer";
  if (t === "presence_trace") return "Presence trace";
  if (t === "hearth_drop") return "Room drop";
  return "Pinned item";
}

export function summarizeTargetForPin({ targetType, target = null } = {}) {
  const t = normalizePinTargetType(targetType);
  if (t === "hearth_drop") {
    const body = text(target?.body, 120);
    const url = text(target?.url, 160);
    return body || url || "A room drop";
  }
  if (t === "prompt_response") {
    const value = asObject(target?.value);
    return text(value?.text ?? value?.option ?? target?.value, 120) || "A prompt answer";
  }
  if (t === "presence_trace") {
    if (target?.note) return text(target.note, 120);
    const kind = lower(target?.kind);
    if (kind === "wave") return "A wave through the room";
    if (kind === "check_in") return "A check-in";
    return "A presence trace";
  }
  return "Pinned item";
}

export function shapePin(row, resolvedTarget = null) {
  if (!row) return null;
  return {
    id: String(row.id),
    verseId: coerceId(row.verse_id),
    recipeInstanceId: row.recipe_instance_id ? String(row.recipe_instance_id) : null,
    targetType: normalizePinTargetType(row.target_type),
    targetId: row.target_id ? String(row.target_id) : null,
    label: row.label || null,
    status: lower(row.status) || "active",
    createdBy: coerceId(row.created_by),
    createdAt: row.created_at || null,
    unpinnedBy: coerceId(row.unpinned_by),
    unpinnedAt: row.unpinned_at || null,
    targetTypeLabel: targetTypeLabel(row.target_type),
    summary: row.label || summarizeTargetForPin({ targetType: row.target_type, target: resolvedTarget }),
  };
}

function warn(code, message) {
  return { code, message, severity: "error" };
}

export function resolveDropModerationTarget({ verseId = null, recipeInstanceId = null, drop = null, navTarget = null } = {}) {
  const vid = coerceId(verseId) ?? coerceId(drop?.verse_id);
  const dropId = text(drop?.id) || null;
  const subaccountId = coerceId(drop?.subaccount_id);
  const errors = [];
  if (vid == null) errors.push(warn("DROP_VERSE_BINDING_UNAVAILABLE", "hearth_drop has no verseId (never templateKey)"));
  if (!dropId) errors.push(warn("DROP_ID_UNAVAILABLE", "hearth_drop has no id"));
  return {
    ok: errors.length === 0,
    targetKind: "hearth_drop",
    verseId: vid,
    dropId,
    subaccountId: subaccountId ?? null,
    kind: normalizeDropKind(drop?.kind) || null,
    content: text([drop?.body, drop?.url].filter(Boolean).join(" ")),
    recipeInstanceId: text(recipeInstanceId ?? drop?.recipe_instance_id) || null,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

export function buildHearthEventPayload({ event, instance = {}, dropId = null, pinId = null, targetType = null, targetId = null, actorSubaccountId = null, actorUserId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? null,
    recipeInstanceId: instance.recipeInstanceId ?? null,
    dropId: dropId != null ? String(dropId) : null,
    pinId: pinId != null ? String(pinId) : null,
    targetType: targetType ? normalizePinTargetType(targetType) : null,
    targetId: targetId != null ? String(targetId) : null,
    actorSubaccountId: coerceId(actorSubaccountId),
    actorUserId: coerceId(actorUserId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}

export function summarizeHearthGAAnalytics({ drops = [], activePin = null, activeMemberCount = null, moderationQueueSize = null } = {}) {
  const visibleDrops = (Array.isArray(drops) ? drops : []).filter(isDropVisible);
  const members = new Set();
  for (const d of visibleDrops) {
    const sid = coerceId(d?.subaccount_id);
    if (sid != null) members.add(sid);
  }
  return {
    softDropCount: visibleDrops.length,
    softDropMemberCount: members.size,
    pinnedDropPresent: !!activePin,
    activeMemberCount: coerceId(activeMemberCount),
    moderationQueueSize: moderationQueueSize == null ? null : Number(moderationQueueSize) || 0,
  };
}

export function buildHearthSupportState({
  promptAvailable = true,
  hasPrompt = false,
  ambientAvailable = true,
  hasMood = false,
  traceAvailable = true,
  dropAvailable = false,
  pinAvailable = false,
  moderationAvailable = true,
  inviteAvailable = true,
  moderationQueueSize = null,
} = {}) {
  return {
    presence: {
      state: traceAvailable ? "enabled" : "unavailable",
      mode: "polling",
      realtime: false,
      label: traceAvailable ? "Presence traces use polling fallback" : "Presence traces unavailable",
    },
    prompt: {
      state: promptAvailable ? (hasPrompt ? "enabled" : "degraded") : "unavailable",
      label: promptAvailable ? (hasPrompt ? "Live prompt available" : "Prompt engine available, no live prompt") : "Prompt engine unavailable",
    },
    ambient: {
      state: ambientAvailable ? (hasMood ? "enabled" : "degraded") : "unavailable",
      label: ambientAvailable ? (hasMood ? "Mood row available" : "Mood service available, no mood row") : "Mood service unavailable",
    },
    trace: {
      state: traceAvailable ? "enabled" : "unavailable",
      mode: "polling",
      label: traceAvailable ? "Trace stream available via polling" : "Trace stream unavailable",
    },
    softComposer: {
      state: dropAvailable ? "enabled" : "unavailable",
      label: dropAvailable ? "Soft drops are persisted" : "Soft drop table unavailable",
    },
    pinnedDrop: {
      state: pinAvailable ? "enabled" : "unavailable",
      label: pinAvailable ? "Pinned Drop adapter is available" : "Pinned Drop table unavailable",
    },
    moderation: {
      state: moderationAvailable ? "enabled" : "unavailable",
      queueSize: moderationQueueSize == null ? null : Number(moderationQueueSize) || 0,
      label: moderationAvailable ? "Moderation queue readable" : "Moderation backend unavailable",
    },
    inviteJoin: {
      state: inviteAvailable ? "enabled" : "unavailable",
      label: inviteAvailable ? "Existing invite/join routes are available" : "Invite state unavailable",
    },
  };
}

export { SELF_VERSE_TEMPLATE_KEY };
