// HYBRID CLUB — Phase 6 Open Hours GA Service (backend, orchestration)
//
// Completes Open Hours on top of the Cadence + Prompt Engine spine:
// archive, streaks, featured responses, broadcast sampling, and honest support
// state. Every read/write is verseId-scoped; no templateKey identity.

import { logger } from "../../shared/logger.js";
import * as gaModel from "./openHoursGAModel.js";
import * as cadenceModel from "../openHoursCadence/cadenceModel.js";
import * as promptModel from "../promptEngine/promptEngineModel.js";
import { canManageCadence } from "../openHoursCadence/cadencePolicy.js";
import { getActiveRecipeInstanceForVerse } from "../services/recipeInstanceService.js";
import { buildEventInstanceContext } from "../../roraArch/services/eventInstanceContext.js";
import { recordOwnerAuditEvent } from "../controlPlane/ownerAuditService.js";
import {
  OPEN_HOURS_GA_EVENTS,
  buildArchiveItems,
  buildOpenHoursGAEventPayload,
  buildOpenHoursGASupportState,
  computeOpenHoursStreak,
  isBroadcastMode,
  sampleResponsesForMode,
  shapeFeaturedResponse,
  text,
} from "./openHoursGAPolicy.js";

function fail(code, error, httpStatus = 400) {
  return { ok: false, code, error, httpStatus };
}

function buildInstanceContext({ verseRow, recipeInstance = null, membership = null, userId = null }) {
  const { eventVerseContext } = buildEventInstanceContext({
    verse: verseRow || null,
    membership: membership || null,
    subaccount: membership?.subaccount_id
      ? { id: membership.subaccount_id, verse_id: verseRow?.verse_id, user_id: userId }
      : null,
    recipeInstance: recipeInstance || null,
    actor: userId ? { userId, subaccountId: membership?.subaccount_id ?? null } : null,
    route: {},
    legacy: { verseType: verseRow?.template_key || null, isPredefined: verseRow?.is_predefined === true },
  });
  return eventVerseContext;
}

async function loadInstance({ verseId, userId = null }) {
  const verseRow = await cadenceModel.getVerseRow(verseId);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  const [recipeInstance, membership] = await Promise.all([
    getActiveRecipeInstanceForVerse(verseId).catch(() => null),
    userId ? cadenceModel.getActiveMembership({ verseId, userId }).catch(() => null) : Promise.resolve(null),
  ]);
  const instanceContext = buildInstanceContext({ verseRow, recipeInstance, membership, userId });
  return {
    ok: true,
    verseRow,
    recipeInstance,
    recipeInstanceId: recipeInstance?.id || null,
    modeKey: recipeInstance?.mode_key || null,
    membership,
    // PHASE 6 — the Verse's custom-role definitions travel with the instance so
    // the recipe policy can honour a custom role holding `verse.recipe.configure`.
    customRoles: verseRow.governance?.roles ?? null,
    instanceContext,
  };
}

async function emitGAEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, cadenceId = null, promptId = null, responseId = null, extra = {} }) {
  const payload = buildOpenHoursGAEventPayload({ event, instance: instanceContext || {}, cadenceId, promptId, responseId, actorUserId, actorSubaccountId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actorSubaccountId,
      actionType: `open_hours.${event}`,
      targetType: responseId ? "open_hours_featured_response" : "open_hours",
      targetId: responseId || promptId || cadenceId || String(verseId),
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitGAEvent failed (non-fatal)");
  }
  return payload;
}

function responseById(responses = []) {
  const map = new Map();
  for (const r of responses) map.set(String(r.id), r);
  return map;
}

function promptById(prompts = []) {
  const map = new Map();
  for (const p of prompts) map.set(String(p.id), p);
  return map;
}

export async function getOpenHoursArchive({ verseId, userId = null, recipeInstanceId = null, modeKey = null, limit = 12 }) {
  const instance = userId ? await loadInstance({ verseId, userId }) : null;
  if (instance && !instance.ok) return instance;
  const resolvedRecipeInstanceId = recipeInstanceId || instance?.recipeInstanceId || null;
  const resolvedModeKey = modeKey || instance?.modeKey || "club";
  const navTarget = instance?.instanceContext?.navTarget || null;

  const prompts = await gaModel.listArchivePromptRows({ verseId, recipeInstanceId: resolvedRecipeInstanceId, limit });
  const promptIds = prompts.map((p) => p.id);
  const [responses, featuredRows] = await Promise.all([
    gaModel.listResponsesForPromptRows({ verseId, promptIds }),
    gaModel.listFeaturedResponsesForPrompts({ verseId, promptIds }),
  ]);
  const items = buildArchiveItems({ prompts, responses, featuredRows, modeKey: resolvedModeKey, navTarget });
  if (instance?.ok) {
    await emitGAEvent({ event: OPEN_HOURS_GA_EVENTS.ARCHIVE_VIEWED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership?.subaccount_id || null, extra: { archiveCount: items.length } });
  }
  return {
    ok: true,
    archive: {
      items,
      count: items.length,
      source: "closed_cadence_prompts",
      empty: items.length === 0,
    },
  };
}

export async function getOpenHoursStreak({ verseId, userId, recipeInstanceId = null, cadence = null, now = Date.now() }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const subaccountId = instance.membership?.subaccount_id || null;
  if (!subaccountId) return { ok: true, streak: null };

  const resolvedRecipeInstanceId = recipeInstanceId || instance.recipeInstanceId || null;
  const activeCadence = cadence || await cadenceModel.getActiveCadenceForVerse({ verseId, recipeInstanceId: resolvedRecipeInstanceId });
  const prompts = await gaModel.listRitualPromptRowsForStreaks({ verseId, recipeInstanceId: resolvedRecipeInstanceId });
  const responses = await gaModel.listResponsesForPromptRows({ verseId, promptIds: prompts.map((p) => p.id), limit: 5000 });
  const summary = computeOpenHoursStreak({
    prompts,
    responses,
    cadence: activeCadence,
    subaccountId,
    recipeInstanceId: resolvedRecipeInstanceId,
    now,
  });
  const persisted = await gaModel.upsertStreakRow({ verseId, subaccountId, recipeInstanceId: resolvedRecipeInstanceId, summary }).catch((err) => {
    logger.warn({ err, verseId, subaccountId }, "Open Hours streak persistence failed (non-fatal)");
    return { ok: false };
  });
  await emitGAEvent({ event: OPEN_HOURS_GA_EVENTS.STREAK_REFRESHED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: subaccountId, extra: { currentStreak: summary.currentStreak, persisted: !!persisted?.ok } });
  return { ok: true, streak: { ...summary, persisted: !!persisted?.ok } };
}

export async function featureResponse({ verseId, userId, responseId, note = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to feature a response", 403);

  const response = await promptModel.getResponseById({ responseId, verseId });
  if (!response) return fail("RESPONSE_NOT_FOUND", "response not found in this verse", 404);
  if (response.status && response.status !== "visible") return fail("RESPONSE_HIDDEN", "hidden ritual responses cannot be featured", 409);
  const prompt = await promptModel.getPromptById({ promptId: response.prompt_id, verseId });
  if (!prompt || !prompt.cadence_id) return fail("NOT_RITUAL_RESPONSE", "only Open Hours ritual responses can be featured", 422);

  const out = await gaModel.upsertFeaturedResponse({
    verse_id: Number(verseId),
    recipe_instance_id: prompt.recipe_instance_id || instance.recipeInstanceId || null,
    cadence_id: prompt.cadence_id,
    prompt_id: prompt.id,
    response_id: response.id,
    featured_by: instance.membership.subaccount_id || null,
    note: text(note, 180) || null,
  });
  if (!out.ok) return fail("OPEN_HOURS_GA_TABLES_ABSENT", "Open Hours GA tables are not applied yet", 503);

  await emitGAEvent({
    event: OPEN_HOURS_GA_EVENTS.RESPONSE_FEATURED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id,
    cadenceId: prompt.cadence_id,
    promptId: prompt.id,
    responseId: response.id,
  });

  return {
    ok: true,
    featuredResponse: shapeFeaturedResponse({ featured: out.featured, response, prompt }),
  };
}

export async function clearFeaturedResponse({ verseId, userId, featureId = null, promptId = null }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManageCadence(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const cleared = await gaModel.clearFeaturedResponse({ verseId, featureId, promptId });
  if (!cleared) return fail("FEATURE_NOT_FOUND", "featured response not found", 404);
  await emitGAEvent({
    event: OPEN_HOURS_GA_EVENTS.RESPONSE_UNFEATURED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id,
    cadenceId: cleared.cadence_id,
    promptId: cleared.prompt_id,
    responseId: cleared.response_id,
  });
  return { ok: true, cleared };
}

export async function getFeaturedResponseModerationTarget({ verseId, featureId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const feature = await gaModel.getFeaturedResponseById({ featureId, verseId });
  if (!feature) return fail("FEATURE_NOT_FOUND", "featured response not found in this verse", 404);
  const response = await promptModel.getResponseById({ responseId: feature.response_id, verseId });
  const prompt = response ? await promptModel.getPromptById({ promptId: response.prompt_id, verseId }) : null;
  if (!response || !prompt) return fail("FEATURE_TARGET_MISSING", "featured response target is not available", 404);
  return {
    ok: true,
    target: {
      targetKind: "open_hours_featured_response",
      verseId: Number(verseId),
      featureId: String(feature.id),
      responseId: String(response.id),
      promptId: String(prompt.id),
      cadenceId: prompt.cadence_id ? String(prompt.cadence_id) : null,
      recipeInstanceId: prompt.recipe_instance_id || instance.recipeInstanceId || null,
      content: response?.value ? String(response.value.text || response.value.option || "") : "",
      navTarget: instance.instanceContext.navTarget,
      usedTemplateKeyIdentity: false,
    },
  };
}

export async function getOpenHoursGAState({
  verseId,
  userId = null,
  recipeInstanceId = null,
  cadence = null,
  liveRitual = null,
  modeKey = null,
  now = Date.now(),
} = {}) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const resolvedRecipeInstanceId = recipeInstanceId || instance.recipeInstanceId || null;
  const resolvedModeKey = modeKey || instance.modeKey || "club";

  const [archiveOut, streakOut, availability] = await Promise.all([
    getOpenHoursArchive({ verseId, recipeInstanceId: resolvedRecipeInstanceId, modeKey: resolvedModeKey, limit: 12 }),
    userId ? getOpenHoursStreak({ verseId, userId, recipeInstanceId: resolvedRecipeInstanceId, cadence, now }) : Promise.resolve({ ok: true, streak: null }),
    gaModel.getTableAvailability(),
  ]);

  const livePromptId = liveRitual?.promptId || liveRitual?.id || null;
  let liveFeatured = null;
  let liveSample = { mode: isBroadcastMode(resolvedModeKey) ? "broadcast" : "club", sampled: false, displayedCount: 0, totalCount: 0, responses: [] };
  if (livePromptId) {
    const [liveResponses, liveFeatures] = await Promise.all([
      gaModel.listResponsesForPromptRows({ verseId, promptIds: [livePromptId], limit: 500 }),
      gaModel.listFeaturedResponsesForPrompts({ verseId, promptIds: [livePromptId] }),
    ]);
    const respMap = responseById(liveResponses);
    const promptMap = promptById(await gaModel.listRitualPromptRowsForStreaks({ verseId, recipeInstanceId: resolvedRecipeInstanceId, limit: 20 }));
    const feature = liveFeatures[0] || null;
    liveFeatured = feature ? shapeFeaturedResponse({ featured: feature, response: respMap.get(String(feature.response_id)), prompt: promptMap.get(String(livePromptId)) }) : null;
    liveSample = sampleResponsesForMode({ responses: liveResponses, modeKey: resolvedModeKey });
  }

  const supportState = buildOpenHoursGASupportState({
    archiveCount: archiveOut.archive?.count || 0,
    hasStreakState: !!streakOut.streak && streakOut.streak.state !== "quiet",
    featuredCount: (archiveOut.archive?.items || []).filter((item) => item.featuredResponse).length + (liveFeatured ? 1 : 0),
    modeKey: resolvedModeKey,
  });

  return {
    ok: true,
    ga: {
      mode: resolvedModeKey,
      archive: archiveOut.archive,
      streak: streakOut.streak,
      featuredResponse: liveFeatured,
      responseSampling: liveSample,
      supportState,
      availability,
    },
  };
}
