// PLATFORM GROWTH — definitions, composition, the stream topic and the watcher.
//
// No database: the model is injected into the service, and the watcher's poll
// runs against a stubbed client. What is under test is that the figures are
// derived honestly (null is not 0, "up from nothing" is not a percentage, a
// missing day carries its total rather than dropping to zero), that the route
// vocabulary admits the new topic, and that a signup moves the revision.

import { describe, expect, test, vi } from "vitest";

const stub = vi.hoisted(() => ({ latest: { id: 40, created_at: "2026-06-17T22:22:47.732Z" } }));

vi.mock("../shared/db.js", () => {
  const builder = new Proxy(function noop() {}, {
    apply: () => builder,
    get(_target, prop) {
      if (prop === "then") return (resolve) => resolve({ data: [stub.latest], error: null, count: null });
      return builder;
    },
  });
  return { supabase: builder };
});
vi.mock("../shared/logger.js", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const contract = await import("../roraArch/contracts/platformGrowth.js");
const { getPlatformGrowth, getRecentSignups } = await import("../roraArch/services/platformGrowthService.js");
const { PRIV_TOPIC, TOPIC_ACTION, parsePrivTopic } = await import("../moderationArch/privilege/privStreamContract.js");
const { canDo } = await import("../moderationArch/privilege/privilegePolicyGate.js");
const watcher = await import("../moderationArch/privilege/privStreamWatcher.js");

// ─── The definitions ────────────────────────────────────────────────────────

describe("day keys", () => {
  test("an absent bound is null, never the epoch", () => {
    // `new Date(null)` is 1 January 1970. A default that silently became that
    // would request a fifty-six-year range and look like it worked.
    expect(contract.dayKey(null)).toBeNull();
    expect(contract.dayKey(undefined)).toBeNull();
    expect(contract.dayKey("")).toBeNull();
  });

  test("garbage is null, a day key is itself, an instant is its UTC day", () => {
    expect(contract.dayKey("last tuesday")).toBeNull();
    expect(contract.dayKey("2026-09-12")).toBe("2026-09-12");
    expect(contract.dayKey("2026-09-12T23:59:59.000Z")).toBe("2026-09-12");
    expect(contract.dayKey(new Date("2026-09-12T00:00:00.000Z"))).toBe("2026-09-12");
  });

  test("a range is inclusive, ordered, and empty when reversed", () => {
    expect(contract.dayRange("2026-09-10", "2026-09-12")).toEqual(["2026-09-10", "2026-09-11", "2026-09-12"]);
    expect(contract.dayRange("2026-09-12", "2026-09-10")).toEqual([]);
    expect(contract.dayRange("nope", "2026-09-10")).toEqual([]);
  });
});

describe("the series", () => {
  test("a day the database did not answer has zero signups and carries the total forward", () => {
    // For the account table, "no row" means nobody signed up — the history is
    // complete — so it is a real zero, not a gap, and the total continues.
    const rows = [
      { day: "2026-09-10", new_users: 2, total_users: 42, measured: false },
      { day: "2026-09-12", new_users: 1, registrations: 2, deletions: 1, total_users: 43, measured: true },
    ];
    const series = contract.fillGrowthSeries(rows, ["2026-09-10", "2026-09-11", "2026-09-12"]);
    expect(series).toEqual([
      { day: "2026-09-10", recorded: true, newUsers: 2, totalUsers: 42, measured: false, registrations: null, deletions: null },
      { day: "2026-09-11", recorded: true, newUsers: 0, totalUsers: 42, measured: false, registrations: null, deletions: null },
      { day: "2026-09-12", recorded: true, newUsers: 1, totalUsers: 43, measured: true, registrations: 2, deletions: 1 },
    ]);
    expect(contract.describeGrowthSeries(series)).toEqual({
      days: 3, newInRange: 3, totalAtStart: 42, totalAtEnd: 43, measuredDays: 1, registrationsInRange: 2, deletionsInRange: 1,
    });
  });

  test("a day before the baseline has null ledger counts — never zero — and an empty series is unknown", () => {
    const unmeasured = contract.fillGrowthSeries([{ day: "2026-01-01", new_users: 0, total_users: 5, measured: false }], ["2026-01-01"]);
    expect(unmeasured[0].registrations).toBeNull();
    expect(unmeasured[0].deletions).toBeNull();
    expect(contract.describeGrowthSeries(unmeasured).registrationsInRange).toBeNull();
    expect(contract.describeGrowthSeries([])).toEqual({
      days: 0, newInRange: null, totalAtStart: null, totalAtEnd: null, measuredDays: 0, registrationsInRange: null, deletionsInRange: null,
    });
  });
});

describe("relative change", () => {
  test("is a fraction of the previous period", () => {
    expect(contract.percentChange(12, 8)).toBeCloseTo(0.5);
    expect(contract.percentChange(4, 8)).toBeCloseTo(-0.5);
  });

  test("is null — not 0, not Infinity — when the previous period is empty or unknown", () => {
    expect(contract.percentChange(5, 0)).toBeNull();
    expect(contract.percentChange(5, null)).toBeNull();
    expect(contract.percentChange(null, 5)).toBeNull();
  });
});

describe("channels", () => {
  test("carry their declared label and sort by size", () => {
    expect(contract.describeChannels({ password: 29, discord: 7, unknown: 4 })).toEqual([
      { key: "password", label: "Email & password", value: 29 },
      { key: "discord", label: "Discord", value: 7 },
      { key: "unknown", label: "Not recorded", value: 4 },
    ]);
  });
});

// ─── The composition ────────────────────────────────────────────────────────

function fakeModel(overrides = {}) {
  const calls = [];
  const model = {
    async readGrowthSeries(from, to) {
      calls.push(["series", from, to]);
      return [{ day: to, new_users: 1, registrations: 1, deletions: 0, total_users: 40, measured: true }];
    },
    async readGrowthBaseline() {
      calls.push(["baseline"]);
      return { day: "2026-09-13", startedAt: "2026-09-13T17:00:00.000Z", openingTotal: 40, note: "reliable from here" };
    },
    async readGrowthSummary() {
      calls.push(["summary"]);
      return {
        takenAt: "2026-09-12T18:00:00.000Z",
        utcDay: "2026-09-12",
        accounts: { total: 40, newToday: 1, newYesterday: 0, new7d: 3, prev7d: 2, new30d: 5, prev30d: 0, firstSignupAt: "2026-03-25T01:09:44.412Z", lastSignupAt: "2026-09-12T17:59:00.000Z" },
        channels: { password: 29, discord: 7, unknown: 4 },
        active: { liveSessions: 85, withSession: 3, online15m: 2, active24h: 2, active7d: 3, active30d: 3 },
        pendingDeletion: 0,
        sessionWindowDays: 30,
      };
    },
    async readRecentSignups(limit) {
      calls.push(["recent", limit]);
      return [{ id: 40, username: "newest", created_at: "2026-09-12T17:59:00.000Z", created_via: "" }];
    },
    async readGrowthActivity(days, weeks, months) {
      calls.push(["activity", days, weeks, months]);
      return {
        takenAt: "2026-09-12T18:00:00.000Z",
        utcDay: "2026-09-12",
        today: {
          day: "2026-09-12", active_accounts: 4, returning_accounts: 3, new_active_accounts: 1,
          active_7d: 6, active_30d: 9, accounts_total: 40, inactive_accounts: 31,
          verses_total: 78, verses_created: 2, events: 120, from_sessions: 2, from_events: 3,
        },
        // Deliberately not every day of the window: the service must fill the
        // rest as unrecorded rather than return a shorter chart.
        daily: [
          { day: "2026-09-11", active_accounts: 2, returning_accounts: 2, new_active_accounts: 0, active_7d: 5, active_30d: 9, accounts_total: 39, inactive_accounts: 30, verses_total: 76, verses_created: 1, events: 90, from_sessions: 1, from_events: 2, measured_at: "2026-09-11T23:50:00.000Z" },
          { day: "2026-09-12", active_accounts: 4, returning_accounts: 3, new_active_accounts: 1, active_7d: 6, active_30d: 9, accounts_total: 40, inactive_accounts: 31, verses_total: 78, verses_created: 2, events: 120, from_sessions: 2, from_events: 3, measured_at: "2026-09-12T23:50:00.000Z" },
        ],
        weekly: [
          { weekStart: "2026-08-31", weekEnd: "2026-09-06", complete: true, signups: 2, versesCreated: 4, activeAccounts: 4, events: 300, daysMeasured: 7, daysInSpan: 7 },
          { weekStart: "2026-09-07", weekEnd: "2026-09-13", complete: false, signups: 3, versesCreated: 10, activeAccounts: 6, events: 500, daysMeasured: 6, daysInSpan: 7 },
        ],
        monthly: [
          { monthStart: "2026-08-01", monthEnd: "2026-08-31", complete: true, signups: 0, versesCreated: 41, activeAccounts: 2, events: 292, daysMeasured: 31, daysInSpan: 31 },
          { monthStart: "2026-09-01", monthEnd: "2026-09-12", complete: false, signups: 3, versesCreated: 14, activeAccounts: 9, events: 800, daysMeasured: 12, daysInSpan: 12 },
        ],
        verses: { total: 78, public: 14, owners: 4, newToday: 2, new7d: 10, prev7d: 4, new30d: 22, prev30d: 34, firstAt: "2026-04-06T04:11:26.778Z", lastAt: "2026-09-12T17:00:00.000Z" },
        rollup: { lastDay: "2026-09-12", lastRunAt: "2026-09-12T23:50:00.000Z", firstDay: "2026-03-07", daysStored: 190, missingSinceLastRun: 0 },
      };
    },
    async readVerseSeries(from, to) {
      calls.push(["verseSeries", from, to]);
      return [{ day: to, new_verses: 2, total_verses: 78 }];
    },
    ...overrides,
  };
  return { model, calls };
}

describe("getPlatformGrowth", () => {
  test("defaults to the last thirty days ending today, takes the aggregate reads, and never the identifiable one", async () => {
    const { model, calls } = fakeModel();
    const payload = await getPlatformGrowth({}, model);
    expect(payload.range.days).toBe(30);
    expect(payload.range.to).toBe(contract.dayKey(new Date()));
    expect(calls.map((c) => c[0]).sort()).toEqual(["activity", "baseline", "series", "summary", "verseSeries"]);
    expect(payload.recent).toBeUndefined();
    expect(payload.baseline).toEqual({ day: "2026-09-13", startedAt: "2026-09-13T17:00:00.000Z", openingTotal: 40, note: "reliable from here" });
    expect(payload.availability.activityIsEstimate).toBe(true);
  });

  test("the identifiable recent-signups read is its own call with a bounded limit", async () => {
    const { model, calls } = fakeModel();
    const payload = await getRecentSignups({ limit: 500 }, model);
    expect(calls).toEqual([["recent", 25]]);
    expect(payload.identifiable).toBe(true);
    expect(payload.recent).toEqual([{ id: 40, username: "newest", createdAt: "2026-09-12T17:59:00.000Z", channel: "unknown" }]);
  });

  test("derives the deltas, and says null where the previous period was empty", async () => {
    const { model } = fakeModel();
    const payload = await getPlatformGrowth({ from: "2026-09-06", to: "2026-09-12" }, model);
    expect(payload.summary).toMatchObject({ totalAccounts: 40, newToday: 1, new7d: 3, prev7d: 2, new30d: 5, prev30d: 0, pendingDeletion: 0 });
    expect(payload.summary.change7d).toBeCloseTo(0.5);
    expect(payload.summary.change30d).toBeNull();
    expect(payload.active).toMatchObject({ online15m: 2, active24h: 2, active7d: 3, active30d: 3, withSession: 3, liveSessions: 85, windowDays: 30 });
    expect(payload.channels[0]).toEqual({ key: "password", label: "Email & password", value: 29 });
    expect(payload.series).toHaveLength(7);
    expect(payload.series.at(-1)).toEqual({ day: "2026-09-12", recorded: true, newUsers: 1, totalUsers: 40, measured: true, registrations: 1, deletions: 0 });
    expect(payload.period.measuredDays).toBe(1);
    expect(payload.availability.computedOnRead).toBe(true);
    expect(payload.availability.liveTopic).toBe("growth");
  });

  test("an unknown summary figure stays unavailable rather than becoming 0", async () => {
    const { model } = fakeModel({ async readGrowthSummary() { return { accounts: { total: 40 }, active: {} }; }, async readGrowthBaseline() { return null; } });
    const payload = await getPlatformGrowth({}, model);
    expect(payload.baseline).toBeNull();
    expect(payload.summary.totalAccounts).toBe(40);
    expect(payload.summary.newToday).toBeNull();
    expect(payload.summary.change7d).toBeNull();
    expect(payload.active.online15m).toBeNull();
    expect(payload.active.windowDays).toBe(30);
  });

  test("a reversed or oversized range is refused before any read", async () => {
    const { model, calls } = fakeModel();
    await expect(getPlatformGrowth({ from: "2026-09-12", to: "2026-09-01" }, model)).rejects.toMatchObject({ status: 400, code: "invalid_range" });
    await expect(getPlatformGrowth({ from: "2024-01-01", to: "2026-09-01" }, model)).rejects.toMatchObject({ status: 400, code: "invalid_range" });
    expect(calls).toEqual([]);
  });

  test("use carries today, the trend and the recorder's health", async () => {
    const { model, calls } = fakeModel();
    const payload = await getPlatformGrowth({ from: "2026-09-06", to: "2026-09-12" }, model);
    expect(calls).toContainEqual(["activity", 30, 8, 6]);
    expect(payload.use.today).toMatchObject({
      day: "2026-09-12", activeAccounts: 4, returningAccounts: 3, newActiveAccounts: 1,
      active7d: 6, active30d: 9, inactiveAccounts: 31, events: 120, fromSessions: 2, fromEvents: 3,
    });
    expect(payload.use.verses).toMatchObject({ total: 78, new7d: 10, prev7d: 4, new30d: 22, prev30d: 34 });
    // 10 against 4 is up; 22 against 34 is down. Both are real directions.
    expect(payload.use.verses.change7d).toBeCloseTo(1.5);
    expect(payload.use.verses.change30d).toBeCloseTo(-12 / 34);
    expect(payload.use.rollup).toMatchObject({ lastDay: "2026-09-12", daysStored: 190, missingDays: 0, healthy: true });
    expect(payload.verseSeries).toEqual([{ day: "2026-09-12", newVerses: 2, totalVerses: 78 }]);
    expect(payload.availability.useNote).toContain("never which");
  });

  test("a week still running is never drawn as complete, and a short week is partial", async () => {
    const { model } = fakeModel();
    const payload = await getPlatformGrowth({}, model);
    const [first, current] = payload.use.weekly;
    expect(first).toMatchObject({ start: "2026-08-31", complete: true, partial: false, signups: 2, activeAccounts: 4 });
    expect(current).toMatchObject({ start: "2026-09-07", complete: false, partial: true, daysMeasured: 6, daysInSpan: 7 });
    // The change is against the period before it, not against nothing.
    expect(current.changeSignups).toBeCloseTo(0.5);
    expect(current.changeActive).toBeCloseTo(0.5);
    expect(payload.use.monthly.at(-1)).toMatchObject({ start: "2026-09-01", complete: false, activeAccounts: 9 });
    expect(payload.use.monthly[0].changeActive).toBeNull();
  });

  test("a day the recorder never wrote is a gap in the series, not a zero", async () => {
    const { model } = fakeModel();
    const payload = await getPlatformGrowth({}, model);
    expect(payload.use.daily).toHaveLength(30);
    const recorded = payload.use.daily.filter((day) => day.recorded);
    expect(recorded.map((day) => day.day)).toEqual(["2026-09-11", "2026-09-12"]);
    const gap = payload.use.daily.find((day) => day.day === "2026-09-10");
    expect(gap).toMatchObject({ recorded: false, activeAccounts: null, events: null });
  });

  test("the use half is optional: its missing migration is named and the account half still draws", async () => {
    const { model } = fakeModel({
      async readGrowthActivity() {
        throw Object.assign(
          new Error("The growth function platform_growth_activity_v1 does not exist yet. Apply scripts/sql/2026-09-20_platform_growth_activity.sql."),
          { status: 503, code: "growth_migration_missing" },
        );
      },
      async readVerseSeries() {
        throw Object.assign(new Error("missing"), { status: 503, code: "growth_migration_missing" });
      },
    });
    const payload = await getPlatformGrowth({}, model);
    expect(payload.use).toBeNull();
    expect(payload.useUnavailable.code).toBe("growth_migration_missing");
    expect(payload.useUnavailable.reason).toContain("2026-09-20_platform_growth_activity.sql");
    expect(payload.verseSeries).toEqual([]);
    // The half that does not depend on it is unaffected.
    expect(payload.summary.totalAccounts).toBe(40);
    expect(payload.series).toHaveLength(30);
  });

  test("a read that failed for any other reason is not swallowed as 'unavailable'", async () => {
    const { model } = fakeModel({
      async readGrowthActivity() {
        throw Object.assign(new Error("connection reset"), { status: 502, code: "growth_read_failed" });
      },
    });
    await expect(getPlatformGrowth({}, model)).rejects.toMatchObject({ code: "growth_read_failed" });
  });

  test("a missing migration is reported by name, not as a chart of zeros", async () => {
    const { model } = fakeModel({
      async readGrowthSummary() {
        throw Object.assign(new Error("The growth function platform_growth_summary_v1 does not exist yet."), { status: 503, code: "growth_migration_missing" });
      },
    });
    await expect(getPlatformGrowth({}, model)).rejects.toMatchObject({ status: 503, code: "growth_migration_missing" });
  });
});

// ─── The stream topic ───────────────────────────────────────────────────────

describe("the growth topic", () => {
  test("is a known topic gated by the growth action", () => {
    expect(PRIV_TOPIC.GROWTH).toBe("growth");
    expect(parsePrivTopic("growth")).toEqual({ kind: "growth", topic: "growth", runId: null });
    expect(TOPIC_ACTION.growth).toBe("view_platform_growth");
    expect(parsePrivTopic("growth:1")).toBeNull();
    expect(parsePrivTopic("signups")).toBeNull();
  });

  test("admin and root may see growth; a moderator may not", () => {
    expect(canDo({ tier: "admin" }, "view_platform_growth")).toBe(true);
    expect(canDo({ tier: "root" }, "view_platform_growth")).toBe(true);
    expect(canDo({ tier: "mod" }, "view_platform_growth")).toBe(false);
  });

  test("the watcher's revision moves when an account is created, and carries a time, not a who", async () => {
    stub.latest = { id: 40, created_at: "2026-06-17T22:22:47.732Z" };
    const before = await watcher.__test.pollGrowth();
    expect(before.topic).toBe("growth");
    expect(before.data).toEqual({ latestSignupAt: "2026-06-17T22:22:47.732Z" });
    expect(Object.keys(before.data)).toEqual(["latestSignupAt"]);

    const again = await watcher.__test.pollGrowth();
    expect(again.revision).toBe(before.revision);

    stub.latest = { id: 41, created_at: "2026-09-12T18:00:00.000Z" };
    const after = await watcher.__test.pollGrowth();
    expect(after.revision).not.toBe(before.revision);
    expect(after.data.latestSignupAt).toBe("2026-09-12T18:00:00.000Z");
  });
});
