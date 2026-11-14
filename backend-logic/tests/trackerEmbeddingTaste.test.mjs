/**
 * Release 2.2.17 (owner item 12): the Aesthetic tracker's core never formed.
 *
 * Proved on real-shaped data: tests/fixtures/tracker-embedding-similarities-2217.json holds the cosine similarities
 * of simulated members' taste embeddings (EMAs of production Pexels seed-image embeddings, drawn by aesthetic) to the
 * live canonical aesthetics. The REAL engine (deriveIdentity, layerReadiness) decides; only the taste vector differs.
 *
 *   before (normalised raw similarities): no member forms a core, focused or not;
 *   after (sharpened, trackerEmbeddingTaste.js): a focused taste forms, a scattered one doesn't.
 *
 * Run: npx vitest run tests/trackerEmbeddingTaste.test.mjs
 */
import fs from "node:fs";
import { describe, expect, test } from "vitest";
import { embSimilaritiesToTasteVec, EMBEDDING_TASTE_DEFAULTS } from "../verseArch/trackerEmbeddingTaste.js";
import { deriveIdentity, layerReadiness } from "../verseArch/aestheticTrackerEngine.js";
import { TRACKER_CONFIG } from "../verseArch/aestheticTrackerConfig.js";

const fixture = JSON.parse(fs.readFileSync(new URL("./fixtures/tracker-embedding-similarities-2217.json", import.meta.url), "utf8"));
const aesthetics = fixture.canonicals.map((id) => ({ id, label: id }));
const similarities = (member) => fixture.canonicals.map((slug, i) => ({ slug, sim: member.sims[i] }));
// The vector before 2.2.17 (verseService.embClassificationToTasteVec as it was).
function before(all) {
  const vec = {}; let sum = 0;
  for (const e of all) { vec[e.slug] = Math.max(0, e.sim); sum += vec[e.slug]; }
  for (const k of Object.keys(vec)) vec[k] /= sum;
  return vec;
}
const after = (all) => embSimilaritiesToTasteVec(all, TRACKER_CONFIG.v2.embedding);
// Release 2.2.18a: the core also needs time (8 active hours over 3 days) and 150 interactions; these tests are about the
// vector's shape and confidence, so every member here has enough of both.
const N = TRACKER_CONFIG.v2.core.minReadyInteractions;
const TIME = { activeHours: TRACKER_CONFIG.v2.core.minReadyActiveHours, activeDays: TRACKER_CONFIG.v2.core.minReadyActiveDays };
function outcome(kind, toVec) {
  const members = fixture.members[kind];
  const ids = members.map((m) => deriveIdentity({ tasteVec: toVec(similarities(m)), aesthetics, interactionCount: N, evidence: TIME }));
  return {
    ready: ids.filter((id) => id.status === "ready").length / members.length,
    leaderIsTheirs: ids.filter((id, i) => id.primaryAestheticId === members[i].target).length / members.length,
    medianConfidence: ids.map((id) => id.confidence).sort((a, b) => a - b)[Math.floor(ids.length / 2)],
  };
}

describe("real-shaped data: a focused taste forms, a scattered one doesn't", () => {
  test("before 2.2.17 no member formed a core, whatever its taste", () => {
    for (const kind of Object.keys(fixture.members)) expect(outcome(kind, before).ready, kind).toBe(0);
    expect(outcome("focused", before).medianConfidence).toBeLessThan(0.34);
  });
  test("after: a focused member forms (most of the time), with its own aesthetic as the core", () => {
    const focused = outcome("focused", after);
    expect(focused.ready).toBeGreaterThanOrEqual(0.8);
    expect(focused.leaderIsTheirs).toBeGreaterThanOrEqual(0.95);
  });
  test("after: a scattered member stays forming; two aesthetics and a loose focus sit in between", () => {
    const scattered = outcome("scattered", after), two = outcome("two", after), loose = outcome("loose", after), focused = outcome("focused", after);
    expect(scattered.ready).toBeLessThanOrEqual(0.15);
    for (const middle of [two, loose]) {
      expect(middle.ready).toBeGreaterThan(scattered.ready);
      expect(middle.ready).toBeLessThan(focused.ready);
    }
  });
  test("the leader never changes (only the shape does)", () => {
    for (const kind of Object.keys(fixture.members)) for (const m of fixture.members[kind]) {
      const all = similarities(m);
      const lead = [...all].sort((a, b) => b.sim - a.sim)[0].slug;
      const vec = after(all);
      expect(Object.entries(vec).sort((a, b) => b[1] - a[1])[0][0]).toBe(lead);
    }
  });
});

describe("the sharpened vector", () => {
  test("shares sum to 1, at most topK keys, defaults match the config", () => {
    expect(TRACKER_CONFIG.v2.embedding).toEqual({ temperature: EMBEDDING_TASTE_DEFAULTS.temperature, topK: EMBEDDING_TASTE_DEFAULTS.topK });
    const vec = after(similarities(fixture.members.focused[0]));
    expect(Object.keys(vec).length).toBeLessThanOrEqual(EMBEDDING_TASTE_DEFAULTS.topK);
    expect(Object.values(vec).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 9);
  });
  test("no input, junk, or a perfectly flat input: no taste vector (the keyword vector is used instead)", () => {
    expect(embSimilaritiesToTasteVec([])).toEqual({});
    expect(embSimilaritiesToTasteVec(null)).toEqual({});
    expect(embSimilaritiesToTasteVec([{ slug: "a", sim: 0.2 }, { slug: "b", sim: 0.2 }])).toEqual({});
    expect(embSimilaritiesToTasteVec([{ slug: "a", sim: "x" }, { slug: "", sim: 1 }])).toEqual({});
    expect(embSimilaritiesToTasteVec([{ slug: "a", sim: 0.3 }])).toEqual({ a: 1 });
  });
});

describe("layers.core.readiness (the client reads it while the core forms)", () => {
  test("forming: have/need for the requirements (2.2.18a: and the time), the reason, and progress < 1", () => {
    const evidence = { activeHours: 2, activeDays: 1 };
    const id = deriveIdentity({ tasteVec: before(similarities(fixture.members.focused[0])), aesthetics, interactionCount: 9, evidence });
    const r = layerReadiness(id, 9, undefined, evidence);
    expect(r).toMatchObject({ interactions: { have: 9, need: N }, tasteKeys: { need: 2 }, confidence: { need: 0.34 },
      activeHours: { have: 2, need: 8 }, activeDays: { have: 1, need: 3 }, reason: "not_enough_interactions" });
    expect(r.progress).toBeLessThan(1);
    expect(r.progress).toBeCloseTo(Math.min(9 / N, r.confidence.have / 0.34, 2 / 8, 1 / 3), 3);
  });
  test("ready: progress 1, no reason", () => {
    const member = fixture.members.focused.find((m) => deriveIdentity({ tasteVec: after(similarities(m)), aesthetics, interactionCount: N, evidence: TIME }).status === "ready");
    const id = deriveIdentity({ tasteVec: after(similarities(member)), aesthetics, interactionCount: N, evidence: TIME });
    expect(layerReadiness(id, N, undefined, TIME)).toMatchObject({ reason: null, progress: 1, interactions: { have: N, need: N } });
  });
  test("2.2.18a: enough interactions and confidence, but not enough time, is still forming (not_enough_time)", () => {
    const member = fixture.members.focused.find((m) => deriveIdentity({ tasteVec: after(similarities(m)), aesthetics, interactionCount: N, evidence: TIME }).status === "ready");
    const id = deriveIdentity({ tasteVec: after(similarities(member)), aesthetics, interactionCount: N * 4, evidence: { activeHours: 7, activeDays: 9 } });
    expect(id).toMatchObject({ status: "forming", formingReason: "not_enough_time" });
    expect(deriveIdentity({ tasteVec: after(similarities(member)), aesthetics, interactionCount: N * 4, evidence: { activeHours: 30, activeDays: 2 } }).formingReason).toBe("not_enough_time");
  });
});
