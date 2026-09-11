// HYBRID CLUB — Phase 3 Presence Trace Policy (backend, PURE)
// Owner: every Presence-Trace decision that does NOT need a database —
//   kind/note validation, expiry-window math, the member/host permission gate,
//   the recency filter, the moderation-target resolver, the latest-trace-per-
//   member + summary read-model shaping, and the analytics/event key set.
//
// A trace is a lightweight mark of presence (check_in / wave / note / reaction)
// that FADES by recency. It is NOT a chat message, a prompt response, a post, or
// a channel message — there are no replies, threads, or unread counts.
//
// This module performs NO database reads and imports only the Phase 1 canonical
// instance reference layer, so the Phase 3 contract can prove all of it under
// plain `node`. Identity rule: a trace is scoped by `verseId` (primary) +
// `subaccountId`; aesthetic_club is NEVER identity.
//
// See: docs/blueprint.md §5.2.3 · docs/parkingLot.md §9
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Hearth report)

import { SELF_VERSE_TEMPLATE_KEY } from "../shared/verseInstanceRef.js";

import {
  readCustomRoleId,
  BUILT_IN_ROLE_BUNDLES,
  VERSE_CAPABILITY,
  VERSE_ROLE_KEYS,
  can,
  resolveVerseActor,
} from "../authority/verseAuthority.js";

// ─── Vocabulary ──────────────────────────────────────────────────────────────

export const TRACE_KINDS = Object.freeze(["check_in", "wave", "note", "reaction"]);
export const TRACE_STATUSES = Object.freeze(["visible", "hidden", "expired"]);

export const TRACE_LIMITS = Object.freeze({
  noteMax: 200,            // a soft note, not a post
  defaultWindowHours: 48,  // recency window (blueprint §5.2.3 / parkingLot §6.2)
  maxWindowHours: 168,     // 7 days hard ceiling
  recentLimit: 50,
});

function lower(value) {
  return String(value == null ? "" : value).trim().toLowerCase();
}
function text(value) {
  return String(value == null ? "" : value).trim();
}
function coerceId(value) {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}
function asObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : null;
}

// ─── Permission gates ────────────────────────────────────────────────────────
// trace.leave = any ACTIVE member with a resolved subaccount seat. A non-member
// or a member without a seat fails closed. trace.feature / trace.hide = host.
// COMMAND PANEL V2 — Phase 1. This was one of five byte-identical copies of the
// same six-role array. `admin`, `cohost` and `co_host` are not roles this
// platform can write to `verse_memberships.role` and do not appear on any live
// membership row; the accepted set is now derived from the shared authority as
// exactly the roles whose bundle carries `verse.recipe.configure`. The export is
// kept because the recipe contracts read it.
export const TRACE_FEATURE_ROLES = Object.freeze(
  VERSE_ROLE_KEYS.filter((role) => BUILT_IN_ROLE_BUNDLES[role].includes(VERSE_CAPABILITY.RECIPE_CONFIGURE)),
);

export function canLeaveTrace(membership) {
  if (!membership || typeof membership !== "object") return false;
  if (lower(membership.status) !== "active") return false;
  return coerceId(membership.subaccount_id ?? membership.subaccountId) != null;
}

export function canModerateTrace(membership, customRoles = null) {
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

// ─── Validation ──────────────────────────────────────────────────────────────

export function normalizeTraceKind(kind) {
  const k = lower(kind);
  return TRACE_KINDS.includes(k) ? k : null;
}

export function resolveWindowHours(windowHours) {
  const n = Number(windowHours);
  if (!Number.isFinite(n) || n <= 0) return TRACE_LIMITS.defaultWindowHours;
  return Math.min(n, TRACE_LIMITS.maxWindowHours);
}

/** expires_at = createdAt + windowHours, as an ISO string. Pure. */
export function computeExpiresAt({ createdAt = Date.now(), windowHours = TRACE_LIMITS.defaultWindowHours } = {}) {
  const base = createdAt instanceof Date ? createdAt.getTime() : (typeof createdAt === "number" ? createdAt : new Date(createdAt).getTime());
  const hrs = resolveWindowHours(windowHours);
  return new Date(base + hrs * 60 * 60 * 1000).toISOString();
}

/** A trace is shown only when it is visible AND not past its expiry. Pure. */
export function isTraceLive(trace, now = Date.now()) {
  if (!trace) return false;
  if (lower(trace.status) !== "visible") return false;
  const exp = trace.expires_at ? new Date(trace.expires_at).getTime() : NaN;
  if (!Number.isFinite(exp)) return false;
  return exp > now;
}

/**
 * Validate + normalize a trace input. Pure. Returns `{ ok, value:{ kind, note,
 * surfaceRef } }` or `{ ok:false, code, error }`. `note` is REQUIRED for
 * kind='note' and bounded for all kinds; check_in/wave need no note.
 */
export function validateTraceInput({ kind, note, surfaceRef } = {}) {
  const k = normalizeTraceKind(kind);
  if (!k) return { ok: false, code: "INVALID_KIND", error: "trace kind must be check_in / wave / note / reaction" };
  const body = note == null ? "" : text(note);
  if (k === "note" && !body) return { ok: false, code: "NOTE_REQUIRED", error: "a note trace needs text" };
  if (body.length > TRACE_LIMITS.noteMax) {
    return { ok: false, code: "NOTE_TOO_LONG", error: `note exceeds ${TRACE_LIMITS.noteMax} characters` };
  }
  if (k === "reaction" && !asObject(surfaceRef)) {
    return { ok: false, code: "SURFACE_REF_REQUIRED", error: "a reaction trace needs a surface_ref target" };
  }
  const sref = asObject(surfaceRef);
  return { ok: true, value: { kind: k, note: body || null, surfaceRef: sref || null } };
}

// ─── Recency filter + read-model shaping ─────────────────────────────────────

/** Drop expired / hidden traces from a list (read-time enforcement). Pure. */
export function filterLiveTraces(traces, now = Date.now()) {
  if (!Array.isArray(traces)) return [];
  return traces.filter((t) => isTraceLive(t, now));
}

/** Newest trace per member (subaccount). Pure — input is the live list. */
export function latestTracePerMember(traces) {
  const out = new Map();
  for (const t of Array.isArray(traces) ? traces : []) {
    const sid = coerceId(t?.subaccount_id);
    if (sid == null) continue;
    const prev = out.get(sid);
    const ts = t?.created_at ? new Date(t.created_at).getTime() : 0;
    const prevTs = prev?.created_at ? new Date(prev.created_at).getTime() : -1;
    if (!prev || ts > prevTs) out.set(sid, t);
  }
  return out;
}

/**
 * Shape a public trace row for the lounge (no raw internal columns leaked).
 */
export function shapeTrace(t, viewerSubaccountId = null) {
  return {
    id: String(t.id),
    subaccountId: coerceId(t.subaccount_id),
    kind: lower(t.kind),
    note: t.note || null,
    featured: !!t.featured_at,
    createdAt: t.created_at,
    editedAt: t.edited_at || null,
    expiresAt: t.expires_at,
    isOwn: viewerSubaccountId != null && Number(t.subaccount_id) === Number(viewerSubaccountId),
  };
}

// ─── Moderation target (member-authored note text) ───────────────────────────
function warn(code, message) {
  return { code, message, severity: "error" };
}

export function resolveTraceModerationTarget({ verseId = null, recipeInstanceId = null, trace = null, navTarget = null } = {}) {
  const vid = coerceId(verseId) ?? coerceId(trace?.verse_id);
  const traceId = text(trace?.id) || null;
  const subaccountId = coerceId(trace?.subaccount_id);
  const errors = [];
  if (vid == null) errors.push(warn("TRACE_VERSE_BINDING_UNAVAILABLE", "trace has no verseId (never templateKey)"));
  if (!traceId) errors.push(warn("TRACE_ID_UNAVAILABLE", "trace has no id"));
  return {
    ok: errors.length === 0,
    targetKind: "presence_trace",
    verseId: vid,
    traceId,
    subaccountId: subaccountId ?? null,
    kind: lower(trace?.kind) || null,
    content: text(trace?.note),
    createdAt: trace?.created_at || null,
    recipeInstanceId: text(recipeInstanceId ?? trace?.recipe_instance_id) || null,
    navTarget: navTarget || null,
    usedTemplateKeyIdentity: false,
    errors,
  };
}

// ─── Analytics / event keys ──────────────────────────────────────────────────

export const TRACE_EVENTS = Object.freeze({
  TRACE_CREATED:  "presence_trace_created",
  TRACE_EDITED:   "presence_trace_edited",
  TRACE_REMOVED:  "presence_trace_removed",
  TRACE_FEATURED: "presence_trace_featured",
  TRACE_HIDDEN:   "presence_trace_hidden",
  TRACE_PRUNED:   "presence_trace_pruned",
});

export function buildTraceEventPayload({ event, instance = {}, traceId = null, kind = null, actorSubaccountId = null, actorUserId = null, extra = {} } = {}) {
  return {
    event,
    verseId: instance.verseId ?? null,
    slug: instance.slug ?? null,
    recipeKey: instance.recipeKey ?? null,
    recipeInstanceId: instance.recipeInstanceId ?? null,
    traceId: traceId != null ? String(traceId) : null,
    traceKind: kind || null,
    actorSubaccountId: coerceId(actorSubaccountId),
    actorUserId: coerceId(actorUserId),
    navTarget: instance.navTarget ?? null,
    ...extra,
  };
}

/**
 * Trace analytics from already-fetched LIVE trace rows. Pure analog of the
 * service's DB summary so the contract can prove the counters without a live
 * connection.
 */
export function summarizeTraceAnalytics({ traces = [], recentWindowMs = 24 * 60 * 60 * 1000, now = Date.now() } = {}) {
  const rows = Array.isArray(traces) ? traces : [];
  const members = new Set();
  let checkInCount = 0;
  let recentTraceCount = 0;
  const cutoff = now - recentWindowMs;
  for (const t of rows) {
    const sid = coerceId(t?.subaccount_id);
    if (sid != null) members.add(sid);
    if (lower(t?.kind) === "check_in") checkInCount += 1;
    const ts = t?.created_at ? new Date(t.created_at).getTime() : NaN;
    if (Number.isFinite(ts) && ts >= cutoff) recentTraceCount += 1;
  }
  return {
    traceCount: rows.length,
    checkInCount,
    traceMemberCount: members.size,
    recentTraceCount,
  };
}

export { SELF_VERSE_TEMPLATE_KEY, lower, text, coerceId, asObject };
