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
      return out;
    };
    const result = () => {
      world.calls.push(table);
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
    if (name === "lifecycle_hidden_subjects") {
      const existing = new Set(posts().map((p) => String(p.id)));
      return { data: args.p_ids.filter((id) => !existing.has(String(id))).map((subject_id) => ({ subject_id })), error: null };
    }
    if (name === "allowed_contact_content_v1") {
      const owner = (id) => posts().find((p) => String(p.id) === String(id))?.user_id;
      return { data: args.p_ids.filter((id) => !world.blocked.has(`${args.p_viewer}:${owner(id)}`)), error: null };
    }
    if (name === "get_verse_post") return { data: posts().filter((p) => String(p.id) === String(args.p_post_id)), error: null };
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
    fetchSubAccountById: vi.fn(async ({ subAccId }) => sub(subAccId)),
    fetchSubAccountsByIds: vi.fn(async ({ subAccIds }) => subAccIds.map(sub).filter(Boolean)),
    getVerseSettingsForSubAccId: vi.fn(async ({ subAccId }) => world.settings.get(String(subAccId)) || {}),
    getVerseSettingsRowsForUsers: vi.fn(async () => []),
    fetchVerseById: vi.fn(async (id) => verse(id)),
    fetchActiveMembership: vi.fn(async (verseId, userId) => member(verseId, (m) => Number(m.user_id) === Number(userId))),
    fetchActiveMembershipBySubAccId: vi.fn(async ({ verseId, subAccId }) => member(verseId, (m) => String(m.subaccount_id) === String(subAccId))),
    fetchFeedCandidates: vi.fn(async () => []),
    findDirectDmThreadIdBetweenRpc: vi.fn(async () => null),
    upsertEmbeddingJob: vi.fn(async () => {}),
  };
});

const verseService = await import("../verseArch/verseService.js");

// ── The fixture world ──
const A = 7, B = 8, C = 9, D = 10;              // author, another member, the self-Verse owner, a non-member
const PA = 701, PB = 801, PD = 1001;            // predefined Aesthetic personas
const SA = 7041, SB = 8041, SC = 9041, SD = 1041; // self-Verse 41 personas (SD's user is not a member)
const T = (n) => `2026-11-02T06:${String(n).padStart(2, "0")}:00.000Z`;
const persona = (id, user_id, versetype, verse_id = null) => ({ id, user_id, versetype, verse_id, acc_settings: {}, deactivated_at: null });
const post = (id, user_id, verse_subaccount_id, verse_type, verse_id, visibility, created_at, extra = {}) => ({
  id, user_id, verse_subaccount_id, verse_type, verse_id, visibility, created_at, post_type: "post",
  text_content: `[sweep-test] post ${id}`, media: [{ url: `verse-posts/${user_id}/${id}.png`, type: "image", isCover: true }],
  like_count: 0, comment_count: 0, view_count: 0, save_count: 0, metadata: {}, ...extra });
const held = (id, extra = {}) => ({ subject_type: "post", subject_id: String(id), visibility_state: "soft_hidden", decision_state: "pending_review",
  reason_codes: [], owner_user_id: A, metadata: { publicationGate: { hold: true, holdReason: "uncertain_result", reasonCodes: [], heldAt: T(30) } },
  updated_at: T(30), ...extra });

function seed() {
  world.failing.clear(); world.blocked.clear(); world.settings.clear(); world.calls.length = 0;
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
function call(handler, { viewer, scope = PRE, params = {}, query = {} }) {
  const sub = subOf(viewer);
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(v) { this.body = v; return this; },
    setHeader() {}, getHeader() {}, set() { return this; } };
  const req = { params, query, headers: {}, user: { id: sub.user_id }, session: { user: { id: sub.user_id } },
    verseCtx: { userId: sub.user_id, verseType: scope.verseType, verseId: scope.verseId, subaccount: sub } };
  return Promise.resolve(handler(req, res)).then(() => res);
}
const list = (viewer, target, scope = PRE, query = {}) => call(verseService.getSubAccountPosts, { viewer, scope, params: { subAccId: String(target) }, query });
const ids = (rows) => (rows || []).map((p) => Number(p.id));

const fixture = {};
beforeEach(seed);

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
