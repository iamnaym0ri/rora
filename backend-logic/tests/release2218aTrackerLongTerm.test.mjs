/**
 * Release 2.2.18a (owner, 14 Nov 2026): the core is a long-term signal; lately is what you're into now.
 *   "a core should take time to form, maybe even hours of hours of data analysis ... then it can drift over a long time
 *    where it can switch to drift and then showcase something new ... lately is the exact opposite."
 *
 * REAL: trackerCoreLongTerm.js (the long-term state), the engine (buildTrackerSnapshot: readiness with time, the
 * hysteresis), trackerUpdateNotice, embSimilaritiesToTasteVec. The sequences are deterministic and synthetic: 20
 * aesthetic directions in 512 dimensions and posts around them (cosine about 0.35, like CLIP image-to-seed
 * similarities), the production event mix (96% views), one 45-minute session a day with an interaction every 90 s, a
 * recompute every 3 interactions, and the lately layer as verseService computes it (4 days, 12-hour half-life).
 * The release kit's tracker-sim2.mjs measures the same on production seed-image embeddings (evidence in the report).
 *
 * Run: npx vitest run tests/release2218aTrackerLongTerm.test.mjs
 */
import { describe, expect, test } from "vitest";
import { TRACKER_CONFIG } from "../verseArch/aestheticTrackerConfig.js";
import { buildTrackerSnapshot } from "../verseArch/aestheticTrackerEngine.js";
import { trackerUpdateNotice } from "../verseArch/services/trackerUpdateNotice.js";
import { embSimilaritiesToTasteVec } from "../verseArch/trackerEmbeddingTaste.js";
import {
  advanceCoreLongTerm, coreEvidence, decodeVector, encodeVector, publicTrackerSnapshot, readCoreLongTerm,
} from "../verseArch/trackerCoreLongTerm.js";

const DIM = 512;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = (r) => Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r());
const norm = (v) => { const n = Math.sqrt(v.reduce((a, x) => a + x * x, 0)) || 1; return v.map((x) => x / n); };
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const world = (() => {
  const r = rng(2218);
  const dirs = Array.from({ length: 20 }, () => norm(Array.from({ length: DIM }, () => gauss(r))));
  return { r, dirs, slugs: dirs.map((_, i) => `a${i}`) };
})();
const post = (r, k) => norm(world.dirs[k].map((x) => x + gauss(r) * 0.118));
const tasteVecOf = (emb) => embSimilaritiesToTasteVec(world.dirs.map((d, i) => ({ slug: world.slugs[i], sim: dot(emb, d) })), TRACKER_CONFIG.v2.embedding);
const MIX = [["view", 0.96], ["open", 0.034], ["like", 0.004], ["comment", 0.001], ["save", 0.001]];

/** One member, day by day; `pick(day, r)` names the aesthetic index of a wanted post, or null for any other. */
function live({ days, pick, seed = 1 }) {
  const r = rng(seed);
  const t0 = Date.parse("2026-11-01T18:00:00Z");
  const embs = new Map(); const recent = [];
  let state = null, previous = null, id = 0;
  const out = { formed: null, notices: [], days: [] };
  const hours = new Set();
  for (let d = 0; d < days; d++) {
    for (let e = 0; e < 30; e++) {
      const at = t0 + d * 86_400_000 + e * 90_000;
      const want = pick(d, r);
      const k = want ?? Math.floor(r() * 20);
      const x = r(); let acc = 0, type = "view";
      for (const [t, w] of MIX) { acc += w; if (x < acc) { type = t; break; } }
      id += 1;
      const event = { id, post_id: id, event_type: type, created_at: new Date(at).toISOString() };
      embs.set(id, post(r, k)); recent.push(event); hours.add(Math.floor(at / 3_600_000));
      if (id % 3) continue;
      const nowIso = event.created_at;
      const adv = advanceCoreLongTerm({ previous: state, events: recent.slice(-9), embOf: (ev) => embs.get(ev.id), nowIso });
      state = adv.state;
      const lately = new Array(DIM).fill(0); let latelyN = 0;
      for (const ev of recent) {
        const ageH = (at - Date.parse(ev.created_at)) / 3_600_000;
        if (ageH < 0 || ageH > TRACKER_CONFIG.v2.time.shortWindowDays * 24) continue;
        const w = (TRACKER_CONFIG.v2.events[ev.event_type] ?? 0.08) * Math.exp(-ageH * Math.LN2 / TRACKER_CONFIG.v2.lately.recencyHalfLifeHours);
        const v = embs.get(ev.id);
        for (let i = 0; i < DIM; i++) lately[i] += w * v[i];
        latelyN += 1;
      }
      const evidence = coreEvidence(state);
      const next = buildTrackerSnapshot({ verseType: "aesthetics", tasteVec: adv.emb ? tasteVecOf(adv.emb) : {}, latelyTasteVec: tasteVecOf(norm(lately)),
        interactionCount: evidence.interactions, coreInteractionCount: evidence.interactions, latelyInteractionCount: latelyN,
        aesthetics: [], previousSnapshot: previous, nowIso, coreLongTerm: state, coreEvidence: evidence });
      const notice = trackerUpdateNotice({ previous, next, engineWidget: next.widget });
      if (notice) out.notices.push({ day: d, ...notice });
      if (!out.formed && next.layers.core.status === "ready") out.formed = { day: d, activeHours: evidence.activeHours, activeDays: evidence.activeDays, interactions: evidence.interactions, sessionHours: hours.size };
      previous = next;
    }
    out.days.push({ core: previous.layers.core.status === "ready" ? previous.layers.core.identity.primaryAestheticId : null, lately: previous.layers.lately.identity.primaryAestheticId });
  }
  out.last = previous;
  return out;
}
const A = 3, B = 11;

describe("the long-term state", () => {
  test("advances only with interactions it has not seen, counts active hours and days, and round-trips", () => {
    const e = (id, at, type = "like") => ({ id, post_id: id, event_type: type, created_at: at });
    const v = norm(Array.from({ length: DIM }, (_, i) => (i === 0 ? 1 : 0)));
    const embOf = () => v;
    const one = advanceCoreLongTerm({ events: [e(1, "2026-11-01T10:00:00.000Z"), e(2, "2026-11-01T10:30:00.000Z"), e(3, "2026-11-01T12:05:00.000Z")], embOf, nowIso: "2026-11-01T12:10:00.000Z" });
    expect(one.state).toMatchObject({ v: 1, events: 3, activeHours: 2, activeDays: 1, watermark: "2026-11-01T12:05:00.000Z", watermarkId: 3 });
    expect(one.emb[0]).toBeCloseTo(1, 6);
    const again = advanceCoreLongTerm({ previous: one.state, events: [e(2, "2026-11-01T10:30:00.000Z"), e(3, "2026-11-01T12:05:00.000Z"), e(4, "2026-11-02T09:00:00.000Z")], embOf, nowIso: "2026-11-02T09:01:00.000Z" });
    expect(again.state).toMatchObject({ events: 4, activeHours: 3, activeDays: 2 });
    expect(decodeVector(encodeVector(Array.from({ length: DIM }, (_, i) => i / 1000)))[511]).toBeCloseTo(0.511, 5);
    expect(readCoreLongTerm({ ...one.state, sum: "broken" })).toBeNull();
  });

  test("the evidence halves every 21 days (a long memory, not the last few interactions)", () => {
    const v = norm(Array.from({ length: DIM }, (_, i) => (i === 1 ? 1 : 0)));
    const first = advanceCoreLongTerm({ events: [{ id: 1, post_id: 1, event_type: "like", created_at: "2026-11-01T00:00:00.000Z" }], embOf: () => v, nowIso: "2026-11-01T00:00:00.000Z" });
    const later = advanceCoreLongTerm({ previous: first.state, events: [], embOf: () => v, nowIso: "2026-11-22T00:00:00.000Z" });
    expect(later.state.weight / first.state.weight).toBeCloseTo(0.5, 4);
    expect(later.emb[1]).toBeCloseTo(1, 5);
  });

  test("a taste reset starts it again from the reset; the served snapshot carries no sum", () => {
    const v = norm(Array.from({ length: DIM }, () => 1));
    const s = advanceCoreLongTerm({ events: [{ id: 1, post_id: 1, event_type: "view", created_at: "2026-11-01T00:00:00.000Z" }], embOf: () => v, nowIso: "2026-11-01T00:01:00.000Z" }).state;
    const reset = advanceCoreLongTerm({ previous: s, events: [{ id: 2, post_id: 2, event_type: "view", created_at: "2026-11-03T00:00:00.000Z" }], embOf: () => v, nowIso: "2026-11-03T00:01:00.000Z", resetAt: "2026-11-02T00:00:00.000Z" }).state;
    expect(reset).toMatchObject({ events: 1, firstAt: "2026-11-03T00:00:00.000Z" });
    const served = publicTrackerSnapshot({ layers: { core: { status: "forming", longTerm: reset } } });
    expect(served.layers.core.longTerm.sum).toBeUndefined();
    expect(served.layers.core.longTerm).toMatchObject({ events: 1, activeHours: 1, activeDays: 1 });
  });
});

describe("the core takes hours of data to form", () => {
  test("a focused member forms after at least 8 active hours over at least 3 days, and not before", () => {
    const run = live({ days: 14, pick: (d, r) => (r() < 0.85 ? A : null) });
    expect(run.formed).not.toBeNull();
    expect(run.formed.activeHours).toBeGreaterThanOrEqual(TRACKER_CONFIG.v2.core.minReadyActiveHours);
    expect(run.formed.activeDays).toBeGreaterThanOrEqual(TRACKER_CONFIG.v2.core.minReadyActiveDays);
    expect(run.formed.interactions).toBeGreaterThanOrEqual(TRACKER_CONFIG.v2.core.minReadyInteractions);
    expect(run.formed.day).toBeGreaterThanOrEqual(4); // one 45-minute session a day: no core in the first days
    for (const day of run.days.slice(0, run.formed.day)) expect(day.core).toBeNull();
    expect(run.last.layers.core.identity.primaryAestheticId).toBe(`a${A}`);
    expect(run.notices.filter((n) => n.eventType === "core_formed")).toHaveLength(1);
    expect(run.notices.filter((n) => n.eventType === "core_changed")).toHaveLength(0);
  });
  test("while forming, readiness says why: not enough time", () => {
    const run = live({ days: 2, pick: (d, r) => (r() < 0.85 ? A : null) });
    expect(run.last.layers.core.status).toBe("forming");
    expect(run.last.layers.core.readiness).toMatchObject({ activeHours: { need: 8 }, activeDays: { need: 3 } });
    expect(["not_enough_interactions", "not_enough_time"]).toContain(run.last.layers.core.readiness.reason);
  });
});

describe("it drifts over a long time; lately follows what you're into now", () => {
  test("a real change of taste: drift shows first, and the core changes once, more than a week later", () => {
    const run = live({ days: 45, pick: (d, r) => (r() < 0.85 ? (d < 10 ? A : B) : null) });
    const changes = run.notices.filter((n) => n.eventType === "core_changed");
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({ previousAestheticId: `a${A}`, aestheticId: `a${B}` });
    expect(changes[0].day - 10).toBeGreaterThanOrEqual(7);
    const drift = run.notices.find((n) => n.eventType === "core_evolving" && n.day >= 10);
    expect(drift).toBeTruthy();
    expect(drift.day).toBeLessThan(changes[0].day);
    // Lately had moved on the first day of the new taste.
    expect(run.days[10].lately).toBe(`a${B}`);
  });
  test("one evening of something else: lately follows it that evening and comes back; the core never moves", () => {
    const run = live({ days: 16, pick: (d, r) => (r() < 0.85 ? (d === 12 ? B : A) : null) });
    expect(run.days[12].lately).toBe(`a${B}`);
    expect(run.days[14].lately).toBe(`a${A}`);
    expect(run.days.slice(run.formed.day).every((day) => day.core === `a${A}`)).toBe(true);
    expect(run.notices.filter((n) => n.eventType === "core_changed")).toHaveLength(0);
  });
});
