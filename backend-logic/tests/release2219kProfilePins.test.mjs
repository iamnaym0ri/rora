// Release 2.2.19k S2 (owner brief P1–P4): pinned profile Verse posts, API side.
//
// The REAL library service and the REAL pin module run against a table-aware
// Supabase double that applies every filter the library sends (including the
// embedded publication's status and audience), so ordering, paging and audience
// are measured on what the queries would return. Everything is synthetic.
//
//   - The first page leads with the pins the viewer may see, newest Verse first,
//     then the rest; later pages never repeat a pin; the cursor is the last
//     unpinned item, so walking every page yields every item exactly once.
//   - A pin never widens visibility: a friends-only or self-only pin is absent
//     for a viewer who may not see that item, on every page.
//   - An outreach draft never surfaces, pinned or not.
//   - Reading pins fails soft: the profile is the unpinned list, nothing more.
//   - The pin and unpin routes map the database's answers to the contract's
//     codes and `userMessage`s; the controller sends `content.pinLimit = 3`.
//
// The database half (limit under concurrency, owner-only, auto-drop, grants) is
// tests/release2219kProfilePins.pgproof.mjs.

import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  tables: {},
  pins: [],
  drafts: [],
  pinsFail: false,
  rpcCalls: [],
  rpcAnswer: null,
  calls: [],
}));

vi.mock("../shared/db.js", () => {
  const nestedValue = (row, path) => path.split(".").reduce((value, key) => {
    const next = Array.isArray(value) ? value[0] : value;
    return next == null ? undefined : next[key];
  }, row);
  function run(record) {
    let rows = [...(db.tables[record.table] || [])];
    const orders = [];
    let limit = null;
    let head = false;
    for (const [op, col, value, extra] of record.ops) {
      const read = (row) => (String(col).includes(".") ? nestedValue(row, col) : row[col]);
      if (op === "select" && value?.head) head = true;
      if (op === "eq") rows = rows.filter((row) => String(read(row)) === String(value));
      if (op === "in") rows = rows.filter((row) => value.map(String).includes(String(read(row))));
      if (op === "lt") rows = rows.filter((row) => Number(read(row)) < Number(value));
      if (op === "not" && value === "in") {
        const ids = String(extra).replace(/[()]/g, "").split(",").filter(Boolean);
        rows = rows.filter((row) => !ids.includes(String(read(row))));
      }
      if (op === "order") orders.push([col, value?.ascending !== false]);
      if (op === "limit") limit = col;
    }
    for (const [col, asc] of [...orders].reverse()) {
      rows.sort((a, b) => (a[col] === b[col] ? 0 : (a[col] < b[col] ? -1 : 1) * (asc ? 1 : -1)));
    }
    if (limit != null) rows = rows.slice(0, limit);
    if (head) return { data: null, count: rows.length, error: null };
    return { data: rows, count: rows.length, error: null };
  }
  function builder(table) {
    const record = { table, ops: [] };
    db.calls.push(record);
    const proxy = new Proxy({}, {
      get(_target, prop) {
        if (prop === "then") return (onResolve, onReject) => Promise.resolve(run(record)).then(onResolve, onReject);
        if (prop === "maybeSingle" || prop === "single") {
          return () => Promise.resolve(run(record)).then((r) => ({ ...r, data: r.data?.[0] || null }));
        }
        return (...args) => { record.ops.push([prop, ...args]); return proxy; };
      },
    });
    return proxy;
  }
  const rpc = async (name, args) => {
    db.rpcCalls.push([name, args]);
    if (name === "profile_verse_pins_v1") {
      if (db.pinsFail) return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
      const owned = new Set((db.tables.verses || []).filter((v) => Number(v.owner_user_id) === Number(args.p_owner)).map((v) => v.verse_id));
      return { data: db.pins.filter((pin) => owned.has(pin.verse_id)), error: null };
    }
    if (name === "get_profile_verse_engagement_counts") {
      return { data: (args.p_verse_ids || []).map((id) => ({ verse_id: id, like_count: 0, comment_count: 0, share_count: 0, member_count: 0, viewer_liked: false })), error: null };
    }
    if (name === "pin_profile_verse_v1" || name === "unpin_profile_verse_v1") return db.rpcAnswer(name, args);
    return { data: [], error: null };
  };
  return { supabase: { from: (table) => builder(table), rpc } };
});
vi.mock("../verseArch/outreach/outreachDraftGuardInstance.js", () => ({
  outreachDraftGuard: {
    hidesVerse: async ({ verseId }) => db.drafts.includes(Number(verseId)),
    exclusionForOwner: async () => ({ all: false, ids: [...db.drafts] }),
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
vi.mock("../roraArch/services/verseEngagementService.js", async (importOriginal) => {
  const actual = await importOriginal();
  const card = (verseId) => ({ verseId: Number(verseId), verse: { verse_id: Number(verseId) }, commentAccess: actual.COMMENT_ACCESS.READ_WRITE,
    anonymous: false, membersOnly: false, banned: false });
  return {
    ...actual,
    loadVerseCard: async (verseId) => card(verseId),
    loadVerseCards: async (verseIds) => new Map(verseIds.map((id) => [Number(id), card(id)])),
  };
});
vi.mock("../roraArch/services/recommendationService.js", () => ({ invalidateSnapshotCache: () => {} }));

process.env.SUPABASE_URL ||= "https://storage.example.test";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "synthetic";
process.env.RORA_PUBLIC_MEDIA_ORIGIN ||= "https://api.rorasocial.com";
process.env.RORA_MEDIA_REFERENCE_SECRET ||= "synthetic-reference-secret-for-tests";

const service = await import("../roraArch/services/profileVerseLibraryService.js");
const { makeProfileVersePins, PIN_REFUSALS } = await import("../roraArch/services/profileVersePins.js");
const { PROFILE_VERSE_PIN_LIMIT } = await import("../roraArch/contracts/profileVerseLibrary.js");

const OWNER = 7;
const FRIEND = 12;
const STRANGER = 30;
const AT = "2026-11-19T09:00:00.000Z";
const verse = (id, audience = "public", extra = {}) => ({
  verse_id: id, owner_user_id: OWNER, slug: `v-${id}`, template_key: "aesthetic_club", visibility: audience === "public" ? "public" : "invite_only",
  status: "active", is_predefined: false, builder_config: {}, created_at: AT, compiledName: `Verse ${id}`,
  publication: { audience, follows_verse_visibility: true, status: "published", created_at: AT },
  ...extra,
});
const pin = (verseId, minute = 0) => ({ verse_id: verseId, pinned_at: `2026-11-19T10:${String(minute).padStart(2, "0")}:00+00:00` });

const as = {
  self: { viewerUserId: OWNER, viewerRelation: "self" },
  friend: { viewerUserId: FRIEND, viewerRelation: "friend" },
  outsider: { viewerUserId: STRANGER, viewerRelation: "outsider" },
  guest: { viewerUserId: null, viewerRelation: "outsider" },
};
const library = (viewer, extra = {}) => service.fetchProfileVerseLibrary({ ownerUserId: OWNER, ...as[viewer], ...extra });
const ids = (result) => result.items.map((item) => item.verseId);
const pinnedIds = (result) => result.items.filter((item) => item.pinned).map((item) => item.verseId);

async function walk(viewer, limit) {
  const pages = [];
  let before = null;
  for (let guard = 0; guard < 50; guard += 1) {
    const page = await library(viewer, { limit, before });
    pages.push(page);
    if (!page.hasMore) break;
    before = page.nextCursor;
  }
  return pages;
}

beforeEach(() => {
  db.calls.length = 0;
  db.rpcCalls.length = 0;
  db.drafts = [];
  db.pinsFail = false;
  db.rpcAnswer = () => ({ data: null, error: { message: "no answer set" } });
  // Ten published Verse posts 101..110. Audience: 103 friends, 105 self, the rest public.
  // 111 is archived on the profile and 112 is a discarded Verse: never listed.
  db.tables = {
    verses: [
      ...[101, 102, 104, 106, 107, 108, 109, 110].map((id) => verse(id)),
      verse(103, "friends"),
      verse(105, "self"),
      verse(111, "public", { publication: { audience: "public", follows_verse_visibility: true, status: "archived", created_at: AT } }),
      verse(112, "public", { status: "discarded" }),
      { ...verse(120), owner_user_id: 99 }, // someone else's Verse
    ],
  };
  // Pinned: 102 (public, oldest), 105 (self only), 108 (public, newest).
  db.pins = [pin(102, 1), pin(105, 2), pin(108, 3)];
});

describe("first page: pins first, newest Verse first", () => {
  it("the owner sees every pin, newest Verse first, then the rest without repeats", async () => {
    const result = await library("self");
    expect(pinnedIds(result)).toEqual([108, 105, 102]);
    expect(ids(result)).toEqual([108, 105, 102, 110, 109, 107, 106, 104, 103, 101]);
    expect(new Set(ids(result)).size).toBe(result.items.length);
    expect(result.totalCount).toBe(10);
    expect(result.hasMore).toBe(false);
  });

  it("every item carries pinned and pinnedAt (ISO or null)", async () => {
    const result = await library("self");
    const byId = new Map(result.items.map((item) => [item.verseId, item]));
    expect(byId.get(108)).toMatchObject({ pinned: true, pinnedAt: "2026-11-19T10:03:00.000Z" });
    expect(byId.get(102)).toMatchObject({ pinned: true, pinnedAt: "2026-11-19T10:01:00.000Z" });
    expect(byId.get(110)).toMatchObject({ pinned: false, pinnedAt: null });
    for (const item of result.items) {
      expect(typeof item.pinned).toBe("boolean");
      expect(item.pinnedAt === null || !Number.isNaN(Date.parse(item.pinnedAt))).toBe(true);
    }
  });

  it("orders pins by Verse (the list's key), not by when they were pinned", async () => {
    db.pins = [pin(108, 1), pin(102, 9)]; // 102 pinned last
    expect(pinnedIds(await library("self"))).toEqual([108, 102]);
  });

  it("with no pins the list is exactly as before 2.2.19k", async () => {
    db.pins = [];
    const result = await library("self");
    expect(ids(result)).toEqual([110, 109, 108, 107, 106, 105, 104, 103, 102, 101]);
    expect(result.items.every((item) => item.pinned === false && item.pinnedAt === null)).toBe(true);
    const verseReads = db.calls.filter((call) => call.table === "verses");
    expect(verseReads).toHaveLength(2); // page + count, no pinned read
    for (const call of verseReads) expect(call.ops.some(([op]) => op === "not")).toBe(false);
  });
});

describe("paging: pins only on the first page, never repeated", () => {
  it("the first page carries the pins plus a full page; the cursor is the last unpinned item", async () => {
    const first = await library("self", { limit: 3 });
    expect(ids(first)).toEqual([108, 105, 102, 110, 109, 107]);
    expect(first.hasMore).toBe(true);
    expect(first.nextCursor).toBe(107);
  });

  it("later pages have no pins, and every item appears exactly once across all pages", async () => {
    for (const limit of [1, 2, 3, 4, 24]) {
      const pages = await walk("self", limit);
      const all = pages.flatMap(ids);
      expect(all).toEqual([108, 105, 102, 110, 109, 107, 106, 104, 103, 101]);
      for (const page of pages.slice(1)) expect(page.items.some((item) => item.pinned)).toBe(false);
    }
  });

  it("a later page asks the database to leave the pins out, and reads no pinned rows", async () => {
    db.calls.length = 0;
    await library("self", { limit: 3, before: 107 });
    const verseReads = db.calls.filter((call) => call.table === "verses");
    expect(verseReads).toHaveLength(2); // page + count
    const page = verseReads.find((call) => call.ops.some(([op]) => op === "limit"));
    expect(page.ops).toContainEqual(["not", "verse_id", "in", "(108,105,102)"]);
    expect(page.ops).toContainEqual(["lt", "verse_id", 107]);
  });

  it("an old pinned Verse never shows on the page where it would have fallen", async () => {
    const second = await library("self", { limit: 3, before: 107 });
    expect(ids(second)).toEqual([106, 104, 103]);
    const third = await library("self", { limit: 3, before: 103 });
    expect(ids(third)).toEqual([101]);
    expect(third.hasMore).toBe(false);
  });

  it("an unreadable cursor is the first page, as before", async () => {
    expect(pinnedIds(await library("self", { before: "abc" }))).toEqual([108, 105, 102]);
  });
});

describe("audience: a pin shows exactly to the viewers who may see that item", () => {
  it("a friend sees public and friends pins, never a self-only pin", async () => {
    db.pins = [pin(103), pin(105), pin(108)];
    const result = await library("friend");
    expect(pinnedIds(result)).toEqual([108, 103]);
    expect(ids(result)).not.toContain(105);
  });

  it("an outsider and a guest see only public pins", async () => {
    db.pins = [pin(103), pin(105), pin(108)];
    for (const viewer of ["outsider", "guest"]) {
      const result = await library(viewer);
      expect(pinnedIds(result)).toEqual([108]);
      expect(ids(result)).not.toContain(103);
      expect(ids(result)).not.toContain(105);
    }
  });

  it("a pin the viewer may not see is on no page at all, and the count is unchanged by pins", async () => {
    db.pins = [pin(105)];
    for (const limit of [1, 2, 24]) {
      const pages = await walk("outsider", limit);
      const all = pages.flatMap(ids);
      expect(all).not.toContain(105);
      expect(all).toEqual([110, 109, 108, 107, 106, 104, 102, 101]);
      expect(pages[0].totalCount).toBe(8);
    }
  });

  it("the pinned rows are read under the viewer's own filters", async () => {
    db.calls.length = 0;
    await library("friend");
    const pinnedRead = db.calls.find((call) => call.table === "verses" && call.ops.some(([op, col]) => op === "in" && col === "verse_id"));
    expect(pinnedRead.ops).toEqual(expect.arrayContaining([
      ["eq", "owner_user_id", OWNER],
      ["eq", "status", "active"],
      ["eq", "is_predefined", false],
      ["eq", "publication.status", "published"],
      ["in", "publication.audience", ["public", "friends"]],
    ]));
  });

  it("a pin on an item that is no longer listed (archived post, discarded Verse, another owner) never surfaces", async () => {
    db.pins = [pin(111), pin(112), pin(108)];
    const result = await library("self");
    expect(pinnedIds(result)).toEqual([108]);
    expect(ids(result)).not.toContain(111);
    expect(ids(result)).not.toContain(112);
    db.pins = [pin(120)]; // not this owner's: the pins read is per owner
    expect(pinnedIds(await library("self"))).toEqual([]);
  });

  it("an outreach draft never surfaces, pinned or not, even to its owner", async () => {
    db.drafts = [108];
    const result = await library("self");
    expect(ids(result)).not.toContain(108);
    expect(pinnedIds(result)).toEqual([105, 102]);
  });
});

describe("reading pins fails soft", () => {
  it("without the pins function the profile is the unpinned list", async () => {
    db.pinsFail = true;
    const pages = await walk("self", 4);
    expect(pages.flatMap(ids)).toEqual([110, 109, 108, 107, 106, 105, 104, 103, 102, 101]);
    expect(pages.flatMap((page) => page.items).every((item) => item.pinned === false)).toBe(true);
  });
});

function respond() {
  const res = { statusCode: 200, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (body) => { res.body = body; return res; };
  return res;
}
const req = (verseId, userId = OWNER) => ({ session: { user: { id: userId } }, params: { verseId: String(verseId) } });

describe("pin and unpin routes", () => {
  it("pin answers 200 { ok, pinned:true, pins } with ids as strings, newest Verse first", async () => {
    db.rpcAnswer = (name, args) => ({ data: { ok: true, code: null, pinned: true, changed: true, pins: [108, args.p_verse] }, error: null });
    const res = respond();
    await service.pinProfileVerse(req(102), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, pinned: true, pins: ["108", "102"] });
    expect(db.rpcCalls).toContainEqual(["pin_profile_verse_v1", { p_owner: OWNER, p_verse: 102 }]);
  });

  it("the limit is 409 PIN_LIMIT_REACHED with the contract's message", async () => {
    db.rpcAnswer = () => ({ data: { ok: false, code: "PIN_LIMIT_REACHED", pinned: false, changed: false, pins: [110, 108, 102] }, error: null });
    const res = respond();
    await service.pinProfileVerse(req(101), res);
    expect(res.statusCode).toBe(409);
    expect(res.body).toMatchObject({ ok: false, code: "PIN_LIMIT_REACHED", userMessage: "You can pin up to 3 Verse posts. Unpin one first." });
    expect(typeof res.body.error).toBe("string");
  });

  it("not published is 404 NOT_PUBLISHED; another owner's Verse is 403 NOT_OWNER", async () => {
    for (const [code, status] of [["NOT_PUBLISHED", 404], ["NOT_OWNER", 403]]) {
      db.rpcAnswer = () => ({ data: { ok: false, code, pinned: false, changed: false, pins: [] }, error: null });
      const res = respond();
      await service.pinProfileVerse(req(120), res);
      expect(res.statusCode).toBe(status);
      expect(res.body).toMatchObject({ ok: false, code, error: PIN_REFUSALS[code].error, userMessage: PIN_REFUSALS[code].userMessage });
    }
  });

  it("a malformed id and an outreach draft are NOT_PUBLISHED without reaching the database", async () => {
    db.drafts = [104];
    for (const verseId of ["abc", "0", "-3", "104"]) {
      const res = respond();
      await service.pinProfileVerse(req(verseId), res);
      expect(res.statusCode).toBe(404);
      expect(res.body.code).toBe("NOT_PUBLISHED");
    }
    expect(db.rpcCalls.filter(([name]) => name === "pin_profile_verse_v1")).toEqual([]);
  });

  it("unpin answers 200 { ok, pinned:false, pins } whether or not anything was pinned", async () => {
    for (const changed of [true, false]) {
      db.rpcAnswer = () => ({ data: { ok: true, code: null, pinned: false, changed, pins: [108] }, error: null });
      const res = respond();
      await service.unpinProfileVerse(req(102), res);
      expect(res.statusCode).toBe(200);
      expect(res.body).toEqual({ ok: true, pinned: false, pins: ["108"] });
    }
    expect(db.rpcCalls.filter(([name]) => name === "unpin_profile_verse_v1")).toHaveLength(2);
  });

  it("a database failure is 500 PIN_FAILED, never a false success", async () => {
    for (const answer of [
      { data: null, error: { code: "42883", message: "function does not exist" } },
      { data: null, error: null },
      { data: { ok: false, code: "SOMETHING_NEW" }, error: null },
    ]) {
      db.rpcAnswer = () => answer;
      const res = respond();
      await service.pinProfileVerse(req(102), res);
      expect(res.statusCode).toBe(500);
      expect(res.body).toMatchObject({ ok: false, code: "PIN_FAILED" });
    }
  });

  it("the module is the same code the pgproof drives (dependency-injected client)", async () => {
    const calls = [];
    const pins = makeProfileVersePins({ client: { rpc: async (name, args) => { calls.push([name, args]); return { data: [{ verse_id: 5, pinned_at: null }, { verse_id: 9, pinned_at: AT }], error: null }; } } });
    expect(await pins.readPins(OWNER)).toEqual([{ verseId: 9, pinnedAt: AT }, { verseId: 5, pinnedAt: null }]);
    expect(calls).toEqual([["profile_verse_pins_v1", { p_owner: OWNER }]]);
  });
});

describe("wiring", () => {
  const controller = readFileSync(new URL("../roraArch/mainController.js", import.meta.url), "utf8");
  const migration = readFileSync(new URL("../scripts/sql/PLATFORM_SWEEP_2026-11-19_61_profile_verse_pins.sql", import.meta.url), "utf8");

  it("PUT and DELETE /profile/verses/:verseId/pin are signed-in, rate-limited routes", () => {
    expect(controller).toMatch(/router\.put\("\/profile\/verses\/:verseId\/pin", requireAuth, rateLimit\("profile-verse-pin", 60, 30\), profileVerseLibrary\.pinProfileVerse\);/);
    expect(controller).toMatch(/router\.delete\("\/profile\/verses\/:verseId\/pin", requireAuth, rateLimit\("profile-verse-pin", 60, 30\), profileVerseLibrary\.unpinProfileVerse\);/);
  });

  it("both profile payloads (signed-in and public) send content.pinLimit = 3", () => {
    expect(PROFILE_VERSE_PIN_LIMIT).toBe(3);
    expect(controller.match(/pinLimit: PROFILE_VERSE_PIN_LIMIT,/g)).toHaveLength(2);
  });

  it("the database holds the same limit", () => {
    expect(migration.match(/others >= 3/g)).toHaveLength(2); // guard trigger + pin function
  });

  it("CI runs the database proof", () => {
    const suites = readFileSync(new URL("../../.github/workflows/backend-suites.yml", import.meta.url), "utf8");
    expect(suites).toMatch(/tests\/release2219kProfilePins\.pgproof\.mjs/);
  });
});
