// REFINEMENT List 01 S2: the typing indicator transport, as android builds against it.
//   POST /rora/main/messages/threads/:threadId/typing { typing } -> 204, publishing `messages.typing` on
//   `messages.typing:<threadId>` with { threadId, userId, displayName, typing, expiresInMs: 6000 }.
// Real: the route handler, the keyed limiter (in-memory, no Redis), the emitter, the bus and the hub with fake
// connections subscribed through the real topic authorizer. Mocked: the messaging, block and user models.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  seats: new Map(),        // threadId -> [userId]
  blocked: new Map(),      // userId -> [ids blocked either way]
  restricts: [],           // [restrictorId, restrictedId] (user_blocks kind 'restrict')
  seatReads: 0,
  names: new Map(),        // userId -> rora.name
  emits: [],
  seatError: null,
}));

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../roraArch/models/messagingModel.js", () => ({
  listSeats: async (threadId) => {
    h.seatReads += 1;
    if (h.seatError) throw h.seatError;
    return (h.seats.get(Number(threadId)) || []).map((id) => ({ thread_id: Number(threadId), user_id: id, role: "member" }));
  },
  // The realtime authorizer's domain predicate for messages.thread AND messages.typing.
  getThreadForUser: async (userId, threadId) => ((h.seats.get(Number(threadId)) || []).includes(Number(userId)) ? { thread: { id: threadId }, messages: [] } : null),
}));
vi.mock("../roraArch/models/blockModel.js", () => ({
  getBidirectionalBlockedIds: async (userId) => h.blocked.get(Number(userId)) || [],
  // The real helpers' meaning: whom userId restricted; which candidates restricted userId.
  getRestrictedUserIds: async (userId) => h.restricts.filter(([by]) => by === Number(userId)).map(([, who]) => who),
  filterRestrictorsOf: async (userId, ids) => ids.map(Number).filter((id) => h.restricts.some(([by, who]) => by === id && who === Number(userId))),
}));
vi.mock("../roraArch/models/verseHubModel.js", () => ({
  getUsersByIds: async (ids) => ids.map((id) => ({ id, username: `fixture_user_${id}`, name: h.names.get(Number(id)) ?? null, pfp: null })),
}));
vi.mock("../realtimeArch/realtimeBus.js", async (importOriginal) => {
  const real = await importOriginal();
  return { ...real, emit: (payload) => { h.emits.push(payload); return real.emit(payload); } };
});

process.env.SUPABASE_URL ||= "http://127.0.0.1:9";
process.env.SUPABASE_SERVICE_ROLE_KEY ||= "fixture-only";
process.env.RORA_REALTIME_ENABLED = "1";
delete process.env.REDIS_URL;
const { EVENT, TOPIC, FRAME, buildTopic, parseTopic, TYPING_EXPIRES_IN_MS } = await import("../realtimeArch/realtimeContract.js");
const hub = await import("../realtimeArch/realtimeHub.js");
const topics = await import("../realtimeArch/realtimeTopics.js");
const { postThreadTyping } = await import("../roraArch/services/messageTypingService.js");

let nextThread = 500;
function thread(members) { const id = nextThread++; h.seats.set(id, members); return id; }
function req(userId, threadId, body) { return { user: { id: userId }, params: { threadId: String(threadId) }, body }; }
function res() {
  const out = { statusCode: 200, body: undefined, ended: false };
  out.status = (c) => { out.statusCode = c; return out; };
  out.json = (b) => { out.body = b; out.ended = true; return out; };
  out.end = () => { out.ended = true; return out; };
  return out;
}
async function ping(userId, threadId, typing = true) { const r = res(); await postThreadTyping(req(userId, threadId, { typing }), r); return r; }
async function subscriber(userId, list) {
  const written = [];
  const { connection } = hub.openConnection({ userId, write: (frame, data) => { written.push([frame, data]); return true; }, close: () => {} });
  const verdict = await hub.setSubscriptions(connection.id, list);
  return { written, verdict, events: () => written.filter(([f]) => f === FRAME.EVENT).map(([, d]) => d) };
}

beforeEach(() => { h.emits = []; h.blocked = new Map(); h.restricts = []; h.seatReads = 0; h.names = new Map([[28, "Fixture Name"]]); h.seatError = null; hub.__test.reset(); });
afterEach(() => { vi.useRealTimers(); hub.__test.reset(); });

describe("contract", () => {
  it("messages.typing is its own topic and event, with the thread's authorizer", async () => {
    expect(TOPIC.MESSAGES_TYPING).toBe("messages.typing");
    expect(EVENT.MESSAGES_TYPING).toBe("messages.typing");
    expect(TYPING_EXPIRES_IN_MS).toBe(6000);
    expect(buildTopic(TOPIC.MESSAGES_TYPING, 214)).toBe("messages.typing:214");
    expect(parseTopic("messages.typing:214")).toMatchObject({ flow: "messages.typing", params: ["214"] });
    expect(parseTopic("messages.typing")).toBeNull();
    expect(topics.__test.AUTHORIZERS[TOPIC.MESSAGES_TYPING]).toBe(topics.__test.AUTHORIZERS[TOPIC.MESSAGES_THREAD]);
    const id = thread([28, 30]);
    expect(await topics.authorizeTopic({ userId: 30, topic: `messages.typing:${id}` })).toMatchObject({ ok: true });
    expect(await topics.authorizeTopic({ userId: 31, topic: `messages.typing:${id}` })).toMatchObject({ ok: false, code: "forbidden" });
  });
});

describe("POST /messages/threads/:threadId/typing", () => {
  it("a participant's ping publishes once on messages.typing:<id> and nothing on messages.thread:<id>", async () => {
    const id = thread([28, 30]);
    const other = await subscriber(30, [`messages.thread:${id}`, `messages.typing:${id}`]);
    const outsider = await subscriber(31, [`messages.typing:${id}`]);
    expect(other.verdict.topics).toEqual([`messages.thread:${id}`, `messages.typing:${id}`]);
    expect(outsider.verdict.refused).toEqual([{ topic: `messages.typing:${id}`, code: "forbidden" }]);

    const r = await ping(28, id, true);
    expect(r.statusCode).toBe(204);
    expect(h.emits).toHaveLength(1);
    expect(h.emits[0]).toEqual({ topic: `messages.typing:${id}`, event: "messages.typing", audienceUserId: 30,
      data: { threadId: String(id), userId: "28", displayName: "Fixture Name", typing: true, expiresInMs: 6000 } });
    expect(h.emits.some((e) => e.topic.startsWith("messages.thread"))).toBe(false);
    expect(other.events()).toEqual([expect.objectContaining({ topic: `messages.typing:${id}`, event: "messages.typing" })]);
    expect(other.events().some((e) => e.topic === `messages.thread:${id}`)).toBe(false);
    expect(outsider.events()).toEqual([]);
  });

  it("a second ping inside 2 s is dropped with a 204; a stop right after a start still goes; after 2 s a ping goes again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-21T20:00:00.000Z"));
    const id = thread([28, 30]);
    expect((await ping(28, id, true)).statusCode).toBe(204);
    vi.setSystemTime(new Date("2026-11-21T20:00:01.500Z"));
    const dropped = await ping(28, id, true);
    expect(dropped.statusCode).toBe(204);
    expect(dropped.body).toBeUndefined();
    expect(h.emits.map((e) => e.data.typing)).toEqual([true]);
    expect((await ping(28, id, false)).statusCode).toBe(204);
    expect(h.emits.map((e) => e.data.typing)).toEqual([true, false]);
    vi.setSystemTime(new Date("2026-11-21T20:00:02.100Z"));
    expect((await ping(28, id, true)).statusCode).toBe(204);
    expect(h.emits.map((e) => e.data.typing)).toEqual([true, false, true]);
  });

  it("a non-participant gets 404 and nothing is published", async () => {
    const id = thread([28, 30]);
    const r = await ping(31, id);
    expect(r.statusCode).toBe(404);
    expect(r.body).toMatchObject({ code: "thread_not_found" });
    expect(h.emits).toHaveLength(0);
  });

  it.each([["the sender blocked the other", 28, 30], ["the other blocked the sender", 30, 28]])("a blocked pair gets no event (%s)", async (_label, blocker, blocked) => {
    const id = thread([28, 30]);
    // getBidirectionalBlockedIds answers both directions for the sender.
    h.blocked.set(28, [blocker === 28 ? blocked : blocker]);
    const other = await subscriber(30, [`messages.typing:${id}`]);
    expect((await ping(28, id)).statusCode).toBe(204);
    expect(h.emits).toHaveLength(0);
    expect(other.events()).toEqual([]);
  });

  it.each([["the sender restricted the other", [28, 30]], ["the other restricted the sender", [30, 28]]])("a restricted pair gets no event (%s)", async (_label, pair) => {
    const id = thread([28, 30]);
    h.restricts = [pair];
    const other = await subscriber(30, [`messages.typing:${id}`]);
    expect((await ping(28, id)).statusCode).toBe(204);
    expect(h.emits).toHaveLength(0);
    expect(other.events()).toEqual([]);
  });

  it("a group: a member in a restriction with the sender (either way) is left out; the others still get it", async () => {
    const id = thread([28, 30, 32, 33]);
    h.restricts = [[28, 32], [33, 28]];
    expect((await ping(28, id)).statusCode).toBe(204);
    expect(h.emits.map((e) => e.audienceUserId)).toEqual([30]);
  });

  it("per-user cap: 30 accepted pings per 10 s across threads, before any seat read; the 31st is a quiet 204", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-22T03:00:00.000Z"));
    const sender = 35;
    const ids = Array.from({ length: 32 }, () => thread([sender, 30]));
    for (const id of ids.slice(0, 30)) expect((await ping(sender, id)).statusCode).toBe(204);
    expect(h.emits).toHaveLength(30);
    expect(h.seatReads).toBe(30);
    const capped = await ping(sender, ids[30]);
    expect(capped.statusCode).toBe(204);
    expect(capped.body).toBeUndefined();
    expect(h.emits).toHaveLength(30);
    expect(h.seatReads).toBe(30);
    // Another account is not affected by this one's cap.
    expect((await ping(30, ids[31])).statusCode).toBe(204);
    expect(h.emits).toHaveLength(31);
    vi.setSystemTime(new Date("2026-11-22T03:00:10.100Z"));
    expect((await ping(sender, ids[31])).statusCode).toBe(204);
    expect(h.emits).toHaveLength(32);
  });

  it("a group: each other participant once, minus a blocked one; never the sender", async () => {
    const id = thread([28, 30, 32, 33]);
    h.blocked.set(28, [33]);
    expect((await ping(28, id)).statusCode).toBe(204);
    expect(h.emits.map((e) => e.audienceUserId).sort()).toEqual([30, 32]);
  });

  it("displayName is the Main name or null, never the username", async () => {
    const id = thread([29, 30]);
    expect((await ping(29, id)).statusCode).toBe(204);
    expect(h.emits[0].data.displayName).toBeNull();
    expect(JSON.stringify(h.emits[0])).not.toContain("fixture_user_");
  });

  it.each(["0", "-1", "abc", "1.5", "12345678901234567", "1e3", ""])("a bad id (%j) is 400", async (bad) => {
    const r = res(); await postThreadTyping({ user: { id: 28 }, params: { threadId: bad }, body: { typing: true } }, r);
    expect(r.statusCode).toBe(400);
    expect(h.emits).toHaveLength(0);
  });

  it.each([{}, { typing: "true" }, { typing: 1 }, null])("a body without a boolean typing (%j) is 400", async (body) => {
    const r = res(); await postThreadTyping({ user: { id: 28 }, params: { threadId: "214" }, body }, r);
    expect(r.statusCode).toBe(400);
  });

  it("a failure to read the thread is a quiet 204 with nothing published (never an error to toast)", async () => {
    const id = thread([28, 30]);
    h.seatError = new Error("fixture outage");
    expect((await ping(28, id)).statusCode).toBe(204);
    expect(h.emits).toHaveLength(0);
  });

  it("unauthenticated is 401", async () => {
    const r = res(); await postThreadTyping({ params: { threadId: "214" }, body: { typing: true } }, r);
    expect(r.statusCode).toBe(401);
  });
});
