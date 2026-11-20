/**
 * Verse Event Service — V1 Unified Event Ingestion
 *
 * Single canonical entry point for all verse hub interactions.
 * Every verse interaction (impression, click, enter, join, dismiss, like, etc.)
 * flows through recordEvent() which atomically updates all learning tables.
 *
 * SELF-VERSE MVP REPAIR — Phase 4: recordEvent no longer validates self-verses
 * against the predefined-only `verse_metadata` registry (which keys on the base
 * template key `aesthetic_club` and therefore either REJECTS self-verses — the
 * live state, `aesthetic_club` is absent from `verse_metadata` — or collapses
 * every self-verse into one bucket). Self-verse events are now validated by live
 * instance identity (verseId + verse row + slug + safe route) and carry a
 * canonical instance context so activity/inbox consumers can re-enter the exact
 * instance. Predefined events keep their existing `verse_metadata` gate and
 * learning-table writes unchanged.
 */

import * as verseEventModel from "../models/verseEventModel.js";
import * as settingsModel from "../models/settingsModel.js";
import { getVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import { recordProfileActivitySafe } from "./verseActivityService.js";
import { emitEnteredVerse, emitJoinedVerse } from "./friendActivityService.js";
import {
  buildEventInstanceContext,
  validateEventInstanceContext,
  looksLikeSelfVerseEvent,
  SELF_VERSE_TEMPLATE_KEY,
} from "./eventInstanceContext.js";
import { logger } from "../../shared/logger.js";
import { invalidateSnapshotCache } from "./recommendationService.js";
import { minorModeOrDefault } from "./minorModeRules.js";

const RANKING_AFFECTING_EVENT_TYPES = new Set([
  "click", "enter", "return", "create", "join", "leave", "like", "unlike", "dismiss", "undismiss",
]);
const TASTE_TRAIT_EVENT_TYPES = new Set([
  "create", "join", "leave", "like", "unlike", "dismiss", "undismiss",
]);

function shortText(value, max = 500) {
  return String(value || "").trim().slice(0, max);
}

function stringList(value, maxItems = 30) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .map((item) => typeof item === "string" ? item : item?.label || item?.name || item?.key)
    .map((item) => shortText(item, 80).toLowerCase())
    .filter(Boolean))]
    .slice(0, maxItems);
}

function truthyKeys(value, maxItems = 30) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value)
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => shortText(key, 80).toLowerCase())
    .filter(Boolean)
    .slice(0, maxItems);
}

/**
 * Persist a compact, server-derived semantic snapshot beside high-value events.
 * It lets later recommendation models replay what a Verse meant when the user
 * chose it even if the Verse is subsequently renamed, archived, or deleted.
 */
function buildRecommendationTraits(verseRow) {
  if (!verseRow || verseRow.is_predefined === true) return null;
  const builder = verseRow.builder_config && typeof verseRow.builder_config === "object"
    ? verseRow.builder_config
    : {};
  const manifest = verseRow.compiled_payload?.manifest;
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest)) return null;
  const recipe = manifest.recipe && typeof manifest.recipe === "object" ? manifest.recipe : {};
  const runtime = manifest.runtime && typeof manifest.runtime === "object" ? manifest.runtime : {};
  const variant = recipe.variant && typeof recipe.variant === "object" ? recipe.variant : {};
  return {
    version: 1,
    source: "server",
    ownerUserId: Number(verseRow.owner_user_id) || null,
    recipeKey: shortText(recipe.key, 80).toLowerCase() || null,
    archetypeKey: shortText(recipe.archetype || runtime.archetype, 80).toLowerCase() || null,
    variantKey: shortText(variant.key, 80).toLowerCase() || null,
    modeKey: shortText(recipe.mode?.key, 80).toLowerCase() || null,
    starterKey: shortText(recipe.starter, 80).toLowerCase() || null,
    tone: shortText(builder.tone, 80).toLowerCase() || null,
    title: shortText(verseRow.compiled_payload?.name || builder.name || verseRow.slug, 160),
    description: shortText(builder.description, 500),
    tagline: shortText(builder.tagline, 240),
    purpose: shortText(builder.purpose, 500),
    tags: stringList(builder.tags),
    topics: stringList(builder.topics),
    interests: stringList(builder.interests),
    categories: stringList(builder.categories),
    variantTopics: stringList([
      ...(Array.isArray(variant.readerTopics) ? variant.readerTopics : []),
      ...(Array.isArray(variant.showcaseTopics) ? variant.showcaseTopics : []),
      ...(Array.isArray(variant.suggestedCluster) ? variant.suggestedCluster : []),
    ]),
    capabilities: [...new Set([
      ...truthyKeys(manifest.capabilities),
      ...truthyKeys(builder.features),
    ])].slice(0, 40),
  };
}

/**
 * Pull canonical instance hints from either top-level params or the (passthrough)
 * `context` object. Callers may supply either; the frontend `/verses/event` route
 * forwards arbitrary `context` fields, while internal callers (joinVerse) pass
 * them top-level.
 */
function readInstanceHints(params = {}, context = {}) {
  const p = params || {};
  const c = context || {};
  const pick = (...names) => {
    for (const name of names) {
      if (p[name] != null && p[name] !== "") return p[name];
      if (c[name] != null && c[name] !== "") return c[name];
    }
    return null;
  };
  const num = (v) => {
    if (v == null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : null;
  };
  const predefinedHint = pick("isPredefined", "is_predefined");
  return {
    verseId: num(pick("verseId", "verse_id")),
    slug: pick("slug", "verseSlug", "verse_slug") ? String(pick("slug", "verseSlug", "verse_slug")).trim() : null,
    templateKey: pick("templateKey", "template_key") ? String(pick("templateKey", "template_key")).trim().toLowerCase() : null,
    subaccountId: num(pick("subaccountId", "subaccount_id", "verseSubaccountId", "verse_subaccount_id")),
    isPredefined: predefinedHint == null ? null : predefinedHint === true || predefinedHint === "true",
  };
}

/** Fetch a verse row by id (preferred) or slug, read-only, never throws. */
async function resolveVerseRowSafe({ verseId, slug }) {
  try {
    const verseModel = await import("../../verseArch/verseModel.js");
    if (verseId != null && typeof verseModel.fetchVerseById === "function") {
      const row = await verseModel.fetchVerseById(verseId);
      if (row) return row;
    }
    if (slug && typeof verseModel.fetchVerseBySlug === "function") {
      const row = await verseModel.fetchVerseBySlug(slug);
      if (row) return row;
    }
  } catch (err) {
    logger.warn({ err, verseId, slug, context: "recordEvent.resolveVerseRow" }, "Self-verse row resolution failed");
  }
  return null;
}

/**
 * Record a verse hub event. This is the ONE function all surfaces call.
 *
 * @param {number} userId
 * @param {object} params
 * @param {string} params.verseKey - The verse identifier (predefined key, or the
 *   base template key `aesthetic_club` for self-verses)
 * @param {string} params.eventType - impression|click|enter|join|dismiss|undismiss|like|unlike|dwell|return
 * @param {string} [params.surface] - Where the event originated (versesHub, overview, messages, search, etc.)
 * @param {object} [params.context] - Additional context (slot, query, referrer, bucket, etc.)
 * @param {number} [params.verseId] - Self-verse instance id (also accepted via context.verseId)
 * @param {string} [params.slug] - Self-verse slug (also accepted via context.slug)
 * @param {boolean} [params.isPredefined] - Optional explicit predefined hint
 * @returns {Promise<{ ok: boolean, verseKey: string, eventType: string, verseContext?: object }>}
 */
export async function recordEvent(userId, params = {}) {
  const collectionStartedAt = new Date().toISOString();
  const { verseKey, eventType, surface = null, context = {} } = params;
  const cleanKey = String(verseKey || "").trim().toLowerCase();
  const cleanType = String(eventType || "").trim().toLowerCase();

  if (!cleanKey) throw new Error("verseKey is required");
  if (!verseEventModel.isValidEventType(cleanType)) {
    throw new Error(`Invalid event type: ${cleanType}`);
  }

  const hints = readInstanceHints(params, context);
  // Release 2.2.19m (iMac 2.2.19l report 5): a Joined-feed card's Enter names a user-made Verse by its id but does not
  // say whether it is predefined (its packet carries no `isPredefined`). Without that hint the event took the
  // predefined path and answered 400 "Unknown verse", so those entries were never recorded. When the hint is missing
  // and an id is given, the Verse's own row decides. An id alone never means user-made: the Aesthetic Verse has one.
  let hintedRow = null;
  if (hints.isPredefined == null && hints.verseId != null) {
    hintedRow = await resolveVerseRowSafe({ verseId: hints.verseId });
    if (typeof hintedRow?.is_predefined === "boolean") hints.isPredefined = hintedRow.is_predefined;
  }
  const isSelfVerse = looksLikeSelfVerseEvent({
    verseKey: cleanKey,
    templateKey: hints.templateKey,
    isPredefined: hints.isPredefined,
  });

  // ─── Validation gate ──────────────────────────────────────────────────────
  // Predefined: DB-driven predefined `verse_metadata` gate (unchanged).
  // Self-verse: live instance identity (NOT the predefined registry).
  let eventContext;
  let recommendationTraits = null;
  let verseTags = [];
  let verseDisplayName = null;
  let verseVisibility = null;

  if (isSelfVerse) {
    const verseRow = hintedRow || await resolveVerseRowSafe({ verseId: hints.verseId, slug: hints.slug });
    eventContext = buildEventInstanceContext({
      verse: verseRow || {
        verse_id: hints.verseId,
        slug: hints.slug,
        template_key: hints.templateKey || cleanKey,
        is_predefined: false,
      },
      subaccount: hints.subaccountId
        ? { id: hints.subaccountId, verse_id: hints.verseId ?? verseRow?.verse_id ?? null, user_id: userId }
        : null,
      actor: { userId },
      // The verse's landing surface comes from its manifest (resolved by the
      // canonical builder). The event `surface` (e.g. "joinVerse") is the event
      // origin, NOT a verse route surface, so it is not used for routing.
      route: {},
      legacy: { verseType: cleanKey },
    });

    const validation = validateEventInstanceContext(eventContext, { requireSafeRoute: true });
    if (!validation.ok) {
      const codes = validation.errors.map((e) => e.code).join(", ");
      const err = new Error(`Self-verse event rejected — incomplete instance identity (${codes})`);
      err.code = "SELF_VERSE_EVENT_IDENTITY_INCOMPLETE";
      err.errors = validation.errors;
      throw err;
    }
    verseDisplayName = String(
      verseRow?.compiled_payload?.name
      || verseRow?.builder_config?.name
      || verseRow?.slug
      || "Verse"
    ).trim();
    verseVisibility = verseRow?.visibility || null;
    recommendationTraits = buildRecommendationTraits(verseRow);
    // Self-verses have no predefined tags; they do not feed the predefined
    // recommender learning tables (see write set below).
    verseTags = [];
  } else {
    // Validate verse exists and is enabled (DB-driven predefined gate)
    const meta = await getVerseMetadata(cleanKey);
    if (!meta) throw new Error(`Unknown verse: ${cleanKey}`);
    if (!meta.isEnabled) throw new Error(`Verse is disabled: ${cleanKey}`);
    verseTags = meta.tags || [];
    verseDisplayName = meta.displayName || meta.name || cleanKey;
    verseVisibility = "public";
    eventContext = buildEventInstanceContext({
      verse: { template_key: cleanKey, slug: cleanKey, is_predefined: true },
      legacy: { verseType: cleanKey, isPredefined: true },
    });
  }

  const verseCtx = {
    ...eventContext.eventVerseContext,
    name: verseDisplayName,
    visibility: verseVisibility,
  };

  // Check personalization privacy: if allowPersonalization is false,
  // skip per-user learning writes (user stats, tag weights).
  // Global momentum stats still update (they are anonymous/aggregate).
  let allowPersonalization = true;
  try {
    const settingsRow = await settingsModel.getSettingsRow(userId);
    if (settingsRow?.settings?.verseSystem?.data?.allowPersonalization === false || settingsRow?.settings?.verseSystem?.data?.allowTasteLearning === false) {
      allowPersonalization = false;
    }
  } catch (err) {
    // Fail-closed: don't track if we can't verify consent
    allowPersonalization = false;
    logger.warn({ err, context: "recordEvent.settings" }, "Settings read failed, denying personalization by policy");
  }
  // PS-SAFE-API-014 (16-7), 2.2.19: learning follows the account's own
  // switches at every age; a linked parent may turn it off for a teen
  // (rules.tasteLearning). Unreadable rules: no learning.
  if (allowPersonalization && !(await minorModeOrDefault(userId)).tasteLearning) allowPersonalization = false;

  // The event log carries the canonical instance context so consumers can
  // re-enter the exact self-verse instance. The base template key stays as
  // `verse_key` for back-compat; the instance identity rides in `context`.
  // Never persist a client-provided recommendation identity. Candidate ids are
  // derived from the validated server-side Verse context so one event cannot
  // be attributed to a different self Verse.
  const candidateId = verseCtx.isPredefined === true
    ? `predefined:${cleanKey}`
    : `verse:${Number(verseCtx.verseId)}`;
  if (!allowPersonalization) return { ok: true, verseKey: cleanKey, eventType: cleanType, collectionSkipped: true, verseContext: verseCtx };

  const enrichedContext = {
    ...(context || {}),
    candidateId,
    verseInstance: verseCtx,
    recommendationTraits: allowPersonalization && TASTE_TRAIT_EVENT_TYPES.has(cleanType)
      ? recommendationTraits
      : null,
  };

  // Fire all writes in parallel (each is independent and idempotent-safe).
  // The event log insert is always first (it is the critical write).
  const writes = [verseEventModel.insertEvent(userId, cleanKey, cleanType, surface, enrichedContext, collectionStartedAt)];

  // Predefined-recommender learning tables key by `verse_key`. They are written
  // ONLY for predefined verses — writing a self-verse under `aesthetic_club`
  // would collapse every self-verse into one (non-recommendable) bucket.
  if (!isSelfVerse) {
    writes.push(verseEventModel.upsertGlobalStatsDaily(cleanKey, cleanType));
    if (allowPersonalization) {
      writes.push(
        verseEventModel.upsertUserVerseStats(userId, cleanKey, cleanType, collectionStartedAt),
        verseEventModel.updateTagWeights(userId, verseTags, cleanType, collectionStartedAt),
      );
    }
  }

  // Fire-and-forget pattern: we await all but don't let one failure block others
  const results = await Promise.allSettled(writes);

  // Log any failures but don't throw — event log insert is the critical one
  for (const result of results) {
    if (result.status === "rejected") {
      logger.warn({ err: result.reason, context: "recordEvent.partialWrite" }, "Verse event partial write failure");
    }
  }

  // Check if the critical event log insert succeeded
  if (results[0].status === "rejected") {
    throw results[0].reason;
  }
  // Impression and dwell are exposure/analytics only in V2. Evicting on those
  // events caused the freshly built Hub snapshot to be destroyed as soon as
  // its cards rendered, despite no possible ranking change.
  if (RANKING_AFFECTING_EVENT_TYPES.has(cleanType)) invalidateSnapshotCache(userId);

  // Fire-and-forget: write to profile display activity table with canonical
  // instance context so self-verse activity cards can re-enter the exact instance.
  recordProfileActivitySafe(userId, cleanKey, cleanType, surface, enrichedContext);

  // Fire-and-forget: fan-out to friends on enter/return events. Pass the
  // instance identity so the friend-activity card routes to the exact
  // self-verse instance instead of collapsing onto /verse/aesthetic_club.
  if (cleanType === "enter" || cleanType === "return") {
    emitEnteredVerse(userId, cleanKey, {
      verseId: verseCtx.verseId,
      slug: verseCtx.slug,
      defaultSurface: verseCtx.defaultSurface,
      isPredefined: verseCtx.isPredefined,
      verseName: verseCtx.name,
      recipeKey: verseCtx.recipeKey,
      visibility: verseCtx.visibility,
    });
  }
  if (cleanType === "join") {
    emitJoinedVerse(userId, cleanKey, {
      verseId: verseCtx.verseId,
      slug: verseCtx.slug,
      defaultSurface: verseCtx.defaultSurface,
      isPredefined: verseCtx.isPredefined,
      verseName: verseCtx.name,
      recipeKey: verseCtx.recipeKey,
      visibility: verseCtx.visibility,
    });
  }

  // Part 2 fix: cross-write dwell events to verse_feed_events so the feed
  // learning pipeline can use dwell as a taste signal (weight 0.10). This path
  // resolves the seat by template key (`fetchSubAccountUser`), which is only
  // unambiguous for predefined verses — self-verse feed learning is scoped by
  // subaccount id elsewhere (Phase 3) and is out of this phase's scope.
  if (!isSelfVerse && cleanType === "dwell" && context?.postId) {
    const postId = Number(context.postId);
    if (Number.isFinite(postId) && postId > 0) {
      import("../../verseArch/verseModel.js").then(async (verseModel) => {
        const subAcc = await verseModel.fetchSubAccountUser(userId, cleanKey);
        if (!subAcc?.id) return;
        await verseModel.insertFeedEvent({
          subAccId: subAcc.id,
          verseType: cleanKey,
          postId,
          sessionId: null,
          eventType: "dwell",
          weight: 1,
          meta: { source: "verse_hub_crosswrite", dwellSeconds: context.seconds || null },
        });
      }).catch((err) => logger.error({ err, context: 'dwellCrossWrite' }, 'Failed to cross-write dwell to feed events'));
    }
  }

  return { ok: true, verseKey: cleanKey, eventType: cleanType, verseContext: verseCtx };
}

/**
 * Record event without throwing — for use in fire-and-forget contexts
 * (e.g., joinVerse recording a join event).
 */
export async function recordEventSafe(userId, params) {
  try {
    return await recordEvent(userId, params);
  } catch (error) {
    logger.warn({ err: error, context: "recordEventSafe" }, "Verse event side-write suppressed");
    return { ok: false, verseKey: params?.verseKey, eventType: params?.eventType, error: error.message };
  }
}

export { SELF_VERSE_TEMPLATE_KEY };
