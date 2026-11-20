// Release 2.2.19n (owner brief S4/S5, N6 and N19): mute a DM.
//   - the routes' handlers (the caller's own seat; the six durations; unmute);
//   - what a thread payload says (null | ISO | "forever"; a passed mute reads null);
//   - no push to a muted seat when the push is SENT, while emission (the inbox carrier) and a tap still pass;
//   - the alerting totals leave muted threads out: the push badge and unread-summary messageCount.
// The push authority runs for real against a query-boundary double (as tests/pushCurrentEligibility.test.mjs).
import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const m = vi.hoisted(() => ({ seats: new Map(), threads: new Map(), writes: [], direct: 0, alert: 0, lookInto: 0, alertError: null }));
vi.mock("../roraArch/models/messagingModel.js", async (orig) => ({
  ...(await orig()),
  getThreadRow: async (threadId) => m.threads.get(String(threadId)) || null,
  getSeat: async (threadId, userId) => m.seats.get(`${threadId}:${userId}`) || null,
  setSeatMuted: async ({ threadId, userId, mutedUntil }) => {
    const seat = m.seats.get(`${threadId}:${userId}`);
    if (!seat) return null;
    m.writes.push({ threadId: String(threadId), userId, mutedUntil });
    seat.muted_until = mutedUntil;
    return { thread_id: threadId, user_id: userId, muted_until: mutedUntil };
  },
  countUnreadThreads: async () => m.direct,
  countUnreadAlertMessages: async () => { if (m.alertError) throw m.alertError; return m.alert; },
}));
vi.mock("../roraArch/services/lookIntoService.js", () => ({ countUnreadLookInto: async () => m.lookInto }));

const messaging = await import("../roraArch/services/messagingService.js");
const { mutedUntilView } = await import("../roraArch/models/messagingModel.js");
const { checkCurrentEvent, seatMutedNow } = await import("../pushArch/pushEligibility.js");
const { badgeTotal } = await import("../pushArch/pushConversation.js");

const exchange = ({ userId = 1, threadId = "9", body = {} } = {}) => {
  const res = { statusCode: 200, body: null, headers: {}, status(c) { this.statusCode = c; return this; }, json(v) { this.body = v; return this; }, set(k, v) { this.headers[k] = v; return this; } };
  return { req: { user: { id: userId }, params: { threadId }, body }, res };
};

beforeEach(() => {
  m.seats = new Map([["9:1", { thread_id: 9, user_id: 1, muted_until: null }], ["9:2", { thread_id: 9, user_id: 2, muted_until: null }]]);
  m.threads = new Map([["9", { id: 9, kind: "dm" }]]);
  m.writes = [];
  m.alertError = null;
});

describe("the routes' handlers", () => {
  test("POST mute: each duration sets the caller's own seat; forever is 'infinity' and reads 'forever'", async () => {
    const hour = 3600_000;
    for (const [duration, ms] of [["15m", 15 * 60_000], ["1h", hour], ["8h", 8 * hour], ["1d", 24 * hour], ["1w", 7 * 24 * hour]]) {
      const { req, res } = exchange({ body: { duration } });
      const before = Date.now();
      await messaging.muteThread(req, res);
      expect(res.statusCode).toBe(200);
      expect(res.body.ok).toBe(true);
      const until = Date.parse(res.body.mutedUntil);
      expect(until).toBeGreaterThanOrEqual(before + ms - 5);
      expect(until).toBeLessThanOrEqual(Date.now() + ms + 5);
    }
    const { req, res } = exchange({ body: { duration: "forever" } });
    await messaging.muteThread(req, res);
    expect(res.body).toMatchObject({ ok: true, mutedUntil: "forever" });
    expect(m.writes.at(-1)).toEqual({ threadId: "9", userId: 1, mutedUntil: "infinity" });
    expect(m.writes.every((w) => w.userId === 1)).toBe(true); // never the other person's seat
    expect(m.seats.get("9:2").muted_until).toBeNull();
  });

  test("DELETE mute clears it; an unknown duration is 400; no seat is 404; nothing is written then", async () => {
    m.seats.get("9:1").muted_until = "infinity";
    const off = exchange();
    await messaging.unmuteThread(off.req, off.res);
    expect(off.res.body).toEqual({ ok: true, threadId: "9", mutedUntil: null });
    expect(m.seats.get("9:1").muted_until).toBeNull();
    m.writes = [];
    const bad = exchange({ body: { duration: "2y" } });
    await messaging.muteThread(bad.req, bad.res);
    expect(bad.res.statusCode).toBe(400);
    expect(bad.res.body).toMatchObject({ ok: false, code: "invalid_mute_duration" });
    const stranger = exchange({ userId: 3, body: { duration: "1h" } });
    await messaging.muteThread(stranger.req, stranger.res);
    expect(stranger.res.statusCode).toBe(404);
    expect(m.writes).toEqual([]);
  });

  test("a thread payload's mutedUntil: null, ISO, or 'forever'; a passed time reads null", () => {
    const now = Date.parse("2026-11-20T12:00:00Z");
    expect(mutedUntilView(null, now)).toBeNull();
    expect(mutedUntilView("infinity", now)).toBe("forever");
    expect(mutedUntilView("2026-11-20T13:00:00+00", now)).toBe("2026-11-20T13:00:00.000Z");
    expect(mutedUntilView("2026-11-20T11:59:59Z", now)).toBeNull();
    expect(mutedUntilView("not a time", now)).toBeNull();
    expect(seatMutedNow("infinity", now)).toBe(true);
    expect(seatMutedNow("2026-11-20T11:00:00Z", now)).toBe(false);
    expect(seatMutedNow(null, now)).toBe(false);
  });
});

describe("no push to a muted seat when the push is sent", () => {
  function fixture({ mutedUntil = null } = {}) {
    const now = Date.now();
    const tables = {
      rora: [1, 2].map((id) => ({ id, birth_date: "1995-04-12" })),
      account_deletion_requests: [], moderation_subject_state: [], user_blocks: [], rora_main_settings: [],
      main_messages: [{ id: 500, thread_id: 9, sender_id: 2, created_at: new Date(now - 1000).toISOString(), meta: {} }],
      main_message_participants: [
        { thread_id: 9, user_id: 1, joined_at: new Date(now - 86400_000).toISOString(), last_read_at: new Date(now - 3600_000).toISOString(), closed_at: null, muted_until: mutedUntil },
        { thread_id: 9, user_id: 2, joined_at: new Date(now - 86400_000).toISOString(), last_read_at: new Date(now).toISOString(), closed_at: null, muted_until: null },
      ],
    };
    const db = { from(table) {
      let rows = [...(tables[table] || [])]; let single = false;
      const q = {
        select() { return q; }, eq(k, v) { rows = rows.filter((r) => String(r[k]) === String(v)); return q; },
        in(k, v) { rows = rows.filter((r) => v.map(String).includes(String(r[k]))); return q; },
        is(k, v) { rows = rows.filter((r) => (r[k] ?? null) === v); return q; }, order() { return q; },
        limit(n) { rows = rows.slice(0, n); return q; }, maybeSingle() { single = true; return q; }, or() { return q; },
        then(resolve, reject) { return Promise.resolve({ data: single ? rows[0] || null : rows }).then(resolve, reject); },
      };
      return q;
    } };
    const event = { id: 77, user_id: 1, actor_id: 2, target_id: 500, event_type: "direct_message_received", status: "read",
      created_at: new Date(now - 1000).toISOString(), nav_target: { threadId: "9" } };
    return { db, now, event };
  }
  test("muted for an hour: dispatch refuses (thread_muted); emission and a tap pass", async () => {
    const f = fixture({ mutedUntil: new Date(Date.now() + 3600_000).toISOString() });
    expect(await checkCurrentEvent(f.event, { db: f.db, now: f.now, mode: "dispatch" })).toMatchObject({ suppress: true, reason: "thread_muted" });
    expect(await checkCurrentEvent(f.event, { db: f.db, now: f.now, mode: "emission" })).toEqual({ ok: true });
    expect(await checkCurrentEvent(f.event, { db: f.db, now: f.now, mode: "tap" })).toEqual({ ok: true });
  });
  test("until unmuted ('infinity') refuses; not muted, or a passed mute, sends", async () => {
    const forever = fixture({ mutedUntil: "infinity" });
    expect(await checkCurrentEvent(forever.event, { db: forever.db, now: forever.now })).toMatchObject({ suppress: true, reason: "thread_muted" });
    const open = fixture();
    expect(await checkCurrentEvent(open.event, { db: open.db, now: open.now })).toEqual({ ok: true });
    const passed = fixture({ mutedUntil: new Date(Date.now() - 60_000).toISOString() });
    expect(await checkCurrentEvent(passed.event, { db: passed.db, now: passed.now })).toEqual({ ok: true });
  });
});

describe("the alerting totals leave muted threads out", () => {
  test("the push badge counts the alerting Main total (muted out), Look Into and the inbox", async () => {
    const counters = { countUnreadThreads: async () => 10, countUnreadAlertMessages: async () => 4, countUnreadLookInto: async () => 2, getUnreadCount: async () => 3 };
    expect(await badgeTotal(1, counters)).toEqual({ badge: 9, messages: 6, inbox: 3 });
    // Counters without the alert reader (older callers, tests) keep the unmuted total.
    const { countUnreadAlertMessages: _drop, ...older } = counters;
    expect(await badgeTotal(1, older)).toEqual({ badge: 15, messages: 12, inbox: 3 });
  });
  test("unread-summary: messageCount = alerting Main messages + Look Into; direct/lookInto/total unchanged", async () => {
    m.direct = 10; m.alert = 4; m.lookInto = 2;
    const { req, res } = exchange();
    await messaging.getUnreadSummary(req, res);
    expect(res.body).toMatchObject({ direct: 10, lookInto: 2, total: 12, messageCount: 6 });
    expect(await messaging.unreadAlertMessageCount(1)).toBe(6);
    // If the alerting read fails, the unmuted total stands in rather than nothing.
    m.alertError = new Error("rpc down");
    const again = exchange();
    await messaging.getUnreadSummary(again.req, again.res);
    expect(again.res.body).toMatchObject({ total: 12, messageCount: 12 });
  });
});
