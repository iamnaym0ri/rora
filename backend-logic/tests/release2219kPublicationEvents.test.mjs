/**
 * Release 2.2.19k (owner brief H2, client contract S5): "add a automatic reload whenever posts are done getting
 * screened". The API side of the two realtime events, without a database:
 *   - which surface a post is on, and whether a member who is not the owner would list it;
 *   - the drainer (roraArch/services/postPublicationEvents.js): claim → read the posts → emit → mark emitted, one
 *     announcement per post per batch (its latest transition), the Verse doorbell only for a post now published
 *     that members may see, a deleted post skipped, every claimed row completed;
 *   - the same drain through the REAL emitters and hub: the poster's own topic and the Verse's topic, exact payloads;
 *   - the loop never throws: a schema without migration 63 backs off with one warning, a failure retries, retention
 *     runs on its own clock and its failure never stops the drain, the kill switch makes it inert;
 *   - topic authority: `posts.publication` is the caller's own; `verse.feed:<id>` admits the owner and active members
 *     of an active Verse (the chat chokepoint's Verse-level test), refuses everyone else, and reports an outage as
 *     `unavailable`, not as a refusal.
 * The trigger, the claim under concurrency and retention are proven on PostgreSQL 17 in
 * tests/release2219kPublicationEvents.pgproof.mjs.
 * Run: npx vitest run tests/release2219kPublicationEvents.test.mjs
 */
import { afterEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";
process.env.SESSION_SECRET ||= "release-2219k-test";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;

vi.mock("../shared/db.js", () => ({ supabase: { from() { throw new Error("unexpected database IO"); }, rpc() { throw new Error("unexpected database IO"); } } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
// The Verse model, as the verse.feed authorizer reads it (fetchVerseById / fetchActiveMembership).
const verseRows = new Map();
const memberships = new Map();
const modelFailure = { error: null };
vi.mock("../verseArch/verseModel.js", () => ({
  async fetchVerseById(verseId) {
    if (modelFailure.error) throw modelFailure.error;
    return verseRows.get(Number(verseId)) || null;
  },
  async fetchActiveMembership(verseId, userId) {
    if (modelFailure.error) throw modelFailure.error;
    const row = memberships.get(`${Number(verseId)}:${Number(userId)}`);
    return row && row.status === "active" ? row : null;
  },
}));

const drainer = await import("../roraArch/services/postPublicationEvents.js");
const { postSurface, visibleToMembers, publicationEventsFor, drainPublicationEvents, startPostPublicationEvents, PUBLICATION_EVENTS_RPC } = drainer;
const hub = await import("../realtimeArch/realtimeHub.js");
const { authorizeTopic } = await import("../realtimeArch/realtimeTopics.js");
const { FRAME, EVENT, SUB_ERROR } = await import("../realtimeArch/realtimeContract.js");

const VERSE = 214, POSTER = 28, MEMBER = 30, OWNER = 54;
const showcase = (over = {}) => ({ id: 9001, user_id: POSTER, verse_id: String(VERSE), verse_type: "showcase", visibility: "public",
  metadata: { showcase: { kind: "work", title: "[test] work" } }, ...over });
const reader = (over = {}, readerOver = {}) => ({ id: 9002, user_id: POSTER, verse_id: String(VERSE), verse_type: "reader", visibility: "public",
  metadata: { reader: { kind: "work", title: "[test] reader", ...readerOver } }, ...over });
const versePost = (over = {}) => ({ id: 9003, user_id: POSTER, verse_id: String(VERSE), verse_type: "aesthetic", visibility: "public", metadata: {}, ...over });
const mainPost = (over = {}) => ({ id: 9004, user_id: POSTER, verse_id: null, verse_type: null, visibility: "public", metadata: null, ...over });
const outboxRow = (id, postId, state, previous = state === "published" ? "held" : "published") =>
  ({ id, post_id: postId, state, previous_state: previous, attempts: 1, lease_owner: "owner", emitted_at: null });

/** A PostgREST double: rpc by name, and `from("rora_posts").select().in("id", ids)`. Records every call. */
function fakeDb({ claims = [[]], posts = [], failClaim = null, failPosts = null, failComplete = null, failPrune = null, pruned = 0 } = {}) {
  const calls = [];
  const queue = [...claims];
  return {
    calls,
    from(table) {
      const call = { table, select: null, in: null };
      calls.push(["from", call]);
      const chain = {
        select(cols) { call.select = cols; return chain; },
        in(column, values) { call.in = [column, values]; return chain; },
        then(resolve, reject) {
          if (failPosts) return Promise.resolve({ data: null, error: failPosts }).then(resolve, reject);
          const ids = new Set((call.in?.[1] || []).map(String));
          return Promise.resolve({ data: posts.filter((p) => ids.has(String(p.id))), error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
    async rpc(name, args) {
      calls.push(["rpc", name, args]);
      if (name === PUBLICATION_EVENTS_RPC.claim) {
        if (failClaim) return { data: null, error: failClaim };
        return { data: queue.length ? queue.shift() : [], error: null };
      }
      if (name === PUBLICATION_EVENTS_RPC.complete) return failComplete ? { data: null, error: failComplete } : { data: (args.p_ids || []).length, error: null };
      if (name === PUBLICATION_EVENTS_RPC.prune) return failPrune ? { data: null, error: failPrune } : { data: pruned, error: null };
      return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${name}` } };
    },
  };
}
const recordingEmitters = () => {
  const sent = { poster: [], feed: [] };
  return { sent, emitters: { emitPostPublicationChanged: (e) => { sent.poster.push(e); return 1; }, emitVerseFeedChanged: (e) => { sent.feed.push(e); return 1; } } };
};
const quietLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() });

afterEach(() => { hub.__test.reset(); verseRows.clear(); memberships.clear(); modelFailure.error = null; });

describe("surface and member visibility", () => {
  test("each post is on the surface its runtime lists it by", () => {
    expect(postSurface(showcase())).toBe("showcase_work");
    expect(postSurface(reader())).toBe("reader_work");
    expect(postSurface(reader({ metadata: { reader: { title: "legacy, no kind" } } }))).toBe("reader_work");
    expect(postSurface(versePost())).toBe("verse_post");
    // A predefined Verse's legacy template-literal verse_id is still a Verse post (it names no Verse id).
    expect(postSurface(versePost({ verse_id: "aesthetics" }))).toBe("verse_post");
    expect(postSurface(versePost({ verse_id: null }))).toBe("verse_post");
    expect(postSurface(mainPost())).toBe("main_post");
    // A showcase block that is not a work is an ordinary Verse post.
    expect(postSurface(versePost({ metadata: { showcase: { kind: "series" } } }))).toBe("verse_post");
  });

  test("members list public/followers/members posts, never private, owner-only or an archived Reader work", () => {
    for (const visibility of ["public", "followers", "members"]) expect(visibleToMembers(showcase({ visibility }))).toBe(true);
    for (const visibility of ["private", "owner_only", null, ""]) expect(visibleToMembers(showcase({ visibility }))).toBe(false);
    expect(visibleToMembers(reader({}, { archivedAt: "2026-11-19T00:00:00Z" }))).toBe(false);
    expect(visibleToMembers(reader({}, { archivedAt: null }))).toBe(true);
  });

  test("the poster always hears; the Verse only of a published post members may see in a real Verse", () => {
    const published = outboxRow(1, 9001, "published");
    expect(publicationEventsFor(published, showcase())).toEqual({
      poster: { userId: String(POSTER), postId: "9001", verseId: String(VERSE), surface: "showcase_work", state: "published" },
      feed: { verseId: String(VERSE), postId: "9001" },
    });
    expect(publicationEventsFor(outboxRow(2, 9001, "held"), showcase()).feed).toBeNull();
    expect(publicationEventsFor(outboxRow(3, 9001, "removed"), showcase()).feed).toBeNull();
    expect(publicationEventsFor(published, showcase({ visibility: "private" })).feed).toBeNull();
    expect(publicationEventsFor(outboxRow(4, 9004, "published"), mainPost())).toEqual({
      poster: { userId: String(POSTER), postId: "9004", verseId: null, surface: "main_post", state: "published" }, feed: null });
    expect(publicationEventsFor(outboxRow(5, 9003, "published"), versePost({ verse_id: "aesthetics" })).feed).toBeNull();
    // The row and the post must be the same post; an unknown state is never announced.
    expect(publicationEventsFor(published, showcase({ id: 1 }))).toEqual({ poster: null, feed: null });
    expect(publicationEventsFor({ ...published, state: "approved" }, showcase())).toEqual({ poster: null, feed: null });
    expect(publicationEventsFor(published, null)).toEqual({ poster: null, feed: null });
  });
});

describe("the drain", () => {
  test("claim → read the posts once → emit → complete every claimed row with the same owner", async () => {
    const db = fakeDb({ claims: [[outboxRow(11, 9001, "published"), outboxRow(12, 9004, "removed")]], posts: [showcase(), mainPost()] });
    const { sent, emitters } = recordingEmitters();
    const result = await drainPublicationEvents({ db, owner: "api-a", limit: 50, emitters, log: quietLog() });
    expect(result).toEqual({ claimed: 2, announced: 2, doorbells: 1, skipped: 0, superseded: 0 });
    expect(sent.poster.map((e) => [e.postId, e.surface, e.state])).toEqual([["9001", "showcase_work", "published"], ["9004", "main_post", "removed"]]);
    expect(sent.feed).toEqual([{ verseId: String(VERSE), postId: "9001" }]);
    const rpcs = db.calls.filter(([kind]) => kind === "rpc");
    expect(rpcs[0]).toEqual(["rpc", PUBLICATION_EVENTS_RPC.claim, { p_owner: "api-a", p_limit: 50, p_lease_seconds: 30 }]);
    expect(rpcs[1]).toEqual(["rpc", PUBLICATION_EVENTS_RPC.complete, { p_owner: "api-a", p_ids: [11, 12] }]);
    const reads = db.calls.filter(([kind]) => kind === "from").map(([, c]) => c);
    expect(reads).toHaveLength(1);
    expect(reads[0].table).toBe("rora_posts");
    expect(reads[0].in).toEqual(["id", [9001, 9004]]);
    expect(reads[0].select).not.toMatch(/text_content|media/);
  });

  test("a post decided twice in one batch is announced once, with its latest state", async () => {
    const db = fakeDb({ claims: [[outboxRow(22, 9001, "held", "published"), outboxRow(21, 9001, "published", "held")]], posts: [showcase()] });
    const { sent, emitters } = recordingEmitters();
    const result = await drainPublicationEvents({ db, owner: "api-a", emitters, log: quietLog() });
    expect(result.superseded).toBe(1);
    expect(sent.poster.map((e) => e.state)).toEqual(["held"]);
    expect(sent.feed).toEqual([]);
    expect(db.calls.at(-1)).toEqual(["rpc", PUBLICATION_EVENTS_RPC.complete, { p_owner: "api-a", p_ids: [21, 22] }]);
  });

  test("a deleted post is skipped and its row still completed; an empty claim reads nothing", async () => {
    const db = fakeDb({ claims: [[outboxRow(31, 9999, "published")]], posts: [] });
    const { sent, emitters } = recordingEmitters();
    expect(await drainPublicationEvents({ db, owner: "api-a", emitters, log: quietLog() })).toMatchObject({ claimed: 1, skipped: 1, announced: 0 });
    expect(sent.poster).toEqual([]);
    expect(db.calls.at(-1)).toEqual(["rpc", PUBLICATION_EVENTS_RPC.complete, { p_owner: "api-a", p_ids: [31] }]);

    const empty = fakeDb({ claims: [[]] });
    expect(await drainPublicationEvents({ db: empty, owner: "api-a", emitters, log: quietLog() })).toMatchObject({ claimed: 0 });
    expect(empty.calls).toHaveLength(1);
  });

  test("a failed claim or post read throws to the loop (the lease re-offers); a failed completion is only logged", async () => {
    const { emitters } = recordingEmitters();
    await expect(drainPublicationEvents({ db: fakeDb({ failClaim: { code: "XX000", message: "down" } }), emitters, log: quietLog() })).rejects.toMatchObject({ code: "XX000" });
    const readFails = fakeDb({ claims: [[outboxRow(41, 9001, "published")]], failPosts: { code: "57014", message: "timeout" } });
    await expect(drainPublicationEvents({ db: readFails, emitters, log: quietLog() })).rejects.toMatchObject({ code: "57014" });
    expect(readFails.calls.some(([kind, name]) => kind === "rpc" && name === PUBLICATION_EVENTS_RPC.complete)).toBe(false);
    const log = quietLog();
    const completeFails = fakeDb({ claims: [[outboxRow(42, 9001, "published")]], posts: [showcase()], failComplete: { code: "08006", message: "gone" } });
    await expect(drainPublicationEvents({ db: completeFails, emitters, log })).resolves.toMatchObject({ announced: 1 });
    expect(log.warn).toHaveBeenCalledTimes(1);
  });

  test("through the real emitters and hub: the poster's own topic, the Verse's topic, the contract's payloads", async () => {
    const open = (userId, topics) => {
      const written = [];
      const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
      for (const topic of topics) { connection.topics.add(topic); hub.__test.byTopic.set(topic, new Set([...(hub.__test.byTopic.get(topic) || []), connection.id])); }
      return () => written.filter(([frame]) => frame === FRAME.EVENT).map(([, data]) => data);
    };
    const poster = open(POSTER, ["posts.publication", `verse.feed:${VERSE}`]);
    const member = open(MEMBER, ["posts.publication", `verse.feed:${VERSE}`]);
    const db = fakeDb({ claims: [[outboxRow(51, 9001, "published"), outboxRow(52, 9002, "removed")]], posts: [showcase(), reader()] });
    await drainPublicationEvents({ db, owner: "api-a", log: quietLog() });

    expect(poster().filter((f) => f.topic === "posts.publication").map((f) => [f.event, f.data])).toEqual([
      [EVENT.POSTS_PUBLICATION_CHANGED, { postId: "9001", verseId: String(VERSE), surface: "showcase_work", state: "published" }],
      [EVENT.POSTS_PUBLICATION_CHANGED, { postId: "9002", verseId: String(VERSE), surface: "reader_work", state: "removed" }],
    ]);
    // The member hears the published work's doorbell and nothing about the poster's removed one.
    expect(member()).toEqual([expect.objectContaining({ topic: `verse.feed:${VERSE}`, event: EVENT.VERSE_FEED_CHANGED,
      data: { verseId: String(VERSE), postId: "9001", state: "published" } })]);
  });
});

describe("the loop", () => {
  test("the kill switch makes it inert", async () => {
    const handle = startPostPublicationEvents({ enabled: false, db: fakeDb() });
    expect(handle.enabled).toBe(false);
    expect(await handle.tick()).toBeNull();
  });

  test("drains up to the batch cap per tick, and never throws", async () => {
    const full = Array.from({ length: 2 }, (_, i) => outboxRow(60 + i, 9001, "published"));
    const db = fakeDb({ claims: [full, full, [outboxRow(70, 9004, "held")]], posts: [showcase(), mainPost()] });
    const { sent, emitters } = recordingEmitters();
    const handle = startPostPublicationEvents({ db, emitters, batch: 2, maxBatchesPerTick: 5, intervalMs: 60_000, log: quietLog() });
    try {
      const total = await handle.tick();
      expect(total.claimed).toBe(5);
      expect(db.calls.filter(([kind, name]) => kind === "rpc" && name === PUBLICATION_EVENTS_RPC.claim)).toHaveLength(3);
      expect(sent.poster.map((e) => e.postId)).toEqual(["9001", "9001", "9004"]);
    } finally { handle.stop(); }
  });

  test("a schema without migration 63 warns once and backs off; a failure retries without throwing", async () => {
    const log = quietLog();
    const missing = startPostPublicationEvents({ db: fakeDb({ failClaim: { code: "PGRST202", message: "Could not find the function public.claim_post_publication_events_v1" } }),
      intervalMs: 60_000, log });
    try {
      await expect(missing.tick()).resolves.toBeTruthy();
      await expect(missing.tick()).resolves.toBeTruthy();
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(String(log.warn.mock.calls[0][1])).toMatch(/migration 63/);
    } finally { missing.stop(); }

    const log2 = quietLog();
    const down = startPostPublicationEvents({ db: fakeDb({ failClaim: { code: "08006", message: "connection lost" } }), intervalMs: 60_000, log: log2 });
    try {
      for (let i = 0; i < 3; i += 1) await expect(down.tick()).resolves.toBeTruthy();
      expect(log2.warn).toHaveBeenCalledTimes(1);
    } finally { down.stop(); }
  });

  test("retention runs on its own clock, and its failure never stops the drain", async () => {
    let clock = 1_000_000;
    const db = fakeDb({ claims: [[], [outboxRow(81, 9001, "published")], []], posts: [showcase()], failPrune: { code: "57014", message: "timeout" } });
    const log = quietLog();
    const { sent, emitters } = recordingEmitters();
    const handle = startPostPublicationEvents({ db, emitters, intervalMs: 60_000, pruneEveryMs: 600_000, log, now: () => clock });
    try {
      await handle.tick();
      expect(db.calls.some(([, name]) => name === PUBLICATION_EVENTS_RPC.prune)).toBe(false);
      clock += 600_000;
      await handle.tick();
      expect(db.calls.filter(([, name]) => name === PUBLICATION_EVENTS_RPC.prune)).toEqual([["rpc", PUBLICATION_EVENTS_RPC.prune, { p_limit: 1000 }]]);
      expect(log.warn).toHaveBeenCalledTimes(1);
      expect(sent.poster).toHaveLength(1);
      await handle.tick();
      expect(db.calls.filter(([, name]) => name === PUBLICATION_EVENTS_RPC.prune)).toHaveLength(1);
    } finally { handle.stop(); }
  });

  test("a stopped loop does nothing", async () => {
    const db = fakeDb({ claims: [[outboxRow(91, 9001, "published")]], posts: [showcase()] });
    const handle = startPostPublicationEvents({ db, intervalMs: 60_000, log: quietLog() });
    handle.stop();
    expect(await handle.tick()).toBeNull();
    expect(db.calls).toEqual([]);
  });
});

describe("topic authority", () => {
  test("posts.publication is the caller's own topic: any signed-in account, nobody signed out", async () => {
    expect(await authorizeTopic({ userId: POSTER, topic: "posts.publication" })).toMatchObject({ ok: true });
    expect(await authorizeTopic({ userId: null, topic: "posts.publication" })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(await authorizeTopic({ userId: POSTER, topic: "posts.publication:28" })).toEqual({ ok: false, code: SUB_ERROR.INVALID_TOPIC });
  });

  test("verse.feed admits the owner and active members of an active Verse, and nobody else", async () => {
    verseRows.set(VERSE, { verse_id: VERSE, owner_user_id: OWNER, status: "active" });
    memberships.set(`${VERSE}:${MEMBER}`, { verse_id: VERSE, user_id: MEMBER, role: "member", status: "active" });
    memberships.set(`${VERSE}:31`, { verse_id: VERSE, user_id: 31, role: "mod", status: "active" });
    memberships.set(`${VERSE}:32`, { verse_id: VERSE, user_id: 32, role: "member", status: "left" });
    memberships.set(`${VERSE}:33`, { verse_id: VERSE, user_id: 33, role: "cohost", status: "active" });
    const topic = `verse.feed:${VERSE}`;
    expect(await authorizeTopic({ userId: MEMBER, topic })).toMatchObject({ ok: true });
    expect(await authorizeTopic({ userId: 31, topic })).toMatchObject({ ok: true });
    expect(await authorizeTopic({ userId: OWNER, topic })).toMatchObject({ ok: true });
    for (const outsider of [32, 33, 99]) expect(await authorizeTopic({ userId: outsider, topic })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(await authorizeTopic({ userId: MEMBER, topic: "verse.feed:215" })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(await authorizeTopic({ userId: MEMBER, topic: "verse.feed:abc" })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });

    verseRows.set(VERSE, { verse_id: VERSE, owner_user_id: OWNER, status: "suspended" });
    expect(await authorizeTopic({ userId: MEMBER, topic })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });
    expect(await authorizeTopic({ userId: OWNER, topic })).toEqual({ ok: false, code: SUB_ERROR.FORBIDDEN });
  });

  test("an outage of the membership read is `unavailable`, never a grant and never a revocation", async () => {
    modelFailure.error = Object.assign(new Error("connection lost"), { code: "08006" });
    expect(await authorizeTopic({ userId: MEMBER, topic: `verse.feed:${VERSE}` })).toEqual({ ok: false, code: SUB_ERROR.UNAVAILABLE });
  });
});
