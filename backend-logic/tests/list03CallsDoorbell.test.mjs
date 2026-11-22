// REFINEMENT List 03 part 2: the calls.incoming doorbell (GET /calls/incoming was 47% of all GETs).
//   calls.incoming.changed on the self-scoped topic `calls.incoming`: { callId, threadId, state }.
//   A ring goes to the callees only; answer / cancel / hang-up / miss go to every member who may see the call.
// Real: the call handlers (createCall, joinCall, endCall, the maintenance sweep), the emitter, the bus and the hub with
// fake connections subscribed through the real topic authorizer. Mocked: the database (an in-memory table fake), the
// lifecycle RPCs (callLifecycle.js), the contact boundary and the minor rule.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  tables: {},
  blocked: [],          // [a, b]: either side blocked the other
  transitions: [],      // what transitionCall returns next, by action
  lifecycleDrain: { expiredChecked: 0, closed: 0, pending: 0 },
  webhooks: 0,
}));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/db.js", () => {
  const query = (table) => {
    const filters = []; let single = false; let limit = null; let update = null;
    const rows = () => (h.tables[table] ||= []);
    const q = {
      select() { return q; },
      eq(c, v) { filters.push((r) => String(r[c]) === String(v)); return q; },
      neq(c, v) { filters.push((r) => String(r[c]) !== String(v)); return q; },
      in(c, vs) { filters.push((r) => vs.map(String).includes(String(r[c]))); return q; },
      is(c, v) { filters.push((r) => (v === null ? r[c] == null : r[c] === v)); return q; },
      gt(c, v) { filters.push((r) => String(r[c]) > String(v)); return q; },
      gte(c, v) { filters.push((r) => String(r[c]) >= String(v)); return q; },
      order() { return q; }, range() { return q; },
      limit(n) { limit = n; return q; },
      maybeSingle() { single = true; return q; }, single() { single = true; return q; },
      insert(row) { rows().push({ ...row }); return q; },
      update(row) { update = row; return q; },
      then(resolve, reject) {
        let found = rows().filter((r) => filters.every((f) => f(r)));
        if (update) found.forEach((r) => Object.assign(r, update));
        if (limit != null) found = found.slice(0, limit);
        return Promise.resolve({ data: single ? found[0] || null : found, error: null, count: found.length }).then(resolve, reject);
      },
    };
    return q;
  };
  return { supabase: { from: query, rpc: async () => ({ data: null, error: null }) } };
});
vi.mock("../roraArch/services/callLifecycle.js", () => ({
  createLifecycleCall: async ({ threadId, identity }) => ({ isExisting: false,
    session: { id: 9001, scope: "main", thread_id: String(threadId), creator_user_id: identity.identityValue, creator_subaccount_id: null,
      status: "waiting", lifecycle_version: 2, answered_at: null, lifecycle: { version: 2, state: "ringing" } } }),
  transitionCall: async (sessionId, action) => {
    const next = h.transitions.find((t) => t.action === action) || { changed: false };
    const base = h.tables.call_sessions.find((s) => String(s.id) === String(sessionId));
    const session = { ...base, ...(next.patch || {}) };
    if (next.changed) Object.assign(base, next.patch || {});
    const state = session.status === "ended" ? "ended" : session.answered_at ? "answered" : "ringing";
    return { changed: Boolean(next.changed), participant: null, session: { ...session, lifecycle: { version: 2, state } } };
  },
  drainCallLifecycle: async () => h.lifecycleDrain,
}));
vi.mock("../roraArch/services/callWebhook.js", () => ({ acceptCallWebhook: async () => {}, drainCallWebhooks: async () => h.webhooks }));
vi.mock("../roraArch/services/contactBoundary.js", () => ({
  assertContactUsers: async (userId, ids) => {
    for (const id of ids.map(Number)) if (h.blocked.some(([a, b]) => (a === Number(userId) && b === id) || (b === Number(userId) && a === id))) throw new Error("blocked");
  },
  assertContactPersonas: async () => {},
}));
vi.mock("../roraArch/services/callMinorRule.js", () => ({ minorCallPeersAllowed: async () => true, CALL_NOT_ALLOWED: { code: "call_not_allowed" } }));
vi.mock("../realtimeArch/realtimeBus.js", async (importOriginal) => ({ ...(await importOriginal()) }));

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.RORA_REALTIME_ENABLED = "1";
process.env.LIVEKIT_URL = "wss://livekit.fixture.invalid";
process.env.LIVEKIT_API_KEY = "fixture";
process.env.LIVEKIT_API_SECRET = "fixture-secret-fixture-secret-0123";
delete process.env.REDIS_URL;
const { EVENT, TOPIC, FRAME, CALL_STATE, parseTopic } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const topics = await import("../realtimeArch/realtimeTopics.js");
const calls = await import("../roraArch/services/callService.js");
const { __callDoorbellTest: doorbell } = calls;

const req = (userId, body = {}) => ({ session: { user: { id: userId } }, user: { id: userId }, body, query: {} });
const res = () => { const r = { statusCode: 200, body: null }; r.status = (c) => { r.statusCode = c; return r; }; r.json = (b) => { r.body = b; return r; }; return r; };
async function subscriber(userId) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  const verdict = await hub.setSubscriptions(connection.id, [TOPIC.CALLS_INCOMING]);
  return { verdict, events: () => written.filter(([f, d]) => f === FRAME.EVENT && d.topic === TOPIC.CALLS_INCOMING).map(([, d]) => d) };
}
let caller, callee, other;

beforeEach(async () => {
  hub.__test.reset(); doorbell.reset();
  h.blocked = []; h.transitions = []; h.webhooks = 0; h.lifecycleDrain = { expiredChecked: 0, closed: 0, pending: 0 };
  h.tables = {
    // Thread 500 is the 28/30 DM; 31 is in another thread with 28.
    main_message_participants: [{ thread_id: 500, user_id: 28 }, { thread_id: 500, user_id: 30 }, { thread_id: 501, user_id: 28 }, { thread_id: 501, user_id: 31 }],
    call_sessions: [], call_participants: [], call_events: [],
  };
  caller = await subscriber(28); callee = await subscriber(30); other = await subscriber(31);
});
afterEach(() => hub.__test.reset());

async function ring() {
  const r = res();
  await calls.createCall(req(28, { scope: "main", threadId: "500" }), r);
  expect(r.statusCode).toBe(200);
  const { lifecycle, ...row } = r.body.session;   // a stored row has no lifecycle object
  h.tables.call_sessions.push(row);
  await doorbell.settle();
  return r.body.session;
}

describe("contract", () => {
  it("calls.incoming is a self-scoped topic anyone signed in may hold; the event is calls.incoming.changed", async () => {
    expect(TOPIC.CALLS_INCOMING).toBe("calls.incoming");
    expect(EVENT.CALLS_INCOMING_CHANGED).toBe("calls.incoming.changed");
    expect(Object.values(CALL_STATE)).toEqual(["ringing", "waiting", "answered", "ended"]);
    expect(parseTopic("calls.incoming")).toMatchObject({ flow: "calls.incoming", params: [] });
    expect(parseTopic("calls.incoming:30")).toBeNull();
    expect(topics.isSelfScopedTopic("calls.incoming")).toBe(true);
    for (const s of [caller, callee, other]) expect(s.verdict.topics).toEqual(["calls.incoming"]);
  });
});

describe("a ring", () => {
  it("goes to the callee only: one event, ids as strings, state ringing; nothing to the caller or anyone else", async () => {
    const session = await ring();
    console.log("L03 ring ->", JSON.stringify({ callee: callee.events().map((e) => e.data), caller: caller.events().length, other: other.events().length }));
    expect(callee.events()).toHaveLength(1);
    expect(callee.events()[0]).toMatchObject({ topic: "calls.incoming", event: "calls.incoming.changed",
      data: { callId: String(session.id), threadId: "500", state: "ringing" } });
    expect(Object.keys(callee.events()[0].data).sort()).toEqual(["callId", "state", "threadId"]);
    expect(caller.events()).toHaveLength(0);
    expect(other.events()).toHaveLength(0);
  });

  it("a blocked pair is never rung: the create itself is refused, so no event at all", async () => {
    h.blocked = [[30, 28]];
    const r = res();
    await calls.createCall(req(28, { scope: "main", threadId: "500" }), r);
    await doorbell.settle();
    expect(r.statusCode).toBe(403);
    expect(callee.events()).toHaveLength(0);
    expect(caller.events()).toHaveLength(0);
  });

  it("a member who may no longer see the call (a block after the ring) is not told it ended", async () => {
    const session = await ring();
    h.blocked = [[30, 28]];
    h.transitions = [{ action: "end", changed: true, patch: { status: "ended", ended_at: "2026-11-22T21:00:09Z", end_reason: "hangup" } }];
    await calls.endCall(req(28, { sessionId: session.id }), res());
    await doorbell.settle();
    expect(callee.events().map((e) => e.data.state)).toEqual(["ringing"]);
    expect(caller.events().map((e) => e.data.state)).toEqual(["ended"]);
  });

  it("a repeated create (an existing call returned) does not ring again", async () => {
    await ring();
    const replay = res();
    // The lifecycle reports an existing call: no new ring.
    const lifecycle = await import("../roraArch/services/callLifecycle.js");
    const spy = vi.spyOn(lifecycle, "createLifecycleCall");
    spy.mockResolvedValueOnce({ isExisting: true, session: { ...h.tables.call_sessions[0] } });
    await calls.createCall(req(28, { scope: "main", threadId: "500" }), replay);
    await doorbell.settle();
    expect(callee.events()).toHaveLength(1);
  });
});

describe("the ring ending", () => {
  it("answer: the caller and the callee hear it once each (state answered); nobody else", async () => {
    const session = await ring();
    h.transitions = [{ action: "join", changed: true, patch: { answered_at: "2026-11-22T21:00:05Z", status: "active" } }];
    const r = res();
    await calls.joinCall(req(30, { sessionId: session.id }), r);
    await doorbell.settle();
    expect(r.statusCode).toBe(200);
    expect(caller.events().map((e) => e.data.state)).toEqual(["answered"]);
    expect(callee.events().map((e) => e.data.state)).toEqual(["ringing", "answered"]);
    expect(other.events()).toHaveLength(0);
  });

  it("cancel (the caller hangs up before an answer): both hear ended", async () => {
    const session = await ring();
    h.transitions = [{ action: "end", changed: true, patch: { status: "ended", ended_at: "2026-11-22T21:00:09Z", end_reason: "hangup" } }];
    const r = res();
    await calls.endCall(req(28, { sessionId: session.id }), r);
    await doorbell.settle();
    expect(r.statusCode).toBe(200);
    expect(caller.events().map((e) => e.data)).toEqual([{ callId: String(session.id), threadId: "500", state: "ended" }]);
    expect(callee.events().map((e) => e.data.state)).toEqual(["ringing", "ended"]);
    expect(other.events()).toHaveLength(0);
  });

  it("a miss (the unanswered deadline, inside the maintenance RPC) rings once; the next sweep does not repeat it", async () => {
    const session = await ring();
    Object.assign(h.tables.call_sessions[0], { status: "ended", ended_at: new Date().toISOString(), end_reason: "unanswered" });
    h.lifecycleDrain = { expiredChecked: 1, closed: 0, pending: 1 };
    await calls.runCallLifecycleMaintenance();
    await doorbell.settle();
    await calls.runCallLifecycleMaintenance();
    await doorbell.settle();
    expect(caller.events().map((e) => e.data)).toEqual([{ callId: String(session.id), threadId: "500", state: "ended" }]);
    expect(callee.events().map((e) => e.data.state)).toEqual(["ringing", "ended"]);
    expect(other.events()).toHaveLength(0);
  });

  it("a maintenance tick that did nothing reads nothing and rings nothing", async () => {
    await ring();
    Object.assign(h.tables.call_sessions[0], { status: "ended", ended_at: new Date().toISOString() });
    await calls.runCallLifecycleMaintenance();
    await doorbell.settle();
    expect(caller.events()).toHaveLength(0);
    expect(callee.events()).toHaveLength(1);
  });
});
