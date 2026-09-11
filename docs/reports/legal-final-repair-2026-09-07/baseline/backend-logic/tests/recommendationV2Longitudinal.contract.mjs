import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  V2_RECOMMENDATION_LIMIT,
  buildCandidateFeatureVector,
  buildUserTasteProfile,
  scoreRecommendationCandidates,
  selectDiverseRecommendations,
  toSerializableRecommendation,
} from "../roraArch/services/recommendationV2Scoring.js";

const NOW = Date.parse("2026-08-27T12:00:00.000Z");
const NOW_ISO = new Date(NOW).toISOString();
const ALL_PERSONAL_COMPONENTS_DISABLED = Object.freeze({
  taste: false,
  collaborative: false,
  social: false,
  activity: false,
  direct: false,
});

function candidate(id, recipeKey, overrides = {}) {
  const row = {
    candidateId: `verse:${id}`,
    verseId: id,
    slug: `contract-verse-${id}`,
    title: `${String(recipeKey || "general").replaceAll("_", " ")} place`,
    description: `A complete description for the ${recipeKey || "general"} community`,
    isPredefined: false,
    templateKey: "aesthetic_club",
    recipeKey,
    archetype: `${recipeKey}_archetype`,
    variantKey: `${recipeKey}_variant`,
    modeKey: "standard",
    starterKey: "blank",
    createdAt: "2026-07-01T00:00:00.000Z",
    memberCount: 2,
    contentCount: 3,
    viewCount: 8,
    likeCount: 1,
    ...overrides,
  };
  return {
    ...row,
    featureVector: overrides.featureVector instanceof Map
      ? overrides.featureVector
      : buildCandidateFeatureVector(row),
  };
}

function candidateMap(...candidates) {
  return new Map(candidates.map((row) => [row.candidateId, row]));
}

function rowById(rows, candidateId) {
  return rows.find((row) => row.candidateId === candidateId);
}

function tasteFor(tasteProfile, target) {
  return scoreRecommendationCandidates({ candidates: [target], tasteProfile, now: NOW })[0].breakdown.taste;
}

function recentEvents(subject, eventType, count, { startOffsetHours = 0 } = {}) {
  return Array.from({ length: count }, (_, index) => ({
    candidateId: subject.candidateId,
    eventType,
    createdAt: new Date(NOW - ((startOffsetHours + index) * 3600000)).toISOString(),
  }));
}

// A duplicate database/join row cannot consume multiple recommendation slots.
// Winner selection is: most complete, then most aggregate public evidence,
// then the lexicographically smallest stable public-field fingerprint. The
// result must not depend on database order and must remain wire serializable.
{
  const complete = candidate(200, "reader", {
    candidateId: "VERSE:200",
    title: "Complete canonical candidate",
  });
  complete.manifest = { recipe: { key: "reader" } };
  complete.manifest.cycle = complete.manifest;
  const sparse = {
    candidateId: "verse:200",
    verseId: 200,
    title: "Sparse duplicate",
  };
  const fillers = Array.from({ length: 6 }, (_, index) => candidate(201 + index, "channel_hub"));

  const forward = scoreRecommendationCandidates({ candidates: [sparse, complete, ...fillers], now: NOW });
  const reverse = scoreRecommendationCandidates({ candidates: [...fillers, complete, sparse].reverse(), now: NOW });
  assert.equal(forward.filter((row) => row.candidateId === "verse:200").length, 1);
  assert.equal(rowById(forward, "verse:200").title, complete.title);
  assert.deepEqual(
    forward.map((row) => [row.candidateId, row.title, row.score]),
    reverse.map((row) => [row.candidateId, row.title, row.score]),
  );
  assert.equal(selectDiverseRecommendations(forward).length, V2_RECOMMENDATION_LIMIT);
  assert.equal(
    selectDiverseRecommendations(forward).filter((row) => row.candidateId === "verse:200").length,
    1,
  );
  assert.doesNotThrow(() => JSON.stringify(toSerializableRecommendation(rowById(forward, "verse:200"))));

  const lowerEvidence = candidate(210, "reader", { title: "Same shape", memberCount: 1, viewCount: 1 });
  const higherEvidence = candidate(210, "reader", { title: "Same shape", memberCount: 50, viewCount: 500 });
  const evidenceWinner = scoreRecommendationCandidates({
    candidates: [lowerEvidence, higherEvidence],
    now: NOW,
  });
  assert.equal(evidenceWinner.length, 1);
  assert.equal(evidenceWinner[0].memberCount, 50);

  const alpha = candidate(211, "reader", { title: "Alpha" });
  const zulu = candidate(211, "reader", { title: "Zulu" });
  const alphaFirst = scoreRecommendationCandidates({ candidates: [alpha, zulu], now: NOW })[0];
  const zuluFirst = scoreRecommendationCandidates({ candidates: [zulu, alpha], now: NOW })[0];
  assert.equal(alphaFirst.title, "Alpha");
  assert.equal(zuluFirst.title, "Alpha");
}

// At the pure boundary, likes move the profile toward related Verses, an
// unlike reverses some accumulated evidence, and a later like moves it forward
// again. The orchestrator separately collapses self-Verse like history against
// the persistent current-like table before supplying these events.
{
  const joinedReader = candidate(220, "reader");
  const interactedShowcase = candidate(221, "showcase_wall");
  const showcaseTarget = candidate(222, "showcase_wall");
  const byCandidate = candidateMap(interactedShowcase);
  const seeds = [{ candidate: joinedReader, source: "joined", at: "2026-08-01T00:00:00.000Z" }];
  const like = { candidateId: interactedShowcase.candidateId, eventType: "like", createdAt: "2026-08-27T10:00:00.000Z" };
  const unlike = { candidateId: interactedShowcase.candidateId, eventType: "unlike", createdAt: "2026-08-27T11:00:00.000Z" };
  const currentLike = { candidateId: interactedShowcase.candidateId, eventType: "like", createdAt: "2026-08-27T11:30:00.000Z" };

  const neutral = buildUserTasteProfile({ seeds, candidateById: byCandidate, now: NOW });
  const liked = buildUserTasteProfile({ seeds, events: [like], candidateById: byCandidate, now: NOW });
  const unliked = buildUserTasteProfile({ seeds, events: [like, unlike], candidateById: byCandidate, now: NOW });
  const reliked = buildUserTasteProfile({ seeds, events: [like, unlike, currentLike], candidateById: byCandidate, now: NOW });

  assert.ok(tasteFor(liked, showcaseTarget) > tasteFor(neutral, showcaseTarget));
  assert.ok(tasteFor(unliked, showcaseTarget) < tasteFor(liked, showcaseTarget));
  assert.ok(tasteFor(unliked, showcaseTarget) > tasteFor(neutral, showcaseTarget));
  assert.ok(tasteFor(reliked, showcaseTarget) > tasteFor(liked, showcaseTarget));
}

// Repeated evidence converges monotonically and then saturates. It must never
// flatten the candidate vector and make a well-supported affinity get worse.
// Recency is deterministic from the injected clock and newer evidence weighs
// more than otherwise identical old evidence.
{
  const joinedReader = candidate(230, "reader");
  const interactedShowcase = candidate(231, "showcase_wall");
  const showcaseTarget = candidate(232, "showcase_wall");
  const byCandidate = candidateMap(interactedShowcase);
  const seeds = [{ candidate: joinedReader, source: "joined", at: "2026-08-01T00:00:00.000Z" }];
  const counts = [0, 1, 2, 5, 10, 25, 100];
  const affinities = counts.map((count) => {
    const profile = buildUserTasteProfile({
      seeds,
      events: Array.from({ length: count }, () => ({
        candidateId: interactedShowcase.candidateId,
        eventType: "like",
        createdAt: NOW_ISO,
      })),
      candidateById: byCandidate,
      now: NOW,
    });
    assert.equal(profile.sourceSummary.events, count);
    return tasteFor(profile, showcaseTarget);
  });

  for (let index = 1; index < affinities.length; index += 1) {
    assert.ok(affinities[index] >= affinities[index - 1], `${counts[index]} events regressed affinity`);
  }
  assert.ok(affinities[1] > affinities[0]);
  assert.ok(affinities[4] > affinities[3]);
  assert.equal(affinities.at(-1), affinities.at(-2));
  assert.ok(affinities.at(-1) < 1);

  const recent = buildUserTasteProfile({
    seeds,
    events: [{ candidateId: interactedShowcase.candidateId, eventType: "like", createdAt: NOW_ISO }],
    candidateById: byCandidate,
    now: NOW,
  });
  const old = buildUserTasteProfile({
    seeds,
    events: [{
      candidateId: interactedShowcase.candidateId,
      eventType: "like",
      createdAt: new Date(NOW - (179 * 86400000)).toISOString(),
    }],
    candidateById: byCandidate,
    now: NOW,
  });
  assert.ok(tasteFor(recent, showcaseTarget) > tasteFor(old, showcaseTarget));

  const mixedEvents = [
    ...recentEvents(interactedShowcase, "like", 4),
    ...recentEvents(interactedShowcase, "click", 3, { startOffsetHours: 8 }),
    { candidateId: interactedShowcase.candidateId, eventType: "unlike", createdAt: "2026-08-25T12:00:00.000Z" },
  ];
  const forward = buildUserTasteProfile({ seeds, events: mixedEvents, candidateById: byCandidate, now: NOW });
  const reversed = buildUserTasteProfile({ seeds, events: [...mixedEvents].reverse(), candidateById: byCandidate, now: NOW });
  assert.equal(tasteFor(forward, showcaseTarget), tasteFor(reversed, showcaseTarget));
  assert.deepEqual(forward.sourceSummary, reversed.sourceSummary);
}

// Current membership/ownership is authoritative and suppresses its duplicate
// historical transition. Historical joins and creates still teach taste after
// they cease being current; leave is a modest negative taste signal, while the
// exact-candidate temporary hide remains a service/direct-signal concern.
{
  const reader = candidate(240, "reader");
  const subject = candidate(241, "showcase_wall");
  const sibling = candidate(242, "showcase_wall");
  const byCandidate = candidateMap(subject);
  const joinedSeed = [{ candidate: subject, source: "joined", at: "2026-08-20T00:00:00.000Z" }];
  const createdSeed = [{ candidate: subject, source: "created", at: "2026-08-20T00:00:00.000Z" }];
  const joinEvent = { candidateId: subject.candidateId, eventType: "join", createdAt: "2026-08-20T00:00:00.000Z" };
  const createEvent = { candidateId: subject.candidateId, eventType: "create", createdAt: "2026-08-20T00:00:00.000Z" };
  const leaveEvent = { candidateId: subject.candidateId, eventType: "leave", createdAt: "2026-08-26T00:00:00.000Z" };

  const joinedOnly = buildUserTasteProfile({ seeds: joinedSeed, candidateById: byCandidate, now: NOW });
  const joinedPlusHistory = buildUserTasteProfile({ seeds: joinedSeed, events: [joinEvent], candidateById: byCandidate, now: NOW });
  assert.deepEqual([...joinedOnly.vector], [...joinedPlusHistory.vector]);
  assert.equal(joinedPlusHistory.sourceSummary.events, 0);

  const createdOnly = buildUserTasteProfile({ seeds: createdSeed, candidateById: byCandidate, now: NOW });
  const createdPlusHistory = buildUserTasteProfile({ seeds: createdSeed, events: [createEvent], candidateById: byCandidate, now: NOW });
  assert.deepEqual([...createdOnly.vector], [...createdPlusHistory.vector]);
  assert.equal(createdPlusHistory.sourceSummary.events, 0);

  const background = [{ candidate: reader, source: "joined", at: "2026-08-01T00:00:00.000Z" }];
  const historicalJoin = buildUserTasteProfile({
    seeds: background,
    events: [joinEvent],
    candidateById: byCandidate,
    now: NOW,
  });
  const joinedThenLeft = buildUserTasteProfile({
    seeds: background,
    events: [joinEvent, leaveEvent],
    candidateById: byCandidate,
    now: NOW,
  });
  const historicalCreate = buildUserTasteProfile({
    seeds: background,
    events: [createEvent],
    candidateById: byCandidate,
    now: NOW,
  });
  assert.ok(tasteFor(joinedThenLeft, sibling) < tasteFor(historicalJoin, sibling));
  assert.ok(tasteFor(joinedThenLeft, sibling) > 0);
  assert.ok(tasteFor(historicalCreate, sibling) > tasteFor(historicalJoin, sibling));

  const joinedMixed = buildUserTasteProfile({
    seeds: [...background, ...joinedSeed],
    candidateById: byCandidate,
    now: NOW,
  });
  const createdMixed = buildUserTasteProfile({
    seeds: [...background, ...createdSeed],
    candidateById: byCandidate,
    now: NOW,
  });
  assert.ok(tasteFor(createdMixed, sibling) > tasteFor(joinedMixed, sibling));

  const scoredAfterLeave = scoreRecommendationCandidates({
    candidates: [subject, sibling],
    tasteProfile: joinedThenLeft,
    directSignalsByCandidate: { [subject.candidateId]: { hidden: true } },
    now: NOW,
  });
  assert.deepEqual(
    selectDiverseRecommendations(scoredAfterLeave).map((row) => row.candidateId),
    [sibling.candidateId],
  );
}

// Taste changes over time: the same catalog starts Reader-heavy, then recent
// creation and explicit Showcase interactions move the raw top five and the
// diversified recommendations toward Showcase while retaining some breadth.
{
  const oldReader = candidate(250, "reader");
  const newShowcase = candidate(251, "showcase_wall");
  const catalog = [
    ...Array.from({ length: 5 }, (_, index) => candidate(252 + index, "reader")),
    ...Array.from({ length: 5 }, (_, index) => candidate(257 + index, "showcase_wall")),
    ...Array.from({ length: 5 }, (_, index) => candidate(262 + index, "channel_hub")),
  ];
  const initialProfile = buildUserTasteProfile({
    seeds: [{ candidate: oldReader, source: "joined", at: "2025-09-01T00:00:00.000Z" }],
    now: NOW,
  });
  const changedProfile = buildUserTasteProfile({
    seeds: [
      { candidate: oldReader, source: "joined", at: "2025-09-01T00:00:00.000Z" },
      { candidate: newShowcase, source: "created", at: "2026-08-25T00:00:00.000Z" },
    ],
    events: recentEvents(newShowcase, "like", 8),
    candidateById: candidateMap(newShowcase),
    now: NOW,
  });
  const initialScored = scoreRecommendationCandidates({ candidates: catalog, tasteProfile: initialProfile, now: NOW });
  const changedScored = scoreRecommendationCandidates({ candidates: catalog, tasteProfile: changedProfile, now: NOW });
  const initialSelected = selectDiverseRecommendations(initialScored);
  const changedSelected = selectDiverseRecommendations(changedScored);

  assert.ok(initialScored.slice(0, 5).every((row) => row.recipeKey === "reader"));
  assert.ok(changedScored.slice(0, 5).every((row) => row.recipeKey === "showcase_wall"));
  assert.equal(initialSelected[0].recipeKey, "reader");
  assert.ok(initialSelected.filter((row) => row.recipeKey === "reader").length >= 4);
  assert.equal(changedSelected[0].recipeKey, "showcase_wall");
  assert.ok(changedSelected.filter((row) => row.recipeKey === "showcase_wall").length >= 4);
}

// Scoring considers the complete unique eligible pool before choosing five.
// Adding 9,995 unrelated candidates cannot renormalize existing candidates or
// disturb their deterministic top-five result, regardless of source order.
{
  const seed = candidate(300, "reader");
  const relevant = Array.from({ length: 5 }, (_, index) => candidate(301 + index, "reader", {
    memberCount: 25,
    contentCount: 30,
    viewCount: 500,
    likeCount: 20,
  }));
  const unrelatedRecipes = ["channel_hub", "hearth", "open_hours", "discovery_loop"];
  const unrelated = Array.from({ length: 9_995 }, (_, index) => candidate(10_000 + index, unrelatedRecipes[index % unrelatedRecipes.length], {
    description: "No verse description yet",
    createdAt: "2020-01-01T00:00:00.000Z",
    memberCount: 0,
    contentCount: 0,
    viewCount: 0,
    likeCount: 0,
  }));
  const profile = buildUserTasteProfile({
    seeds: [{ candidate: seed, source: "joined", at: "2026-08-01T00:00:00.000Z" }],
    now: NOW,
  });
  const base = scoreRecommendationCandidates({ candidates: relevant, tasteProfile: profile, now: NOW });
  const expanded = scoreRecommendationCandidates({ candidates: [...relevant, ...unrelated], tasteProfile: profile, now: NOW });
  const reversed = scoreRecommendationCandidates({ candidates: [...unrelated, ...relevant].reverse(), tasteProfile: profile, now: NOW });
  const relevantIds = relevant.map((row) => row.candidateId);

  assert.equal(expanded.length, 10_000);
  assert.equal(new Set(expanded.map((row) => row.candidateId)).size, 10_000);
  assert.deepEqual(expanded.slice(0, 5).map((row) => row.candidateId), base.map((row) => row.candidateId));
  assert.deepEqual(
    selectDiverseRecommendations(expanded).map((row) => row.candidateId),
    relevantIds,
  );
  assert.deepEqual(
    selectDiverseRecommendations(reversed).map((row) => row.candidateId),
    relevantIds,
  );
  for (const baseRow of base) {
    const expandedRow = rowById(expanded, baseRow.candidateId);
    assert.equal(expandedRow.score, baseRow.score);
    assert.deepEqual(expandedRow.breakdown, baseRow.breakdown);
  }
}

// Each personalization switch suppresses only its own component. With all
// five disabled and all personal inputs withheld, only deterministic baseline
// signals remain; joined/owned exclusions still apply as operational policy.
{
  const seed = candidate(400, "reader");
  const excluded = candidate(401, "reader");
  const visible = candidate(402, "reader", {
    memberCount: 30,
    contentCount: 40,
    viewCount: 900,
    likeCount: 25,
  });
  const profile = buildUserTasteProfile({ seeds: [{ candidate: seed, source: "joined" }], now: NOW });
  const scoringInputs = {
    candidates: [visible],
    tasteProfile: profile,
    collaborativeByCandidate: { [visible.candidateId]: 10 },
    socialByCandidate: { [visible.candidateId]: 8 },
    directSignalsByCandidate: {
      [visible.candidateId]: {
        clicks: 5,
        enters: 4,
        likes: 2,
        lastClickAt: NOW_ISO,
        lastEnterAt: NOW_ISO,
        lastLikeAt: NOW_ISO,
      },
    },
    now: NOW,
  };
  const full = scoreRecommendationCandidates(scoringInputs)[0];
  for (const component of ["taste", "collaborative", "social", "activity", "direct"]) {
    const disabled = scoreRecommendationCandidates({
      ...scoringInputs,
      enabledComponents: { [component]: false },
    })[0];
    assert.equal(disabled.breakdown[component], 0);
    for (const other of ["taste", "collaborative", "social", "activity", "direct"].filter((key) => key !== component)) {
      assert.equal(disabled.breakdown[other], full.breakdown[other]);
    }
  }

  const privateBaseline = scoreRecommendationCandidates({
    ...scoringInputs,
    candidates: [excluded, visible],
    excludedCandidateIds: new Set([excluded.candidateId]),
    enabledComponents: ALL_PERSONAL_COMPONENTS_DISABLED,
  });
  const emptyBaseline = scoreRecommendationCandidates({
    candidates: [excluded, visible],
    excludedCandidateIds: new Set([excluded.candidateId]),
    enabledComponents: ALL_PERSONAL_COMPONENTS_DISABLED,
    now: NOW,
  });
  assert.deepEqual(
    privateBaseline.map((row) => [row.candidateId, row.score, row.breakdown]),
    emptyBaseline.map((row) => [row.candidateId, row.score, row.breakdown]),
  );
  assert.equal(privateBaseline.some((row) => row.candidateId === excluded.candidateId), false);
}

// Supply shortages return every available visible candidate without padding;
// larger requests remain capped at five, zero stays zero, and fractional limits
// are integer counts rather than accidental ceiling operations.
{
  const rows = Array.from({ length: 7 }, (_, index) => candidate(500 + index, "reader"));
  const scored = scoreRecommendationCandidates({ candidates: rows, now: NOW });
  assert.deepEqual(selectDiverseRecommendations([], 5), []);
  for (const available of [1, 2, 3, 4]) {
    assert.equal(selectDiverseRecommendations(scored.slice(0, available), 5).length, available);
  }
  assert.equal(selectDiverseRecommendations(scored, 500).length, V2_RECOMMENDATION_LIMIT);
  assert.equal(selectDiverseRecommendations(scored, 2.9).length, 2);
  assert.deepEqual(selectDiverseRecommendations(scored, -10), []);
  assert.deepEqual(selectDiverseRecommendations(scored, 0), []);

  const hidden = scoreRecommendationCandidates({
    candidates: rows.slice(0, 4),
    directSignalsByCandidate: Object.fromEntries(rows.slice(0, 4).map((row) => [row.candidateId, { hidden: true }])),
    now: NOW,
  });
  assert.deepEqual(selectDiverseRecommendations(hidden), []);
}

// Malformed candidates are ignored, null optional objects are safe, and
// non-finite aggregate inputs cannot leak non-finite scores/reasons into the
// response. This is intentionally hostile input around the otherwise trusted
// pure scorer boundary.
{
  const extreme = candidate(600, "reader", {
    memberCount: Number.POSITIVE_INFINITY,
    contentCount: Number.NaN,
    viewCount: -100,
    likeCount: Number.POSITIVE_INFINITY,
    createdAt: "not-a-date",
  });
  const scored = scoreRecommendationCandidates({
    candidates: [null, undefined, false, 5, [], {}, { candidateId: "   " }, extreme],
    tasteProfile: { vector: new Map([["recipe:reader", Number.POSITIVE_INFINITY]]) },
    collaborativeByCandidate: { [extreme.candidateId]: Number.POSITIVE_INFINITY },
    socialByCandidate: { [extreme.candidateId]: Number.POSITIVE_INFINITY },
    directSignalsByCandidate: {
      [extreme.candidateId]: {
        clicks: Number.POSITIVE_INFINITY,
        enters: Number.POSITIVE_INFINITY,
        likes: Number.POSITIVE_INFINITY,
        dismisses: Number.NaN,
        lastClickAt: NOW_ISO,
      },
    },
    enabledComponents: null,
    now: NOW,
  });
  assert.equal(scored.length, 1);
  assert.equal(scored[0].candidateId, extreme.candidateId);
  assert.equal(Number.isFinite(scored[0].score), true);
  assert.equal(Number.isFinite(scored[0].friendCount), true);
  assert.ok(Object.values(scored[0].breakdown).every(Number.isFinite));
  assert.doesNotThrow(() => JSON.stringify(toSerializableRecommendation(scored[0])));
  assert.deepEqual(scoreRecommendationCandidates({ candidates: null, tasteProfile: null, enabledComponents: null }), []);

  const tied = [candidate(602, "hearth"), candidate(601, "hearth")];
  const forward = scoreRecommendationCandidates({ candidates: tied, now: NOW });
  const reversed = scoreRecommendationCandidates({ candidates: [...tied].reverse(), now: NOW });
  assert.deepEqual(forward.map((row) => row.candidateId), reversed.map((row) => row.candidateId));
}

// The model must page the full eligible self-Verse fleet in a stable order;
// a fixed LIMIT here would silently make later catalog entries impossible to
// score. Internal historical create/leave events stay out of the public event
// ingestion allowlist even though the pure taste builder understands them.
{
  const [modelSource, eventModelSource, eventSchemaSource, serviceSource] = await Promise.all([
    readFile(new URL("../roraArch/models/recommendationV2Model.js", import.meta.url), "utf8"),
    readFile(new URL("../roraArch/models/verseEventModel.js", import.meta.url), "utf8"),
    readFile(new URL("../roraArch/schemas/verseHubEventSchema.js", import.meta.url), "utf8"),
    readFile(new URL("../roraArch/services/recommendationV2Service.js", import.meta.url), "utf8"),
  ]);
  const fleetStart = modelSource.indexOf("export async function getRecommendationVerseFleet");
  const fleetEnd = modelSource.indexOf("export async function getPredefinedVerseRows", fleetStart);
  const fleetLoader = modelSource.slice(fleetStart, fleetEnd);
  assert.ok(fleetStart >= 0 && fleetEnd > fleetStart);
  assert.match(fleetLoader, /strictPagedRows\("getRecommendationVerseFleet"/);
  assert.match(fleetLoader, /\.order\("verse_id", \{ ascending: true \}\)[\s\S]*?\.range\(from, to\)/);
  assert.match(fleetLoader, /maxRows: Number\.POSITIVE_INFINITY/);
  assert.doesNotMatch(fleetLoader, /\.limit\(/);

  const publicTypesStart = eventModelSource.indexOf("const VALID_EVENT_TYPES");
  const publicTypesEnd = eventModelSource.indexOf("]);", publicTypesStart) + 3;
  const internalTypes = eventModelSource.slice(publicTypesStart, publicTypesEnd);
  assert.match(internalTypes, /"create"/);
  assert.match(internalTypes, /"leave"/);
  const schemaTypesStart = eventSchemaSource.indexOf("const verseEventTypes");
  const schemaTypesEnd = eventSchemaSource.indexOf("];", schemaTypesStart) + 2;
  const publicTypes = eventSchemaSource.slice(schemaTypesStart, schemaTypesEnd);
  assert.doesNotMatch(publicTypes, /"create"/);
  assert.doesNotMatch(publicTypes, /"leave"/);
  assert.match(serviceSource, /function collapseCurrentSelfLikeEvents\(events = \[\], likes = \[\]\)/);
  assert.match(serviceSource, /profile_verse_likes is current truth[\s\S]*?currently liked self Verse[\s\S]*?latest unlike/);
  assert.match(serviceSource, /const tasteEvents = personalizationAllowed[\s\S]*?collapseCurrentSelfLikeEvents\(canonicalEvents, userContext\.likes\)/);
  assert.match(serviceSource, /if \(type === "unlike"\) Object\.assign\(patch, \{ likes: -1 \}\)/);
  assert.match(serviceSource, /if \(type === "dismiss" \|\| type === "leave"\)[\s\S]*?hidden: true/);
  assert.match(serviceSource, /function candidateFromTrustedEventTraits\(event\)[\s\S]*?traits\.source !== "server"/);
  assert.match(serviceSource, /for \(const event of canonicalEvents\)[\s\S]*?candidateFromTrustedEventTraits\(event\)[\s\S]*?candidateById\.set/);
}

process.stdout.write("recommendation V2 longitudinal contract: ok\n");
