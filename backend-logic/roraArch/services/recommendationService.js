import * as verseHubModel from "../models/verseHubModel.js";
import * as settingsModel from "../models/settingsModel.js";
import {
  DISMISS_COOLDOWN_DAYS,
  RECENCY_WINDOW_DAYS,
  RECOMMENDATION_PENALTIES,
  RECOMMENDATION_SIGNAL_WEIGHTS,
  VERSE_CATALOG,
  VERSE_RELATION_MATRIX,
} from "./recommendationConfig.js";

const VERSE_SET = new Set(VERSE_CATALOG.map((verse) => verse.verseType));

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function compactError(error) {
  return {
    message: error?.message || null,
    code: error?.code || null,
    details: error?.details || null,
    hint: error?.hint || null,
  };
}

async function safeValue(label, task, fallbackValue) {
  try {
    return await task();
  } catch (error) {
    console.warn(`[recommendation.${label}] recoverable failure`, compactError(error));
    return fallbackValue;
  }
}

function clamp01(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function normalizeByMax(records) {
  const values = Object.values(records || {});
  const max = Math.max(0, ...values.map((x) => Number(x || 0)));
  const out = {};
  for (const [key, value] of Object.entries(records || {})) {
    out[key] = max > 0 ? Number(value || 0) / max : 0;
  }
  return out;
}

function normalizeEngagement(rawByVerse) {
  const scalar = {};
  for (const [verseType, row] of Object.entries(rawByVerse || {})) {
    const weighted = Number(row?.weightedEvents || 0);
    const count = Number(row?.eventCount || 0);
    scalar[verseType] = weighted + count * 0.3;
  }
  return normalizeByMax(scalar);
}

function daysSince(stamp) {
  if (!stamp) return Number.POSITIVE_INFINITY;
  const when = new Date(stamp).getTime();
  if (!Number.isFinite(when)) return Number.POSITIVE_INFINITY;
  return Math.max(0, (Date.now() - when) / (1000 * 60 * 60 * 24));
}

function recencyDecay(stamp, windowDays = RECENCY_WINDOW_DAYS) {
  const days = daysSince(stamp);
  if (!Number.isFinite(days)) return 0;
  if (days > windowDays) return 0;
  return clamp01(1 - days / windowDays);
}

function round4(value) {
  return Number(Number(value || 0).toFixed(4));
}

function listToLower(values) {
  return Array.from(
    new Set(
      (Array.isArray(values) ? values : [])
        .map((value) => String(value || "").trim().toLowerCase())
        .filter(Boolean)
    )
  );
}

function emptyIntelligenceState() {
  return {
    verseSignals: {},
    hiddenVerses: {},
    lastUpdatedAt: null,
  };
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

function ensureVerseSignal(state, verseType) {
  const key = String(verseType || "").trim().toLowerCase();
  if (!key) return null;
  if (!state.verseSignals[key] || typeof state.verseSignals[key] !== "object") {
    state.verseSignals[key] = {
      clickCount: 0,
      enterCount: 0,
      joinCount: 0,
      dismissCount: 0,
      lastClickAt: null,
      lastEnterAt: null,
      lastJoinAt: null,
      lastDismissAt: null,
    };
  }
  return state.verseSignals[key];
}

async function loadUserSettings(userId) {
  try {
    const row = await settingsModel.getSettingsRow(userId);
    const settings = ensureSettingsShape(row?.settings || {});
    return { row, settings };
  } catch (error) {
    console.warn("[recommendation.loadUserSettings] fallback to defaults", compactError(error));
    return { row: null, settings: ensureSettingsShape({}) };
  }
}

function normalizeAction(action) {
  const clean = String(action || "").trim().toLowerCase();
  if (!clean) return null;
  if (clean === "view") return "click";
  return clean;
}

function hiddenVerseActive(state, verseType) {
  const stamp = state?.hiddenVerses?.[verseType];
  if (!stamp) return false;
  return daysSince(stamp) <= DISMISS_COOLDOWN_DAYS;
}

function applySignalAction(state, verseType, action, atIso) {
  const signal = ensureVerseSignal(state, verseType);
  if (!signal) return;

  if (action === "click") {
    signal.clickCount = Number(signal.clickCount || 0) + 1;
    signal.lastClickAt = atIso;
  } else if (action === "enter") {
    signal.enterCount = Number(signal.enterCount || 0) + 1;
    signal.lastEnterAt = atIso;
  } else if (action === "join") {
    signal.joinCount = Number(signal.joinCount || 0) + 1;
    signal.lastJoinAt = atIso;
    delete state.hiddenVerses[verseType];
  } else if (action === "dismiss") {
    signal.dismissCount = Number(signal.dismissCount || 0) + 1;
    signal.lastDismissAt = atIso;
    state.hiddenVerses[verseType] = atIso;
  } else if (action === "undismiss") {
    delete state.hiddenVerses[verseType];
  }

  state.lastUpdatedAt = atIso;
}

function feedbackScoreForVerse(state, verseType) {
  const signal = state?.verseSignals?.[verseType] || {};
  const clickBoost = Number(signal.clickCount || 0) * recencyDecay(signal.lastClickAt, 21) * 0.12;
  const enterBoost = Number(signal.enterCount || 0) * recencyDecay(signal.lastEnterAt, 30) * 0.19;
  const joinBoost = Number(signal.joinCount || 0) * recencyDecay(signal.lastJoinAt, 45) * 0.22;
  const dismissWeight = Number(signal.dismissCount || 0) * recencyDecay(signal.lastDismissAt, 18) * 0.25;

  const hiddenActive = hiddenVerseActive(state, verseType);
  const hiddenPenalty = hiddenActive ? 1 : 0;

  const positive = clamp01(clickBoost + enterBoost + joinBoost);
  const penalty = clamp01(dismissWeight + hiddenPenalty);
  const lastInteractionAt =
    signal.lastEnterAt ||
    signal.lastClickAt ||
    signal.lastJoinAt ||
    signal.lastDismissAt ||
    null;

  return {
    positive,
    penalty,
    hidden: hiddenActive,
    lastInteractionAt,
    signal,
  };
}

function normalizeEngagementRecency(rawByVerse) {
  const scalar = {};
  for (const [verseType, row] of Object.entries(rawByVerse || {})) {
    scalar[verseType] = recencyDecay(row?.lastEventAt, RECENCY_WINDOW_DAYS);
  }
  return normalizeByMax(scalar);
}

function buildInterestVector(joinedSet, engagementNorm, feedbackPositiveNorm) {
  const out = {};
  for (const verse of VERSE_CATALOG) {
    const vt = verse.verseType;
    const joinedSignal = joinedSet.has(vt) ? 0.45 : 0;
    const engagementSignal = clamp01(engagementNorm[vt] || 0);
    const feedbackSignal = clamp01(feedbackPositiveNorm[vt] || 0) * 0.65;
    out[vt] = clamp01(joinedSignal + engagementSignal + feedbackSignal);
  }
  return out;
}

function relatedSignal(candidateVerseType, interestVec) {
  let total = 0;
  for (const [sourceVerse, sourceScore] of Object.entries(interestVec || {})) {
    const rel = Number(VERSE_RELATION_MATRIX[sourceVerse]?.[candidateVerseType] || 0);
    total += rel * Number(sourceScore || 0);
  }
  return clamp01(total);
}

function buildReasons({
  joined,
  friendCount,
  relatedUse,
  directEngagement,
  ecosystemMomentum,
  topInterestVerse,
  feedback,
  friendActivity,
  defaultAffinity,
  explainEnabled,
}) {
  if (!explainEnabled) {
    return [];
  }

  const reasons = [];

  if (joined && directEngagement > 0.25) {
    reasons.push("You are actively engaging in this verse.");
  }
  if (feedback.positive > 0.2 && feedback.signal?.lastEnterAt) {
    reasons.push("You have been returning to this verse recently.");
  }
  if (friendCount > 0) {
    reasons.push(`${friendCount} friend${friendCount > 1 ? "s" : ""} are active here.`);
  }
  if (friendActivity > 0.3) {
    reasons.push("Your network has recent activity in this verse.");
  }
  if (!joined && topInterestVerse && relatedUse > 0.2) {
    reasons.push(`Related to your recent activity in ${topInterestVerse}.`);
  }
  if (defaultAffinity > 0.5 && joined) {
    reasons.push("Set as your default verse context.");
  }
  if (ecosystemMomentum > 0.45) {
    reasons.push("Strong platform momentum this week.");
  }

  if (!reasons.length && !joined) {
    reasons.push("Expands your verse mix based on current usage.");
  }
  if (!reasons.length && joined) {
    reasons.push("Part of your current platform footprint.");
  }

  return reasons.slice(0, 3);
}

function toVerseCard(verse, overrides = {}) {
  return {
    verseType: verse.verseType,
    title: verse.title,
    description: verse.description,
    status: verse.status,
    tags: verse.tags,
    launchOrder: verse.launchOrder,
    ...overrides,
  };
}

function groupByVerseActivity(events = []) {
  const out = {};
  for (const event of events) {
    const vt = String(event?.verseType || "").trim();
    if (!vt) continue;
    out[vt] = (out[vt] || 0) + 1;
  }
  return out;
}

function buildRecommendedBuckets(recommendedVerses = []) {
  const likelyNext = recommendedVerses.slice(0, 6);
  const friendRelevant = recommendedVerses
    .filter((row) => Number(row.friendCount || 0) > 0)
    .slice(0, 6);
  const trending = recommendedVerses
    .filter((row) => Number(row.ecosystemMomentum || 0) >= 0.55)
    .slice(0, 6);

  return {
    likelyNext,
    friendRelevant,
    trending,
  };
}

function buildSubaccountPanel({
  joinedRows = [],
  verseCardsByType = {},
  userEngagementRaw = {},
  intelligenceState,
  defaultVerse,
  pinnedVerses = [],
}) {
  const pinned = new Set(listToLower(pinnedVerses));
  const out = (joinedRows || [])
    .map((row) => {
      const verseType = String(row.versetype || "").trim().toLowerCase();
      if (!verseType) return null;
      const card = verseCardsByType[verseType] || null;
      const feedback = feedbackScoreForVerse(intelligenceState, verseType);
      const engagement = userEngagementRaw?.[verseType] || {};
      const profile = row.profiledata || {};

      const lastUsedAt =
        feedback.signal?.lastEnterAt ||
        engagement.lastEventAt ||
        row.created_at ||
        null;

      const activityScore = clamp01(
        Number(card?.directEngagement || 0) * 0.6 +
        recencyDecay(lastUsedAt, 45) * 0.4
      );

      return {
        verseType,
        title: card?.title || `${verseType} verse`,
        subaccountId: row.id || null,
        profile: {
          username: profile.username || null,
          name: profile.name || null,
          pfp: profile.pfp || null,
          bio: profile.bio || null,
        },
        createdAt: row.created_at || null,
        lastUsedAt,
        lastEventAt: engagement.lastEventAt || null,
        isDefault: defaultVerse === verseType,
        isPinned: pinned.has(verseType),
        activityScore: round4(activityScore),
        quickSwitchPath: `/verse/${verseType}`,
      };
    })
    .filter(Boolean)
    .sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      const aLast = String(a.lastUsedAt || "");
      const bLast = String(b.lastUsedAt || "");
      if (aLast < bLast) return 1;
      if (aLast > bLast) return -1;
      return String(a.verseType).localeCompare(String(b.verseType));
    });

  return out;
}

export async function recordVerseSignal(userId, { verseType, action, at = null } = {}) {
  const cleanVerse = String(verseType || "").trim().toLowerCase();
  const normalizedAction = normalizeAction(action);

  if (!cleanVerse || !VERSE_SET.has(cleanVerse)) {
    throw new Error("Unsupported verseType for recommendation feedback");
  }
  if (!normalizedAction) {
    throw new Error("Unsupported recommendation action");
  }

  const now = at || new Date().toISOString();
  const { settings } = await loadUserSettings(userId);
  const state = settings.intelligenceState || emptyIntelligenceState();

  applySignalAction(state, cleanVerse, normalizedAction, now);
  settings.intelligenceState = state;

  await settingsModel.upsertSettingsRow(userId, settings);

  return {
    verseType: cleanVerse,
    action: normalizedAction,
    state,
  };
}

export async function buildRecommendationSnapshot(userId) {
  const { settings } = await loadUserSettings(userId);
  const joinedRows = await safeValue(
    "getJoinedVerseSubaccounts",
    () => verseHubModel.getJoinedVerseSubaccounts(userId),
    []
  );

  const joinedSet = new Set(
    joinedRows
      .map((row) => String(row.versetype || "").trim().toLowerCase())
      .filter(Boolean)
  );

  const defaultVerse = String(settings?.verses?.defaultVerse || "").trim().toLowerCase() || null;
  const pinnedVerses = listToLower(settings?.platform?.quickSwitchPinnedVerses || []);
  const recommendEnabled = settings?.intelligence?.recommendVerses !== false;
  const explainEnabled = settings?.intelligence?.explainRecommendations !== false;
  const intelligenceState = settings?.intelligenceState || emptyIntelligenceState();

  const friendIds = await safeValue(
    "getFriendIds",
    () => verseHubModel.getFriendIds(userId),
    []
  );
  const friendVerseParticipation = await safeValue(
    "getFriendVerseParticipation",
    () => verseHubModel.getFriendVerseParticipation(friendIds),
    {}
  );
  const friendPresenceNorm = normalizeByMax(friendVerseParticipation);

  const globalParticipation = await safeValue(
    "getGlobalVerseParticipation",
    () => verseHubModel.getGlobalVerseParticipation(),
    {}
  );
  const globalMomentumNorm = normalizeByMax(globalParticipation);

  const userEngagementRaw = await safeValue(
    "getUserVerseEngagement",
    () => verseHubModel.getUserVerseEngagement(
      joinedRows.map((row) => row.id),
      45
    ),
    {}
  );
  const engagementNorm = normalizeEngagement(userEngagementRaw);
  const engagementRecencyNorm = normalizeEngagementRecency(userEngagementRaw);

  const friendActivityEvents = await safeValue(
    "getRecentFriendVerseActivity",
    () => verseHubModel.getRecentFriendVerseActivity(friendIds, 14),
    []
  );
  const friendActivityByVerse = groupByVerseActivity(friendActivityEvents);
  const friendActivityNorm = normalizeByMax(friendActivityByVerse);

  const feedbackPositiveRaw = {};
  for (const verse of VERSE_CATALOG) {
    const vt = verse.verseType;
    feedbackPositiveRaw[vt] = feedbackScoreForVerse(intelligenceState, vt).positive;
  }
  const feedbackPositiveNorm = normalizeByMax(feedbackPositiveRaw);

  const interestVec = buildInterestVector(joinedSet, engagementNorm, feedbackPositiveNorm);
  const topInterestVerse = Object.entries(interestVec)
    .sort((a, b) => Number(b[1]) - Number(a[1]))[0]?.[0] || null;

  const scored = VERSE_CATALOG.map((verse) => {
    const vt = verse.verseType;
    const joined = joinedSet.has(vt);
    const friendCount = Number(friendVerseParticipation[vt] || 0);
    const directEngagement = clamp01(engagementNorm[vt] || 0);
    const relatedUse = relatedSignal(vt, interestVec);
    const friendPresence = clamp01(friendPresenceNorm[vt] || 0);
    const ecosystemMomentum = clamp01(globalMomentumNorm[vt] || 0);
    const exploration = joined ? 0 : 1;
    const recency = clamp01(engagementRecencyNorm[vt] || 0);
    const friendActivity = clamp01(friendActivityNorm[vt] || 0);
    const defaultAffinity = defaultVerse === vt ? 1 : 0;
    const feedback = feedbackScoreForVerse(intelligenceState, vt);

    const scoreBase =
      relatedUse * RECOMMENDATION_SIGNAL_WEIGHTS.relatedUse +
      friendPresence * RECOMMENDATION_SIGNAL_WEIGHTS.friendPresence +
      directEngagement * RECOMMENDATION_SIGNAL_WEIGHTS.directEngagement +
      ecosystemMomentum * RECOMMENDATION_SIGNAL_WEIGHTS.ecosystemMomentum +
      exploration * RECOMMENDATION_SIGNAL_WEIGHTS.exploration +
      feedback.positive * RECOMMENDATION_SIGNAL_WEIGHTS.feedbackPositive +
      recency * RECOMMENDATION_SIGNAL_WEIGHTS.recency +
      friendActivity * RECOMMENDATION_SIGNAL_WEIGHTS.friendActivity +
      defaultAffinity * RECOMMENDATION_SIGNAL_WEIGHTS.defaultVerseAffinity;

    const score = scoreBase - feedback.penalty * RECOMMENDATION_PENALTIES.dismiss;

    const reasons = buildReasons({
      joined,
      friendCount,
      relatedUse,
      directEngagement,
      ecosystemMomentum,
      topInterestVerse,
      feedback,
      friendActivity,
      defaultAffinity,
      explainEnabled,
    });

    return toVerseCard(verse, {
      joined,
      score: round4(score),
      reasonSummary: reasons[0] || null,
      reasons,
      friendCount,
      directEngagement: round4(directEngagement),
      relatedUse: round4(relatedUse),
      ecosystemMomentum: round4(ecosystemMomentum),
      friendActivity: round4(friendActivity),
      recency: round4(recency),
      feedbackAffinity: round4(feedback.positive),
      feedbackPenalty: round4(feedback.penalty),
      isHiddenByUser: feedback.hidden,
      lastInteractionAt: feedback.lastInteractionAt || null,
      quickSwitchPath: `/verse/${vt}`,
    });
  });

  const verseCardsByType = Object.fromEntries(
    scored.map((row) => [row.verseType, row])
  );

  const joinedVerses = scored
    .filter((row) => row.joined)
    .map((row) => {
      const subAcc = joinedRows.find(
        (x) => String(x.versetype || "").trim().toLowerCase() === row.verseType
      );
      const pinnedSet = new Set(pinnedVerses);
      return {
        ...row,
        subaccountId: subAcc?.id || null,
        subaccountProfile: subAcc?.profiledata || {},
        joinedAt: subAcc?.created_at || null,
        isDefault: defaultVerse === row.verseType,
        isPinned: pinnedSet.has(row.verseType),
      };
    })
    .sort((a, b) => {
      if (a.isDefault && !b.isDefault) return -1;
      if (!a.isDefault && b.isDefault) return 1;
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      if (Number(a.score || 0) < Number(b.score || 0)) return 1;
      if (Number(a.score || 0) > Number(b.score || 0)) return -1;
      return String(a.verseType).localeCompare(String(b.verseType));
    });

  const recommendationCandidates = scored
    .filter((row) => !row.joined)
    .sort((a, b) => Number(b.score || 0) - Number(a.score || 0));

  const hiddenRecommendations = recommendationCandidates
    .filter((row) => row.isHiddenByUser)
    .slice(0, 8);

  const recommendedVerses = recommendEnabled
    ? recommendationCandidates.filter((row) => !row.isHiddenByUser)
    : [];

  const recommendedBuckets = buildRecommendedBuckets(recommendedVerses);
  const subaccountPanel = buildSubaccountPanel({
    joinedRows,
    verseCardsByType,
    userEngagementRaw,
    intelligenceState,
    defaultVerse,
    pinnedVerses,
  });

  return {
    joinedVerses,
    recommendedVerses,
    directory: scored.sort((a, b) => Number(b.score || 0) - Number(a.score || 0)),
    recommendedBuckets,
    hiddenRecommendations,
    subaccountPanel,
    settingsContext: {
      defaultVerse,
      pinnedVerses,
      recommendEnabled,
      explainEnabled,
    },
    signals: {
      topInterestVerse,
      joinedCount: joinedVerses.length,
      friendCount: friendIds.length,
      friendVerseParticipation,
      friendActivityByVerse,
      engagementByVerse: Object.fromEntries(
        Object.entries(userEngagementRaw || {}).map(([key, val]) => [
          key,
          {
            eventCount: Number(val?.eventCount || 0),
            weightedEvents: round4(val?.weightedEvents || 0),
            lastEventAt: val?.lastEventAt || null,
          },
        ])
      ),
      feedbackByVerse: Object.fromEntries(
        VERSE_CATALOG.map((verse) => {
          const feedback = feedbackScoreForVerse(intelligenceState, verse.verseType);
          return [
            verse.verseType,
            {
              positive: round4(feedback.positive),
              penalty: round4(feedback.penalty),
              hidden: feedback.hidden,
              lastInteractionAt: feedback.lastInteractionAt || null,
            },
          ];
        })
      ),
    },
  };
}

export async function searchVersesForUser(userId, query) {
  const snapshot = await buildRecommendationSnapshot(userId);
  const clean = String(query || "").trim().toLowerCase();

  if (!clean) {
    return snapshot.directory.slice(0, 10);
  }

  const matches = snapshot.directory.filter((verse) => {
    const hay = [
      verse.verseType,
      verse.title,
      verse.description,
      ...(Array.isArray(verse.tags) ? verse.tags : []),
      ...(Array.isArray(verse.reasons) ? verse.reasons : []),
    ]
      .join(" ")
      .toLowerCase();
    return hay.includes(clean);
  });

  return matches.slice(0, 10);
}
