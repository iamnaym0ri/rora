// Phase 8B (server) — Profile Verse comments: canonical commenter pictures and
// the existing block policy, in previews, the detail list and replies.
//
// The real service, the real block model (`user_blocks`, kind 'block' hides,
// 'restrict' never does) and the real picture resolver run against a table-
// aware Supabase double. Everything is synthetic.
//
//   - A commenter's picture goes through `resolveProfilePicture`, so a stored
//     literal "null", the retired default and a raw Storage URL never reach a
//     client as picture URLs.
//   - A viewer does not see comments by anyone they blocked or who blocked
//     them, in previews or in the list; replies under a withheld root go with
//     it; a restriction hides nothing; anonymous viewers have no relation.
//   - A reply across a block is refused, as `rora_comments` refuses it.

import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ tables: {}, calls: [], fail: new Set(), inserted: [] }));

vi.mock("../shared/db.js", () => {
  function sortRows(rows, orders) {
    const out = [...rows];
    for (const [col, asc] of [...orders].reverse()) {
      out.sort((a, b) => {
        const x = a[col]; const y = b[col];
        if (x === y) return 0;
        return (x < y ? -1 : 1) * (asc ? 1 : -1);
      });
    }
    return out;
  }
  function run(record) {
    if (db.fail.has(record.table)) return { data: null, error: new Error(`${record.table} unavailable`) };
    if (record.insert) {
      const row = { id: 900 + db.inserted.length, created_at: "2026-09-30T00:00:00Z", edited_at: null, ...record.insert };
      db.inserted.push(row);
      return { data: row, error: null };
    }
    let rows = [...(db.tables[record.table] || [])];
    const orders = [];
    let limit = null;
    let single = false;
    let head = false;
    for (const [op, ...args] of record.ops) {
      const [col, value, extra] = args;
      const nested = typeof col === "string" && col.includes(".");
      if (op === "eq" && !nested) rows = rows.filter((r) => String(r[col]) === String(value));
      if (op === "in" && !nested) rows = rows.filter((r) => value.map(String).includes(String(r[col])));
      if (op === "is") rows = rows.filter((r) => (r[col] ?? null) === value);
      if (op === "lt") rows = rows.filter((r) => r[col] < value);
      if (op === "not" && value === "in") {
        const ids = String(extra).replace(/[()]/g, "").split(",").filter(Boolean);
        rows = rows.filter((r) => !ids.includes(String(r[col])));
      }
      if (op === "or") {
        // Only the shape blockModel.isBlocked sends: and(a.eq.x,b.eq.y),and(...)
        const groups = [...String(col).matchAll(/and\(([^)]*)\)/g)].map((match) => match[1].split(",").map((term) => {
          const [field, operator, ...rest] = term.split(".");
          return { field, operator, value: rest.join(".") };
        }));
        rows = rows.filter((r) => groups.some((terms) => terms.every((t) => t.operator === "eq" && String(r[t.field]) === t.value)));
      }
      if (op === "order") orders.push([col, value?.ascending !== false]);
      if (op === "limit") limit = col;
      if (op === "maybeSingle" || op === "single") single = true;
      if (op === "select" && value?.head) head = true;
    }
    rows = sortRows(rows, orders);
    if (limit != null) rows = rows.slice(0, limit);
    if (head) return { data: null, count: rows.length, error: null };
    if (single) return { data: rows[0] || null, error: null };
    return { data: rows, count: rows.length, error: null };
  }
  function builder(table) {
    const record = { table, ops: [] };
    db.calls.push(record);
    const resolveWith = () => Promise.resolve(run(record));
    const proxy = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") return (onResolve, onReject) => resolveWith().then(onResolve, onReject);
        if (prop === "insert") return (row) => { record.insert = row; return proxy; };
        if (prop === "maybeSingle" || prop === "single") {
          return () => { record.ops.push([prop]); return resolveWith(); };
        }
        return (...args) => { record.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }
  const rpc = async (name, args) => {
    if (name === "get_profile_verse_engagement_counts") {
      return {
        data: (args.p_verse_ids || []).map((id) => ({
          verse_id: id,
          like_count: 0,
          comment_count: (db.tables.profile_verse_comments || []).filter((r) => Number(r.verse_id) === Number(id)).length,
          share_count: 0,
          member_count: 0,
          viewer_liked: false,
        })),
        error: null,
      };
    }
    return { data: [], error: null };
  };
  return { supabase: { from: (table) => builder(table), rpc } };
});
vi.mock("../verseArch/outreach/outreachDraftGuardInstance.js", () => ({
  outreachDraftGuard: {
    hidesVerse: async () => false,
    exclusionForOwner: async () => ({ all: false, ids: [] }),
  },
  verseIdInList: (ids) => `(${ids.join(",")})`,
}));
vi.mock("../roraArch/contracts/verseMetadataRegistry.js", () => ({
  getAllVerseMetadata: async () => new Map(),
  getVerseMetadata: async () => null,
  getBrowsableVerses: async () => [],
}));
vi.mock("../roraArch/contracts/profileVisibility.js", async (importOriginal) => ({
  ...(await importOriginal()),
  canViewUserProfile: async () => ({ allowed: true }),
}));
vi.mock("../roraArch/services/inboxService.js", () => ({
  emitVersePostLiked: async () => {},
  emitVersePostUnliked: async () => {},
  emitVersePostCommented: async () => {},
  emitMentionsFromText: async () => {},
}));
vi.mock("../roraArch/services/verseEventService.js", () => ({ recordEventSafe: async () => {} }));
// MAIN-B5 C5-2.08: comment access has its own suite (mainBatch5R2VerseEngagement);
// here every viewer may read and write, so only the block policy decides.
vi.mock("../roraArch/services/verseEngagementService.js", async (importOriginal) => {
  const actual = await importOriginal();
  const card = (verseId) => ({ verseId: Number(verseId), verse: { verse_id: Number(verseId) }, commentAccess: actual.COMMENT_ACCESS.READ_WRITE,
    anonymous: false, membersOnly: false, banned: false });
  return {
    ...actual,
    loadVerseCard: async (verseId) => card(verseId),
    loadVerseCards: async (verseIds) => new Map(verseIds.map((id) => [Number(id), card(id)])),
    ownerHiddenFrom: async () => false,
  };
});
vi.mock("../roraArch/services/recommendationService.js", () => ({ invalidateSnapshotCache: () => {} }));

process.env.SUPABASE_URL = "https://storage.example.test";
process.env.RORA_PUBLIC_MEDIA_ORIGIN = "https://api.rorasocial.com";
process.env.RORA_MEDIA_REFERENCE_SECRET = "synthetic-reference-secret-for-tests";

const { resetMediaReferenceKeys, mediaUrlForObject } = await import("../mediaArch/mediaReference.js");
resetMediaReferenceKeys();
const { DEFAULT_PROFILE_PICTURE_URL: DEFAULT_PROFILE_PICTURE } = await import("../roraArch/contracts/profileDefaults.js");
const service = await import("../roraArch/services/profileVerseLibraryService.js");

const OWNER = 7;
const STORAGE_URL = "https://storage.example.test/storage/v1/object/public/rora-media/users/23/pfp/a.png";
const RETIRED_DEFAULT = "https://i.pinimg.com/1200x/d9/9b/34/d99b34f5cdc46e1f8c1fa9166e17d341.jpg";
const at = (n) => `2026-09-${String(n).padStart(2, "0")}T00:00:00Z`;
const verse = (id) => ({
  verse_id: id, owner_user_id: OWNER, slug: `v-${id}`, template_key: "aesthetic_club", visibility: "public",
  status: "active", is_predefined: false, builder_config: {}, created_at: at(1), compiledName: `Verse ${id}`,
  publication: { audience: "public", follows_verse_visibility: true, status: "published", created_at: at(1) },
});
const comment = (id, verseId, userId, parent, n) => ({
  id, verse_id: verseId, user_id: userId, parent_comment_id: parent, body: `c${id}`, created_at: at(n), edited_at: null,
});
// MAIN-B5 C5-15.8 adds `isAuthor` (the Profile Verse post's author wrote it).
const KEYS = ["id", "verseId", "userId", "parentCommentId", "body", "createdAt", "editedAt", "username", "displayName", "profilePicture", "isAuthor"];

function respond() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}
const asViewer = (viewerId, verseId, body = undefined) => ({
  session: { user: { id: viewerId, username: `u${viewerId}` } },
  params: { verseId: String(verseId) },
  body,
});
const ids = (rows) => rows.map((row) => row.id);

beforeEach(() => {
  db.calls.length = 0;
  db.fail.clear();
  db.inserted.length = 0;
  db.tables = {
    verses: [verse(42), verse(41)],
    rora: [7, 9, 10, 11, 12, 13, 14, 21, 22, 23, 24, 25, 26].map((id) => ({ id, username: `u${id}`, name: `User ${id}` })),
    user_profiles: [
      { user_id: 13, profile_picture: null },
      { user_id: 21, profile_picture: "null" },
      { user_id: 22, profile_picture: RETIRED_DEFAULT },
      { user_id: 23, profile_picture: STORAGE_URL },
      // 24 has no profile row at all.
      { user_id: 25, profile_picture: mediaUrlForObject({ bucket: "rora-media", objectKey: "users/25/pfp/b.png" }) },
      { user_id: 26, profile_picture: "https://images.pexels.com/photos/1/p.jpg" },
    ],
    user_blocks: [
      { id: 1, user_id: 12, blocked_user_id: 9, kind: "block" }, // the viewer blocked 9
      { id: 2, user_id: 10, blocked_user_id: 12, kind: "block" }, // 10 blocked the viewer
      { id: 3, user_id: 12, blocked_user_id: 11, kind: "restrict" }, // a restriction hides nothing
      { id: 4, user_id: OWNER, blocked_user_id: 14, kind: "block" }, // the owner blocked 14
    ],
    friends: [],
    profile_verse_comments: [
      comment(101, 41, 9, null, 1), comment(102, 41, 13, 101, 2), comment(103, 41, 13, null, 3),
      comment(104, 41, 10, 103, 4), comment(105, 41, 11, 103, 5), comment(106, 41, 10, null, 6),
      comment(107, 41, 11, null, 7), comment(108, 41, 21, null, 8), comment(109, 41, 22, null, 9),
      comment(110, 41, 23, null, 10), comment(111, 41, 24, null, 11), comment(112, 41, 25, null, 12),
      comment(113, 41, 26, null, 13),
      comment(201, 42, 13, null, 20), comment(202, 42, 11, null, 21), comment(203, 42, 10, null, 22),
      comment(204, 42, 9, null, 23),
    ],
  };
});

describe("Profile Verse comment list", () => {
  it("withholds commenters blocked in either direction, and replies under a withheld root", async () => {
    const res = respond();
    await service.listComments(asViewer(12, 41), res);
    expect(res.statusCode).toBe(200);
    // 101 (by 9, blocked by the viewer) and its reply 102 are gone; 104 and 106
    // (by 10, who blocked the viewer) are gone; 105/107 by the restricted 11 stay.
    expect(ids(res.body.comments)).toEqual([103, 105, 107, 108, 109, 110, 111, 112, 113]);
    const query = db.calls.find((call) => call.table === "profile_verse_comments");
    expect(query.ops).toContainEqual(["not", "user_id", "in", "(9,10)"]);
  });

  it("changes nothing for a viewer with no block relation", async () => {
    const res = respond();
    await service.listComments(asViewer(13, 41), res);
    expect(ids(res.body.comments)).toEqual([101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113]);
    const query = db.calls.find((call) => call.table === "profile_verse_comments");
    expect(query.ops.some(([op]) => op === "not")).toBe(false);
  });

  it("still refuses a viewer the owner blocked", async () => {
    const res = respond();
    await service.listComments(asViewer(14, 41), res);
    expect(res.statusCode).toBe(404);
  });

  it("fails closed when the block relation cannot be read", async () => {
    db.fail.add("user_blocks");
    const res = respond();
    await service.listComments(asViewer(13, 41), res);
    expect(res.statusCode).not.toBe(200);
  });

  it("resolves every commenter picture canonically and keeps the response shape", async () => {
    const res = respond();
    await service.listComments(asViewer(13, 41), res);
    const byUser = new Map(res.body.comments.map((row) => [row.userId, row]));
    expect(byUser.get(21).profilePicture).toBe(DEFAULT_PROFILE_PICTURE); // stored literal "null"
    expect(byUser.get(22).profilePicture).toBe(DEFAULT_PROFILE_PICTURE); // retired default
    expect(byUser.get(24).profilePicture).toBe(DEFAULT_PROFILE_PICTURE); // no profile row
    expect(byUser.get(13).profilePicture).toBe(DEFAULT_PROFILE_PICTURE); // null
    expect(byUser.get(23).profilePicture.startsWith("https://api.rorasocial.com/media/v1/o/")).toBe(true);
    expect(byUser.get(23).profilePicture).not.toContain("storage.example.test");
    expect(byUser.get(25).profilePicture).toBe(db.tables.user_profiles.find((row) => row.user_id === 25).profile_picture);
    expect(byUser.get(26).profilePicture).toBe("https://images.pexels.com/photos/1/p.jpg");
    for (const row of res.body.comments) expect(Object.keys(row)).toEqual(KEYS);
  });
});

describe("Profile Verse comment previews", () => {
  it("excludes blocked commenters inside the query, so three visible previews can still fill", async () => {
    const out = await service.fetchProfileVerseLibrary({ ownerUserId: OWNER, viewerUserId: 12, viewerRelation: "outsider" });
    const verse42 = out.items.find((item) => item.verseId === 42);
    expect(ids(verse42.commentPreview)).toEqual([202, 201]);
    const query = db.calls.find((call) => call.table === "profile_verse_comments");
    expect(query.ops).toContainEqual(["not", "user_id", "in", "(9,10)"]);
    // The count is a number with no identity, and stays the stored total.
    expect(verse42.stats.commentCount).toBe(4);
  });

  it("applies no block relation to an anonymous viewer", async () => {
    const out = await service.fetchProfileVerseLibrary({ ownerUserId: OWNER, viewerUserId: null, viewerRelation: "outsider" });
    const verse42 = out.items.find((item) => item.verseId === 42);
    expect(ids(verse42.commentPreview)).toEqual([204, 203, 202]);
  });

  it("resolves preview pictures canonically", async () => {
    const out = await service.fetchProfileVerseLibrary({ ownerUserId: OWNER, viewerUserId: null, viewerRelation: "outsider" });
    for (const item of out.items) {
      for (const preview of item.commentPreview) {
        expect(Object.keys(preview)).toEqual(KEYS);
        expect(preview.profilePicture).not.toBe("null");
        expect(preview.profilePicture).not.toBe(RETIRED_DEFAULT);
        expect(preview.profilePicture).not.toContain("storage.example.test");
      }
    }
  });

  it("withholds previews, not the library, when the block relation cannot be read", async () => {
    db.fail.add("user_blocks");
    const out = await service.fetchProfileVerseLibrary({ ownerUserId: OWNER, viewerUserId: 13, viewerRelation: "outsider" });
    expect(out.items.length).toBe(2);
    for (const item of out.items) expect(item.commentPreview).toEqual([]);
  });
});

describe("Profile Verse replies", () => {
  it("refuses a reply across a block without revealing it", async () => {
    const res = respond();
    await service.createComment(asViewer(12, 41, { body: "hello", parentCommentId: 101 }), res);
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: "Invalid reply target" });
    expect(db.inserted).toEqual([]);
  });

  it("accepts a reply with no block between the two people", async () => {
    const res = respond();
    await service.createComment(asViewer(13, 41, { body: "hello", parentCommentId: 103 }), res);
    expect(res.statusCode).toBe(201);
    expect(db.inserted).toHaveLength(1);
    expect(Object.keys(res.body.comment)).toEqual(KEYS);
  });
});
