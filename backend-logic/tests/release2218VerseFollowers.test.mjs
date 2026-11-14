/**
 * Release 2.2.18 (owner item 19): the Instagram-style followers / following page.
 *   1. GET /verses/users/subacc/:id/connections: each row carries `followsYou` (whether that member follows the viewer).
 *   2. POST /verses/users/followers/remove { verseType, verseId, targetSubAccId }: the viewer leaves the target's
 *      `following`; the counts move; no activity row, no block (the member can follow again); updated counts returned;
 *      rate-limited (30 a minute) and validated in the route.
 *
 * REAL: verseService's getVerseUserConnections / removeVerseFollower / toggleFollowUser. EMULATED: the persona rows.
 * Run: npx vitest run tests/release2218VerseFollowers.test.mjs
 */
import fs from "node:fs";
import { beforeEach, describe, expect, test, vi } from "vitest";

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "x";

const h = vi.hoisted(() => ({ subs: new Map(), activities: [] }));
const persona = (id, userId, following = [], extra = {}) => ({ id, user_id: userId, verse_id: null, versetype: "aesthetics", deactivated_at: null, purged_at: null,
  profiledata: { username: `u${id}`, displayName: `U${id}` }, acc_settings: { following: following.map(String), following_count: following.length, followers_count: 0, ...extra } });
vi.mock("../shared/db.js", () => ({ supabase: { from() { throw new Error("unexpected database IO"); }, rpc() { throw new Error("unexpected database IO"); } } }));
vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {}, child() { return this; } } }));
vi.mock("../verseArch/shared/verseContentSubstrate.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountUserForRequest: vi.fn(async ({ userId }) => structuredClone([...h.subs.values()].find((s) => s.user_id === userId) || null)),
}));
vi.mock("../verseArch/verseModel.js", async (importOriginal) => ({
  ...(await importOriginal()),
  fetchSubAccountById: vi.fn(async ({ subAccId }) => structuredClone(h.subs.get(Number(subAccId)) || null)),
  getVerseSettingsForSubAccId: vi.fn(async () => ({})),
  listSubAccountsByVerseType: vi.fn(async () => [...h.subs.values()].map((s) => structuredClone(s))),
  updateAccSettingsForSubAccId: vi.fn(async (id, acc) => {
    const row = { ...h.subs.get(Number(id)), acc_settings: structuredClone(acc) };
    h.subs.set(Number(id), row);
    return structuredClone(row);
  }),
  upsertActivity: vi.fn(async (args) => { h.activities.push(args); return { id: h.activities.length }; }),
  getActivityByDedupeKey: vi.fn(async () => null),
}));

const verseService = await import("../verseArch/verseService.js");
function response() {
  return { statusCode: 200, headers: {}, body: undefined, setHeader(k, v) { this.headers[k] = v; }, set(k, v) { this.headers[k] = v; return this; },
    status(n) { this.statusCode = n; return this; }, json(b) { this.body = b; return this; } };
}
const as = (userId, extra) => ({ headers: {}, session: { user: { id: userId } }, user: { id: userId }, query: {}, body: {}, ...extra });
async function call(handler, request) { const res = response(); await handler(request, res); return res; }

const ME = 1, A = 2, B = 3, C = 4; // personas; owners are 100 + id
beforeEach(() => {
  h.subs.clear(); h.activities.length = 0;
  h.subs.set(ME, persona(ME, 101, [A], { followers_count: 2 }));
  h.subs.set(A, persona(A, 102, [ME]));     // A and I follow each other
  h.subs.set(B, persona(B, 103, [ME]));     // B follows me; I don't follow B
  h.subs.set(C, persona(C, 104, []));       // C follows nobody
});

describe("followsYou", () => {
  test("each connection row says whether that member follows the viewer", async () => {
    const res = await call(verseService.getVerseUserConnections, as(101, { params: { subAccId: String(ME) }, query: { verseType: "aesthetics" } }));
    expect(res.statusCode).toBe(200);
    const followers = Object.fromEntries(res.body.followers.map((r) => [r.id, r]));
    expect(followers[A]).toMatchObject({ isFollowing: true, followsYou: true });
    expect(followers[B]).toMatchObject({ isFollowing: false, followsYou: true });
    expect(res.body.following.map((r) => [r.id, r.followsYou])).toEqual([[A, true]]);
  });

  test("on someone else's lists, followsYou is about the viewer, not the profile owner", async () => {
    const res = await call(verseService.getVerseUserConnections, as(104, { params: { subAccId: String(ME) }, query: { verseType: "aesthetics" } }));
    expect(res.body.followers.every((r) => r.followsYou === false)).toBe(true);
  });
});

describe("remove a follower", () => {
  const remove = (userId, target) => call(verseService.removeVerseFollower, as(userId, { body: { verseType: "aesthetics", targetSubAccId: target } }));

  test("the viewer leaves the follower's following; counts move; nothing is sent", async () => {
    const res = await remove(101, B);
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({ ok: true, removed: true, counts: { followers: 1, following: 1 }, user: { id: B, isFollowing: false, followsYou: false } });
    expect(h.subs.get(B).acc_settings.following).toEqual([]);
    expect(h.subs.get(B).acc_settings.following_count).toBe(0);
    expect(h.subs.get(ME).acc_settings.followers_count).toBe(1);
    expect(h.activities).toEqual([]);
  });

  test("a mutual follow: my following of them stays", async () => {
    const res = await remove(101, A);
    expect(res.body).toMatchObject({ removed: true, user: { id: A, isFollowing: true } });
    expect(h.subs.get(ME).acc_settings.following).toEqual([String(A)]);
  });

  test("someone who doesn't follow me: a no-op that still answers the counts", async () => {
    const res = await remove(101, C);
    expect(res.body).toMatchObject({ ok: true, removed: false, counts: { followers: 2 } });
    expect(h.subs.get(ME).acc_settings.followers_count).toBe(2);
  });

  test("the removed member can follow again", async () => {
    await remove(101, B);
    const res = await call(verseService.toggleFollowUser, as(103, { body: { verseType: "aesthetics", targetSubAccId: ME } }));
    expect(res.statusCode).toBe(200);
    expect(res.body.isFollowing).toBe(true);
    expect(h.subs.get(B).acc_settings.following).toEqual([String(ME)]);
  });

  test("refusals: yourself, unknown member, missing target", async () => {
    expect((await remove(101, ME)).statusCode).toBe(400);
    expect((await remove(101, 999)).statusCode).toBe(404);
    expect((await remove(101, undefined)).statusCode).toBe(400);
  });

  test("the route is rate-limited and validated", () => {
    const src = fs.readFileSync(new URL("../verseArch/verseController.js", import.meta.url), "utf8");
    expect(src).toMatch(/router\.post\("\/users\/followers\/remove", requireAuth, rateLimit\("vfollower-remove", 60, 30\), validate\(removeFollowerSchema\), attachVerseRuntimeContext, verseService\.removeVerseFollower\);/);
  });
});
