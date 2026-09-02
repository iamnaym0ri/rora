/**
 * Phase 0 contract — Aesthetic + Self-Verse data pipeline reconstruction.
 *
 * Phase 0 adds contracts and observability WITHOUT changing behavior, so this
 * file proves two things:
 *
 *   1. The new contract modules behave as declared (executed, not just parsed).
 *   2. The defects they exist to fix are still present in the legacy source —
 *      so if someone "fixes" them ad hoc without going through the contract,
 *      these assertions fail and the divergence is caught.
 *
 * Run: node tests/pipelineReconstructionPhase0.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

import {
  beginFeedObservation,
  nullFeedObservation,
  FEED_STAGES,
} from "../verseArch/shared/feedObservability.js";
import {
  parseSeedRef,
  resolveSeedVector,
  normalizeSeedKind,
  buildSeedRef,
  describeSeedResolution,
  SEED_KINDS,
  SEED_UNRESOLVED,
} from "../verseArch/shared/seedIdentity.js";
import {
  TRENDING_USES_VIEWER_TASTE,
  TRENDING_FLOORS,
  TRENDING_STATES,
  TRENDING_SCORING_MODES,
  TRENDING_ELIGIBILITY,
  evaluateTrendingSupply,
  trendingEventWeight,
  MIN_IMPRESSIONS_FOR_NORMALIZATION,
} from "../verseArch/shared/trendingContract.js";
import {
  TRACKER_SCHEMA_VERSION,
  TRACKER_ENGINE_REVISION,
  TRACKER_STATUS,
  TRACKER_PERSISTENCE,
  isSnapshotCurrent,
  mayDisplayIdentity,
  evaluateTrackingControls,
} from "../verseArch/shared/trackerSnapshotContract.js";
import {
  EXPLORE_SECTION_STATE,
  deriveSectionState,
  mayRenderContent,
  buildSectionEnvelope,
  createRequestSequencer,
} from "../verseArch/shared/exploreSectionState.js";

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};
const eq = (a, b, label) => {
  assert.deepEqual(a, b, label);
  checks += 1;
};

// ── 1. Observability envelope ──────────────────────────────────────────────
{
  const obs = beginFeedObservation({ surface: "getFeed", traceId: "t1", verseType: "aesthetics" });

  const rows = await obs.track(FEED_STAGES.POOL, async () => [1, 2, 3], {
    roundTrips: 1,
    rows: (r) => r.length,
  });
  eq(rows, [1, 2, 3], "track must return the wrapped value untouched");

  // Chunked work reports its real round-trip count.
  await obs.track(FEED_STAGES.FEATURES, async () => null, { roundTrips: 3 });
  obs.count("candidates", 200);
  obs.bytes(21_314);

  const summary = obs.summary();
  eq(summary.providerRoundTrips, 4, "round trips must accumulate across stages");
  eq(summary.counters.candidates, 200, "counters must accumulate");
  eq(summary.counters["pool.rows"], 3, "row extractor must record row counts");
  eq(summary.responseBytes, 21_314, "payload bytes must be recorded");
  ok(summary.slowestStage != null, "a slowest stage must be identified");

  // A failing stage must still be attributed, then rethrow.
  await assert.rejects(
    () => obs.track("boom", async () => { throw new Error("nope"); }),
    /nope/,
    "track must not swallow errors",
  );
  checks += 1;
  eq(obs.summary().counters["boom.errors"], 1, "failed stages must be counted");

  // finish() is idempotent — handlers have several return paths.
  ok(obs.finish() !== null, "first finish emits");
  eq(obs.finish(), null, "second finish must not double-emit");

  // Observability must never throw, whatever it is handed.
  const n = nullFeedObservation();
  n.count(null);
  n.bytes("not a number");
  n.addStage(undefined, NaN);
  eq(n.finish(), null, "null observation must stay silent");
}

// ── 2. Seed identity — the two proven divergence paths ─────────────────────
{
  // Path 1: the synthetic `seed_` prefix. Proven live: seed_key 'scene' exists
  // with an embedding; 'seed_scene' matches zero rows, and no seed_key anywhere
  // carries a 'seed_' prefix.
  const parsed = parseSeedRef({ seedId: "seed_scene", seedKind: "aesthetic" });
  ok(parsed.ok, "legacy synthetic id must still parse");
  eq(parsed.seed.seedKey, "scene", "the 'seed_' prefix must be normalized away");
  eq(parsed.seed.kind, SEED_KINDS.CANONICAL, "legacy 'aesthetic' maps to canonical");

  // Path 2: emergent kinds. Real emergent keys look like emg_aesthetics_<hash>.
  const emergent = parseSeedRef({ seedId: "emg_aesthetics_06fda36c560a", seedKind: "emergent" });
  ok(emergent.ok, "emergent seeds must parse");
  eq(emergent.seed.kind, SEED_KINDS.EMERGENT, "emergent kind must survive");
  eq(
    normalizeSeedKind("aesthetic", "emg_aesthetics_06fda36c560a"),
    SEED_KINDS.EMERGENT,
    "an emergent key mislabelled 'aesthetic' must still be recognized",
  );

  // Post-backed seeds ride in seedText.
  const postBacked = parseSeedRef({ seedText: "__post:3224" });
  ok(postBacked.ok, "post-backed seeds must parse");
  eq(postBacked.seed.kind, SEED_KINDS.POST_BACKED, "post-backed kind");
  eq(postBacked.seed.sourcePostId, 3224, "source post id must be extracted");

  // buildSeedRef must never reintroduce the synthetic form.
  eq(buildSeedRef("scene").seedKey, "scene", "built refs use the raw seed_key");
  eq(buildSeedRef("seed_scene").seedKey, "scene", "built refs strip a legacy prefix");

  // THE CENTRAL GUARANTEE: an unresolvable seed returns an explicit reason and
  // NEVER an embedding. This is the behavior whose absence let the old code
  // show label A while querying taste vector B.
  const missing = await resolveSeedVector(
    { seedKey: "does_not_exist", kind: SEED_KINDS.CANONICAL },
    { verseType: "aesthetics", loadSeedRow: async () => null },
  );
  eq(missing.ok, false, "a missing seed must not resolve");
  eq(missing.reason, SEED_UNRESOLVED.NOT_FOUND, "the reason must be explicit");
  ok(!("embedding" in missing), "an unresolved seed must carry no embedding");

  const noEmb = await resolveSeedVector(
    { seedKey: "scene", kind: SEED_KINDS.CANONICAL },
    { verseType: "aesthetics", loadSeedRow: async () => ({ seed_key: "scene", kind: "canonical", seed_emb: null }) },
  );
  eq(noEmb.ok, false, "a seed row without an embedding must not resolve");
  eq(noEmb.reason, SEED_UNRESOLVED.NO_EMBEDDING, "the reason must distinguish missing-embedding");

  // A row reporting a different kind than requested still resolves, and reports
  // its TRUE kind — a card mislabelling itself must not break the query.
  const resolved = await resolveSeedVector(
    { seedKey: "emg_x", kind: SEED_KINDS.CANONICAL },
    {
      verseType: "aesthetics",
      loadSeedRow: async () => ({ seed_key: "emg_x", kind: "emergent", seed_emb: "[0.1,0.2]" }),
      parseVector: (v) => (typeof v === "string" ? JSON.parse(v) : null),
    },
  );
  ok(resolved.ok, "a resolvable seed must resolve");
  eq(resolved.resolvedKind, SEED_KINDS.EMERGENT, "the row's true kind must be reported");
  eq(resolved.source, "aesthetic_seed", "provenance must be reported");

  // A lookup that throws is reported, not swallowed into a silent fallback.
  const boom = await resolveSeedVector(
    { seedKey: "scene", kind: SEED_KINDS.CANONICAL },
    { verseType: "aesthetics", loadSeedRow: async () => { throw new Error("db down"); } },
  );
  eq(boom.ok, false, "a failing lookup must not resolve");
  eq(boom.reason, SEED_UNRESOLVED.LOOKUP_FAILED, "a failing lookup must be distinguishable");

  // The label/query agreement record used by the Phase 4 gate.
  const desc = describeSeedResolution("Scene", resolved);
  eq(desc.resolved, true, "resolution record must report success");
  eq(desc.seedKey, "emg_x", "resolution record must carry the queried key");
}

// ── 3. Trending contract ───────────────────────────────────────────────────
{
  eq(TRENDING_USES_VIEWER_TASTE, false, "Trending must not take viewer taste as an input");
  eq(TRENDING_ELIGIBILITY.excludeFuture, true, "future-dated posts must be excluded");

  // Unknown event types contribute nothing rather than a silent default.
  eq(trendingEventWeight("comment"), 1.5, "known weights resolve");
  eq(trendingEventWeight("teleport"), 0, "unknown event types must weigh 0");
  ok(
    trendingEventWeight("view") < trendingEventWeight("like"),
    "a view must never outweigh a like",
  );

  // The measured production state: one actor, so the rail must refuse to claim
  // a trend regardless of how many posts have events.
  const oneActor = evaluateTrendingSupply({
    eligiblePosts: 151,
    distinctActors: 1,
    impressionsInWindow: 4140,
  });
  eq(oneActor.state, TRENDING_STATES.INSUFFICIENT_SIGNAL, "one actor is not a trend");
  eq(oneActor.reason, "not_enough_distinct_actors", "the reason must be specific");

  const tooFew = evaluateTrendingSupply({
    eligiblePosts: 2,
    distinctActors: 10,
    impressionsInWindow: 500,
  });
  eq(tooFew.state, TRENDING_STATES.INSUFFICIENT_SIGNAL, "too few eligible posts is not a trend");

  const healthy = evaluateTrendingSupply({
    eligiblePosts: TRENDING_FLOORS.minEligiblePosts,
    distinctActors: TRENDING_FLOORS.minDistinctActors,
    impressionsInWindow: MIN_IMPRESSIONS_FOR_NORMALIZATION,
  });
  eq(healthy.state, TRENDING_STATES.OK, "meeting both floors yields a trend");
  eq(
    healthy.scoringMode,
    TRENDING_SCORING_MODES.NORMALIZED,
    "adequate impressions enable exposure normalization",
  );

  const sparseImpressions = evaluateTrendingSupply({
    eligiblePosts: 50,
    distinctActors: 10,
    impressionsInWindow: 1,
  });
  eq(
    sparseImpressions.scoringMode,
    TRENDING_SCORING_MODES.RAW,
    "sparse impressions must degrade to raw momentum, and say so",
  );
}

// ── 4. Tracker snapshot contract ───────────────────────────────────────────
{
  const now = Date.now();
  const fresh = {
    schemaVersion: TRACKER_SCHEMA_VERSION,
    engineRevision: TRACKER_ENGINE_REVISION,
    computedAt: new Date(now - 1000).toISOString(),
    status: TRACKER_STATUS.READY,
  };
  ok(isSnapshotCurrent(fresh, now).current, "a fresh current-revision snapshot is valid");
  eq(isSnapshotCurrent(fresh, now).stale, false, "and is not stale");

  // THE DEFECT THIS FIXES: a snapshot written seconds ago by a superseded
  // engine is invalid. `version: 2` alone could not express this.
  const supersededEngine = { ...fresh, engineRevision: "2026-01-01.old" };
  const verdict = isSnapshotCurrent(supersededEngine, now);
  eq(verdict.current, false, "a superseded engine revision invalidates a snapshot");
  eq(verdict.reason, "engine_revision_superseded", "and says why");

  const soft = { ...fresh, computedAt: new Date(now - 1000 * 60 * 50).toISOString() };
  const softVerdict = isSnapshotCurrent(soft, now);
  ok(softVerdict.current && softVerdict.stale, "a soft-stale snapshot is servable but labelled");

  const expired = { ...fresh, computedAt: new Date(now - 1000 * 60 * 60 * 48).toISOString() };
  eq(isSnapshotCurrent(expired, now).current, false, "past hard expiry a snapshot is not servable");
  eq(isSnapshotCurrent(null, now).reason, "missing", "a missing snapshot is reported as missing");

  // Identity labels are gated on status — the rule phone/profile tags violated.
  eq(mayDisplayIdentity({ status: TRACKER_STATUS.READY }), true, "ready may display identity");
  eq(mayDisplayIdentity({ status: TRACKER_STATUS.FORMING }), false, "forming must not display identity");
  eq(mayDisplayIdentity({ status: TRACKER_STATUS.PAUSED }), false, "paused must not display identity");

  // Pause/reset must gate EVERY path, including the embedding-based lately path
  // that ignores them today.
  const paused = evaluateTrackingControls({ tracking: false }, fresh, now);
  eq(paused.mayAdvance, false, "a paused tracker must not advance");
  eq(paused.effectiveStatus, TRACKER_STATUS.PAUSED, "paused must surface as a status");

  const reset = evaluateTrackingControls(
    { tracking: true, resetAt: new Date(now).toISOString() },
    { computedAt: new Date(now - 60_000).toISOString() },
    now,
  );
  eq(reset.mustRecompute, true, "a reset newer than the snapshot forces recompute");

  const running = evaluateTrackingControls({ tracking: true }, fresh, now);
  eq(running.mayAdvance, true, "an active tracker may advance");
  eq(running.mustRecompute, false, "with no reset, no forced recompute");

  // Persistence decision is recorded, not left open.
  eq(TRACKER_PERSISTENCE.mode, "dedicated_table", "persistence must not clobber acc_settings");
  ok(TRACKER_PERSISTENCE.casColumn, "a compare-and-swap column must be declared");
}

// ── 5. Explore section state machine ───────────────────────────────────────
{
  eq(deriveSectionState({ loading: true }), EXPLORE_SECTION_STATE.LOADING, "initial load");
  eq(
    deriveSectionState({ loading: true, hasPreviousData: true }),
    EXPLORE_SECTION_STATE.STALE_REFRESH,
    "a refresh holding same-selection data is stale, not loading",
  );
  eq(
    deriveSectionState({ loading: true, hasPreviousData: true, selectionChanged: true }),
    EXPLORE_SECTION_STATE.LOADING,
    "a changed selection makes prior data wrong, not stale",
  );
  eq(deriveSectionState({ items: [] }), EXPLORE_SECTION_STATE.SUCCESS_EMPTY, "empty is its own state");
  eq(deriveSectionState({ items: [1] }), EXPLORE_SECTION_STATE.SUCCESS, "populated is success");
  eq(
    deriveSectionState({ error: new Error("x"), items: [1], hasPreviousData: true }),
    EXPLORE_SECTION_STATE.ERROR,
    "an error must never be disguised as success",
  );

  // The rule that kills the demo-seed fallback: three states may not carry content.
  eq(mayRenderContent(EXPLORE_SECTION_STATE.LOADING), false, "loading renders no content");
  eq(mayRenderContent(EXPLORE_SECTION_STATE.SUCCESS_EMPTY), false, "empty renders no content");
  eq(mayRenderContent(EXPLORE_SECTION_STATE.ERROR), false, "error renders no content");
  eq(mayRenderContent(EXPLORE_SECTION_STATE.SUCCESS), true, "success renders content");
  eq(mayRenderContent(EXPLORE_SECTION_STATE.STALE_REFRESH), true, "stale may render, labelled");

  // The envelope enforces it structurally, not just by convention.
  const errored = buildSectionEnvelope({
    section: "trending",
    state: EXPLORE_SECTION_STATE.ERROR,
    items: [{ id: 1 }],
    reason: "upstream_timeout",
  });
  eq(errored.items, [], "an error envelope must be stripped of content");
  eq(errored.reason, "upstream_timeout", "and must carry its reason");

  // Race protection.
  const seq = createRequestSequencer();
  const first = seq.next();
  const second = seq.next();
  eq(seq.isCurrent(first), false, "a superseded request must not apply its result");
  eq(seq.isCurrent(second), true, "the newest request applies");
}

// ── 6. The legacy defects are still present (Phase 0 changes no behavior) ───
{
  const service = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
const observability = fs.readFileSync(
  new URL("../verseArch/shared/feedObservability.js", import.meta.url),
  "utf8",
);

  // These two assertions used to check that the seed defects were STILL present,
  // which is how Phase 0 proved it changed no behavior. Phase 4 closed both, so
  // they now assert the fix instead — a contract that still demanded the bug
  // would fail for the right reason but the wrong outcome.
  //
  // The defects were: an explore card id of `seed_<key>`, which no seed_key has
  // ever matched, and a resolver that accepted only kind==="aesthetic", so
  // database emergent cards fell through. Both ended in the same place — the
  // viewer's general taste vector, under the chosen label.
  ok(
    !/id: `seed_\$\{aestheticId\}`/.test(service),
    "the synthetic seed id must be gone (closed in Phase 4)",
  );
  ok(
    !service.includes('String(seedKind || "").toLowerCase() === "aesthetic"'),
    "the literal kind comparison must be gone (closed in Phase 4)",
  );
  // PHASE 7: the legacy resolution site this used to point at is deleted. The
  // guarantee is stronger now — there is exactly ONE seed resolution in the
  // service, so label and query cannot diverge by drifting apart in two places.
  ok(
    /parseSeedRef\(\{ seedId: rawSeed, seedKind \}\)/.test(service),
    "seed resolution must go through the shared contract this phase introduced",
  );
  ok(
    (service.match(/parseSeedRef\(/g) || []).length === 1,
    "there must be exactly one seed resolution site — two is how label and query diverge",
  );

  // Observability must be wired into all three heavy handlers, and must cover
  // the stages the reconstruction claims to improve. Without these assertions a
  // later refactor could quietly drop the instrument and take the before/after
  // comparison with it.
  for (const surface of ["getFeed", "getFeedItem", "getAestheticExplore"]) {
    ok(
      service.includes(`surface: "${surface}"`),
      `${surface} must open a feed observation`,
    );
  }
  ok(
    service.includes("import { beginFeedObservation, FEED_STAGES }"),
    "the observability envelope must be imported",
  );
  // The vocabulary is permanent — it is how the BEFORE measurements stay
  // readable — so it must still be declared.
  for (const stage of ["POOL", "FEATURES", "MODERATION", "TASTE", "VISIBILITY", "IMPRESSIONS", "RELATED"]) {
    ok(observability.includes(`${stage}:`), `${stage} must remain in the stage vocabulary`);
  }
  // But after PHASE 7 the legacy stages must no longer be REACHABLE. Each one
  // named a step that only the corpus traversal performed: pull the pool, fetch
  // every feature row, batch-check moderation over 1,000 ids, read the taste
  // profile separately. Their absence from the service is the measurement that
  // the traversal is gone — stronger than any comment claiming it.
  for (const stage of ["FEED_STAGES.POOL", "FEED_STAGES.FEATURES", "FEED_STAGES.MODERATION", "FEED_STAGES.TASTE", "FEED_STAGES.IMPRESSIONS"]) {
    ok(!service.includes(stage), `${stage} must no longer be reachable — it was a step only the corpus traversal took`);
  }
  // What survives is the shape of the new path: select candidates, decide
  // authority, fetch related.
  for (const stage of ["FEED_STAGES.CANDIDATE_SELECTION", "FEED_STAGES.VISIBILITY", "FEED_STAGES.RELATED"]) {
    ok(service.includes(stage), `${stage} must be instrumented`);
  }
  ok(
    (service.match(/obs\.finish\(/g) || []).length >= 6,
    "every measured return path, success and failure, must emit its summary",
  );
  // PHASE 7 renamed the variable when the legacy response composition went
  // away; the budget itself is still recorded on every feed response.
  ok(
    service.includes("obs.bytes(JSON.stringify(body).length)"),
    "the feed must record its response payload size — the headline payload budget",
  );
  // PHASE 7: the feed's chunked feature read is gone — shipping every
  // candidate's two vector(512) columns to Node WAS the 10.5 MB. The helper
  // survives only for bounded callers (the Tracker's own reads), so the
  // assertion is now about where it may appear, not how it is counted.
  ok(
    /async function chunkedGetFeedPostFeatures\(/.test(service),
    "the helper must survive for its bounded callers",
  );
  {
    const feed = service.slice(
      service.indexOf("export async function getFeed(req, res) {"),
      service.indexOf("export async function logFeedEvent("),
    );
    ok(
      feed.indexOf("chunkedGetFeedPostFeatures") === -1,
      "the feed must not read feature rows at all — that read was the 10.5 MB",
    );
  }

  // The contract modules exist and are importable from the shared boundary.
  for (const f of [
    "feedObservability.js",
    "seedIdentity.js",
    "trendingContract.js",
    "trackerSnapshotContract.js",
    "exploreSectionState.js",
  ]) {
    ok(
      fs.existsSync(new URL(`../verseArch/shared/${f}`, import.meta.url)),
      `${f} must exist in the shared boundary`,
    );
  }
}

console.log(`pipelineReconstructionPhase0.contract: ${checks} checks passed`);
