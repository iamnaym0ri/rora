/**
 * PS-SEC-API-737 audit (071 class, release 2.2.3): the legacy Main feed GET /rora/main/posts (feedService.fetchPosts).
 *
 * Its query includes EVERY Verse post (restrictMainPostQuery with includeVerse: only Main rows get the audience
 * predicate), and only the moderation filter followed, so any signed-in account could read Verse posts of Verses it
 * doesn't belong to, Only-me ones included. Verse rows now pass the central Main-side Verse authority
 * (mainPostAccess.visiblePostReferences) before the moderation filter; Main rows are unchanged; an authority error
 * answers 500 with no posts.
 *
 * The real handler runs; the feed model, the friends/settings reads, the Verse authority and the moderation filter
 * are doubled (the authority's own rules are B5's, proven with mainPostAccess). Synthetic rows only.
 *
 * Run: npx vitest run tests/legacyMainFeedVerseAuthority.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  process.env.DOTENV_CONFIG_PATH = "/nonexistent/legacy-main-feed.env";
  process.env.SUPABASE_URL = "https://db.legacy-main-feed.invalid";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "legacy-main-feed-not-a-real-key";
  return { rows: [], readable: new Set(), authorityError: null, authorityCalls: [], moderated: [] };
});

vi.mock("../roraArch/models/feedModel.js", () => ({
  allPostsWithUsersAndLikesPaginated: vi.fn(async () => ({ posts: mocks.rows, nextCursor: null })),
}));
vi.mock("../roraArch/models/socialModel.js", () => ({ myFriends: vi.fn(async () => []) }));
vi.mock("../roraArch/models/settingsModel.js", () => ({ getSettingsRow: vi.fn(async () => null) }));
vi.mock("../roraArch/services/mainPostAccess.js", () => ({
  visiblePostReferences: vi.fn(async (ids, viewerId) => {
    mocks.authorityCalls.push({ ids: ids.map(Number), viewerId });
    if (mocks.authorityError) throw mocks.authorityError;
    return new Map(ids.filter((id) => mocks.readable.has(Number(id))).map((id) => [String(id), { id }]));
  }),
}));
vi.mock("../moderationArch/moderationHooks.js", () => ({
  filterPosts: vi.fn(async (rows) => { mocks.moderated.push(rows.map((row) => row.id)); return rows; }),
  moderateMainPost: vi.fn(),
}));

const { fetchPosts } = await import("../roraArch/services/feedService.js");

const post = (id, verse_type, text) => ({ id, user_id: 9, verse_type, text_content: text, created_at: `2026-11-02T06:0${id % 10}:00.000Z` });
async function feed(viewer = 7) {
  const res = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(value) { this.body = value; return this; } };
  await fetchPosts({ user: { id: viewer }, query: {} }, res);
  return res;
}

beforeEach(() => {
  mocks.rows = [post(1, null, "[sweep-test] main 1"), post(10, "aesthetics", "[sweep-test] verse readable 10"),
    post(11, "aesthetic_club", "[sweep-test] verse private 11"), post(12, "aesthetics", "[sweep-test] verse only-me 12")];
  mocks.readable = new Set([10]);
  mocks.authorityError = null; mocks.authorityCalls.length = 0; mocks.moderated.length = 0;
});

describe("legacy GET /rora/main/posts: Verse rows pass the Verse authority", () => {
  test("only Verse posts the viewer may read are returned; Main rows are unchanged", async () => {
    const r = await feed();
    expect(r.statusCode).toBe(200);
    expect(r.body.payload.map((p) => p.id).sort((a, b) => a - b)).toEqual([1, 10]);
    expect(JSON.stringify(r.body)).not.toMatch(/verse private 11|verse only-me 12/);
    expect(mocks.authorityCalls).toEqual([{ ids: [10, 11, 12], viewerId: 7 }]);   // Main row 1 never asks it
  });
  test("the moderation filter runs after the authority, on permitted rows only", async () => {
    await feed();
    expect(mocks.moderated).toHaveLength(1);
    expect([...mocks.moderated[0]].sort((a, b) => a - b)).toEqual([1, 10]);
  });
  test("no Verse rows: the authority is not consulted", async () => {
    mocks.rows = [post(1, null, "[sweep-test] main 1")];
    const r = await feed();
    expect(r.body.payload.map((p) => p.id)).toEqual([1]);
    expect(mocks.authorityCalls).toEqual([]);
  });
  test("fails closed: an authority error answers 500 with no posts", async () => {
    mocks.authorityError = Object.assign(new Error("Verse access cannot be verified"), { code: "verse_access_unavailable" });
    const r = await feed();
    expect(r.statusCode).toBe(500);
    expect(JSON.stringify(r.body)).not.toContain("[sweep-test]");
  });
});
