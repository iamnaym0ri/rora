// HYBRID CLUB — Phase 5 Open Hours Cadence Service (backend, orchestration)
// Owner: the Cadence / Scheduler primitive for Open Hours — the layer that turns
//   a Prompt into a recurring Ritual (blueprint §5.2.4: "A Ritual is a Prompt
//   with a Cadence"). This is Phase 5 in the construction track; it corresponds
//   to blueprint §10 Phase 4 — Cadence / Scheduler.
//
// Responsibilities:
//   * instance-native CRUD over verse_cadences / verse_cadence_runs (every read
//     + write requires verseId; never templateKey);
//   * the owner/cohost permission matrix (cadencePolicy.canManageCadence);
//   * the ritual lifecycle state machine — spawn a verse_prompts row on cadence
//     (cadence_id set, status='live', opens_at/closes_at populated), close the
//     prior live ritual, close due rituals, advance next_run_at — built ON the
//     Prompt Engine table (one verse_prompts serves both recipes; never forked);
//   * a run-log idempotency backstop (UNIQUE(cadence_id, scheduled_for));
//   * live-seed-at-creation for Open Hours (a real cadence row + a live first
//     ritual at t=0 so the room has a heartbeat at population 1);
//   * the This-Week read model + the live countdown (derived from closes_at);
//   * instance-native event + analytics hooks (canonical instance context →
//     owner-audit sink; never a predefined-only key, never aesthetic_club);
//   * the cadence moderation target;
//   * the reminder/inbox payload (controlled event only — delivery deferred).
//
// Hearth is NEVER touched: every ritual-prompt query is cadence-linked
// (cadence_id IS NOT NULL); Hearth's always-on prompts (cadence_id NULL) are
// out of scope here.
//
// See: docs/blueprint.md §5.2.4 + §8.3 · docs/parkingLot.md §7–§16
//      docs/RECIPE_ERA_ARCHIVE.md (manifest maps the historical Open Hours report)

import { logger } from "../../shared/logger.js";
import * as model from "./cadenceModel.js";
import {
  validateCadenceConfig,
  canManageCadence,
  canRespondToRitual,
  computeNextRunAt,
  computeCountdown,
  buildThisWeekSchedule,
  resolveSeedCadences,
  resolveCadenceModerationTarget,
  buildCadenceEventPayload,
  buildRitualReminderPayload,
  summarizeCadenceAnalytics,
  buildCadenceSupportState,
  CADENCE_EVENTS,
  coerceId,
} from "./cadencePolicy.js";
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
import { getOpenHoursGAState } from "../openHoursGA/openHoursGAService.js";
import { removeOpenHoursCadenceResourceLinks } from "../resources/verseResourceService.js";

function fail(code, error, httpStatus = 400) {
  return { ok: false, code, error, httpStatus };
}

// ─── Instance context (shared shape with the Prompt Engine) ──────────────────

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

// ─── Event hook (instance-native, owner-audit sink) ──────────────────────────

// A cadence is not only a schedule. It carries `name` and
// `prompt_template_text` — host-authored text that every ritual it opens
// republishes — which is exactly why `verseModerationService` has had a
// `cadence` moderation target since Hybrid Club Phase 5. Pause, resume, skip
// and force-open change WHEN it runs, not WHAT it says, so they are not
// observed; only the two events that can change the text are.
const CADENCE_CONTENT_CHANGE = Object.freeze({
  [CADENCE_EVENTS.CADENCE_CREATED]: CONTENT_CHANGE.CREATED,
  [CADENCE_EVENTS.CADENCE_UPDATED]: CONTENT_CHANGE.UPDATED,
});

async function emitCadenceEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, cadenceId = null, promptId = null, extra = {} }) {
  // PHASE 5b.1 — content lifecycle observation, on this module's ONE existing
  // audit seam. Guarded and fire-and-forget: the seam is `await`ed by every
  // caller, so an escaping throw would fail an operation that already succeeded.
  try {
    const contentChange = CADENCE_CONTENT_CHANGE[event];
    if (contentChange && cadenceId) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.CADENCE,
        contentId: String(cadenceId),
        change: contentChange,
        actorUserId,
        actorSubaccountId,
        recipeInstanceId: instanceContext?.recipeInstanceId || null,
      });
    }
  } catch (err) {
    logger.warn({ err, verseId, event }, "content event emission threw (non-fatal)");
  }
  const payload = buildCadenceEventPayload({ event, instance: instanceContext || {}, cadenceId, promptId, actorSubaccountId, actorUserId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actorSubaccountId,
      actionType: `cadence.${event}`,
      targetType: promptId ? "ritual_prompt" : "cadence",
      targetId: promptId || cadenceId || String(verseId),
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitCadenceEvent failed (non-fatal)");
  }
  return payload;
}

// ─── Internal: spawn one live ritual prompt for a cadence ────────────────────
//
// Closes any prior live ritual for the verse first (one-live-ritual rule;
// Hearth's always-on prompt is never touched — the model filters
// cadence_id IS NOT NULL), then inserts the new live verse_prompts row from the
// cadence template. Emits ritual_closed (per prior) + ritual_opened + a
// controlled reminder payload event. Pure of scheduling decisions — the caller
// owns next_run_at / run-log bookkeeping.
async function spawnRitualPrompt({ cadence, verseId, recipeInstanceId, scheduledForMs, instanceContext, actorUserId = null, actorSubaccountId = null }) {
  // Close prior live ritual(s) for this verse.
  const prior = await model.listLiveRitualPrompts({ verseId });
  for (const p of prior) {
    await model.updateRitualPromptRow({ promptId: p.id, verseId, patch: { status: "closed" } });
    await emitCadenceEvent({ event: CADENCE_EVENTS.RITUAL_CLOSED, verseId, instanceContext, actorUserId, actorSubaccountId, cadenceId: cadence.id, promptId: p.id, extra: { reason: "superseded" } });
  }

  const opensAt = new Date(scheduledForMs).toISOString();
  const closesAt = new Date(scheduledForMs + (Number(cadence.duration_minutes) || 240) * 60000).toISOString();
  const row = await model.insertRitualPrompt({
    verse_id: Number(verseId),
    recipe_instance_id: recipeInstanceId || cadence.recipe_instance_id || null,
    text: cadence.prompt_template_text,
    response_shape: cadence.response_shape || "word",
    response_options: cadence.response_options || [],
    status: "live",
    opens_at: opensAt,
    closes_at: closesAt,
    cadence_id: cadence.id,
    created_by: cadence.created_by != null ? Number(cadence.created_by) : (actorSubaccountId != null ? Number(actorSubaccountId) : null),
  });
  if (!row) return { ok: false, code: "PROMPT_TABLES_ABSENT" };

  await emitCadenceEvent({ event: CADENCE_EVENTS.RITUAL_OPENED, verseId, instanceContext, actorUserId, actorSubaccountId, cadenceId: cadence.id, promptId: row.id, extra: { opensAt, closesAt } });

  // Reminder/inbox hook (blueprint §11): build + record the ritual_opening
  // payload as a controlled owner-audit event. No user-facing delivery yet
  // (supportState.reminders = 'deferred').
  const reminder = buildRitualReminderPayload({ instance: instanceContext, cadenceId: cadence.id, promptId: row.id, opensAt, closesAt });
  await emitCadenceEvent({ event: CADENCE_EVENTS.RITUAL_REMINDER_EMITTED, verseId, instanceContext, actorUserId, actorSubaccountId, cadenceId: cadence.id, promptId: row.id, extra: { reminder } });

  return { ok: true, prompt: row, reminder };
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function getCadencesForVerse({ verseId, recipeInstanceId = null }) {
  const cadences = await model.listCadencesForVerse({ verseId, recipeInstanceId });
  return { ok: true, cadences };
}

export async function getActiveCadenceForVerse({ verseId, recipeInstanceId = null }) {
  const cadence = await model.getActiveCadenceForVerse({ verseId, recipeInstanceId });
  return { ok: true, cadence };
}

export async function getLiveRitualForVerse({ verseId, recipeInstanceId = null, now = Date.now() }) {
  const prompt = await model.getLiveRitualPrompt({ verseId, recipeInstanceId });
  const countdown = computeCountdown({ closesAt: prompt?.closes_at || null, now });
  let responseCount = 0;
  if (prompt) {
    const counts = await model.countResponsesForPrompts({ verseId, promptIds: [prompt.id] });
    responseCount = counts[String(prompt.id)] || 0;
  }
  return {
    ok: true,
    ritual: prompt
      ? {
          promptId: String(prompt.id),
          cadenceId: prompt.cadence_id ? String(prompt.cadence_id) : null,
          text: prompt.text,
          responseShape: prompt.response_shape,
          responseOptions: prompt.response_options || [],
          status: prompt.status,
          opensAt: prompt.opens_at,
          closesAt: prompt.closes_at,
          responseCount,
        }
      : null,
    countdown,
  };
}

export async function getThisWeekSchedule({ verseId, recipeInstanceId = null, now = Date.now() }) {
  const cadence = await model.getActiveCadenceForVerse({ verseId, recipeInstanceId });
  if (!cadence) return { ok: true, schedule: { ok: true, entries: [], timezone: "UTC" }, cadence: null };
  const prompts = await model.listRitualPromptsForVerse({ verseId, limit: 60 });
  const counts = await model.countResponsesForPrompts({ verseId, promptIds: prompts.map((p) => p.id) });
  const withCounts = prompts.map((p) => ({ ...p, responseCount: counts[String(p.id)] || 0 }));
  const schedule = buildThisWeekSchedule({ cadence, prompts: withCounts, now });
  return { ok: true, schedule, cadence };
}

// ─── Cadence CRUD (owner / cohost) ───────────────────────────────────────────

export async function createCadence({ verseId, userId, recipeInstanceId = null, config = {}, openFirstRitual = true }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to set a cadence", 403);

  const valid = validateCadenceConfig(config);
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  // One active cadence per Open Hours verse: archive any existing active one.
  const existing = await model.listCadencesForVerse({ verseId, status: "active" });
  for (const c of existing) {
    await model.updateCadenceRow({ cadenceId: c.id, verseId, patch: { status: "archived" } });
    // HC-R2 — the Open Hours runtime only renders the ACTIVE cadence's
    // materials, so archiving/replacing a cadence orphans its
    // `open_hours_cadence/<id>` resource links. Clean those links up (the
    // verse-owned resource rows stay in the library). Non-fatal + idempotent,
    // mirroring the channel-archive cleanup convention — a cleanup failure must
    // never break cadence replacement.
    try {
      await removeOpenHoursCadenceResourceLinks({
        verseId,
        cadenceId: c.id,
        actor: { userId, subaccountId: instance.membership.subaccount_id ?? null },
        reason: "open_hours_cadence_archived",
      });
    } catch (cleanupErr) {
      logger.warn({ err: cleanupErr, verseId, cadenceId: c.id }, "open_hours_cadence resource cleanup failed (non-fatal)");
    }
  }

  const nowMs = Date.now();
  const nextRunMs = computeNextRunAt({
    recurrenceKind: valid.value.recurrenceKind, openTime: valid.value.openTime,
    timezone: valid.value.timezone, daysOfWeek: valid.value.daysOfWeek, afterMs: nowMs,
  });
  const resolvedRecipeInstanceId = recipeInstanceId || instance.recipeInstanceId || null;
  const inserted = await model.insertCadence({
    verse_id: Number(verseId),
    recipe_instance_id: resolvedRecipeInstanceId,
    name: valid.value.name,
    status: "active",
    timezone: valid.value.timezone,
    recurrence_kind: valid.value.recurrenceKind,
    days_of_week: valid.value.daysOfWeek,
    open_time: valid.value.openTime,
    duration_minutes: valid.value.durationMinutes,
    prompt_template_text: valid.value.promptTemplateText,
    response_shape: valid.value.responseShape,
    response_options: valid.value.responseOptions,
    starts_at: new Date(nowMs).toISOString(),
    next_run_at: nextRunMs != null ? new Date(nextRunMs).toISOString() : null,
    created_by: instance.membership.subaccount_id != null ? Number(instance.membership.subaccount_id) : null,
  });
  if (!inserted.ok) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);

  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_CREATED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId: inserted.cadence.id });

  // Open the first ritual immediately so the room is alive at t=0 (population 1).
  let firstPrompt = null;
  if (openFirstRitual) {
    const spawn = await spawnRitualPrompt({
      cadence: inserted.cadence, verseId, recipeInstanceId: resolvedRecipeInstanceId,
      scheduledForMs: nowMs, instanceContext: instance.instanceContext,
      actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id,
    });
    if (spawn.ok) {
      firstPrompt = spawn.prompt;
      await model.claimCadenceRun({ cadenceId: inserted.cadence.id, verseId, scheduledFor: new Date(nowMs).toISOString() }).catch(() => {});
      await model.updateCadenceRow({ cadenceId: inserted.cadence.id, verseId, patch: { last_run_at: new Date(nowMs).toISOString() } });
    }
  }
  return { ok: true, cadence: inserted.cadence, firstPromptId: firstPrompt?.id || null };
}

export async function updateCadence({ verseId, userId, cadenceId, patch = {} }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);

  const merged = {
    name: patch.name ?? cadence.name,
    recurrenceKind: patch.recurrenceKind ?? patch.recurrence_kind ?? cadence.recurrence_kind,
    timezone: patch.timezone ?? cadence.timezone,
    openTime: patch.openTime ?? patch.open_time ?? cadence.open_time,
    daysOfWeek: patch.daysOfWeek ?? patch.days_of_week ?? cadence.days_of_week,
    durationMinutes: patch.durationMinutes ?? patch.duration_minutes ?? cadence.duration_minutes,
    promptTemplateText: patch.promptTemplateText ?? patch.prompt_template_text ?? cadence.prompt_template_text,
    responseShape: patch.responseShape ?? patch.response_shape ?? cadence.response_shape,
    responseOptions: patch.responseOptions ?? patch.response_options ?? cadence.response_options,
  };
  const valid = validateCadenceConfig(merged);
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const nextRunMs = cadence.status === "active"
    ? computeNextRunAt({ recurrenceKind: valid.value.recurrenceKind, openTime: valid.value.openTime, timezone: valid.value.timezone, daysOfWeek: valid.value.daysOfWeek, afterMs: Date.now() })
    : null;

  const updated = await model.updateCadenceRow({
    cadenceId, verseId,
    patch: {
      name: valid.value.name,
      timezone: valid.value.timezone,
      recurrence_kind: valid.value.recurrenceKind,
      days_of_week: valid.value.daysOfWeek,
      open_time: valid.value.openTime,
      duration_minutes: valid.value.durationMinutes,
      prompt_template_text: valid.value.promptTemplateText,
      response_shape: valid.value.responseShape,
      response_options: valid.value.responseOptions,
      ...(cadence.status === "active" ? { next_run_at: nextRunMs != null ? new Date(nextRunMs).toISOString() : null } : {}),
    },
  });
  if (!updated) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);
  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_UPDATED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId });
  return { ok: true, cadence: updated };
}

export async function pauseCadence({ verseId, userId, cadenceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  const updated = await model.updateCadenceRow({ cadenceId, verseId, patch: { status: "paused", paused_at: new Date().toISOString(), next_run_at: null } });
  if (!updated) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);
  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_PAUSED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId });
  return { ok: true, cadence: updated };
}

export async function resumeCadence({ verseId, userId, cadenceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  const nextRunMs = computeNextRunAt({ recurrenceKind: cadence.recurrence_kind, openTime: cadence.open_time, timezone: cadence.timezone, daysOfWeek: cadence.days_of_week, afterMs: Date.now() });
  const updated = await model.updateCadenceRow({ cadenceId, verseId, patch: { status: "active", paused_at: null, next_run_at: nextRunMs != null ? new Date(nextRunMs).toISOString() : null } });
  if (!updated) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);
  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_RESUMED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId });
  return { ok: true, cadence: updated };
}

export async function skipNextCadence({ verseId, userId, cadenceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  if (cadence.status !== "active") return fail("CADENCE_NOT_ACTIVE", "only an active cadence can skip", 409);

  // The currently-scheduled occurrence becomes the skipped one; advance
  // next_run_at to the occurrence AFTER it so the scheduler never spawns it.
  const currentNext = cadence.next_run_at ? new Date(cadence.next_run_at).getTime() : Date.now();
  const advancedMs = computeNextRunAt({ recurrenceKind: cadence.recurrence_kind, openTime: cadence.open_time, timezone: cadence.timezone, daysOfWeek: cadence.days_of_week, afterMs: currentNext });
  const updated = await model.updateCadenceRow({
    cadenceId, verseId,
    patch: { skipped_until: new Date(currentNext).toISOString(), next_run_at: advancedMs != null ? new Date(advancedMs).toISOString() : null },
  });
  if (!updated) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);
  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_SKIPPED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId, extra: { skippedUntil: updated.skipped_until, nextRunAt: updated.next_run_at } });
  return { ok: true, cadence: updated };
}

export async function forceOpenCadence({ verseId, userId, cadenceId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);

  const nowMs = Date.now();
  const spawn = await spawnRitualPrompt({
    cadence, verseId, recipeInstanceId: instance.recipeInstanceId,
    scheduledForMs: nowMs, instanceContext: instance.instanceContext,
    actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id,
  });
  if (!spawn.ok) return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
  // Record a run-log row (best-effort) + advance the cadence forward.
  await model.claimCadenceRun({ cadenceId, verseId, scheduledFor: new Date(nowMs).toISOString() }).catch(() => {});
  const nextRunMs = cadence.status === "active"
    ? computeNextRunAt({ recurrenceKind: cadence.recurrence_kind, openTime: cadence.open_time, timezone: cadence.timezone, daysOfWeek: cadence.days_of_week, afterMs: nowMs })
    : null;
  await model.updateCadenceRow({ cadenceId, verseId, patch: { last_run_at: new Date(nowMs).toISOString(), ...(nextRunMs != null ? { next_run_at: new Date(nextRunMs).toISOString() } : {}) } });
  await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_FORCE_OPENED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, cadenceId, promptId: spawn.prompt.id });
  return { ok: true, prompt: spawn.prompt, cadenceId };
}

// ─── Scheduler lifecycle (callable; no auth — runner/probe owned) ────────────

/**
 * Run one tick of a single cadence at `scheduledFor` (default: its next_run_at).
 * Idempotent: the run-log UNIQUE(cadence_id, scheduled_for) makes a repeat call
 * a no-op that returns the already-spawned prompt. Advances next_run_at.
 */
export async function runCadenceOnce({ verseId, cadenceId, scheduledFor = null, actor = null, instanceContext = null }) {
  const instance = instanceContext ? { ok: true, instanceContext, recipeInstanceId: null } : await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  if (cadence.status !== "active") return { ok: true, skipped: true, reason: `cadence ${cadence.status}` };

  const scheduledForMs = scheduledFor ? new Date(scheduledFor).getTime() : (cadence.next_run_at ? new Date(cadence.next_run_at).getTime() : Date.now());
  const scheduledIso = new Date(scheduledForMs).toISOString();

  const claim = await model.claimCadenceRun({ cadenceId, verseId, scheduledFor: scheduledIso });
  if (claim.code === model.CADENCE_TABLES_ABSENT) return fail("CADENCE_TABLES_ABSENT", "Cadence tables are not applied yet", 503);
  if (claim.code === "ALREADY_RAN") {
    // Idempotent no-op: this tick already spawned a prompt.
    const existing = claim.run?.prompt_id ? await model.getLiveRitualPrompt({ verseId }) : null;
    return { ok: true, duplicated: true, prompt: existing, runId: claim.run?.id || null };
  }
  if (!claim.ok) return fail(claim.code || "RUN_CLAIM_FAILED", "could not claim cadence run", 400);

  const ctx = instance.instanceContext;
  const spawn = await spawnRitualPrompt({
    cadence, verseId, recipeInstanceId: cadence.recipe_instance_id || instance.recipeInstanceId,
    scheduledForMs, instanceContext: ctx,
    actorUserId: actor?.userId || null, actorSubaccountId: actor?.subaccountId || cadence.created_by || null,
  });
  if (!spawn.ok) {
    await model.completeCadenceRun({ runId: claim.run.id, status: "error", error: spawn.code });
    return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
  }
  await model.completeCadenceRun({ runId: claim.run.id, promptId: spawn.prompt.id, status: "spawned" });

  // Advance next_run_at past this occurrence.
  const nextRunMs = computeNextRunAt({ recurrenceKind: cadence.recurrence_kind, openTime: cadence.open_time, timezone: cadence.timezone, daysOfWeek: cadence.days_of_week, afterMs: Math.max(Date.now(), scheduledForMs) });
  await model.updateCadenceRow({ cadenceId, verseId, patch: { last_run_at: scheduledIso, next_run_at: nextRunMs != null ? new Date(nextRunMs).toISOString() : null } });

  return { ok: true, prompt: spawn.prompt, runId: claim.run.id, nextRunAt: nextRunMs != null ? new Date(nextRunMs).toISOString() : null };
}

/**
 * Run all due active cadences (next_run_at <= now). The scheduler entry point —
 * called by scripts/jobs/runCadenceScheduler.mjs, by probes, and lazily by the
 * lounge read so a room self-heals even without a deployed cron. dryRun lists
 * what would spawn without writing.
 */
export async function runDueCadences({ now = Date.now(), limit = 100, dryRun = false, verseId = null }) {
  const due = await model.listDueCadences({ now: new Date(now).toISOString(), limit, verseId });
  const results = [];
  for (const c of due) {
    if (dryRun) { results.push({ cadenceId: String(c.id), verseId: Number(c.verse_id), wouldSpawnFor: c.next_run_at }); continue; }
    try {
      const out = await runCadenceOnce({ verseId: c.verse_id, cadenceId: c.id, scheduledFor: c.next_run_at });
      results.push({ cadenceId: String(c.id), verseId: Number(c.verse_id), ok: out.ok, promptId: out.prompt?.id || null, duplicated: !!out.duplicated, skipped: !!out.skipped });
    } catch (err) {
      logger.warn({ err, cadenceId: c.id, verseId: c.verse_id }, "runDueCadences: cadence tick failed");
      results.push({ cadenceId: String(c.id), verseId: Number(c.verse_id), ok: false, error: err?.message });
    }
  }
  return { ok: true, dryRun, dueCount: due.length, processed: results.length, results };
}

/**
 * Close every live ritual prompt whose window has elapsed (closes_at <= now).
 * Cadence prompts only — Hearth's always-on prompts are never closed here.
 */
export async function closeDueRitualPrompts({ now = Date.now(), limit = 200, verseId = null }) {
  const due = await model.listDueToCloseRituals({ now: new Date(now).toISOString(), limit, verseId });
  const closed = [];
  for (const p of due) {
    const updated = await model.updateRitualPromptRow({ promptId: p.id, verseId: p.verse_id, patch: { status: "closed" } });
    if (updated) {
      closed.push(String(p.id));
      const ctx = buildInstanceContext({ verseRow: { verse_id: p.verse_id }, recipeInstance: p.recipe_instance_id ? { id: p.recipe_instance_id } : null });
      await emitCadenceEvent({ event: CADENCE_EVENTS.RITUAL_CLOSED, verseId: p.verse_id, instanceContext: ctx, cadenceId: p.cadence_id, promptId: p.id, extra: { reason: "window_elapsed" } });
    }
  }
  return { ok: true, closed: closed.length, promptIds: closed };
}

// ─── Lounge read (Open Hours Today) ──────────────────────────────────────────
//
// The single read the Open Hours frontend calls. Lazily heals the lifecycle
// (close due rituals + spawn due cadences) so the countdown is honest and the
// room stays alive at population 1 even without a deployed cron, then returns
// the live ritual + countdown + This-Week + cadence + support + analytics.
// Phase 6 extends this same read with Open Hours GA state (archive/streaks/
// featured-response/broadcast sampling) so the frontend still has one live
// Today payload and never renders manifest seeds as live rows.
export async function getOpenHoursTodayState({ verseId, userId = null, now = Date.now(), heal = true }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const { recipeInstanceId, membership, customRoles, instanceContext } = instance;

  if (heal) {
    await closeDueRitualPrompts({ now, verseId }).catch(() => {});
    await runDueCadences({ now, verseId }).catch(() => {});
  }

  const [{ ritual, countdown }, weekOut, analyticsOut, activeMemberCount] = await Promise.all([
    getLiveRitualForVerse({ verseId, recipeInstanceId, now }),
    getThisWeekSchedule({ verseId, recipeInstanceId, now }),
    getCadenceAnalytics({ verseId, now }),
    model.getActiveMemberCount(verseId),
  ]);
  const cadence = weekOut.cadence || (await model.getActiveCadenceForVerse({ verseId, recipeInstanceId }));
  const availability = await model.getTableAvailability();

  const supportState = buildCadenceSupportState({
    cadenceAvailable: availability.cadences,
    activeCadenceCount: analyticsOut.summary?.activeCadenceCount || 0,
    hasLiveRitual: !!ritual,
    nextRitualAt: analyticsOut.summary?.nextRitualAt || cadence?.next_run_at || null,
    schedulerDeployed: false,
    promptAvailable: true,
  });
  const gaOut = await getOpenHoursGAState({
    verseId,
    userId,
    recipeInstanceId,
    cadence,
    liveRitual: ritual,
    modeKey: instance.recipeInstance?.mode_key || null,
    now,
  }).catch((err) => {
    logger.warn({ err, verseId }, "Open Hours GA state failed (non-fatal)");
    return { ok: false, ga: null };
  });
  const ga = gaOut?.ok ? gaOut.ga : null;
  const hasAnyOpenHoursResponse =
    (ga?.responseSampling?.totalCount || 0) > 0 ||
    (ga?.archive?.items || []).some((item) => Number(item.responseCount || 0) > 0) ||
    (!!ga?.streak && ga.streak.state !== "quiet");
  const mergedSupportState = ga?.supportState
    ? {
        ...supportState,
        openHoursArchive: ga.supportState.archive,
        openHoursStreaks: ga.supportState.streaks,
        featuredResponse: ga.supportState.featuredResponse,
        broadcast: ga.supportState.broadcast,
        // Preserve the cadence support-state shape while making the Phase 6
        // reminder/scheduler decision explicit in the same object.
        reminders: ga.supportState.reminders,
        scheduler: { ...supportState.scheduler, ...ga.supportState.scheduler },
      }
    : supportState;

  return {
    ok: true,
    verseId: instanceContext.verseId,
    slug: instanceContext.slug,
    recipeKey: instanceContext.recipeKey || "open_hours",
    recipeInstanceId,
    navTarget: instanceContext.navTarget,
    viewer: {
      subaccountId: membership?.subaccount_id ?? null,
      role: membership?.role || null,
      isMember: !!membership,
      canManageCadence: canManageCadence(membership, customRoles),
      canRespond: canRespondToRitual(membership),
    },
    cadence: cadence
      ? {
          id: String(cadence.id),
          name: cadence.name,
          status: cadence.status,
          recurrenceKind: cadence.recurrence_kind,
          timezone: cadence.timezone,
          openTime: cadence.open_time,
          daysOfWeek: cadence.days_of_week || [],
          durationMinutes: cadence.duration_minutes,
          promptTemplateText: cadence.prompt_template_text,
          responseShape: cadence.response_shape,
          nextRunAt: cadence.next_run_at,
          lastRunAt: cadence.last_run_at,
          skippedUntil: cadence.skipped_until,
        }
      : null,
    liveRitual: ritual,
    countdown,
    thisWeek: weekOut.schedule?.entries || [],
    timezone: weekOut.schedule?.timezone || cadence?.timezone || "UTC",
    analytics: analyticsOut.summary,
    supportState: mergedSupportState,
    archive: ga?.archive || { items: [], count: 0, source: "closed_cadence_prompts", empty: true },
    streak: ga?.streak || null,
    featuredResponse: ga?.featuredResponse || null,
    responseSampling: ga?.responseSampling || { mode: instance.recipeInstance?.mode_key === "broadcast" ? "broadcast" : "club", sampled: false, displayedCount: 0, totalCount: 0, responses: [] },
    gaAvailability: ga?.availability || null,
    setup: {
      cadenceSetComplete: !!cadence,
      firstRitualComplete: !!ritual || (analyticsOut.summary?.closedRitualCount || 0) > 0,
      inviteFirstOpenHourComplete: Number(activeMemberCount || 0) > 1,
      archiveStartedComplete: (ga?.archive?.count || 0) > 0,
      streakStartedComplete: hasAnyOpenHoursResponse,
      featuredResponseComplete: !!ga?.featuredResponse || (ga?.archive?.items || []).some((item) => item.featuredResponse),
    },
  };
}

// ─── Analytics / support / moderation ────────────────────────────────────────

export async function getCadenceAnalytics({ verseId, now = Date.now() }) {
  const [cadences, ritualPrompts] = await Promise.all([
    model.listCadencesForVerse({ verseId }),
    model.listRitualPromptsForVerse({ verseId, limit: 200 }),
  ]);
  const livePromptIds = ritualPrompts.filter((p) => String(p.status) === "live").map((p) => p.id);
  const responses = await model.listResponsesForRitualPrompts({ verseId, promptIds: livePromptIds });
  const due = await model.listDueCadences({ now: new Date(now).toISOString(), verseId }).catch(() => []);
  const summary = summarizeCadenceAnalytics({ cadences, ritualPrompts, responses, dueCount: due.length, now });
  return { ok: true, summary };
}

export async function getCadenceSupportState({ verseId, now = Date.now() }) {
  const [availability, analytics, cadence, ritual] = await Promise.all([
    model.getTableAvailability(),
    getCadenceAnalytics({ verseId, now }),
    model.getActiveCadenceForVerse({ verseId }),
    model.getLiveRitualPrompt({ verseId }),
  ]);
  const supportState = buildCadenceSupportState({
    cadenceAvailable: availability.cadences,
    activeCadenceCount: analytics.summary?.activeCadenceCount || 0,
    hasLiveRitual: !!ritual,
    nextRitualAt: analytics.summary?.nextRitualAt || cadence?.next_run_at || null,
    schedulerDeployed: false,
    promptAvailable: true,
  });
  return { ok: true, supportState, availability };
}

export async function getCadenceModerationTarget({ verseId, cadenceId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const cadence = await model.getCadenceById({ cadenceId, verseId });
  if (!cadence) return fail("CADENCE_NOT_FOUND", "cadence not found in this verse", 404);
  const target = resolveCadenceModerationTarget({ verseId, recipeInstanceId: instance.recipeInstanceId, cadence, navTarget: instance.instanceContext.navTarget });
  return { ok: target.ok, target };
}

// ─── Live-seed-at-creation (Open Hours cadence) ──────────────────────────────
//
// Called by createVerseInstance after the verse + recipe instance + owner
// subaccount exist. For an Open Hours recipe this writes the variant's seed
// cadence (active) and opens the FIRST ritual immediately (a real verse_prompts
// row, cadence_id set, status=live) so the room has a heartbeat at t=0. Hearth
// is NEVER seeded a cadence (resolveSeedCadences returns [] for it). Fail-open:
// a seed failure never blocks verse creation.
export async function seedCadencesForNewVerse({ verseId, recipeInstanceId = null, compiledPayload, manifest = null, ownerSubaccountId = null, ownerUserId = null }) {
  try {
    const payload = compiledPayload || (manifest ? { manifest } : null);
    const seeds = resolveSeedCadences(payload);
    if (seeds.length === 0) return { ok: true, created: [], reason: "no_cadence_seed" };

    const verseRow = await model.getVerseRow(verseId);
    const recipeInstance = recipeInstanceId
      ? { id: recipeInstanceId, verse_id: Number(verseId) }
      : await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    const resolvedRecipeInstanceId = recipeInstanceId || recipeInstance?.id || null;
    const instanceContext = buildInstanceContext({
      verseRow, recipeInstance,
      subaccount: ownerSubaccountId ? { id: ownerSubaccountId, verse_id: Number(verseId), user_id: ownerUserId } : null,
      userId: ownerUserId,
    });

    const created = [];
    const promptIds = [];
    const nowMs = Date.now();
    for (const seed of seeds) {
      const nextRunMs = computeNextRunAt({ recurrenceKind: seed.recurrenceKind, openTime: seed.openTime, timezone: seed.timezone, daysOfWeek: seed.daysOfWeek, afterMs: nowMs });
      const inserted = await model.insertCadence({
        verse_id: Number(verseId),
        recipe_instance_id: resolvedRecipeInstanceId,
        name: seed.name,
        status: "active",
        timezone: seed.timezone,
        recurrence_kind: seed.recurrenceKind,
        days_of_week: seed.daysOfWeek,
        open_time: seed.openTime,
        duration_minutes: seed.durationMinutes,
        prompt_template_text: seed.promptTemplateText,
        response_shape: seed.responseShape,
        response_options: seed.responseOptions,
        starts_at: new Date(nowMs).toISOString(),
        next_run_at: nextRunMs != null ? new Date(nextRunMs).toISOString() : null,
        created_by: ownerSubaccountId != null ? Number(ownerSubaccountId) : null,
      });
      if (!inserted.ok) return { ok: true, created, tablesAbsent: true };
      created.push(inserted.cadence.id);
      await emitCadenceEvent({ event: CADENCE_EVENTS.CADENCE_CREATED, verseId, instanceContext, actorUserId: ownerUserId, actorSubaccountId: ownerSubaccountId, cadenceId: inserted.cadence.id, extra: { source: "starter_seed" } });

      // Open the first ritual immediately (t=0 heartbeat).
      const spawn = await spawnRitualPrompt({
        cadence: inserted.cadence, verseId, recipeInstanceId: resolvedRecipeInstanceId,
        scheduledForMs: nowMs, instanceContext, actorUserId: ownerUserId, actorSubaccountId: ownerSubaccountId,
      });
      if (spawn.ok) {
        promptIds.push(spawn.prompt.id);
        await model.claimCadenceRun({ cadenceId: inserted.cadence.id, verseId, scheduledFor: new Date(nowMs).toISOString() }).catch(() => {});
        await model.updateCadenceRow({ cadenceId: inserted.cadence.id, verseId, patch: { last_run_at: new Date(nowMs).toISOString() } });
      }
    }
    return { ok: true, created, promptIds };
  } catch (err) {
    logger.warn({ err, verseId }, "seedCadencesForNewVerse failed (non-fatal) — verse created without a seed cadence");
    return { ok: false, created: [], error: err?.message };
  }
}

export { CADENCE_EVENTS };
