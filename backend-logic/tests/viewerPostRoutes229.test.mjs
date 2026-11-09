/**
 * PS-FUNC-API-501 (round 2.2.9; release finding #2328 on R2.2.8 dd94c0f1). The viewer post routes looked the post up
 * through the live get_verse_post, which answers ONLY the caller's own post (an all-NULL row for anyone else), so a
 * like, comment, view, watch, board save or saves read on another person's post answered 404 (since e5e33529).
 *
 * The get_verse_post double here is the LIVE body (catalog md5 2943e622): author-only, NULL row otherwise. So the old
 * code fails this file (negative control in the report) and the fix (loadPostForViewer: by id, lifecycle-filtered) is
 * proven through the REAL handlers, with every gate kept:
 *   - as another member, on a member's public post AND an @rora Pexels post: like then unlike, comment, edit and
 *     delete the own comment, read comments, board save then unsave, saves reads, view;
 *   - refused, with NO write: a private account (403, the like route's body), an Only-me, held or removed post (404),
 *     a blocked author (404), a hidden author (pending deletion: 404);
 *   - author paths unchanged: the author acts on their own held post; the composer's edit read stays author-only.
 *
 * Run: SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=ci-fixture-key npx vitest run tests/viewerPostRoutes229.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { createMemoryTables } from "./helpers/memoryTables.mjs";

const world = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/viewer-post-routes.env";
  process.env.SUPABASE_URL ||= "https://db.viewer-post-routes.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "viewer-post-routes-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.viewer-post-routes.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "viewer-post-routes-reference-secret";
  return { mem: null, writes: [], private: new Set(), blocked: new Set(), hidden: new Set() };
});

vi.mock("../shared/db.js", () => ({
  supabase: { from: (...a) => world.mem.client.from(...a), rpc: (n, a) => world.mem.client.rpc(n, a) },
  query: () => { throw new Error("unexpected legacy SQL"); },
}));
vi.mock("../roraArch/services/postCountsService.js", () => ({ postCounts: { read: async (ids) => ({
  items: ids.map((postId) => ({ postId: String(postId), counts: {
    postId: String(postId),
    likeCount: world.mem.tables.rora_post_likes.filter((l) => String(l.post_id) === String(postId)).length,
    commentCount: world.mem.tables.rora_comments.filter((c) => String(c.post_id) === String(postId)).length,
    shareCount: 0, measuredAt: "2026-11-09T00:00:00.000Z" } })),
}) } }));
// The owned-comment mutation (its rpcs are not under test): only the comment's own author may change it.
vi.mock("../shared/commentMutationModel.js", () => ({ mutateOwnedComment: async ({ commentId, postId, userId, text, operation }) => {
  const rows = world.mem.tables.rora_comments;
  const i = rows.findIndex((c) => String(c.id) === String(commentId) && String(c.post_id) === String(postId) && String(c.user_id) === String(userId));
  if (i < 0) return { outcome: "not_found" };
  world.writes.push(`comment:${operation}`);
  if (operation === "delete") { rows.splice(i, 1); return { outcome: "deleted", result: { id: commentId } }; }
  rows[i] = { ...rows[i], text }; return { outcome: "updated", result: rows[i] };
} }));

const tables = () => world.mem.tables;
const subOf = (id) => tables().verse_sub_accounts.find((s) => String(s.id) === String(id)) || null;
vi.mock("../verseArch/verseModel.js", async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    fetchSubAccountById: vi.fn(async ({ subAccId }) => subOf(subAccId)),
    fetchSubAccountUser: vi.fn(async (userId, versetype) => tables().verse_sub_accounts.find((x) => Number(x.user_id) === Number(userId) && x.versetype === versetype) || null),
    fetchSubAccountsByIds: vi.fn(async ({ subAccIds }) => subAccIds.map(subOf).filter(Boolean)),
    getVerseSettingsForSubAccId: vi.fn(async ({ subAccId }) => (world.private.has(Number(subAccId)) ? { privacy: { accountPrivate: true } } : {})),
    getVerseSettingsRowsForUsers: vi.fn(async () => []),
    fetchVerseById: vi.fn(async () => ({ verse_id: 1, is_predefined: true, owner_user_id: null })),
    fetchActiveMembership: vi.fn(async () => null),
    fetchActiveMembershipBySubAccId: vi.fn(async () => null),
    getFollowedSubaccountIds: vi.fn(async () => []),
    findDirectDmThreadIdBetweenRpc: vi.fn(async () => null),
    getInteractionsForPost: vi.fn(async ({ postId }) => tables().rora_comments.filter((c) => String(c.post_id) === String(postId))),
    createInteraction: vi.fn(async ({ postId, userId, text }) => {
      const row = { id: 70000 + tables().rora_comments.length, post_id: Number(postId), user_id: Number(userId), text, created_at: "2026-11-09T00:30:00.000Z" };
      tables().rora_comments.push(row); world.writes.push("comment:create"); return row;
    }),
    getActivityByDedupeKey: vi.fn(async () => null),
    upsertLikePostActivity: vi.fn(async () => ({ id: 1 })),
    upsertCommentPostActivity: vi.fn(async () => ({ id: 2 })),
    addPostToBoard: vi.fn(async ({ postId }) => { world.writes.push(`board:add:${postId}`); return { added: true, postSaveCount: 1 }; }),
    removePostFromBoard: vi.fn(async ({ postId }) => { world.writes.push(`board:remove:${postId}`); return { removed: true, postSaveCount: 0 }; }),
    getPostSaves: vi.fn(async () => []),
    batchInsertImpressions: vi.fn(async () => {}),
    upsertEmbeddingJob: vi.fn(async () => {}),
    upsertFeedPostFeatures: vi.fn(async () => {}),
    upsertFeedUserTasteEmb: vi.fn(async () => {}),
    upsertFeedUserProfile: vi.fn(async () => {}),
    insertFeedEvent: vi.fn(async () => {}),
    insertTasteUpdateTripwire: vi.fn(async () => {}),
  };
});

const verseService = await import("../verseArch/verseService.js");

const RORA = 1, A = 7, B = 8, C = 9, D = 10, H = 11;
const PR = 101, PA = 701, PB = 801, PC = 901, PD = 1001, PH = 1101;
const T = (n) => `2026-11-09T00:${String(n).padStart(2, "0")}:00.000Z`;
const persona = (id, user_id) => ({ id, user_id, versetype: "aesthetics", verse_id: null, acc_settings: {}, profiledata: {}, deactivated_at: null });
const post = (id, user_id, verse_subaccount_id, extra = {}) => ({ id, user_id, verse_subaccount_id, verse_type: "aesthetics", verse_id: "aesthetics",
  scope: "verse", visibility: "public", post_type: "post", text_content: `[sweep-test] post ${id}`, hashtags: [], like_count: 0,
  media: [{ url: `verse-posts/${user_id}/${id}.png`, isCover: true }], metadata: {}, created_at: T(id % 50), ...extra });
const state = (id, visibility_state, decision_state) => ({ subject_type: "post", subject_id: String(id), visibility_state, decision_state, owner_user_id: A, metadata: {} });

function seed() {
  const posts = [
    post(9001, RORA, PR, { metadata: { contentOrigin: "seed_asset_promotion" } }),   // @rora Pexels post
    post(5001, A, PA),                                                                // a member's public post
    post(5002, A, PA, { visibility: "private" }),                                     // Only-me
    post(5003, A, PA),                                                                // held by its checks
    post(5004, A, PA),                                                                // removed by moderation
    post(6001, C, PC),                                                                // C's account is private
    post(7001, D, PD),                                                                // D and B block each other
    post(8001, H, PH),                                                                // H is pending deletion (hidden)
  ];
  world.mem = createMemoryTables({
    rora: [RORA, A, B, C, D, H].map((id) => ({ id, username: id === RORA ? "rora" : `user${id}`, name: `User ${id}`, birth_date: "1990-01-01" })),
    verse_sub_accounts: [persona(PR, RORA), persona(PA, A), persona(PB, B), persona(PC, C), persona(PD, D), persona(PH, H)],
    rora_posts: posts,
    moderation_subject_state: [state(5003, "soft_hidden", "pending_review"), state(5004, "removed", "actioned")],
    rora_post_likes: [], rora_comments: [{ id: 300, post_id: 5001, user_id: C, text: "[sweep-test] someone else", created_at: T(1) }],
    verse_boards: [{ id: 91, name: "B saves", description: "", is_private: false, subaccount_id: PB, verse_type: "aesthetics", created_at: T(2), updated_at: T(2) }],
    verse_board_items: [], verse_feed_post_features: [], verse_seed_assets: [],
  }, { rpc: {
    // The LIVE get_verse_post (catalog read 9 Nov, md5 2943e622): author-only; anyone else gets a row of NULLs.
    get_verse_post: (args, t) => t.rora_posts.find((p) => String(p.id) === String(args.p_post_id) && String(p.user_id) === String(args.p_user_id) && p.scope === "verse")
      || Object.fromEntries(Object.keys(t.rora_posts[0]).map((k) => [k, null])),
    toggle_like: (args, t) => {
      const i = t.rora_post_likes.findIndex((l) => String(l.post_id) === String(args.p_post_id) && String(l.user_id) === String(args.p_user_id));
      if (i >= 0) { t.rora_post_likes.splice(i, 1); world.writes.push("like:remove"); return [{ liked: false, like_count: 0 }]; }
      t.rora_post_likes.push({ post_id: Number(args.p_post_id), user_id: Number(args.p_user_id), created_at: T(40) }); world.writes.push("like:add");
      return [{ liked: true, like_count: 1 }];
    },
    record_post_view: (args) => { world.writes.push(`view:${args.p_post_id}`); return [{ recorded: true }]; },
    lifecycle_hidden_subjects: (args, t) => args.p_ids.filter((id) => {
      const p = t.rora_posts.find((x) => String(x.id) === String(id));
      return !p || world.hidden.has(Number(p.user_id));
    }).map((subject_id) => ({ subject_id })),
    allowed_contact_content_v1: (args, t) => args.p_ids.filter((id) => {
      const owner = t.rora_posts.find((x) => String(x.id) === String(id))?.user_id;
      return !world.blocked.has(`${args.p_viewer}:${owner}`);
    }),
  } });
  world.writes = [];
  world.private = new Set([PC]);
  world.blocked = new Set([`${B}:${D}`, `${D}:${B}`]);
  world.hidden = new Set([H]);
}

function call(handler, { viewer, params = {}, query = {}, body = {} }) {
  const sub = subOf(viewer);
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(v) { this.body = v; return this; }, setHeader() {}, getHeader() {}, set() { return this; } };
  const req = { params, query, body, headers: {}, user: { id: sub.user_id }, session: { user: { id: sub.user_id } },
    verseCtx: { userId: sub.user_id, verseType: "aesthetics", verseId: null, subaccount: sub } };
  return Promise.resolve(handler(req, res)).then(() => res);
}
const settle = () => new Promise((r) => setTimeout(r, 25));
const like = (viewer, postId) => call(verseService.likeVersePost, { viewer, params: { postId: String(postId) } });
const comment = (viewer, postId, text = "[sweep-test] nice") => call(verseService.createVersePostComment, { viewer, params: { postId: String(postId) }, body: { verseType: "aesthetics", text } });
const readComments = (viewer, postId) => call(verseService.getVersePostComments, { viewer, params: { postId: String(postId) } });
const editComment = (viewer, postId, commentId, text) => call(verseService.editVersePostComment, { viewer, params: { postId: String(postId), commentId: String(commentId) }, body: { text } });
const deleteComment = (viewer, postId, commentId) => call(verseService.deleteVersePostComment, { viewer, params: { postId: String(postId), commentId: String(commentId) } });
const view = (viewer, postId) => call(verseService.viewVersePost, { viewer, params: { postId: String(postId) } });
const save = (viewer, postId) => call(verseService.addPostToBoard, { viewer, params: { boardId: "91" }, body: { postId } });
const unsave = (viewer, postId) => call(verseService.removePostFromBoard, { viewer, params: { boardId: "91", postId: String(postId) } });
const saves = (viewer, postId) => call(verseService.getPostSaves, { viewer, params: { postId: String(postId) } });
const mySaves = (viewer, postId) => call(verseService.getMyBoardSavesForPost, { viewer, query: { postId: String(postId) } });

beforeEach(seed);

describe("PS-FUNC-API-501: another member acts on posts they did not write", () => {
  test.each([[5001, "a member's public post"], [9001, "an @rora Pexels post"]])("post %s (%s): like then unlike, comment, edit and delete the own comment, read, save then unsave, saves reads, view", async (postId) => {
    const liked = await like(PB, postId);
    expect([liked.statusCode, liked.body.payload?.liked]).toEqual([200, true]);
    const unliked = await like(PB, postId);
    expect([unliked.statusCode, unliked.body.payload?.liked]).toEqual([200, false]);
    const made = await comment(PB, postId);
    expect(made.statusCode).toBe(200);
    const commentId = made.body.comment.id;
    expect((await readComments(PB, postId)).statusCode).toBe(200);
    const edited = await editComment(PB, postId, commentId, "[sweep-test] nicer");
    expect(edited.statusCode).toBe(200);
    const removed = await deleteComment(PB, postId, commentId);
    expect([removed.statusCode, removed.body.deleted]).toEqual([200, true]);
    expect((await save(PB, postId)).statusCode).toBe(200);
    expect((await saves(PB, postId)).statusCode).toBe(200);
    expect((await mySaves(PB, postId)).statusCode).toBe(200);
    expect((await unsave(PB, postId)).statusCode).toBe(200);
    expect((await view(PB, postId)).statusCode).toBe(200);
    await settle();
    expect(world.writes).toEqual(["like:add", "like:remove", "comment:create", "comment:edit", "comment:delete", `board:add:${postId}`, `board:remove:${postId}`, `view:${postId}`]);
  });

  test("another member's comment stays theirs: B cannot edit or delete C's comment (owned-comment rule unchanged)", async () => {
    expect((await editComment(PB, 5001, 300, "[sweep-test] hijack")).statusCode).toBe(404);
    expect((await deleteComment(PB, 5001, 300)).statusCode).toBe(404);
    expect(world.writes).toEqual([]);
  });
});

describe("PS-FUNC-API-501: every gate is kept, and a refusal writes nothing", () => {
  const every = async (postId) => ({
    like: await like(PB, postId), comment: await comment(PB, postId), read: await readComments(PB, postId),
    edit: await editComment(PB, postId, 300, "x"), del: await deleteComment(PB, postId, 300),
    save: await save(PB, postId), saves: await saves(PB, postId), mySaves: await mySaves(PB, postId), view: await view(PB, postId),
  });
  test("a private account: the like route's 403 (and the same on comment and save), no write", async () => {
    const r = await every(6001);
    expect([r.like.statusCode, r.comment.statusCode, r.save.statusCode, r.saves.statusCode, r.view.statusCode]).toEqual([403, 403, 403, 403, 403]);
    expect(r.like.body).toMatchObject({ error: "Account is private" });
    await settle();
    expect(world.writes).toEqual([]);
  });
  test.each([[5002, "Only-me"], [5003, "held by its checks"], [5004, "removed"], [7001, "a blocked author"], [8001, "a hidden author (pending deletion)"]])("post %s (%s): 404 on every route, no write", async (postId) => {
    const r = await every(postId);
    for (const [name, res] of Object.entries(r)) expect([name, res.statusCode]).toEqual([name, 404]);
    await settle();
    expect(world.writes).toEqual([]);
    expect(tables().rora_post_likes).toEqual([]);
  });
  test("a post that does not exist: 404, no write", async () => {
    expect((await like(PB, 999999)).statusCode).toBe(404);
    expect((await comment(PB, 999999)).statusCode).toBe(404);
    expect(world.writes).toEqual([]);
  });
});

describe("author paths unchanged", () => {
  test("the author acts on their own held post; the composer's edit read stays author-only", async () => {
    const own = await like(PA, 5003);
    expect([own.statusCode, own.body.payload?.liked]).toEqual([200, true]);
    const get = (viewer, postId) => call(verseService.getAestheticPost, { viewer, query: { postId: String(postId) } });
    expect((await get(PA, 5001)).statusCode).toBe(200);
    expect((await get(PB, 5001)).statusCode).toBe(404);
  });
  test("the routes that read the post for the AUTHOR still use get_verse_post; every viewer route uses the by-id lookup", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    const fnOf = (index) => [...src.slice(0, index).matchAll(/(?:^|\n)(?:export )?async function ([A-Za-z0-9_]+)/g)].at(-1)?.[1];
    const authorOnly = [...src.matchAll(/verseModel\.getVersePost\(/g)].map((m) => fnOf(m.index)).sort();
    expect(authorOnly).toEqual(["fetchAuthorHeldPostDetail", "getAestheticPost", "projectTextOperationPost", "updateAestheticPost", "updateAestheticPost", "updateAestheticPost"]);
    const viewer = [...new Set([...src.matchAll(/(?<!function )loadPostForViewer\(/g)].map((m) => fnOf(m.index)))].sort();
    expect(viewer).toEqual(["addPostToBoard", "applyTasteSignalFromPostInteraction", "createVersePostComment", "getMyBoardSavesForPost", "getPostSaves", "getVersePostComments", "getWatchPostItem", "likeSeedAssetAsPost", "likeVersePost", "logFeedEvent", "mutateVersePostComment", "viewVersePost"]);
  });
});
