import assert from "node:assert/strict";

import {
  V2_RECOMMENDATION_LIMIT,
  buildCandidateFeatureVector,
  buildUserTasteProfile,
  cosineSimilarity,
  scoreRecommendationCandidates,
  selectDiverseRecommendations,
  toSerializableRecommendation,
} from "../roraArch/services/recommendationV2Scoring.js";

const NOW = Date.parse("2026-08-27T12:00:00.000Z");

function candidate(id, recipeKey, overrides = {}) {
  const row = {
    candidateId: `verse:${id}`,
    verseId: id,
    slug: `test-verse-${id}`,
    title: `Test Verse ${id}`,
    description: `A complete test description for ${recipeKey}`,
    isPredefined: false,
    templateKey: "aesthetic_club",
    recipeKey,
    archetype: `${recipeKey}_archetype`,
    variantKey: `${recipeKey}_variant`,
    createdAt: "2026-07-01T00:00:00.000Z",
    memberCount: 2,
    contentCount: 3,
    viewCount: 8,
    ...overrides,
  };
  return { ...row, featureVector: buildCandidateFeatureVector(row) };
}

function byId(rows) {
  return new Map(rows.map((row) => [row.candidateId, row]));
}

// Canonical recipe/instance features are strong; arbitrary title copy is only
// a weak topic feature. Two self Verses may share a template without sharing an
// identity, and their caller-supplied candidate ids survive scoring unchanged.
{
  const first = candidate(101, "reader");
  const second = candidate(102, "reader");
  assert.notEqual(first.candidateId, second.candidateId);
  assert.equal(first.templateKey, second.templateKey);
  assert.equal(first.featureVector.get("recipe:reader"), 4);
  assert.ok(first.featureVector.get("topic:test") < first.featureVector.get("recipe:reader"));
  // The numeric title suffix is a weak distinct topic, so the vectors need not
  // be byte-identical even though their structural fit is effectively exact.
  assert.ok(cosineSimilarity(first.featureVector, second.featureVector) > 0.99);
}

// Live self Verses primarily declare structure through builder_config.tone and
// builder_config.features; most have no owner-authored tags. Those canonical
// choices must therefore participate in taste, while disabled capabilities do
// not. The shared missing-description placeholder is presentation copy, not a
// semantic interest shared by every incomplete Verse.
{
  const structural = candidate(105, "channel_hub", {
    description: "No verse description yet",
    builderConfig: {
      tone: "quiet_study",
      features: {
        boards: true,
        chat_room: false,
        discovery_rail: true,
      },
    },
  });

  assert.ok(structural.featureVector.has("tone:quiet_study"));
  assert.ok(structural.featureVector.has("capability:boards"));
  assert.ok(structural.featureVector.has("capability:discovery_rail"));
  assert.equal(structural.featureVector.has("capability:chat_room"), false);
  assert.equal(structural.featureVector.has("topic:description"), false);
  assert.equal(structural.featureVector.has("topic:yet"), false);
}

// Instance identity and semantic purpose both matter inside one recipe. A
// Reader about speculative fiction must be distinguishable from a Reader about
// gardening even though both retain the same structural recipe features.
{
  const chosen = candidate(190, "reader", {
    title: "Speculative Fiction Circle",
    description: "Long-form science fiction and fantasy criticism",
    builderConfig: {
      topics: ["science fiction", "fantasy", "worldbuilding"],
      purpose: "Read and discuss speculative fiction",
    },
  });
  const similar = candidate(191, "reader", {
    title: "Worldbuilding Review",
    description: "Essays about fantasy worlds and science fiction",
    builderConfig: {
      topics: ["science fiction", "fantasy", "worldbuilding"],
      purpose: "Critique speculative stories",
    },
  });
  const different = candidate(192, "reader", {
    title: "Kitchen Garden Notes",
    description: "Seasonal vegetable growing and soil journals",
    builderConfig: {
      topics: ["gardening", "vegetables", "soil"],
      purpose: "Document a productive kitchen garden",
    },
  });
  const tasteProfile = buildUserTasteProfile({
    seeds: [{ candidate: chosen, source: "joined" }],
    now: NOW,
  });
  const scored = byId(scoreRecommendationCandidates({
    candidates: [different, similar],
    tasteProfile,
    now: NOW,
  }));

  assert.notEqual(similar.candidateId, different.candidateId);
  assert.equal(similar.recipeKey, different.recipeKey);
  assert.ok(
    scored.get(similar.candidateId).breakdown.taste > scored.get(different.candidateId).breakdown.taste,
    "same-recipe candidates must remain distinguishable by their declared topics and purpose",
  );
}

// Predefined metadata tags are the compatibility bridge into the self-Verse
// recipe vocabulary. The actionable Aesthetics Verse should recognize a
// visual/creator Showcase as a more specific fit than a generic social hub.
{
  const aesthetics = candidate(106, null, {
    candidateId: "predefined:aesthetics",
    verseId: null,
    slug: "aesthetics",
    isPredefined: true,
    templateKey: "aesthetics",
    recipeKey: null,
    archetype: null,
    variantKey: null,
    tags: ["visual", "style", "creator", "social", "creative"],
  });
  const showcase = candidate(107, "showcase_wall");
  const channelHub = candidate(108, "channel_hub");
  const tasteProfile = buildUserTasteProfile({
    seeds: [{ candidate: aesthetics, source: "joined" }],
    now: NOW,
  });
  const scored = byId(scoreRecommendationCandidates({
    candidates: [channelHub, showcase],
    tasteProfile,
    now: NOW,
  }));

  assert.ok(
    scored.get(showcase.candidateId).breakdown.taste > scored.get(channelHub.candidateId).breakdown.taste,
    "Aesthetics metadata should bridge most strongly to the visual/creator Showcase recipe",
  );
}

// An owned Verse can also have an owner membership. Collapse it once, with the
// higher-intent `created` source winning regardless of database row order.
{
  const owned = candidate(110, "channel_hub");
  const joinedFirst = buildUserTasteProfile({
    seeds: [
      { candidate: owned, source: "joined" },
      { candidate: owned, source: "created" },
    ],
    now: NOW,
  });
  const createdFirst = buildUserTasteProfile({
    seeds: [
      { candidate: owned, source: "created" },
      { candidate: owned, source: "joined" },
    ],
    now: NOW,
  });

  assert.deepEqual([...joinedFirst.vector], [...createdFirst.vector]);
  assert.deepEqual(joinedFirst.sourceSummary, { created: 1, joined: 0, events: 0 });
  assert.deepEqual(createdFirst.sourceSummary, joinedFirst.sourceSummary);
}

// Joining one instance teaches the recipe without recommending the joined
// instance itself. The related unjoined candidate must beat an unrelated one.
{
  const joined = candidate(120, "reader");
  const related = candidate(121, "reader");
  const unrelated = candidate(122, "channel_hub");
  const tasteProfile = buildUserTasteProfile({
    seeds: [{ candidate: joined, source: "joined" }],
    now: NOW,
  });
  const scored = scoreRecommendationCandidates({
    candidates: [unrelated, joined, related],
    tasteProfile,
    excludedCandidateIds: new Set([joined.candidateId]),
    now: NOW,
  });

  assert.deepEqual(scored.map((row) => row.candidateId), [related.candidateId, unrelated.candidateId]);
  assert.ok(scored[0].breakdown.taste > scored[1].breakdown.taste);
  assert.match(scored[0].reasonSummary, /Verses you joined/);
}

// Creation is a first-class taste seed, but the owned candidate is excluded
// from its own recommendation results.
{
  const owned = candidate(130, "showcase_wall");
  const related = candidate(131, "showcase_wall");
  const unrelated = candidate(132, "hearth");
  const tasteProfile = buildUserTasteProfile({
    seeds: [{ candidate: owned, source: "created" }],
    now: NOW,
  });
  const scored = scoreRecommendationCandidates({
    candidates: [owned, unrelated, related],
    tasteProfile,
    excludedCandidateIds: new Set([owned.candidateId]),
    now: NOW,
  });

  assert.equal(scored[0].candidateId, related.candidateId);
  assert.match(scored[0].reasonSummary, /Verses you create/);
  assert.ok(!scored.some((row) => row.candidateId === owned.candidateId));
}

// Exposure is not preference. An impression must not train the taste vector;
// an explicit click on a known canonical candidate may do so.
{
  const source = candidate(140, "collection_atlas");
  const candidates = new Map([[source.candidateId, source]]);
  const impressionOnly = buildUserTasteProfile({
    events: [{ candidateId: source.candidateId, eventType: "impression", createdAt: "2026-08-27T10:00:00.000Z" }],
    candidateById: candidates,
    now: NOW,
  });
  const clicked = buildUserTasteProfile({
    events: [{ candidateId: source.candidateId, eventType: "click", createdAt: "2026-08-27T10:00:00.000Z" }],
    candidateById: candidates,
    now: NOW,
  });

  assert.equal(impressionOnly.vector.size, 0);
  assert.deepEqual(impressionOnly.sourceSummary, { created: 0, joined: 0, events: 0 });
  assert.ok(clicked.vector.size > 0);
  assert.equal(clicked.sourceSummary.events, 1);
}

// Direct feedback is keyed by canonical candidate id. Hiding one self Verse
// must not hide its same-recipe sibling.
{
  const first = candidate(150, "open_hours");
  const sibling = candidate(151, "open_hours");
  const scored = scoreRecommendationCandidates({
    candidates: [first, sibling],
    directSignalsByCandidate: {
      [first.candidateId]: {
        hidden: true,
        dismisses: 1,
        lastDismissAt: "2026-08-27T10:00:00.000Z",
      },
    },
    now: NOW,
  });
  const selected = selectDiverseRecommendations(scored);

  assert.equal(byId(scored).get(first.candidateId).isHiddenByUser, true);
  assert.equal(byId(scored).get(sibling.candidateId).isHiddenByUser, false);
  assert.deepEqual(selected.map((row) => row.candidateId), [sibling.candidateId]);
}

// Score components use bounded absolute transforms. Adding a very large,
// unrelated candidate cannot renormalize or otherwise change existing rows.
{
  const seed = candidate(160, "reader");
  const existing = [candidate(161, "reader"), candidate(162, "channel_hub")];
  const tasteProfile = buildUserTasteProfile({ seeds: [{ candidate: seed, source: "joined" }], now: NOW });
  const base = scoreRecommendationCandidates({ candidates: existing, tasteProfile, now: NOW });
  const expanded = scoreRecommendationCandidates({
    candidates: [
      ...existing,
      candidate(163, "discovery_loop", { memberCount: 1_000_000, contentCount: 1_000_000, viewCount: 1_000_000 }),
    ],
    tasteProfile,
    now: NOW,
  });
  const expandedById = byId(expanded);

  for (const row of base) {
    assert.equal(expandedById.get(row.candidateId).score, row.score);
    assert.deepEqual(expandedById.get(row.candidateId).breakdown, row.breakdown);
  }
}

// Personalization privacy is enforced by the orchestrator by withholding all
// personal profile inputs and disabling the five personal components. Baseline
// quality/freshness/exploration remains available, and operational joined/owned
// exclusions still apply so privacy-off users are not recommended what they
// already have.
{
  const excluded = candidate(165, "reader");
  const visible = candidate(166, "channel_hub");
  const personalTaste = buildUserTasteProfile({
    seeds: [{ candidate: excluded, source: "joined" }],
    now: NOW,
  });
  const [row] = scoreRecommendationCandidates({
    candidates: [excluded, visible],
    tasteProfile: personalTaste,
    excludedCandidateIds: new Set([excluded.candidateId]),
    collaborativeByCandidate: { [visible.candidateId]: 10 },
    socialByCandidate: { [visible.candidateId]: 10 },
    directSignalsByCandidate: {
      [visible.candidateId]: {
        clicks: 10,
        enters: 10,
        likes: 10,
        lastClickAt: "2026-08-27T10:00:00.000Z",
        lastEnterAt: "2026-08-27T10:00:00.000Z",
        lastLikeAt: "2026-08-27T10:00:00.000Z",
      },
    },
    enabledComponents: {
      taste: false,
      collaborative: false,
      social: false,
      activity: false,
      direct: false,
    },
    now: NOW,
  });

  assert.equal(row.candidateId, visible.candidateId);
  assert.equal(row.breakdown.taste, 0);
  assert.equal(row.breakdown.collaborative, 0);
  assert.equal(row.breakdown.social, 0);
  assert.equal(row.breakdown.activity, 0);
  assert.equal(row.breakdown.direct, 0);
  assert.ok(row.breakdown.quality > 0);
  assert.ok(row.breakdown.explore > 0);
}

// Ranking is deterministic across query/source order, returns at most five,
// supports an explicit zero limit, and carries a stable one-based selected rank.
{
  const rows = [
    candidate(170, "reader"),
    candidate(171, "reader"),
    candidate(172, "channel_hub"),
    candidate(173, "showcase_wall"),
    candidate(174, "hearth"),
    candidate(175, "collection_atlas"),
  ];
  const forward = scoreRecommendationCandidates({ candidates: rows, now: NOW });
  const reversed = scoreRecommendationCandidates({ candidates: [...rows].reverse(), now: NOW });

  assert.deepEqual(
    forward.map((row) => [row.candidateId, row.score]),
    reversed.map((row) => [row.candidateId, row.score]),
  );
  const selected = selectDiverseRecommendations(forward, V2_RECOMMENDATION_LIMIT);
  assert.equal(selected.length, V2_RECOMMENDATION_LIMIT);
  assert.deepEqual(selected.map((row) => row.rank), [1, 2, 3, 4, 5]);
  assert.equal(selectDiverseRecommendations(forward, 500).length, V2_RECOMMENDATION_LIMIT);
  assert.deepEqual(selectDiverseRecommendations(forward, 0), []);
}

// Wire serialization removes internal/raw vectors and builder payloads while
// preserving the score, reasons, identity, and matched-feature explanation.
{
  const raw = candidate(180, "reader", {
    builderConfig: { privateInternalField: true },
    manifest: { recipe: { key: "reader" } },
    viewerLiked: true,
  });
  const [scored] = scoreRecommendationCandidates({ candidates: [raw], now: NOW });
  const serial = toSerializableRecommendation(scored);

  assert.equal(serial.candidateId, raw.candidateId);
  assert.equal(typeof serial.score, "number");
  assert.ok(Array.isArray(serial.reasons));
  assert.ok(Array.isArray(serial.matchedFeatures));
  assert.equal(serial.viewerLiked, true);
  assert.equal(Object.hasOwn(serial, "featureVector"), false);
  assert.equal(Object.hasOwn(serial, "builderConfig"), false);
  assert.equal(Object.hasOwn(serial, "manifest"), false);
}

process.stdout.write("recommendation V2 scoring contract: ok\n");
