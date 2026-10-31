/**
 * Verse Hub Recommendation V2 orchestration.
 *
 * This layer joins the predefined registry to the self Verse instance model,
 * derives every candidate identity from trusted database/event context, and
 * supplies the pure scorer with bounded taste, collaboration, social, and
 * activity signals. It never changes Verse governance or crosses into a Verse
 * runtime/sandbox.
 */

import * as recommendationV2Model from "../models/recommendationV2Model.js";
import * as blockModel from "../models/blockModel.js";
import { createHash } from "node:crypto";
import {
  isRecommendableSelfVerse,
  normalizePredefinedCandidate,
  normalizeSelfVerseCandidate,
  normalizeTasteSeedCandidate,
  candidateIdFromTrustedEventContext,
  predefinedCandidateId,
  selfVerseCandidateId,
} from "../contracts/recommendationCandidateV2.js";
import {
  V2_RECOMMENDATION_LIMIT,
  V2_SCORE_PENALTIES,
  V2_SCORE_WEIGHTS,
  buildCandidateFeatureVector,
  buildUserTasteProfile,
  scoreRecommendationCandidates,
  selectDiverseRecommendations,
  toSerializableRecommendation,
} from "./recommendationV2Scoring.js";
import { loadSupportPolicy } from "../../verseArch/controlPlane/supportPolicyStore.js";
import { RORA_SERVICE_KINDS } from "../../verseArch/controlPlane/roraSupportCatalog.js";
import { logger } from "../../shared/logger.js";
import { outreachDraftGuard } from "../../verseArch/outreach/outreachDraftGuardInstance.js";
import { hiddenFromViewer } from "./minorModeRules.js";

const DISMISS_WINDOW_DAYS = 30;
const TASTE_MODEL_VERSION = "v2-instance-aware.1";
const TASTE_FEATURE_SCHEMA_VERSION = 1;
const PERSISTED_FEATURE_PREFIXES = [
  "recipe:", "archetype:", "variant:", "mode:", "starter:", "capability:", "tag:", "predefined:", "tone:",
];
const LEARNING_EVENT_TYPES = new Set([
  "click", "enter", "return", "create", "join", "leave", "like", "unlike", "dismiss", "undismiss",
]);

function clean(value) {
  return String(value || "").trim().toLowerCase();
}

function positiveId(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.trunc(number) : null;
}

function uniquePositiveIds(values = []) {
  return [...new Set((Array.isArray(values) ? values : [])
    .map(positiveId)
    .filter(Boolean))];
}

function ageDays(value, nowMs = Date.now()) {
  const timestamp = value ? new Date(value).getTime() : NaN;
  return Number.isFinite(timestamp) ? Math.max(0, (nowMs - timestamp) / 86400000) : Infinity;
}

function latestRecipeByVerse(rows = []) {
  const out = new Map();
  const sorted = [...(Array.isArray(rows) ? rows : [])].sort((left, right) => (
    String(right?.updated_at || right?.created_at || "")
      .localeCompare(String(left?.updated_at || left?.created_at || ""))
  ));
  for (const row of sorted) {
    const verseId = positiveId(row?.verse_id);
    if (verseId && !out.has(verseId)) out.set(verseId, row);
  }
  return out;
}

function verseRowsById(rows = []) {
  return new Map((Array.isArray(rows) ? rows : [])
    .map((row) => [positiveId(row?.verse_id), row])
    .filter(([verseId]) => verseId));
}

function predefinedRowsByKey(rows = []) {
  const out = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    for (const value of [row?.template_key, row?.slug]) {
      const key = clean(value);
      if (key && !out.has(key)) out.set(key, row);
    }
  }
  return out;
}

function aggregateMetrics(rows = {}) {
  const memberships = new Map();
  const likes = new Map();
  const posts = new Map();

  for (const row of rows.memberships || []) {
    const verseId = positiveId(row?.verse_id);
    const userId = positiveId(row?.user_id);
    if (!verseId || !userId) continue;
    if (!memberships.has(verseId)) memberships.set(verseId, new Set());
    memberships.get(verseId).add(userId);
  }
  for (const row of rows.likes || []) {
    const verseId = positiveId(row?.verse_id);
    const userId = positiveId(row?.user_id);
    if (!verseId || !userId) continue;
    if (!likes.has(verseId)) likes.set(verseId, new Set());
    likes.get(verseId).add(userId);
  }
  for (const row of rows.posts || []) {
    const verseId = positiveId(row?.verse_id);
    if (!verseId) continue;
    const prior = posts.get(verseId) || { contentCount: 0, viewCount: 0 };
    prior.contentCount += 1;
    prior.viewCount += Math.max(0, Number(row?.view_count || 0));
    posts.set(verseId, prior);
  }

  return (verseId) => {
    const id = positiveId(verseId);
    const post = posts.get(id) || {};
    return {
      memberCount: memberships.get(id)?.size || 0,
      likeCount: likes.get(id)?.size || 0,
      contentCount: post.contentCount || 0,
      viewCount: post.viewCount || 0,
    };
  };
}

function normalizeEvents(rows, metadataMap) {
  return (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      eventId: positiveId(row?.id),
      candidateId: candidateIdFromTrustedEventContext(row, metadataMap),
      eventType: clean(row?.event_type),
      createdAt: row?.created_at || null,
      recommendationTraits: row?.context?.recommendationTraits || null,
    }))
    .filter((row) => row.candidateId && row.eventType);
}

function candidateFromTrustedEventTraits(event) {
  const traits = event?.recommendationTraits;
  if (!traits || traits.source !== "server" || Number(traits.version) !== 1) return null;
  const candidateId = String(event?.candidateId || "");
  if (!candidateId.startsWith("verse:")) return null;
  const capabilities = Object.fromEntries((Array.isArray(traits.capabilities) ? traits.capabilities : [])
    .map((key) => [clean(key), true])
    .filter(([key]) => key));
  const builderConfig = {
    tone: traits.tone || null,
    purpose: traits.purpose || null,
    tags: Array.isArray(traits.tags) ? traits.tags : [],
    topics: Array.isArray(traits.topics) ? traits.topics : [],
    interests: Array.isArray(traits.interests) ? traits.interests : [],
    categories: Array.isArray(traits.categories) ? traits.categories : [],
    features: capabilities,
  };
  const candidate = {
    candidateId,
    isPredefined: false,
    ownerUserId: positiveId(traits.ownerUserId),
    recipeKey: clean(traits.recipeKey),
    archetype: clean(traits.archetypeKey),
    archetypeKey: clean(traits.archetypeKey),
    variantKey: clean(traits.variantKey),
    modeKey: clean(traits.modeKey),
    starterKey: clean(traits.starterKey),
    tone: clean(traits.tone),
    title: String(traits.title || "").trim(),
    description: String(traits.description || "").trim(),
    tagline: String(traits.tagline || "").trim(),
    tags: Array.isArray(traits.tags) ? traits.tags : [],
    createdAt: event.createdAt || null,
    builderConfig,
    manifest: {
      recipe: {
        key: clean(traits.recipeKey),
        archetype: clean(traits.archetypeKey),
        variant: {
          key: clean(traits.variantKey),
          suggestedCluster: Array.isArray(traits.variantTopics) ? traits.variantTopics : [],
        },
        mode: { key: clean(traits.modeKey) },
        starter: clean(traits.starterKey),
      },
      runtime: { archetype: clean(traits.archetypeKey) },
      capabilities,
    },
  };
  candidate.featureVector = buildCandidateFeatureVector(candidate);
  return candidate;
}

function persistentTasteVector(vector) {
  if (!(vector instanceof Map)) return {};
  return Object.fromEntries([...vector.entries()]
    .filter(([key, value]) => (
      PERSISTED_FEATURE_PREFIXES.some((prefix) => String(key).startsWith(prefix))
      && Number.isFinite(Number(value))
    ))
    .sort(([left], [right]) => String(left).localeCompare(String(right)))
    .slice(0, 512)
    .map(([key, value]) => [String(key), Number(Math.max(-20, Math.min(50, Number(value))).toFixed(4))]));
}

function tasteSourceFingerprint({ seeds, events, legacyTagWeights, candidateById }) {
  const evidenceCandidateIds = new Set([
    ...(Array.isArray(seeds) ? seeds : []).map((row) => row?.candidate?.candidateId),
    ...(Array.isArray(events) ? events : []).map((row) => row?.candidateId),
  ].filter(Boolean));
  const featureEvidence = [...evidenceCandidateIds]
    .sort()
    .map((candidateId) => {
      const candidate = candidateById.get(candidateId);
      const vector = candidate?.featureVector instanceof Map
        ? candidate.featureVector
        : buildCandidateFeatureVector(candidate || {});
      return [candidateId, [...vector.entries()].sort(([left], [right]) => left.localeCompare(right))];
    });
  const source = {
    modelVersion: TASTE_MODEL_VERSION,
    featureSchemaVersion: TASTE_FEATURE_SCHEMA_VERSION,
    seeds: (Array.isArray(seeds) ? seeds : [])
      .map((row) => [row?.candidate?.candidateId || null, row?.source || null, row?.at || null])
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
    events: (Array.isArray(events) ? events : [])
      .map((row) => [row?.eventId || null, row?.candidateId || null, row?.eventType || null, row?.createdAt || null])
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
    legacyTagWeights: (Array.isArray(legacyTagWeights) ? legacyTagWeights : [])
      .map((row) => [clean(row?.tag), Number(row?.weight || 0)])
      .sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right))),
    featureEvidence,
  };
  return createHash("sha256").update(JSON.stringify(source)).digest("hex");
}

function tasteCheckpointIntent(events = []) {
  const latest = [...(Array.isArray(events) ? events : [])]
    .sort((left, right) => (
      String(right?.createdAt || "").localeCompare(String(left?.createdAt || ""))
      || Number(right?.eventId || 0) - Number(left?.eventId || 0)
    ))[0];
  const reasonByType = {
    create: "created",
    join: "joined",
    leave: "left",
    like: "liked",
    unlike: "unliked",
    dismiss: "dismissed",
    undismiss: "restored",
  };
  const reason = reasonByType[latest?.eventType] || "rebuild";
  return { reason, captureCheckpoint: reason !== "rebuild" };
}

function collapseCurrentSelfLikeEvents(events = [], likes = []) {
  const currentLikes = new Map();
  for (const row of Array.isArray(likes) ? likes : []) {
    const candidateId = selfVerseCandidateId(row?.verse_id);
    if (!candidateId) continue;
    const prior = currentLikes.get(candidateId);
    if (!prior || String(row?.created_at || "") > String(prior?.createdAt || "")) {
      currentLikes.set(candidateId, {
        candidateId,
        eventType: "like",
        createdAt: row?.created_at || null,
      });
    }
  }

  const latestSelfLikeAction = new Map();
  const withoutSelfLikeActions = [];
  for (const event of Array.isArray(events) ? events : []) {
    const isSelfLikeAction = String(event?.candidateId || "").startsWith("verse:")
      && (event?.eventType === "like" || event?.eventType === "unlike");
    if (!isSelfLikeAction) {
      withoutSelfLikeActions.push(event);
      continue;
    }
    const prior = latestSelfLikeAction.get(event.candidateId);
    if (!prior || String(event?.createdAt || "") >= String(prior?.createdAt || "")) {
      latestSelfLikeAction.set(event.candidateId, event);
    }
  }

  // profile_verse_likes is current truth. Keep one positive event for a
  // currently liked self Verse, or the latest unlike for a Verse whose current
  // state is unliked. This prevents the event write plus persistent-like row
  // from counting the same choice twice while retaining the direction change.
  const currentStateEvents = [...currentLikes.values()];
  for (const [candidateId, event] of latestSelfLikeAction.entries()) {
    if (!currentLikes.has(candidateId) && event.eventType === "unlike") {
      currentStateEvents.push(event);
    }
  }
  return [...withoutSelfLikeActions, ...currentStateEvents];
}

function mergeDirectSignal(target, candidateId, patch = {}) {
  if (!candidateId) return;
  const signal = target[candidateId] || {
    clicks: 0,
    enters: 0,
    likes: 0,
    dismisses: 0,
    hidden: false,
    lastClickAt: null,
    lastEnterAt: null,
    lastLikeAt: null,
    lastDismissAt: null,
    lastInteractionAt: null,
  };
  if (patch.resetDismiss === true) {
    signal.dismisses = 0;
    signal.lastDismissAt = null;
  }
  for (const field of ["clicks", "enters", "likes", "dismisses"]) {
    if (patch[field] != null) signal[field] = Math.max(0, Number(signal[field] || 0) + Number(patch[field] || 0));
  }
  for (const field of ["lastClickAt", "lastEnterAt", "lastLikeAt", "lastDismissAt", "lastInteractionAt"]) {
    if (patch[field] && String(patch[field]) > String(signal[field] || "")) signal[field] = patch[field];
  }
  if (typeof patch.hidden === "boolean") signal.hidden = patch.hidden;
  target[candidateId] = signal;
}

function buildDirectSignals({ events, likes, legacyUserStats, intelligenceState, nowMs }) {
  const out = {};
  const ordered = [...events].sort((left, right) => (
    String(left.createdAt || "").localeCompare(String(right.createdAt || ""))
  ));
  for (const event of ordered) {
    const at = event.createdAt;
    const type = event.eventType;
    const patch = { lastInteractionAt: at };
    if (type === "click") Object.assign(patch, { clicks: 1, lastClickAt: at });
    if (type === "enter" || type === "return") Object.assign(patch, { enters: 1, lastEnterAt: at });
    if (type === "like") Object.assign(patch, { likes: 1, lastLikeAt: at });
    if (type === "unlike") Object.assign(patch, { likes: -1 });
    if (type === "dismiss" || type === "leave") Object.assign(patch, { dismisses: 1, lastDismissAt: at, hidden: true });
    if (type === "undismiss" || type === "join") Object.assign(patch, { hidden: false, resetDismiss: true });
    mergeDirectSignal(out, event.candidateId, patch);
  }

  // Persistent self Verse likes remain useful even if the original event was
  // written before V2 event learning was enabled.
  for (const like of Array.isArray(likes) ? likes : []) {
    const candidateId = selfVerseCandidateId(like?.verse_id);
    if (candidateId) {
      const existingLikes = Math.max(0, Number(out[candidateId]?.likes || 0));
      mergeDirectSignal(out, candidateId, {
        likes: existingLikes >= 1 ? 0 : 1,
        lastLikeAt: like?.created_at || null,
        lastInteractionAt: like?.created_at || null,
      });
    }
  }

  // Preserve predefined learning accumulated by V1 while V2 takes over.
  for (const row of Array.isArray(legacyUserStats) ? legacyUserStats : []) {
    const candidateId = predefinedCandidateId(row?.verse_key);
    if (!candidateId) continue;
    mergeDirectSignal(out, candidateId, {
      clicks: Number(row?.clicks || 0),
      enters: Number(row?.enters || 0),
      likes: Number(row?.likes || 0),
      dismisses: Number(row?.dismisses || 0),
      lastClickAt: row?.last_click_at || null,
      lastEnterAt: row?.last_enter_at || null,
      lastLikeAt: row?.last_like_at || null,
      lastDismissAt: row?.last_dismiss_at || null,
    });
  }
  for (const [verseKey, signal] of Object.entries(intelligenceState?.verseSignals || {})) {
    mergeDirectSignal(out, predefinedCandidateId(verseKey), {
      clicks: Number(signal?.clickCount || 0),
      enters: Number(signal?.enterCount || 0),
      dismisses: Number(signal?.dismissCount || 0),
      lastClickAt: signal?.lastClickAt || null,
      lastEnterAt: signal?.lastEnterAt || null,
      lastDismissAt: signal?.lastDismissAt || null,
    });
  }
  for (const [verseKey, at] of Object.entries(intelligenceState?.hiddenVerses || {})) {
    const candidateId = predefinedCandidateId(verseKey);
    const latestKnown = out[candidateId]?.lastInteractionAt;
    if (ageDays(at, nowMs) <= DISMISS_WINDOW_DAYS && String(at) >= String(latestKnown || "")) {
      mergeDirectSignal(out, candidateId, { hidden: true, lastDismissAt: at });
    }
  }

  // Legacy aggregates are merged after canonical events. Re-apply a newer
  // canonical join/undismiss as the final state transition so stale historical
  // dismiss counts cannot keep penalizing a Verse the user restored.
  for (const event of ordered) {
    if (event.eventType !== "undismiss" && event.eventType !== "join") continue;
    const signal = out[event.candidateId];
    if (String(event.createdAt || "") >= String(signal?.lastDismissAt || "")) {
      mergeDirectSignal(out, event.candidateId, {
        hidden: false,
        resetDismiss: true,
        lastInteractionAt: event.createdAt || null,
      });
    }
  }

  for (const signal of Object.values(out)) {
    if (signal.hidden && ageDays(signal.lastDismissAt, nowMs) > DISMISS_WINDOW_DAYS) signal.hidden = false;
  }
  return out;
}

function withCompatibilityFields(row, { explainEnabled = true } = {}) {
  const serialized = toSerializableRecommendation(row);
  const breakdown = serialized.breakdown || {};
  const matchedFeatures = explainEnabled ? (serialized.matchedFeatures || []) : [];
  const matchedTags = matchedFeatures
    .filter((feature) => feature.startsWith("tag:") || feature.startsWith("topic:"))
    .map((feature) => feature.split(":").slice(1).join(":"));
  return {
    ...serialized,
    // MAIN-B5 C5-3.01 (B5-3.01.5): no server placeholder. An empty description
    // is "", and the client shows its quiet "No description yet".
    description: String(serialized.description || "").trim(),
    joined: false,
    reasons: explainEnabled ? (serialized.reasons || []) : [],
    reasonSummary: explainEnabled ? (serialized.reasonSummary || null) : null,
    matchedFeatures,
    matchedTags,
    directEngagement: breakdown.direct || 0,
    relatedUse: breakdown.collaborative || 0,
    ecosystemMomentum: breakdown.activity || 0,
    friendActivity: breakdown.social || 0,
    recency: breakdown.freshness || 0,
    feedbackAffinity: breakdown.direct || 0,
    feedbackPenalty: breakdown.dismissPenalty || 0,
    lastInteractionAt: serialized.lastInteractionAt || null,
    breakdown: {
      ...breakdown,
      similarity: breakdown.collaborative || 0,
      momentum: breakdown.activity || 0,
      recency: breakdown.freshness || 0,
      feedbackPositive: breakdown.direct || 0,
    },
  };
}

function emptyResult({ engineAvailable = true, reason = null } = {}) {
  return {
    recommendations: [],
    hiddenRecommendations: [],
    signals: {
      personalizationAllowed: false,
      tasteSources: { created: 0, joined: 0, events: 0 },
    },
    meta: {
      scoringModel: "v2-instance-aware",
      candidateSource: "predefined_metadata+governed_self_verses",
      requestedCount: V2_RECOMMENDATION_LIMIT,
      candidateCount: 0,
      predefinedCandidateCount: 0,
      selfCandidateCount: 0,
      eligibleCount: 0,
      returnedCount: 0,
      engineAvailable,
      shortageReason: reason,
      weights: V2_SCORE_WEIGHTS,
      penalties: V2_SCORE_PENALTIES,
    },
  };
}

export async function buildRecommendationV2({
  userId,
  metadataMap = new Map(),
  settings = {},
  legacyUserStats = [],
  legacyTagWeights = [],
  intelligenceState = {},
  friendIds = [],
  explainEnabled = true,
  now = Date.now(),
} = {}) {
  const uid = positiveId(userId);
  if (!uid) return emptyResult({ engineAvailable: false, reason: "invalid_user" });
  const nowMs = Number(now) || Date.now();
  const verseSystem = settings?.verseSystem || {};
  const recSettings = verseSystem.recommendations || {};
  const dataSettings = verseSystem.data || {};
  const personalizationAllowed = dataSettings.allowPersonalization !== false;
  const useTaste = personalizationAllowed
    && recSettings.useTaste !== false
    && dataSettings.allowTasteLearning !== false;
  const useCollaborative = personalizationAllowed
    && recSettings.useSimilarity !== false
    && dataSettings.allowCooccurrenceLearning !== false;
  const useSocial = personalizationAllowed && recSettings.useFriendSignals !== false;
  const useActivity = recSettings.useMomentum !== false;

  // These reads are independent and dominate cold-snapshot latency, so they
  // begin together. Blocks remain fail-closed at the response boundary: a
  // failed read discards every owner-backed self candidate and social signal.
  const blockPolicyTask = blockModel.getBidirectionalBlockedIds(uid)
    .then((ids) => new Set(ids))
    .catch((error) => {
      logger.warn({ err: error, userId: uid }, "Recommendation V2 block policy unavailable; using predefined-only fallback");
      return null;
    });
  const [blockedIds, supportPolicy, fleetRows, predefinedRows, userContext, rawEvents] = await Promise.all([
    blockPolicyTask,
    loadSupportPolicy(),
    recommendationV2Model.getRecommendationVerseFleet(),
    recommendationV2Model.getPredefinedVerseRows(),
    recommendationV2Model.getUserRecommendationContext(uid, { includeTasteSignals: personalizationAllowed }),
    personalizationAllowed ? recommendationV2Model.getUserRecommendationEvents(uid) : Promise.resolve([]),
  ]);
  const engineAvailable = supportPolicy?.[RORA_SERVICE_KINDS.RECOMMENDATION_ENGINE]?.platformEnabled !== false;
  if (!engineAvailable) return emptyResult({ engineAvailable: false, reason: "platform_policy_disabled" });

  // Track A / A2a (R3) — outreach drafts are never recommended. The fleet is
  // already public-only and drafts are invite_only; this is the explicit
  // second barrier, applied before any candidate or metric is derived.
  const safeFleetRows = await outreachDraftGuard.filterRows((blockedIds ? fleetRows : []).filter((row) => {
    const ownerId = positiveId(row?.owner_user_id);
    return ownerId !== uid && !blockedIds?.has(ownerId);
  }));
  // PS-SAFE-API-014 (16-9): a Verse owned by a 16-17 account is not
  // recommended to adults unless the owner is their friend (or a linked parent
  // allowed it). Like the block policy, an unreadable answer keeps every self
  // Verse out and leaves the predefined candidates.
  const hiddenOwners = safeFleetRows.length
    ? await hiddenFromViewer(uid, safeFleetRows.map((row) => row?.owner_user_id), { friendIds: friendIds?.length ? friendIds : null })
      .catch((error) => {
        logger.warn({ code: error?.code, userId: uid }, "Recommendation V2 minor-mode check unavailable; using predefined-only fallback");
        return null;
      })
    : new Set();
  const discoverableFleetRows = hiddenOwners ? safeFleetRows.filter((row) => !hiddenOwners.has(positiveId(row?.owner_user_id))) : [];
  const fleetVerseIds = uniquePositiveIds(discoverableFleetRows.map((row) => row.verse_id));
  const predefinedVerseIds = uniquePositiveIds(predefinedRows.map((row) => row.verse_id));
  const [fleetRecipeRows, metricRows] = await Promise.all([
    recommendationV2Model.getRecipeInstancesByVerseIds(fleetVerseIds),
    recommendationV2Model.getCandidateMetricRows([...fleetVerseIds, ...predefinedVerseIds]),
  ]);
  const fleetRecipeByVerse = latestRecipeByVerse(fleetRecipeRows);
  const metricFor = aggregateMetrics(metricRows);

  const candidates = [];
  const predefinedRowMap = predefinedRowsByKey(predefinedRows);
  for (const metadata of metadataMap instanceof Map ? metadataMap.values() : []) {
    const candidate = normalizePredefinedCandidate(metadata, predefinedRowMap.get(clean(metadata?.verseKey)) || null);
    if (candidate) candidates.push({ ...candidate, featureVector: buildCandidateFeatureVector(candidate) });
  }
  for (const row of discoverableFleetRows) {
    const recipeInstance = fleetRecipeByVerse.get(positiveId(row.verse_id)) || null;
    if (!isRecommendableSelfVerse(row, recipeInstance)) continue;
    const candidate = normalizeSelfVerseCandidate(row, recipeInstance, metricFor(row.verse_id));
    if (candidate) candidates.push({ ...candidate, featureVector: buildCandidateFeatureVector(candidate) });
  }
  const likedSelfCandidateIds = new Set((userContext.likedVerseIds || [])
    .map(selfVerseCandidateId)
    .filter(Boolean));
  for (const candidate of candidates) {
    if (candidate.isPredefined === false) {
      candidate.viewerLiked = likedSelfCandidateIds.has(candidate.candidateId);
    }
  }

  const allContextRowsById = verseRowsById(userContext.verseRows);
  const tasteContextRows = (userContext.verseRows || []).filter((row) => {
    if (row?.is_predefined === true) return true;
    if (!blockedIds) return false;
    const ownerId = positiveId(row?.owner_user_id);
    return ownerId === uid || !blockedIds.has(ownerId);
  });
  const contextRecipeByVerse = latestRecipeByVerse(userContext.recipeInstances);
  const candidateById = new Map(candidates.map((candidate) => [candidate.candidateId, candidate]));
  for (const row of tasteContextRows) {
    const verseId = positiveId(row?.verse_id);
    let seedCandidate = normalizeTasteSeedCandidate(row, contextRecipeByVerse.get(verseId) || null);
    if (!seedCandidate) continue;
    if (seedCandidate.isPredefined === true) {
      const metadata = metadataMap.get(seedCandidate.verseKey);
      seedCandidate = {
        ...seedCandidate,
        title: metadata?.displayName || seedCandidate.title,
        description: metadata?.description || seedCandidate.description,
        tags: Array.isArray(metadata?.tags) ? metadata.tags : [],
      };
    }
    seedCandidate.featureVector = buildCandidateFeatureVector(seedCandidate);
    if (!candidateById.has(seedCandidate.candidateId)) candidateById.set(seedCandidate.candidateId, seedCandidate);
  }

  const excludedCandidateIds = new Set();
  const joinedVerseIds = [];
  for (const membership of userContext.memberships || []) {
    const verseId = positiveId(membership?.verse_id);
    const row = allContextRowsById.get(verseId);
    const candidateId = row?.is_predefined === true
      ? predefinedCandidateId(row.template_key || row.slug)
      : selfVerseCandidateId(verseId);
    if (candidateId) excludedCandidateIds.add(candidateId);
    if (verseId) joinedVerseIds.push(verseId);
  }
  const ownedVerseIds = uniquePositiveIds((userContext.ownedVerses || []).map((row) => row.verse_id));
  for (const verseId of ownedVerseIds) excludedCandidateIds.add(selfVerseCandidateId(verseId));
  // A current Like is a taste source, not a recommendation destination. Keep
  // learning from it while reserving the five output slots for *more* Verses
  // with similar traits.
  for (const verseId of userContext.likedVerseIds || []) {
    excludedCandidateIds.add(selfVerseCandidateId(verseId));
  }

  const canonicalEvents = personalizationAllowed ? normalizeEvents(rawEvents, metadataMap) : [];
  // High-value self-Verse events carry a compact, server-derived semantic
  // snapshot. Use it only as taste evidence when the current Verse row no
  // longer exists; it never enters the recommendation candidate output.
  for (const event of canonicalEvents) {
    if (candidateById.has(event.candidateId)) continue;
    const historicalCandidate = candidateFromTrustedEventTraits(event);
    if (!historicalCandidate || !blockedIds) continue;
    const ownerId = positiveId(historicalCandidate.ownerUserId);
    if (ownerId && ownerId !== uid && blockedIds.has(ownerId)) continue;
    candidateById.set(historicalCandidate.candidateId, historicalCandidate);
  }
  const tasteEvents = personalizationAllowed
    ? collapseCurrentSelfLikeEvents(canonicalEvents, userContext.likes)
    : [];
  const learningEvents = tasteEvents.filter((event) => LEARNING_EVENT_TYPES.has(event.eventType));
  const seeds = [];
  if (useTaste) {
    for (const membership of userContext.memberships || []) {
      const verseId = positiveId(membership?.verse_id);
      const row = allContextRowsById.get(verseId);
      const candidateId = row?.is_predefined === true
        ? predefinedCandidateId(row.template_key || row.slug)
        : selfVerseCandidateId(verseId);
      const candidate = candidateById.get(candidateId);
      if (candidate) seeds.push({ candidate, source: "joined", at: membership.joined_at || membership.created_at });
    }
    for (const row of userContext.ownedVerses || []) {
      const candidate = candidateById.get(selfVerseCandidateId(row.verse_id));
      if (candidate) seeds.push({ candidate, source: "created", at: row.created_at });
    }
  }
  const tasteProfile = buildUserTasteProfile({
    seeds,
    events: useTaste ? learningEvents : [],
    legacyTagWeights: useTaste ? legacyTagWeights : [],
    candidateById,
    now: nowMs,
  });
  let tastePersistenceTask = Promise.resolve({ persisted: false, reason: "taste_learning_disabled" });
  if (useTaste) {
    const checkpoint = tasteCheckpointIntent(learningEvents);
    const throughEvent = [...rawEvents].sort((left, right) => (
      Number(right?.id || 0) - Number(left?.id || 0)
    ))[0] || null;
    const sourceFingerprint = tasteSourceFingerprint({
      seeds,
      events: learningEvents,
      legacyTagWeights,
      candidateById,
    });
    tastePersistenceTask = recommendationV2Model.persistUserTasteProfile(uid, {
      modelVersion: TASTE_MODEL_VERSION,
      featureSchemaVersion: TASTE_FEATURE_SCHEMA_VERSION,
      tasteVector: persistentTasteVector(tasteProfile.vector),
      sourceSummary: tasteProfile.sourceSummary,
      createdRecipeKeys: tasteProfile.createdRecipeKeys,
      joinedRecipeKeys: tasteProfile.joinedRecipeKeys,
      sourceFingerprint,
      throughEventId: positiveId(throughEvent?.id),
      throughEventAt: throughEvent?.created_at || null,
      reason: checkpoint.reason,
      captureCheckpoint: checkpoint.captureCheckpoint,
      computedAt: new Date(nowMs).toISOString(),
    }).then((row) => ({
      persisted: true,
      profileRevision: Number(row?.profile_revision || row?.profileRevision || 0) || null,
      checkpointCreated: row?.checkpoint_created === true || row?.checkpointCreated === true,
    })).catch(() => ({ persisted: false, reason: "persistence_unavailable" }));
  }

  const candidateVerseIds = uniquePositiveIds(candidates.map((candidate) => candidate.verseId));
  const collaborativeByCandidate = {};
  if (useCollaborative && blockedIds) {
    const collaborative = await recommendationV2Model.getCollaborativeMembershipData(
      [...joinedVerseIds, ...ownedVerseIds],
      candidateVerseIds,
      uid,
      [...blockedIds],
    );
    for (const [verseId, strength] of Object.entries(collaborative.candidateStrength || {})) {
      collaborativeByCandidate[selfVerseCandidateId(verseId)] = strength;
      const predefined = predefinedRows.find((row) => positiveId(row.verse_id) === positiveId(verseId));
      if (predefined) collaborativeByCandidate[predefinedCandidateId(predefined.template_key || predefined.slug)] = strength;
    }
  }

  const socialByCandidate = {};
  if (useSocial && blockedIds) {
    const safeFriendIds = uniquePositiveIds(friendIds).filter((id) => id !== uid && !blockedIds.has(id));
    const friendRows = await recommendationV2Model.getFriendCandidateMemberships(safeFriendIds, candidateVerseIds);
    const seen = new Map();
    for (const row of friendRows) {
      const verseId = positiveId(row.verse_id);
      const friendId = positiveId(row.user_id);
      if (!verseId || !friendId) continue;
      if (!seen.has(verseId)) seen.set(verseId, new Set());
      seen.get(verseId).add(friendId);
    }
    for (const candidate of candidates) {
      if (candidate.verseId) socialByCandidate[candidate.candidateId] = seen.get(candidate.verseId)?.size || 0;
    }
  }

  const directSignalsByCandidate = personalizationAllowed
    ? buildDirectSignals({
      events: learningEvents,
      likes: [],
      legacyUserStats,
      intelligenceState,
      nowMs,
    })
    : {};
  const scored = scoreRecommendationCandidates({
    candidates,
    tasteProfile,
    excludedCandidateIds,
    collaborativeByCandidate,
    socialByCandidate,
    directSignalsByCandidate,
    enabledComponents: {
      taste: useTaste,
      collaborative: useCollaborative && !!blockedIds,
      social: useSocial && !!blockedIds,
      activity: useActivity,
      direct: personalizationAllowed,
    },
    now: nowMs,
  });
  const selected = selectDiverseRecommendations(scored, V2_RECOMMENDATION_LIMIT)
    .map((row) => withCompatibilityFields(row, { explainEnabled }));
  const hiddenRecommendations = scored
    .filter((row) => row.isHiddenByUser)
    .slice(0, 8)
    .map((row) => withCompatibilityFields(row, { explainEnabled }));
  const eligibleCount = candidates.filter((candidate) => !excludedCandidateIds.has(candidate.candidateId)).length;
  const selfCandidateCount = candidates.filter((candidate) => candidate.isPredefined === false).length;
  const predefinedCandidateCount = candidates.length - selfCandidateCount;
  const tastePersistence = await tastePersistenceTask;

  return {
    recommendations: selected,
    hiddenRecommendations,
    signals: {
      personalizationAllowed,
      tasteSources: tasteProfile.sourceSummary,
      createdRecipeKeys: tasteProfile.createdRecipeKeys,
      joinedRecipeKeys: tasteProfile.joinedRecipeKeys,
      blockedPolicyVerified: !!blockedIds,
      tastePersistence,
    },
    meta: {
      scoringModel: "v2-instance-aware",
      candidateSource: "predefined_metadata+governed_self_verses",
      requestedCount: V2_RECOMMENDATION_LIMIT,
      candidateCount: candidates.length,
      predefinedCandidateCount,
      selfCandidateCount,
      eligibleCount,
      returnedCount: selected.length,
      hiddenCount: hiddenRecommendations.length,
      explainEnabled: explainEnabled !== false,
      engineAvailable,
      shortageReason: selected.length >= V2_RECOMMENDATION_LIMIT
        ? null
        : eligibleCount < V2_RECOMMENDATION_LIMIT
          ? "eligible_supply_below_requested_count"
          : "eligible_candidates_hidden_by_user",
      weights: V2_SCORE_WEIGHTS,
      penalties: V2_SCORE_PENALTIES,
    },
  };
}
