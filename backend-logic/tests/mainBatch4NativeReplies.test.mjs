import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

// Synthetic persistence only. Exercise both real runtime adapters and routers;
// no production database, session, social write or media request is available.
const h = vi.hoisted(() => ({ rows: {}, reads: [], recipe: "reader", blocked: [], omitted: [],
  notices: [], member: true, workAllowed: true, publicationAllowed: true, readAllowed: true,
  readFailure: false, writes: 0, rateKeys: [] }));

function micros(value) {
  const tail = (String(value).match(/\.(\d+)/)?.[1] || "").padEnd(6, "0").slice(3, 6);
  return BigInt(Date.parse(value)) * 1000n + BigInt(tail || 0);
}

function query(table) {
  const read = { table, filters: [], orders: [], limit: null };
  h.reads.push(read);
  const tests = [];
  const result = () => {
    let rows = (h.rows[table] || []).filter(row => tests.every(test => test(row)));
    const count = rows.length;
    rows = [...rows].sort((a, b) => {
      for (const [key, ascending] of read.orders) {
        const av = key === "created_at" ? micros(a[key]) : a[key];
        const bv = key === "created_at" ? micros(b[key]) : b[key];
        if (av !== bv) return (av < bv ? -1 : 1) * (ascending ? 1 : -1);
      }
      return 0;
    });
    return { data: read.head ? null : rows.slice(0, read.limit ?? rows.length), count,
      error: h.readFailure && table === "rora_comments" ? new Error("fixture read unavailable") : null };
  };
  const builder = {
    select(columns, options = {}) { read.columns = columns; read.head = options.head; return this; },
    eq(key, value) { read.filters.push([key, value]); tests.push(row => String(row[key]) === String(value)); return this; },
    is(key, value) { read.filters.push([key, value]); tests.push(row => (row[key] ?? null) === value); return this; },
    in(key, values) { tests.push(row => values.map(String).includes(String(row[key]))); return this; },
    contains(key, value) {
      const includes = (actual, expected) => Object.entries(expected).every(([k, v]) => v && typeof v === "object"
        ? includes(actual?.[k], v) : actual?.[k] === v);
      tests.push(row => includes(row[key], value)); return this;
    },
    order(key, { ascending }) { read.orders.push([key, ascending]); return this; },
    limit(value) { read.limit = value; return this; },
    or(value) {
      read.cursorPredicate = value;
      const match = /^created_at\.(gt|lt)\.(.+),and\(created_at\.eq\.(.+),id\.(gt|lt)\.(\d+)\)$/.exec(value);
      if (!match || match[1] !== match[4] || match[2] !== match[3]) throw new Error("Unexpected keyset predicate");
      const [, op, timestamp, , , id] = match;
      tests.push(row => {
        const diff = micros(row.created_at) - micros(timestamp);
        return op === "gt" ? diff > 0n || diff === 0n && row.id > Number(id)
          : diff < 0n || diff === 0n && row.id < Number(id);
      });
      return this;
    },
    then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
    maybeSingle() { const r = result(); return Promise.resolve({ ...r, data: r.data?.[0] || null }); },
  };
  return builder;
}

vi.mock("../shared/db.js", () => ({ supabase: { from: table => query(table),
  rpc: () => { h.writes++; throw new Error("No RPC permitted in this read fixture"); } } }));
vi.mock("../shared/supabaseAdmin.js", () => ({ supabaseAdmin: {} }));
vi.mock("../verseArch/designStudio/designStudioService.js", () => ({ designStudioService: {} }));
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("../moderationArch/moderationHooks.js", () => ({ filterPosts: rows => rows,
  filterComments: async rows => rows.filter(row => !h.omitted.includes(row.id)).map(row => h.notices.includes(row.id)
    ? { ...row, text: "", _moderation: { viewerVisibility: "removed_notice", reportable: false } } : row),
  moderateSharedContent: () => { h.writes++; throw new Error("No moderation writes permitted"); } }));
vi.mock("../roraArch/models/blockModel.js", () => ({ getBidirectionalBlockedIds: async () => h.blocked }));
vi.mock("../verseArch/verseModel.js", () => ({
  fetchVerseById: async verseId => ({ verse_id: verseId, owner_user_id: 7, is_predefined: false,
    compiled_payload: { manifest: { recipe: { key: h.recipe } } } }),
  fetchActiveMembership: async (verseId, userId) => h.member ? h.rows.verse_memberships.find(row =>
    row.verse_id === verseId && row.user_id === userId && row.status === "active") || null : null,
}));
vi.mock("../verseArch/services/recipeInstanceService.js", () => ({ getActiveRecipeInstanceForVerse: async () => ({
  id: 1, status: "active", recipe_key: h.recipe,
  archetype_key: h.recipe === "reader" ? "editorial_journal" : "gallery_showcase",
}) }));
vi.mock("../verseArch/shared/verseContentSubstrate.js", () => ({ fetchAuthorizedSelfVersePost: async () =>
  h.workAllowed ? { id: 100 } : null }));
vi.mock("../verseArch/shared/selfVerseVisibilityPolicy.js", () => ({ evaluateSelfVersePostVisibility: () => ({ canView: h.workAllowed }) }));
vi.mock("../verseArch/recipes/recipePublicationRead.js", () => ({
  filterRecipePublicationRows: async rows => h.publicationAllowed ? rows : [], getRecipePublicationReview: async () => null,
}));
vi.mock("../verseArch/resources/verseResourceService.js", () => ({
  commitProfileImageResourceChange: vi.fn(), createProfileImageResource: vi.fn(), discardProfileImageResource: vi.fn(),
  resolveProfileImageRenditions: vi.fn(), validateProfileImageResources: vi.fn(),
  SHOWCASE_WORK_IMAGE_AUTHORITY: "showcase", SHOWCASE_WORK_IMAGE_RENDITION: "work.main",
  describeDelegatedImages: vi.fn(), resolveDelegatedImageAccess: vi.fn(), resolveDelegatedImageTarget: vi.fn(),
}));
vi.mock("../middlewares/requireAuth.js", () => ({ default: (req, res, next) => {
  if (!req.headers["x-fixture-user"]) return res.status(401).json({ error: "Authentication required" });
  req.user = { id: Number(req.headers["x-fixture-user"]) }; next();
} }));
vi.mock("../middlewares/optionalAuth.js", () => ({ default: (_req, _res, next) => next() }));
vi.mock("../middlewares/multer.js", () => ({ uploadResource: { single: () => (_req, _res, next) => next() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async args => {
  h.rateKeys.push(args); return { allowed: h.readAllowed };
} }));

import * as reader from "../verseArch/recipes/readerRuntimeService.js";
import * as showcase from "../verseArch/recipes/showcaseRuntimeService.js";
import readerRouter from "../verseArch/recipes/readerRoutes.js";
import showcaseRouter from "../verseArch/recipes/showcaseRoutes.js";

const args = { verseId: 41, userId: 8, workId: 100 };
const rootId = 90;
function comment(id, parent = rootId, overrides = {}) {
  return { id, post_id: 100, user_id: 8, verse_subaccount_id: 18, text: `Comment ${id}`,
    parent_comment_id: parent, created_at: "2026-10-16T00:00:00.123456+00:00", edited_at: null, ...overrides };
}
function seedReplies(count) { h.rows.rora_comments.push(...Array.from({ length: count }, (_, i) => comment(1000 + i))); }
function decode(raw) { return JSON.parse(Buffer.from(raw, "base64url").toString()); }
function encode(value) { return Buffer.from(JSON.stringify(value)).toString("base64url"); }

beforeEach(() => {
  Object.assign(h, { reads: [], blocked: [], omitted: [], notices: [], member: true, workAllowed: true,
    publicationAllowed: true, readAllowed: true, readFailure: false, writes: 0, rateKeys: [] });
  h.rows = {
    verse_memberships: [{ user_id: 8, verse_id: 41, subaccount_id: 18, status: "active" }],
    verse_sub_accounts: [{ id: 18, user_id: 8, verse_id: 41, profiledata: { displayName: "Verse persona", pfp: "/media/avatar.png" } }],
    rora_posts: [{ id: 100, verse_id: "41", user_id: 7, visibility: "public",
      metadata: { reader: { kind: "work", discussionEnabled: true }, showcase: { kind: "work" } } }],
    rora_comments: [comment(rootId, null)],
  };
});

describe.each([
  { recipe: "reader", path: "reader", prefix: "READER", list: reader.listReaderDiscussion, replies: input => reader.listReaderDiscussionReplies(input), router: readerRouter },
  { recipe: "showcase_wall", path: "showcase", prefix: "SHOWCASE", list: showcase.listShowcaseDiscussion, replies: input => showcase.listShowcaseDiscussionReplies(input), router: showcaseRouter },
])("$path native reply continuation", ({ recipe, path, prefix, list, replies, router }) => {
  beforeEach(() => { h.recipe = recipe; });
  const getReplies = extra => replies({ ...args, parentId: rootId, ...extra });
  const route = `/verses/41/${path}/works/100/discussion/${rootId}/replies`;
  const app = express(); app.use("/verses", router);

  it("reaches all 225 replies past the former 100-row cap without duplicates", async () => {
    seedReplies(225);
    const initial = await list(args);
    const thread = initial.threads[0];
    expect(thread.replies).toHaveLength(100);
    expect(thread.repliesComplete).toBe(false);
    expect(thread.replyCount).toBeUndefined();
    const seen = thread.replies.map(row => row.id);
    let cursor = thread.repliesNextCursor;
    for (let pages = 0; cursor; pages++) {
      expect(pages).toBeLessThan(8);
      const page = await getReplies({ cursor, limit: 20 });
      expect(page.parentId).toBe(String(rootId));
      expect(page.replies.length).toBeLessThanOrEqual(20);
      seen.push(...page.replies.map(row => row.id));
      if (!page.repliesComplete) expect(page.repliesNextCursor).not.toBe(cursor);
      cursor = page.repliesNextCursor;
      expect(page.repliesComplete).toBe(cursor === null);
    }
    expect(seen).toEqual(Array.from({ length: 225 }, (_, i) => String(1000 + i)));
    expect(new Set(seen).size).toBe(225);
    expect(h.writes).toBe(0);
  });

  it("distinguishes exact fanout exhaustion from a capped preview", async () => {
    seedReplies(100);
    const thread = (await list(args)).threads[0];
    expect(thread).toMatchObject({ repliesComplete: true, repliesNextCursor: null });
    h.rows.rora_comments.push(comment(1100));
    expect((await list(args)).threads[0]).toMatchObject({ repliesComplete: false, repliesNextCursor: expect.any(String) });
  });

  it("provides continuation for roots starved by another root's preview", async () => {
    seedReplies(101);
    h.rows.rora_comments.push(comment(91, null), comment(2000, 91));
    const threads = (await list(args)).threads;
    const starved = threads.find(row => row.id === "91");
    expect(starved.replies).toEqual([]);
    expect(starved.repliesComplete).toBe(false);
    const page = await getReplies({ parentId: 91, cursor: starved.repliesNextCursor });
    expect(page.replies.map(row => row.id)).toEqual(["2000"]);
    expect(page).toMatchObject({ repliesComplete: true, repliesNextCursor: null });
  });

  it("may finish a conservative preview cursor with no additional replies", async () => {
    seedReplies(101); h.rows.rora_comments.push(comment(91, null));
    const empty = (await list(args)).threads.find(row => row.id === "91");
    expect(empty.repliesComplete).toBe(false);
    expect(await getReplies({ parentId: 91, cursor: empty.repliesNextCursor })).toMatchObject({
      parentId: "91", replies: [], repliesComplete: true, repliesNextCursor: null,
    });
  });

  it("keeps root pagination separate and resumes each partially loaded root at its own row", async () => {
    h.rows.rora_comments.push(comment(91, null), comment(89, null));
    h.rows.rora_comments.push(...Array.from({ length: 130 }, (_, i) => comment(1000 + i, i % 2 ? 91 : 90)));
    // A foreign Work's child must not enter either the preview or continuation.
    h.rows.rora_comments.push(comment(5000, rootId, { post_id: 200 }));
    const first = await list({ ...args, limit: 2 });
    expect(first.threads.map(row => row.id)).toEqual(["91", "90"]);
    expect(first.nextCursor).toEqual(expect.any(String));
    for (const thread of first.threads) {
      expect(thread.replies).toHaveLength(50);
      const page = await getReplies({ parentId: Number(thread.id), cursor: thread.repliesNextCursor });
      expect([...thread.replies, ...page.replies].map(row => row.id)).toEqual(
        Array.from({ length: 130 }, (_, i) => 1000 + i).filter(id => id % 2 === (thread.id === "91" ? 1 : 0)).map(String),
      );
      expect(page.repliesComplete).toBe(true);
    }
    const last = await list({ ...args, limit: 2, cursor: first.nextCursor });
    expect(last.threads.map(row => row.id)).toEqual(["89"]);
    expect(last.nextCursor).toBeNull();
  });

  it("cannot use a previously issued cursor after membership is revoked", async () => {
    seedReplies(101);
    const cursor = (await list(args)).threads[0].repliesNextCursor;
    h.reads = []; h.member = false;
    await expect(getReplies({ cursor })).rejects.toMatchObject({ httpStatus: 404, code: `${prefix}_NOT_FOUND` });
    expect(h.reads.filter(read => read.table === "rora_comments")).toHaveLength(0);
  });

  it("advances across fully filtered pages and retains safe notice/edited/persona projections", async () => {
    seedReplies(6); h.omitted = [1000, 1001, 1002]; h.notices = [1003];
    h.rows.rora_comments.find(row => row.id === 1003).edited_at = "2026-10-16T01:02:03.654321Z";
    const hidden = await getReplies({ limit: 3 });
    expect(hidden).toMatchObject({ replies: [], repliesComplete: false, repliesNextCursor: expect.any(String) });
    const visible = await getReplies({ limit: 3, cursor: hidden.repliesNextCursor });
    expect(visible.replies.map(row => row.id)).toEqual(["1003", "1004", "1005"]);
    expect(visible.replies[0]).toMatchObject({ text: "", editedAt: "2026-10-16T01:02:03.654321Z", canManage: true,
      _moderation: { viewerVisibility: "removed_notice", reportable: false },
      author: { subaccountId: "18", displayName: "Verse persona", avatar: { src: "/media/avatar.png" } } });
    expect(visible.repliesComplete).toBe(true);
  });

  it("filters blocked reply authors and leaves an inactive author's permitted text anonymous", async () => {
    seedReplies(3); h.blocked = [9];
    h.rows.rora_comments.find(row => row.id === 1000).user_id = 9;
    h.rows.rora_comments.find(row => row.id === 1001).verse_subaccount_id = 99;
    const page = await getReplies();
    expect(page.replies.map(row => row.id)).toEqual(["1001", "1002"]);
    expect(page.replies[0].author).toBeNull();
  });

  it.each(["missing", "cross-work", "nested", "blocked", "omitted"])("denies %s parents before reading children", async disposition => {
    seedReplies(3);
    const root = h.rows.rora_comments[0];
    if (disposition === "missing") h.rows.rora_comments.shift();
    if (disposition === "cross-work") root.post_id = 200;
    if (disposition === "nested") root.parent_comment_id = 89;
    if (disposition === "blocked") { root.user_id = 9; h.blocked = [9]; }
    if (disposition === "omitted") h.omitted = [rootId];
    await expect(getReplies()).rejects.toMatchObject({ httpStatus: 404, code: `${prefix}_COMMENT_NOT_FOUND` });
    expect(h.reads.filter(read => read.table === "rora_comments")).toHaveLength(1);
  });

  it.each(["membership", "persona", "visibility", "publication", "cross-Verse"])("rechecks %s before any comment lookup", async disposition => {
    if (disposition === "membership") h.member = false;
    if (disposition === "persona") h.rows.verse_sub_accounts[0].deactivated_at = "2026-10-16T00:00:00Z";
    if (disposition === "visibility") h.workAllowed = false;
    if (disposition === "publication") h.publicationAllowed = false;
    if (disposition === "cross-Verse") h.rows.rora_posts[0].verse_id = "42";
    await expect(getReplies()).rejects.toMatchObject({ httpStatus: disposition === "persona" ? 503 : 404 });
    expect(h.reads.filter(read => read.table === "rora_comments")).toHaveLength(0);
  });

  it("preserves microsecond and ID ordering through ties and a deleted cursor row", async () => {
    h.rows.rora_comments.push(
      comment(1000, rootId, { created_at: "2026-10-16T00:00:00.123455+00:00" }),
      comment(1001), comment(1002),
      comment(1003, rootId, { created_at: "2026-10-16T00:00:00.123457+00:00" }),
    );
    const first = await getReplies({ limit: 2 });
    expect(first.replies.map(row => row.id)).toEqual(["1000", "1001"]);
    expect(decode(first.repliesNextCursor).after.createdAt).toBe("2026-10-16T00:00:00.123456+00:00");
    h.rows.rora_comments = h.rows.rora_comments.filter(row => row.id !== 1001);
    const next = await getReplies({ limit: 2, cursor: first.repliesNextCursor });
    expect(next.replies.map(row => row.id)).toEqual(["1002", "1003"]);
  });

  it.each(["recipe", "verseId", "workId", "parentId", "kind", "version", "timestamp", "id"])("rejects mismatched or malformed cursor %s", async key => {
    seedReplies(3);
    const token = decode((await getReplies({ limit: 1 })).repliesNextCursor);
    if (key === "timestamp") token.after.createdAt = "2026-10-16T00:00:00Z),id.gt.0";
    else if (key === "id") token.after.id = -1;
    else token[key] = "different";
    await expect(getReplies({ cursor: encode(token) })).rejects.toMatchObject({ httpStatus: 400, code: `${prefix}_DISCUSSION_CURSOR_INVALID` });
  });

  it.each(["not+base64", "x".repeat(2048), encode(null), encode([])])("rejects malformed cursor input", async cursor => {
    await expect(getReplies({ cursor })).rejects.toMatchObject({ httpStatus: 400 });
  });

  it("bounds reply pages to 100 and keeps failures explicit", async () => {
    seedReplies(102);
    const page = await getReplies({ limit: 100000 });
    expect(page.replies).toHaveLength(100);
    expect(h.reads.filter(read => read.table === "rora_comments" && read.limit != null).at(-1).limit).toBe(101);
    h.readFailure = true;
    await expect(getReplies()).rejects.toThrow("fixture read unavailable");
  });

  it("serves the authorized read through the real router and shared rate-limit bucket", async () => {
    seedReplies(2);
    const response = await request(app).get(route).set("x-fixture-user", "8").query({ limit: 1 });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ ok: true, parentId: "90", replies: [{ id: "1000" }], repliesComplete: false });
    const next = await request(app).get(route).set("x-fixture-user", "8").query({ limit: 1, cursor: response.body.repliesNextCursor });
    expect(next.body).toMatchObject({ ok: true, replies: [{ id: "1001" }], repliesComplete: true, repliesNextCursor: null });
    expect(h.rateKeys).toEqual([{ key: `${path}-read:8`, windowSec: 60, limit: 120 }, { key: `${path}-read:8`, windowSec: 60, limit: 120 }]);
    expect(h.writes).toBe(0);
  });

  it("preserves HTTP authentication, rate denial, access denial and dependency failure", async () => {
    expect((await request(app).get(route)).status).toBe(401);
    expect(h.reads).toEqual([]);
    h.readAllowed = false;
    const rate = await request(app).get(route).set("x-fixture-user", "8");
    expect(rate.status).toBe(429); expect(rate.body.code).toBe("RATE_LIMITED");
    expect(h.reads).toEqual([]);
    h.readAllowed = true; h.member = false;
    expect((await request(app).get(route).set("x-fixture-user", "8")).status).toBe(404);
    h.member = true; h.readFailure = true;
    const failure = await request(app).get(route).set("x-fixture-user", "8");
    expect(failure.status).toBe(500); expect(failure.body).toMatchObject({ ok: false, code: `${prefix}_INTERNAL_ERROR` });
  });

  // MAIN-B5 C5-2.2: the Main comment window's background refresh re-reads this
  // route; an unchanged discussion revalidates with 304 and no body.
  it("answers an unchanged background re-read with 304 and a changed one with 200", async () => {
    const discussion = `/verses/41/${path}/works/100/discussion`;
    const first = await request(app).get(discussion).set("x-fixture-user", "8");
    expect(first.status).toBe(200);
    const again = await request(app).get(discussion).set("x-fixture-user", "8").set("If-None-Match", first.headers.etag);
    expect(again.status).toBe(304); expect(again.text).toBe("");
    h.rows.rora_comments.push(comment(91, null));
    const changed = await request(app).get(discussion).set("x-fixture-user", "8").set("If-None-Match", first.headers.etag);
    expect(changed.status).toBe(200); expect(changed.body.threads).toHaveLength(2);
    expect(h.writes).toBe(0);
  });
});

it("Reader discussion-disabled works still deny before looking up a parent", async () => {
  h.recipe = "reader"; h.rows.rora_posts[0].metadata.reader.discussionEnabled = false;
  await expect(reader.listReaderDiscussionReplies({ ...args, parentId: rootId })).rejects.toMatchObject({ code: "READER_DISCUSSION_NOT_FOUND", httpStatus: 404 });
  expect(h.reads.filter(read => read.table === "rora_comments")).toHaveLength(0);
});
