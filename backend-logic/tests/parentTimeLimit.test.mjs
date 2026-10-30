/**
 * PS-AGE-API-904 (iMac #1377 R4): the parent's daily time limit fails SAFE.
 * The REAL gate (parentTimeLimit.js) over a scripted store: when the limit
 * can't be established for an account that may be supervised, its non-exempt
 * request is refused (503 parent_time_limit_unavailable), never let through; a
 * known reached limit stays reached until its local reset; the exits stay open.
 * Synthetic ids only; no real minor.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/parentTimeLimit.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../shared/logger.js", () => ({ logger: { info() {}, warn() {}, error() {}, debug() {} } }));
const gate = await import("../roraArch/services/parentTimeLimit.js");

const TEEN = 1, ADULT = 2;
// A store: parent_link_controls rows, account_usage_days rows; a table can be made to fail.
function store({ controls = [{ teen_user_id: TEEN, daily_limit_minutes: 15 }], days = [], down = new Set() } = {}) {
  const s = { controls, days, down, reads: [] };
  s.db = { from(table) {
    const filters = {};
    const q = {
      select() { return q; }, gte() { return q; }, order() { return q; }, limit() { return q; },
      eq(c, v) { filters[c] = v; return q; },
      async maybeSingle() {
        s.reads.push(`${table}:one`);
        if (down.has(table)) return { data: null, error: { code: "08006" } };
        return { data: s.controls.find((r) => r.teen_user_id === filters.teen_user_id) || null, error: null };
      },
      then(resolve) {
        s.reads.push(table);
        if (down.has(table)) return resolve({ data: null, error: { code: "08006" } });
        if (table === "parent_link_controls") return resolve({ data: s.controls, error: null });
        return resolve({ data: s.days.filter((d) => d.user_id === filters.user_id), error: null });
      },
    };
    return q;
  } };
  return s;
}
const req = (path, { adult = false, method = "GET" } = {}) => ({ route: { path }, method, viewerEligibility: { isAdult: adult } });
const T0 = new Date("2026-10-30T15:00:00Z"); // 10:00 in America/Chicago
const at = (ms) => new Date(T0.getTime() + ms);
const today = { user_id: TEEN, usage_day: "2026-10-30", seconds: 1000, time_zone: "America/Chicago" };

beforeEach(() => gate.resetTimeLimitCache());

describe("a reached limit", () => {
  test("is refused (423) on non-exempt work and stays refused when the usage refresh then fails (the iMac's case), until its local reset", async () => {
    const s = store({ days: [today] });
    const first = await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 });
    expect(first).toMatchObject({ code: "parent_time_limit_reached" });
    expect(Math.abs(Date.parse(first.resetsAt) - Date.parse("2026-10-31T05:00:00Z"))).toBeLessThanOrEqual(1000); // local midnight, America/Chicago
    s.down.add("account_usage_days");
    const later = await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(16_000) });
    expect(later).toEqual(first);
    expect(gate.timeLimitStatus(later)).toBe(423);
    // Past the local midnight the known state no longer holds; the policy can't be established: 503.
    const nextDay = await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: new Date("2026-10-31T05:00:30Z") });
    expect(nextDay).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(gate.timeLimitStatus(nextDay)).toBe(503);
  });

  test("the exits stay open whatever fails: auth, parent link, heartbeat, settings read, legal, account, report, takedown", async () => {
    const s = store({ days: [today], down: new Set(["parent_link_controls", "account_usage_days"]) });
    for (const [path, method] of [["/auth/me", "GET"], ["/parent-link/links/:linkId/end", "POST"], ["/usage/heartbeat", "POST"], ["/settings", "GET"],
      ["/legal/documents", "GET"], ["/account/deletion", "DELETE"], ["/report", "POST"], ["/takedown-requests", "POST"], ["/logout", "POST"]]) {
      expect(await gate.timeLimitRefusal(req(path, { method }), TEEN, { db: s.db, now: T0 })).toBe(null);
    }
    expect(s.reads).toEqual([]);
  });
});

describe("a limit that can't be established", () => {
  test("a supervised teen whose usage can't be read, with no known reached state, is refused 503 (never let through)", async () => {
    const s = store({ days: [{ ...today, seconds: 100 }], down: new Set(["account_usage_days"]) });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_unavailable" });
    // A known NOT-reached state is not trusted past its 15 s either.
    s.down.clear();
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(1000) })).toBe(null);
    s.down.add("account_usage_days");
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(17_000) })).toMatchObject({ code: "parent_time_limit_unavailable" });
  });

  test("cold start with the supervised set unreadable: an account that is not a known adult is refused 503; a known adult passes; a retry follows 5 s later", async () => {
    const s = store({ days: [{ ...today, seconds: 0 }], down: new Set(["parent_link_controls"]) });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(await gate.timeLimitRefusal({ route: { path: "/feed" }, method: "GET" }, 9, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(await gate.timeLimitRefusal(req("/feed", { adult: true }), ADULT, { db: s.db, now: T0 })).toBe(null);
    const reads = s.reads.length;
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(4000) })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(s.reads.length).toBe(reads); // no re-read inside 5 s
    s.down.clear();
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(6000) })).toBe(null);
    expect(s.reads).toContain("parent_link_controls");
  });

  test("after the set was read, a failed refresh keeps every LISTED teen's limit; an unlisted account that may be supervised is refused 503 while the set is stale; a known adult passes", async () => {
    const s = store({ days: [today] });
    expect(await gate.timeLimitRefusal(req("/feed"), ADULT, { db: s.db, now: T0 })).toBe(null);
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_reached" });
    expect(await gate.timeLimitRefusal(req("/feed"), 3, { db: s.db, now: T0 })).toBe(null); // a fresh negative within 60 s
    s.down.add("parent_link_controls");
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(61_000) })).toMatchObject({ code: "parent_time_limit_reached" });
    expect(await gate.timeLimitRefusal(req("/feed"), 3, { db: s.db, now: at(61_000) })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(await gate.timeLimitRefusal(req("/feed", { adult: true }), ADULT, { db: s.db, now: at(61_000) })).toBe(null);
  });

  test("iMac #1387 R4 case 1: a fresh EMPTY set, then a parent adds a reached limit and the refresh fails: the teen is refused 503 at +61 s and at +1 h (never allowed), and the limit applies once a refresh succeeds", async () => {
    const s = store({ controls: [], days: [today] });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toBe(null);
    s.controls = [{ teen_user_id: TEEN, daily_limit_minutes: 15 }];
    s.down.add("parent_link_controls");
    for (const ms of [61_000, 3_600_000]) {
      expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(ms) })).toMatchObject({ code: "parent_time_limit_unavailable" });
    }
    expect(s.reads.filter((r) => r.startsWith("account_usage_days"))).toEqual([]);
    s.down.clear();
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(3_610_000) })).toMatchObject({ code: "parent_time_limit_reached" });
  });

  test("iMac #1387 R4 case 2: a missing-table answer (PGRST205) after a limit was seen reached never clears it; with the table missing everywhere an unlisted potential teen is refused", async () => {
    const s = store({ days: [today] });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_reached" });
    const missing = { from() { const q = { select: () => q, gte: () => q, eq: () => q, order: () => q, limit: () => q,
      maybeSingle: async () => ({ data: null, error: { code: "PGRST205" } }), then: (r) => r({ data: null, error: { code: "PGRST205" } }) }; return q; } };
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: missing, now: at(61_000) })).toMatchObject({ code: "parent_time_limit_reached" });
    expect(await gate.timeLimitRefusal(req("/feed"), 3, { db: missing, now: at(61_000) })).toMatchObject({ code: "parent_time_limit_unavailable" });
  });

  test("an ended link (controls gone) removes the limit at the next usage read; an unexpected failure is caught and refuses only an account that may be supervised", async () => {
    const s = store({ days: [today] });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_reached" });
    s.controls = [];
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: at(16_000) })).toBe(null);
    gate.resetTimeLimitCache();
    const broken = { from() { throw new Error("client gone"); } };
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: broken, now: T0 })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(await gate.timeLimitRefusal(req("/feed", { adult: true }), ADULT, { db: broken, now: T0 })).toBe(null);
  });

  test("a missing table on a cold start is not 'nobody is supervised': a potential teen is refused, a known adult passes (migration 13 is applied before the backend)", async () => {
    const db = { from() { const q = { select: () => q, gte: () => q, then: (r) => r({ data: null, error: { code: "42P01" } }) }; return q; } };
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db, now: T0 })).toMatchObject({ code: "parent_time_limit_unavailable" });
    expect(await gate.timeLimitRefusal(req("/feed", { adult: true }), ADULT, { db, now: T0 })).toBe(null);
  });

  test("end and day boundaries together: a reached limit ends at the local midnight on a successful read; an ended link clears it", async () => {
    const s = store({ days: [today] });
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: T0 })).toMatchObject({ code: "parent_time_limit_reached" });
    // Next local day: the latest usage row is yesterday's, so today's use is 0.
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: new Date("2026-10-31T05:01:30Z") })).toBe(null);
    s.controls = [];
    expect(await gate.timeLimitRefusal(req("/feed"), TEEN, { db: s.db, now: new Date("2026-10-31T05:03:00Z") })).toBe(null);
  });
});
