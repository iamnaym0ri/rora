import { legacyCallCreateFixture } from './helpers/callLegacyCreateFixture.mjs';
// CS-2 / 16-6b (PS-AGE-API-907) on the PS-SAFE-API-014 v2 follow rule (owner decision 31 Oct 2026): the
// minor-mode call rule and blocks at create, join and token. The REAL callService handlers and the REAL follow
// rule (directMessagePolicy.checkMinorFollowRule) run over an in-memory table double; minor mode, Main friends
// and blocks are the seams. No LiveKit call is made (the token is minted locally by the SDK).
import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ tables: {}, minors: new Set(), loosened: new Set(), friends: new Set(), blocked: new Set(), seq: 0, failMinor: false }));

function table(name) { return (state.tables[name] ||= []); }
function query(name) {
  const filters = [];
  let op = "select", payload = null, single = false, count = false;
  const rows = () => table(name).filter((r) => filters.every((f) => f(r)));
  const api = {
    select(_cols, opts) { if (opts?.count) count = true; return api; },
    eq(c, v) { filters.push((r) => String(r[c]) === String(v)); return api; },
    in(c, vs) { filters.push((r) => vs.map(String).includes(String(r[c]))); return api; },
    is(c, v) { filters.push((r) => (r[c] ?? null) === v); return api; },
    order() { return api; }, limit() { return api; },
    insert(row) { op = "insert"; payload = row; return api; },
    update(row) { op = "update"; payload = row; return api; },
    maybeSingle() { single = true; return api; },
    single() { single = true; return api; },
    then(resolve, reject) {
      let data;
      if (op === "insert") { const row = { id: `${name}-${++state.seq}`, ...payload }; table(name).push(row); data = row; }
      else if (op === "update") { for (const r of rows()) Object.assign(r, payload); data = rows()[0] || null; }
      else data = single ? (rows()[0] || null) : rows();
      return Promise.resolve({ data, error: null, count: count ? rows().length : undefined }).then(resolve, reject);
    },
  };
  return api;
}
vi.mock("../shared/db.js", () => ({ supabase: { from: (name) => query(name), rpc: (name,args) => legacyCallCreateFixture(query,name,args) } }));
vi.mock("../roraArch/models/blockModel.js", () => ({ isBlocked: async (a, b) => state.blocked.has(`${a}:${b}`) || state.blocked.has(`${b}:${a}`) }));
vi.mock("../roraArch/services/minorModeRules.js", () => ({
  minorModeFor: async (id) => {
    if (state.failMinor) throw new Error("rules unavailable");
    const minor = state.minors.has(Number(id));
    return { minorMode: minor, dmsFromFollowedOnly: minor && !state.loosened.has(Number(id)) };
  },
}));
vi.mock("../roraArch/models/socialModel.js", () => ({
  myFriends: async (id) => [...state.friends].map((pair) => pair.split(":").map(Number)).filter((pair) => pair.includes(Number(id)))
    .map(([a, b]) => ({ friend_id: a === Number(id) ? b : a })),
}));

process.env.LIVEKIT_URL = "wss://livekit.invalid";
process.env.LIVEKIT_API_KEY = "fixture-key";
process.env.LIVEKIT_API_SECRET = "fixture-secret-fixture-secret-fixture-secret";
const { createCall, joinCall, getCallToken } = await import("../roraArch/services/callService.js");
const { minorCallPeersAllowed } = await import("../roraArch/services/callMinorRule.js");

const res = () => ({ statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
const as = (id, body) => ({ session: { user: { id, username: `u${id}` } }, body });
const TEEN = 17, ADULT = 30, FRIEND = 28;
const P_TEEN = 170, P_ADULT = 300, P_FRIEND = 280;
const persona = (id, user_id, following = [], extra = {}) => ({ id, user_id, versetype: "aesthetics", deactivated_at: null, acc_settings: { following: following.map(String), ...extra } });
beforeEach(() => {
  state.tables = {
    main_message_participants: [{ thread_id: "t1", user_id: TEEN }, { thread_id: "t1", user_id: ADULT }, { thread_id: "t2", user_id: TEEN }, { thread_id: "t2", user_id: FRIEND }],
    // In the Verse the teen's persona follows the adult's persona only; the Main friend's persona is not followed
    // (a follow request it sent the friend is still pending).
    verse_sub_accounts: [persona(P_TEEN, TEEN, [P_ADULT], { follow_requests_sent: [String(P_FRIEND)] }), persona(P_ADULT, ADULT), persona(P_FRIEND, FRIEND, [P_TEEN])],
    dm_members: [{ thread_id: "v1", subaccount_id: P_TEEN }, { thread_id: "v1", subaccount_id: P_FRIEND }, { thread_id: "v2", subaccount_id: P_TEEN }, { thread_id: "v2", subaccount_id: P_ADULT }],
  };
  state.minors = new Set([TEEN]); state.loosened = new Set(); state.friends = new Set([[TEEN, FRIEND].sort().join(":")]); state.blocked = new Set(); state.failMinor = false;
});

describe("the rule", () => {
  test("every peer through the follow rule; own account skipped; any failure or bad id denies", async () => {
    const rule = vi.fn(async (self, peer) => ({ allowed: peer !== 1 }));
    expect(await minorCallPeersAllowed(2, [2, 3, 3], { rule })).toBe(true);
    expect(rule).toHaveBeenCalledTimes(1);
    expect(await minorCallPeersAllowed(2, [1], { rule })).toBe(false);
    expect(await minorCallPeersAllowed(2, [3], { rule: async () => { throw new Error("x"); } })).toBe(false);
    expect(await minorCallPeersAllowed(2, ["x"], { rule })).toBe(false);
    expect(await minorCallPeersAllowed(2, null, { rule })).toBe(false);
    expect(await minorCallPeersAllowed({ userId: 2, ref: { id: 20 } }, [{ userId: 3, ref: { id: 30 } }, { userId: "y", ref: {} }], { scope: "verse", rule })).toBe(false);
  });
});

describe("Main calls (the Main stand-in for 'follows': the friend connection)", () => {
  test("a 16-17 account can't ring an account it doesn't follow, and that account can't ring it; a friend can; the answer says nothing about age", async () => {
    let r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(403); expect(r.body).toEqual({ error: "This call isn't available.", code: "call_not_allowed" });
    r = res(); await createCall(as(ADULT, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(403); expect(JSON.stringify(r.body)).not.toMatch(/minor|age|under|18|follow/i);
    r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), r);
    expect(r.statusCode).toBe(200); expect(r.body.session.status).toBe("waiting");
    expect(table("call_sessions")).toHaveLength(1);
  });

  test("a Main call needs its conversation; an open Main session is refused before anything is written", async () => {
    const r = res(); await createCall(as(ADULT, { scope: "main" }), r);
    expect(r.statusCode).toBe(400); expect(r.body.code).toBe("thread_required");
    expect(table("call_sessions")).toHaveLength(0);
  });

  test("join: an account the teen doesn't follow can't join its call; a friend joins and gets a token", async () => {
    const created = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), created);
    const sessionId = created.body.session.id;
    state.tables.main_message_participants.push({ thread_id: "t2", user_id: ADULT });
    let r = res(); await joinCall(as(ADULT, { sessionId }), r);
    expect(r.statusCode).toBe(403); expect(r.body.code).toBe("call_not_allowed");
    r = res(); await joinCall(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(200);
    r = res(); await getCallToken(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(200); expect(r.body.status).toBe("ready"); expect(typeof r.body.token).toBe("string");
  });

  test("token: a block made after joining, or a connection that ended, stops new tokens (the teen's own too)", async () => {
    const created = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), created);
    const sessionId = created.body.session.id;
    let r = res(); await joinCall(as(FRIEND, { sessionId }), r); expect(r.statusCode).toBe(200);
    state.blocked.add(`${TEEN}:${FRIEND}`);
    r = res(); await getCallToken(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(403); expect(r.body.code).toBe("call_not_allowed");
    state.blocked.clear(); state.friends.clear();
    r = res(); await getCallToken(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(403);
    r = res(); await getCallToken(as(TEEN, { sessionId }), r);
    expect(r.statusCode).toBe(403, "the 16-17 account's own token too");
  });

  test("a linked parent who loosened the rule lifts it; unreadable rules deny; adults with no minor involved are unaffected", async () => {
    state.loosened.add(TEEN);
    let r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(200);
    table("call_sessions").length = 0; state.loosened.clear();
    state.failMinor = true;
    r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), r);
    expect(r.statusCode).toBe(403);
    state.failMinor = false; state.minors.clear();
    r = res(); await createCall(as(ADULT, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(200);
  });
});

describe("Verse calls: the teen's persona must follow the other persona (not a Main friendship)", () => {
  const verse = (threadId) => ({ scope: "verse", verseKey: "aesthetics", threadId });
  test("create: the followed persona can be rung; the Main friend's persona the teen doesn't follow can't (a pending request doesn't count)", async () => {
    let r = res(); await createCall(as(TEEN, verse("v1")), r);
    expect(r.statusCode).toBe(403); expect(r.body.code).toBe("call_not_allowed");
    r = res(); await createCall(as(FRIEND, verse("v1")), r);
    expect(r.statusCode).toBe(403, "the other direction: the friend's persona follows the teen, the teen doesn't follow back");
    r = res(); await createCall(as(TEEN, verse("v2")), r);
    expect(r.statusCode).toBe(200);
  });

  test("join and token: a persona the teen follows joins; one it doesn't is refused; an unfollow stops new tokens", async () => {
    const created = res(); await createCall(as(TEEN, verse("v2")), created);
    const sessionId = created.body.session.id;
    let r = res(); await joinCall(as(ADULT, { sessionId }), r);
    expect(r.statusCode).toBe(200);
    state.tables.dm_members.push({ thread_id: "v2", subaccount_id: P_FRIEND });
    r = res(); await joinCall(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(403); expect(r.body.code).toBe("call_not_allowed");
    r = res(); await getCallToken(as(ADULT, { sessionId }), r);
    expect(r.statusCode).toBe(200);
    state.tables.verse_sub_accounts.find((row) => row.id === P_TEEN).acc_settings.following = [];
    r = res(); await getCallToken(as(ADULT, { sessionId }), r);
    expect(r.statusCode).toBe(403);
  });

  test("a persona that can't be read denies", async () => {
    state.tables.dm_members.push({ thread_id: "v2", subaccount_id: 999 });
    const r = res(); await createCall(as(TEEN, verse("v2")), r);
    expect(r.statusCode).toBe(403);
  });
});
