/**
 * Recommendation Service — V1 Beta
 *
 * Data-driven, learning recommender that replaces V0's hardcoded heuristics.
 *
 * V1 scoring: taste_vector + co_occurrence_similarity + social + momentum + explore
 * Candidates: DB-driven from verse_metadata (no hardcoded VERSE_CATALOG gate)
 * Signals: verse_user_verse_stats + verse_user_tag_weights (not settings JSON)
 * Caching: per-user snapshot with short TTL
 */

import * as verseHubModel from "../models/verseHubModel.js";
import * as verseEventModel from "../models/verseEventModel.js";
import * as settingsModel from "../models/settingsModel.js";
import { getAllVerseMetadata } from "../contracts/verseMetadataRegistry.js";
import {
  DISMISS_COOLDOWN_DAYS,
  RECENCY_WINDOW_DAYS,
  MOMENTUM_WINDOW_DAYS,
  CO_OCCURRENCE_WINDOW_DAYS,
  V1_WEIGHTS,
  V1_PENALTIES,
  SNAPSHOT_CACHE_TTL_MS,
  RECOMMENDATION_SIGNAL_WEIGHTS,
  RECOMMENDATION_PENALTIES,
} from "./recommendationConfig.js";
import { logger } from "../../shared/logger.js";
import { buildRecommendationV2 } from "./recommendationV2Service.js";
import { containedVerseIds } from "../../verseSupportArch/verseContainmentGate.js";
import { ACCESS_CLASS, blockStatesFor } from "../../verseSupportArch/verseAccessRegistry.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";

// ─── Per-user snapshot cache ─────────────────────────────────────────

const _snapshotCache = new Map();

function getCachedSnapshot(userId) {
  const entry = _snapshotCache.get(userId);
  if (!entry) return null;
  if (Date.now() - entry.builtAt > SNAPSHOT_CACHE_TTL_MS) {
    _snapshotCache.delete(userId);
    return null;
  }
  return entry.snapshot;
}

function setCachedSnapshot(userId, snapshot) {
  _snapshotCache.set(userId, { snapshot, builtAt: Date.now() });
  // Evict old entries if cache grows too large
  if (_snapshotCache.size > 500) {
    const cutoff = Date.now() - SNAPSHOT_CACHE_TTL_MS;
    for (const [key, val] of _snapshotCache.entries()) {
      if (val.builtAt < cutoff) _snapshotCache.delete(key);
    }
  }
}

export function invalidateSnapshotCache(userId) {
  if (userId) _snapshotCache.delete(userId);
  else _snapshotCache.clear();
}

// ─── Helpers ─────────────────────────────────────────────────────────

function clone(v) { return JSON.parse(JSON.stringify(v)); }

function clamp01(v) {
  const n = Number(v || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

function round4(v) { return Number(Number(v || 0).toFixed(4)); }

function daysSince(stamp) {
  if (!stamp) return Infinity;
  const when = new Date(stamp).getTime();
  if (!Number.isFinite(when)) return Infinity;
  return Math.max(0, (Date.now() - when) / 86400000);
}

function recencyDecay(stamp, windowDays = RECENCY_WINDOW_DAYS) {
  const days = daysSince(stamp);
  if (!Number.isFinite(days) || days > windowDays) return 0;
  return clamp01(1 - days / windowDays);
}

function normalizeByMax(records) {
  const vals = Object.values(records || {});
  const max = Math.max(0, ...vals.map(x => Number(x || 0)));
  const out = {};
  for (const [k, v] of Object.entries(records || {})) {
    out[k] = max > 0 ? Number(v || 0) / max : 0;
  }
  return out;
}

function listToLower(values) {
  return Array.from(new Set(
    (Array.isArray(values) ? values : [])
      .map(v => String(v || "").trim().toLowerCase())
      .filter(Boolean)
  ));
}

function rankByMainPriority(state, hasDefault) {
  if (hasDefault) {
    if (state?.isDefault) return 0;
    if (state?.isFavourite) return 1;
    if (state?.isPinned) return 2;
    return 3;
  }
  if (state?.isFavourite) return 0;
  if (state?.isPinned) return 1;
  return 2;
}

async function safeValue(label, task, fallback) {
  try { return await task(); }
  catch (e) {
    logger.warn({ err: e, scope: label }, "Recommendation fallback applied");
    return fallback;
  }
}

function compactError(e) {
  return { message: e?.message || null, code: e?.code || null };
}

// ─── Settings helpers (kept for backward compat during transition) ───

function emptyIntelligenceState() {
  return { verseSignals: {}, hiddenVerses: {}, lastUpdatedAt: null };
}

function ensureSettingsShape(settings) {
  const out = settings && typeof settings === "object" ? clone(settings) : {};
  if (!out.intelligence || typeof out.intelligence !== "object") out.intelligence = {};
  if (!out.platform || typeof out.platform !== "object") out.platform = {};
  if (!out.verses || typeof out.verses !== "object") out.verses = {};
  if (!out.intelligenceState || typeof out.intelligenceState !== "object") {
    out.intelligenceState = emptyIntelligenceState();
  }
  if (!out.intelligenceState.verseSignals || typeof out.intelligenceState.verseSignals !== "object") {
    out.intelligenceState.verseSignals = {};
  }
  if (!out.intelligenceState.hiddenVerses || typeof out.intelligenceState.hiddenVerses !== "object") {
    out.intelligenceState.hiddenVerses = {};
  }
  if (!Array.isArray(out.platform.quickSwitchPinnedVerses)) {
    out.platform.quickSwitchPinnedVerses = [];
  }
  return out;
}

async function loadUserSettings(userId) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    return { row, settings: ensureSettingsShape(row?.settings || {}) };
  } catch (e) {
    logger.warn({ error: compactError(e), userId }, "Recommendation settings fallback applied");
    return { row: null, settings: ensureSettingsShape({}) };
  }
}

// ─── V0 recordVerseSignal (kept for backward compat) ─────────────────

function normalizeAction(action) {
  const clean = String(action || "").trim().toLowerCase();
  if (!clean) return null;
  if (clean === "view") return "click";
  return clean;
}

function ensureVerseSignal(state, verseType) {
  const key = String(verseType || "").trim().toLowerCase();
  if (!key) return null;
  if (!state.verseSignals[key] || typeof state.verseSignals[key] !== "object") {
    state.verseSignals[key] = {
      clickCount: 0, enterCount: 0, joinCount: 0, dismissCount: 0,
      lastClickAt: null, lastEnterAt: null, lastJoinAt: null, lastDismissAt: null,
    };
  }
  return state.verseSignals[key];
}

function applySignalAction(state, verseType, action, atIso) {
  const signal = ensureVerseSignal(state, verseType);
  if (!signal) return;
  if (action === "click") { signal.clickCount = (signal.clickCount || 0) + 1; signal.lastClickAt = atIso; }
  else if (action === "enter") { signal.enterCount = (signal.enterCount || 0) + 1; signal.lastEnterAt = atIso; }
  else if (action === "join") { signal.joinCount = (signal.joinCount || 0) + 1; signal.lastJoinAt = atIso; delete state.hiddenVerses[verseType]; }
  else if (action === "dismiss") { signal.dismissCount = (signal.dismissCount || 0) + 1; signal.lastDismissAt = atIso; state.hiddenVerses[verseType] = atIso; }
  else if (action === "undismiss") { delete state.hiddenVerses[verseType]; }
  state.lastUpdatedAt = atIso;
}

export async function recordVerseSignal(userId, { verseType, action, at = null } = {}) {
  const cleanVerse = String(verseType || "").trim().toLowerCase();
  const normalizedAction = normalizeAction(action);

  // V1: Remove VERSE_SET gate — accept any verse key
  if (!cleanVerse) throw new Error("verseType is required");
  if (!normalizedAction) throw new Error("Unsupported recommendation action");

  const now = at || new Date().toISOString();
  // Applied to the document as it stands at save time. This used to read
  // through loadUserSettings, which answers a FAILED read with an empty shape —
  // and then wrote that shape over the account's real settings.
  let state = null;
  await settingsModel.updateSettingsDocument(userId, (current) => {
    const settings = ensureSettingsShape(current);
    state = settings.intelligenceState || emptyIntelligenceState();
    applySignalAction(state, cleanVerse, normalizedAction, now);
    settings.intelligenceState = state;
    return settings;
  });

  // Invalidate V1 cache
  invalidateSnapshotCache(userId);

  return { verseType: cleanVerse, action: normalizedAction, state };
}

// ─── V1 Scoring Functions ────────────────────────────────────────────

function computeTasteScore(userTagWeights, verseTags) {
  if (!userTagWeights.length || !verseTags.length) return 0;
  const weightMap = new Map(userTagWeights.map(r => [r.tag, r.weight || 0]));
  let total = 0;
  for (const tag of verseTags) {
    const t = String(tag || "").trim().toLowerCase();
    total += weightMap.get(t) || 0;
  }
  // Normalize by tag count to avoid penalizing fewer tags
  return total / verseTags.length;
}

function computeCoOccurrenceSimilarity(verseKey, userTopVerses, pairStatsAgg) {
  if (!userTopVerses.length || !pairStatsAgg.size) return 0;

  let totalSim = 0;
  for (const topVerse of userTopVerses) {
    const [a, b] = [verseKey, topVerse.verseKey].sort();
    const pairKey = `${a}:${b}`;
    const stats = pairStatsAgg.get(pairKey);
    if (!stats) continue;
    const sim = (stats.co_enter || 0) * 0.4 + (stats.co_join || 0) * 0.4 + (stats.co_like || 0) * 0.2;
    totalSim += sim * (topVerse.strength || 1);
  }
  return totalSim;
}

function computeMomentum(verseKey, globalStatsAgg) {
  const stats = globalStatsAgg.get(verseKey);
  if (!stats) return 0;
  return (stats.enters || 0) * 0.4 + (stats.joins || 0) * 0.35 + (stats.likes || 0) * 0.15 + (stats.clicks || 0) * 0.1;
}

function buildV1Reasons({ joined, tasteScore, simScore, socialScore, momentumScore, exploreScore, metaWeightScore, dismissPenalty, friendCount, topSimilarSource, matchedTags, explainEnabled }) {
  if (!explainEnabled) return [];
  const reasons = [];

  if (tasteScore > 0.15 && matchedTags.length > 0) {
    reasons.push(`Matches your interests: ${matchedTags.slice(0, 3).join(", ")}`);
  }
  if (simScore > 0.1 && topSimilarSource) {
    reasons.push(`Users who enjoy ${topSimilarSource} also engage here`);
  }
  if (friendCount > 0) {
    reasons.push(`${friendCount} friend${friendCount > 1 ? "s" : ""} active here`);
  }
  if (socialScore > 0.2 && !friendCount) {
    reasons.push("Your network has recent activity here");
  }
  if (momentumScore > 0.3) {
    reasons.push("Trending on the platform this week");
  }
  if (exploreScore > 0 && !joined) {
    reasons.push("Expand your verse mix");
  }

  if (!reasons.length && joined) {
    reasons.push("Part of your current platform footprint");
  }
  if (!reasons.length && !joined) {
    reasons.push("Recommended based on your usage patterns");
  }

  return reasons.slice(0, 3);
}

// ─── V1 Snapshot Builder ─────────────────────────────────────────────

export async function buildRecommendationSnapshot(userId) {
  // Privacy/eligibility changes can occur on another server. Rebuild using
  // fresh settings until the cache has a shared settings-generation key.
  invalidateSnapshotCache(userId);

  const { settings } = await loadUserSettings(userId);

  // Load DB-driven candidates from verse_metadata
  const metadataMap = await safeValue("getAllVerseMetadata", () => getAllVerseMetadata(), new Map());
  const allVerses = [...metadataMap.values()].filter(v => v.isEnabled && v.isPublic);

  // Load user data
  const joinedRows = await safeValue("getJoinedVerseSubaccounts",
    () => verseHubModel.getJoinedVerseSubaccounts(userId), []);
  const joinedMembershipRows = await safeValue("getJoinedMemberships",
    () => verseHubModel.getJoinedMemberships(userId), []);
  const membershipBySubaccountId = new Map(
    (joinedMembershipRows || [])
      .map((row) => [Number(row?.subaccountId), row])
      .filter(([subaccountId]) => Number.isFinite(subaccountId) && subaccountId > 0)
  );

  const joinedSet = new Set(
    joinedRows
      .filter(r => !r.deactivated_at) // V1 fix: filter deactivated
      .map(r => String(r.versetype || "").trim().toLowerCase())
      .filter(Boolean)
  );

  const defaultVerse = String(settings?.verses?.defaultVerse || "").trim().toLowerCase() || null;
  const pinnedVerses = listToLower(settings?.platform?.quickSwitchPinnedVerses || []);
  const favouriteVerses = listToLower(settings?.verses?.favouriteVerses || []);
  const favouriteVerseIds = (Array.isArray(settings?.verses?.favouriteVerseIds)
    ? settings.verses.favouriteVerseIds
    : [])
    .map(Number)
    .filter((value) => Number.isFinite(value) && value > 0);
  const favouriteVerseOrder = Array.isArray(settings?.verses?.favouriteVerseOrder)
    ? settings.verses.favouriteVerseOrder.map((value) => String(value || "").trim().toLowerCase()).filter(Boolean)
    : [];
  const favSet = new Set(favouriteVerses);
  const favIdSet = new Set(favouriteVerseIds);
  const effectiveFavouriteOrder = favouriteVerseOrder.length > 0
    ? favouriteVerseOrder
    : [
        ...favouriteVerseIds.map((verseId) => `verse:${verseId}`).reverse(),
        ...favouriteVerses.map((verseKey) => `predefined:${verseKey}`).reverse(),
      ];
  const favouriteOrderMap = new Map(effectiveFavouriteOrder.map((identity, index) => [identity, index]));
  const favouriteOrderIndex = (row = {}) => {
    const verseId = Number(row?.verseId);
    const identity = row?.isPredefined !== true && Number.isFinite(verseId) && verseId > 0
      ? `verse:${verseId}`
      : `predefined:${String(row?.verseType || "").trim().toLowerCase()}`;
    return favouriteOrderMap.get(identity) ?? Number.MAX_SAFE_INTEGER;
  };
  const intelligenceState = settings?.intelligenceState || emptyIntelligenceState();

  // Verse root settings (verseSystem) — fine-grained recommendation controls
  const vs = settings?.verseSystem || {};
  const vsRec = vs?.recommendations || {};
  const vsData = vs?.data || {};

  // Recommendation enabled: check both main intelligence toggle AND verse root toggle
  const recommendEnabled =
    settings?.intelligence?.recommendVerses !== false &&
    vsRec.enabled !== false;
  const explainEnabled =
    settings?.intelligence?.explainRecommendations !== false &&
    vsRec.explain !== false;

  // Fine-grained feature toggles (default: all on)
  const allowPersonalization = vsData.allowPersonalization !== false;
  const useTaste = allowPersonalization
    && vsRec.useTaste !== false
    && vsData.allowTasteLearning !== false;
  const useSimilarity = allowPersonalization
    && vsRec.useSimilarity !== false
    && vsData.allowCooccurrenceLearning !== false;
  const useFriendSignals = allowPersonalization && vsRec.useFriendSignals !== false;
  const useMomentum = vsRec.useMomentum !== false;

  // V1: Load from learning tables
  const [userStats, userTagWeights, globalStatsRows, pairStatsRows] = await Promise.all([
    allowPersonalization
      ? safeValue("getUserVerseStats", () => verseEventModel.getUserVerseStats(userId), [])
      : Promise.resolve([]),
    useTaste
      ? safeValue("getUserTagWeights", () => verseEventModel.getUserTagWeights(userId), [])
      : Promise.resolve([]),
    useMomentum
      ? safeValue("getGlobalStats", () => verseEventModel.getGlobalStatsByWindow(MOMENTUM_WINDOW_DAYS), [])
      : Promise.resolve([]),
    useSimilarity
      ? safeValue("getPairStats", () => verseEventModel.getPairStatsByWindow(CO_OCCURRENCE_WINDOW_DAYS), [])
      : Promise.resolve([]),
  ]);

  // Build stat maps
  const userStatsMap = new Map(userStats.map(r => [r.verse_key, r]));

  // Aggregate global stats per verse
  const globalStatsAgg = new Map();
  for (const row of globalStatsRows) {
    const existing = globalStatsAgg.get(row.verse_key) || { enters: 0, joins: 0, likes: 0, clicks: 0 };
    existing.enters += row.enters || 0;
    existing.joins += row.joins || 0;
    existing.likes += row.likes || 0;
    existing.clicks += row.clicks || 0;
    globalStatsAgg.set(row.verse_key, existing);
  }

  // Aggregate pair stats
  const pairStatsAgg = new Map();
  for (const row of pairStatsRows) {
    const key = `${row.verse_key_a}:${row.verse_key_b}`;
    const existing = pairStatsAgg.get(key) || { co_enter: 0, co_join: 0, co_like: 0 };
    existing.co_enter += row.co_enter || 0;
    existing.co_join += row.co_join || 0;
    existing.co_like += row.co_like || 0;
    pairStatsAgg.set(key, existing);
  }

  // Identify user's top engaged verses (for co-occurrence)
  const userTopVerses = (allowPersonalization ? userStats : [])
    .filter(r => (r.enters || 0) + (r.joins || 0) + (r.likes || 0) > 0)
    .map(r => ({
      verseKey: r.verse_key,
      strength: clamp01(((r.enters || 0) * 0.4 + (r.joins || 0) * 0.3 + (r.likes || 0) * 0.2 + (r.clicks || 0) * 0.1) / 10),
    }))
    .sort((a, b) => b.strength - a.strength)
    .slice(0, 5);

  // Social signals (reuse V0 model functions)
  const friendIds = useFriendSignals
    ? await safeValue("getFriendIds", () => verseHubModel.getFriendIds(userId), [])
    : [];
  const friendVerseParticipation = useFriendSignals
    ? await safeValue("getFriendVerseParticipation",
      () => verseHubModel.getFriendVerseParticipation(friendIds), {})
    : {};
  const friendPresenceNorm = normalizeByMax(friendVerseParticipation);

  const friendActivityEvents = useFriendSignals
    ? await safeValue("getRecentFriendVerseActivity",
      () => verseHubModel.getRecentFriendVerseActivity(friendIds, 14), [])
    : [];
  const friendActivityByVerse = {};
  for (const e of friendActivityEvents) {
    const vt = String(e?.verseType || "").trim();
    if (vt) friendActivityByVerse[vt] = (friendActivityByVerse[vt] || 0) + 1;
  }
  const friendActivityNorm = normalizeByMax(friendActivityByVerse);

  // Normalize momentum scores
  const rawMomentum = {};
  for (const verse of allVerses) {
    rawMomentum[verse.verseKey] = computeMomentum(verse.verseKey, globalStatsAgg);
  }
  const momentumNorm = normalizeByMax(rawMomentum);

  // Normalize co-occurrence
  const rawSim = {};
  for (const verse of allVerses) {
    rawSim[verse.verseKey] = computeCoOccurrenceSimilarity(verse.verseKey, userTopVerses, pairStatsAgg);
  }
  const simNorm = normalizeByMax(rawSim);

  // Normalize taste
  const rawTaste = {};
  for (const verse of allVerses) {
    rawTaste[verse.verseKey] = computeTasteScore(userTagWeights, verse.tags || []);
  }
  const tasteNorm = normalizeByMax(rawTaste);

  // ─── Score all verses ──────────────────────────────────────────────

  const scored = allVerses.map(verse => {
    const vk = verse.verseKey;
    const joined = joinedSet.has(vk);
    const stats = userStatsMap.get(vk) || {};
    const friendCount = useFriendSignals ? Number(friendVerseParticipation[vk] || 0) : 0;

    // V1 feature values
    const tasteScore = clamp01(tasteNorm[vk] || 0);
    const simScore = clamp01(simNorm[vk] || 0);
    const socialScore = clamp01(
      (clamp01(friendPresenceNorm[vk] || 0) + clamp01(friendActivityNorm[vk] || 0)) / 2
    );
    const momentumScore = clamp01(momentumNorm[vk] || 0);
    const exploreScore = allowPersonalization && joined ? 0 : 1;
    const metaWeightScore = clamp01(Math.log1p(verse.recommendationWeight || 1) / Math.log1p(5));

    // Recency from V1 stats
    const lastEnter = stats.last_enter_at;
    const lastClick = stats.last_click_at;
    const lastLike = stats.last_like_at;
    const recencyScore = clamp01(
      Math.max(
        recencyDecay(lastEnter, RECENCY_WINDOW_DAYS),
        recencyDecay(lastClick, 21),
        recencyDecay(lastLike, 30)
      )
    );

    // Dismiss penalty from V1 stats
    const lastDismiss = stats.last_dismiss_at;
    const dismissCount = stats.dismisses || 0;
    const hiddenActive = intelligenceState?.hiddenVerses?.[vk] && daysSince(intelligenceState.hiddenVerses[vk]) <= DISMISS_COOLDOWN_DAYS;
    const dismissDecay = recencyDecay(lastDismiss, DISMISS_COOLDOWN_DAYS * 2);
    const dismissPenalty = clamp01((dismissCount > 0 ? dismissDecay * 0.6 : 0) + (hiddenActive ? 0.4 : 0));

    // Legacy feedback (for transition period when V1 stats may be sparse)
    const legacySignal = intelligenceState?.verseSignals?.[vk] || {};
    const feedbackPositive = clamp01(
      (legacySignal.enterCount || 0) * recencyDecay(legacySignal.lastEnterAt, 30) * 0.19 +
      (legacySignal.clickCount || 0) * recencyDecay(legacySignal.lastClickAt, 21) * 0.12 +
      (legacySignal.joinCount || 0) * recencyDecay(legacySignal.lastJoinAt, 45) * 0.22
    );

    // ─── V1 Score (respects verseSystem feature toggles) ─────────────
    const effectiveTaste = useTaste ? tasteScore : 0;
    const effectiveSim = useSimilarity ? simScore : 0;
    const effectiveSocial = useFriendSignals ? socialScore : 0;
    const effectiveMomentum = useMomentum ? momentumScore : 0;
    const effectiveRecency = allowPersonalization ? recencyScore : 0;
    const effectiveFeedbackPositive = allowPersonalization ? feedbackPositive : 0;
    const effectiveDismissPenalty = allowPersonalization ? dismissPenalty : 0;

    const score =
      effectiveTaste * V1_WEIGHTS.taste +
      effectiveSim * V1_WEIGHTS.similarity +
      effectiveSocial * V1_WEIGHTS.social +
      effectiveMomentum * V1_WEIGHTS.momentum +
      exploreScore * V1_WEIGHTS.explore +
      metaWeightScore * V1_WEIGHTS.metaWeight +
      effectiveRecency * V1_WEIGHTS.recency +
      effectiveFeedbackPositive * V1_WEIGHTS.feedbackPositive -
      effectiveDismissPenalty * V1_PENALTIES.dismiss;

    // Find which tags matched for explainability
    const tagWeightMap = new Map(userTagWeights.map(r => [r.tag, r.weight || 0]));
    const matchedTags = useTaste
      ? (verse.tags || []).filter(t => (tagWeightMap.get(String(t).toLowerCase()) || 0) > 0.05)
      : [];

    // Find top similar source for explainability
    let topSimilarSource = null;
    if (useSimilarity && simScore > 0.05 && userTopVerses.length > 0) {
      topSimilarSource = userTopVerses[0]?.verseKey || null;
      // Find the display name from metadata
      const srcMeta = metadataMap.get(topSimilarSource);
      if (srcMeta) topSimilarSource = srcMeta.displayName;
    }

    const reasons = buildV1Reasons({
      joined: allowPersonalization && joined,
      tasteScore: effectiveTaste,
      simScore: effectiveSim,
      socialScore: effectiveSocial,
      momentumScore: effectiveMomentum,
      exploreScore,
      metaWeightScore,
      dismissPenalty: effectiveDismissPenalty,
      friendCount,
      topSimilarSource, matchedTags, explainEnabled,
    });

    return {
      verseType: vk,
      title: verse.displayName || `${vk} verse`,
      description: verse.description || "",
      status: verse.status,
      tags: verse.tags || [],
      // Score + breakdown
      score: round4(score),
      reasonSummary: reasons[0] || null,
      reasons,
      breakdown: {
        taste: round4(effectiveTaste),
        similarity: round4(effectiveSim),
        social: round4(effectiveSocial),
        momentum: round4(effectiveMomentum),
        explore: round4(exploreScore),
        metaWeight: round4(metaWeightScore),
        recency: round4(effectiveRecency),
        feedbackPositive: round4(effectiveFeedbackPositive),
        dismissPenalty: round4(effectiveDismissPenalty),
      },
      // Compat fields
      joined,
      friendCount,
      directEngagement: round4(effectiveRecency),
      relatedUse: round4(effectiveSim),
      ecosystemMomentum: round4(effectiveMomentum),
      friendActivity: useFriendSignals ? round4(clamp01(friendActivityNorm[vk] || 0)) : 0,
      recency: round4(effectiveRecency),
      feedbackAffinity: round4(effectiveFeedbackPositive),
      feedbackPenalty: round4(effectiveDismissPenalty),
      isHiddenByUser: allowPersonalization && !!hiddenActive,
      lastInteractionAt: allowPersonalization
        ? (lastEnter || lastClick || lastLike || legacySignal.lastEnterAt || null)
        : null,
      quickSwitchPath: `/verse/${vk}`,
      // V1 new fields
      matchedTags,
      recommendationWeight: verse.recommendationWeight || 1,
      likeCount: verse.likeCount || 0,
      memberCount: verse.memberCount || 0,
      // Visual assets
      heroImageUrl: verse.heroImageUrl || null,
      heroBackgroundUrl: verse.heroBackgroundUrl || null,
      visuals: verse.visuals || { heroUrl: null, backgroundUrl: null, searchGifUrl: null, carouselUrls: [] },
    };
  });

  // ─── Build subaccount panel ────────────────────────────────────────

  const verseCardsByType = Object.fromEntries(scored.map(r => [r.verseType, r]));
  const pinSet = new Set(pinnedVerses);
  const hasDefaultVerse = !!defaultVerse;
  const pinnedOrderMap = new Map(pinnedVerses.map((verseType, index) => [verseType, index]));
  const pinOrderIndex = (verseType) => (
    Number.isFinite(Number(pinnedOrderMap.get(verseType)))
      ? Number(pinnedOrderMap.get(verseType))
      : Number.MAX_SAFE_INTEGER
  );

  const subaccountPanel = joinedRows
    .filter(r => !r.deactivated_at)
    .map(row => {
      const vt = String(row.versetype || "").trim().toLowerCase();
      if (!vt) return null;
      const card = verseCardsByType[vt] || null;
      const profile = row.profiledata || {};
      const stats = userStatsMap.get(vt) || {};
      const lastUsedAt = stats.last_enter_at || row.created_at || null;
      const membership = membershipBySubaccountId.get(Number(row.id)) || {};
      if (!membership.verseId && vt === "aesthetic_club") return null;
      const slug = String(membership.slug || "").trim();
      const isSelfVerse = slug && membership.isPredefined !== true;
      const routeKey = isSelfVerse ? slug : vt;
      const defaultSurface = String(membership.defaultSurface || "").trim();

      return {
        verseType: vt,
        verseId: membership.verseId || null,
        slug: slug || null,
        isPredefined: membership.isPredefined === true,
        defaultSurface: defaultSurface || null,
        archetype: membership.archetype || null,
        recipeKey: membership.recipeKey || null,
        ownerUserId: membership.ownerUserId || null,
        // Track A / A2c — carried from the membership row; display only.
        foundingAt: membership.foundingAt || null,
        title: membership.name || card?.title || `${vt} verse`,
        description: membership.isPredefined === true
          ? (card?.description || "")
          : (membership.description || ""),
        subaccountId: row.id || null,
        profile: {
          username: profile.username || null,
          name: profile.name || null,
          pfp: profile.pfp || null,
          bio: profile.bio || null,
        },
        createdAt: row.created_at || null,
        joinedAt: membership.joinedAt || null,
        lastUsedAt,
        isDefault: defaultVerse === vt,
        isPinned: pinSet.has(vt),
        isFavourite: isSelfVerse && Number(membership.verseId) > 0
          ? favIdSet.has(Number(membership.verseId))
          : favSet.has(vt),
        activityScore: round4(clamp01(recencyDecay(lastUsedAt, 45))),
        quickSwitchPath: defaultSurface && isSelfVerse
          ? `/verse/${encodeURIComponent(routeKey)}/${encodeURIComponent(defaultSurface)}`
          : `/verse/${encodeURIComponent(routeKey)}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      const priorityDelta = rankByMainPriority(a, hasDefaultVerse) - rankByMainPriority(b, hasDefaultVerse);
      if (priorityDelta !== 0) return priorityDelta;
      if (a.isFavourite && b.isFavourite) {
        const favouriteDelta = favouriteOrderIndex(a) - favouriteOrderIndex(b);
        if (favouriteDelta !== 0) return favouriteDelta;
      }
      if (a.isPinned && b.isPinned) {
        const pinDelta = pinOrderIndex(a.verseType) - pinOrderIndex(b.verseType);
        if (pinDelta !== 0) return pinDelta;
      }
      return String(b.lastUsedAt || "").localeCompare(String(a.lastUsedAt || ""));
    });

  // ─── Build buckets ─────────────────────────────────────────────────

  const joinedVerses = subaccountPanel
    // "Joined" means a Verse the viewer participates in but does not own.
    // Owner seats remain available through My Verses and must not be duplicated.
    .filter((row) => row.ownerUserId == null || Number(row.ownerUserId) !== Number(userId))
    .map((row) => {
      const card = verseCardsByType[row.verseType] || null;
      const selfVerseIdentity = row.isPredefined !== true && row.slug
        ? String(row.slug).trim().toLowerCase()
        : row.verseType;
      return {
        ...(card || {
          description: "",
          status: "active",
          tags: [],
          score: row.activityScore || 0,
          reasons: [],
          breakdown: {},
          visuals: { heroUrl: null, backgroundUrl: null, searchGifUrl: null, carouselUrls: [] },
        }),
        ...row,
        verseType: selfVerseIdentity,
        templateKey: row.verseType,
        title: row.title,
        description: row.description || "",
        subaccountProfile: row.profile || {},
        joinedAt: row.joinedAt || null,
      };
    })
    .sort((a, b) => {
      const priorityDelta = rankByMainPriority(a, hasDefaultVerse) - rankByMainPriority(b, hasDefaultVerse);
      if (priorityDelta !== 0) return priorityDelta;
      if (a.isFavourite && b.isFavourite) {
        const favouriteDelta = favouriteOrderIndex(a) - favouriteOrderIndex(b);
        if (favouriteDelta !== 0) return favouriteDelta;
      }
      if (a.isPinned && b.isPinned) {
        const pinDelta = pinOrderIndex(a.verseType) - pinOrderIndex(b.verseType);
        if (pinDelta !== 0) return pinDelta;
      }
      return (b.score || 0) - (a.score || 0);
    });

  const v2Result = recommendEnabled
    ? await safeValue("buildRecommendationV2", () => buildRecommendationV2({
      userId,
      metadataMap,
      settings,
      legacyUserStats: userStats,
      legacyTagWeights: userTagWeights,
      intelligenceState,
      friendIds,
      explainEnabled,
    }), {
      recommendations: [],
      hiddenRecommendations: [],
      signals: { personalizationAllowed: false, tasteSources: { created: 0, joined: 0, events: 0 } },
      meta: {
        scoringModel: "v2-instance-aware",
        requestedCount: 5,
        eligibleCount: 0,
        returnedCount: 0,
        engineAvailable: false,
        shortageReason: "v2_build_failed",
      },
    })
    : {
      recommendations: [],
      hiddenRecommendations: [],
      signals: { personalizationAllowed: false, tasteSources: { created: 0, joined: 0, events: 0 } },
      meta: {
        scoringModel: "v2-instance-aware",
        requestedCount: 5,
        eligibleCount: 0,
        returnedCount: 0,
        engineAvailable: true,
        shortageReason: "user_recommendations_disabled",
      },
    };

  const recommendedVerses = v2Result.recommendations || [];
  const hiddenRecommendations = v2Result.hiddenRecommendations || [];
  const effectiveRecommendEnabled = recommendEnabled && v2Result.meta?.engineAvailable !== false;

  // V2 emits one deterministic, score-ordered list of at most five. Secondary
  // shelves are views over that same order; they never rerank the result.
  const likelyNext = recommendedVerses.slice(0, 5);
  const friendRelevant = recommendedVerses.filter(r => r.friendCount > 0).slice(0, 5);
  const trending = recommendedVerses.filter(r => r.breakdown?.momentum >= 0.4).slice(0, 5);
  const explore = recommendedVerses.filter(r => r.breakdown?.explore > 0 && r.breakdown?.taste < 0.2).slice(0, 5);

  const snapshot = {
    joinedVerses,
    recommendedVerses,
    directory: scored.sort((a, b) => (b.score || 0) - (a.score || 0)),
    recommendedBuckets: { likelyNext, friendRelevant, trending, explore },
    hiddenRecommendations,
    subaccountPanel,
    settingsContext: {
      defaultVerse,
      pinnedVerses,
      favouriteVerses,
      favouriteVerseIds,
      favouriteVerseOrder,
      recommendEnabled: effectiveRecommendEnabled,
      explainEnabled,
      recommendationModel: "v2-instance-aware",
    },
    signals: {
      topInterestVerse: allowPersonalization ? (userTopVerses[0]?.verseKey || null) : null,
      joinedCount: joinedVerses.length,
      friendCount: useFriendSignals ? friendIds.length : 0,
      friendVerseParticipation: useFriendSignals ? friendVerseParticipation : {},
      friendActivityByVerse: useFriendSignals ? friendActivityByVerse : {},
      recommendationV2: v2Result.signals,
      engagementByVerse: Object.fromEntries(
        (allowPersonalization ? userStats : []).map(r => [r.verse_key, {
          eventCount: (r.enters || 0) + (r.clicks || 0) + (r.joins || 0),
          enters: r.enters || 0,
          clicks: r.clicks || 0,
          joins: r.joins || 0,
          likes: r.likes || 0,
          lastEnterAt: r.last_enter_at || null,
          lastClickAt: r.last_click_at || null,
        }])
      ),
      feedbackByVerse: Object.fromEntries(
        [...scored, ...recommendedVerses, ...hiddenRecommendations].map(r => [r.candidateId || r.verseType, {
          positive: r.feedbackAffinity,
          penalty: r.feedbackPenalty,
          hidden: r.isHiddenByUser,
          lastInteractionAt: r.lastInteractionAt,
        }])
      ),
    },
    // V1 metadata
    v1: {
      scoringModel: "v1-beta",
      weights: V1_WEIGHTS,
      penalties: V1_PENALTIES,
      candidateSource: "verse_metadata",
      candidateCount: allVerses.length,
    },
    v2: v2Result.meta,
  };

  // ── PHASE 5 — platform containment, applied to DISCOVERY only. ──────────
  //
  // Applied to the assembled snapshot rather than to each candidate source,
  // because the snapshot is where every discovery list finally exists and
  // `searchVersesForUser` reads `directory` straight off it — one filter covers
  // both declared surfaces, and a future shelf added to this object inherits it
  // instead of needing its own gate.
  //
  // `joinedVerses` and `subaccountPanel` are deliberately NOT filtered. Those
  // are the viewer's OWN memberships, not discovery, and silently deleting a
  // Verse somebody belongs to from their own list would tell them nothing. A
  // quarantined Verse stays visible there and refuses at the door with a 451
  // that says the platform withheld it — which is the truth, and is the only
  // place they can learn it.
  // Classes `discovery` and `search` both block at BOTH containment states, so
  // one set covers the snapshot and the search that reads it off the snapshot.
  const withheld = await safeValue("containedVerseIds",
    () => containedVerseIds({ states: blockStatesFor(ACCESS_CLASS.DISCOVERY) }), new Set());
  const snapshotContained = withheld.size ? withholdContained(snapshot, withheld) : snapshot;
  // Track A / A2a (R3) — outreach drafts are withheld from every discovery list
  // on the snapshot BEFORE it is cached, so neither a cached card nor search
  // (which reads the snapshot) can surface one.
  const snapshotServed = await withholdOutreachDrafts(snapshotContained);

  setCachedSnapshot(userId, snapshotServed);
  return snapshotServed;
}

// Unlike containment, drafts also leave the viewer's OWN seat lists: a draft
// is the operator's workbench, managed from their drafts panel, and the quick
// switcher (`subaccountPanel`) must not surface it either.
async function withholdOutreachDrafts(snapshot) {
  const exclusion = await outreachDraftGuard.exclusion();
  if (!exclusion?.available || (exclusion.ids.size === 0 && exclusion.slugs.size === 0)) return snapshot;
  const withheld = new Set([...exclusion.ids].map(String));
  const draftFree = withholdContained(snapshot, withheld);
  const keepSeat = (row) => !(row?.verseId != null && withheld.has(String(row.verseId)))
    && !(row?.slug && exclusion.slugs.has(String(row.slug)));
  return {
    ...draftFree,
    joinedVerses: (draftFree.joinedVerses || []).filter(keepSeat),
    subaccountPanel: (draftFree.subaccountPanel || []).filter(keepSeat),
  };
}

/**
 * Remove contained Verses from every discovery list on a snapshot.
 *
 * Note the cache: a snapshot lives 45 seconds, so applying containment can take
 * up to that long to clear a Verse from a viewer who already has one. That is a
 * property of the existing cache, not of containment, and it is stated in the
 * operation's claim text rather than hidden — the entry surfaces refuse
 * immediately, so the worst case is a stale card that leads to a 451.
 */
function withholdContained(snapshot, withheld) {
  const keep = (row) => !(row?.verseId != null && withheld.has(String(row.verseId)));
  const buckets = snapshot.recommendedBuckets || {};
  return {
    ...snapshot,
    directory: (snapshot.directory || []).filter(keep),
    recommendedVerses: (snapshot.recommendedVerses || []).filter(keep),
    hiddenRecommendations: (snapshot.hiddenRecommendations || []).filter(keep),
    recommendedBuckets: Object.fromEntries(
      Object.entries(buckets).map(([name, rows]) => [name, (rows || []).filter(keep)]),
    ),
  };
}

// ─── Search ──────────────────────────────────────────────────────────

export async function searchVersesForUser(userId, query) {
  const snapshot = await buildRecommendationSnapshot(userId);
  const clean = String(query || "").trim().toLowerCase();
  if (!clean) return snapshot.directory.slice(0, 10);

  return snapshot.directory
    .filter(verse => {
      const hay = [verse.verseType, verse.title, verse.description, ...(verse.tags || []), ...(verse.reasons || [])].join(" ").toLowerCase();
      return hay.includes(clean);
    })
    .slice(0, 10);
}
