// HYBRID CLUB — Phase 2 Prompt Engine Service (backend, orchestration)
// Owner: the shared Prompt-Engine primitive (Prompt + Response) for the
//   soft-presence recipes (Hearth always-on, Open Hours later via Cadence).
//
// Responsibilities:
//   * instance-native CRUD over verse_prompts / verse_prompt_responses /
//     verse_prompt_response_reactions (every read + write requires verseId);
//   * the owner/member permission matrix (promptEnginePolicy);
//   * response-shape validation + one-response-per-member upsert;
//   * live-seed-at-creation for Hearth (a real verse_prompts row at t=0);
//   * instance-native event + analytics hooks (canonical event instance
//     context → owner-audit sink; never a predefined-only key, never
//     aesthetic_club identity);
//   * prompt / prompt_response moderation target resolution;
//   * setup-checklist (first-prompt) + suggested-object acceptance.
//
// It NEVER renders manifest seed as live state — the seed is INPUT to the live
// write only; reads always come from live rows by verseId.
//
// See: docs/blueprint.md §5.2.1 · docs/parkingLot.md §5
//      docs/reports/self-verse-recipe-construction/phase-02-prompt-engine-report.md

import { logger } from "../../shared/logger.js";
import * as model from "./promptEngineModel.js";
import {
  validateResponseValue,
  validatePromptDefinition,
  normalizeResponseOptions,
  canManagePrompts,
  canRespond,
  resolveSeedPrompts,
  resolvePromptModerationTarget,
  resolvePromptResponseModerationTarget,
  summarizePromptAnalytics,
  buildPromptEventPayload,
  PROMPT_EVENTS,
  coerceId,
} from "./promptEnginePolicy.js";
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

// ─── Instance context ────────────────────────────────────────────────────────
//
// Build the canonical event/analytics instance context (verseId/slug/recipeKey/
// recipeInstanceId/navTarget) from already-fetched rows, via the Phase 4 pure
// helper. Used to stamp every event + moderation target.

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

/**
 * Resolve the full instance bundle the service operations work from: the verse
 * row, the active recipe instance, the viewer's active membership, and the
 * canonical instance context. Fails closed when the verse does not exist.
 */
async function loadInstance({ verseId, userId = null }) {
  const verseRow = await model.getVerseRow(verseId);
  if (!verseRow) return { ok: false, ...fail("VERSE_NOT_FOUND", "verse not found", 404) };
  const [recipeInstance, membership] = await Promise.all([
    getActiveRecipeInstanceForVerse(verseId).catch(() => null),
    userId ? model.getActiveMembership({ verseId, userId }).catch(() => null) : Promise.resolve(null),
  ]);
  const instanceContext = buildInstanceContext({ verseRow, recipeInstance, membership, userId });
  return {
    ok: true,
    verseRow,
    recipeInstance,
    recipeInstanceId: recipeInstance?.id || null,
    membership,
    // PHASE 6 — the Verse's custom-role definitions travel with the instance so
    // the recipe policy can honour a custom role holding `verse.recipe.configure`.
    customRoles: verseRow.governance?.roles ?? null,
    instanceContext,
  };
}

// ─── Event hook ──────────────────────────────────────────────────────────────
//
// Prompt-Engine events are instance-native: recorded through the owner-audit
// sink (verse_id-keyed, accepts the Prompt-Engine action types) with the FULL
// canonical instance context in metadata. This avoids the predefined-only event
// registry (which would reject these keys) and never writes aesthetic_club
// identity. Fire-and-forget — an event write never blocks a mutation.
// A prompt carries host-authored text; a response carries the member's own
// answer. Both are reviewable, and both are now reportable — the Prompt Engine
// target types have been resolvable by `ensureTargetBelongsToVerse` since
// Hybrid Club Phase 2 and only the database CHECK never learned them.
const PROMPT_CONTENT_CHANGE = Object.freeze({
  [PROMPT_EVENTS.PROMPT_CREATED]: CONTENT_CHANGE.CREATED,
  [PROMPT_EVENTS.PROMPT_LIVE]: CONTENT_CHANGE.CREATED,
  [PROMPT_EVENTS.PROMPT_ARCHIVED]: CONTENT_CHANGE.REMOVED,
  // `prompt_closed` is NOT a removal: a closed prompt is still published and
  // still readable, so re-reviewing it would be work with no change behind it.
});
const RESPONSE_CONTENT_CHANGE = Object.freeze({
  [PROMPT_EVENTS.RESPONSE_CREATED]: CONTENT_CHANGE.CREATED,
  [PROMPT_EVENTS.RESPONSE_EDITED]: CONTENT_CHANGE.UPDATED,
  [PROMPT_EVENTS.RESPONSE_REMOVED]: CONTENT_CHANGE.REMOVED,
});

async function emitPromptEvent({ event, verseId, instanceContext, actorUserId = null, actorSubaccountId = null, promptId = null, responseId = null, extra = {} }) {
  // PHASE 5b.1 — content lifecycle observation, on this module's ONE existing
  // audit seam rather than at each call site. Guarded and fire-and-forget: the
  // seam is `await`ed by every caller, so an escaping throw would fail an
  // operation that already succeeded.
  //
  // A response event names BOTH ids; the response is the authored item, so it
  // wins. Emitting the prompt as well would re-review host text nobody changed.
  try {
    const responseChange = RESPONSE_CONTENT_CHANGE[event];
    const promptChange = PROMPT_CONTENT_CHANGE[event];
    if (responseChange && responseId) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.PROMPT_RESPONSE,
        contentId: String(responseId),
        change: responseChange,
        actorUserId,
        actorSubaccountId,
        recipeInstanceId: instanceContext?.recipeInstanceId || null,
      });
    } else if (promptChange && promptId) {
      observeContentChange({
        verseId,
        contentKind: CONTENT_KIND.PROMPT,
        contentId: String(promptId),
        change: promptChange,
        actorUserId,
        actorSubaccountId,
        recipeInstanceId: instanceContext?.recipeInstanceId || null,
      });
    }
  } catch (err) {
    logger.warn({ err, verseId, event }, "content event emission threw (non-fatal)");
  }
  const payload = buildPromptEventPayload({ event, instance: instanceContext || {}, promptId, responseId, actorSubaccountId, actorUserId, extra });
  try {
    await recordOwnerAuditEvent({
      verseId,
      actorUserId,
      actionType: `prompt.${event}`,
      targetType: responseId ? "prompt_response" : "prompt",
      targetId: responseId || promptId || String(verseId),
      summary: event,
      afterState: payload,
      metadata: payload,
    });
  } catch (err) {
    logger.warn({ err, verseId, event }, "emitPromptEvent failed (non-fatal)");
  }
  return payload;
}

// ─── Reads ───────────────────────────────────────────────────────────────────

export async function getLivePromptForVerse({ verseId, recipeInstanceId = null }) {
  return model.getLivePromptForVerse({ verseId, recipeInstanceId });
}

export async function listPromptsForVerse({ verseId, status = null, limit = 50 }) {
  return model.listPromptsForVerse({ verseId, status, limit });
}

export async function getViewerResponse({ verseId, userId, promptId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!instance.membership) return fail("NOT_A_MEMBER", "membership required", 403);
  const subaccountId = instance.membership.subaccount_id;
  const response = await model.getViewerResponse({ promptId, verseId, subaccountId });
  return { ok: true, response };
}

/**
 * The single read the lounge frontend calls. Returns the live prompt (with
 * normalized options), the viewer's own response, the response count + a small
 * recent-response preview, reaction state, the viewer's permissions, and the
 * Prompt-Engine analytics summary — all from LIVE rows by verseId.
 */
export async function getLoungeState({ verseId, userId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  const { verseRow, recipeInstanceId, membership, customRoles, instanceContext } = instance;

  const recipeKey = instanceContext.recipeKey || null;
  const livePrompt = await model.getLivePromptForVerse({ verseId, recipeInstanceId });

  const viewerCanManage = canManagePrompts(membership, customRoles);
  const viewerCanRespond = canRespond(membership);
  const subaccountId = membership?.subaccount_id ?? null;

  let viewerResponse = null;
  let responseCount = 0;
  let recentResponses = [];
  let reactionByResponse = {};
  if (livePrompt) {
    const [responses, viewer] = await Promise.all([
      model.listResponses({ promptId: livePrompt.id, verseId, limit: 100 }),
      subaccountId ? model.getViewerResponse({ promptId: livePrompt.id, verseId, subaccountId }) : Promise.resolve(null),
    ]);
    responseCount = responses.length;
    viewerResponse = viewer;
    recentResponses = responses.slice(0, 8).map((r) => ({
      id: r.id,
      subaccountId: r.subaccount_id,
      value: r.value,
      createdAt: r.created_at,
      editedAt: r.edited_at,
      isOwn: subaccountId != null && Number(r.subaccount_id) === Number(subaccountId),
    }));
    const reactions = await model.listReactionsForResponses({
      verseId,
      responseIds: recentResponses.map((r) => r.id),
    });
    for (const rx of reactions) {
      const key = String(rx.response_id);
      if (!reactionByResponse[key]) reactionByResponse[key] = { count: 0, viewerReacted: false };
      reactionByResponse[key].count += 1;
      if (subaccountId != null && Number(rx.subaccount_id) === Number(subaccountId)) {
        reactionByResponse[key].viewerReacted = true;
      }
    }
  }

  const analytics = await getPromptAnalytics({ verseId });

  return {
    ok: true,
    verseId: instanceContext.verseId,
    slug: instanceContext.slug,
    recipeKey,
    recipeInstanceId,
    navTarget: instanceContext.navTarget,
    viewer: {
      subaccountId,
      role: membership?.role || null,
      canManage: viewerCanManage,
      canRespond: viewerCanRespond,
      isMember: !!membership,
    },
    livePrompt: livePrompt
      ? {
          id: livePrompt.id,
          text: livePrompt.text,
          responseShape: livePrompt.response_shape,
          responseOptions: normalizeResponseOptions(livePrompt.response_options),
          status: livePrompt.status,
          createdAt: livePrompt.created_at,
        }
      : null,
    viewerResponse: viewerResponse
      ? { id: viewerResponse.id, value: viewerResponse.value, createdAt: viewerResponse.created_at, editedAt: viewerResponse.edited_at }
      : null,
    responseCount,
    recentResponses,
    reactions: reactionByResponse,
    analytics: analytics.summary,
    setup: { firstPromptComplete: (analytics.summary?.promptCount || 0) > 0 },
  };
}

export async function getPromptResponses({ verseId, userId, promptId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!instance.membership) return fail("NOT_A_MEMBER", "membership required to view responses", 403);
  const prompt = await model.getPromptById({ promptId, verseId });
  if (!prompt) return fail("PROMPT_NOT_FOUND", "prompt not found in this verse", 404);
  const responses = await model.listResponses({ promptId, verseId, limit: 200 });
  const reactions = await model.listReactionsForResponses({ verseId, responseIds: responses.map((r) => r.id) });
  const subaccountId = instance.membership.subaccount_id;
  const reactionByResponse = {};
  for (const rx of reactions) {
    const key = String(rx.response_id);
    if (!reactionByResponse[key]) reactionByResponse[key] = { count: 0, viewerReacted: false };
    reactionByResponse[key].count += 1;
    if (subaccountId != null && Number(rx.subaccount_id) === Number(subaccountId)) reactionByResponse[key].viewerReacted = true;
  }
  return {
    ok: true,
    responses: responses.map((r) => ({
      id: r.id,
      subaccountId: r.subaccount_id,
      value: r.value,
      createdAt: r.created_at,
      editedAt: r.edited_at,
      isOwn: subaccountId != null && Number(r.subaccount_id) === Number(subaccountId),
      reactions: reactionByResponse[String(r.id)] || { count: 0, viewerReacted: false },
    })),
  };
}

// ─── Prompt CRUD (owner/cohost) ──────────────────────────────────────────────

export async function createPrompt({ verseId, userId, text, responseShape, responseOptions = [], status = "live", source = "owner_created" }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManagePrompts(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required to create prompts", 403);

  const def = validatePromptDefinition({ text, responseShape, responseOptions });
  if (!def.ok) return fail(def.code, def.error, 422);

  const wantsLive = String(status) === "live";
  // One live prompt per verse: rotating in a new live prompt closes the prior
  // live one (blueprint: rotate = close prior, open new).
  if (wantsLive) {
    const prior = await model.getLivePromptForVerse({ verseId, recipeInstanceId: instance.recipeInstanceId });
    if (prior) {
      await model.updatePromptRow({ promptId: prior.id, verseId, patch: { status: "closed" } });
      await emitPromptEvent({ event: PROMPT_EVENTS.PROMPT_CLOSED, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, promptId: prior.id });
    }
  }

  const row = await model.insertPrompt({
    verse_id: Number(verseId),
    recipe_instance_id: instance.recipeInstanceId,
    text: def.value.text,
    response_shape: def.value.responseShape,
    response_options: def.value.responseOptions,
    status: wantsLive ? "live" : (String(status) === "draft" ? "draft" : "live"),
    opens_at: null,
    closes_at: null,
    cadence_id: null,
    created_by: instance.membership.subaccount_id ?? null,
  });
  if (!row) return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);

  await emitPromptEvent({
    event: row.status === "live" ? PROMPT_EVENTS.PROMPT_LIVE : PROMPT_EVENTS.PROMPT_CREATED,
    verseId, instanceContext: instance.instanceContext, actorUserId: userId,
    actorSubaccountId: instance.membership.subaccount_id, promptId: row.id, extra: { source },
  });
  return { ok: true, prompt: row };
}

export async function updatePrompt({ verseId, userId, promptId, patch = {} }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManagePrompts(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const prompt = await model.getPromptById({ promptId, verseId });
  if (!prompt) return fail("PROMPT_NOT_FOUND", "prompt not found in this verse", 404);

  const next = {};
  if (patch.text != null || patch.responseShape != null || patch.responseOptions != null) {
    const def = validatePromptDefinition({
      text: patch.text != null ? patch.text : prompt.text,
      responseShape: patch.responseShape != null ? patch.responseShape : prompt.response_shape,
      responseOptions: patch.responseOptions != null ? patch.responseOptions : prompt.response_options,
    });
    if (!def.ok) return fail(def.code, def.error, 422);
    next.text = def.value.text;
    next.response_shape = def.value.responseShape;
    next.response_options = def.value.responseOptions;
  }
  const updated = await model.updatePromptRow({ promptId, verseId, patch: next });
  if (!updated) return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
  return { ok: true, prompt: updated };
}

async function setPromptStatus({ verseId, userId, promptId, status, event }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canManagePrompts(instance.membership, instance.customRoles)) return fail("FORBIDDEN", "owner or cohost role required", 403);
  const prompt = await model.getPromptById({ promptId, verseId });
  if (!prompt) return fail("PROMPT_NOT_FOUND", "prompt not found in this verse", 404);
  const updated = await model.updatePromptRow({ promptId, verseId, patch: { status } });
  if (!updated) return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
  await emitPromptEvent({ event, verseId, instanceContext: instance.instanceContext, actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id, promptId });
  return { ok: true, prompt: updated };
}

export function closePrompt({ verseId, userId, promptId }) {
  return setPromptStatus({ verseId, userId, promptId, status: "closed", event: PROMPT_EVENTS.PROMPT_CLOSED });
}
export function archivePrompt({ verseId, userId, promptId }) {
  return setPromptStatus({ verseId, userId, promptId, status: "archived", event: PROMPT_EVENTS.PROMPT_ARCHIVED });
}

// ─── Responses (member) ──────────────────────────────────────────────────────

export async function respondToPrompt({ verseId, userId, promptId, value }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!instance.membership) return fail("NOT_A_MEMBER", "join this verse to respond", 403);
  if (!canRespond(instance.membership)) return fail("NO_SUBACCOUNT", "no member seat resolved for this verse", 403);

  const prompt = await model.getPromptById({ promptId, verseId });
  if (!prompt) return fail("PROMPT_NOT_FOUND", "prompt not found in this verse", 404);
  if (prompt.status === "closed" || prompt.status === "archived") {
    return fail("PROMPT_CLOSED", "this prompt is closed", 409);
  }

  const valid = validateResponseValue({ shape: prompt.response_shape, value, options: prompt.response_options });
  if (!valid.ok) return fail(valid.code, valid.error, 422);

  const subaccountId = instance.membership.subaccount_id;
  const result = await model.upsertResponse({ promptId, verseId, subaccountId, value: valid.value });
  if (!result.ok) {
    if (result.code === "PROMPT_TABLES_ABSENT") return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
    return fail(result.code || "RESPONSE_FAILED", "could not save response", 400);
  }

  await emitPromptEvent({
    event: result.edited ? PROMPT_EVENTS.RESPONSE_EDITED : PROMPT_EVENTS.RESPONSE_CREATED,
    verseId, instanceContext: instance.instanceContext, actorUserId: userId,
    actorSubaccountId: subaccountId, promptId, responseId: result.response.id,
  });
  return { ok: true, response: result.response, edited: result.edited };
}

// editPromptResponse is the same upsert path (one response per member, editable).
export function editPromptResponse(args) {
  return respondToPrompt(args);
}

export async function deletePromptResponse({ verseId, userId, responseId }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canRespond(instance.membership)) return fail("FORBIDDEN", "membership required to remove an answer", 403);

  const response = await model.getResponseById({ responseId, verseId });
  if (!response) return fail("RESPONSE_NOT_FOUND", "response not found in this verse", 404);
  const subaccountId = Number(instance.membership.subaccount_id);
  if (Number(response.subaccount_id) !== subaccountId) {
    return fail("FORBIDDEN", "you can remove only your own answer", 403);
  }

  const result = await model.deleteOwnedResponse({
    responseId,
    promptId: response.prompt_id,
    verseId,
    subaccountId,
  });
  if (!result.ok) {
    if (result.code === "PROMPT_TABLES_ABSENT") return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
    return fail(result.code || "RESPONSE_DELETE_FAILED", "could not remove this answer", 400);
  }
  if (!result.removed) return fail("RESPONSE_NOT_FOUND", "response not found in this verse", 404);

  await emitPromptEvent({
    event: PROMPT_EVENTS.RESPONSE_REMOVED,
    verseId,
    instanceContext: instance.instanceContext,
    actorUserId: userId,
    actorSubaccountId: subaccountId,
    promptId: response.prompt_id,
    responseId,
  });
  return { ok: true, removed: true, responseId: String(responseId) };
}

export async function reactToPromptResponse({ verseId, userId, responseId, reaction = "like" }) {
  const instance = await loadInstance({ verseId, userId });
  if (!instance.ok) return instance;
  if (!canRespond(instance.membership)) return fail("FORBIDDEN", "membership required to react", 403);
  const response = await model.getResponseById({ responseId, verseId });
  if (!response) return fail("RESPONSE_NOT_FOUND", "response not found in this verse", 404);
  const result = await model.toggleResponseReaction({
    responseId, promptId: response.prompt_id, verseId, subaccountId: instance.membership.subaccount_id, reaction,
  });
  if (!result.ok) {
    if (result.code === "PROMPT_TABLES_ABSENT") return fail("PROMPT_TABLES_ABSENT", "Prompt Engine tables are not applied yet", 503);
    return fail(result.code || "REACT_FAILED", "could not react", 400);
  }
  await emitPromptEvent({
    event: PROMPT_EVENTS.RESPONSE_REACTED, verseId, instanceContext: instance.instanceContext,
    actorUserId: userId, actorSubaccountId: instance.membership.subaccount_id,
    promptId: response.prompt_id, responseId, extra: { reacted: result.reacted },
  });
  return { ok: true, reacted: result.reacted, count: result.count };
}

// ─── Suggested object acceptance ─────────────────────────────────────────────
//
// Accept a suggested prompt → create a REAL live verse_prompts row (renders only
// after it exists as a live row). Reuses the owner-gated create path.
export function acceptSuggestedPrompt({ verseId, userId, text, shape, options = [] }) {
  return createPrompt({ verseId, userId, text, responseShape: shape, responseOptions: options, status: "live", source: "suggestion_accept" });
}

// ─── Analytics ───────────────────────────────────────────────────────────────

export async function getPromptAnalytics({ verseId }) {
  const [prompts, responses, memberCount] = await Promise.all([
    model.listPromptsForVerse({ verseId, limit: 200 }),
    model.listResponsesForVerse({ verseId, limit: 5000 }),
    model.getActiveMemberCount(verseId),
  ]);
  const summary = summarizePromptAnalytics({ prompts, responses, memberCount });
  return { ok: true, summary, memberCount };
}

// ─── Setup checklist ─────────────────────────────────────────────────────────
//
// The "write first prompt" task completes ONLY from a real live prompt row keyed
// by verseId (and recipeInstanceId where available) — never from manifest seed.
export async function isFirstPromptComplete({ verseId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return { ok: false, complete: false };
  const prompts = await model.listPromptsForVerse({ verseId, limit: 5 });
  const scoped = instance.recipeInstanceId
    ? prompts.filter((p) => !p.recipe_instance_id || String(p.recipe_instance_id) === String(instance.recipeInstanceId))
    : prompts;
  return { ok: true, complete: scoped.length > 0, promptCount: scoped.length };
}

// ─── Moderation targets ──────────────────────────────────────────────────────

export async function getPromptResponseModerationTarget({ verseId, responseId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const response = await model.getResponseById({ responseId, verseId });
  if (!response) return fail("RESPONSE_NOT_FOUND", "response not found in this verse", 404);
  const prompt = await model.getPromptById({ promptId: response.prompt_id, verseId });
  const target = resolvePromptResponseModerationTarget({
    verseId, recipeInstanceId: instance.recipeInstanceId, prompt, response, navTarget: instance.instanceContext.navTarget,
  });
  return { ok: target.ok, target };
}

export async function getPromptModerationTarget({ verseId, promptId }) {
  const instance = await loadInstance({ verseId });
  if (!instance.ok) return instance;
  const prompt = await model.getPromptById({ promptId, verseId });
  if (!prompt) return fail("PROMPT_NOT_FOUND", "prompt not found in this verse", 404);
  const target = resolvePromptModerationTarget({
    verseId, recipeInstanceId: instance.recipeInstanceId, prompt, navTarget: instance.instanceContext.navTarget,
  });
  return { ok: target.ok, target };
}

// ─── Live-seed-at-creation (Hearth) ──────────────────────────────────────────
//
// Called by createVerseInstance after the verse + recipe instance + owner
// subaccount exist. Writes the variant's seed prompt(s) as LIVE rows. Hearth
// gets exactly one always-on live prompt; Open Hours seeds nothing (no Cadence
// yet — Phase 5). Fail-open: a seed failure never blocks verse creation.
export async function seedLivePromptsForNewVerse({ verseId, recipeInstanceId = null, compiledPayload, ownerSubaccountId = null, ownerUserId = null }) {
  try {
    const seeds = resolveSeedPrompts(compiledPayload);
    if (seeds.length === 0) return { ok: true, created: [], reason: "no_always_on_seed" };

    const verseRow = await model.getVerseRow(verseId);
    const recipeInstance = recipeInstanceId
      ? { id: recipeInstanceId, verse_id: Number(verseId) }
      : await getActiveRecipeInstanceForVerse(verseId).catch(() => null);
    const resolvedRecipeInstanceId = recipeInstanceId || recipeInstance?.id || null;
    const instanceContext = buildInstanceContext({
      verseRow,
      recipeInstance,
      subaccount: ownerSubaccountId ? { id: ownerSubaccountId, verse_id: Number(verseId), user_id: ownerUserId } : null,
      userId: ownerUserId,
    });

    const created = [];
    for (const seed of seeds) {
      const row = await model.insertPrompt({
        verse_id: Number(verseId),
        recipe_instance_id: resolvedRecipeInstanceId,
        text: seed.text,
        response_shape: seed.responseShape,
        response_options: seed.responseOptions,
        status: "live",
        opens_at: null,
        closes_at: null,
        cadence_id: null,
        created_by: ownerSubaccountId != null ? Number(ownerSubaccountId) : null,
      });
      if (row) {
        created.push(row.id);
        await emitPromptEvent({
          event: PROMPT_EVENTS.PROMPT_LIVE, verseId, instanceContext,
          actorUserId: ownerUserId, actorSubaccountId: ownerSubaccountId, promptId: row.id,
          extra: { source: "starter_seed" },
        });
      }
    }
    return { ok: true, created, tablesAbsent: created.length === 0 };
  } catch (err) {
    logger.warn({ err, verseId }, "seedLivePromptsForNewVerse failed (non-fatal) — verse created without a seed prompt");
    return { ok: false, created: [], error: err?.message };
  }
}

export { PROMPT_EVENTS };
