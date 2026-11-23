// REFINEMENT List 02 S1: live post stats inside a Verse.
//   verse.stats.changed on `verse.stats:<verseId>`: { verseId, postId, surface, counts? }
// Real: the writers' hooks (withPostMutationCounts, record_post_view's wrapper), the signal, the coalescer, the event
// builder, the emitter, the bus and the hub with fake connections subscribed through the real topic authorizer.
// Faked: the database (an in-memory table set behind the supabase client shape) and the Verse membership reads.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  posts: new Map(),      // id -> rora_posts row
  likes: new Map(),      // postId -> [userId]
  comments: new Map(),   // postId -> [userId]
  saves: new Map(),      // postId -> [userId] (reader_work)
  blocks: [],            // [userId, blockedUserId] (kind 'block')
  verses: new Map(),     // verseId -> verses row
  members: new Map(),    // verseId -> [userId]
  personas: new Map(),   // subaccount id -> verse_sub_accounts row
  emits: [],
  reads: 0,
}));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async (id) => {
    const verse = h.verses.get(Number(id));
    return verse ? { ...verse, status: "active" } : null;
  },
  fetchActiveMembership: async (verseId, userId) => ((h.members.get(Number(verseId)) || []).includes(Number(userId))
    ? { verse_id: Number(verseId), user_id: Number(userId), role: "member", status: "active" } : null),
}));
vi.mock("../shared/db.js", () => {
  // Just enough of the supabase-js query builder for the stats builder and record_post_view.
  function query(table) {
    const filters = [];
    let limit = Infinity;
    const rowsOf = () => {
      if (table === "rora_posts") return [...h.posts.values()];
      if (table === "verses") return [...h.verses.values()];
      if (table === "rora_post_likes") return [...h.likes].flatMap(([post_id, ids]) => ids.map((user_id) => ({ post_id, user_id })));
      if (table === "rora_comments") return [...h.comments].flatMap(([post_id, ids]) => ids.map((user_id, i) => ({ id: post_id * 100 + i, post_id, user_id })));
      if (table === "saved_content") return [...h.saves].flatMap(([post_id, ids]) => ids.map((user_id) => ({ content_type: "reader_work", content_id: String(post_id), user_id })));
      if (table === "user_blocks") return h.blocks.map(([user_id, blocked_user_id]) => ({ kind: "block", user_id, blocked_user_id }));
      if (table === "verse_sub_accounts") return [...h.personas.values()];
      if (table === "media_legacy_context_aliases") return [];
      return [];
    };
    const run = () => rowsOf().filter((row) => filters.every((f) => f(row))).slice(0, limit);
    const q = {
      select: () => q,
      eq: (col, v) => { filters.push((row) => String(row[col]) === String(v)); return q; },
      in: (col, vs) => { const set = new Set(vs.map(String)); filters.push((row) => set.has(String(row[col]))); return q; },
      is: (col, v) => { filters.push((row) => (row[col] ?? null) === v); return q; },
      limit: (n) => { limit = n; return q; },
      maybeSingle: async () => { h.reads += 1; return { data: run()[0] || null, error: null }; },
      then: (ok, fail) => Promise.resolve({ data: run(), error: null }).then(ok, fail),
    };
    return q;
  }
  const blocked = (a, b) => h.blocks.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
  async function rpc(name, args) {
    if (name === "record_post_view") {
      const post = h.posts.get(Number(args.p_post_id));
      post.view_count += 1;
      return { data: [{ viewed: true, view_count: post.view_count }], error: null };
    }
    if (name === "post_engagement_v2") {
      // migration 66's read: likes, comments and Reader saves by people in a block with the viewer are not counted.
      const v = args.p_viewer;
      const seen = (ids) => (ids || []).filter((id) => v == null || !blocked(v, id)).length;
      return { data: args.p_ids.map((id) => h.posts.get(id)).filter(Boolean).map((p) => ({
        post_id: p.id, like_count: seen(h.likes.get(p.id)), liked_by_me: false, comment_count: seen(h.comments.get(p.id)),
        share_count: p.share_count, view_count: p.view_count, save_count: seen(h.saves.get(p.id)), saved_by_me: false,
        viewed_by_me: false,
      })), error: null };
    }
    return { data: null, error: { code: "PGRST202", message: `no fixture for ${name}` } };
  }
  return { supabase: { from: query, rpc } };
});
vi.mock("../realtimeArch/realtimeBus.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, emit: (payload) => { h.emits.push(payload); return real.emit(payload); } };
});

process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
const { EVENT, TOPIC, FRAME, POST_SURFACE, buildTopic, parseTopic } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const topics = await import("../realtimeArch/realtimeTopics.js");
const stats = await import("../roraArch/services/verseStatsEvents.js");
const { withPostMutationCounts } = await import("../roraArch/services/postMutationCounts.js");
const { recordPostView } = await import("../shared/sharedModels.js");

const VERSE = 77;
const MEMBER = 28;
const OUTSIDER = 30;
const countsRead = async (ids) => ({ items: ids.map((postId) => ({ postId, counts: { likeCount: 0 } })) });
const post = (id, metadata, extra = {}) => h.posts.set(id, {
  id, user_id: 900, verse_id: String(VERSE), verse_type: "verse_77", visibility: "members", metadata,
  share_count: 0, view_count: 0, save_count: 0, ...extra,
});
const star = (postId) => withPostMutationCounts({ liked: true, likeCount: null }, postId, MEMBER, null, countsRead);
const comment = (postId) => withPostMutationCounts({ comment: { id: "1" } }, postId, MEMBER, null, countsRead);

async function subscriber(userId, list) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  const verdict = await hub.setSubscriptions(connection.id, list);
  const events = () => written.filter(([f]) => f === FRAME.EVENT).map(([, d]) => d);
  return { verdict, events, stats: (postId) => events().filter((e) => e.event === EVENT.VERSE_STATS_CHANGED && e.data.postId === String(postId)) };
}
const statsEmits = (postId) => h.emits.filter((e) => e.event === EVENT.VERSE_STATS_CHANGED && e.data.postId === String(postId));

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(h, { posts: new Map(), likes: new Map(), comments: new Map(), saves: new Map(), blocks: [], emits: [], reads: 0 });
  h.verses = new Map([[VERSE, { verse_id: VERSE, owner_user_id: 900, visibility: "public", is_predefined: false, key: "showcase" }]]);
  // A predefined Verse (the Aesthetic one): its posts carry the key in verse_id, not the number.
  h.verses.set(88, { verse_id: 88, owner_user_id: null, visibility: "public", is_predefined: true, template_key: "aesthetics", key: null, status: "active" });
  h.members = new Map([[VERSE, [MEMBER]], [88, [MEMBER]]]);
  h.personas = new Map([[501, { id: 501, user_id: 900, verse_id: null, versetype: "aesthetics", deactivated_at: null }],
    [502, { id: 502, user_id: 901, verse_id: null, versetype: "anime", deactivated_at: null }]]);
  stats.__resetVerseStatsForTest();
  hub.__test.reset();
  post(1, { showcase: { kind: "work", title: "A" } });
  post(2, {});
  post(3, { reader: { kind: "work" } });
  post(4, {});
  post(5, {});
});
afterEach(() => { vi.useRealTimers(); hub.__test.reset(); });

describe("contract", () => {
  it("verse.stats is its own topic and event, with the feed's rule (2.2.19y: plus a built-in Verse's seat)", async () => {
    expect(TOPIC.VERSE_STATS).toBe("verse.stats");
    expect(EVENT.VERSE_STATS_CHANGED).toBe("verse.stats.changed");
    expect(buildTopic(TOPIC.VERSE_STATS, VERSE)).toBe("verse.stats:77");
    expect(parseTopic("verse.stats:77")).toMatchObject({ flow: "verse.stats", params: ["77"] });
    expect(parseTopic("verse.stats")).toBeNull();
    // A user Verse: the same verdicts as the feed doorbell's.
    for (const user of [MEMBER, OUTSIDER, 900]) {
      expect(await topics.__test.AUTHORIZERS[TOPIC.VERSE_STATS](user, ["77"]))
        .toEqual(await topics.__test.AUTHORIZERS[TOPIC.VERSE_FEED](user, ["77"]));
    }
  });
});

describe("who may subscribe", () => {
  it("a member may; someone who may not read the Verse's posts is refused", async () => {
    const member = await subscriber(MEMBER, ["verse.stats:77"]);
    expect(member.verdict.topics).toEqual(["verse.stats:77"]);
    const outsider = await subscriber(OUTSIDER, ["verse.stats:77"]);
    expect(outsider.verdict.topics).toEqual([]);
    expect(outsider.verdict.refused).toEqual([{ topic: "verse.stats:77", code: "forbidden" }]);
  });
});

describe("a star, a comment and a Reader view each emit once", () => {
  it("on verse.stats:<id>, nothing on verse.feed:<id>", async () => {
    const member = await subscriber(MEMBER, ["verse.stats:77", "verse.feed:77"]);
    h.likes.set(1, [MEMBER]);
    await star(1);
    h.comments.set(2, [MEMBER]);
    await comment(2);
    const view = await recordPostView({ postId: 3, userId: MEMBER });
    expect(view.viewed).toBe(true);
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(5000);

    expect(member.stats(1).map((e) => e.data)).toEqual([{ verseId: "77", postId: "1", surface: POST_SURFACE.SHOWCASE_WORK, counts: { stars: 1, comments: 0, views: 0, shares: 0 } }]);
    expect(member.stats(2).map((e) => e.data)).toEqual([{ verseId: "77", postId: "2", surface: POST_SURFACE.VERSE_POST, counts: { likes: 0, comments: 1, views: 0, saves: 0, shares: 0 } }]);
    expect(member.stats(3).map((e) => e.data)).toEqual([{ verseId: "77", postId: "3", surface: POST_SURFACE.READER_WORK, counts: { comments: 0, views: 1, saves: 0, shares: 0 } }]);
    expect(member.stats(3)[0].topic).toBe("verse.stats:77");
    // nothing goes to verse.feed:<id>
    expect(member.events().filter((e) => e.topic.startsWith("verse.feed"))).toEqual([]);
    expect(h.emits.filter((e) => String(e.topic).startsWith("verse.feed"))).toEqual([]);
  });
});

describe("coalescing (leading edge, then at most one per second)", () => {
  it("the first change goes out at once, before any window passes", async () => {
    const member = await subscriber(MEMBER, ["verse.stats:77"]);
    h.likes.set(4, [100]);
    await star(4);
    await vi.advanceTimersByTimeAsync(0);
    expect(member.stats(4)).toHaveLength(1);
    expect(member.stats(4)[0].data.counts.likes).toBe(1);
  });

  it("five likes inside 1 s give the first at once and one trailing event with the final count", async () => {
    const member = await subscriber(MEMBER, ["verse.stats:77"]);
    for (let i = 1; i <= 5; i += 1) {
      h.likes.set(4, Array.from({ length: i }, (_, k) => 100 + k));
      await star(4);
      await vi.advanceTimersByTimeAsync(150);
    }
    await vi.advanceTimersByTimeAsync(2000);
    expect(statsEmits(4)).toHaveLength(2);
    expect(member.stats(4).map((e) => e.data.counts.likes)).toEqual([1, 5]);
  });

  it("never more than one event per post per second", async () => {
    await star(4);
    await vi.advanceTimersByTimeAsync(0);
    expect(statsEmits(4)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(200);
    await star(4);
    await vi.advanceTimersByTimeAsync(700);
    expect(statsEmits(4)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(150);
    expect(statsEmits(4)).toHaveLength(2);
    // Quiet for a whole second: the next change is a leading edge again.
    await vi.advanceTimersByTimeAsync(1200);
    await star(4);
    await vi.advanceTimersByTimeAsync(0);
    expect(statsEmits(4)).toHaveLength(3);
  });

  it("the build takes three database round trips (post; counts, Verse, people; blocks)", async () => {
    h.likes.set(4, [100]); h.comments.set(4, [101]);
    const before = h.reads;
    await star(4);
    await vi.advanceTimersByTimeAsync(0);
    expect(statsEmits(4)).toHaveLength(1);
    // maybeSingle reads only: the post and the Verse (the rest are list reads in the same parallel round trip).
    expect(h.reads - before).toBe(2);
  });
});

describe("predefined Verses (List 02 follow-up 3)", () => {
  it("a like on a predefined Verse's post goes to that Verse's numeric id", async () => {
    h.posts.set(6, { id: 6, user_id: 900, verse_id: "aesthetics", verse_type: "aesthetics", verse_subaccount_id: 501, visibility: "public", metadata: {}, share_count: 0, view_count: 3, save_count: 0 });
    const member = await subscriber(MEMBER, ["verse.stats:88"]);
    h.likes.set(6, [MEMBER]);
    await star(6);
    await vi.advanceTimersByTimeAsync(0);
    expect(member.stats(6).map((e) => e.data)).toEqual([{ verseId: "88", postId: "6", surface: POST_SURFACE.VERSE_POST,
      counts: { likes: 1, comments: 0, views: 3, saves: 0, shares: 0 } }]);
    expect(member.stats(6)[0].topic).toBe("verse.stats:88");
  });

  it("the read rule decides: a persona of another Verse type resolves to nothing, so nothing is sent", async () => {
    h.posts.set(7, { id: 7, user_id: 901, verse_id: "aesthetics", verse_type: "aesthetics", verse_subaccount_id: 502, visibility: "public", metadata: {}, share_count: 0, view_count: 0, save_count: 0 });
    await star(7);
    await vi.advanceTimersByTimeAsync(2000);
    expect(statsEmits(7)).toEqual([]);
  });

  it("subscribing still needs the Verse-level membership, or (2.2.19y) a seat of its template", async () => {
    const outsider = await subscriber(OUTSIDER, ["verse.stats:88"]);
    expect(outsider.verdict.refused).toEqual([{ topic: "verse.stats:88", code: "forbidden" }]);
    // 900 holds an unscoped Aesthetic persona and no membership row: its posts reach 900's Joined feed.
    const seat = await subscriber(900, ["verse.stats:88"]);
    expect(seat.verdict.topics).toEqual(["verse.stats:88"]);
    // 901's persona is another template's.
    const other = await subscriber(901, ["verse.stats:88"]);
    expect(other.verdict.refused).toEqual([{ topic: "verse.stats:88", code: "forbidden" }]);
  });
});

describe("counts are the same for every viewer, or absent", () => {
  it("a like by someone in a block leaves likes out; views and shares stay", async () => {
    const member = await subscriber(MEMBER, ["verse.stats:77"]);
    h.likes.set(5, [41, 42]);
    h.comments.set(5, [43]);
    h.blocks = [[MEMBER, 41]];
    h.posts.get(5).view_count = 9;
    h.posts.get(5).share_count = 2;
    await star(5);
    await vi.advanceTimersByTimeAsync(1000);
    const [event] = member.stats(5);
    expect(event.data.counts).toEqual({ comments: 1, views: 9, saves: 0, shares: 2 });
    expect(event.data.counts).not.toHaveProperty("likes");
    // never a "by me" flag or a person
    expect(JSON.stringify(event.data)).not.toMatch(/byMe|liked_by_me|user|41|42|43/);
  });

  it("a post members are not shown is not announced", async () => {
    h.posts.get(5).visibility = "private";
    await star(5);
    await vi.advanceTimersByTimeAsync(1000);
    expect(statsEmits(5)).toEqual([]);
  });
});
