/**
 * PS-SEC-API-071 (P1) and the R222-A1/A2 held-post reads (release 2.2.3).
 *
 * Both ways, on one fixture world:
 *   - the AUTHOR reads every own post (held, Only-me, under a person's review) on their own persona profile list,
 *     in Post Focus (GET /verses/feed/item) and on their own boards; a removed own post carries its notice;
 *   - ANY OTHER viewer (another member, the self-Verse owner, a non-member, a blocked account) receives only what
 *     the Verse feed and Post Focus would give them, on the persona list, its page/offset/total, the profile
 *     postsCount, the saved list and the board reads;
 *   - fails closed: an unreadable moderation state answers an error, never an unfiltered list.
 *
 * The real handlers (getSubAccountPosts, getFeedItem, getVerseUserProfile, getSubAccountSavedPosts, listBoards,
 * getBoard), the real model queries (rora_posts, boards, saved, detail, moderation state, verses) and the real
 * reader rule run against an in-memory table double. The persona/membership/settings lookups and the related
 * strip are doubled. No request leaves the process. The handler responses are the android fixture
 * (tests/fixtures/heldPostReads-2026-11-02.json): `RORA_WRITE_FIXTURE=1` rewrites it, otherwise it must match.
 *
 * Run: npx vitest run tests/heldPostReads.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

const world = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/held-post-reads.env";
  process.env.SUPABASE_URL = "https://db.held-post-reads.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "held-post-reads-not-a-real-key";
  process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.held-post-reads.invalid";
  process.env.RORA_MEDIA_REFERENCE_SECRET = "held-post-reads-reference-secret";
  return { tables: {}, failing: new Set(), blocked: new Set(), settings: new Map(), calls: [] };
});

vi.mock('../roraArch/services/postCountsService.js', () => ({ postCounts: { read: async (ids, userId) => {
  world.countsReads.push({ ids, userId });
  if (world.countsFail) throw new Error('isolated counts failure');
  return { items: ids.map(postId => ({ postId, counts: { postId, likeCount: 3, commentCount: 4, shareCount: 0, measuredAt: '2026-11-04T00:00:00.000Z' } })) };
} } }));
vi.mock('../shared/commentMutationModel.js', () => ({ mutateOwnedComment: async ({ commentId, postId, userId, text, operation }) => {
  world.mutations++;
  return { outcome: operation === 'delete' ? 'deleted' : 'updated', result: { id: commentId, post_id: postId, user_id: userId, text } };
} }));
// ── An in-memory PostgREST double: the chain methods the real model code uses, nothing else. ──
vi.mock("../shared/db.js", () => {
  const cmp = (a, b) => (a === b ? 0 : a == null ? 1 : b == null ? -1 : a < b ? -1 : 1);
  const query = (table) => {
    const st = { filters: [], order: [], range: null, limit: null, head: false };
    const rows = () => {
      let out = (world.tables[table] || []).filter((row) => st.filters.every((f) => f(row)));
      if (st.order.length) {
        out = [...out].sort((x, y) => {
          for (const [col, asc] of st.order) { const c = cmp(x[col], y[col]); if (c) return asc ? c : -c; }
          return 0;
        });
      }
      if (st.range) out = out.slice(st.range[0], st.range[1] + 1);
      if (st.limit != null) out = out.slice(0, st.limit);
      return out.slice(0, 1000); // PostgREST default cap, including id lookups.
    };
    const result = () => {
      world.calls.push(table);
      if (table === "verse_board_items" && world.failLaterBoardPage && st.range?.[0] >= 500) return { data: null, error: { message: "later page unavailable" } };
      if (world.failing.has(table)) return { data: null, count: null, error: { message: `${table} unavailable`, code: "XX000" } };
      const data = rows();
      return st.head ? { data: null, count: data.length, error: null } : { data, count: data.length, error: null };
    };
    const chain = {
      select: (_cols, opts = {}) => { st.head = opts.head === true; return chain; },
      eq: (col, value) => { st.filters.push((row) => row[col] != null && String(row[col]) === String(value)); return chain; },
      neq: (col, value) => { st.filters.push((row) => String(row[col]) !== String(value)); return chain; },
      in: (col, values) => { const set = new Set(values.map(String)); st.filters.push((row) => set.has(String(row[col]))); return chain; },
      is: (col, value) => { st.filters.push((row) => (row[col] ?? null) === value); return chain; },
      order: (col, opts = {}) => { st.order.push([col, opts.ascending !== false]); return chain; },
      range: (a, b) => { st.range = [a, b]; return chain; },
      limit: (n) => { st.limit = n; return chain; },
      // PostgREST `or` with `col.is.<null|true|false>` / `col.eq.<v>` terms (the only shapes the read paths use).
      or: (expr) => {
        const terms = String(expr).split(",").map((term) => {
          const [col, op, ...rest] = term.split("."); const raw = rest.join(".");
          const value = raw === "null" ? null : raw === "true" ? true : raw === "false" ? false : raw;
          if (op === "is") return (row) => (row[col] ?? null) === value;
          if (op === "eq") return (row) => String(row[col]) === String(value);
          throw new Error(`fake db: or term ${term} not modelled`);
        });
        st.filters.push((row) => terms.some((f) => f(row)));
        return chain;
      },
      maybeSingle: async () => { const r = result(); return { data: r.data?.[0] ?? null, error: r.error }; },
      single: async () => { const r = result(); return { data: r.data?.[0] ?? null, error: r.error }; },
      then: (resolve, reject) => Promise.resolve(result()).then(resolve, reject),
    };
    const proxy = new Proxy(chain, { get: (t, k) => (k in t ? t[k] : () => { throw new Error(`fake db: ${table}.${String(k)} not modelled`); }) });
    for (const key of Object.keys(chain)) if (!["maybeSingle", "single", "then"].includes(key)) {
      const fn = chain[key]; chain[key] = (...args) => { fn(...args); return proxy; };
    }
    return proxy;
  };
  const posts = () => world.tables.rora_posts || [];
  const state = (id) => (world.tables.moderation_subject_state || []).find((s) => s.subject_type === "post" && String(s.subject_id) === String(id));
  const rpc = async (name, args) => {
    world.calls.push(`rpc:${name}`);
    // Comment subjects resolve against the comment rows; every other subject against the posts.
    const subjects = (kind) => (kind === "comment" ? world.tables.rora_comments || [] : posts());
    if (name === "lifecycle_hidden_subjects") {
      const existing = new Set(subjects(args.p_type).map((p) => String(p.id)));
      return { data: args.p_ids.filter((id) => !existing.has(String(id))).map((subject_id) => ({ subject_id })), error: null };
    }
    if (name === "allowed_contact_content_v1") {
      const owner = (id) => subjects(args.p_kind).find((p) => String(p.id) === String(id))?.user_id;
      return { data: args.p_ids.filter((id) => !world.blocked.has(`${args.p_viewer}:${owner(id)}`)), error: null };
    }
    // The LIVE get_verse_post (catalog read 9 Nov, md5 2943e622) is author-only: anyone else gets the NULL composite,
    // which PostgREST answers as a row of NULLs (PS-FUNC-API-501). This double looked the post up by id until 2.2.9.
    if (name === "get_verse_post") {
      const row = posts().find((p) => String(p.id) === String(args.p_post_id) && String(p.user_id) === String(args.p_user_id) && p.scope === "verse");
      return { data: row || Object.fromEntries(Object.keys(posts()[0] || { id: null }).map((k) => [k, null])), error: null };
    }
    if (name === "all_verse_posts_with_users_and_likes" || name === "all_verse_posts_with_users_and_likes_v2") {
      // The live pool RPCs (catalog read, 2 Nov): the template pool of the viewer persona's versetype, optionally one
      // Verse instance; NO moderation and NO visibility predicate. Their RETURNS TABLE columns only.
      const sa = (id) => (world.tables.verse_sub_accounts || []).find((s) => String(s.id) === String(id));
      const type = sa(args.p_verse_subaccount_id)?.versetype;
      const rows = posts().filter((p) => sa(p.verse_subaccount_id)?.versetype === type
        && (args.p_verse_id_filter == null || String(p.verse_id) === String(args.p_verse_id_filter)));
      return { data: rows.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)).map((p) => ({
        id: p.id, user_id: p.user_id, verse_subaccount_id: p.verse_subaccount_id, post_type: p.post_type,
        text_content: p.text_content, media: p.media, hashtags: [], created_at: p.created_at, like_count: 0,
        comment_count: 0, view_count: 0, save_count: 0, liked_by_me: false,
        user_profile: { id: p.user_id, username: `user${p.user_id}` } })), error: null };
    }
    if (name === "verse_post_detail_v1") {
      // verse_post_detail_v1's WHERE clause (2026-09-02_verse_feed_candidates.sql; live md5 335defae…).
      const sa = (id) => (world.tables.verse_sub_accounts || []).find((s) => String(s.id) === String(id));
      const row = posts().find((p) => String(p.id) === String(args.p_post_id)
        && sa(p.verse_subaccount_id)?.versetype === args.p_verse_type
        && (args.p_verse_id == null || String(p.verse_id) === String(args.p_verse_id))
        && (!state(p.id) || state(p.id).visibility_state === "visible")
        && (args.p_verse_id != null || p.visibility == null || p.visibility === "public" || Number(p.user_id) === Number(args.p_user_id)));
      if (!row) return { data: [], error: null };
      return { data: [{ ...row, like_count: 0, comment_count: 0, liked_by_me: false, top_aesthetic: null, top_aesthetic_sim: null,
        moderation_state: state(row.id)?.visibility_state ?? null, has_embedding: false,
        user_profile: { id: row.user_id, username: `user${row.user_id}`, name: `User ${row.user_id}`, pfp: null } }], error: null };
    }
    return { data: null, error: { message: `unexpected rpc ${name}` } };
  };
  return { supabase: { from: query, rpc }, query: () => { throw new Error("unexpected legacy SQL"); } };
});

// Identity, membership, settings and the related strip: doubled at the model boundary.
vi.mock("../verseArch/verseModel.js", async (importOriginal) => {
  const real = await importOriginal();
  const sub = (id) => (world.tables.verse_sub_accounts || []).find((s) => String(s.id) === String(id)) || null;
  const verse = (id) => (world.tables.verses || []).find((v) => String(v.verse_id) === String(id)) || null;
  const member = (verseId, pred) => (world.tables.verse_memberships || []).find((m) => String(m.verse_id) === String(verseId) && pred(m)) || null;
  return {
    ...real,
    addPostToBoard: vi.fn(async () => {
      world.boardWrites++;
      if (world.failSummary) world.failing.add("verse_board_items");
      return { added: true, postSaveCount: 1 };
    }),
    fetchSubAccountById: vi.fn(async ({ subAccId }) => sub(subAccId)),
    // The dual-mode persona lookup: a predefined Verse (numeric id 1 included) resolves by versetype; a self-Verse by id.
    fetchSubAccountUser: vi.fn(async (userId, versetype, verseId = null) => (world.tables.verse_sub_accounts || []).find((x) =>
      Number(x.user_id) === Number(userId) && x.versetype === versetype
      && (verseId == null || verse(verseId)?.is_predefined === true ? x.verse_id == null : String(x.verse_id) === String(verseId))) || null),
    fetchSubAccountsByIds: vi.fn(async ({ subAccIds }) => subAccIds.map(sub).filter(Boolean).slice(0, 1000)),
    getVerseSettingsForSubAccId: vi.fn(async ({ subAccId }) => world.settings.get(String(subAccId)) || {}),
    getVerseSettingsRowsForUsers: vi.fn(async () => []),
    fetchVerseById: vi.fn(async (id) => verse(id)),
    fetchActiveMembership: vi.fn(async (verseId, userId) => member(verseId, (m) => Number(m.user_id) === Number(userId))),
    fetchActiveMembershipBySubAccId: vi.fn(async ({ verseId, subAccId }) => member(verseId, (m) => String(m.subaccount_id) === String(subAccId))),
    // The candidate RPC as the live SQL decides (2026-09-02_verse_feed_candidates.sql, catalog read 2 Nov):
    // moderation-visible rows only; visibility public/NULL/own on the PREDEFINED path only; none on an instance.
    fetchFeedCandidates: vi.fn(async ({ userId, verseType, verseId }) => (world.candidates ? (world.tables.rora_posts || [])
      .filter((p) => (world.tables.verse_sub_accounts || []).find((x) => String(x.id) === String(p.verse_subaccount_id))?.versetype === verseType)
      .filter((p) => verseId == null || String(p.verse_id) === String(verseId))
      .filter((p) => { const m = (world.tables.moderation_subject_state || []).find((x) => String(x.subject_id) === String(p.id)); return !m || m.visibility_state === "visible"; })
      .filter((p) => verseId != null || p.visibility == null || p.visibility === "public" || Number(p.user_id) === Number(userId))
      .map((p) => ({ ...p, score: 1, user_profile: { id: p.user_id, username: `user${p.user_id}` } })) : [])),
    findDirectDmThreadIdBetweenRpc: vi.fn(async () => null),
    // The comment rows of a post as the comment RPC returns them (no reader rule of its own: the handler decides).
    getInteractionsForPost: vi.fn(async ({ postId }) => (world.tables.rora_comments || []).filter((c) => String(c.post_id) === String(postId))),
    createInteraction: vi.fn(async ({ postId, userId, text }) => ({ id: 99001, post_id: Number(postId), user_id: userId, text, created_at: T(50) })),
    toggleLike: vi.fn(async () => { world.mutations++; return { liked: false, like_count: 999 }; }),
    hasUserLikedPost: vi.fn(async () => false),
    batchInsertImpressions: vi.fn(async () => {}),
    upsertEmbeddingJob: vi.fn(async () => {}),
  };
});

const verseService = await import("../verseArch/verseService.js");
const overviewService = await import("../roraArch/services/overviewService.js");
const subaccountContent = await import("../roraArch/services/subaccountContentService.js");
const recipeRead = await import("../verseArch/recipes/recipePublicationRead.js");

// ── The fixture world ──
const A = 7, B = 8, C = 9, D = 10;              // author, another member, the self-Verse owner, a non-member
const PA = 701, PB = 801, PD = 1001;            // predefined Aesthetic personas
const SA = 7041, SB = 8041, SC = 9041, SD = 1041; // self-Verse 41 personas (SD's user is not a member)
const T = (n) => `2026-11-02T06:${String(n).padStart(2, "0")}:00.000Z`;
const persona = (id, user_id, versetype, verse_id = null) => ({ id, user_id, versetype, verse_id, acc_settings: {}, deactivated_at: null });
const post = (id, user_id, verse_subaccount_id, verse_type, verse_id, visibility, created_at, extra = {}) => ({
  id, user_id, verse_subaccount_id, verse_type, verse_id, visibility, created_at, post_type: "post", scope: "verse",
  text_content: `[sweep-test] post ${id}`, media: [{ url: `verse-posts/${user_id}/${id}.png`, type: "image", isCover: true }],
  like_count: 0, comment_count: 0, view_count: 0, save_count: 0, metadata: {}, ...extra });
const held = (id, extra = {}) => ({ subject_type: "post", subject_id: String(id), visibility_state: "soft_hidden", decision_state: "pending_review",
  reason_codes: [], owner_user_id: A, metadata: { publicationGate: { hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: T(30) } },
  updated_at: T(30), ...extra });

function seed() {
  world.failLaterBoardPage = false; world.boardWrites = 0; world.failSummary = false;
  world.failing.clear(); world.blocked.clear(); world.settings.clear(); world.calls.length = 0; world.candidates = false;
  world.tables = {
    verses: [{ verse_id: 1, is_predefined: true, owner_user_id: null }, { verse_id: 41, is_predefined: false, owner_user_id: C }],
    verse_sub_accounts: [persona(PA, A, "aesthetics"), persona(PB, B, "aesthetics"), persona(PD, D, "aesthetics"),
      persona(SA, A, "aesthetic_club", 41), persona(SB, B, "aesthetic_club", 41), persona(SC, C, "aesthetic_club", 41), persona(SD, D, "aesthetic_club", 41)],
    verse_memberships: [SA, SB, SC].map((s) => ({ verse_id: 41, user_id: { [SA]: A, [SB]: B, [SC]: C }[s], subaccount_id: s, status: "active" })),
    rora_posts: [
      // Predefined Aesthetic, author A (persona PA). 5007 and 5008 share a timestamp (stable id tie-break).
      post(5001, A, PA, "aesthetics", "aesthetics", "public", T(1)),
      post(5002, A, PA, "aesthetics", "1", "private", T(2)),          // Only-me
      post(5003, A, PA, "aesthetics", "1", "public", T(3)),           // held by its automated check
      post(5004, A, PA, "aesthetics", "1", "public", T(4)),           // removed by moderation
      post(5005, A, PA, "aesthetics", "1", "public", T(5)),           // quarantined, a person's review
      post(5006, A, PA, "aesthetics", "1", "public", T(6)),           // visible state, decision pending
      post(5007, A, PA, "aesthetics", "aesthetics", null, T(7)),      // legacy NULL visibility
      post(5008, A, PA, "aesthetics", "1", "followers", T(7)),        // not a predefined-path audience
      post(8001, B, PB, "aesthetics", "1", "public", T(8)),           // B's own held post
      // Self-Verse 41, author A (persona SA).
      post(6001, A, SA, "aesthetic_club", "41", "public", T(11)),
      post(6002, A, SA, "aesthetic_club", "41", "members", T(12)),
      post(6003, A, SA, "aesthetic_club", "41", "owner_only", T(13)),
      post(6004, A, SA, "aesthetic_club", "41", "public", T(14)),     // held
      post(6005, A, SA, "aesthetic_club", "41", "private", T(15)),    // owner_only alias
      post(6006, A, SA, "aesthetic_club", "41", "public", T(16), { metadata: { reader: { archivedAt: T(17) } } }),
    ],
    moderation_subject_state: [
      held(5003), held(6004),
      { ...held(5004), visibility_state: "removed", decision_state: "actioned", reason_codes: ["spam"], metadata: {} },
      { ...held(5005), visibility_state: "quarantined", metadata: { publicationGate: { hold: true, holdReason: "awaiting_human_review", reasonCodes: [], heldAt: T(30) } } },
      { ...held(5006), visibility_state: "visible" },
      { ...held(8001), owner_user_id: B },
    ],
    verse_boards: [
      { id: 91, name: "A public", description: "", is_private: false, subaccount_id: PA, verse_type: "aesthetics", created_at: T(40), updated_at: T(40) },
      { id: 92, name: "B saves", description: "", is_private: false, subaccount_id: PB, verse_type: "aesthetics", created_at: T(41), updated_at: T(41) },
    ],
    verse_board_items: [
      { id: 1, board_id: 91, post_id: 5001, sort_index: 0, added_at: T(42) },
      { id: 2, board_id: 91, post_id: 5002, sort_index: 1, added_at: T(43) },
      { id: 3, board_id: 91, post_id: 5003, sort_index: 2, added_at: T(44) },
      { id: 7, board_id: 91, post_id: 5004, sort_index: 3, added_at: T(48) },
      { id: 4, board_id: 92, post_id: 5001, sort_index: 0, added_at: T(45) },
      { id: 5, board_id: 92, post_id: 5004, sort_index: 1, added_at: T(46) },
      { id: 6, board_id: 92, post_id: 8001, sort_index: 2, added_at: T(47) },
    ],
    rora: [{ id: A, username: "author", name: "Author" }],
    user_profiles: [{ user_id: A, profile_picture: null }],
    rora_post_likes: [], rora_comments: [], verse_feed_post_features: [], content_reports: [],
  };
}

const PRE = { verseType: "aesthetics", verseId: null };
const SELF = { verseType: "aesthetic_club", verseId: 41 };
const subOf = (id) => world.tables.verse_sub_accounts.find((s) => s.id === id);
function call(handler, { viewer, scope = PRE, params = {}, query = {}, body = {} }) {
  const sub = subOf(viewer);
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(v) { this.body = v; return this; },
    setHeader() {}, getHeader() {}, set() { return this; } };
  const req = { params, query, body, headers: {}, user: { id: sub.user_id }, session: { user: { id: sub.user_id } },
    verseCtx: { userId: sub.user_id, verseType: scope.verseType, verseId: scope.verseId, subaccount: sub } };
  return Promise.resolve(handler(req, res)).then(() => res);
}
const list = (viewer, target, scope = PRE, query = {}) => call(verseService.getSubAccountPosts, { viewer, scope, params: { subAccId: String(target) }, query });
const ids = (rows) => (rows || []).map((p) => Number(p.id));

const fixture = {};
beforeEach(() => { seed(); world.countsReads = []; world.countsFail = false; world.mutations = 0; });

describe("PS-SEC-API-071: another viewer of a persona's posts gets only what the feed and Post Focus give", () => {
  test("predefined: another member gets only released public posts; page and total count readable posts only", async () => {
    const r = await list(PB, PA);
    expect(r.statusCode).toBe(200);
    expect(ids(r.body.posts)).toEqual([5007, 5001]);
    expect(r.body.total).toBe(2);
    const text = JSON.stringify(r.body);
    for (const hidden of [5002, 5003, 5004, 5005, 5006, 5008]) expect(text).not.toContain(`post ${hidden}`);
    fixture.otherViewerPersonaList = r.body;
    // Paging by "offset = items received" (the clients) stays exact: no overlap, no early end.
    const p1 = await list(PB, PA, PRE, { limit: 1, offset: 0 });
    const p2 = await list(PB, PA, PRE, { limit: 1, offset: 1 });
    const p3 = await list(PB, PA, PRE, { limit: 1, offset: 2 });
    expect([ids(p1.body.posts), ids(p2.body.posts), ids(p3.body.posts)]).toEqual([[5007], [5001], []]);
    expect([p1.body.total, p2.body.total]).toEqual([2, undefined]);
  });

  test("negative control: the raw model list (what the route returned before) carries the hidden posts", async () => {
    const { listSubAccountPosts } = await import("../verseArch/verseModel.js");
    const raw = await listSubAccountPosts({ verseType: "aesthetics", subAccId: PA });
    expect(ids(raw).sort()).toEqual([5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008]);
  });

  test("self-Verse: a member gets public + members; the Verse owner also owner_only; never held or archived", async () => {
    const member = await list(SB, SA, SELF);
    expect(ids(member.body.posts)).toEqual([6002, 6001]);
    expect(member.body.total).toBe(2);
    const owner = await list(SC, SA, SELF);
    expect(ids(owner.body.posts)).toEqual([6005, 6003, 6002, 6001]);
    fixture.selfVerseMemberList = ids(member.body.posts);
    fixture.selfVerseOwnerList = ids(owner.body.posts);
  });

  test("self-Verse: a viewer with no active membership gets nothing", async () => {
    const r = await list(SD, SA, SELF);
    expect(r.statusCode).toBe(200);
    expect(r.body.posts).toEqual([]);
    expect(r.body.total).toBe(0);
  });

  test("a blocked viewer gets nothing; a private account still answers 403 as before", async () => {
    world.blocked.add(`${B}:${A}`);
    expect(ids((await list(PB, PA)).body.posts)).toEqual([]);
    world.blocked.clear();
    world.settings.set(String(PA), { privacy: { accountPrivate: true } });
    const r = await list(PB, PA);
    expect(r.statusCode).toBe(403);
    expect(r.body.posts).toBeUndefined();
  });

  test("fails closed: an unreadable moderation state answers an error, never an unfiltered list", async () => {
    world.failing.add("moderation_subject_state");
    const r = await list(PB, PA);
    expect(r.statusCode).toBe(500);
    expect(r.body.posts).toBeUndefined();
    expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
  });

  test("the profile postsCount: another viewer's count is their readable count; the author's is the raw count", async () => {
    const other = await call(verseService.getVerseUserProfile, { viewer: PB, params: { subAccId: String(PA) } });
    const own = await call(verseService.getVerseUserProfile, { viewer: PA, params: { subAccId: String(PA) } });
    const count = (r) => r.body?.user?.acc_settings?.posts_count;
    expect(count(other)).toBe(2);
    expect(count(own)).toBe(8);
    // A private account's count stays its readable public count (privacy gates the list, not the number).
    world.settings.set(String(PA), { privacy: { accountPrivate: true } });
    expect(count(await call(verseService.getVerseUserProfile, { viewer: PB, params: { subAccId: String(PA) } }))).toBe(2);
  });
});

describe("071 siblings: saved posts and boards apply the same reader rule; the viewer's own posts are kept", () => {
  test("GET /users/subacc/:id/saved: B's own held post kept for B, withheld from D; A's removed post withheld", async () => {
    const own = await call(verseService.getSubAccountSavedPosts, { viewer: PB, params: { subAccId: String(PB) } });
    expect(ids(own.body.posts).sort()).toEqual([5001, 8001]);
    const other = await call(verseService.getSubAccountSavedPosts, { viewer: PD, params: { subAccId: String(PB) } });
    expect(ids(other.body.posts)).toEqual([5001]);
  });

  test("GET /boards and GET /boards/:id: A's Only-me and held items only for A", async () => {
    const asOther = await call(verseService.listBoards, { viewer: PB, query: { subAccId: String(PA), previewPerBoard: "4" } });
    expect(ids(asOther.body.boards[0].items)).toEqual([5001]);
    const asOwner = await call(verseService.listBoards, { viewer: PA, query: { subAccId: String(PA), previewPerBoard: "4" } });
    expect(ids(asOwner.body.boards[0].items)).toEqual([5001, 5002, 5003, 5004]);
    const detailOther = await call(verseService.getBoard, { viewer: PB, params: { boardId: "91" } });
    expect(ids(detailOther.body.board.items)).toEqual([5001]);
    const detailOwner = await call(verseService.getBoard, { viewer: PA, params: { boardId: "91" } });
    expect(ids(detailOwner.body.board.items)).toEqual([5001, 5002, 5003, 5004]);
  });
});

describe("PS-FUNC-API-734: the author's own posts in boards and saved lists carry the profile list's owner projection", () => {
  const removedShape = (item) => {
    expect(item._moderation.viewerVisibility).toBe("removed_notice");
    expect(item.caption).toBe("[This content has been removed]");
    expect(item.media).toEqual([]);
    expect(item.mediaUrl).toBeNull();
    expect(JSON.stringify(item)).not.toContain("[sweep-test] post 5004");
    expect(JSON.stringify(item)).not.toContain("5004.png");
  };
  const heldShape = (item, id) => {
    expect(item.caption).toBe(`[sweep-test] post ${id}`);
    expect(item.mediaUrl).toBe(`verse-posts/${A}/${id}.png`);
    expect(item.media.length).toBe(1);
    expect(item._moderation.viewerVisibility).toBe("under_review_notice");
  };
  const byId = (items) => new Map((items || []).map((item) => [Number(item.id), item]));

  test("board previews (GET /boards): own removed redacted, own held as posted; another viewer gets neither", async () => {
    const own = byId((await call(verseService.listBoards, { viewer: PA, query: { subAccId: String(PA), previewPerBoard: "4" } })).body.boards[0].items);
    removedShape(own.get(5004));
    heldShape(own.get(5003), 5003);
    expect(own.get(5002).caption).toBe("[sweep-test] post 5002");
    const other = await call(verseService.listBoards, { viewer: PB, query: { subAccId: String(PA), previewPerBoard: "4" } });
    expect(ids(other.body.boards[0].items)).toEqual([5001]);
    expect(other.body.boards[0].items[0]._moderation).toBeUndefined();
    fixture.authorBoardPreviews = [...own.values()];
  });

  test("board detail (GET /boards/:id): same projection, same denial", async () => {
    const own = await call(verseService.getBoard, { viewer: PA, params: { boardId: "91" } });
    const items = byId(own.body.board.items);
    removedShape(items.get(5004));
    heldShape(items.get(5003), 5003);
    expect(items.get(5004).boardItemId).toBe(7);           // the board fields survive the projection
    const other = await call(verseService.getBoard, { viewer: PB, params: { boardId: "91" } });
    expect(ids(other.body.board.items)).toEqual([5001]);
  });

  test("saved posts (GET /users/subacc/:id/saved): the author's own saved removed post is redacted; held as posted", async () => {
    const own = await call(verseService.getSubAccountSavedPosts, { viewer: PA, params: { subAccId: String(PA) } });
    const items = byId(own.body.posts);
    removedShape(items.get(5004));
    heldShape(items.get(5003), 5003);
    expect(items.get(5004).postId).toBe(5004);
    expect(own.body.savedPosts).toEqual(own.body.posts);
    const other = await call(verseService.getSubAccountSavedPosts, { viewer: PB, params: { subAccId: String(PA) } });
    expect(ids(other.body.posts)).toEqual([5001]);
  });

  test("one shape: a board item, a saved item and the profile list item for the same removed post agree", async () => {
    const pick = (item) => ({ caption: item.caption, media: item.media, mediaUrl: item.mediaUrl, seen: item._moderation.viewerVisibility });
    const profile = byId((await list(PA, PA)).body.posts).get(5004);
    const board = byId((await call(verseService.getBoard, { viewer: PA, params: { boardId: "91" } })).body.board.items).get(5004);
    const saved = byId((await call(verseService.getSubAccountSavedPosts, { viewer: PA, params: { subAccId: String(PA) } })).body.posts).get(5004);
    expect(pick(board)).toEqual(pick(profile));
    expect(pick(saved)).toEqual(pick(profile));
  });

  test("071 sibling, GET /verses/posts (the template pool): other viewers get only readable posts; the author gets the projection", async () => {
    const pool = (viewer, scope) => call(verseService.getVersePosts, { viewer, scope });
    const other = await pool(PB, { verseType: "aesthetics", verseId: 1 });
    expect(ids(other.body.posts).sort()).toEqual([5001, 5007, 8001]);  // 8001 is PB's own held post
    expect(JSON.stringify(other.body)).not.toMatch(/post 500[234568]/);
    const own = byId((await pool(PA, { verseType: "aesthetics", verseId: 1 })).body.posts);
    // The pool's row shape (text_content, media; no caption/mediaUrl keys): the same redaction on its own fields.
    expect(own.get(5004)._moderation.viewerVisibility).toBe("removed_notice");
    expect(own.get(5004).text_content).toBe("[This content has been removed]");
    expect(own.get(5004).media).toEqual([]);
    expect(JSON.stringify(own.get(5004))).not.toMatch(/post 5004|5004\.png/);
    expect(own.get(5003).text_content).toBe("[sweep-test] post 5003");
    expect(own.has(8001)).toBe(false);                                  // B's held post is not A's to see
    const member = await pool(SB, SELF);
    expect(ids(member.body.posts).sort()).toEqual([6001, 6002]);
    const nonMember = await pool(SD, SELF);
    expect(nonMember.body.posts).toEqual([]);
  });

  test("071 sibling, the tracker's community pool goes through the same read (source)", () => {
    const src = fs.readFileSync(new URL("../verseArch/verseService.js", import.meta.url), "utf8");
    expect(src).toMatch(/const allPostsRaw = await verseModel\.getVersePostsForSubaccount\(userId, subAcc\.id\);[\s\S]{0,400}posts: await readablePostItemsForViewer\(allPostsRaw, subAcc, \{ getId: pickPostIdFromPost \}\)/);
    expect(src).toMatch(/posts: await readablePostItemsForViewer\(posts, subAcc, \{ getId: pickPostIdFromPost \}\)/);
  });
});

describe("PS-SEC-API-737 (P1): Overview board previews apply the full reader authority before the owner projection", () => {
  const overviewBoards = (viewer) => call(subaccountContent.getSubaccountContent, { viewer, params: { subaccountId: String(viewer) }, query: { contentType: "boards" } });
  const onlyItem = (boardId, postId) => {
    world.tables.verse_board_items = world.tables.verse_board_items.filter((row) => row.board_id !== boardId);
    world.tables.verse_board_items.push({ id: 33, board_id: boardId, post_id: postId, sort_index: 0, added_at: T(49) });
  };
  test.each([["held", PA, 91, 8001], ["Only-me", PB, 92, 5002], ["removed", PB, 92, 5004], ["blocked", PB, 92, 5001]])(
    "another author's %s post saved to the owner's board never appears", async (state, viewer, boardId, postId) => {
      onlyItem(boardId, postId);
      if (state === "blocked") world.blocked.add(`${B}:${A}`);
      const r = await overviewBoards(viewer);
      expect(r.statusCode).toBe(200);
      expect(JSON.stringify(r.body)).not.toContain(`[sweep-test] post ${postId}`);
      expect(r.body.items.flatMap((board) => ids(board.items))).not.toContain(postId);
    });
  test("the owner's own previews get the owner projection; a readable other-author preview stays as it was", async () => {
    // The Overview reads one preview per board (previewPerBoard: 1), so each case is its own board of A's.
    world.tables.verse_board_items = world.tables.verse_board_items.filter((row) => row.board_id !== 91);
    for (const [i, postId] of [8001, 5001, 5003, 5004].entries()) {
      world.tables.verse_boards.push({ ...world.tables.verse_boards[0], id: 100 + i, name: `A ${postId}` });
      world.tables.verse_board_items.push({ id: 60 + i, board_id: 100 + i, post_id: postId, sort_index: 0, added_at: T(50 + i) });
    }
    world.tables.moderation_subject_state = world.tables.moderation_subject_state.filter((row) => row.subject_id !== "8001");
    const r = await overviewBoards(PA);
    const items = new Map(r.body.items.flatMap((board) => board.items || []).map((item) => [Number(item.id), item]));
    expect([...items.keys()].sort()).toEqual([5001, 5003, 5004, 8001]);
    expect(items.get(5004)._moderation.viewerVisibility).toBe("removed_notice");
    expect(items.get(5004).mediaUrl).toBeNull();
    expect(JSON.stringify(items.get(5004))).not.toMatch(/post 5004|5004\.png/);
    expect(items.get(5003).caption).toBe("[sweep-test] post 5003");
    expect(items.get(8001)._moderation).toBeUndefined();          // B's released post: not projected as A's
    expect(items.get(8001).caption).toBe("[sweep-test] post 8001");
    expect(Object.getOwnPropertySymbols(items.get(5003))).toEqual([]);
  });
  test("fails closed: an unreadable moderation state yields no preview content (an error for other authors' items, nothing for own)", async () => {
    world.failing.add("moderation_subject_state");
    const own = await overviewBoards(PA);                         // board 91's first preview is A's own 5001
    expect([200, 500]).toContain(own.statusCode);
    expect(JSON.stringify(own.body)).not.toContain("[sweep-test]");
    const other = await overviewBoards(PB);                       // board 92's first preview is A's 5001
    expect(other.statusCode).toBe(500);
    expect(JSON.stringify(other.body)).not.toContain("[sweep-test]");
  });
});

describe("PS-FUNC-API-735: the Main Overview's own-post reads use the common owner projection", () => {
  const removed = (item) => {
    expect(item._moderation?.viewerVisibility).toBe("removed_notice");
    expect(item.mediaUrl).toBeNull();
    expect(JSON.stringify(item)).not.toMatch(/post 5004|5004\.png/);
  };
  test("verse.feed.recent (GET /overview/panel-data/:verseKey/:panelKey): own removed redacted, own held normal", async () => {
    const r = await call(overviewService.getPanelDataDirect, { viewer: PA, params: { verseKey: "aesthetics", panelKey: "feed" }, query: { subaccountId: String(PA) } });
    expect(r.statusCode).toBe(200);
    const posts = new Map(r.body.data.posts.map((post) => [Number(post.id), post]));
    removed(posts.get(5004));
    if (posts.has(5003)) expect(posts.get(5003).caption).toBe("[sweep-test] post 5003");
  });
  test("subaccount content=posts: own removed redacted with mediaUrl null; own held normal", async () => {
    const r = await call(subaccountContent.getSubaccountContent, { viewer: PA, params: { subaccountId: String(PA) }, query: { contentType: "posts" } });
    expect(r.statusCode).toBe(200);
    const items = new Map(r.body.items.map((item) => [Number(item.id), item]));
    removed(items.get(5004));
    expect(items.get(5003).caption).toBe("[sweep-test] post 5003");
    expect(items.get(5003).mediaUrl).toBe(`verse-posts/${A}/5003.png`);
  });
  test("subaccount content=boards: the owner's own removed preview redacted", async () => {
    world.tables.verse_board_items = world.tables.verse_board_items.filter((row) => row.board_id !== 91 || row.post_id === 5004);
    const r = await call(subaccountContent.getSubaccountContent, { viewer: PA, params: { subaccountId: String(PA) }, query: { contentType: "boards" } });
    removed(r.body.items.find((board) => Number(board.id) === 91).items.find((item) => Number(item.id) === 5004));
  });
  test("the owner-only gates still deny another account", async () => {
    for (const [handler, params, query] of [
      [overviewService.getPanelDataDirect, { verseKey: "aesthetics", panelKey: "feed" }, { subaccountId: String(PA) }],
      [subaccountContent.getSubaccountContent, { subaccountId: String(PA) }, { contentType: "posts" }],
      [subaccountContent.getSubaccountContent, { subaccountId: String(PA) }, { contentType: "boards" }]]) {
      const r = await call(handler, { viewer: PB, params, query });
      expect(r.statusCode).toBe(403);
      expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
    }
  });
});

describe("PS-FUNC-API-736: Reader/Showcase keep the author's own held and quarantined works, for the author only", () => {
  const rows = (...wanted) => world.tables.rora_posts.filter((post) => wanted.includes(post.id));
  test("the author keeps the automated hold (5003) and the person's review (5005); removed 5004 stays absent", async () => {
    const own = await recipeRead.filterRecipePublicationRows(rows(5003, 5004, 5005), A);
    expect(ids(own)).toEqual([5003, 5005]);
    expect(JSON.stringify(own)).not.toContain("post 5004");
  });
  test("another viewer gets none of them", async () => {
    expect(await recipeRead.filterRecipePublicationRows(rows(5003, 5004, 5005), B)).toEqual([]);
  });
  test("a released work is unchanged for everyone; a failed moderation read returns nothing", async () => {
    expect(ids(await recipeRead.filterRecipePublicationRows(rows(5001), B))).toEqual([5001]);
    world.failing.add("moderation_subject_state");
    expect(await recipeRead.filterRecipePublicationRows(rows(5001, 5003), A)).toEqual([]);
  });
});

describe("PS-SEC-API-737 audit: every post reader applies the reader rule (self-Verse visibility, holds, removals)", () => {
  const focus = (viewer, postId, scope = PRE) => call(verseService.getFeedItem, { viewer, scope, query: { postId: String(postId) } });
  const watch = (viewer, postId, scope = PRE) => call(verseService.getWatchPostItem, { viewer, scope, params: { postId: String(postId) } });
  test("Post Focus on a self-Verse: another member never opens an owner_only or archived post by id", async () => {
    for (const postId of [6003, 6005, 6006]) expect([postId, (await focus(SB, postId, SELF)).statusCode]).toEqual([postId, 404]);
    expect((await focus(SB, 6001, SELF)).statusCode).toBe(200);
    expect((await focus(SB, 6002, SELF)).statusCode).toBe(200);
    expect((await focus(SC, 6003, SELF)).statusCode).toBe(200);     // the Verse owner (central rule)
    expect((await focus(SA, 6003, SELF)).statusCode).toBe(200);     // the author
  });
  test("watch page: another viewer gets no held, removed, review or Only-me post; the author's held post opens", async () => {
    for (const postId of [5002, 5003, 5004, 5005, 5006]) {
      const r = await watch(PB, postId);
      expect([postId, r.statusCode]).toEqual([postId, 404]);
      expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
    }
    expect((await watch(PA, 5004)).statusCode).toBe(404);           // removed: not found, as in Post Focus
    expect((await watch(SB, 6003, SELF)).statusCode).toBe(404);
    expect((await watch(SD, 6001, SELF)).statusCode).toBe(404);     // no active membership
  });
  test("PS-FUNC-API-072: every allowed watch read answers 200 with the post (was a 500 ReferenceError)", async () => {
    world.tables.rora_comments = [{ id: 31, post_id: 5001, user_id: B, text: "[sweep-test] comment on 5001", created_at: T(20) }];
    const other = await watch(PB, 5001);
    expect(other.statusCode).toBe(200);
    expect(other.body.post.id).toBe(5001);
    expect(other.body.post.caption).toBe("[sweep-test] post 5001");
    expect(other.body.post.user_profile.username).toBe("anon");    // get_verse_post carries no profile here: the fallback
    expect(other.body.comments.map((c) => c.id)).toEqual([31]);
    const own = await watch(PA, 5003);                              // the author's own held post (#286)
    expect(own.statusCode).toBe(200);
    expect(own.body.post.text_content).toBe("[sweep-test] post 5003");
    expect((await watch(PA, 5002)).statusCode).toBe(200);           // the author's own Only-me post
    expect((await watch(PB, 5007)).statusCode).toBe(200);           // legacy NULL visibility
    expect((await watch(SB, 6001, SELF)).statusCode).toBe(200);
    expect((await watch(SB, 6002, SELF)).statusCode).toBe(200);     // members
    expect((await watch(SC, 6003, SELF)).statusCode).toBe(200);     // the Verse owner (central rule)
  });
  test("GET /verses/aesthetic/posts/get: another account never opens a predefined Only-me post; the author still does", async () => {
    const get = (viewer, postId) => call(verseService.getAestheticPost, { viewer, query: { postId: String(postId) } });
    const other = await get(PB, 5002);
    expect(other.statusCode).toBe(404);
    expect(JSON.stringify(other.body)).not.toContain("[sweep-test]");
    expect((await get(PB, 5008)).statusCode).toBe(404);             // 'followers': not a predefined-path audience
    expect((await get(PB, 5003)).statusCode).toBe(404);             // held (unchanged)
    const own = await get(PA, 5002);
    expect(own.statusCode).toBe(200);
    expect(own.body.post.text_content).toBe("[sweep-test] post 5002");
    // PS-FUNC-API-501 (2.2.9): this route is the composer's EDIT load (AestheticPhoneComposer, verseNav's edit modal)
    // and reads through the live author-only get_verse_post, so another account gets 404 even for a public post. It
    // answered 200 here only because the old double looked the post up by id. Left author-only by design.
    expect((await get(PB, 5001)).statusCode).toBe(404);
  });
  test("ranked feed on a self-Verse (GET /verses/feed): candidates carry no visibility, the reader rule drops owner_only/archived", async () => {
    world.candidates = true;
    const r = await call(verseService.getFeed, { viewer: SB, scope: SELF, query: {} });
    expect(r.statusCode).toBe(200);
    const shown = JSON.stringify(r.body);
    for (const postId of [6003, 6004, 6005, 6006]) expect(shown).not.toContain(`[sweep-test] post ${postId}`);
    expect(shown).toContain("[sweep-test] post 6001");
  });
});

describe("PS-SEC-API-071 class: a post's comments follow the post's reader rule (read and create, by post id)", () => {
  const comment = (id, postId, user_id = B) => ({ id, post_id: postId, user_id, text: `[sweep-test] comment on ${postId}`, created_at: T(20) });
  const read = (viewer, postId, scope = PRE) => call(verseService.getVersePostComments, { viewer, scope, params: { postId: String(postId) } });
  const write = (viewer, postId, scope = PRE) => call(verseService.createVersePostComment, {
    viewer, scope, params: { postId: String(postId) }, body: { text: "[sweep-test] new comment" } });
  const seedComments = () => {
    world.tables.rora_comments = [5001, 5002, 5003, 5004, 5005, 5006, 5007, 6001, 6002, 6003, 6005, 6006].map((postId, i) => comment(3000 + i, postId));
  };
  beforeEach(async () => {
    seedComments();
    const { createInteraction } = await import("../verseArch/verseModel.js");
    createInteraction.mockClear();
  });

  test("another viewer gets 404 and no comment for a held, removed, review, pending, Only-me or 'followers' post", async () => {
    for (const postId of [5002, 5003, 5004, 5005, 5006]) {
      const r = await read(PB, postId);
      expect([postId, r.statusCode]).toEqual([postId, 404]);
      expect(r.body.comments).toBeUndefined();
      expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
    }
    world.tables.rora_comments.push(comment(3999, 5008));
    expect((await read(PB, 5008)).statusCode).toBe(404);              // not a predefined-path audience
  });

  test("self-Verse: owner_only, the alias and an archived post are refused to a member; a non-member gets nothing", async () => {
    for (const postId of [6003, 6005, 6006]) expect([postId, (await read(SB, postId, SELF)).statusCode]).toEqual([postId, 404]);
    expect((await read(SD, 6001, SELF)).statusCode).toBe(404);        // no active membership
  });

  test("the author and every permitted reader are unchanged", async () => {
    const released = await read(PB, 5001);
    expect(released.statusCode).toBe(200);
    expect(released.body.comments.map((c) => c.id)).toEqual([3000]);
    expect((await read(PB, 5007)).body.comments.map((c) => c.id)).toEqual([3006]);   // legacy NULL visibility
    for (const postId of [5002, 5003, 5004, 5005, 5006]) {             // the author: every own post, as before
      const r = await read(PA, postId);
      expect([postId, r.statusCode, r.body.comments?.length]).toEqual([postId, 200, 1]);
    }
    expect((await read(SB, 6001, SELF)).body.comments.length).toBe(1);
    expect((await read(SB, 6002, SELF)).body.comments.length).toBe(1);  // members
    expect((await read(SC, 6003, SELF)).body.comments.length).toBe(1);  // the Verse owner (central rule)
    // An archived Reader post was already refused by the privacy gate before this rule, for its author too (same
    // answer on ad09d856 with the new check removed): unchanged, not widened.
    expect((await read(SA, 6006, SELF)).statusCode).toBe(404);
  });

  test("fails closed: an unreadable moderation state answers 500 and no comment", async () => {
    world.failing.add("moderation_subject_state");
    const r = await read(PB, 5001);
    expect(r.statusCode).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
  });

  test("create: nobody comments on a post they may not read (no write, 404); the author and readers still can", async () => {
    const { createInteraction } = await import("../verseArch/verseModel.js");
    for (const [viewer, postId, scope] of [[PB, 5002, PRE], [PB, 5003, PRE], [PB, 5004, PRE], [PB, 5005, PRE], [SB, 6003, SELF], [SD, 6001, SELF]]) {
      const r = await write(viewer, postId, scope);
      expect([viewer, postId, r.statusCode]).toEqual([viewer, postId, 404]);
    }
    expect(createInteraction).not.toHaveBeenCalled();
    world.failing.add("moderation_subject_state");
    expect((await write(PB, 5001)).statusCode).toBe(500);              // fails closed: no write
    expect(createInteraction).not.toHaveBeenCalled();
    world.failing.clear();
    const allowed = await write(PB, 5001);
    expect(allowed.statusCode).toBe(200);
    expect(allowed.body.comment.text).toBe("[sweep-test] new comment");
    expect((await write(PA, 5003)).statusCode).toBe(200);              // the author on their own held post
    expect((await write(SC, 6003, SELF)).statusCode).toBe(200);        // the Verse owner
    expect(createInteraction).toHaveBeenCalledTimes(3);
  });

  test("negative control: the comment rows themselves carry no reader rule (the handler is the gate)", async () => {
    const { getInteractionsForPost } = await import("../verseArch/verseModel.js");
    expect((await getInteractionsForPost({ postId: 5003 })).map((c) => c.id)).toEqual([3002]);
  });
});

describe("R222-A1/A2 held-post reads: the author reads every own post (#286)", () => {
  test("own profile list: every own post through the owner view; held renders as posted; removed carries its notice", async () => {
    const r = await list(PA, PA);
    expect(r.statusCode).toBe(200);
    expect(ids(r.body.posts).sort()).toEqual([5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008]);
    expect(r.body.total).toBe(8);
    const byId = new Map(r.body.posts.map((p) => [Number(p.id), p]));
    expect(byId.get(5003).caption).toBe("[sweep-test] post 5003");
    expect(byId.get(5003).media.length).toBe(1);
    expect(byId.get(5003)._moderation.viewerVisibility).toBe("under_review_notice");
    expect(byId.get(5002).caption).toBe("[sweep-test] post 5002");
    expect(byId.get(5004)._moderation.viewerVisibility).toBe("removed_notice");
    expect(byId.get(5004).caption).toBe("[This content has been removed]");
    expect(byId.get(5004).media).toEqual([]);
    expect(byId.get(5004).mediaUrl).toBeNull();
    fixture.authorOwnPersonaList = r.body;
  });

  test("Post Focus: the author opens their own held post (200, owner view); others and a removed post stay 404", async () => {
    const focus = (viewer, postId) => call(verseService.getFeedItem, { viewer, query: { postId: String(postId) } });
    const own = await focus(PA, 5003);
    expect(own.statusCode).toBe(200);
    expect(own.body.post.id).toBe(5003);
    expect(own.body.post.caption).toBe("[sweep-test] post 5003");
    expect(own.body.post.media.length).toBe(1);
    expect(own.body.post._moderation.viewerVisibility).toBe("under_review_notice");
    expect(own.body.related).toEqual([]);
    fixture.authorPostFocusHeld = { ...own.body, traceId: "tr_<per-request>" };
    expect((await focus(PA, 5005)).statusCode).toBe(200);   // a person's review: still the author's post
    expect((await focus(PA, 5002)).statusCode).toBe(200);   // own Only-me (the detail RPC's "own" clause)
    expect((await focus(PA, 5004)).statusCode).toBe(404);   // removed: unchanged
    for (const [viewer, postId] of [[PB, 5003], [PB, 5005], [PB, 5002], [PB, 5004], [PD, 5003]]) {
      const r = await focus(viewer, postId);
      expect([viewer, postId, r.statusCode]).toEqual([viewer, postId, 404]);
    }
    const released = await focus(PB, 5001);
    expect(released.statusCode).toBe(200);
    expect(released.body.post._moderation).toBeUndefined();  // the ordinary path is unchanged
    fixture.otherViewerPostFocusHeld = { statusCode: 404 };
  });

  test("the fixture android consumes is exactly what the handlers answer", () => {
    const path = new URL("./fixtures/heldPostReads-2026-11-02.json", import.meta.url);
    const body = JSON.stringify({
      contract: "cs6-send-2026-11-02.8 posts.authorFeedback (authorRead, readerRule)",
      note: "Generated by tests/heldPostReads.test.mjs from the real handlers on the fixture world; ids and text are synthetic.",
      ...fixture,
    }, null, 1) + "\n";
    if (process.env.RORA_WRITE_FIXTURE === "1") fs.writeFileSync(path, body);
    expect(fs.readFileSync(path, "utf8")).toBe(body);
  });
});


describe('W-04 legacy Verse mutation responses', () => {
  test.each(['like', 'create', 'edit', 'delete'])('%s carries fresh counts and preserves success when counts fail', async action => {
    const handler = { like: verseService.likeVersePost, create: verseService.createVersePostComment,
      edit: verseService.editVersePostComment, delete: verseService.deleteVersePostComment }[action];
    const execute = () => call(handler, { viewer: PA, params: { postId: '5001', commentId: '3000' }, body: { text: '[sweep-test] fixture' } });
    const result = await execute();
    expect(result.statusCode).toBe(200);
    expect(result.body.counts).toMatchObject({ postId: '5001', likeCount: 3, commentCount: 4 });
    if (action === 'like') expect(result.body.payload).toMatchObject({ liked: false, like_count: 3 });
    if (action === 'delete') expect(result.body.deleted).toBe(true);
    expect(world.countsReads).toEqual([{ ids: ['5001'], userId: A }]);
    world.countsFail = true;
    const failedRead = await execute();
    expect(failedRead.statusCode).toBe(200);
    expect(failedRead.body).toMatchObject({ counts: null, countsUnavailable: true });
    if (action === 'like') expect(failedRead.body.payload.like_count).toBeNull();
  });
  test('unreadable post rejects comment before mutation or counts read', async () => {
    const { createInteraction } = await import('../verseArch/verseModel.js'); createInteraction.mockClear();
    const result = await call(verseService.createVersePostComment, { viewer: PB, params: { postId: '5002' }, body: { text: '[sweep-test] denied' } });
    expect(result.statusCode).toBe(404); expect(createInteraction).not.toHaveBeenCalled();
    expect(world.countsReads).toEqual([]);
  });
});

// C-PRIV release 2.2.5: reread the same subject after moderation transitions.
// These are isolated signed-in handler contexts, not browser/login/live proof.
describe('C-PRIV current moderation state replaces prior readable state', () => {
  const boardRows = res => res.body.boards?.[0]?.items;
  const content = (viewer, target, kind) => call(subaccountContent.getSubaccountContent,
    { viewer, params: { subaccountId: String(target) }, query: { contentType: kind } });
  const surfaces = [
    ['071 profile', viewer => list(viewer, PA), res => res.body.posts, false],
    ['734 board previews', viewer => call(verseService.listBoards, { viewer, query: { subAccId: String(PA), previewPerBoard: '4' } }), boardRows, false],
    ['734 board detail', viewer => call(verseService.getBoard, { viewer, params: { boardId: '91' } }), res => res.body.board?.items, false],
    ['734 saved', viewer => call(verseService.getSubAccountSavedPosts, { viewer, params: { subAccId: String(PA) } }), res => res.body.posts, false],
    ['735 Overview posts', viewer => content(viewer, PA, 'posts'), res => res.body.items, true],
    ['735 Overview panel', viewer => call(overviewService.getPanelDataDirect, { viewer, params: { verseKey: 'aesthetics', panelKey: 'feed' }, query: { subaccountId: String(PA) } }), res => res.body.data?.posts, true],
    ['737 Overview board', viewer => content(viewer, viewer, 'boards'), res => res.body.items?.flatMap(board => board.items || []), false],
  ];
  test.each(surfaces)('%s: released → human hold → removed → released, without stale content', async (_label, read, rows, ownerOnly) => {
    world.tables.rora_posts = world.tables.rora_posts.filter(row => row.id === 5001);
    world.tables.verse_board_items = world.tables.verse_board_items.filter(row => row.post_id === 5001);
    const find = res => rows(res)?.find(row => Number(row.id) === 5001);
    for (const state of ['visible', 'quarantined', 'removed', 'visible']) {
      world.tables.moderation_subject_state = [held(5001, {
        visibility_state: state, decision_state: state === 'visible' ? 'clean' : state === 'removed' ? 'actioned' : 'pending_review',
        metadata: state === 'quarantined' ? { publicationGate: { hold: true, holdReason: 'awaiting_human_review' } } : {},
      })];
      const own = await read(PA), other = await read(PB);
      expect(own.statusCode).toBe(200);
      const item = find(own);
      expect(item).toBeDefined();
      if (state === 'removed') {
        expect(item._moderation.viewerVisibility).toBe('removed_notice');
        expect(item.mediaUrl).toBeNull();
        expect(JSON.stringify(item)).not.toMatch(/post 5001|5001\.png/);
      } else {
        expect(item.caption).toBe('[sweep-test] post 5001');
        expect(item.mediaUrl).toBe(`verse-posts/${A}/5001.png`);
      }
      if (ownerOnly) expect(other.statusCode).toBe(403);
      else {
        expect(other.statusCode).toBe(200);
        expect(Boolean(find(other))).toBe(state === 'visible');
      }
      if (ownerOnly || state !== 'visible') expect(JSON.stringify(other.body)).not.toMatch(/post 5001|5001\.png/);
    }
  });

  test('736 recipe metadata: author-only human hold, removal and read failure never survive restoration checks', async () => {
    const row = { ...world.tables.rora_posts.find(row => row.id === 5001), metadata: {
      reader: { title: '[sweep-test] title' }, showcase: { series: '[sweep-test] series' },
    } };
    for (const state of ['visible', 'quarantined', 'removed', 'visible']) {
      world.tables.moderation_subject_state = [held(5001, { visibility_state: state,
        decision_state: state === 'visible' ? 'clean' : 'pending_review' })];
      for (const viewer of [A, B, null]) {
        const shown = await recipeRead.filterRecipePublicationRows([row], viewer);
        const allowed = state === 'visible' || (state === 'quarantined' && viewer === A);
        expect(shown.length).toBe(allowed ? 1 : 0);
        if (allowed) expect(shown[0].metadata).toEqual(row.metadata);
      }
    }
    world.failing.add('moderation_subject_state');
    expect(await recipeRead.filterRecipePublicationRows([row], A)).toEqual([]);
    expect(await recipeRead.filterRecipePublicationRows([row], B)).toEqual([]);
    world.failing.clear();
    expect((await recipeRead.filterRecipePublicationRows([row], B))[0].metadata).toEqual(row.metadata);
  });
});


describe("2.2.5 board totals count readable entries before preview/page cuts", () => {
  const boards = (viewer, extra = {}) => call(verseService.listBoards, { viewer, query: { subAccId: String(PA), ...extra } });
  const detail = (viewer, extra = {}) => call(verseService.getBoard, { viewer, params: { boardId: "91" }, query: extra });
  test.each([0, 1, 2, 4])("owner preview %s has the same total, including redacted own removals", async (n) => {
    const r = await boards(PA, { previewPerBoard: String(n) });
    expect(r.statusCode).toBe(200);
    expect(r.body.boards[0].itemCount).toBe(4);
    expect(r.body.boards[0].items).toHaveLength(n);
  });
  test("preview fills from readable entries, not the first raw entry", async () => {
    world.tables.verse_board_items.find(x => x.id === 1).sort_index = 9;
    const r = await boards(PB);
    expect(r.body.boards[0].itemCount).toBe(1);
    expect(ids(r.body.boards[0].items)).toEqual([5001]);
  });
  test.each([0, 1, 3, 4])("detail page offset %s preserves total", async (offset) => {
    const r = await detail(PA, { limit: "1", offset: String(offset) });
    expect(r.statusCode).toBe(200);
    expect(r.body.board.itemCount).toBe(4);
    expect(ids(r.body.board.items)).toEqual([5001, 5002, 5003, 5004].slice(offset, offset + 1));
  });
  test("detail offset is over readable items and does not stop on a hidden raw entry", async () => {
    world.tables.verse_board_items.find(x => x.id === 1).sort_index = 9;
    const r = await detail(PB, { limit: "1" });
    expect(r.body.board.itemCount).toBe(1);
    expect(ids(r.body.board.items)).toEqual([5001]);
    const exhausted = await detail(PB, { limit: "1", offset: "1" });
    expect(exhausted.body.board.itemCount).toBe(1);
    expect(exhausted.body.board.items).toEqual([]);
  });
  test("Overview total excludes other-author removals but includes own held entries", async () => {
    const r = await call(subaccountContent.getSubaccountContent, { viewer: PB, params: { subaccountId: String(PB) }, query: { contentType: "boards" } });
    expect(r.statusCode).toBe(200);
    expect(r.body.items[0].itemCount).toBe(2);
    expect(r.body.items[0].items).toHaveLength(1);
  });
  test("private persona board detail refuses outsiders even when the board is public", async () => {
    world.settings.set(String(PA), { privacy: { accountPrivate: true } });
    expect((await detail(PB)).statusCode).toBe(403);
    expect((await boards(PB)).statusCode).toBe(403);
    expect((await detail(PA)).statusCode).toBe(200);
  });
  test.each(["verse_board_items", "rora_posts", "moderation_subject_state"])("failed %s read returns an error, never a zero total", async (table) => {
    world.failing.add(table);
    const r = await boards(PB);
    expect(r.statusCode).toBeGreaterThanOrEqual(500);
    expect(r.body.boards).toBeUndefined();
  });
});


describe("2.2.5 board read boundaries and committed save summaries", () => {
  const many = n => {
    world.tables.rora_posts = Array.from({ length: n }, (_, i) => post(10000 + i, A, PA, "aesthetics", "1", "public", T(1), { media: [] }));
    world.tables.verse_board_items = world.tables.rora_posts.map((p, i) => ({ id: 10000 + i, board_id: 91, post_id: p.id, sort_index: 0, added_at: T(1) }));
    world.tables.moderation_subject_state = [];
  };
  const listBoard = () => call(verseService.listBoards, { viewer: PB, query: { subAccId: String(PA) } });
  test.each([1001, 5000])("%s readable entries survive storage limits with stable id ties", async n => {
    many(n);
    const r = await listBoard();
    expect(r.statusCode).toBe(200);
    expect(r.body.boards[0].itemCount).toBe(n);
    expect(r.body.boards[0].countsUnavailable).toBeUndefined();
    expect(ids(r.body.boards[0].items)).toEqual([10000]);
    const page = await call(verseService.getBoard, { viewer: PB, params: { boardId: "91" }, query: { limit: "2", offset: String(n - 2) } });
    expect(page.body.board.itemCount).toBe(n);
    expect(ids(page.body.board.items)).toEqual([10000 + n - 2, 10000 + n - 1]);
  });
  test("capped scan is unknown, never a partial/zero total or a false end of paging", async () => {
    many(5001);
    const r = await listBoard();
    expect(r.body.boards[0]).toMatchObject({ itemCount: null, countsUnavailable: true });
    expect(ids(r.body.boards[0].items)).toEqual([10000]);
    const page = await call(verseService.getBoard, { viewer: PB, params: { boardId: "91" }, query: { offset: "5000" } });
    expect(page.statusCode).toBe(503);
    expect(page.body.board).toBeUndefined();
  });
  test("second page query failure cannot turn into a partial total", async () => {
    many(1001); world.failLaterBoardPage = true;
    const r = await listBoard();
    expect(r.statusCode).toBe(500);
    expect(r.body.boards).toBeUndefined();
  });
  test("a private board stays absent from others' lists and detail", async () => {
    world.tables.verse_boards[0].is_private = true;
    expect((await listBoard()).body.boards).toEqual([]);
    expect((await call(verseService.getBoard, { viewer: PB, params: { boardId: "91" } })).statusCode).toBe(403);
  });
  test.each([false, true])("save response uses readable summary; failed optional read=%s retains committed result", async fail => {
    world.tables.verse_boards.push({ ...world.tables.verse_boards[0], id: 93, subaccount_id: SB, verse_type: "aesthetic_club" });
    world.tables.verse_board_items.push(...[6001, 6004].map((id, i) => ({ id: 90 + i, board_id: 93, post_id: id, sort_index: i, added_at: T(1) })));
    world.failSummary = fail;
    const r = await call(verseService.addPostToBoard, { viewer: SB, scope: SELF, params: { boardId: "93" }, body: { postId: 6001 } });
    expect(r.statusCode).toBe(200);
    expect(world.boardWrites).toBe(1);
    expect(r.body).toMatchObject({ ok: true, added: true, postSaveCount: 1 });
    if (fail) expect(r.body).toMatchObject({ board: null, boardUnavailable: true });
    else {
      expect(r.body.board.itemCount).toBe(1);
      expect(ids(r.body.board.items)).toEqual([6001]);
      expect(JSON.stringify(r.body)).not.toContain("post 6004");
    }
  });
});


test("large board authority checks do not silently truncate distinct post owners", async () => {
  world.tables.rora_posts = [];
  world.tables.verse_board_items = [];
  world.tables.moderation_subject_state = [];
  for (let i = 0; i < 1001; i++) {
    const id = 20000 + i;
    world.tables.verse_sub_accounts.push(persona(id, id, "aesthetics"));
    world.tables.rora_posts.push(post(id, id, id, "aesthetics", "1", "public", T(1), { media: [] }));
    world.tables.verse_board_items.push({ id, board_id: 91, post_id: id, sort_index: i, added_at: T(1) });
  }
  const r = await call(verseService.listBoards, { viewer: PB, query: { subAccId: String(PA) } });
  expect(r.statusCode).toBe(200);
  expect(r.body.boards[0].itemCount).toBe(1001);
});
