// SELF-VERSE SIGNALS — Phase 4A Service (generic self-verse signal foundation)
//
// The first durable, reusable, INSTANCE-NATIVE behavioral signal layer for
// self-verse recipes. The immediate consumer is media_social.discovery_loop,
// but nothing in this module is Discovery-Loop-only except the trait extractor
// registered for that recipe key.
//
// Architectural contract (docs/parking3.md Phase 4A brief):
//   * Everything is keyed by verse_id + recipe_key + viewer identity + target
//     identity. verse_type is NEVER a learning key.
//   * Signal weights are SERVER-OWNED. The client sends the event type, the
//     target, and (for dwell) a clamped duration — never a weight, score,
//     profile field, or rank state. Anything score-like a client sends is
//     structurally dropped (only allowlisted payload keys are ever read).
//   * Viewer profiles are BACKEND-PRIVATE. The only viewer-facing derivative
//     is the viewer's OWN suppression list (hide / not-interested targets).
//   * `report` is a safety event, never taste: it changes no affinity and
//     marks the target's aggregate safety_state only.
//   * Suppression (hide / not_interested) is scoped to
//     verse_id + recipe_key + viewer + target. One viewer's hide can never
//     hide a target for anyone else — suppression lives in the viewer's own
//     profile row, not on the target.
//   * Removed/quarantined/inaccessible targets never update positive profile
//     state (the access resolver skips them before recording).
//   * The legacy Aesthetic Verse tables and services
//     (verse_feed_events / verse_feed_user_profiles / verse_feed_post_features
//     / verse_embedding_jobs / verse_aesthetics_seed / …) are untouched — this
//     system sits beside them.
//
// Design rules (mirroring discoveryLoopMetadata.js / resourcePackService.js):
//   * The pure helpers (normalize / validate / weight / fold / summary) do NO
//     database access, so they are unit-testable under plain node.
//   * The orchestration functions take injectable deps (defaulting to the real
//     model) so the contract tests prove cross-verse / cross-viewer isolation
//     against an in-memory store.

import * as signalModel from "./selfVerseSignalModel.js";
import { SIGNAL_STORE_ABSENT } from "./selfVerseSignalModel.js";
import {
  projectDiscoveryLoopMetadata,
  DISCOVERY_LOOP_RECIPE_KEY,
} from "../recipes/discoveryLoopMetadata.js";

export { SIGNAL_STORE_ABSENT };

// ─── Taxonomy ────────────────────────────────────────────────────────────────

export const SELF_VERSE_SIGNAL_EVENT_TYPES = Object.freeze([
  "impression",
  "view",
  "open_detail",
  "dwell",
  "lane_open",
  "tag_filter",
  "prompt_open",
  "like",
  "comment",
  "save",
  "share",
  "resource_open",
  "hide",
  "not_interested",
  "unhide",
  "skip",
  "report",
]);
const EVENT_TYPE_SET = new Set(SELF_VERSE_SIGNAL_EVENT_TYPES);

export const SELF_VERSE_SIGNAL_TARGET_TYPES = Object.freeze([
  "post",
  "resource",
  "tag",
  "prompt",
  "lane",
  "loop",
]);
const TARGET_TYPE_SET = new Set(SELF_VERSE_SIGNAL_TARGET_TYPES);

// Recipes that may record generic self-verse signals. Extending a future
// self-verse recipe = adding its key here + (optionally) a trait extractor in
// TRAIT_EXTRACTORS. Predefined verses have no compiled recipe manifest and are
// therefore never supported (they keep the legacy /verses/feed/event path).
export const SELF_VERSE_SIGNAL_SUPPORTED_RECIPES = Object.freeze([
  DISCOVERY_LOOP_RECIPE_KEY,
]);
const SUPPORTED_RECIPE_SET = new Set(SELF_VERSE_SIGNAL_SUPPORTED_RECIPES);

export function isSelfVerseSignalSupportedRecipe(recipeKey) {
  return SUPPORTED_RECIPE_SET.has(String(recipeKey || ""));
}

// ─── Server-owned weights ────────────────────────────────────────────────────
// Conservative conceptual weights from the Phase 4A brief. `dwell` is computed
// from the clamped duration (see computeSelfVerseSignalWeight); `report` and
// `unhide` carry no taste weight.

export const SELF_VERSE_SIGNAL_WEIGHTS = Object.freeze({
  impression: 0.05,
  view: 0.1,
  open_detail: 0.35,
  dwell: null, // duration-derived, bounded [0.10, 1.00]
  lane_open: 0.05,
  tag_filter: 0.15,
  prompt_open: 0.15,
  like: 1.0,
  comment: 1.25,
  save: 1.5,
  share: 1.75,
  resource_open: 0.5,
  hide: -2.0,
  not_interested: -3.0,
  unhide: 0,
  skip: -0.4,
  report: 0,
});

// Dwell bounds (same 300000 ms ceiling as the legacy feedEventSchema; the
// SQL CHECK mirrors it). DWELL_FULL_MS is where the dwell weight saturates.
export const SELF_VERSE_SIGNAL_LIMITS = Object.freeze({
  DWELL_MAX_MS: 300000,
  DWELL_FULL_MS: 120000,
  EVENT_VALUE_MIN: -5,
  EVENT_VALUE_MAX: 5,
  SESSION_ID_MAX: 80,
  SURFACE_MAX: 40,
  TARGET_ID_MAX: 120,
  META_MAX_KEYS: 6,
  META_VALUE_MAX: 80,
  AFFINITY_CAP: 64,
  SUPPRESSION_CAP: 500,
});

// The ONLY payload metadata keys ever persisted. Everything else a client
// sends (weights, scores, vectors, profiles, session blobs, …) is dropped
// structurally — sanitize only copies these keys.
export const SELF_VERSE_SIGNAL_META_ALLOWLIST = Object.freeze([
  "lane",
  "tag",
  "promptKey",
  "mediaType",
  "source",
]);
const META_ALLOW_SET = new Set(SELF_VERSE_SIGNAL_META_ALLOWLIST);

// Events that fold into the viewer's interest profile as POSITIVE taste.
const POSITIVE_PROFILE_EVENTS = new Set([
  "impression", "view", "open_detail", "dwell", "lane_open", "tag_filter",
  "prompt_open", "like", "comment", "save", "share", "resource_open",
]);
// Events that fold as NEGATIVE preference (never positive taste).
const NEGATIVE_PROFILE_EVENTS = new Set(["hide", "not_interested", "skip"]);
// Viewer-scoped durable suppression events.
const SUPPRESSION_EVENTS = new Set(["hide", "not_interested"]);
// Safety-only events: no taste in either direction.
const SAFETY_EVENTS = new Set(["report"]);

export function isSelfVerseSignalPositiveEvent(eventType) {
  return POSITIVE_PROFILE_EVENTS.has(String(eventType || ""));
}
export function isSelfVerseSignalNegativeEvent(eventType) {
  return NEGATIVE_PROFILE_EVENTS.has(String(eventType || ""));
}
export function isSelfVerseSignalSafetyEvent(eventType) {
  return SAFETY_EVENTS.has(String(eventType || ""));
}
export function isSelfVerseSignalSuppressionEvent(eventType) {
  return SUPPRESSION_EVENTS.has(String(eventType || ""));
}

// ─── Pure helpers ────────────────────────────────────────────────────────────

function isPlainObject(v) {
  return v != null && typeof v === "object" && !Array.isArray(v);
}

function trimStr(v) {
  return typeof v === "string" ? v.trim() : "";
}

function clampNum(n, min, max) {
  return Math.min(Math.max(n, min), max);
}

function slugish(v, max) {
  const s = trimStr(v).toLowerCase().replace(/[^a-z0-9:_-]+/g, "-").replace(/^-+|-+$/g, "");
  return s.slice(0, max);
}

export function selfVerseSignalTargetKey(targetType, targetId) {
  return `${String(targetType)}:${String(targetId)}`;
}

/**
 * Shape-validate a target reference. This is NOT access control (the access
 * resolver does that) — it rejects garbage before any lookup runs.
 */
export function validateSelfVerseSignalTarget({ targetType, targetId }) {
  const type = trimStr(targetType).toLowerCase();
  if (!TARGET_TYPE_SET.has(type)) return { ok: false, error: "unsupported target type" };
  const rawId = trimStr(targetId == null ? "" : String(targetId));
  if (!rawId || rawId.length > SELF_VERSE_SIGNAL_LIMITS.TARGET_ID_MAX) {
    return { ok: false, error: "invalid target id" };
  }
  if (type === "post") {
    if (!/^\d+$/.test(rawId)) return { ok: false, error: "post target id must be numeric" };
    return { ok: true, targetType: type, targetId: rawId };
  }
  if (type === "resource") {
    if (!/^[0-9a-z-]{8,64}$/i.test(rawId)) return { ok: false, error: "invalid resource target id" };
    return { ok: true, targetType: type, targetId: rawId };
  }
  if (type === "loop") {
    // The verse-level abstract target has one canonical id.
    return { ok: true, targetType: type, targetId: "loop" };
  }
  // tag / prompt / lane — slug-normalized so profile keys stay canonical.
  const slug = slugish(rawId, SELF_VERSE_SIGNAL_LIMITS.TARGET_ID_MAX);
  if (!slug) return { ok: false, error: "invalid target id" };
  return { ok: true, targetType: type, targetId: slug };
}

/**
 * Sanitize the client metadata into the safe allowlisted shape. Structural:
 * only SELF_VERSE_SIGNAL_META_ALLOWLIST keys are ever copied, values become
 * bounded strings, and at most META_MAX_KEYS survive. Client-sent weight /
 * score / profile / vector fields cannot pass through here.
 */
export function sanitizeSelfVerseSignalMetadata(raw) {
  if (!isPlainObject(raw)) return {};
  const out = {};
  let kept = 0;
  for (const key of Object.keys(raw)) {
    if (!META_ALLOW_SET.has(key)) continue;
    const value = raw[key];
    if (value == null) continue;
    if (typeof value === "object") continue;
    out[key] = String(value).slice(0, SELF_VERSE_SIGNAL_LIMITS.META_VALUE_MAX);
    kept += 1;
    if (kept >= SELF_VERSE_SIGNAL_LIMITS.META_MAX_KEYS) break;
  }
  return out;
}

/**
 * Normalize a raw client payload into the internal signal shape. Never trusts
 * client weights/scores (there is no field for them). Returns
 * { ok:false, error } for anything malformed.
 */
export function normalizeSelfVerseSignalPayload(raw) {
  const input = isPlainObject(raw) ? raw : {};

  const eventType = trimStr(input.eventType).toLowerCase();
  if (!EVENT_TYPE_SET.has(eventType)) return { ok: false, error: "unsupported event type" };

  const target = validateSelfVerseSignalTarget({
    targetType: input.targetType,
    targetId: input.targetId,
  });
  if (!target.ok) return { ok: false, error: target.error };

  let dwellMs = null;
  if (input.dwellMs != null || input.durationMs != null) {
    const n = Number(input.dwellMs ?? input.durationMs);
    if (!Number.isFinite(n)) return { ok: false, error: "invalid dwell duration" };
    dwellMs = Math.round(clampNum(n, 0, SELF_VERSE_SIGNAL_LIMITS.DWELL_MAX_MS));
  }
  if (eventType === "dwell" && dwellMs == null) {
    return { ok: false, error: "dwell event requires dwellMs" };
  }

  let eventValue = null;
  if (input.eventValue != null) {
    const n = Number(input.eventValue);
    if (Number.isFinite(n)) {
      eventValue = clampNum(
        n,
        SELF_VERSE_SIGNAL_LIMITS.EVENT_VALUE_MIN,
        SELF_VERSE_SIGNAL_LIMITS.EVENT_VALUE_MAX
      );
    }
  }

  const sessionId = trimStr(input.sessionId).slice(0, SELF_VERSE_SIGNAL_LIMITS.SESSION_ID_MAX) || null;
  const surface = slugish(input.surface, SELF_VERSE_SIGNAL_LIMITS.SURFACE_MAX) || "feed";
  const metadata = sanitizeSelfVerseSignalMetadata(input.meta ?? input.metadata);

  return {
    ok: true,
    value: {
      eventType,
      targetType: target.targetType,
      targetId: target.targetId,
      surface,
      dwellMs,
      eventValue,
      sessionId,
      metadata,
    },
  };
}

/**
 * SERVER-OWNED weight. Clients never submit weights; the only client input
 * that influences it is the (already clamped) dwell duration.
 */
export function computeSelfVerseSignalWeight(eventType, { dwellMs = null } = {}) {
  const type = String(eventType || "");
  if (type === "dwell") {
    const ms = clampNum(Number(dwellMs) || 0, 0, SELF_VERSE_SIGNAL_LIMITS.DWELL_MAX_MS);
    return Number(
      clampNum(0.1 + 0.9 * (ms / SELF_VERSE_SIGNAL_LIMITS.DWELL_FULL_MS), 0.1, 1.0).toFixed(4)
    );
  }
  const w = SELF_VERSE_SIGNAL_WEIGHTS[type];
  return typeof w === "number" ? w : 0;
}

// ─── Trait extraction (server-derived; never client-supplied) ────────────────

/**
 * Discovery Loop trait extractor: pulls the safe display facets out of a
 * rora_posts row's metadata.discoveryLoop (via the Phase 1 projection, so
 * ranking/vector/profile junk can structurally never appear). Traits feed the
 * viewer's interest profile — they are display facets, not embeddings.
 */
export function extractDiscoveryLoopSignalTraits(postRow) {
  const projection = projectDiscoveryLoopMetadata(postRow?.metadata);
  const creatorId = postRow?.verse_subaccount_id != null ? String(postRow.verse_subaccount_id) : null;
  if (!projection) return { tags: [], promptKey: null, mediaType: null, creatorId };
  const tags = [
    ...(projection.tags || []),
    ...(projection.interestTags || []),
    ...(projection.moodTags || []),
  ]
    .map((t) => String(t).toLowerCase())
    .filter(Boolean);
  return {
    tags: [...new Set(tags)].slice(0, 24),
    promptKey: projection.promptKey || projection.dropKey || null,
    mediaType: projection.mediaType || null,
    creatorId,
  };
}

const TRAIT_EXTRACTORS = Object.freeze({
  [DISCOVERY_LOOP_RECIPE_KEY]: extractDiscoveryLoopSignalTraits,
});

export function extractSelfVerseSignalTraits(recipeKey, postRow) {
  const extractor = TRAIT_EXTRACTORS[String(recipeKey || "")];
  if (typeof extractor !== "function") return null;
  return extractor(postRow);
}

// ─── Profile folding (pure) ──────────────────────────────────────────────────

function asMap(v) {
  return isPlainObject(v) ? { ...v } : {};
}

// Keep an affinity map bounded: keep the AFFINITY_CAP highest-|weight| keys.
function capAffinityMap(map, cap = SELF_VERSE_SIGNAL_LIMITS.AFFINITY_CAP) {
  const keys = Object.keys(map);
  if (keys.length <= cap) return map;
  const kept = keys
    .sort((a, b) => Math.abs(Number(map[b]) || 0) - Math.abs(Number(map[a]) || 0))
    .slice(0, cap);
  const out = {};
  for (const k of kept) out[k] = map[k];
  return out;
}

function bump(map, key, weight) {
  const k = trimStr(key);
  if (!k) return map;
  const next = Number(((Number(map[k]) || 0) + weight).toFixed(4));
  if (next === 0) delete map[k];
  else map[k] = next;
  return map;
}

function emptyProfileRow({ verseId, recipeKey, viewerUserId, viewerSubaccountId }) {
  return {
    verse_id: Number(verseId),
    recipe_key: String(recipeKey),
    viewer_user_id: Number(viewerUserId),
    viewer_subaccount_id: Number(viewerSubaccountId),
    profile: { version: 1, counters: { events: 0, positiveWeight: 0, negativeWeight: 0, safetyEvents: 0 } },
    interest_tags: {},
    media_type_weights: {},
    creator_affinities: {},
    prompt_affinities: {},
    negative_signals: {},
    suppression_summary: { targets: {}, count: 0 },
    last_event_at: null,
  };
}

/**
 * Pure fold of one accepted signal into a viewer's interest profile row.
 * Returns the next row (upsert-ready). Rules:
 *   * report → safety counter only. No affinity/taste change in any direction.
 *   * negative events → negative_signals[targetKey] accumulates the magnitude;
 *     hide/not_interested additionally set the durable per-viewer suppression;
 *     positive affinities are NEVER updated from a negative event.
 *   * unhide → clears the suppression entry (negative history is kept).
 *   * positive events → fold server-derived traits (tags / mediaType /
 *     creator / prompt) plus direct tag/prompt targets, capped to AFFINITY_CAP.
 */
export function foldSelfVerseInterestProfile(existingRow, {
  verseId, recipeKey, viewerUserId, viewerSubaccountId,
  eventType, weight, targetType, targetId, traits = null, nowIso,
}) {
  const base = isPlainObject(existingRow)
    ? existingRow
    : emptyProfileRow({ verseId, recipeKey, viewerUserId, viewerSubaccountId });

  const now = nowIso || new Date().toISOString();
  const targetKey = selfVerseSignalTargetKey(targetType, targetId);

  const profile = isPlainObject(base.profile) ? { ...base.profile } : { version: 1 };
  const counters = isPlainObject(profile.counters)
    ? { ...profile.counters }
    : { events: 0, positiveWeight: 0, negativeWeight: 0, safetyEvents: 0 };
  counters.events = (Number(counters.events) || 0) + 1;

  const interestTags = asMap(base.interest_tags);
  const mediaTypeWeights = asMap(base.media_type_weights);
  const creatorAffinities = asMap(base.creator_affinities);
  const promptAffinities = asMap(base.prompt_affinities);
  const negativeSignals = asMap(base.negative_signals);
  const suppression = isPlainObject(base.suppression_summary) ? { ...base.suppression_summary } : {};
  const suppressionTargets = asMap(suppression.targets);

  if (isSelfVerseSignalSafetyEvent(eventType)) {
    counters.safetyEvents = (Number(counters.safetyEvents) || 0) + 1;
  } else if (isSelfVerseSignalNegativeEvent(eventType)) {
    counters.negativeWeight = Number(((Number(counters.negativeWeight) || 0) + Math.abs(weight)).toFixed(4));
    bump(negativeSignals, targetKey, Math.abs(weight));
    if (isSelfVerseSignalSuppressionEvent(eventType)) {
      suppressionTargets[targetKey] = { kind: eventType, at: now };
      // Bound the suppression map: evict the oldest entries beyond the cap.
      const keys = Object.keys(suppressionTargets);
      if (keys.length > SELF_VERSE_SIGNAL_LIMITS.SUPPRESSION_CAP) {
        keys
          .sort((a, b) => String(suppressionTargets[a]?.at || "").localeCompare(String(suppressionTargets[b]?.at || "")))
          .slice(0, keys.length - SELF_VERSE_SIGNAL_LIMITS.SUPPRESSION_CAP)
          .forEach((k) => delete suppressionTargets[k]);
      }
    }
  } else if (eventType === "unhide") {
    delete suppressionTargets[targetKey];
  } else if (isSelfVerseSignalPositiveEvent(eventType) && weight > 0) {
    counters.positiveWeight = Number(((Number(counters.positiveWeight) || 0) + weight).toFixed(4));
    if (targetType === "tag") bump(interestTags, targetId, weight);
    if (targetType === "prompt") bump(promptAffinities, targetId, weight);
    if (isPlainObject(traits)) {
      for (const tag of Array.isArray(traits.tags) ? traits.tags : []) {
        bump(interestTags, String(tag).toLowerCase(), weight);
      }
      if (traits.mediaType) bump(mediaTypeWeights, String(traits.mediaType), weight);
      if (traits.promptKey) bump(promptAffinities, String(traits.promptKey), weight);
      // Never inflate self-affinity from the viewer's own posts.
      if (traits.creatorId && String(traits.creatorId) !== String(viewerSubaccountId)) {
        bump(creatorAffinities, String(traits.creatorId), weight);
      }
    }
  }

  return {
    verse_id: Number(base.verse_id ?? verseId),
    recipe_key: String(base.recipe_key ?? recipeKey),
    viewer_user_id: Number(base.viewer_user_id ?? viewerUserId),
    viewer_subaccount_id: Number(base.viewer_subaccount_id ?? viewerSubaccountId),
    profile: { ...profile, counters },
    interest_tags: capAffinityMap(interestTags),
    media_type_weights: capAffinityMap(mediaTypeWeights),
    creator_affinities: capAffinityMap(creatorAffinities),
    prompt_affinities: capAffinityMap(promptAffinities),
    negative_signals: capAffinityMap(negativeSignals, SELF_VERSE_SIGNAL_LIMITS.SUPPRESSION_CAP),
    suppression_summary: { targets: suppressionTargets, count: Object.keys(suppressionTargets).length },
    last_event_at: now,
    updated_at: now,
  };
}

// ─── Target-stat folding (pure) ──────────────────────────────────────────────

function emptyTargetStatsRow({ verseId, recipeKey, targetType, targetId }) {
  return {
    verse_id: Number(verseId),
    recipe_key: String(recipeKey),
    target_type: String(targetType),
    target_id: String(targetId),
    aggregate_signals: {},
    positive_score: 0,
    negative_score: 0,
    trend_score: 0,
    freshness_score: null,
    safety_state: null,
    last_event_at: null,
  };
}

/**
 * Pure fold of one accepted signal into the target's aggregate stats row.
 * Aggregates are community counters, NOT suppression — a viewer's hide adds to
 * the aggregate negative_score but never hides the target for anyone else.
 * report flips safety_state to 'reported' and carries no score.
 */
export function foldSelfVerseTargetSignalStats(existingRow, {
  verseId, recipeKey, targetType, targetId, eventType, weight, nowIso,
}) {
  const base = isPlainObject(existingRow)
    ? existingRow
    : emptyTargetStatsRow({ verseId, recipeKey, targetType, targetId });
  const now = nowIso || new Date().toISOString();

  const aggregate = asMap(base.aggregate_signals);
  aggregate[eventType] = (Number(aggregate[eventType]) || 0) + 1;

  let positive = Number(base.positive_score) || 0;
  let negative = Number(base.negative_score) || 0;
  if (!isSelfVerseSignalSafetyEvent(eventType)) {
    if (weight > 0) positive = Number((positive + weight).toFixed(4));
    if (weight < 0) negative = Number((negative + Math.abs(weight)).toFixed(4));
  }

  return {
    verse_id: Number(base.verse_id ?? verseId),
    recipe_key: String(base.recipe_key ?? recipeKey),
    target_type: String(base.target_type ?? targetType),
    target_id: String(base.target_id ?? targetId),
    aggregate_signals: aggregate,
    positive_score: positive,
    negative_score: negative,
    trend_score: Number(base.trend_score) || 0,
    freshness_score: base.freshness_score ?? null,
    safety_state: isSelfVerseSignalSafetyEvent(eventType) ? "reported" : (base.safety_state ?? null),
    last_event_at: now,
    updated_at: now,
  };
}

// ─── Safe summary ────────────────────────────────────────────────────────────

/**
 * The ONLY shape the endpoint returns. Never includes profile internals,
 * affinity maps, raw events, session ids, or another viewer's anything.
 */
export function buildSelfVerseSignalSummary({
  recorded, eventType = null, targetType = null, targetId = null,
  weight = null, suppressed = null, reason = null,
}) {
  const out = { ok: true, recorded: !!recorded };
  if (eventType) out.eventType = eventType;
  if (targetType) out.targetType = targetType;
  if (targetId != null) out.targetId = String(targetId);
  if (recorded && typeof weight === "number") out.weight = weight;
  if (typeof suppressed === "boolean") out.suppressed = suppressed;
  if (!recorded && reason) out.reason = reason;
  return out;
}

// ─── Target access resolution (fail-closed) ─────────────────────────────────

const MANAGER_ROLES = new Set(["owner", "mod", "moderator", "admin"]);

/**
 * Decide whether a viewer may record a signal against a target. FAIL-CLOSED:
 * every uncertain branch (lookup failure, moderation check failure, non-public
 * visibility without an authorship/manager relation) SKIPS the signal rather
 * than recording taste for content the viewer may not be able to see.
 *
 * deps are REQUIRED (the controller wires the real implementations):
 *   fetchPost(targetId)            → { ok, post } (narrow rora_posts row)
 *   getModerationState(type, id)   → moderation_subject_state row or null
 *   canViewResource(resourceId)    → boolean (certified Resource Core gate)
 *
 * @returns {{ allowed:true, traits:(object|null) } |
 *           { allowed:false, skipped:true, reason:string }}
 */
export async function resolveSelfVerseSignalTargetAccess({
  verseId, viewerSubaccountId, role = null, isOwner = false,
  recipeKey, targetType, targetId,
}, deps) {
  if (!deps || typeof deps !== "object") {
    throw new Error("resolveSelfVerseSignalTargetAccess requires deps");
  }

  if (targetType === "post") {
    if (typeof deps.fetchPost !== "function" || typeof deps.getModerationState !== "function") {
      throw new Error("post target access requires deps.fetchPost + deps.getModerationState");
    }
    let postRes;
    try {
      postRes = await deps.fetchPost(targetId);
    } catch {
      return { allowed: false, skipped: true, reason: "target_not_found" };
    }
    const post = postRes?.ok ? postRes.post : null;
    if (!post) return { allowed: false, skipped: true, reason: "target_not_found" };
    // Instance scope: the post must live in THIS verse. Cross-verse ids get
    // the same answer as missing ids (no existence leak).
    if (String(post.verse_id ?? "") !== String(verseId)) {
      return { allowed: false, skipped: true, reason: "target_not_found" };
    }
    // Moderation: removed/quarantined/hidden posts never record signals.
    // Fail CLOSED on a moderation-check failure — a signal is
    // instrumentation; losing one is safer than recording taste for a
    // possibly-removed post.
    try {
      const modState = await deps.getModerationState("post", String(targetId));
      if (modState && modState.visibility_state !== "visible") {
        return { allowed: false, skipped: true, reason: "content_moderated" };
      }
    } catch {
      return { allowed: false, skipped: true, reason: "moderation_unavailable" };
    }
    // Visibility: public posts, the viewer's own posts, and manager reads are
    // signalable. Followers-only / private posts are conservatively SKIPPED
    // for plain members in Phase 4A (fail closed — no follow-graph
    // replication here; refine in Phase 5 if follower signals matter).
    const isAuthor =
      post.verse_subaccount_id != null &&
      String(post.verse_subaccount_id) === String(viewerSubaccountId);
    const isManager = isOwner || MANAGER_ROLES.has(String(role || "").toLowerCase());
    const visibility = String(post.visibility || "public").toLowerCase();
    if (visibility !== "public" && !isAuthor && !isManager) {
      return { allowed: false, skipped: true, reason: "target_not_accessible" };
    }
    return { allowed: true, traits: extractSelfVerseSignalTraits(recipeKey, post) };
  }

  if (targetType === "resource") {
    if (typeof deps.canViewResource !== "function") {
      throw new Error("resource target access requires deps.canViewResource");
    }
    // Certified Resource Core viewer gate (same-verse + canViewResource).
    // Denied viewers are skipped — never an error that confirms the id.
    try {
      const ok = await deps.canViewResource(String(targetId));
      if (!ok) return { allowed: false, skipped: true, reason: "target_not_accessible" };
    } catch {
      return { allowed: false, skipped: true, reason: "target_not_accessible" };
    }
    return { allowed: true, traits: null };
  }

  // tag / prompt / lane / loop: verse-level abstract targets. Membership was
  // already established (Mode-2 subaccount) and the id shape was validated.
  return { allowed: true, traits: null };
}

// ─── Orchestration ───────────────────────────────────────────────────────────

function defaultDeps() {
  return { model: signalModel };
}

function invalid(error, code = "SIGNAL_INVALID") {
  return { ok: false, httpStatus: 400, code, error };
}

/**
 * Record one validated, access-resolved self-verse signal.
 *
 * The CALLER (controller) is responsible for authentication, membership
 * resolution (Mode-2 subaccount), server-side recipe resolution from the
 * compiled manifest, and target ACCESS resolution — this function assumes the
 * viewer identity is real and the target was already declared accessible. It
 * still re-validates every shape and computes the weight itself.
 *
 * @returns safe summary ({ ok:true, recorded, … }) or a 4xx envelope.
 */
export async function recordSelfVerseSignal({
  verseId,
  recipeKey,
  recipeInstanceId = null,
  viewerUserId,
  viewerSubaccountId,
  actorRole = null,
  payload,
  traits = null,
}, deps = defaultDeps()) {
  const model = deps.model || signalModel;

  const vid = Number(verseId);
  if (!Number.isFinite(vid) || vid <= 0) return invalid("valid verse id required", "SIGNAL_BAD_VERSE");
  if (!isSelfVerseSignalSupportedRecipe(recipeKey)) {
    return buildSelfVerseSignalSummary({ recorded: false, reason: "unsupported_recipe" });
  }
  const uid = Number(viewerUserId);
  const sid = Number(viewerSubaccountId);
  if (!Number.isFinite(uid) || uid <= 0 || !Number.isFinite(sid) || sid <= 0) {
    return invalid("viewer identity required", "SIGNAL_BAD_VIEWER");
  }

  const normalized = normalizeSelfVerseSignalPayload(payload);
  if (!normalized.ok) return invalid(normalized.error);
  const sig = normalized.value;

  const weight = computeSelfVerseSignalWeight(sig.eventType, { dwellMs: sig.dwellMs });
  const nowIso = new Date().toISOString();

  const inserted = await model.insertSignalEvent({
    verse_id: vid,
    recipe_key: String(recipeKey),
    recipe_instance_id: recipeInstanceId || null,
    surface: sig.surface,
    target_type: sig.targetType,
    target_id: sig.targetId,
    viewer_user_id: uid,
    viewer_subaccount_id: sid,
    actor_role: actorRole ? String(actorRole).slice(0, 40) : null,
    event_type: sig.eventType,
    event_value: sig.eventValue,
    weight,
    dwell_ms: sig.dwellMs,
    duration_ms: sig.dwellMs,
    session_id: sig.sessionId,
    metadata: sig.metadata,
    created_at: nowIso,
  });
  if (!inserted.ok) {
    if (inserted.code === SIGNAL_STORE_ABSENT) {
      return buildSelfVerseSignalSummary({ recorded: false, reason: "signal_store_absent" });
    }
    return { ok: false, httpStatus: 500, code: inserted.code, error: "signal insert failed" };
  }

  // Viewer profile update (safety events touch counters only; see fold).
  let suppressed = null;
  const profileRes = await model.getInterestProfile(
    { verseId: vid, recipeKey, viewerSubaccountId: sid },
  );
  if (profileRes.ok) {
    const nextProfile = foldSelfVerseInterestProfile(profileRes.profile, {
      verseId: vid,
      recipeKey,
      viewerUserId: uid,
      viewerSubaccountId: sid,
      eventType: sig.eventType,
      weight,
      targetType: sig.targetType,
      targetId: sig.targetId,
      traits,
      nowIso,
    });
    const upserted = await model.upsertInterestProfile(nextProfile);
    if (upserted.ok) {
      const key = selfVerseSignalTargetKey(sig.targetType, sig.targetId);
      suppressed = !!upserted.profile?.suppression_summary?.targets?.[key];
    }
  }

  // Target aggregate stats.
  const statsRes = await model.getTargetSignalStats({
    verseId: vid, recipeKey, targetType: sig.targetType, targetId: sig.targetId,
  });
  if (statsRes.ok) {
    const nextStats = foldSelfVerseTargetSignalStats(statsRes.stats, {
      verseId: vid,
      recipeKey,
      targetType: sig.targetType,
      targetId: sig.targetId,
      eventType: sig.eventType,
      weight,
      nowIso,
    });
    await model.upsertTargetSignalStats(nextStats);
  }

  return buildSelfVerseSignalSummary({
    recorded: true,
    eventType: sig.eventType,
    targetType: sig.targetType,
    targetId: sig.targetId,
    weight,
    suppressed,
  });
}

/**
 * Durable viewer-scoped suppression (hide / not_interested) or its clear
 * (unhide). Sugar over recordSelfVerseSignal so suppression always flows
 * through the same validated, weighted, logged path.
 */
export async function suppressSelfVerseTargetForViewer({
  verseId, recipeKey, recipeInstanceId = null,
  viewerUserId, viewerSubaccountId, actorRole = null,
  targetType, targetId, kind = "hide", surface = "feed",
}, deps = defaultDeps()) {
  const eventType = kind === "not_interested" ? "not_interested" : kind === "unhide" ? "unhide" : "hide";
  return recordSelfVerseSignal({
    verseId, recipeKey, recipeInstanceId,
    viewerUserId, viewerSubaccountId, actorRole,
    payload: { eventType, targetType, targetId, surface },
  }, deps);
}

/**
 * The viewer's OWN suppression list — the only profile-derived data any route
 * may expose, and only to the viewer it belongs to (the controller guarantees
 * viewerSubaccountId is the caller's own Mode-2 subaccount).
 */
export async function getSelfVerseViewerSuppressions({
  verseId, recipeKey, viewerSubaccountId,
}, deps = defaultDeps()) {
  const model = deps.model || signalModel;
  const vid = Number(verseId);
  if (!Number.isFinite(vid) || vid <= 0) return invalid("valid verse id required", "SIGNAL_BAD_VERSE");
  if (!isSelfVerseSignalSupportedRecipe(recipeKey)) {
    return { ok: true, suppressions: [] };
  }
  const res = await model.getInterestProfile({ verseId: vid, recipeKey, viewerSubaccountId });
  if (!res.ok) {
    if (res.code === SIGNAL_STORE_ABSENT) return { ok: true, suppressions: [] };
    return { ok: false, httpStatus: 500, code: res.code, error: "suppression read failed" };
  }
  const targets = res.profile?.suppression_summary?.targets;
  const out = [];
  if (isPlainObject(targets)) {
    for (const key of Object.keys(targets)) {
      const idx = key.indexOf(":");
      if (idx <= 0) continue;
      out.push({
        targetType: key.slice(0, idx),
        targetId: key.slice(idx + 1),
        kind: targets[key]?.kind === "not_interested" ? "not_interested" : "hide",
      });
    }
  }
  return { ok: true, suppressions: out };
}

/**
 * BACKEND-PRIVATE profile read for future ranking phases and tests. No route
 * exposes this — do not wire it to an endpoint without an explicit privacy
 * design (owners must never read a member's profile).
 */
export async function getSelfVerseViewerProfile({
  verseId, recipeKey, viewerSubaccountId,
}, deps = defaultDeps()) {
  const model = deps.model || signalModel;
  return model.getInterestProfile({ verseId: Number(verseId), recipeKey, viewerSubaccountId });
}

/** Backend-private target stat read for future ranking phases and tests. */
export async function getSelfVerseTargetSignalStats({
  verseId, recipeKey, targetType, targetId,
}, deps = defaultDeps()) {
  const model = deps.model || signalModel;
  return model.getTargetSignalStats({ verseId: Number(verseId), recipeKey, targetType, targetId });
}
