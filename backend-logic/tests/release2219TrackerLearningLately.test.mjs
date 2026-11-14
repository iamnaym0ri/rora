/**
 * Release 2.2.19:
 *   U1  a persona whose account may not learn: the database's learning guard drops its tracker write without an error,
 *       and the refresh used to answer 500 ("Tracker snapshot superseded but unavailable") forever while GET served a
 *       months-old legacy copy as stale. Now the tracker reads the account's learning gate first: paused, unpersisted,
 *       200; a persona with only the legacy copy recomputes at once (into the table when it may learn).
 *   4   "Lately" reads the posts' own top aesthetics (computeLatelyTopVote), its posts lead with that aesthetic
 *       (selectLatelyRecentPosts), and its sentence names an aesthetic only when a shown post has it.
 * REAL: verseService (handlers, compute, helpers). Fakes: verseModel reads/writes, the database.
 * Run: npx vitest run tests/release2219TrackerLearningLately.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
const h = vi.hoisted(() => ({ rows: new Map(), calls: [], learning: [true], revision: 0, events: 3, legacy: true }));
const { EVENTS_FROM, UNIT_EMB } = vi.hoisted(() => ({ EVENTS_FROM: Date.now() - 3_600_000, UNIT_EMB: `[${Array.from({ length: 512 }, (_, i) => (i === 0 ? 1 : 0)).join(",")}]` }));
vi.mock("../shared/db.js", () => ({ supabase: { from: () => { throw new Error("unexpected database IO"); }, rpc: () => { throw new Error("unexpected rpc"); } } }));
vi.mock("../verseArch/verseModel.js", async (original) => ({ ...(await original()),
  getActiveCanonicalAesthetics: async () => [],
  fetchSubAccountUser: async (userId, type) => ({ id: Number(userId) + 100, user_id: userId, versetype: type,
    acc_settings: h.legacy ? { aesthetic_tracker: { status: "forming", marker: "legacy-2026-03-12", computedAt: "2026-03-12T00:00:00.000Z", timelines: { timezone: "UTC" } } } : {} }),
  getVerseSettingsForSubAccId: async () => ({}),
  accountLearningAllowed: async () => { h.calls.push(["gate"]); return h.learning.length > 1 ? h.learning.shift() : h.learning[0]; },
  readTrackerSnapshot: async (args) => { h.calls.push(["read"]); return h.rows.get(args.subaccountId) || null; },
  writeTrackerSnapshot: async (args) => {
    h.calls.push(["write"]);
    if (h.dropWrites) return null; // the database's learning guard: no row, no error
    const old = h.rows.get(args.subaccountId);
    if ((old?.revision ?? null) !== args.expectedRevision) return null;
    const revision = ++h.revision;
    h.rows.set(args.subaccountId, { revision, payload: structuredClone(args.payload) });
    return { out_revision: revision };
  },
  getFeedUserProfile: async () => ({ taste_vec: {} }), countFeedEventsForSubAcc: async () => h.events,
  listFeedUserProfilesByVerse: async () => [],
  listRecentFeedEventsForSubAcc: async () => Array.from({ length: h.events }, (_, i) => ({ id: i + 1, post_id: i + 1, event_type: "view",
    created_at: new Date(EVENTS_FROM + i * 60_000).toISOString() })).reverse(),
  getFeedPostFeatures: async (ids) => ids.map((id) => ({ post_id: id, img_emb: UNIT_EMB })),
  insertTrackerTripwire: async () => {},
}));
const service = await import("../verseArch/verseService.js");
const call = async (name, { user = 7, body = {}, query = {} } = {}) => {
  const res = { statusCode: 200, body: null, status(n) { this.statusCode = n; return this; }, json(x) { this.body = x; return this; }, setHeader() {} };
  await service[name]({ user: { id: user }, params: {}, query: { verseType: "aesthetics", ...query }, body: { verseType: "aesthetics", ...body }, headers: {} }, res);
  return res;
};
const writes = () => h.calls.filter(([k]) => k === "write").length;
beforeEach(() => Object.assign(h, { rows: new Map(), calls: [], learning: [true], revision: 0, events: 3, legacy: true, dropWrites: false }));

describe("U1: an account that may not learn", () => {
  test("GET answers its paused snapshot now (200, not stale), writes nothing, and never serves the legacy copy", async () => {
    h.learning = [false];
    const res = await call("getAestheticTracker");
    expect(res.statusCode).toBe(200);
    expect(res.body.source).toBe("learning_off");
    expect(res.body.stale).toBe(false);
    expect(res.body.tracker.snapshot.status).toBe("paused");
    expect(res.body.tracker.snapshot.marker).toBeUndefined();
    expect(writes()).toBe(0);
  });

  test("with learning off, nothing is suggested from the learned taste: the detailed read locks people and recommendations", async () => {
    h.learning = [false];
    const res = await call("getAestheticTracker", { query: { detail: "1" } });
    expect(res.statusCode).toBe(200);
    expect(res.body.tracker.details.learningOff).toBe(true);
    expect(res.body.tracker.details.sectionAvailability.recommendations).toMatchObject({ available: false, lockedReason: expect.stringMatching(/Learning is off/) });
    expect(res.body.tracker.details.sectionAvailability.people.available).toBe(false);
    expect(res.body.tracker.details.sectionAvailability.yourAesthetic.available).toBe(true);
  });

  test("the refresh endpoint answers 200 with the paused snapshot (it answered 500)", async () => {
    h.learning = [false];
    const res = await call("refreshAestheticTracker");
    expect(res.statusCode).toBe(200);
    expect(res.body.tracker.snapshot.status).toBe("paused");
    expect(writes()).toBe(0);
  });

  test("a first write the guard drops (learning turned off between the check and the write) is served paused, not thrown", async () => {
    h.learning = [true, false];
    h.dropWrites = true;
    const res = await call("refreshAestheticTracker");
    expect(res.statusCode).toBe(200);
    expect(res.body.tracker.snapshot.status).toBe("paused");
    expect(writes()).toBe(1);
  });

  test("a dropped write while the account may learn is still an error (a real anomaly is not hidden)", async () => {
    h.dropWrites = true;
    const res = await call("refreshAestheticTracker");
    expect(res.statusCode).toBe(500);
  });
});

describe("U1: a persona with only the legacy copy", () => {
  test("recomputes at once into the table (fresh, not stale), when it may learn", async () => {
    const res = await call("getAestheticTracker");
    expect(res.statusCode).toBe(200);
    expect(res.body.stale).toBe(false);
    expect(res.body.tracker.snapshot.marker).toBeUndefined();
    expect(writes()).toBe(1);
    expect(h.rows.get(107)?.revision).toBe(1);
    // ...and the next read serves the row.
    const again = await call("getAestheticTracker");
    expect(again.body.tracker.snapshot.revision).toBe(1);
    expect(writes()).toBe(1);
  });
});

describe("item 4: Lately as the posts read", () => {
  const seed = (dim) => `[${Array.from({ length: 512 }, (_, i) => (i === dim ? 1 : 0)).join(",")}]`;
  const canonicals = [{ id: "goth", seed_emb: seed(0) }, { id: "boho", seed_emb: seed(1) }, { id: "scene", seed_emb: seed(2) }];
  const at = (minutesAgo) => new Date(Date.now() - minutesAgo * 60_000).toISOString();
  test("each post counts for its own label (else its nearest canonical), decayed; the mean no longer decides", () => {
    const features = new Map([
      ["1", { top_aesthetic: "goth", img_emb: seed(0) }], ["2", { top_aesthetic: "goth", img_emb: seed(0) }], ["3", { top_aesthetic: "goth", img_emb: seed(0) }],
      ["4", { top_aesthetic: null, img_emb: seed(1) }], ["5", { top_aesthetic: null, img_emb: seed(2) }],
    ]);
    const events = [1, 2, 3, 4, 5].map((id, i) => ({ post_id: id, event_type: "view", created_at: at(10 + i) }));
    const vote = service.computeLatelyTopVote(events, features, canonicals, 4, 12);
    expect(Object.keys(vote.tasteVec)[0]).toBe("goth");
    expect(vote.tasteVec.goth).toBeGreaterThan(0.55);
    expect(vote.tasteVec.boho).toBeGreaterThan(0);
    expect(vote.eventsUsed).toBe(5);
    expect(vote.top3[0].slug).toBe("goth");
    // A hide subtracts; an old event decays; nothing outside the window counts.
    const later = service.computeLatelyTopVote([...events, { post_id: 1, event_type: "hide", created_at: at(1) }, { post_id: 4, event_type: "like", created_at: at(60 * 24 * 9) }], features, canonicals, 4, 12);
    expect(later.tasteVec.goth).toBeLessThan(vote.tasteVec.goth);
    expect(later.eventsUsed).toBe(6);
  });

  test("labelled posts count even when no canonical embeddings are loaded", () => {
    const vote = service.computeLatelyTopVote([{ post_id: 1, event_type: "like", created_at: at(5) }], new Map([["1", { top_aesthetic: "scene" }]]), [], 4, 12);
    expect(vote.tasteVec).toEqual({ scene: 1 });
  });

  test("Lately's posts lead with its aesthetic, then its blend, topped up by rank only when too few", () => {
    const items = [
      { postId: 1, topAestheticId: "boho" }, { postId: 2, topAestheticId: "goth" }, { postId: 3, topAestheticId: "scene" },
      { postId: 4, topAestheticId: "goth" }, { postId: 5, topAestheticId: "vaporwave" },
    ];
    const lately = { primaryAestheticId: "goth", label: "Goth", blend: [{ id: "goth" }, { id: "scene" }] };
    expect(service.selectLatelyRecentPosts(items, lately, 4).map((x) => x.postId)).toEqual([2, 4, 3, 1]);
    expect(service.selectLatelyRecentPosts(items, lately, 2).map((x) => x.postId)).toEqual([2, 4]);
  });

  test("the sentence names an aesthetic only when a shown post has it", () => {
    const lately = { primaryAestheticId: "goth", label: "Goth" };
    expect(service.buildLatelyInsight({ latelyIdentity: lately, relationship: {}, latelyPosts: [{ topAestheticId: "boho" }] }))
      .toBe("These are the posts closest to what you've been into lately.");
    expect(service.buildLatelyInsight({ latelyIdentity: lately, relationship: {}, latelyPosts: [{ topAestheticId: "goth" }] })).toMatch(/Goth/);
    expect(service.buildLatelyInsight({ latelyIdentity: lately, relationship: { state: "aligned" }, latelyPosts: [{ topAestheticId: "boho" }] })).not.toMatch(/Goth/);
    expect(service.buildLatelyInsight({ latelyIdentity: lately, relationship: { driftTargetLabel: "Boho" }, latelyPosts: [{ topAestheticId: "goth" }] })).not.toMatch(/drifting toward Boho/);
  });
});
