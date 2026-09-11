/**
 * Verse Hub Recommendation Scoring V2
 *
 * Pure, instance-aware scoring. Database reads and policy gates live in
 * recommendationService/recommendationV2Model; this module only understands
 * canonical candidates (`predefined:<key>` / `verse:<id>`), taste seeds, and
 * bounded score inputs.
 */

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "has",
  "in", "into", "is", "it", "its", "of", "on", "or", "that", "the", "their",
  "this", "to", "verse", "with", "your", "you", "we", "our", "where", "here",
]);

const PLACEHOLDER_DESCRIPTIONS = new Set([
  "no verse description yet",
  "no description available",
  "verse description unavailable",
  "a public verse in the rora library",
]);

// Repository-owned recipe semantics bridge the predefined tag vocabulary to
// self Verse recipe identity. These are intentionally broad product concepts,
// not owner-authored claims or a fixed list of Verse instances.
const RECIPE_SEMANTIC_TAGS = Object.freeze({
  channel_hub: ["community", "chat", "channels", "discussion", "social"],
  reader: ["reading", "writing", "articles", "stories", "publishing", "knowledge"],
  showcase_wall: ["showcase", "art", "design", "photography", "portfolio", "visual", "style", "creator", "creative"],
  hearth: ["community", "conversation", "friends", "intimate"],
  collection_atlas: ["collections", "archive", "catalog", "discovery", "knowledge"],
  discovery_loop: ["discovery", "explore", "recommendations", "media", "visual", "entertainment"],
  open_hours: ["events", "live", "schedule", "community"],
});

export const V2_RECOMMENDATION_LIMIT = 5;

export const V2_SCORE_WEIGHTS = Object.freeze({
  taste: 0.40,
  collaborative: 0.18,
  social: 0.12,
  activity: 0.10,
  direct: 0.08,
  quality: 0.06,
  freshness: 0.04,
  explore: 0.02,
});

export const V2_SCORE_PENALTIES = Object.freeze({
  dismiss: 0.35,
  duplicateRecipe: 0.035,
  duplicateArchetype: 0.02,
  featureSimilarity: 0.04,
});

const SOURCE_STRENGTH = Object.freeze({
  created: 2.6,
  joined: 1.6,
});

const EVENT_STRENGTH = Object.freeze({
  create: SOURCE_STRENGTH.created,
  join: 1.8,
  like: 0.9,
  enter: 0.35,
  return: 0.3,
  click: 0.25,
  dismiss: -1,
  unlike: -0.4,
  leave: -0.65,
  undismiss: 0.25,
});

const MAX_EVENT_EVIDENCE_MULTIPLIER = 4;
const MAX_AGGREGATE_EVENT_STRENGTH = 12;

function clamp(value, min = 0, max = 1) {
  const number = Number(value || 0);
  if (!Number.isFinite(number)) return min;
  return Math.max(min, Math.min(max, number));
}

function round4(value) {
  return Number(Number(value || 0).toFixed(4));
}

function cleanKey(value) {
  return String(value || "").trim().toLowerCase();
}

function humanize(value) {
  const clean = cleanKey(value).replace(/[_-]+/g, " ").trim();
  return clean ? clean.replace(/\b\w/g, (letter) => letter.toUpperCase()) : "";
}

function ageDays(value, nowMs = Date.now()) {
  const timestamp = value ? new Date(value).getTime() : NaN;
  if (!Number.isFinite(timestamp)) return Infinity;
  return Math.max(0, (nowMs - timestamp) / 86400000);
}

function decay(value, windowDays, nowMs = Date.now()) {
  const days = ageDays(value, nowMs);
  if (!Number.isFinite(days) || days >= windowDays) return 0;
  return clamp(1 - (days / windowDays));
}

function boundedCount(value, scale = 1) {
  const number = Math.max(0, Number(value || 0));
  const divisor = Math.max(0.0001, Number(scale || 1));
  return clamp(1 - Math.exp(-number / divisor));
}

function logSaturatingEventMultiplier(effectiveCount) {
  const evidence = Math.max(0, Number(effectiveCount || 0));
  if (!Number.isFinite(evidence) || evidence <= 0) return 0;
  return Math.min(MAX_EVENT_EVIDENCE_MULTIPLIER, Math.log1p(evidence) / Math.log(2));
}

function addFeature(map, key, weight) {
  const clean = cleanKey(key);
  const amount = Number(weight || 0);
  if (!clean || !Number.isFinite(amount) || amount === 0) return;
  map.set(clean, clamp((map.get(clean) || 0) + amount, -20, 50));
}

function textTokens(values = []) {
  const out = [];
  const seen = new Set();
  for (const value of values) {
    const source = String(value || "").trim().toLowerCase();
    if (!source || PLACEHOLDER_DESCRIPTIONS.has(source.replace(/[.!]+$/g, ""))) continue;
    const words = source
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .split(/\s+/)
      .map((word) => word.trim())
      .filter((word) => word.length >= 3 && word.length <= 28 && !STOP_WORDS.has(word));
    for (const word of words) {
      if (seen.has(word)) continue;
      seen.add(word);
      out.push(word);
      if (out.length >= 24) return out;
    }
  }
  return out;
}

function truthyCapabilityKeys(capabilities = null) {
  if (!capabilities || typeof capabilities !== "object" || Array.isArray(capabilities)) return [];
  return Object.entries(capabilities)
    .filter(([, value]) => value === true)
    .map(([key]) => cleanKey(key))
    .filter(Boolean)
    .slice(0, 20);
}

function explicitTopicValues(candidate = {}) {
  const builder = candidate.builderConfig && typeof candidate.builderConfig === "object"
    ? candidate.builderConfig
    : {};
  const recipe = candidate.manifest?.recipe || {};
  const variant = recipe.variant || {};
  const sources = [
    candidate.tags,
    builder.tags,
    builder.topics,
    builder.interests,
    builder.categories,
    variant.readerTopics,
    variant.showcaseTopics,
    variant.suggestedCluster,
  ];
  return sources.flatMap((value) => (
    Array.isArray(value)
      ? value.map((item) => typeof item === "string" ? item : item?.label || item?.name || item?.key)
      : []
  )).map(cleanKey).filter(Boolean).slice(0, 30);
}

function duplicateCandidateCompleteness(candidate = {}) {
  const identityFields = [
    candidate.slug,
    candidate.title,
    candidate.description,
    candidate.templateKey,
    candidate.recipeKey,
    candidate.archetype || candidate.archetypeKey,
    candidate.variantKey,
    candidate.modeKey,
    candidate.starterKey,
    candidate.previewPath,
  ];
  let score = identityFields.reduce((total, value) => total + (String(value || "").trim() ? 1 : 0), 0);
  if (Number.isFinite(Number(candidate.verseId)) && Number(candidate.verseId) > 0) score += 1;
  if (candidate.featureVector instanceof Map && candidate.featureVector.size > 0) score += 1;
  return score;
}

function duplicateCandidateEvidence(candidate = {}) {
  return ["memberCount", "contentCount", "viewCount", "likeCount"]
    .reduce((total, field) => total + Math.max(0, Number(candidate[field] || 0) || 0), 0);
}

function duplicateCandidateFingerprint(candidate = {}) {
  // Deliberately enumerate public scoring/presentation fields instead of
  // stringifying the whole object: manifests can be large, Maps stringify to
  // `{}`, and an adversarial cyclic object must never break recommendation.
  return [
    candidate.candidateId,
    candidate.verseId,
    candidate.verseKey,
    candidate.verseType,
    candidate.slug,
    candidate.isPredefined === true ? "1" : "0",
    candidate.templateKey,
    candidate.recipeKey,
    candidate.archetype || candidate.archetypeKey,
    candidate.variantKey,
    candidate.modeKey,
    candidate.starterKey,
    candidate.ownerUserId,
    candidate.visibility,
    candidate.status,
    candidate.title,
    candidate.description,
    candidate.tagline,
    candidate.createdAt,
    candidate.previewPath,
    candidate.quickSwitchPath,
    candidate.memberCount,
    candidate.contentCount,
    candidate.viewCount,
    candidate.likeCount,
  ].map((value) => String(value == null ? "" : value).trim().toLowerCase()).join("\u0000");
}

function preferDuplicateCandidate(left, right) {
  const completenessDelta = duplicateCandidateCompleteness(right) - duplicateCandidateCompleteness(left);
  if (completenessDelta !== 0) return completenessDelta > 0 ? right : left;
  const evidenceDelta = duplicateCandidateEvidence(right) - duplicateCandidateEvidence(left);
  if (evidenceDelta !== 0) return evidenceDelta > 0 ? right : left;
  return duplicateCandidateFingerprint(right).localeCompare(duplicateCandidateFingerprint(left)) < 0
    ? right
    : left;
}

function collapseDuplicateCandidates(candidates = []) {
  const byCandidateId = new Map();
  for (const raw of Array.isArray(candidates) ? candidates : []) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const candidateId = cleanKey(raw.candidateId);
    if (!candidateId) continue;
    const candidate = { ...raw, candidateId };
    const prior = byCandidateId.get(candidateId);
    byCandidateId.set(candidateId, prior ? preferDuplicateCandidate(prior, candidate) : candidate);
  }
  return [...byCandidateId.values()];
}

export function buildCandidateFeatureVector(candidate = {}) {
  const features = new Map();
  const manifest = candidate.manifest && typeof candidate.manifest === "object"
    ? candidate.manifest
    : {};
  const recipe = manifest.recipe && typeof manifest.recipe === "object"
    ? manifest.recipe
    : {};
  const runtime = manifest.runtime && typeof manifest.runtime === "object"
    ? manifest.runtime
    : {};
  const recipeKey = cleanKey(candidate.recipeKey || recipe.key);
  const archetype = cleanKey(candidate.archetype || runtime.archetype);
  const variantKey = cleanKey(candidate.variantKey || recipe.variant?.key);
  const modeKey = cleanKey(candidate.modeKey || recipe.mode?.key);
  const starterKey = cleanKey(candidate.starterKey || recipe.starter);
  const templateKey = cleanKey(candidate.templateKey || candidate.verseKey);
  const builder = candidate.builderConfig && typeof candidate.builderConfig === "object"
    ? candidate.builderConfig
    : {};
  const tone = cleanKey(candidate.tone || builder.tone);

  if (recipeKey) addFeature(features, `recipe:${recipeKey}`, 4);
  if (archetype) addFeature(features, `archetype:${archetype}`, 2.5);
  if (variantKey) addFeature(features, `variant:${variantKey}`, 1.8);
  if (modeKey) addFeature(features, `mode:${modeKey}`, 1.4);
  if (starterKey) addFeature(features, `starter:${starterKey}`, 1);
  if (templateKey && candidate.isPredefined === true) {
    addFeature(features, `predefined:${templateKey}`, 2.2);
  }
  if (tone) addFeature(features, `tone:${tone}`, 1.2);

  for (const semanticTag of RECIPE_SEMANTIC_TAGS[recipeKey] || []) {
    addFeature(features, `tag:${semanticTag}`, 1.1);
  }

  for (const topic of explicitTopicValues(candidate)) {
    addFeature(features, `tag:${topic}`, 1.6);
  }
  for (const capability of truthyCapabilityKeys(manifest.capabilities)) {
    addFeature(features, `capability:${capability}`, 0.8);
  }
  for (const capability of truthyCapabilityKeys(builder.features)) {
    addFeature(features, `capability:${capability}`, 0.8);
  }
  for (const token of textTokens([
    candidate.title,
    candidate.description,
    candidate.tagline,
    candidate.builderConfig?.purpose,
  ])) {
    addFeature(features, `topic:${token}`, 0.3);
  }

  return features;
}

function vectorMagnitude(vector) {
  let sum = 0;
  for (const value of vector.values()) sum += Number(value || 0) ** 2;
  return Math.sqrt(sum);
}

export function cosineSimilarity(left = new Map(), right = new Map()) {
  if (!(left instanceof Map) || !(right instanceof Map) || left.size === 0 || right.size === 0) return 0;
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  let dot = 0;
  for (const [key, value] of small.entries()) {
    dot += Number(value || 0) * Number(large.get(key) || 0);
  }
  const denominator = vectorMagnitude(left) * vectorMagnitude(right);
  return denominator > 0 ? clamp(dot / denominator, -1, 1) : 0;
}

export function buildUserTasteProfile({
  seeds = [],
  events = [],
  legacyTagWeights = [],
  candidateById = new Map(),
  now = Date.now(),
} = {}) {
  const nowMs = Number(now) || Date.now();
  const vector = new Map();
  const sourceSummary = { created: 0, joined: 0, events: 0 };
  const recipeSources = { created: new Set(), joined: new Set() };
  // Collapse before applying so a created+joined Verse contributes once with
  // `created` precedence regardless of input/query order.
  const collapsedSeeds = new Map();
  for (const seed of Array.isArray(seeds) ? seeds : []) {
    const candidate = seed?.candidate || seed;
    const candidateId = cleanKey(candidate?.candidateId);
    if (!candidateId) continue;
    const source = seed?.source === "created" ? "created" : "joined";
    const prior = collapsedSeeds.get(candidateId);
    if (!prior || source === "created") collapsedSeeds.set(candidateId, { ...seed, candidate, source });
  }

  for (const seed of collapsedSeeds.values()) {
    const candidate = seed.candidate;
    const source = seed.source;
    const base = SOURCE_STRENGTH[source];
    const stamp = seed?.at || seed?.createdAt || seed?.joinedAt || candidate?.createdAt;
    const recency = 0.65 + (decay(stamp, 365, nowMs) * 0.35);
    const strength = base * recency;
    const features = candidate.featureVector instanceof Map
      ? candidate.featureVector
      : buildCandidateFeatureVector(candidate);
    for (const [key, weight] of features.entries()) addFeature(vector, key, weight * strength);
    sourceSummary[source] += 1;
    const recipeKey = cleanKey(candidate.recipeKey || candidate.manifest?.recipe?.key);
    if (recipeKey) recipeSources[source].add(recipeKey);
  }

  for (const row of Array.isArray(legacyTagWeights) ? legacyTagWeights : []) {
    const tag = cleanKey(row?.tag);
    const weight = clamp(row?.weight, -1, 5);
    if (tag && weight) addFeature(vector, `tag:${tag}`, weight * 0.7);
  }

  // Repeated events for one canonical candidate/type are evidence of
  // confidence, not independent full-strength copies of the same vector.
  // Aggregate their recency-weighted count logarithmically, then combine all
  // event types for that candidate and apply its vector exactly once. This
  // preserves the candidate vector's proportions as history grows instead of
  // flattening its strongest features against the per-feature safety clamp.
  const eventGroups = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    const candidateId = cleanKey(event?.candidateId);
    const candidate = candidateById instanceof Map ? candidateById.get(candidateId) : null;
    if (!candidate) continue;
    const eventType = cleanKey(event?.eventType);
    // Active membership/ownership is current truth and already contributes a
    // stronger seed. Do not add a second path-dependent join/create boost
    // merely because the durable history also contains the transition event.
    if (eventType === "join" && collapsedSeeds.has(candidateId)) continue;
    if (eventType === "create" && collapsedSeeds.get(candidateId)?.source === "created") continue;
    const base = EVENT_STRENGTH[eventType];
    if (!base) continue;
    const recency = 0.35 + (decay(event?.createdAt, 180, nowMs) * 0.65);
    const groupKey = `${candidateId}\u0000${eventType}`;
    const group = eventGroups.get(groupKey) || {
      candidateId,
      candidate,
      eventType,
      base,
      effectiveCount: 0,
      count: 0,
    };
    group.effectiveCount += recency;
    group.count += 1;
    eventGroups.set(groupKey, group);
    sourceSummary.events += 1;
  }

  const eventStrengthByCandidate = new Map();
  for (const group of eventGroups.values()) {
    const contribution = group.base * logSaturatingEventMultiplier(group.effectiveCount);
    const aggregate = eventStrengthByCandidate.get(group.candidateId) || {
      candidate: group.candidate,
      strength: 0,
    };
    aggregate.strength += contribution;
    eventStrengthByCandidate.set(group.candidateId, aggregate);
  }

  for (const [, aggregate] of [...eventStrengthByCandidate.entries()].sort(([left], [right]) => left.localeCompare(right))) {
    const features = aggregate.candidate.featureVector instanceof Map
      ? aggregate.candidate.featureVector
      : buildCandidateFeatureVector(aggregate.candidate);
    const strength = clamp(
      aggregate.strength,
      -MAX_AGGREGATE_EVENT_STRENGTH,
      MAX_AGGREGATE_EVENT_STRENGTH,
    );
    for (const [key, weight] of features.entries()) addFeature(vector, key, weight * strength);
  }

  return {
    vector,
    sourceSummary,
    createdRecipeKeys: [...recipeSources.created],
    joinedRecipeKeys: [...recipeSources.joined],
  };
}

function directSignalScore(signal = {}, nowMs = Date.now()) {
  const positive =
    boundedCount(signal.clicks, 3) * 0.2 +
    boundedCount(signal.enters, 3) * 0.3 +
    boundedCount(signal.likes, 2) * 0.5;
  const recency = Math.max(
    decay(signal.lastClickAt, 45, nowMs),
    decay(signal.lastEnterAt, 60, nowMs),
    decay(signal.lastLikeAt, 90, nowMs),
  );
  return clamp(positive * (0.4 + (recency * 0.6)));
}

function dismissSignalScore(signal = {}, nowMs = Date.now()) {
  const count = Math.max(0, Number(signal.dismisses || 0));
  if (!count && !signal.hidden) return 0;
  const recency = decay(signal.lastDismissAt, 30, nowMs);
  return clamp((boundedCount(count, 2) * 0.6 * recency) + (signal.hidden ? 0.7 : 0));
}

function activityScore(candidate = {}) {
  return clamp(
    boundedCount(candidate.memberCount, 25) * 0.35 +
    boundedCount(candidate.contentCount, 30) * 0.30 +
    boundedCount(candidate.viewCount, 500) * 0.20 +
    boundedCount(candidate.likeCount, 20) * 0.15
  );
}

function qualityScore(candidate = {}) {
  const description = String(candidate.description || "").trim();
  const meaningfulDescription = description
    && !PLACEHOLDER_DESCRIPTIONS.has(description.toLowerCase().replace(/[.!]+$/g, ""));
  const hasHero = !!(candidate.heroImageUrl || candidate.heroBackgroundUrl || candidate.heroValue);
  const hasRecipe = !!cleanKey(candidate.recipeKey || candidate.manifest?.recipe?.key);
  const features = candidate.featureVector instanceof Map
    ? candidate.featureVector
    : buildCandidateFeatureVector(candidate);
  return clamp(
    (meaningfulDescription && description.length >= 24 ? 0.3 : meaningfulDescription ? 0.15 : 0) +
    (hasHero ? 0.2 : 0) +
    (hasRecipe || candidate.isPredefined === true ? 0.3 : 0) +
    (features.size >= 5 ? 0.2 : features.size > 0 ? 0.1 : 0)
  );
}

function matchedFeatureLabels(tasteVector, candidateVector) {
  const matches = [];
  for (const [key, candidateWeight] of candidateVector.entries()) {
    const userWeight = Number(tasteVector.get(key) || 0);
    if (userWeight <= 0 || candidateWeight <= 0) continue;
    matches.push({ key, strength: userWeight * candidateWeight });
  }
  return matches.sort((a, b) => b.strength - a.strength).map(({ key }) => key);
}

function buildReasons({ candidate, breakdown, matchedFeatures, tasteProfile, friendCount }) {
  const reasons = [];
  const recipe = humanize(candidate.recipeKey || candidate.manifest?.recipe?.key);
  const createdRecipeKeys = Array.isArray(tasteProfile?.createdRecipeKeys) ? tasteProfile.createdRecipeKeys : [];
  const joinedRecipeKeys = Array.isArray(tasteProfile?.joinedRecipeKeys) ? tasteProfile.joinedRecipeKeys : [];
  const createdMatch = recipe && createdRecipeKeys.includes(cleanKey(candidate.recipeKey || candidate.manifest?.recipe?.key));
  const joinedMatch = recipe && joinedRecipeKeys.includes(cleanKey(candidate.recipeKey || candidate.manifest?.recipe?.key));

  if (breakdown.taste >= 0.18) {
    if (createdMatch) reasons.push(`Similar to ${recipe} Verses you create`);
    else if (joinedMatch) reasons.push(`Matches ${recipe} Verses you joined`);
    else {
      const tagMatch = matchedFeatures.find((key) => key.startsWith("tag:") || key.startsWith("topic:"));
      reasons.push(tagMatch ? `Matches your interest in ${humanize(tagMatch.split(":").slice(1).join(":"))}` : "Matches your Verse taste");
    }
  }
  if (breakdown.collaborative >= 0.15) reasons.push("Popular with people in Verses you joined");
  if (friendCount > 0) reasons.push(`${friendCount} friend${friendCount === 1 ? " is" : "s are"} already here`);
  if (breakdown.activity >= 0.3) reasons.push("An active public Verse");
  if (!reasons.length) reasons.push("A Verse to explore");
  return reasons.slice(0, 3);
}

export function scoreRecommendationCandidates({
  candidates = [],
  tasteProfile = { vector: new Map(), createdRecipeKeys: [], joinedRecipeKeys: [] },
  excludedCandidateIds = new Set(),
  collaborativeByCandidate = {},
  socialByCandidate = {},
  directSignalsByCandidate = {},
  enabledComponents = {},
  now = Date.now(),
} = {}) {
  const nowMs = Number(now) || Date.now();
  const tasteVector = tasteProfile?.vector instanceof Map ? tasteProfile.vector : new Map();
  const componentFlags = enabledComponents && typeof enabledComponents === "object"
    ? enabledComponents
    : {};

  // A canonical identity may occupy at most one recommendation slot. If an
  // upstream join accidentally duplicates a row, choose the more complete
  // candidate, then the one with more aggregate evidence, then a stable public
  // fingerprint. This makes the winner independent of query/input order.
  return collapseDuplicateCandidates(candidates)
    .filter((candidate) => {
      const candidateId = cleanKey(candidate?.candidateId);
      return candidateId && !(excludedCandidateIds instanceof Set && excludedCandidateIds.has(candidateId));
    })
    .map((candidate) => {
      const candidateId = cleanKey(candidate.candidateId);
      const featureVector = candidate.featureVector instanceof Map
        ? candidate.featureVector
        : buildCandidateFeatureVector(candidate);
      const taste = componentFlags.taste === false
        ? 0
        : clamp(cosineSimilarity(tasteVector, featureVector));
      const collaborative = componentFlags.collaborative === false
        ? 0
        : boundedCount(collaborativeByCandidate?.[candidateId], 3);
      const rawFriendCount = Number(socialByCandidate?.[candidateId] || 0);
      const friendCount = Number.isFinite(rawFriendCount) ? Math.max(0, rawFriendCount) : 0;
      const social = componentFlags.social === false ? 0 : boundedCount(friendCount, 2);
      const activity = componentFlags.activity === false ? 0 : activityScore(candidate);
      const signal = directSignalsByCandidate?.[candidateId] || {};
      const direct = componentFlags.direct === false ? 0 : directSignalScore(signal, nowMs);
      const dismiss = componentFlags.direct === false ? 0 : dismissSignalScore(signal, nowMs);
      const quality = qualityScore({ ...candidate, featureVector });
      const freshness = decay(candidate.createdAt, 180, nowMs);
      const explore = 1;
      const score =
        taste * V2_SCORE_WEIGHTS.taste +
        collaborative * V2_SCORE_WEIGHTS.collaborative +
        social * V2_SCORE_WEIGHTS.social +
        activity * V2_SCORE_WEIGHTS.activity +
        direct * V2_SCORE_WEIGHTS.direct +
        quality * V2_SCORE_WEIGHTS.quality +
        freshness * V2_SCORE_WEIGHTS.freshness +
        explore * V2_SCORE_WEIGHTS.explore -
        dismiss * V2_SCORE_PENALTIES.dismiss;
      const matchedFeatures = matchedFeatureLabels(tasteVector, featureVector);
      const breakdown = {
        taste: round4(taste),
        collaborative: round4(collaborative),
        social: round4(social),
        activity: round4(activity),
        direct: round4(direct),
        quality: round4(quality),
        freshness: round4(freshness),
        explore: round4(explore),
        dismissPenalty: round4(dismiss),
      };
      const reasons = buildReasons({ candidate, breakdown, matchedFeatures, tasteProfile, friendCount });
      return {
        ...candidate,
        featureVector,
        score: round4(score),
        breakdown,
        reasons,
        reasonSummary: reasons[0] || null,
        matchedFeatures: matchedFeatures.slice(0, 8),
        friendCount,
        isHiddenByUser: signal.hidden === true,
      };
    })
    .sort((left, right) => (
      (right.score - left.score) || String(left.candidateId).localeCompare(String(right.candidateId))
    ));
}

export function selectDiverseRecommendations(scored = [], limit = V2_RECOMMENDATION_LIMIT) {
  const pool = (Array.isArray(scored) ? scored : []).filter((row) => !row?.isHiddenByUser);
  const parsedLimit = Number(limit);
  const target = Math.max(0, Math.min(
    Number.isFinite(parsedLimit) ? Math.trunc(parsedLimit) : V2_RECOMMENDATION_LIMIT,
    V2_RECOMMENDATION_LIMIT
  ));
  const selected = [];
  const remaining = [...pool];

  while (selected.length < target && remaining.length > 0) {
    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    for (let index = 0; index < remaining.length; index += 1) {
      const candidate = remaining[index];
      let penalty = 0;
      for (const picked of selected) {
        const sameRecipe = cleanKey(candidate.recipeKey) && cleanKey(candidate.recipeKey) === cleanKey(picked.recipeKey);
        const sameArchetype = cleanKey(candidate.archetype) && cleanKey(candidate.archetype) === cleanKey(picked.archetype);
        if (sameRecipe) penalty += V2_SCORE_PENALTIES.duplicateRecipe;
        if (sameArchetype) penalty += V2_SCORE_PENALTIES.duplicateArchetype;
        const similarity = Math.max(0, cosineSimilarity(candidate.featureVector, picked.featureVector));
        penalty += similarity * V2_SCORE_PENALTIES.featureSimilarity;
      }
      const adjusted = Number(candidate.score || 0) - penalty;
      if (
        adjusted > bestAdjusted ||
        (adjusted === bestAdjusted && String(candidate.candidateId).localeCompare(String(remaining[bestIndex]?.candidateId)) < 0)
      ) {
        bestAdjusted = adjusted;
        bestIndex = index;
      }
    }
    const [picked] = remaining.splice(bestIndex, 1);
    selected.push({ ...picked, selectionScore: round4(bestAdjusted), rank: selected.length + 1 });
  }

  return selected;
}

export function toSerializableRecommendation(row = {}) {
  const { featureVector, builderConfig, manifest, ...safe } = row;
  return {
    ...safe,
    matchedFeatures: Array.isArray(row.matchedFeatures) ? row.matchedFeatures : [],
  };
}
