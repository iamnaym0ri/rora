// Release 2.2.19n (owner brief S6 and S7, N2 and N3): one true number everywhere.
//   S6: engagement.views.viewerViewed from the v2 read (absent when unknown); v1 still serves when v2 is missing.
//   S7.1: an outside share of a Verse post counts once per person, post and channel in 10 minutes; the increment is
//         checked; the answer carries the post's exact shareCount.
// The database is a query-boundary double; the handler and the engagement module run for real.
import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const db = vi.hoisted(() => ({
  posts: new Map(), verses: new Map(), rpcCalls: [], incrementError: null, missing: new Set(), engagementRows: [],
}));
vi.mock("../shared/db.js", () => {
  const table = (name) => {
    let filters = [];
    const rowsOf = () => {
      const source = name === "rora_posts" ? [...db.posts.values()] : name === "verses" ? [...db.verses.values()] : [];
      return source.filter((row) => filters.every(([k, v]) => String(row[k]) === String(v)));
    };
    // Thenable like supabase-js: maybeSingle() may come before .is()/.not() in the chain.
    const q = {
      select() { return q; }, eq(k, v) { filters.push([k, v]); return q; }, limit() { return q; },
      is() { return q; }, not() { return q; }, maybeSingle() { return q; },
      then(resolve, reject) { return Promise.resolve({ data: rowsOf()[0] || null, error: null }).then(resolve, reject); },
    };
    return q;
  };
  return { supabase: {
    from: table,
    rpc: async (fn, args) => {
      db.rpcCalls.push([fn, args]);
      if (db.missing.has(fn)) return { data: null, error: { code: "PGRST202", message: `Could not find the function public.${fn}` } };
      if (fn === "increment_share_count") {
        if (db.incrementError) return { data: null, error: db.incrementError };
        const post = db.posts.get(Number(args.p_post_id));
        if (post) post.share_count = (post.share_count || 0) + 1;
        return { data: null, error: null };
      }
      if (fn.startsWith("post_engagement_")) {
        return { data: db.engagementRows.filter((r) => args.p_ids.includes(r.post_id)).map((r) => {
          const { viewed_by_me, ...v1 } = r;
          return fn === "post_engagement_v2" ? { ...r } : v1;
        }), error: null };
      }
      return { data: null, error: null };
    },
  } };
});
vi.mock("../roraArch/services/mainPostAccess.js", async (orig) => ({ ...(await orig()), accessiblePostReference: async () => true }));

const engagement = await import("../roraArch/services/postEngagement.js");
const feed = await import("../roraArch/services/feedInteractionService.js");
const { resetRateLimitKey } = await import("../shared/rateLimit.js");

const exchange = (body, userId = 50) => {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(v) { this.body = v; return this; } };
  return { req: { session: { user: { id: userId } }, body }, res };
};

beforeEach(async () => {
  db.posts = new Map([[5241, { id: 5241, verse_id: 331, verse_type: "reader", share_count: 7 }]]);
  db.verses = new Map([[331, { verse_id: 331, visibility: "public", is_predefined: false, key: "reader" }]]);
  db.rpcCalls = [];
  db.incrementError = null;
  db.missing = new Set();
  db.engagementRows = [{ post_id: 5241, like_count: 0, liked_by_me: false, comment_count: 3, share_count: 7, view_count: 12, save_count: 1, saved_by_me: false, viewed_by_me: true }];
  engagement.resetEngagementRead();
  for (const channel of ["copy_link", "instagram"]) await resetRateLimitKey({ key: `share-external:50:5241:${channel}` });
});

describe("S6: viewerViewed", () => {
  test("from the v2 read: views { count, viewerViewed }; absent for a signed-out reader", async () => {
    const reader = { id: 5241, metadata: { reader: { discussionEnabled: true } } };
    const mine = await engagement.engagementForPosts({ viewerId: 50, posts: [reader] });
    expect(mine.get("5241").views).toEqual({ count: 12, viewerViewed: true });
    expect(db.rpcCalls.at(-1)[0]).toBe("post_engagement_v2");
    const wall = await engagement.engagementForPosts({ viewerId: null, posts: [reader] });
    expect(wall.get("5241").views).toEqual({ count: 12 });
    db.engagementRows[0].viewed_by_me = false;
    expect((await engagement.engagementForPosts({ viewerId: 51, posts: [reader] })).get("5241").views).toEqual({ count: 12, viewerViewed: false });
  });

  test("before migration 66 (or after its rollback) the v1 read serves, without viewerViewed", async () => {
    db.missing.add("post_engagement_v2");
    const out = await engagement.engagementForPosts({ viewerId: 50, posts: [{ id: 5241, metadata: {} }] });
    expect(out.get("5241").views).toEqual({ count: 12 });
    expect(out.get("5241").comments.count).toBe(3);
    expect(db.rpcCalls.map((c) => c[0])).toEqual(["post_engagement_v2", "post_engagement_v1"]);
    // The next read goes straight to v1 (no failed call each time).
    await engagement.engagementForPosts({ viewerId: 50, posts: [{ id: 5241, metadata: {} }] });
    expect(db.rpcCalls.map((c) => c[0]).slice(2)).toEqual(["post_engagement_v1"]);
  });

  test("buildEngagement: viewerViewed only when the read gave a boolean", () => {
    expect(engagement.buildEngagement({ id: 1 }, { view_count: 4, viewed_by_me: false }).views).toEqual({ count: 4, viewerViewed: false });
    expect(engagement.buildEngagement({ id: 1 }, null).views).toEqual({ count: 0 });
  });
});

describe("S7.1: outside shares of a Verse post", () => {
  test("counted once per person, post and channel in 10 minutes; the answer carries the exact shareCount", async () => {
    const first = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" });
    await feed.trackExternalShare(first.req, first.res);
    expect(first.res.body).toEqual({ tracked: true, shareCount: 8 });
    const again = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" });
    await feed.trackExternalShare(again.req, again.res);
    expect(again.res.body).toEqual({ tracked: false, deduped: true, shareCount: 8 });
    // Another channel is another share; another person too.
    const insta = exchange({ contentId: 5241, contentType: "verse-post", channel: "instagram" });
    await feed.trackExternalShare(insta.req, insta.res);
    expect(insta.res.body).toEqual({ tracked: true, shareCount: 9 });
    const other = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" }, 64);
    await feed.trackExternalShare(other.req, other.res);
    expect(other.res.body).toEqual({ tracked: true, shareCount: 10 });
    await resetRateLimitKey({ key: "share-external:64:5241:copy_link" });
  });

  test("a failed increment answers 500 and releases the dedupe, so a retry counts", async () => {
    db.incrementError = { code: "57014", message: "canceling statement" };
    const failed = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" });
    await feed.trackExternalShare(failed.req, failed.res);
    expect(failed.res.statusCode).toBe(500);
    expect(db.posts.get(5241).share_count).toBe(7);
    db.incrementError = null;
    const retry = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" });
    await feed.trackExternalShare(retry.req, retry.res);
    expect(retry.res.body).toEqual({ tracked: true, shareCount: 8 });
  });

  test("a post of a Verse that is not public is refused (unchanged): nothing counted", async () => {
    db.verses.get(331).visibility = "unlisted";
    const { req, res } = exchange({ contentId: 5241, contentType: "verse-post", channel: "copy_link" });
    await feed.trackExternalShare(req, res);
    expect(res.statusCode).toBe(403);
    expect(res.body).toMatchObject({ code: "SHARE_NOT_ALLOWED" });
    expect(db.rpcCalls.some((c) => c[0] === "increment_share_count")).toBe(false);
  });
});
