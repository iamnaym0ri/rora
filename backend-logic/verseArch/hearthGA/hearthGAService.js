// HYBRID CLUB — Phase 4 Hearth GA Service (backend, orchestration)
// Owner: Hearth GA layer: Pinned Drop, Soft Composer drops, Host Steward read
// model, setup/support/analytics wiring, and drop moderation targets.

import { logger } from "../../shared/logger.js";
import * as model from "./hearthGAModel.js";
import {
  validateDropInput,
  validatePinInput,
  canCreateHearthDrop,
  canManageHearth,
  isDropVisible,
  shapeDrop,
  shapePin,
  resolveDropModerationTarget,
  buildHearthEventPayload,
  summarizeHearthGAAnalytics,
  buildHearthSupportState,
  summarizeTargetForPin,
  HEARTH_EVENTS,
  HEARTH_LIMITS,
  coerceId,
} from "./hearthGAPolicy.js";
import { getResponseById, getPromptById } from "../promptEngine/promptEngineModel.js";
import { getTraceById } from "../presenceTrace/presenceTraceModel.js";
import { isTraceLive, shapeTrace } from "../presenceTrace/presenceTracePolicy.js";
import * as promptService from "../promptEngine/promptEngineService.js";
import * as ambientService from "../ambientRoomState/ambientRoomStateService.js";
import * as traceService from "../presenceTrace/presenceTraceService.js";
import { getModerationSummary } from "../services/verseModerationService.js";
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

// A drop carries a member-authored `body` and an optional `url` — both
// reviewable. Pinning changes placement, not content, so it is not observed.
const HEARTH_CONTENT_CHANGE = Object.freeze({
  [HEARTH_EVENTS.DROP_CREATED]: CONTENT_CHANGE.CREATED,
  [HEARTH_EVENTS.DROP_EDITED]: CONTENT_CHANGE.UPDATED,
  [HEARTH_EVENTS.DROP_REMOVED]: CONTENT_CHANGE.REMOVED,
  [HEARTH_EVENTS.DROP_HIDDEN]: CONTENT_CHANGE.REMOVED,
});

async function emitHearthEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, dropId = null, pinId = null, targetType = null, targetId = null, extra = {} }) {
  // PHASE 5b.1 — content lifecycle observation, on this module's ONE existing
  // audit seam. Guarded and fire-and-forget: the seam is `await`ed by every
  // caller, so an escaping throw would fail an operation that already succeeded.
  try {
    const contentChange = HEARTH_CONTENT_CHANGE[event];
    if (contentChange && dropId) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.HEARTH_DROP,
        contentId: String(dropId),
        change: contentChange,
        actorUserId,
        actorSubaccountId,
        recipeInstanceId: instanceContext?.recipeInstanceId || null,
      });
    }
  } catch (err) {
    logger.warn({ err, verseId, event }, "content event emission threw (non-fatal)");
  }
  const payload = buildHearthEventPayload({ event, instance: instanceContext || {}, dropId, pinId, targetType, targetId, actorUserId, actorSubaccountId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actorSubaccountId,
      actionType: `hearth.${event}`,
      targetType: targetType || (dropId ? "hearth_drop" : "hearth"),
      targetId: pinId || dropId || targetId || String(verseId),
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitHearthEvent failed (non-fatal)");
  }
  return payload;
}

function responseValueText(response) {
  const value = response?.value && typeof response.value === "object" ? response.value : {};
  return String(value.text ?? value.option ?? response?.value ?? "").trim();
}

async function resolvePinTarget({ verseId, targetType, targetId, viewerSubaccountId = null }) {
  if (targetType === "hearth_drop") {
    const drop = await model.getDropById({ dropId: targetId, verseId });
    if (!drop) return fail("TARGET_NOT_FOUND", "drop not found in this verse", 404);
    if (!isDropVisible(drop)) return fail("TARGET_HIDDEN", "drop is not visible", 409);
    const shaped = shapeDrop(drop, viewerSubaccountId);
    return {
      ok: true,
      target: shaped,
      rawTarget: drop,
      targetSummary: shaped.body || shaped.url || "A room drop",
      targetSubaccountId: shaped.subaccountId,
    };
  }

  if (targetType === "prompt_response") {
    const response = await getResponseById({ responseId: targetId, verseId });
    if (!response) return fail("TARGET_NOT_FOUND", "prompt response not found in this verse", 404);
    const prompt = await getPromptById({ promptId: response.prompt_id, verseId }).catch(() => null);
    return {
      ok: true,
      target: {
        id: String(response.id),
        promptId: String(response.prompt_id),
        promptText: prompt?.text || null,
        subaccountId: coerceId(response.subaccount_id),
        value: response.value,
        text: responseValueText(response),
        createdAt: response.created_at,
        editedAt: response.edited_at,
        isOwn: viewerSubaccountId != null && Number(response.subaccount_id) === Number(viewerSubaccountId),
      },
      rawTarget: response,
      targetSummary: responseValueText(response) || "A prompt answer",
      targetSubaccountId: coerceId(response.subaccount_id),
    };
  }

  if (targetType === "presence_trace") {
    const trace = await getTraceById({ traceId: targetId, verseId });
    if (!trace) return fail("TARGET_NOT_FOUND", "presence trace not found in this verse", 404);
    if (!isTraceLive(trace)) return fail("TARGET_HIDDEN", "trace is hidden or expired", 409);
    const shaped = shapeTrace(trace, viewerSubaccountId);
    return {
      ok: true,
      target: shaped,
      rawTarget: trace,
      targetSummary: trace.note || summarizeTargetForPin({ targetType, target: trace }),
      targetSubaccountId: coerceId(trace.subaccount_id),
    };
  }

  return fail("INVALID_PIN_TARGET", "unsupported pin target", 422);
}

async function readActivePinnedDrop({ verseId, recipeInstanceId = null, viewerSubaccountId = null }) {
  const pin = await model.getActivePin({ verseId, recipeInstanceId });
  if (!pin) return { ok: true, pin: null, target: null, hiddenTarget: false };
  const target = await resolvePinTarget({
    verseId,
    targetType: pin.target_type,
    targetId: pin.target_id,
    viewerSubaccountId,
  });
  if (!target.ok) {
    return { ok: true, pin: shapePin(pin), target: null, hiddenTarget: true, reason: target.code };
  }
  return {
    ok: true,
    pin: shapePin(pin, target.rawTarget),
    target: {
      type: pin.target_type,
      label: shapePin(pin, target.rawTarget).targetTypeLabel,
      summary: target.targetSummary,
      object: target.target,
    },
    hiddenTarget: false,
  };
}

// ─── Soft Composer ──────────────────────────────────────────────────────────

export async function createDrop({ verseId, userId, kind = "note", body = null, url = null, source = "soft_composer" }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!instance.membership) return fail("NOT_A_MEMBER", "join this verse to leave a drop", 403);
  if (!canCreateHearthDrop(instance.membership)) return fail("NO_SUBACCOUNT", "no member seat resolved for this verse", 403);

  const valid = validateDropInput({ kind, body, url });
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const result = await model.insertDrop({
    verse_id: Number(verseId),
    recipe_instance_id: instance.recipeInstanceId,
    subaccount_id: Number(instance.membership.subaccount_id),
    kind: valid.value.kind,
    body: valid.value.body,
    url: valid.value.url,
    status: "visible",
  });
  if (!result.ok) {
    if (result.code === model.HEARTH_GA_TABLES_ABSENT) return fail("HEARTH_GA_TABLES_ABSENT", "Hearth GA tables are not applied yet", 503);
    return fail(result.code || "DROP_FAILED", "could not create drop", 400);
  }

  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_CREATED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id,
    dropId: result.drop.id,
    extra: { source, kind: valid.value.kind },
  });
  return { ok: true, drop: shapeDrop(result.drop, instance.membership.subaccount_id) };
}

export function acceptSuggestedDrop({ verseId, userId, body, url = null, kind = null }) {
  return createDrop({ verseId, userId, kind: kind || (url ? "link" : "note"), body, url, source: "suggestion_accept" });
}

export async function listDrops({ verseId, userId = null, limit = HEARTH_LIMITS.recentDrops }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const rows = await model.listDropsForVerse({ verseId, status: "visible", limit });
  return { ok: true, drops: rows.map((d) => shapeDrop(d, instance.membership?.subaccount_id ?? null)) };
}

export async function editOwnDrop({ verseId, userId, dropId, kind, body, url }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canCreateHearthDrop(instance.membership)) return fail("FORBIDDEN", "membership required to edit a drop", 403);
  const drop = await model.getDropById({ dropId, verseId });
  if (!drop) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  const subaccountId = Number(instance.membership.subaccount_id);
  if (Number(drop.subaccount_id) !== subaccountId) return fail("FORBIDDEN", "you can edit only your own drop", 403);
  const valid = validateDropInput({
    kind: kind ?? drop.kind,
    body: body !== undefined ? body : drop.body,
    url: url !== undefined ? url : drop.url,
  });
  if (!valid.ok) return fail(valid.code, valid.error, 422);
  const updated = await model.updateOwnedDrop({
    dropId,
    verseId,
    subaccountId,
    patch: { ...valid.value, edited_at: new Date().toISOString() },
  });
  if (!updated) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_EDITED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: subaccountId,
    dropId,
    extra: { kind: updated.kind },
  });
  return { ok: true, drop: shapeDrop(updated, subaccountId), edited: true };
}

export async function deleteOwnDrop({ verseId, userId, dropId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canCreateHearthDrop(instance.membership)) return fail("FORBIDDEN", "membership required to remove a drop", 403);
  const drop = await model.getDropById({ dropId, verseId });
  if (!drop) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  const subaccountId = Number(instance.membership.subaccount_id);
  if (Number(drop.subaccount_id) !== subaccountId) return fail("FORBIDDEN", "you can remove only your own drop", 403);
  const removed = await model.deleteOwnedDrop({ dropId, verseId, subaccountId });
  if (!removed.ok) {
    if (removed.code === model.HEARTH_GA_TABLES_ABSENT) return fail("HEARTH_GA_TABLES_ABSENT", "Hearth GA tables are not applied yet", 503);
    return fail(removed.code || "DROP_DELETE_FAILED", "could not remove this drop", 400);
  }
  if (!removed.removed) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_REMOVED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: subaccountId,
    dropId,
  });
  return { ok: true, removed: true, dropId: String(dropId) };
}

export async function hideDrop({ verseId, userId, dropId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageHearth(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to hide a drop", 403);
  const drop = await model.getDropById({ dropId, verseId });
  if (!drop) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  const updated = await model.updateDropRow({ dropId, verseId, patch: { status: "hidden" } });
  if (!updated) return fail("HEARTH_GA_TABLES_ABSENT", "Hearth GA tables are not applied yet", 503);
  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_HIDDEN,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership?.subaccount_id ?? null,
    dropId,
  });
  return { ok: true, drop: shapeDrop(updated, instance.membership?.subaccount_id ?? null) };
}

// ─── Pinned Drop ────────────────────────────────────────────────────────────

export async function getPinnedDrop({ verseId, userId = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const pinned = await readActivePinnedDrop({
    verseId,
    recipeInstanceId: instance.recipeInstanceId,
    viewerSubaccountId: instance.membership?.subaccount_id ?? null,
  });
  return { ok: true, ...pinned };
}

export async function pinTarget({ verseId, userId, targetType, targetId, label = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageHearth(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to pin room focus", 403);

  const valid = validatePinInput({ targetType, targetId, label });
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const target = await resolvePinTarget({
    verseId,
    targetType: valid.value.targetType,
    targetId: valid.value.targetId,
    viewerSubaccountId: instance.membership?.subaccount_id ?? null,
  });
  if (!target.ok) return target;

  const removed = await model.deactivateActivePins({
    verseId,
    recipeInstanceId: instance.recipeInstanceId,
    unpinnedBy: instance.membership.subaccount_id,
  });
  if (!removed.ok) return fail("HEARTH_GA_TABLES_ABSENT", "Hearth GA tables are not applied yet", 503);

  const result = await model.insertPin({
    verse_id: Number(verseId),
    recipe_instance_id: instance.recipeInstanceId,
    target_type: valid.value.targetType,
    target_id: valid.value.targetId,
    label: valid.value.label || target.targetSummary || null,
    status: "active",
    created_by: instance.membership.subaccount_id ?? null,
  });
  if (!result.ok) return fail("HEARTH_GA_TABLES_ABSENT", "Hearth GA tables are not applied yet", 503);

  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_PINNED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id,
    pinId: result.pin.id,
    targetType: valid.value.targetType,
    targetId: valid.value.targetId,
    extra: { replacedCount: removed.removed.length },
  });
  return {
    ok: true,
    pin: shapePin(result.pin, target.rawTarget),
    target: {
      type: valid.value.targetType,
      label: shapePin(result.pin, target.rawTarget).targetTypeLabel,
      summary: target.targetSummary,
      object: target.target,
    },
    replaced: removed.removed.map((p) => shapePin(p)),
  };
}

export async function unpin({ verseId, userId, pinId = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageHearth(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to unpin room focus", 403);

  const active = pinId
    ? await model.getPinById({ pinId, verseId })
    : await model.getActivePin({ verseId, recipeInstanceId: instance.recipeInstanceId });
  if (!active || active.status !== "active") return fail("PIN_NOT_FOUND", "active pin not found in this verse", 404);

  const removed = await model.unpinById({ pinId: active.id, verseId, unpinnedBy: instance.membership.subaccount_id });
  if (!removed) return fail("PIN_NOT_FOUND", "active pin not found in this verse", 404);

  await emitHearthEvent({
    event: HEARTH_EVENTS.DROP_UNPINNED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id,
    pinId: removed.id,
    targetType: removed.target_type,
    targetId: removed.target_id,
  });
  return { ok: true, pin: shapePin(removed) };
}

// ─── Moderation target ──────────────────────────────────────────────────────

export async function getDropModerationTarget({ verseId, dropId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const drop = await model.getDropById({ dropId, verseId });
  if (!drop) return fail("DROP_NOT_FOUND", "drop not found in this verse", 404);
  const target = resolveDropModerationTarget({
    verseId,
    recipeInstanceId: instance.recipeInstanceId,
    drop,
    navTarget: instance.instanceContext.navTarget,
  });
  return { ok: target.ok, target };
}

// ─── Analytics / setup / support / Host Steward ─────────────────────────────

async function readModerationSummary(verseId) {
  const summary = await getModerationSummary({ verseId }).catch(() => null);
  const queueSize = Number(summary?.open_reports || 0)
    + Number(summary?.reviewing_reports || 0)
    + Number(summary?.escalated_reports || 0);
  return {
    available: summary?.available !== false,
    queueSize,
    summary,
  };
}

export async function getHearthGAState({ verseId, userId = null, includeHost = true }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;

  const viewerSubaccountId = instance.membership?.subaccount_id ?? null;
  const canManage = canManageHearth(instance.membership, instance.customRoles);
  const canDrop = canCreateHearthDrop(instance.membership);

  const [
    availability,
    drops,
    pinned,
    promptAnalytics,
    ambientAnalytics,
    traceAnalytics,
    promptComplete,
    moodComplete,
    inviteCount,
    moderation,
    activeMemberCount,
  ] = await Promise.all([
    model.getTableAvailability(),
    model.listDropsForVerse({ verseId, status: "visible", limit: HEARTH_LIMITS.recentDrops }),
    readActivePinnedDrop({ verseId, recipeInstanceId: instance.recipeInstanceId, viewerSubaccountId }),
    promptService.getPromptAnalytics({ verseId }).catch(() => ({ ok: false, summary: {} })),
    ambientService.getAmbientAnalytics({ verseId }).catch(() => ({ ok: false, summary: {} })),
    traceService.getTraceAnalytics({ verseId }).catch(() => ({ ok: false, summary: {} })),
    promptService.isFirstPromptComplete({ verseId }).catch(() => ({ complete: false })),
    ambientService.isMoodSetComplete({ verseId }).catch(() => ({ complete: false })),
    model.countInviteRows({ verseId }).catch(() => ({ available: false, count: 0 })),
    readModerationSummary(verseId),
    model.getActiveMemberCount(verseId),
  ]);

  const gaAnalytics = summarizeHearthGAAnalytics({
    drops,
    activePin: pinned.pin,
    activeMemberCount,
    moderationQueueSize: moderation.queueSize,
  });
  const supportState = buildHearthSupportState({
    promptAvailable: promptAnalytics.ok !== false,
    hasPrompt: Number(promptAnalytics.summary?.livePromptCount || 0) > 0,
    ambientAvailable: ambientAnalytics.ok !== false,
    hasMood: ambientAnalytics.summary?.hasMood === true,
    traceAvailable: traceAnalytics.ok !== false,
    dropAvailable: availability.drops,
    pinAvailable: availability.pins,
    moderationAvailable: moderation.available,
    inviteAvailable: inviteCount.available,
    moderationQueueSize: moderation.queueSize,
  });

  const setup = {
    firstPromptComplete: promptComplete.complete === true,
    moodSetComplete: moodComplete.complete === true,
    inviteFirstMembersComplete: inviteCount.count > 0,
    pinFocusComplete: !!pinned.pin && !pinned.hiddenTarget,
    firstDropComplete: drops.length > 0,
    roomActivatedComplete: Number(traceAnalytics.summary?.traceCount || 0) > 0,
    inviteCount: inviteCount.count,
  };

  const analytics = {
    ...promptAnalytics.summary,
    ...ambientAnalytics.summary,
    ...traceAnalytics.summary,
    ...gaAnalytics,
    supportState,
  };

  const hostSteward = includeHost && canManage
    ? {
        available: true,
        health: {
          livePrompt: Number(promptAnalytics.summary?.livePromptCount || 0) > 0,
          moodSet: ambientAnalytics.summary?.hasMood === true,
          traceCount: Number(traceAnalytics.summary?.traceCount || 0),
          responseCount: Number(promptAnalytics.summary?.promptResponseCount || 0),
          responderCount: Number(promptAnalytics.summary?.promptResponderCount || 0),
          pinnedDropPresent: !!pinned.pin && !pinned.hiddenTarget,
          softDropCount: drops.length,
          activeMemberCount,
          moderationQueueSize: moderation.queueSize,
          lastActivityAt: drops[0]?.created_at || null,
        },
        setup,
        supportState,
        moderation: {
          available: moderation.available,
          queueSize: moderation.queueSize,
          summary: moderation.summary,
        },
        invite: {
          available: inviteCount.available,
          inviteCount: inviteCount.count,
        },
      }
    : null;

  return {
    ok: true,
    viewer: {
      isMember: !!instance.membership,
      role: instance.membership?.role || null,
      subaccountId: viewerSubaccountId,
      canManage,
      canDrop,
    },
    drops: drops.map((d) => shapeDrop(d, viewerSubaccountId)),
    pinnedDrop: pinned,
    analytics,
    setup,
    supportState,
    hostSteward,
    availability,
  };
}

export async function getHostSteward({ verseId, userId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageHearth(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required for Host Steward", 403);
  const state = await getHearthGAState({ verseId, userId, includeHost: true });
  if (!state.ok) return state;
  await emitHearthEvent({
    event: HEARTH_EVENTS.HOST_PANEL_VIEWED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership?.subaccount_id ?? null,
  });
  return { ok: true, hostSteward: state.hostSteward, supportState: state.supportState, setup: state.setup, analytics: state.analytics };
}

export { HEARTH_EVENTS };
