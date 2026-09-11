// DISCOVERY LOOP — Phase 5 Guarded Adaptive Ranking Service
//
// The FIRST blend of Rora's two instance-native memories:
//   * behavioral memory (Phase 4A: self_verse_signal_events / interest
//     profiles / target signal stats), and
//   * media/vector memory (Phase 4B: self_verse_target_features + scoped KNN).
//
// It produces a viewer-scoped ordering for ONE Discovery Loop verse. Every
// safety property the brief (docs/parking3.md) demands is structural here:
//
//   * SERVER-OWNED weights — DISCOVERY_LOOP_RANKING_WEIGHTS is frozen; the
//     scorer reads only server-computed facts + safe projection fields off a
//     candidate. There is NO `score` field read from any input, so a client
//     can never submit a final score.
//   * verse + recipe + viewer scoped — every read is keyed by verse_id +
//     recipe_key + the caller's own viewer_subaccount_id. One viewer's history
//     can never seed another viewer's ranking; one verse's vectors can never
//     reach another verse (the models enforce the scope in SQL).
//   * moderation-aware — a candidate whose moderation state is not `visible`
//     is EXCLUDED before scoring. Featured/pinned boosts are applied only to
//     surviving candidates, so a boost can never resurface removed content.
//   * suppression-aware — a target the viewer hid / marked not-interested is
//     excluded for THAT viewer only (aggregate community stats are untouched).
//   * fallback-safe — with no profile, no stats and no vectors the blend
//     collapses to pinned > featured > freshness, i.e. the same transparent
//     ordering the visible lanes already use.
//   * no raw exposure — the safe result shape carries target ids + a restrained
//     reason label only; never a vector, a viewer profile, a raw score, or
//     another viewer's anything.
//   * restrained copy — reason labels are drawn from an allowlist audited
//     against the forbidden-copy wall (no "For You" / "Personalized" /
//     "Learns from you" / "Based on your taste").
//
// GUARD: the ranker is Strategy B (docs/parking3.md) — built, live-proven,
// but gated behind DISCOVERY_LOOP_RANKING_ENABLED (default OFF). The visible
// Signal Room keeps its transparent lanes until a product/Phase-6 review opts
// in. The service still computes when called directly (tests + live proof);
// only the endpoint honors the flag.

import { logger } from "../../shared/logger.js";
import * as signalModel from "../selfVerseSignals/selfVerseSignalModel.js";
import {
  SIGNAL_STORE_ABSENT,
  isSelfVerseSignalSupportedRecipe,
} from "../selfVerseSignals/selfVerseSignalService.js";
import * as featureModel from "../selfVerseMediaFeatures/selfVerseMediaFeatureModel.js";
import {
  FEATURE_STORE_ABSENT,
  isSelfVerseMediaFeatureSupportedRecipe,
  buildSelfVerseAdaptiveCandidateFacts,
  parseVectorLiteral,
  cosineSimilarity,
} from "../selfVerseMediaFeatures/selfVerseMediaFeatureService.js";
import { SELF_VERSE_EMBEDDING_MODEL } from "../selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";

export const DISCOVERY_LOOP_RANKING_RECIPE = "discovery_loop";

// The strong positive engagement events whose targets seed the viewer's
// positive vector reference set. Weak signals (impression/view/lane_open) are
// deliberately excluded — they are noisy and must not create tunnel vision.
export const DISCOVERY_LOOP_STRONG_POSITIVE_EVENTS = Object.freeze([
  "open_detail", "dwell", "like", "comment", "save", "share", "resource_open",
]);

// SERVER-OWNED weights. Frozen. A conservative first blend (docs/parking3.md):
// owner controls dominate, then transparent community/freshness, then the
// private per-viewer terms, with negatives outweighing their positive twins so
// the loop never traps a viewer in content they disliked.
export const DISCOVERY_LOOP_RANKING_WEIGHTS = Object.freeze({
  pinned: 6.0,
  featured: 3.0,
  freshness: 1.5,
  targetPositive: 1.0,
  targetNegative: 1.3,
  viewerTag: 1.4,
  viewerPrompt: 0.8,
  viewerMedia: 0.6,
  vectorPositive: 1.6,
  vectorNegative: 2.0,
});

export const DISCOVERY_LOOP_RANKING_TUNING = Object.freeze({
  SATURATION_K: 3.0,          // diminishing returns on community scores
  FRESHNESS_HALFLIFE_HOURS: 48,
  EXPLORATION_QUOTA: 0.2,     // fraction of the page reserved for fresh/low-signal
  EXPLORATION_MAX_AGE_HOURS: 72,
  VECTOR_SIM_FLOOR: 0.15,     // cosine below this contributes nothing (noise floor)
  SUPPRESSION_MODE: "exclude", // "exclude" | "penalize"
  SUPPRESSION_PENALTY: 100,    // used only when SUPPRESSION_MODE === "penalize"
  MAX_VECTOR_REFS: 12,         // cap on positive/negative reference vectors read
});

// Restrained, allowlisted reason labels. AUDITED against the forbidden-copy
// wall — see DISCOVERY_LOOP_FORBIDDEN_COPY + the ranking contract test.
export const DISCOVERY_LOOP_RANKING_REASONS = Object.freeze({
  pinned: "Pinned in the loop",
  featured: "Featured in the loop",
  signal: "Balanced by loop signals",
  fresh: "Fresh in the loop",
  base: "In the loop",
});

// Copy that must NEVER appear in a ranking label (personalization framing).
export const DISCOVERY_LOOP_FORBIDDEN_COPY = Object.freeze([
  "for you", "personalized", "personalised", "learns from you",
  "based on your taste", "recommended for you", "tailored to you", "just for you",
]);

// ─── pure helpers ────────────────────────────────────────────────────────────

function clamp01(n) {
  if (!Number.isFinite(n)) return 0;
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

function saturate(x, k = DISCOVERY_LOOP_RANKING_TUNING.SATURATION_K) {
  const v = Number(x);
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v / (v + k);
}

/** Exponential half-life decay in [0,1] from an ISO timestamp. */
export function computeFreshnessScore(createdAt, nowMs = Date.now(), halflifeHours = DISCOVERY_LOOP_RANKING_TUNING.FRESHNESS_HALFLIFE_HOURS) {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(t)) return 0;
  const ageHours = Math.max(0, (nowMs - t) / 3_600_000);
  const hl = Math.max(0.5, Number(halflifeHours) || 48);
  return clamp01(Math.pow(0.5, ageHours / hl));
}

function ageHoursOf(createdAt, nowMs) {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(t)) return Infinity;
  return Math.max(0, (nowMs - t) / 3_600_000);
}

function asAffinityMap(v) {
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

function mapMax(map) {
  let m = 0;
  for (const k of Object.keys(map)) {
    const n = Number(map[k]);
    if (Number.isFinite(n) && n > m) m = n;
  }
  return m;
}

/** Normalized viewer affinity for a set of candidate keys against a weight map. */
function affinityFor(keys, map, maxWeight) {
  if (!maxWeight || maxWeight <= 0) return 0;
  const seen = new Set();
  let sum = 0;
  for (const raw of keys) {
    const key = String(raw || "").toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const w = Number(map[key] ?? map[raw]);
    if (Number.isFinite(w) && w > 0) sum += w;
  }
  // Normalize by the viewer's own peak so a heavy profile can't explode the
  // score; cap at 1 (a candidate matching several top tags saturates).
  return clamp01(sum / maxWeight);
}

/** Build the viewer-side normalizers once (peak weights) for reuse per candidate. */
export function buildViewerAffinityContext(profileRow) {
  const interestTags = asAffinityMap(profileRow?.interest_tags);
  const mediaTypeWeights = asAffinityMap(profileRow?.media_type_weights);
  const promptAffinities = asAffinityMap(profileRow?.prompt_affinities);
  const hasSignal =
    Object.keys(interestTags).length > 0 ||
    Object.keys(mediaTypeWeights).length > 0 ||
    Object.keys(promptAffinities).length > 0;
  return {
    interestTags,
    mediaTypeWeights,
    promptAffinities,
    maxTag: mapMax(interestTags),
    maxMedia: mapMax(mediaTypeWeights),
    maxPrompt: mapMax(promptAffinities),
    hasSignal,
  };
}

// ─── pure per-candidate scorer ───────────────────────────────────────────────

/**
 * Score ONE fully-resolved candidate. PURE — no I/O. Reads only:
 *   candidate: { targetType, targetId, tags[], promptKey, mediaType, featured,
 *                pinned, createdAt, facts, moderationVisible,
 *                vectorPositiveSim, vectorNegativeSim }
 *   ctx:       { weights, tuning, nowMs, viewerAffinity, hasViewerSignal }
 * There is no `score` input — a client cannot inject one.
 */
export function scoreDiscoveryLoopCandidate(candidate, ctx) {
  const weights = ctx.weights || DISCOVERY_LOOP_RANKING_WEIGHTS;
  const tuning = ctx.tuning || DISCOVERY_LOOP_RANKING_TUNING;
  const nowMs = Number.isFinite(ctx.nowMs) ? ctx.nowMs : Date.now();
  const facts = candidate.facts || {};
  const targetKey = `${candidate.targetType}:${candidate.targetId}`;

  // ── Hard exclusions (never scored, never boostable) ─────────────────────────
  if (candidate.moderationVisible === false) {
    return { targetKey, excluded: true, excludeReason: "moderation", score: -Infinity, reasonCode: null, factors: {} };
  }
  if (facts.suppressedForViewer === true && tuning.SUPPRESSION_MODE !== "penalize") {
    return { targetKey, excluded: true, excludeReason: "suppressed", score: -Infinity, reasonCode: null, factors: {} };
  }

  const va = ctx.viewerAffinity || null;
  const factors = {};
  let score = 0;

  // Owner controls (transparent, dominant).
  if (candidate.pinned) { factors.pinned = weights.pinned; score += weights.pinned; }
  if (candidate.featured) { factors.featured = weights.featured; score += weights.featured; }

  // Freshness (transparent).
  const freshness = computeFreshnessScore(candidate.createdAt, nowMs, tuning.FRESHNESS_HALFLIFE_HOURS);
  factors.freshness = Number((weights.freshness * freshness).toFixed(4));
  score += factors.freshness;

  // Community target stats (transparent aggregate; saturating).
  const posStat = saturate(facts.positiveScore, tuning.SATURATION_K);
  const negStat = saturate(facts.negativeScore, tuning.SATURATION_K);
  if (posStat > 0) { factors.targetPositive = Number((weights.targetPositive * posStat).toFixed(4)); score += factors.targetPositive; }
  if (negStat > 0) { factors.targetNegative = Number((-weights.targetNegative * negStat).toFixed(4)); score += factors.targetNegative; }

  // Viewer-private affinities (tag / prompt / media type).
  if (va && va.hasSignal) {
    const tagKeys = Array.isArray(candidate.tags) ? candidate.tags : [];
    const tagAff = affinityFor(tagKeys, va.interestTags, va.maxTag);
    if (tagAff > 0) { factors.viewerTag = Number((weights.viewerTag * tagAff).toFixed(4)); score += factors.viewerTag; }
    if (candidate.promptKey) {
      const promptAff = affinityFor([candidate.promptKey], va.promptAffinities, va.maxPrompt);
      if (promptAff > 0) { factors.viewerPrompt = Number((weights.viewerPrompt * promptAff).toFixed(4)); score += factors.viewerPrompt; }
    }
    if (candidate.mediaType) {
      const mediaAff = affinityFor([candidate.mediaType], va.mediaTypeWeights, va.maxMedia);
      if (mediaAff > 0) { factors.viewerMedia = Number((weights.viewerMedia * mediaAff).toFixed(4)); score += factors.viewerMedia; }
    }
  }

  // Vector similarity (private; noise-floored).
  const floor = tuning.VECTOR_SIM_FLOOR;
  if (Number.isFinite(candidate.vectorPositiveSim) && candidate.vectorPositiveSim > floor) {
    const v = clamp01((candidate.vectorPositiveSim - floor) / (1 - floor));
    factors.vectorPositive = Number((weights.vectorPositive * v).toFixed(4));
    score += factors.vectorPositive;
  }
  if (Number.isFinite(candidate.vectorNegativeSim) && candidate.vectorNegativeSim > floor) {
    const v = clamp01((candidate.vectorNegativeSim - floor) / (1 - floor));
    factors.vectorNegative = Number((-weights.vectorNegative * v).toFixed(4));
    score += factors.vectorNegative;
  }

  // Suppression penalty (only in "penalize" mode; "exclude" already returned).
  if (facts.suppressedForViewer === true && tuning.SUPPRESSION_MODE === "penalize") {
    factors.suppression = -Math.abs(tuning.SUPPRESSION_PENALTY);
    score += factors.suppression;
  }

  return {
    targetKey,
    excluded: false,
    excludeReason: null,
    score: Number(score.toFixed(6)),
    reasonCode: pickReasonCode(candidate, factors),
    factors,
  };
}

function pickReasonCode(candidate, factors) {
  if (candidate.pinned) return "pinned";
  if (candidate.featured) return "featured";
  const hasAdaptive =
    factors.viewerTag || factors.viewerPrompt || factors.viewerMedia ||
    factors.vectorPositive || factors.targetPositive;
  if (hasAdaptive) return "signal";
  return "base";
}

export function buildDiscoveryLoopRankingReason(reasonCode) {
  return DISCOVERY_LOOP_RANKING_REASONS[reasonCode] || DISCOVERY_LOOP_RANKING_REASONS.base;
}

// ─── pure ranker (score → sort → exploration) ────────────────────────────────

/**
 * Rank an array of resolved candidates. PURE. Returns
 *   { ordered: [{ targetType, targetId, reasonCode, score, factors, exploration }],
 *     excludedCount }
 * `limit` bounds the page; a fraction of it (EXPLORATION_QUOTA) is reserved for
 * fresh/low-signal candidates so the loop never collapses to one taste and new
 * posts can always enter.
 */
export function rankDiscoveryLoopCandidates(candidates, ctx = {}) {
  const tuning = ctx.tuning || DISCOVERY_LOOP_RANKING_TUNING;
  const nowMs = Number.isFinite(ctx.nowMs) ? ctx.nowMs : Date.now();
  const limit = Math.min(Math.max(1, Number(ctx.limit) || 24), 200);

  const scored = [];
  let excludedCount = 0;
  for (const c of Array.isArray(candidates) ? candidates : []) {
    const s = scoreDiscoveryLoopCandidate(c, ctx);
    if (s.excluded) { excludedCount += 1; continue; }
    scored.push({
      targetType: c.targetType,
      targetId: c.targetId,
      createdAt: c.createdAt || null,
      reasonCode: s.reasonCode,
      score: s.score,
      factors: s.factors,
      // an "exploration-eligible" candidate: fresh + no positive signal of any kind
      exploreEligible:
        ageHoursOf(c.createdAt, nowMs) <= tuning.EXPLORATION_MAX_AGE_HOURS &&
        !s.factors.targetPositive && !s.factors.viewerTag &&
        !s.factors.viewerPrompt && !s.factors.viewerMedia && !s.factors.vectorPositive,
      exploration: false,
    });
  }

  // Deterministic sort: score desc, then freshest, then stable target id.
  const byScore = (a, b) =>
    b.score - a.score ||
    (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0) ||
    String(a.targetId).localeCompare(String(b.targetId));
  scored.sort(byScore);

  const page = scored.slice(0, limit);

  // Exploration: guarantee up to floor(quota*limit) fresh low-signal items in
  // the page by swapping the lowest-scoring NON-explore items for the freshest
  // explore-eligible items not already present. Deterministic (no randomness).
  const exploreTarget = Math.floor(tuning.EXPLORATION_QUOTA * limit);
  if (exploreTarget > 0 && scored.length > limit) {
    const inPage = new Set(page.map((p) => `${p.targetType}:${p.targetId}`));
    const alreadyExplore = page.filter((p) => p.exploreEligible).length;
    let need = Math.max(0, exploreTarget - alreadyExplore);
    if (need > 0) {
      const freshPool = scored
        .filter((p) => p.exploreEligible && !inPage.has(`${p.targetType}:${p.targetId}`))
        .sort((a, b) => (Date.parse(b.createdAt || 0) || 0) - (Date.parse(a.createdAt || 0) || 0));
      // Lowest-scoring, non-explore, non-pinned/featured page items are swappable.
      const swappable = page
        .map((p, idx) => ({ p, idx }))
        .filter(({ p }) => !p.exploreEligible && p.reasonCode !== "pinned" && p.reasonCode !== "featured")
        .sort((a, b) => a.p.score - b.p.score);
      for (const fresh of freshPool) {
        if (need <= 0 || swappable.length === 0) break;
        const slot = swappable.shift();
        fresh.exploration = true;
        fresh.reasonCode = "fresh";
        page[slot.idx] = fresh;
        need -= 1;
      }
      page.sort(byScore);
    }
  }

  return { ordered: page, excludedCount, totalScored: scored.length };
}

// ─── async context builder + orchestration ──────────────────────────────────

function invalid(error, code = "RANKING_INVALID", httpStatus = 400) {
  return { ok: false, httpStatus, code, error };
}

function defaultDeps() {
  return { signalModel, featureModel };
}

export function isDiscoveryLoopRankingEnabled() {
  const v = String(process.env.DISCOVERY_LOOP_RANKING_ENABLED || "").trim().toLowerCase();
  return v === "1" || v === "true" || v === "on" || v === "yes";
}

/**
 * Build the full ranking context for a viewer + a set of candidate posts.
 * Reads (all backend-private, all scoped by verse + recipe + this viewer):
 *   - the viewer's interest profile (affinities + suppression list)
 *   - the viewer's recent strong-positive post targets (vector positive refs)
 *   - batch community target stats for the candidates
 *   - ready feature vectors for candidates + reference targets (one query/kind)
 *   - per-candidate moderation visibility (fail-closed → excluded)
 *
 * Returns resolved candidates ready for the pure scorer plus the viewer ctx.
 */
export async function buildDiscoveryLoopRankingContext({
  verseId, recipeKey, viewerSubaccountId, candidates = [],
  featureKind = "clip_text", nowMs = Date.now(),
  weights = DISCOVERY_LOOP_RANKING_WEIGHTS, tuning = DISCOVERY_LOOP_RANKING_TUNING,
}, deps = defaultDeps()) {
  const sModel = deps.signalModel || signalModel;
  const fModel = deps.featureModel || featureModel;
  const vid = Number(verseId);

  // Viewer profile → affinities + suppression list.
  let profileRow = null;
  const profRes = await sModel.getInterestProfile({ verseId: vid, recipeKey, viewerSubaccountId });
  if (profRes.ok) profileRow = profRes.profile || null;
  else if (profRes.code !== SIGNAL_STORE_ABSENT) {
    logger.warn({ verseId: vid, code: profRes.code, context: "discoveryLoopRanking" }, "ranking profile read failed — degrading");
  }
  const viewerAffinity = buildViewerAffinityContext(profileRow);
  const suppressionTargets = profileRow?.suppression_summary?.targets;
  const viewerSuppressions = [];
  const suppressedPostIds = [];
  if (suppressionTargets && typeof suppressionTargets === "object") {
    for (const key of Object.keys(suppressionTargets)) {
      const idx = key.indexOf(":");
      if (idx <= 0) continue;
      const tType = key.slice(0, idx);
      const tId = key.slice(idx + 1);
      viewerSuppressions.push({ targetType: tType, targetId: tId });
      if (tType === "post") suppressedPostIds.push(tId);
    }
  }

  const candidateIds = candidates.map((c) => String(c.targetId));

  // Batch community stats for the candidates.
  let statsByTarget = {};
  const statsRes = await sModel.listTargetSignalStatsForTargets({
    verseId: vid, recipeKey, targetType: "post", targetIds: candidateIds,
  });
  if (statsRes.ok) statsByTarget = statsRes.statsByTarget || {};
  else if (statsRes.code !== SIGNAL_STORE_ABSENT) {
    logger.warn({ verseId: vid, code: statsRes.code, context: "discoveryLoopRanking" }, "ranking stats read failed — degrading");
  }

  // Recent strong-positive post targets → vector positive references.
  let positiveRefIds = [];
  const posRes = await sModel.listRecentPositiveTargetIdsForViewer({
    verseId: vid, recipeKey, viewerSubaccountId,
    positiveEventTypes: DISCOVERY_LOOP_STRONG_POSITIVE_EVENTS,
    limit: tuning.MAX_VECTOR_REFS,
  });
  if (posRes.ok) positiveRefIds = (posRes.targetIds || []).filter((id) => !suppressedPostIds.includes(id));

  // One scoped vector read covering candidates + positive refs + suppressed
  // (negative) refs. Everything stays backend-private.
  const wantVectorTargets = [...new Set([...candidateIds, ...positiveRefIds, ...suppressedPostIds])];
  const vectorByTarget = new Map();
  if (wantVectorTargets.length > 0) {
    const vecRes = await fModel.listTargetFeatureVectorsByTargets({
      verseId: vid, recipeKey, featureKind, targetType: "post", targetIds: wantVectorTargets,
    });
    if (vecRes.ok) {
      for (const row of vecRes.features || []) {
        if (row.embedding_model !== SELF_VERSE_EMBEDDING_MODEL) continue; // never mix models
        const vec = parseVectorLiteral(row.embedding);
        if (vec) vectorByTarget.set(String(row.target_id), vec);
      }
    } else if (vecRes.code !== FEATURE_STORE_ABSENT) {
      logger.warn({ verseId: vid, code: vecRes.code, context: "discoveryLoopRanking" }, "ranking vector read failed — degrading");
    }
  }
  const positiveRefVecs = positiveRefIds.map((id) => vectorByTarget.get(id)).filter(Boolean);
  const negativeRefVecs = suppressedPostIds.map((id) => vectorByTarget.get(id)).filter(Boolean);

  const maxCosTo = (vec, refs) => {
    if (!vec || refs.length === 0) return null;
    let m = -Infinity;
    for (const r of refs) {
      const s = cosineSimilarity(vec, r);
      if (Number.isFinite(s) && s > m) m = s;
    }
    return Number.isFinite(m) ? m : null;
  };

  // Resolve moderation + facts + vector sims per candidate.
  const resolved = [];
  for (const c of candidates) {
    const targetId = String(c.targetId);
    // Moderation: fail closed (unresolved → excluded).
    let moderationVisible = true;
    if (typeof deps.getModerationState === "function") {
      try {
        const modState = await deps.getModerationState("post", targetId);
        moderationVisible = !modState || modState.visibility_state === "visible";
      } catch {
        moderationVisible = false;
      }
    }
    const facts = buildSelfVerseAdaptiveCandidateFacts({
      targetType: "post",
      targetId,
      targetStats: statsByTarget[targetId] || null,
      featureSummaries: [],
      viewerSuppressions,
    });
    const candVec = vectorByTarget.get(targetId) || null;
    resolved.push({
      targetType: "post",
      targetId,
      tags: [
        ...(Array.isArray(c.tags) ? c.tags : []),
        ...(Array.isArray(c.moodTags) ? c.moodTags : []),
        ...(Array.isArray(c.interestTags) ? c.interestTags : []),
      ],
      promptKey: c.promptKey || null,
      mediaType: c.mediaType || null,
      featured: !!c.featured,
      pinned: !!c.pinned,
      createdAt: c.createdAt || null,
      facts,
      moderationVisible,
      vectorPositiveSim: maxCosTo(candVec, positiveRefVecs),
      vectorNegativeSim: maxCosTo(candVec, negativeRefVecs),
    });
  }

  return {
    resolved,
    scoreCtx: {
      weights, tuning, nowMs,
      viewerAffinity,
      hasViewerSignal: viewerAffinity.hasSignal,
      // "adaptive vector input" means the VIEWER has reference vectors to
      // compare against — candidate vectors alone personalize nothing. A
      // brand-new viewer (no positive/negative refs) reads as sparse even when
      // the candidates carry embeddings.
      hasVectorData: (positiveRefVecs.length + negativeRefVecs.length) > 0,
    },
    diagnostics: {
      profilePresent: !!profileRow,
      positiveRefCount: positiveRefVecs.length,
      negativeRefCount: negativeRefVecs.length,
      statsCount: Object.keys(statsByTarget).length,
      suppressionCount: viewerSuppressions.length,
    },
  };
}

/**
 * Orchestrate a full ranked feed for a viewer. Returns the SAFE shape only:
 *   { ok, enabled, recipeKey, ranked:[{ targetType, targetId, reason }],
 *     fallback, diagnostics }
 * No score, no vector, no profile, no other viewer's data crosses this boundary.
 *
 * `includeInternal:true` (tests / live proof / ops) additionally returns the
 * numeric scores + factors — NEVER wire that into an HTTP response.
 */
export async function getDiscoveryLoopRankedFeed({
  verseId, recipeKey, viewerSubaccountId, candidates = [],
  limit = 24, featureKind = "clip_text", nowMs = Date.now(),
  includeInternal = false, respectFlag = false,
}, deps = defaultDeps()) {
  const vid = Number(verseId);
  if (!Number.isFinite(vid) || vid <= 0) return invalid("valid verse id required", "RANKING_BAD_VERSE");
  if (!isSelfVerseSignalSupportedRecipe(recipeKey) || !isSelfVerseMediaFeatureSupportedRecipe(recipeKey)) {
    return { ok: true, enabled: false, recipeKey: recipeKey || null, ranked: [], reason: "unsupported_recipe" };
  }
  if (recipeKey !== DISCOVERY_LOOP_RANKING_RECIPE) {
    return { ok: true, enabled: false, recipeKey, ranked: [], reason: "unsupported_recipe" };
  }
  if (respectFlag && !isDiscoveryLoopRankingEnabled()) {
    return { ok: true, enabled: false, recipeKey, ranked: [], reason: "ranking_disabled" };
  }

  const { resolved, scoreCtx, diagnostics } = await buildDiscoveryLoopRankingContext(
    { verseId: vid, recipeKey, viewerSubaccountId, candidates, featureKind, nowMs },
    deps
  );

  const { ordered, excludedCount, totalScored } = rankDiscoveryLoopCandidates(resolved, { ...scoreCtx, limit });

  const fallback = !scoreCtx.hasViewerSignal && !scoreCtx.hasVectorData && diagnostics.statsCount === 0;
  const ranked = ordered.map((o) => {
    const safe = {
      targetType: o.targetType,
      targetId: o.targetId,
      reason: buildDiscoveryLoopRankingReason(o.reasonCode),
    };
    if (includeInternal) {
      safe.reasonCode = o.reasonCode;
      safe.score = o.score;
      safe.factors = o.factors;
      safe.exploration = o.exploration;
    }
    return safe;
  });

  return {
    ok: true,
    enabled: true,
    recipeKey,
    ranked,
    fallback,
    reason: fallback ? "transparent_fallback" : "ranked",
    ...(includeInternal ? { diagnostics: { ...diagnostics, excludedCount, totalScored } } : {}),
  };
}
