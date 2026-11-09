/**
 * PLATFORM-SWEEP round 2.2.8 "Pexels as posts" (owner decision 8 Nov 23:58Z; android contract request #2303).
 *
 * The Pexels starter images are posts by the official @rora account. On one fixture world, through the REAL handlers
 * (getFeed, getFeedItem, getSeedAssetItem, logSeedAssetEvent, likeVersePost, createVersePostComment, addPostToBoard),
 * the REAL seed model and promotion service, and the REAL report-target resolver:
 *   - feed and Post Focus carry the credit (`curation`, seed_curation_v1) on a curated post and on nothing else;
 *   - the feed shows each image once, as the post; no `seed:` id is ever served; an older client's `seed:` exclude id
 *     hides that image's post instead of emptying the page; a seed asset the viewer hid keeps its post out;
 *   - `seed:<uuid>` opens the post it is (identity map); an asset that cannot be a post answers a clear 4xx;
 *   - a one-way seed like carried over (migration 49's function) shows as likedByMe and in the count; like AND unlike
 *     then go through POST /verses/posts/:postId/like like any post;
 *   - an older client's seed-event like makes the post on first use (lazy, one post per asset), likes it once, never
 *     unlikes, and answers postId + the post's counts; a repeat changes nothing;
 *   - comments, saves to boards and reports take the curated post's id like any post; the official account is never
 *     notified (like and comment), while every other author still is;
 *   - reading a seed item never makes a post.
 * Model doubles: the persona/settings/membership lookups, the candidate RPC and the detail RPC as the live SQL decides
 * them (catalog read 9 Nov: like_count = count(DISTINCT rora_post_likes.user_id), liked_by_me = EXISTS), and the four
 * SQL functions as their live/migration-48 bodies decide them. The concurrency of those functions is proven on
 * PostgreSQL 17 by tests/pexelsAsPosts.pgproof.mjs. The responses are the android contract fixtures
 * (docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09.fixtures.json):
 * `RORA_WRITE_FIXTURE=1` rewrites them, otherwise they must match.
 *
 * Run: SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=ci-fixture-key npx vitest run tests/pexelsAsPosts228.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryTables } from "./helpers/memoryTables.mjs";

const world = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/pexels-as-posts.env";
  process.env.SUPABASE_URL ||= "https://db.pexels-as-posts.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "pexels-as-posts-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.pexels-as-posts.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "pexels-as-posts-reference-secret";
  return { mem: null, activity: [], boardWrites: [], candidateCalls: [], rpcCalls: [], taste: [], carryFailures: 0 };
});

vi.mock("../shared/db.js", () => ({
  supabase: {
    from: (...args) => world.mem.client.from(...args),
    rpc: (name, args) => { world.rpcCalls.push(name); return world.mem.client.rpc(name, args); },
  },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));

// The counts every client reads (post_counts_for_reader_v1, migration 36): rows, not the stored counter.
vi.mock("../roraArch/services/postCountsService.js", () => ({ postCounts: { read: async (ids) => ({
  items: ids.map((postId) => ({ postId: String(postId), counts: {
    postId: String(postId),
    likeCount: new Set(world.mem.tables.rora_post_likes.filter((l) => String(l.post_id) === String(postId)).map((l) => l.user_id)).size,
    commentCount: (world.mem.tables.rora_comments || []).filter((c) => String(c.post_id) === String(postId)).length,
    shareCount: 0, measuredAt: "2026-11-09T00:00:00.000Z" } })),
}) } }));

const tables = () => world.mem.tables;
const likes = (postId) => tables().rora_post_likes.filter((l) => String(l.post_id) === String(postId));
const likedBy = (postId, userId) => likes(postId).some((l) => Number(l.user_id) === Number(userId));
const stateOf = (id) => (tables().moderation_subject_state || []).find((s) => s.subject_type === "post" && String(s.subject_id) === String(id));
const subOf = (id) => tables().verse_sub_accounts.find((s) => String(s.id) === String(id)) || null;

vi.mock("../verseArch/verseModel.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    fetchSubAccountById: vi.fn(async ({ subAccId }) => subOf(subAccId)),
    fetchSubAccountUser: vi.fn(async (userId, versetype) => tables().verse_sub_accounts.find((x) =>
      Number(x.user_id) === Number(userId) && x.versetype === versetype && x.verse_id == null) || null),
    fetchSubAccountsByIds: vi.fn(async ({ subAccIds }) => subAccIds.map(subOf).filter(Boolean)),
    getVerseSettingsForSubAccId: vi.fn(async () => ({})),
    getVerseSettingsRowsForUsers: vi.fn(async () => []),
    fetchVerseById: vi.fn(async () => ({ verse_id: 1, is_predefined: true, owner_user_id: null })),
    fetchActiveMembership: vi.fn(async () => null),
    fetchActiveMembershipBySubAccId: vi.fn(async () => null),
    getFollowedSubaccountIds: vi.fn(async () => []),
    findDirectDmThreadIdBetweenRpc: vi.fn(async () => null),
    // verse_feed_candidates_v1 as the live SQL decides it (catalog read 9 Nov, md5 f3a872f2): moderation-visible rows,
    // public on the predefined path, `p_exclude_ids IS NULL OR NOT (p.id = ANY(p_exclude_ids))` (so ONE null element
    // makes the test NULL for every row and the page is empty), counts from the like rows.
    fetchFeedCandidates: vi.fn(async ({ userId, verseType, excludeIds }) => {
      world.candidateCalls.push(excludeIds ?? null);
      const exclude = Array.isArray(excludeIds) ? excludeIds.map((v) => (Number.isFinite(Number(v)) ? Number(v) : null)) : null;
      return tables().rora_posts
        .filter((p) => subOf(p.verse_subaccount_id)?.versetype === verseType)
        .filter((p) => { const m = stateOf(p.id); return !m || m.visibility_state === "visible"; })
        .filter((p) => p.visibility == null || p.visibility === "public" || Number(p.user_id) === Number(userId))
        .filter((p) => exclude == null || (!exclude.includes(null) && !exclude.includes(Number(p.id))))
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
        .map((p) => ({ id: p.id, user_id: p.user_id, verse_subaccount_id: p.verse_subaccount_id, post_type: p.post_type,
          text_content: p.text_content, media: p.media, hashtags: p.hashtags || [], created_at: p.created_at,
          like_count: new Set(likes(p.id).map((l) => l.user_id)).size, comment_count: 0, view_count: 0, save_count: 0,
          liked_by_me: likedBy(p.id, userId), user_profile: { id: p.user_id, username: p.user_id === RORA ? "rora" : `user${p.user_id}` },
          content_family: "image_dominant", layout_family: "masonry", focus_mode: "gallery", score: 1 }));
    }),
    getInteractionsForPost: vi.fn(async ({ postId }) => (tables().rora_comments || []).filter((c) => String(c.post_id) === String(postId))),
    createInteraction: vi.fn(async ({ postId, userId, text }) => {
      const row = { id: 99000 + tables().rora_comments.length, post_id: Number(postId), user_id: Number(userId), text, created_at: T(50) };
      tables().rora_comments.push(row);
      return row;
    }),
    getActivityByDedupeKey: vi.fn(async () => null),
    upsertLikePostActivity: vi.fn(async (row) => { world.activity.push({ kind: "like_post", recipient: row.recipientSubAccId, postId: row.postId }); return { id: 1 }; }),
    upsertCommentPostActivity: vi.fn(async (row) => { world.activity.push({ kind: "comment_post", recipient: row.recipientSubAccId, postId: row.postId }); return { id: 2 }; }),
    addPostToBoard: vi.fn(async ({ boardId, postId }) => { world.boardWrites.push({ boardId: String(boardId), postId: Number(postId) }); return { added: true, postSaveCount: 1 }; }),
    batchInsertImpressions: vi.fn(async () => {}),
    upsertEmbeddingJob: vi.fn(async () => {}),
    // Every taste write the like path can make (applyTasteSignalFromPostInteraction), recorded.
    upsertFeedPostFeatures: vi.fn(async (row) => { world.taste.push(["postFeatures", row?.postId]); }),
    upsertFeedUserTasteEmb: vi.fn(async () => { world.taste.push(["tasteEmb"]); }),
    upsertFeedUserProfile: vi.fn(async () => { world.taste.push(["profile"]); }),
    insertFeedEvent: vi.fn(async () => { world.taste.push(["event"]); }),
    insertTasteUpdateTripwire: vi.fn(async () => { world.taste.push(["tripwire"]); }),
  };
});

const verseService = await import("../verseArch/verseService.js");
const promotion = await import("../verseArch/seedAssetPromotionService.js");
const { resolvePostReportTarget } = await import("../moderationArch/moderation/postReportTarget.js");

// ── The fixture world ──
const RORA = 1, A = 7, B = 8, C = 9;
const PR = 101, PA = 701, PB = 801, PC = 901;
const S1 = "11111111-1111-4111-8111-111111111111";   // already a post (9001): the live state of every eligible image
const S2 = "22222222-2222-4222-8222-222222222222";   // eligible, not a post yet (lazy)
const S3 = "33333333-3333-4333-8333-333333333333";   // blocked by moderation: can never be a post
const S4 = "44444444-4444-4444-8444-444444444444";   // a post (9002) whose seed asset viewer A hid
const S5 = "55555555-5555-4555-8555-555555555555";   // eligible, not a post yet (the first-like race)
const T = (n) => `2026-11-09T00:${String(n).padStart(2, "0")}:00.000Z`;
const persona = (id, user_id) => ({ id, user_id, versetype: "aesthetics", verse_id: null, acc_settings: {}, profiledata: {}, deactivated_at: null });
const asset = (id, n, extra = {}) => ({
  id, verse_type: "aesthetics", source_platform: "pexels", source_asset_id: `pexels-${n}`, status: "processed", moderation_status: "approved",
  feed_eligible: true, promoted_post_id: null, image_url: `https://images.pexels.com/photos/${n}/pexels-photo-${n}.jpeg`,
  source_url: `https://images.pexels.com/photos/${n}/pexels-photo-${n}.jpeg`, source_page_url: `https://www.pexels.com/photo/${n}/`,
  creator_name: `Photographer ${n}`, creator_url: `https://www.pexels.com/@photographer-${n}`, license_type: "Pexels License",
  license_url: "https://www.pexels.com/license/", attribution_text: `Photo by Photographer ${n} on Pexels`, curated_label: "Curated by Rora",
  caption_raw: `[sweep-test] curated ${n}`, tags_raw: ["grunge"], storage_object_key: null, processed_at: T(1), published_at: T(1),
  updated_at: T(1), created_at: T(1), ...extra });
const curatedPost = (id, a, created_at) => ({ id, user_id: RORA, verse_subaccount_id: PR, verse_type: "aesthetics", verse_id: "aesthetics", scope: "verse",
  visibility: "public", post_type: "post", text_content: a.caption_raw, hashtags: ["grunge"], created_at,
  media: [{ id: `seed-${a.id}`, kind: "image", isCover: true, url: a.image_url }], like_count: 0, metadata: { contentOrigin: "seed_asset_promotion" } });

// The four SQL functions, as their bodies decide (live promote_seed_asset_to_post md5 d97f63cd; toggle_like md5
// 8e8d8352; migration 48's ensure_post_like_v1 and carry_seed_asset_likes_v1).
const rpc = {
  promote_seed_asset_to_post: (args, t) => {
    const a = t.verse_seed_assets.find((x) => x.id === args.p_asset_id);
    if (!a) throw Object.assign(new Error(`Seed asset ${args.p_asset_id} not found`), { code: "P0001" });
    if (a.promoted_post_id) return [{ post_id: a.promoted_post_id, created: false }];
    if (a.status !== "processed" || a.moderation_status !== "approved" || a.feed_eligible !== true) {
      throw Object.assign(new Error(`Seed asset ${args.p_asset_id} is not eligible for promotion`), { code: "P0001" });
    }
    const id = 9100 + t.rora_posts.length;
    t.rora_posts.push({ id, user_id: Number(args.p_user_id), verse_subaccount_id: Number(args.p_verse_subaccount_id), verse_type: a.verse_type, scope: "verse",
      verse_id: args.p_verse_id, visibility: "public", post_type: "post", text_content: args.p_caption, media: args.p_media,
      hashtags: args.p_hashtags, metadata: args.p_metadata, like_count: 0, created_at: T(30) });
    a.promoted_post_id = id;
    world.promotions = (world.promotions || 0) + 1;
    return [{ post_id: id, created: true }];
  },
  // Migration 50: promote and, only when it created the post, carry, in ONE transaction. A carry that raises rolls the
  // whole call back (no post, no link), as PostgreSQL does for the RPC's transaction.
  promote_seed_asset_with_likes_v1: (args, t) => {
    const before = { posts: t.rora_posts.length, link: t.verse_seed_assets.find((x) => x.id === args.p_asset_id)?.promoted_post_id ?? null, promotions: world.promotions };
    const [row] = rpc.promote_seed_asset_to_post(args, t);
    if (!row.created) return [{ ...row, carried: 0 }];
    try {
      if (world.carryFailures > 0) { world.carryFailures -= 1; throw Object.assign(new Error("fixture transient failure inside the carry"), { code: "08006" }); }
      return [{ ...row, carried: rpc.carry_seed_asset_likes_v1({ p_asset_id: args.p_asset_id }, t) }];
    } catch (err) {
      t.rora_posts.length = before.posts;
      t.verse_seed_assets.find((x) => x.id === args.p_asset_id).promoted_post_id = before.link;
      world.promotions = before.promotions;
      throw err;
    }
  },
  toggle_like: (args, t) => {
    const existing = t.rora_post_likes.find((l) => String(l.post_id) === String(args.p_post_id) && String(l.user_id) === String(args.p_user_id));
    const post = t.rora_posts.find((p) => String(p.id) === String(args.p_post_id));
    if (existing) { t.rora_post_likes.splice(t.rora_post_likes.indexOf(existing), 1); post.like_count = Math.max(post.like_count - 1, 0); return [{ liked: false, like_count: post.like_count }]; }
    t.rora_post_likes.push({ post_id: Number(args.p_post_id), user_id: Number(args.p_user_id), created_at: T(40) });
    post.like_count += 1;
    return [{ liked: true, like_count: post.like_count }];
  },
  ensure_post_like_v1: (args, t) => {
    if (likedBy(args.p_post_id, args.p_user_id)) return [{ liked: true, inserted: false }];
    t.rora_post_likes.push({ post_id: Number(args.p_post_id), user_id: Number(args.p_user_id), created_at: T(41) });
    t.rora_posts.find((p) => String(p.id) === String(args.p_post_id)).like_count += 1;
    return [{ liked: true, inserted: true }];
  },
  carry_seed_asset_likes_v1: (args, t) => {
    const a = t.verse_seed_assets.find((x) => x.id === args.p_asset_id);
    if (!a?.promoted_post_id) return 0;
    const first = new Map();
    for (const e of t.verse_seed_asset_events.filter((x) => x.asset_id === a.id && x.event_type === "like")) {
      const userId = subOf(e.subaccount_id)?.user_id;
      if (userId != null && (!first.has(userId) || e.created_at < first.get(userId))) first.set(userId, e.created_at);
    }
    let n = 0;
    for (const [userId, at] of first) {
      if (likedBy(a.promoted_post_id, userId)) continue;
      t.rora_post_likes.push({ post_id: a.promoted_post_id, user_id: userId, created_at: at }); n += 1;
    }
    t.rora_posts.find((p) => p.id === a.promoted_post_id).like_count += n;
    return n;
  },
  // The LIVE get_verse_post (catalog read 9 Nov, md5 2943e622): author-only. For anyone else PostgREST answers the
  // NULL composite as a row of NULLs (PS-FUNC-API-501); the 2.2.8 double looked the post up by id and hid that.
  get_verse_post: (args, t) => {
    const row = t.rora_posts.find((p) => String(p.id) === String(args.p_post_id) && String(p.user_id) === String(args.p_user_id) && p.scope === "verse");
    return row || Object.fromEntries(Object.keys(t.rora_posts[0] || { id: null }).map((k) => [k, null]));
  },
  lifecycle_hidden_subjects: (args, t) => {
    const existing = new Set((args.p_type === "comment" ? t.rora_comments : t.rora_posts).map((p) => String(p.id)));
    return args.p_ids.filter((id) => !existing.has(String(id))).map((subject_id) => ({ subject_id }));
  },
  allowed_contact_content_v1: (args) => args.p_ids,
  // verse_post_detail_v1 (catalog read 9 Nov, md5 d1af9fb0): counts and liked_by_me from the like rows.
  verse_post_detail_v1: (args, t) => {
    const row = t.rora_posts.find((p) => String(p.id) === String(args.p_post_id) && subOf(p.verse_subaccount_id)?.versetype === args.p_verse_type
      && (!stateOf(p.id) || stateOf(p.id).visibility_state === "visible") && (p.visibility == null || p.visibility === "public"));
    if (!row) return [];
    return [{ ...row, like_count: new Set(likes(row.id).map((l) => l.user_id)).size, comment_count: 0, view_count: 0, save_count: 0,
      liked_by_me: likedBy(row.id, args.p_user_id), top_aesthetic: null, top_aesthetic_sim: null, moderation_state: stateOf(row.id)?.visibility_state ?? null,
      has_embedding: false, user_profile: { id: row.user_id, username: row.user_id === RORA ? "rora" : `user${row.user_id}`, name: row.user_id === RORA ? "Rora" : `User ${row.user_id}`, pfp: null } }];
  },
};

function seed() {
  const s1 = asset(S1, 101, { promoted_post_id: 9001 });
  const s4 = asset(S4, 104, { promoted_post_id: 9002 });
  world.mem = createMemoryTables({
    rora: [{ id: RORA, username: "rora", name: "Rora", birth_date: "1990-01-01" }, { id: A, username: "viewer_a", name: "A", birth_date: "1990-01-01" },
      { id: B, username: "viewer_b", name: "B", birth_date: "1990-01-01" }, { id: C, username: "author_c", name: "C", birth_date: "1990-01-01" }],
    verse_sub_accounts: [persona(PR, RORA), persona(PA, A), persona(PB, B), persona(PC, C)],
    verse_seed_assets: [s1, asset(S2, 102), asset(S3, 103, { moderation_status: "blocked", feed_eligible: false, published_at: null }), s4, asset(S5, 105)],
    verse_seed_asset_events: [
      { id: "e1", verse_type: "aesthetics", asset_id: S1, subaccount_id: PB, event_type: "like", metadata: {}, created_at: "2026-05-01T10:00:00.000Z" },
      { id: "e2", verse_type: "aesthetics", asset_id: S2, subaccount_id: PA, event_type: "like", metadata: {}, created_at: "2026-05-02T10:00:00.000Z" },
      { id: "e3", verse_type: "aesthetics", asset_id: S4, subaccount_id: PA, event_type: "hide", metadata: {}, created_at: "2026-05-03T10:00:00.000Z" },
    ],
    rora_posts: [curatedPost(9001, s1, T(10)), curatedPost(9002, s4, T(11)),
      { id: 5001, user_id: C, verse_subaccount_id: PC, verse_type: "aesthetics", verse_id: "aesthetics", scope: "verse", visibility: "public", post_type: "post",
        text_content: "[sweep-test] member post", media: [{ url: "verse-posts/9/5001.png", isCover: true }], like_count: 0, created_at: T(12), metadata: {} }],
    rora_post_likes: [], rora_comments: [], moderation_subject_state: [], verse_boards: [
      { id: 91, name: "B saves", description: "", is_private: false, subaccount_id: PB, verse_type: "aesthetics", created_at: T(2), updated_at: T(2) }],
    verse_board_items: [], verse_seed_asset_features: [], verse_feed_post_features: [], content_reports: [],
  }, { rpc });
  world.activity = []; world.boardWrites = []; world.candidateCalls = []; world.rpcCalls = []; world.promotions = 0;
  world.taste = []; world.carryFailures = 0;
  promotion.resetOfficialAuthorCacheForTests();
}

function call(handler, { viewer, params = {}, query = {}, body = {} }) {
  const sub = subOf(viewer);
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(v) { this.body = v; return this; },
    setHeader() {}, getHeader() {}, set() { return this; } };
  const req = { params, query, body, headers: {}, user: { id: sub.user_id }, session: { user: { id: sub.user_id } },
    verseCtx: { userId: sub.user_id, verseType: "aesthetics", verseId: null, subaccount: sub } };
  return Promise.resolve(handler(req, res)).then(() => res);
}
const settle = () => new Promise((r) => setTimeout(r, 25));
const feed = (viewer, query = {}) => call(verseService.getFeed, { viewer, query });
const focus = (viewer, postId) => call(verseService.getFeedItem, { viewer, query: { postId: String(postId) } });
const like = (viewer, postId) => call(verseService.likeVersePost, { viewer, params: { postId: String(postId) } });
const seedEvent = (viewer, assetId, eventType) => call(verseService.logSeedAssetEvent, { viewer, body: { verseType: "aesthetics", assetId, eventType } });
const carryAll = async () => { for (const a of tables().verse_seed_assets) if (a.promoted_post_id) await world.mem.client.rpc("carry_seed_asset_likes_v1", { p_asset_id: a.id }); };

const CURATION_S1 = {
  contract: "seed_curation_v1", seedAssetId: S1, seedId: `seed:${S1}`, curatedBy: { username: "rora", official: true }, label: "Curated by Rora",
  source: { platform: "pexels", pageUrl: "https://www.pexels.com/photo/101/" },
  creator: { name: "Photographer 101", url: "https://www.pexels.com/@photographer-101" },
  license: { type: "Pexels License", url: "https://www.pexels.com/license/" }, attributionText: "Photo by Photographer 101 on Pexels",
};

const fixture = {};
const FIXTURE = new URL("../../docs/reports/platform-sweep-2026-10/server/contracts/pexels-as-posts-2026-11-09.fixtures.json", import.meta.url);
beforeEach(seed);

describe("feed: each image once, as the post, with its credit", () => {
  test("a curated post carries `curation`; a member's post does not; no seed id is served", async () => {
    const r = await feed(PB);
    expect(r.statusCode).toBe(200);
    const byId = new Map(r.body.items.map((i) => [Number(i.id), i]));
    expect([...byId.keys()].sort()).toEqual([5001, 9001, 9002]);
    expect(byId.get(9001).curation).toEqual(CURATION_S1);
    expect(byId.get(9001).user_profile.username).toBe("rora");
    expect(byId.get(5001).curation).toBeUndefined();
    for (const item of r.body.items) {
      expect(String(item.id)).toMatch(/^\d+$/);
      // An older client recognises a seed item by these top-level fields; a curated post must not look like one.
      for (const legacy of ["seedAssetId", "seed_asset_id", "assetId", "asset_id", "contentOrigin", "entityType", "entity_type"]) expect(item[legacy]).toBeUndefined();
    }
    // Each image once: no two items share a cover image or a seed asset.
    const covers = r.body.items.map((i) => i.media?.[0]?.url);
    expect(new Set(covers).size).toBe(covers.length);
    fixture.feedPage = r.body.items.filter((i) => [9001, 5001].includes(Number(i.id)));
  });

  test("a seed asset the viewer hid keeps its post out (taste signal); others still see it", async () => {
    expect((await feed(PA)).body.items.map((i) => Number(i.id)).sort()).toEqual([5001, 9001]);
    expect((await feed(PB)).body.items.map((i) => Number(i.id))).toContain(9002);
  });

  test("an older client's `seed:` exclude id hides that image's post; the page is not emptied", async () => {
    const r = await feed(PB, { excludeIds: `seed:${S1},5001,not-an-id` });
    expect(r.statusCode).toBe(200);
    expect(r.body.items.map((i) => Number(i.id))).toEqual([9002]);
    expect(world.candidateCalls.at(-1)).toEqual([5001, 9001]);
    // Negative control: what the route passed before (the raw strings) becomes a null element on the wire, and the
    // live predicate then drops every row.
    const { fetchFeedCandidates } = await import("../verseArch/verseModel.js");
    expect(await fetchFeedCandidates({ userId: B, verseType: "aesthetics", excludeIds: [`seed:${S1}`, "5001"].map(Number) })).toEqual([]);
  });
});

describe("Post Focus and the seed identity map", () => {
  test("the curated post's focus carries its credit; `seed:<uuid>` opens the same post", async () => {
    const byPost = await focus(PB, 9001);
    expect(byPost.statusCode).toBe(200);
    expect(byPost.body.post.curation).toEqual(CURATION_S1);
    const bySeed = await focus(PB, `seed:${S1}`);
    expect(bySeed.statusCode).toBe(200);
    expect(Number(bySeed.body.post.id)).toBe(9001);
    expect(bySeed.body.post.curation).toEqual(CURATION_S1);
    expect(world.promotions).toBe(0);
    expect((await focus(PB, 5001)).body.post.curation).toBeUndefined();
    fixture.focus = { post: byPost.body.post, focus: byPost.body.focus };
  });

  test("clear 4xx: a seed asset that cannot be a post, a malformed seed id, a seed id on a post route", async () => {
    const blocked = await focus(PB, `seed:${S3}`);
    expect([blocked.statusCode, blocked.body.error]).toEqual([404, "Curated item not available"]);
    expect((await focus(PB, "seed:not-a-uuid")).statusCode).toBe(400);
    const onPostRoute = await like(PB, `seed:${S1}`);
    expect([onPostRoute.statusCode, onPostRoute.body.error]).toEqual([400, "Invalid postId"]);
    expect(tables().verse_seed_assets.find((a) => a.id === S3).promoted_post_id).toBeNull();
    fixture.unavailableSeed = { status: blocked.statusCode, body: { error: blocked.body.error } };
  });

  test("reading a seed item answers the post it already is, and never makes one", async () => {
    const linked = await call(verseService.getSeedAssetItem, { viewer: PB, query: { assetId: S1 } });
    expect([linked.statusCode, linked.body.postId, linked.body.asset.postId]).toEqual([200, 9001, 9001]);
    const notYet = await call(verseService.getSeedAssetItem, { viewer: PB, query: { assetId: S2 } });
    expect([notYet.statusCode, notYet.body.postId]).toEqual([200, null]);
    expect(world.promotions).toBe(0);
    fixture.seedItem = { postId: linked.body.postId, assetPostId: linked.body.asset.postId };
  });
});

describe("likes: carried over, then like AND unlike like any post", () => {
  test("an existing one-way seed like shows on the post (likedByMe, count) once carried; unlike and like again", async () => {
    expect((await focus(PB, 9001)).body.post.liked_by_me).toBe(false);
    await carryAll();
    const carried = likes(9001);
    expect(carried).toEqual([{ post_id: 9001, user_id: B, created_at: "2026-05-01T10:00:00.000Z" }]); // dated at the seed like
    const after = await focus(PB, 9001);
    expect([after.body.post.liked_by_me, after.body.post.like_count]).toEqual([true, 1]);
    expect((await feed(PB)).body.items.find((i) => Number(i.id) === 9001)).toMatchObject({ liked_by_me: true, like_count: 1 });
    expect((await focus(PA, 9001)).body.post).toMatchObject({ liked_by_me: false, like_count: 1 });
    fixture.carriedLikeFocus = { liked_by_me: after.body.post.liked_by_me, like_count: after.body.post.like_count };

    const unlike = await like(PB, 9001);
    expect(unlike.statusCode).toBe(200);
    expect(unlike.body.payload).toMatchObject({ liked: false, like_count: 0 });
    expect(unlike.body.counts.likeCount).toBe(0);
    expect((await focus(PB, 9001)).body.post).toMatchObject({ liked_by_me: false, like_count: 0 });
    const relike = await like(PB, 9001);
    expect(relike.body.payload).toMatchObject({ liked: true, like_count: 1 });
    fixture.unlike = { message: unlike.body.message, payload: unlike.body.payload, counts: unlike.body.counts };
    fixture.relike = { message: relike.body.message, payload: relike.body.payload, counts: relike.body.counts };
    // A second carry never doubles a like (ON CONFLICT DO NOTHING). It runs once per post in production (migration 49
    // refuses a second run; the API carries only at creation), because toggle_like keeps no record of an unlike.
    await carryAll();
    expect(likes(9001).length).toBe(1);
  });
});

describe("an older client's seed-event like: the post is made on first use, liked once, never unliked", () => {
  test("first like makes exactly one post, carries the earlier seed like, answers postId and the post's counts", async () => {
    const first = await seedEvent(PA, S2, "like");
    expect(first.statusCode).toBe(200);
    const postId = tables().verse_seed_assets.find((a) => a.id === S2).promoted_post_id;
    expect(postId).toBeGreaterThan(0);
    expect(first.body).toMatchObject({ ok: true, postId, state: { likedByMe: true }, payload: { liked: true, like_count: 1 }, counts: { likeCount: 1 } });
    // A's own earlier one-way seed like was carried at creation, so this like found it already there.
    expect(first.body.duplicate).toBe(true);
    expect(likes(postId)).toEqual([{ post_id: postId, user_id: A, created_at: "2026-05-02T10:00:00.000Z" }]);
    const post = tables().rora_posts.find((p) => p.id === postId);
    expect(post).toMatchObject({ user_id: RORA, verse_subaccount_id: PR });
    expect(post.metadata.seedAsset).toMatchObject({ id: S2, sourcePlatform: "pexels", creatorName: "Photographer 102", licenseUrl: "https://www.pexels.com/license/" });
    expect(post.media[0]).toMatchObject({ id: `seed-${S2}`, url: "https://images.pexels.com/photos/102/pexels-photo-102.jpeg" });
    // The same post from now on: the focus by seed id, the credit, the feed (once).
    const opened = await focus(PB, `seed:${S2}`);
    expect(Number(opened.body.post.id)).toBe(postId);
    expect(opened.body.post.curation.seedAssetId).toBe(S2);
    const page = (await feed(PB)).body.items;
    expect(page.filter((i) => i.curation?.seedAssetId === S2).length).toBe(1);
    // A repeat (a resend or a double tap) changes nothing and never unlikes.
    const repeat = await seedEvent(PA, S2, "like");
    expect(repeat.body).toMatchObject({ ok: true, duplicate: true, postId, state: { likedByMe: true }, counts: { likeCount: 1 } });
    expect(world.promotions).toBe(1);
    expect(world.rpcCalls.filter((n) => n === "toggle_like")).toEqual([]);
    fixture.seedEventLike = { body: { ...first.body, traceId: "<trace>" } };
  });

  test("two first likes on one asset make one post (the RPC's row lock; on PostgreSQL in the pgproof)", async () => {
    const [x, y] = await Promise.all([seedEvent(PA, S5, "like"), seedEvent(PB, S5, "like")]);
    expect([x.statusCode, y.statusCode]).toEqual([200, 200]);
    expect(x.body.postId).toBe(y.body.postId);
    expect(tables().rora_posts.filter((p) => p.media?.[0]?.id === `seed-${S5}`).length).toBe(1);
    expect(likes(x.body.postId).map((l) => l.user_id).sort()).toEqual([A, B]);
    // The authoritative count, read sequentially. (Each response's own after-commit counts come from a lazy dynamic
    // import that vitest's module mock can resolve to the real module when two requests import it at the same moment,
    // which made this assertion timing-dependent; Node caches the import in production.)
    expect((await focus(PB, x.body.postId)).body.post.like_count).toBe(2);
  });

  test("an asset that cannot be a post answers 409 seed_asset_unavailable and makes nothing", async () => {
    const r = await seedEvent(PB, S3, "like");
    expect(r.statusCode).toBe(409);
    expect(r.body).toMatchObject({ code: "seed_asset_unavailable", postId: null });
    expect(world.promotions).toBe(0);
    fixture.seedEventUnavailable = { status: r.statusCode, body: { error: r.body.error, code: r.body.code, postId: r.body.postId } };
  });

  test("view/save/hide stay seed signals and answer the post id", async () => {
    const r = await seedEvent(PB, S1, "save");
    expect(r.body).toMatchObject({ ok: true, postId: 9001, state: { savedByMe: true } });
    expect(tables().verse_seed_asset_events.filter((e) => e.event_type === "save").length).toBe(1);
  });
});

describe("comments, boards, reports: the curated post's id, like any post; the official account is never notified", () => {
  test("a like notifies a member author but never the official account", async () => {
    await like(PB, 5001);
    await like(PB, 9001);
    await settle();
    expect(world.activity).toEqual([{ kind: "like_post", recipient: PC, postId: 5001 }]);
  });

  test("a comment on the curated post is created by the same handler; only the member author is notified", async () => {
    const onCurated = await call(verseService.createVersePostComment, { viewer: PB, params: { postId: "9001" }, body: { text: "[sweep-test] nice" } });
    expect(onCurated.statusCode).toBe(200);
    expect(onCurated.body.counts.commentCount).toBe(1);
    fixture.commentCreate = { request: { method: "POST", path: "/verses/posts/9001/comments", body: { text: "[sweep-test] nice" } }, status: onCurated.statusCode, body: onCurated.body };
    await call(verseService.createVersePostComment, { viewer: PB, params: { postId: "5001" }, body: { text: "[sweep-test] nice" } });
    await settle();
    expect(world.activity).toEqual([{ kind: "comment_post", recipient: PC, postId: 5001 }]);
  });

  test("the comment, like and report routes are the ordinary post routes (screening and holds included)", () => {
    const routes = fs.readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
    expect(routes).toContain('router.post("/posts/:postId/comments", requireAuth, rateLimit("comment", 60, 20), validate(createVerseCommentSchema), screenTextBeforeWrite("verse_comment", ["text"]), attachVerseRuntimeContext, verseService.createVersePostComment);');
    expect(routes).toContain('router.post("/posts/:postId/like", requireAuth, attachVerseRuntimeContext, verseService.likeVersePost);');
    // No seed branch on any post route: a seed id there is a clear 400 (asserted above).
    expect(fs.readFileSync(new URL("../moderationArch/moderation/postReportTarget.js", import.meta.url), "utf8")).not.toMatch(/seed/i);
  });

  test("a save to a board takes the curated post id", async () => {
    const r = await call(verseService.addPostToBoard, { viewer: PB, params: { boardId: "91" }, body: { postId: 9001 } });
    expect(r.statusCode).toBe(200);
    expect(world.boardWrites).toEqual([{ boardId: "91", postId: 9001 }]);
    fixture.boardSave = { request: { method: "POST", path: "/verses/boards/91/items", body: { postId: 9001 } }, status: r.statusCode, body: r.body };
  });

  test("a report resolves the curated post as a Verse post", async () => {
    expect(await resolvePostReportTarget("9001", B, PB)).toEqual({ subjectId: "9001", originArchitecture: "verse", verseType: "aesthetics", reporterSubaccountId: PB });
  });
});

describe("iMac #2308: the seed-event like keeps the like route's authority (778) and never loses a carry (779)", () => {
  const writesTo = (table) => world.mem.writes.filter((w) => w.table === table && w.op !== "select").length;
  test("control: an allowed seed-event like writes the like and its taste signal", async () => {
    const r = await seedEvent(PB, S1, "like");
    await settle();
    expect(r.statusCode).toBe(200);
    expect(likes(9001).map((l) => l.user_id)).toEqual([B]);
    expect(world.taste.length).toBeGreaterThan(0);
  });

  test("778: a private official account denies the seed like exactly like the like route (403), with no write", async () => {
    const m = await import("../verseArch/verseModel.js");
    m.getVerseSettingsForSubAccId.mockImplementation(async ({ subAccId }) => (Number(subAccId) === PR ? { privacy: { accountPrivate: true } } : {}));
    try {
      const ordinary = await like(PB, 9001);
      const seed = await seedEvent(PB, S1, "like");
      await settle();
      expect([ordinary.statusCode, seed.statusCode]).toEqual([403, 403]);
      expect(seed.body).toMatchObject({ error: "Account is private" });
      expect(Object.keys(seed.body).sort()).toEqual(Object.keys(ordinary.body).sort());
      expect(likes(9001)).toEqual([]);
      expect(writesTo("rora_post_likes")).toBe(0);
      expect(world.taste).toEqual([]);
      fixture.seedEventPrivate = { status: seed.statusCode, body: { error: seed.body.error, privacy: seed.body.privacy } };
    } finally {
      m.getVerseSettingsForSubAccId.mockImplementation(async () => ({}));
    }
  });

  test("778: a contact denial (block) denies the seed like as unavailable (409), with no write", async () => {
    const original = world.mem.client.rpc;
    world.mem.client.rpc = (name, args) => (name === "allowed_contact_content_v1" ? Promise.resolve({ data: [], error: null }) : original(name, args));
    try {
      const ordinary = await like(PB, 9001);
      const seed = await seedEvent(PB, S1, "like");
      await settle();
      expect([ordinary.statusCode, seed.statusCode]).toEqual([404, 409]);
      expect(seed.body).toMatchObject({ code: "seed_asset_unavailable", postId: null });
      expect(likes(9001)).toEqual([]);
      expect(world.taste).toEqual([]);
    } finally {
      world.mem.client.rpc = original;
    }
  });

  test("778: a held curated post denies the seed like as unavailable (409), with no write", async () => {
    tables().moderation_subject_state.push({ subject_type: "post", subject_id: "9001", visibility_state: "quarantined", decision_state: "pending_review", owner_user_id: RORA, metadata: {} });
    const seed = await seedEvent(PB, S1, "like");
    await settle();
    expect(seed.statusCode).toBe(409);
    expect(likes(9001)).toEqual([]);
    expect(world.taste).toEqual([]);
  });

  test("779: a carry that fails inside the first use commits nothing; the retry makes the post AND carries", async () => {
    world.carryFailures = 1;
    const first = await seedEvent(PB, S2, "like");
    expect(first.statusCode).toBe(503);
    expect(first.body).toMatchObject({ code: "seed_post_unavailable", postId: null });
    expect(tables().verse_seed_assets.find((a) => a.id === S2).promoted_post_id).toBeNull();
    expect(tables().rora_posts.filter((p) => p.media?.[0]?.id === `seed-${S2}`)).toEqual([]);
    expect(tables().rora_post_likes).toEqual([]);
    const retry = await seedEvent(PB, S2, "like");
    expect(retry.statusCode).toBe(200);
    const postId = retry.body.postId;
    expect(likes(postId).map((l) => [l.user_id, l.created_at])).toEqual([[A, "2026-05-02T10:00:00.000Z"], [B, T(41)]]);
    const opened = await focus(PA, `seed:${S2}`);
    expect(opened.body.post).toMatchObject({ liked_by_me: true, like_count: 2 });
    fixture.carryRecovered = { first: { status: first.statusCode, body: { error: first.body.error, code: first.body.code, postId: first.body.postId } },
      retry: { status: retry.statusCode, postId: retry.body.postId, counts: retry.body.counts }, historicalLiker: { liked_by_me: true, like_count: 2 } };
  });

  test("779: a later explicit unlike stays an unlike: an existing post is never carried again", async () => {
    const made = await seedEvent(PB, S2, "like");
    const postId = made.body.postId;
    expect(likedBy(postId, A)).toBe(true);                          // carried at creation
    expect((await like(PA, postId)).body.payload.liked).toBe(false); // A unlikes through the post route
    for (const viewer of [PB, PA]) await seedEvent(viewer, S2, "save"); // later seed traffic
    await seedEvent(PB, S2, "like");                                // a repeat first-use call: created=false
    await focus(PB, `seed:${S2}`);
    expect(likedBy(postId, A)).toBe(false);
    expect((await focus(PA, postId)).body.post).toMatchObject({ liked_by_me: false, like_count: 1 });
    expect(world.promotions).toBe(1);
  });

  test("reviewer #2308 probe, as written: carry failures can no longer strand a historical liker", async () => {
    // The iMac's third probe injected a failure into a separate carry RPC. The API no longer calls one (the carry is
    // inside promote_seed_asset_with_likes_v1), so the injection never fires and the liker is carried.
    const original = world.mem.client.rpc; let failures = 1, carries = 0;
    world.mem.client.rpc = (name, args) => {
      if (name === "carry_seed_asset_likes_v1") { carries++; if (failures-- > 0) return Promise.resolve({ data: null, error: { code: "08006", message: "fixture transient failure" } }); }
      return original(name, args);
    };
    try {
      await seedEvent(PB, S2, "like"); await seedEvent(PB, S2, "like");
      const opened = await focus(PA, `seed:${S2}`);
      expect(opened.body.post.liked_by_me).toBe(true);
      expect(carries).toBe(0);
    } finally {
      world.mem.client.rpc = original;
    }
  });
});

test("android contract fixtures (RORA_WRITE_FIXTURE=1 rewrites them)", () => {
  const scrub = (v) => JSON.parse(JSON.stringify(v, (k, x) => (k === "traceId" ? "<trace>" : x)));
  const body = `${JSON.stringify(scrub({ contract: "pexels-as-posts-2026-11-09.2", curation: CURATION_S1, ...fixture }), null, 2)}\n`;
  if (process.env.RORA_WRITE_FIXTURE === "1") fs.writeFileSync(FIXTURE, body);
  expect(fs.readFileSync(FIXTURE, "utf8")).toBe(body);
});
