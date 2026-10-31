// CS-2 / 16-6b (PS-AGE-API-907): the minor-mode call rule and blocks at create, join and token. The REAL
// callService handlers run over an in-memory table double; the 16-6 rule (checkMinorDirectThread) and blocks
// (isBlocked) are the seams. No LiveKit call is made (the token is minted locally by the SDK).
import { beforeEach, describe, expect, test, vi } from "vitest";

const state = vi.hoisted(() => ({ tables: {}, minors: new Set(), friends: new Set(), blocked: new Set(), seq: 0, failMinor: false }));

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
vi.mock("../shared/db.js", () => ({ supabase: { from: (name) => query(name) } }));
vi.mock("../roraArch/models/blockModel.js", () => ({ isBlocked: async (a, b) => state.blocked.has(`${a}:${b}`) || state.blocked.has(`${b}:${a}`) }));
vi.mock("../roraArch/contracts/directMessagePolicy.js", async (importOriginal) => ({
  ...(await importOriginal()),
  // The 16-6 rule: a minor-mode recipient accepts only friends (friendship is symmetric here).
  checkMinorDirectThread: async (recipient, sender) => {
    if (state.failMinor) throw new Error("rules unavailable");
    const ok = !state.minors.has(Number(recipient)) || state.friends.has([recipient, sender].sort().join(":"));
    return { allowed: ok, reason: ok ? null : "friends only", policy: ok ? "open" : "friends" };
  },
}));

process.env.LIVEKIT_URL = "wss://livekit.invalid";
process.env.LIVEKIT_API_KEY = "fixture-key";
process.env.LIVEKIT_API_SECRET = "fixture-secret-fixture-secret-fixture-secret";
const { createCall, joinCall, getCallToken } = await import("../roraArch/services/callService.js");
const { minorCallPeersAllowed } = await import("../roraArch/services/callMinorRule.js");

const res = () => ({ statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } });
const as = (id, body) => ({ session: { user: { id, username: `u${id}` } }, body });
const TEEN = 17, ADULT = 30, FRIEND = 28;
beforeEach(() => {
  state.tables = { main_message_participants: [{ thread_id: "t1", user_id: TEEN }, { thread_id: "t1", user_id: ADULT }, { thread_id: "t2", user_id: TEEN }, { thread_id: "t2", user_id: FRIEND }] };
  state.minors = new Set([TEEN]); state.friends = new Set([[TEEN, FRIEND].sort().join(":")]); state.blocked = new Set(); state.failMinor = false;
});

describe("the rule", () => {
  test("both directions, every peer; self ignored; any failure or bad id denies", async () => {
    const check = async (recipient, sender) => ({ allowed: !(recipient === 1 && sender === 2) });
    expect(await minorCallPeersAllowed(2, [2, 3], { check })).toBe(true);
    expect(await minorCallPeersAllowed(2, [1], { check })).toBe(false);
    expect(await minorCallPeersAllowed(1, [2], { check })).toBe(false, "the other direction");
    expect(await minorCallPeersAllowed(2, [3], { check: async () => { throw new Error("x"); } })).toBe(false);
    expect(await minorCallPeersAllowed(2, ["x"], { check })).toBe(false);
    expect(await minorCallPeersAllowed(2, null, { check })).toBe(false);
  });
});

describe("create, join and token", () => {
  test("a 16-17 account can't ring a non-friend, and a non-friend can't ring it; a friend can; the answer says nothing about age", async () => {
    let r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(403); expect(r.body).toEqual({ error: "This call isn't available.", code: "call_not_allowed" });
    r = res(); await createCall(as(ADULT, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(403); expect(JSON.stringify(r.body)).not.toMatch(/minor|age|under|18/i);
    r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), r);
    expect(r.statusCode).toBe(200); expect(r.body.session.status).toBe("waiting");
    expect(table("call_sessions")).toHaveLength(1);
  });

  test("a Main call needs its conversation; an open Main session is refused before anything is written", async () => {
    const r = res(); await createCall(as(ADULT, { scope: "main" }), r);
    expect(r.statusCode).toBe(400); expect(r.body.code).toBe("thread_required");
    expect(table("call_sessions")).toHaveLength(0);
  });

  test("join: a non-friend can't join a 16-17 account's call; a friend joins and gets a token", async () => {
    const created = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), created);
    const sessionId = created.body.session.id;
    // ADULT is not in the conversation and not a friend: refused (membership, then the rule).
    state.tables.main_message_participants.push({ thread_id: "t2", user_id: ADULT });
    let r = res(); await joinCall(as(ADULT, { sessionId }), r);
    expect(r.statusCode).toBe(403); expect(r.body.code).toBe("call_not_allowed");
    r = res(); await joinCall(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(200);
    r = res(); await getCallToken(as(FRIEND, { sessionId }), r);
    expect(r.statusCode).toBe(200); expect(r.body.status).toBe("ready"); expect(typeof r.body.token).toBe("string");
  });

  test("token: a block made after joining, or a friendship that ended, stops new tokens", async () => {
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

  test("an unreadable rule denies (fail closed); adults with no minor involved are unaffected", async () => {
    state.failMinor = true;
    let r = res(); await createCall(as(TEEN, { scope: "main", threadId: "t2" }), r);
    expect(r.statusCode).toBe(403);
    state.failMinor = false; state.minors.clear();
    r = res(); await createCall(as(ADULT, { scope: "main", threadId: "t1" }), r);
    expect(r.statusCode).toBe(200);
  });
});
