// HYBRID CLUB — Phase 3 Presence Trace Service (backend, orchestration)
// Owner: the shared Presence-Trace primitive — a lightweight, recency-faded
//   mark of presence that extends (does not replace) the member/presence
//   surface.
//
// Responsibilities:
//   * instance-native CRUD over verse_presence_traces (every read + write
//     requires verseId; the trace must belong to an ACTIVE member's subaccount);
//   * the member/host permission gates (canLeaveTrace / canModerateTrace);
//   * kind/note validation + expiry-window math;
//   * the recent-stream read model (live filter + latest-trace-per-member +
//     presence summary) — a polling/refetch projection, never faked realtime;
//   * a non-destructive prune (status='expired') + read-time expiry enforcement;
//   * instance-native event + analytics hooks (owner-audit sink);
//   * the presence_trace moderation target;
//   * an owner "first-present" check-in seed at instance creation.
//
// Traces are NEVER turned into chat messages / posts / prompt responses /
// channel messages — there are no replies, threads, or unread counts here.
//
// See: docs/blueprint.md §5.2.3 · docs/parkingLot.md §9
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Hearth report)

import { logger } from "../../shared/logger.js";
import * as model from "./presenceTraceModel.js";
import {
  validateTraceInput,
  canLeaveTrace,
  canModerateTrace,
  computeExpiresAt,
  resolveWindowHours,
  filterLiveTraces,
  latestTracePerMember,
  shapeTrace,
  resolveTraceModerationTarget,
  buildTraceEventPayload,
  summarizeTraceAnalytics,
  TRACE_EVENTS,
  TRACE_LIMITS,
} from "./presenceTracePolicy.js";
import { buildEventInstanceContext } from "../../roraArch/services/eventInstanceContext.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";
// PHASE 5b.1 — content lifecycle observation. Best-effort, never awaited into a
// failure: a telemetry write must never break a member's contribution.
import {
  CONTENT_CHANGE,
  CONTENT_KIND,
  observeContentChange,
} from "../operationalTelemetry/contentEventEmitter.js";

function fail(code, error, httpStatus = 400) {
  return { ok: false, code, error, httpStatus };
}

function buildInstanceContext({ verseRow, recipeInstance = null, membership = null, subaccount = null, userId = null }) {
  const { eventVerseContext } = buildEventInstanceContext({
    verse: verseRow || null,
    membership: membership || null,
    subaccount: subaccount || (membership?.subaccount_id ? { id: membership.subaccount_id, verse_id: verseRow?.verse_id, user_id: userId } : null),
    recipeInstance: recipeInstance || null,
    actor: userId ? { userId, subaccountId: membership?.subaccount_id ?? subaccount?.id ?? null } : null,
    route: {},
    legacy: { verseType: verseRow?.template_key || null, isPredefined: verseRow?.is_predefined === true },
  });
  return eventVerseContext;
}

async function loadInstance({ verseId, userId = null }) {
  const verseRow = await model.getVerseRow(verseId);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  const [recipeInstance, membership] = await Promise.all([
    getActiveRecipeInstanceForVerse(verseId).catch(() => null),
    userId ? model.getActiveMembership({ verseId, userId }).catch(() => null) : Promise.resolve(null),
  ]);
  const instanceContext = buildInstanceContext({ verseRow, recipeInstance, membership, userId });
  // PHASE 6 — the Verse's custom-role definitions travel with the instance so
  // the recipe policy can honour a custom role holding `verse.recipe.configure`.
  return { ok: true, verseRow, recipeInstance, recipeInstanceId: recipeInstance?.id || null, membership,
    customRoles: verseRow.governance?.roles ?? null, instanceContext };
}

// A trace's only authored part is its `note`, which is NULLABLE — `kind` is a
// marker. A trace with no note has nothing a classifier can read, so it is not
// emitted at all: an item that can only ever come back clean costs a resolve, a
// classify and a cursor step for no possible finding. The note travels in
// `extra.hasNote` from the write site, never in the event itself.
const TRACE_CONTENT_CHANGE = Object.freeze({
  [TRACE_EVENTS.TRACE_CREATED]: CONTENT_CHANGE.CREATED,
  [TRACE_EVENTS.TRACE_EDITED]: CONTENT_CHANGE.UPDATED,
  [TRACE_EVENTS.TRACE_REMOVED]: CONTENT_CHANGE.REMOVED,
  [TRACE_EVENTS.TRACE_HIDDEN]: CONTENT_CHANGE.REMOVED,
  [TRACE_EVENTS.TRACE_PRUNED]: CONTENT_CHANGE.REMOVED,
  // `featured` changes placement, not content.
});

async function emitTraceEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, traceId = null, kind = null, extra = {} }) {
  // PHASE 5b.1 — content lifecycle observation, on this module's ONE existing
  // audit seam. Guarded and fire-and-forget: the seam is `await`ed by every
  // caller, so an escaping throw would fail an operation that already succeeded.
  try {
    const contentChange = TRACE_CONTENT_CHANGE[event];
    // A creation with no note is skipped; a removal is always emitted, because
    // a pending finding on a trace that just disappeared must be told.
    const worthObserving = contentChange === CONTENT_CHANGE.REMOVED || extra?.hasNote === true;
    if (contentChange && traceId && worthObserving) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.PRESENCE_TRACE,
        contentId: String(traceId),
        change: contentChange,
        actorUserId,
        actorSubaccountId,
        recipeInstanceId: instanceContext?.recipeInstanceId || null,
      });
    }
  } catch (err) {
    logger.warn({ err, verseId, event }, "content event emission threw (non-fatal)");
  }
  const payload = buildTraceEventPayload({ event, instance: instanceContext || {}, traceId, kind, actorSubaccountId, actorUserId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actorSubaccountId,
      actionType: `trace.${event}`,
      targetType: "presence_trace",
      targetId: traceId || String(verseId),
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitTraceEvent failed (non-fatal)");
  }
  return payload;
}

// ─── Leave a trace (active member) ───────────────────────────────────────────

export async function leaveTrace({ verseId, userId, kind, note = null, surfaceRef = null, windowHours = null, source = "member" }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!instance.membership) return fail("NOT_A_MEMBER", "join this verse to leave a trace", 403);
  if (!canLeaveTrace(instance.membership)) return fail("NO_SUBACCOUNT", "no member seat resolved for this verse", 403);

  const valid = validateTraceInput({ kind, note, surfaceRef });
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const hrs = resolveWindowHours(windowHours ?? resolveWindowFromVerse(instance.verseRow));
  const nowIso = new Date().toISOString();
  const result = await model.insertTrace({
    verse_id: Number(verseId),
    subaccount_id: Number(instance.membership.subaccount_id),
    recipe_instance_id: instance.recipeInstanceId,
    kind: valid.value.kind,
    note: valid.value.note,
    surface_ref: valid.value.surfaceRef,
    status: "visible",
    created_at: nowIso,
    expires_at: computeExpiresAt({ createdAt: nowIso, windowHours: hrs }),
  });
  if (!result.ok) {
    if (result.code === model.TRACE_TABLE_ABSENT) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
    return fail(result.code || "TRACE_FAILED", "could not leave a trace", 400);
  }

  await emitTraceEvent({
    event: TRACE_EVENTS.TRACE_CREATED, verseId, instanceContext: instance.instanceContext,
    actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id,
    // PHASE 5b.1 — `hasNote` decides whether this trace is worth observing as
    // content. The note is the only authored part and it is nullable; the flag
    // travels here rather than the note itself, because a content event carries
    // a reference and never user content.
    traceId: result.trace.id, kind: valid.value.kind,
    extra: { source, hasNote: Boolean(result.trace?.note) },
  });
  return { ok: true, trace: shapeTrace(result.trace, instance.membership.subaccount_id) };
}

// Resolve the recipe's configured recency window from the compiled payload.
function resolveWindowFromVerse(verseRow) {
  const recipe = verseRow?.compiled_payload?.manifest?.recipe;
  const w = recipe?.primitiveBindings?.trace?.windowHours;
  return resolveWindowHours(w);
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function listRecentTraces({ verseId, userId = null, limit = 50 }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const rows = await model.listRecentTraces({ verseId, limit });
  const viewerSub = instance.membership?.subaccount_id ?? null;
  const live = filterLiveTraces(rows); // belt-and-suspenders over the DB filter
  return { ok: true, traces: live.map((t) => shapeTrace(t, viewerSub)) };
}

export async function getLatestTraceByMember({ verseId, subaccountId }) {
  const trace = await model.getLatestTraceByMember({ verseId, subaccountId });
  return { ok: true, trace: trace ? shapeTrace(trace) : null };
}

/**
 * Presence + trace summary read model (extends the member/presence surface).
 * Returns the recent live traces, the latest trace per member, the distinct
 * trace-member count, and the active member count. This is a polling/refetch
 * projection — NOT faked realtime (supportState.presence = polling fallback).
 */
export async function getPresenceTraceSummary({ verseId, userId = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const viewerSub = instance.membership?.subaccount_id ?? null;
  const [rows, memberCount] = await Promise.all([
    model.listRecentTraces({ verseId, limit: TRACE_LIMITS.recentLimit }),
    model.getActiveMemberCount(verseId),
  ]);
  const live = filterLiveTraces(rows);
  const latestByMember = latestTracePerMember(live);
  const recent = live.map((t) => shapeTrace(t, viewerSub));
  const perMember = [...latestByMember.values()].map((t) => shapeTrace(t, viewerSub));
  return {
    ok: true,
    recentTraces: recent,
    latestByMember: perMember,
    traceMemberCount: latestByMember.size,
    activeMemberCount: memberCount,
    viewer: {
      subaccountId: viewerSub,
      role: instance.membership?.role || null,
      isMember: !!instance.membership,
      canManage: canModerateTrace(instance.membership, instance.customRoles),
      canLeaveTrace: canLeaveTrace(instance.membership),
    },
    supportState: { presence: "polling" },
  };
}

export async function editOwnTrace({ verseId, userId, traceId, note }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canLeaveTrace(instance.membership)) return fail("FORBIDDEN", "membership required to edit a trace", 403);
  const trace = await model.getTraceById({ traceId, verseId });
  if (!trace) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  const subaccountId = Number(instance.membership.subaccount_id);
  if (Number(trace.subaccount_id) !== subaccountId) return fail("FORBIDDEN", "you can edit only your own trace", 403);
  const trimmed = String(note ?? "").trim();
  if (!trimmed) return fail("NOTE_REQUIRED", "trace text is required", 422);
  const valid = validateTraceInput({ kind: trace.kind, note: trimmed, surfaceRef: trace.surface_ref });
  if (!valid.ok) return fail(valid.code, valid.error, 422);
  const updated = await model.updateOwnedTrace({
    traceId,
    verseId,
    subaccountId,
    patch: { note: valid.value.note, edited_at: new Date().toISOString() },
  });
  if (!updated) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  await emitTraceEvent({
    event: TRACE_EVENTS.TRACE_EDITED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: subaccountId,
    traceId,
    kind: trace.kind,
    extra: { hasNote: true },
  });
  return { ok: true, trace: shapeTrace(updated, subaccountId), edited: true };
}

export async function deleteOwnTrace({ verseId, userId, traceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canLeaveTrace(instance.membership)) return fail("FORBIDDEN", "membership required to remove a trace", 403);
  const trace = await model.getTraceById({ traceId, verseId });
  if (!trace) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  const subaccountId = Number(instance.membership.subaccount_id);
  if (Number(trace.subaccount_id) !== subaccountId) return fail("FORBIDDEN", "you can remove only your own trace", 403);
  const removed = await model.deleteOwnedTrace({ traceId, verseId, subaccountId });
  if (!removed.ok) {
    if (removed.code === model.TRACE_TABLE_ABSENT) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
    return fail(removed.code || "TRACE_DELETE_FAILED", "could not remove this trace", 400);
  }
  if (!removed.removed) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  await emitTraceEvent({
    event: TRACE_EVENTS.TRACE_REMOVED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: subaccountId,
    traceId,
    kind: trace.kind,
  });
  return { ok: true, removed: true, traceId: String(traceId) };
}

// ─── Host actions: feature / hide ────────────────────────────────────────────

export async function featureTrace({ verseId, userId, traceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canModerateTrace(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to feature a trace", 403);
  const trace = await model.getTraceById({ traceId, verseId });
  if (!trace) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  const updated = await model.updateTraceRow({
    traceId, verseId,
    patch: { featured_at: new Date().toISOString(), featured_by: Number(instance.membership.subaccount_id) },
  });
  if (!updated) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
  await emitTraceEvent({ event: TRACE_EVENTS.TRACE_FEATURED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, traceId, kind: trace.kind });
  return { ok: true, trace: shapeTrace(updated, instance.membership.subaccount_id) };
}

export async function hideTrace({ verseId, userId, traceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canModerateTrace(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to hide a trace", 403);
  const trace = await model.getTraceById({ traceId, verseId });
  if (!trace) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  const updated = await model.updateTraceRow({ traceId, verseId, patch: { status: "hidden" } });
  if (!updated) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
  await emitTraceEvent({ event: TRACE_EVENTS.TRACE_HIDDEN, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, traceId, kind: trace.kind });
  return { ok: true, trace: shapeTrace(updated, instance.membership.subaccount_id) };
}

// ─── Prune (callable; no scheduler/cron added) ───────────────────────────────

export async function pruneExpiredTraces({ verseId = null, userId = null } = {}) {
  // When a user is supplied, require host role for a verse-scoped prune.
  if (userId != null && verseId != null) {
    const instance = await loadInstance({ verseId, userId });
    if (!instance.ok) return instance;
    if (!canModerateTrace(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to prune traces", 403);
    const res = await model.pruneExpiredTraces({ verseId });
    if (!res.ok) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
    if (res.pruned > 0) {
      await emitTraceEvent({ event: TRACE_EVENTS.TRACE_PRUNED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, extra: { pruned: res.pruned } });
    }
    return { ok: true, pruned: res.pruned };
  }
  const res = await model.pruneExpiredTraces({ verseId });
  if (!res.ok) return fail("TRACE_TABLE_ABSENT", "Presence Trace table is not applied yet", 503);
  return { ok: true, pruned: res.pruned };
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export async function getTraceAnalytics({ verseId }) {
  const traces = await model.listRecentTraces({ verseId, limit: 500 });
  const summary = summarizeTraceAnalytics({ traces });
  return { ok: true, summary };
}

// ─── Moderation target ───────────────────────────────────────────────────────

export async function getTraceModerationTarget({ verseId, traceId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const trace = await model.getTraceById({ traceId, verseId });
  if (!trace) return fail("TRACE_NOT_FOUND", "trace not found in this verse", 404);
  const target = resolveTraceModerationTarget({
    verseId, recipeInstanceId: instance.recipeInstanceId, trace, navTarget: instance.instanceContext.navTarget,
  });
  return { ok: target.ok, target };
}

// ─── Owner first-present seed (a fresh Hearth is never dead) ──────────────────
//
// Blueprint §7.4: the owner is the first present member. We seed ONE owner
// check_in trace at creation so the room shows life on entry and the trace path
// is proven at t=0. Fail-open: a seed failure never blocks verse creation. Only
// runs when the recipe declares a trace binding (Hearth); Open Hours no-ops.
export async function seedOwnerTraceForNewVerse({ verseId, recipeInstanceId = null, compiledPayload, ownerSubaccountId = null, ownerUserId = null }) {
  try {
    const traceBinding = compiledPayload?.manifest?.recipe?.primitiveBindings?.trace;
    if (!traceBinding || !Array.isArray(traceBinding.kinds) || !traceBinding.kinds.includes("check_in")) {
      return { ok: true, seeded: false, reason: "no_trace_binding" };
    }
    if (ownerSubaccountId == null) return { ok: true, seeded: false, reason: "no_owner_seat" };

    const verseRow = await model.getVerseRow(verseId);
    const recipeInstance = recipeInstanceId
      ? { id: recipeInstanceId, verse_id: Number(verseId) }
      : await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    const resolvedRecipeInstanceId = recipeInstanceId || recipeInstance?.id || null;
    const instanceContext = buildInstanceContext({
      verseRow, recipeInstance,
      subaccount: { id: ownerSubaccountId, verse_id: Number(verseId), user_id: ownerUserId },
      userId: ownerUserId,
    });

    const hrs = resolveWindowHours(traceBinding.windowHours);
    const nowIso = new Date().toISOString();
    const result = await model.insertTrace({
      verse_id: Number(verseId),
      subaccount_id: Number(ownerSubaccountId),
      recipe_instance_id: resolvedRecipeInstanceId,
      kind: "check_in",
      note: null,
      surface_ref: null,
      status: "visible",
      created_at: nowIso,
      expires_at: computeExpiresAt({ createdAt: nowIso, windowHours: hrs }),
    });
    if (!result.ok) return { ok: true, seeded: false, tablesAbsent: result.code === model.TRACE_TABLE_ABSENT };

    await emitTraceEvent({
      event: TRACE_EVENTS.TRACE_CREATED, verseId, instanceContext,
      actorUserId: ownerUserId, actorSubaccountId: ownerSubaccountId,
      traceId: result.trace.id, kind: "check_in",
      extra: { source: "owner_first_present", hasNote: Boolean(result.trace?.note) },
    });
    return { ok: true, seeded: true, traceId: result.trace.id };
  } catch (err) {
    logger.warn({ err, verseId }, "seedOwnerTraceForNewVerse failed (non-fatal)");
    return { ok: false, seeded: false, error: err?.message };
  }
}

export { TRACE_EVENTS };
