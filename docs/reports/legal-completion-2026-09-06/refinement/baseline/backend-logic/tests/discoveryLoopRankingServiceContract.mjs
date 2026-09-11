// Discovery Loop — Phase 5 guarded adaptive ranking service contract.
// ----------------------------------------------------------------------------
// Pure + orchestration behavior tests against in-memory signal/feature models
// (no DB, no worker, no network). Proves the ranker is:
//   * server-owned (frozen weights; no client score is ever read);
//   * scoped by verse + recipe + viewer (cross-verse / cross-viewer isolation);
//   * moderation-aware (removed/quarantined excluded, featured/pinned cannot
//     resurface them);
//   * suppression-aware (viewer-private exclusion);
//   * fallback-safe (transparent order on sparse data);
//   * exploration-fair (fresh low-signal items reserved a page share);
//   * copy-safe (restrained labels only; no forbidden personalization copy);
//   * leak-safe (no vectors / scores / profiles in the safe shape).

import assert from "node:assert/strict";
import {
  DISCOVERY_LOOP_RANKING_WEIGHTS,
  DISCOVERY_LOOP_RANKING_TUNING,
  DISCOVERY_LOOP_RANKING_REASONS,
  DISCOVERY_LOOP_FORBIDDEN_COPY,
  DISCOVERY_LOOP_STRONG_POSITIVE_EVENTS,
  computeFreshnessScore,
  buildViewerAffinityContext,
  scoreDiscoveryLoopCandidate,
  rankDiscoveryLoopCandidates,
  buildDiscoveryLoopRankingReason,
  buildDiscoveryLoopRankingContext,
  getDiscoveryLoopRankedFeed,
  isDiscoveryLoopRankingEnabled,
} from "../verseArch/discoveryLoop/discoveryLoopRankingService.js";
import { SELF_VERSE_EMBEDDING_MODEL } from "../verseArch/selfVerseMediaFeatures/selfVerseEmbeddingAdapter.js";
import { SIGNAL_STORE_ABSENT } from "../verseArch/selfVerseSignals/selfVerseSignalService.js";
import { FEATURE_STORE_ABSENT } from "../verseArch/selfVerseMediaFeatures/selfVerseMediaFeatureService.js";

let passed = 0;
const run = (label, fn) =>
  Promise.resolve()
    .then(fn)
    .then(() => { passed += 1; console.log(`✓ ${label}`); })
    .catch((err) => { console.error(`✗ ${label}\n  ${err.message}`); process.exitCode = 1; });

const DIM = 512;
function vecLit(i, w = 1) {
  const v = new Array(DIM).fill(0);
  v[i % DIM] = w;
  // L2 normalize
  let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n) || 1;
  return "[" + v.map((x) => (x / n).toFixed(6)).join(",") + "]";
}
const nowMs = Date.parse("2026-07-08T12:00:00Z");
const hoursAgo = (h) => new Date(nowMs - h * 3_600_000).toISOString();

// ── In-memory signal + feature model doubles ────────────────────────────────
function makeSignalModel({ profile = null, stats = {}, recentPositive = [], absent = false } = {}) {
  return {
    async getInterestProfile({ viewerSubaccountId }) {
      if (absent) return { ok: false, code: SIGNAL_STORE_ABSENT };
      return { ok: true, profile: profile && String(profile.viewer_subaccount_id) === String(viewerSubaccountId) ? profile : null };
    },
    async listTargetSignalStatsForTargets({ targetIds }) {
      if (absent) return { ok: false, code: SIGNAL_STORE_ABSENT };
      const statsByTarget = {};
      for (const id of targetIds) if (stats[String(id)]) statsByTarget[String(id)] = stats[String(id)];
      return { ok: true, statsByTarget };
    },
    async listRecentPositiveTargetIdsForViewer({ viewerSubaccountId, positiveEventTypes }) {
      if (absent) return { ok: false, code: SIGNAL_STORE_ABSENT };
      // only return for the matching viewer
      const rows = recentPositive.filter((r) => String(r.viewer) === String(viewerSubaccountId));
      const ok = rows.filter((r) => positiveEventTypes.includes(r.eventType)).map((r) => String(r.targetId));
      return { ok: true, targetIds: [...new Set(ok)] };
    },
  };
}
function makeFeatureModel({ vectors = {}, absent = false } = {}) {
  // vectors: { targetId: literal }
  return {
    async listTargetFeatureVectorsByTargets({ targetIds }) {
      if (absent) return { ok: false, code: FEATURE_STORE_ABSENT };
      const features = [];
      for (const id of targetIds) {
        if (vectors[String(id)]) {
          features.push({ target_type: "post", target_id: String(id), feature_kind: "clip_text", embedding: vectors[String(id)], embedding_model: SELF_VERSE_EMBEDDING_MODEL, embedding_dim: DIM, status: "ready" });
        }
      }
      return { ok: true, features };
    },
  };
}
const modAll = (states = {}) => async (_t, id) => (states[String(id)] ? { visibility_state: states[String(id)] } : { visibility_state: "visible" });

// ── weights are server-owned + frozen ───────────────────────────────────────
run("weights + tuning + reasons objects are frozen (server-owned)", () => {
  assert.ok(Object.isFrozen(DISCOVERY_LOOP_RANKING_WEIGHTS));
  assert.ok(Object.isFrozen(DISCOVERY_LOOP_RANKING_TUNING));
  assert.ok(Object.isFrozen(DISCOVERY_LOOP_RANKING_REASONS));
  assert.throws(() => { "use strict"; DISCOVERY_LOOP_RANKING_WEIGHTS.pinned = 999; });
});

// ── no forbidden copy anywhere in reason labels ─────────────────────────────
run("no reason label contains forbidden personalization copy", () => {
  const labels = Object.values(DISCOVERY_LOOP_RANKING_REASONS).map((s) => s.toLowerCase());
  for (const label of labels) {
    for (const bad of DISCOVERY_LOOP_FORBIDDEN_COPY) {
      assert.ok(!label.includes(bad), `label "${label}" contains forbidden "${bad}"`);
    }
  }
  // reason resolver never returns forbidden copy either
  for (const code of ["pinned", "featured", "signal", "fresh", "base", "unknown"]) {
    const r = buildDiscoveryLoopRankingReason(code).toLowerCase();
    for (const bad of DISCOVERY_LOOP_FORBIDDEN_COPY) assert.ok(!r.includes(bad));
  }
});

// ── freshness monotonic decay ───────────────────────────────────────────────
run("freshness decays monotonically with age", () => {
  const f0 = computeFreshnessScore(hoursAgo(0), nowMs);
  const f24 = computeFreshnessScore(hoursAgo(24), nowMs);
  const f48 = computeFreshnessScore(hoursAgo(48), nowMs);
  assert.ok(f0 > f24 && f24 > f48);
  assert.ok(Math.abs(f48 - 0.5) < 0.01); // 48h == half-life
  assert.equal(computeFreshnessScore(null, nowMs), 0);
});

// ── client cannot inject a score ────────────────────────────────────────────
run("a client-supplied score/factors field is ignored by the scorer", () => {
  const base = { targetType: "post", targetId: "1", createdAt: hoursAgo(1), facts: {}, moderationVisible: true };
  const clean = scoreDiscoveryLoopCandidate(base, { nowMs });
  const dirty = scoreDiscoveryLoopCandidate({ ...base, score: 9999, factors: { hacked: 9999 }, finalScore: 9999 }, { nowMs });
  assert.equal(clean.score, dirty.score, "injected score changed the result");
  assert.ok(!("hacked" in dirty.factors));
});

// ── featured/pinned boosts ──────────────────────────────────────────────────
run("pinned outranks featured outranks plain (owner controls dominate)", () => {
  const mk = (id, extra) => ({ targetType: "post", targetId: id, createdAt: hoursAgo(1), facts: {}, moderationVisible: true, ...extra });
  const plain = scoreDiscoveryLoopCandidate(mk("a", {}), { nowMs }).score;
  const feat = scoreDiscoveryLoopCandidate(mk("b", { featured: true }), { nowMs }).score;
  const pin = scoreDiscoveryLoopCandidate(mk("c", { pinned: true }), { nowMs }).score;
  assert.ok(pin > feat && feat > plain);
});

// ── target community stats ──────────────────────────────────────────────────
run("target positive stat lifts, negative stat lowers (saturating)", () => {
  const mk = (facts) => ({ targetType: "post", targetId: "x", createdAt: hoursAgo(1), facts, moderationVisible: true });
  const neutral = scoreDiscoveryLoopCandidate(mk({}), { nowMs }).score;
  const pos = scoreDiscoveryLoopCandidate(mk({ positiveScore: 10 }), { nowMs }).score;
  const neg = scoreDiscoveryLoopCandidate(mk({ negativeScore: 10 }), { nowMs }).score;
  assert.ok(pos > neutral && neg < neutral);
});

// ── viewer affinities ───────────────────────────────────────────────────────
run("viewer tag/prompt/media affinity lifts matching candidates", () => {
  const va = buildViewerAffinityContext({
    interest_tags: { film: 5, noir: 2 },
    media_type_weights: { photo: 4 },
    prompt_affinities: { weekly_prompt: 3 },
  });
  const ctx = { nowMs, viewerAffinity: va, hasViewerSignal: true };
  const base = { targetType: "post", targetId: "x", createdAt: hoursAgo(1), facts: {}, moderationVisible: true };
  const noMatch = scoreDiscoveryLoopCandidate(base, ctx).score;
  const tagMatch = scoreDiscoveryLoopCandidate({ ...base, tags: ["film"] }, ctx).score;
  const promptMatch = scoreDiscoveryLoopCandidate({ ...base, promptKey: "weekly_prompt" }, ctx).score;
  const mediaMatch = scoreDiscoveryLoopCandidate({ ...base, mediaType: "photo" }, ctx).score;
  assert.ok(tagMatch > noMatch && promptMatch > noMatch && mediaMatch > noMatch);
  const s = scoreDiscoveryLoopCandidate({ ...base, tags: ["film"] }, ctx);
  assert.equal(s.reasonCode, "signal");
});

// ── vector similarity positive/negative ─────────────────────────────────────
run("positive vector similarity lifts; negative similarity penalizes", () => {
  const base = { targetType: "post", targetId: "x", createdAt: hoursAgo(1), facts: {}, moderationVisible: true };
  const ctx = { nowMs };
  const plain = scoreDiscoveryLoopCandidate(base, ctx).score;
  const posSim = scoreDiscoveryLoopCandidate({ ...base, vectorPositiveSim: 0.9 }, ctx).score;
  const negSim = scoreDiscoveryLoopCandidate({ ...base, vectorNegativeSim: 0.9 }, ctx).score;
  assert.ok(posSim > plain, "positive vector sim should lift");
  assert.ok(negSim < plain, "negative vector sim should penalize");
  // below the noise floor contributes nothing
  const floorSim = scoreDiscoveryLoopCandidate({ ...base, vectorPositiveSim: DISCOVERY_LOOP_RANKING_TUNING.VECTOR_SIM_FLOOR - 0.01 }, ctx).score;
  assert.equal(floorSim, plain);
});

// ── moderation exclusion (cannot be boosted back) ───────────────────────────
run("removed/quarantined candidate is excluded even when pinned+featured", () => {
  const s = scoreDiscoveryLoopCandidate(
    { targetType: "post", targetId: "x", createdAt: hoursAgo(1), facts: {}, moderationVisible: false, pinned: true, featured: true },
    { nowMs }
  );
  assert.equal(s.excluded, true);
  assert.equal(s.excludeReason, "moderation");
  assert.equal(s.score, -Infinity);
});

// ── suppression exclusion (viewer-scoped) ───────────────────────────────────
run("suppressed-for-viewer candidate is excluded (default exclude mode)", () => {
  const s = scoreDiscoveryLoopCandidate(
    { targetType: "post", targetId: "x", createdAt: hoursAgo(1), facts: { suppressedForViewer: true }, moderationVisible: true, pinned: true },
    { nowMs }
  );
  assert.equal(s.excluded, true);
  assert.equal(s.excludeReason, "suppressed");
});

// ── exploration quota ───────────────────────────────────────────────────────
run("exploration reserves fresh low-signal items a share of the page", () => {
  // 8 high-signal older posts + 4 fresh low-signal posts; page of 5.
  const cands = [];
  for (let i = 0; i < 8; i++) cands.push({ targetType: "post", targetId: `hot${i}`, createdAt: hoursAgo(60 + i), facts: { positiveScore: 20 }, moderationVisible: true });
  for (let i = 0; i < 4; i++) cands.push({ targetType: "post", targetId: `new${i}`, createdAt: hoursAgo(1 + i), facts: {}, moderationVisible: true });
  const { ordered } = rankDiscoveryLoopCandidates(cands, { nowMs, limit: 5 });
  const freshInPage = ordered.filter((o) => String(o.targetId).startsWith("new")).length;
  assert.ok(freshInPage >= 1, `expected >=1 fresh item in page, got ${freshInPage}`);
  // exploration items carry the restrained "fresh" reason
  const explore = ordered.find((o) => o.exploration);
  if (explore) assert.equal(explore.reasonCode, "fresh");
});

// ── sparse fallback == transparent order ────────────────────────────────────
run("sparse data → transparent order (pinned>featured>freshness), fallback flagged", async () => {
  const candidates = [
    { targetId: "p1", createdAt: hoursAgo(10) },
    { targetId: "p2", createdAt: hoursAgo(1), featured: true },
    { targetId: "p3", createdAt: hoursAgo(2), pinned: true },
    { targetId: "p4", createdAt: hoursAgo(0.5) },
  ];
  const out = await getDiscoveryLoopRankedFeed(
    { verseId: 111, recipeKey: "discovery_loop", viewerSubaccountId: 5, candidates, nowMs, includeInternal: true },
    { signalModel: makeSignalModel({}), featureModel: makeFeatureModel({}), getModerationState: modAll() }
  );
  assert.equal(out.ok, true);
  assert.equal(out.fallback, true);
  assert.equal(out.ranked[0].targetId, "p3"); // pinned
  assert.equal(out.ranked[1].targetId, "p2"); // featured
  assert.equal(out.ranked[2].targetId, "p4"); // freshest of the rest
});

// ── cross-viewer isolation ──────────────────────────────────────────────────
run("one viewer's profile/suppression never affects another viewer's ranking", async () => {
  const profileA = {
    viewer_subaccount_id: 5,
    interest_tags: { film: 9 },
    suppression_summary: { targets: { "post:9": { kind: "hide" } }, count: 1 },
  };
  const signalModel = makeSignalModel({ profile: profileA });
  const featureModel = makeFeatureModel({});
  const candidates = [
    { targetId: "7", tags: ["film"], createdAt: hoursAgo(2) },
    { targetId: "9", tags: ["other"], createdAt: hoursAgo(1) },
  ];
  const deps = { signalModel, featureModel, getModerationState: modAll() };
  const aOut = await getDiscoveryLoopRankedFeed({ verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 5, candidates, nowMs, includeInternal: true }, deps);
  const bOut = await getDiscoveryLoopRankedFeed({ verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 6, candidates, nowMs, includeInternal: true }, deps);
  // A suppressed post 9 → excluded for A only
  assert.ok(!aOut.ranked.some((r) => r.targetId === "9"), "A should not see suppressed post 9");
  assert.ok(bOut.ranked.some((r) => r.targetId === "9"), "B (no profile) should still see post 9");
  // A has a film affinity; B does not → A's film post scores higher than B's
  const aFilm = aOut.ranked.find((r) => r.targetId === "7");
  const bFilm = bOut.ranked.find((r) => r.targetId === "7");
  assert.ok(aFilm.score > bFilm.score, "A's tag affinity should raise the film post vs B");
});

// ── cross-verse isolation ───────────────────────────────────────────────────
run("candidate stats/vectors only come from the queried verse+recipe scope", async () => {
  const scopes = [];
  const signalModel = {
    async getInterestProfile() { return { ok: true, profile: null }; },
    async listTargetSignalStatsForTargets(args) { scopes.push({ kind: "stats", verseId: args.verseId, recipeKey: args.recipeKey }); return { ok: true, statsByTarget: {} }; },
    async listRecentPositiveTargetIdsForViewer(args) { scopes.push({ kind: "recent", verseId: args.verseId, recipeKey: args.recipeKey }); return { ok: true, targetIds: [] }; },
  };
  const featureModel = {
    async listTargetFeatureVectorsByTargets(args) { scopes.push({ kind: "vec", verseId: args.verseId, recipeKey: args.recipeKey }); return { ok: true, features: [] }; },
  };
  await getDiscoveryLoopRankedFeed(
    { verseId: 42, recipeKey: "discovery_loop", viewerSubaccountId: 5, candidates: [{ targetId: "1", createdAt: hoursAgo(1) }], nowMs },
    { signalModel, featureModel, getModerationState: modAll() }
  );
  assert.ok(scopes.length >= 2);
  for (const s of scopes) { assert.equal(s.verseId, 42); assert.equal(s.recipeKey, "discovery_loop"); }
});

// ── real vector positive path through context builder ───────────────────────
run("context builder computes positive vector sim from viewer's recent positives", async () => {
  const signalModel = makeSignalModel({
    recentPositive: [{ viewer: 5, targetId: "ref", eventType: "save" }],
  });
  const featureModel = makeFeatureModel({
    vectors: { ref: vecLit(3), cand_close: vecLit(3), cand_far: vecLit(99) },
  });
  const { resolved } = await buildDiscoveryLoopRankingContext(
    { verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 5,
      candidates: [{ targetId: "cand_close", createdAt: hoursAgo(1) }, { targetId: "cand_far", createdAt: hoursAgo(1) }], nowMs },
    { signalModel, featureModel, getModerationState: modAll() }
  );
  const close = resolved.find((r) => r.targetId === "cand_close");
  const far = resolved.find((r) => r.targetId === "cand_far");
  assert.ok(close.vectorPositiveSim > 0.9, `close sim ${close.vectorPositiveSim}`);
  assert.ok(far.vectorPositiveSim < 0.1, `far sim ${far.vectorPositiveSim}`);
});

// ── safe shape leaks nothing ────────────────────────────────────────────────
run("safe result shape carries only targetType/targetId/reason (no score/vector/profile)", async () => {
  const out = await getDiscoveryLoopRankedFeed(
    { verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 5,
      candidates: [{ targetId: "1", tags: ["film"], createdAt: hoursAgo(1) }], nowMs },
    { signalModel: makeSignalModel({ profile: { viewer_subaccount_id: 5, interest_tags: { film: 5 } } }), featureModel: makeFeatureModel({}), getModerationState: modAll() }
  );
  for (const item of out.ranked) {
    assert.deepEqual(Object.keys(item).sort(), ["reason", "targetId", "targetType"]);
    assert.ok(typeof item.reason === "string");
  }
  const json = JSON.stringify(out);
  assert.ok(!/embedding|vector|score|profile|affinit/i.test(json), "safe output leaked internal field");
});

// ── store-absent degradation ────────────────────────────────────────────────
run("signal + feature store absent → still ranks (transparent), no throw", async () => {
  const out = await getDiscoveryLoopRankedFeed(
    { verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 5,
      candidates: [{ targetId: "1", createdAt: hoursAgo(1), pinned: true }, { targetId: "2", createdAt: hoursAgo(2) }], nowMs },
    { signalModel: makeSignalModel({ absent: true }), featureModel: makeFeatureModel({ absent: true }), getModerationState: modAll() }
  );
  assert.equal(out.ok, true);
  assert.equal(out.ranked[0].targetId, "1"); // pinned still wins
});

// ── unsupported recipe + flag guard ─────────────────────────────────────────
run("non-discovery recipe returns disabled; flag guard respected", async () => {
  const deps = { signalModel: makeSignalModel({}), featureModel: makeFeatureModel({}), getModerationState: modAll() };
  const bad = await getDiscoveryLoopRankedFeed({ verseId: 1, recipeKey: "reader", viewerSubaccountId: 5, candidates: [], nowMs }, deps);
  assert.equal(bad.enabled, false);
  assert.equal(bad.reason, "unsupported_recipe");
  const gated = await getDiscoveryLoopRankedFeed({ verseId: 1, recipeKey: "discovery_loop", viewerSubaccountId: 5, candidates: [{ targetId: "1", createdAt: hoursAgo(1) }], nowMs, respectFlag: true }, deps);
  if (!isDiscoveryLoopRankingEnabled()) { assert.equal(gated.enabled, false); assert.equal(gated.reason, "ranking_disabled"); }
});

process.on("exit", () => {
  if (process.exitCode) console.error(`\nDiscovery Loop ranking contract: FAILED`);
  else console.log(`\nDiscovery Loop ranking contract: ${passed} checks passed`);
});
