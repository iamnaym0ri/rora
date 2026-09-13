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
const { getPlatformGrowth } = await import("../roraArch/services/platformGrowthService.js");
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
      { day: "2026-09-10", new_users: 2, total_users: 42 },
      { day: "2026-09-12", new_users: 1, total_users: 43 },
    ];
    const series = contract.fillGrowthSeries(rows, ["2026-09-10", "2026-09-11", "2026-09-12"]);
    expect(series).toEqual([
      { day: "2026-09-10", recorded: true, newUsers: 2, totalUsers: 42 },
      { day: "2026-09-11", recorded: true, newUsers: 0, totalUsers: 42 },
      { day: "2026-09-12", recorded: true, newUsers: 1, totalUsers: 43 },
    ]);
    expect(contract.describeGrowthSeries(series)).toEqual({ days: 3, newInRange: 3, totalAtStart: 42, totalAtEnd: 43 });
  });

  test("an empty series describes itself as unknown, not as zero", () => {
    expect(contract.describeGrowthSeries([])).toEqual({ days: 0, newInRange: null, totalAtStart: null, totalAtEnd: null });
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
      return [{ day: to, new_users: 1, total_users: 40 }];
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
    ...overrides,
  };
  return { model, calls };
}

describe("getPlatformGrowth", () => {
  test("defaults to the last thirty days ending today and takes all three reads", async () => {
    const { model, calls } = fakeModel();
    const payload = await getPlatformGrowth({}, model);
    expect(payload.range.days).toBe(30);
    expect(payload.range.to).toBe(contract.dayKey(new Date()));
    expect(calls.map((c) => c[0]).sort()).toEqual(["recent", "series", "summary"]);
    expect(calls.find((c) => c[0] === "recent")[1]).toBe(contract.RECENT_SIGNUPS_LIMIT);
  });

  test("derives the deltas, and says null where the previous period was empty", async () => {
    const { model } = fakeModel();
    const payload = await getPlatformGrowth({ from: "2026-09-06", to: "2026-09-12" }, model);
    expect(payload.summary).toMatchObject({ totalAccounts: 40, newToday: 1, new7d: 3, prev7d: 2, new30d: 5, prev30d: 0, pendingDeletion: 0 });
    expect(payload.summary.change7d).toBeCloseTo(0.5);
    expect(payload.summary.change30d).toBeNull();
    expect(payload.active).toMatchObject({ online15m: 2, active24h: 2, active7d: 3, active30d: 3, withSession: 3, liveSessions: 85, windowDays: 30 });
    expect(payload.channels[0]).toEqual({ key: "password", label: "Email & password", value: 29 });
    expect(payload.recent).toEqual([{ id: 40, username: "newest", createdAt: "2026-09-12T17:59:00.000Z", channel: "unknown" }]);
    expect(payload.series).toHaveLength(7);
    expect(payload.series.at(-1)).toEqual({ day: "2026-09-12", recorded: true, newUsers: 1, totalUsers: 40 });
    expect(payload.availability.computedOnRead).toBe(true);
    expect(payload.availability.liveTopic).toBe("growth");
  });

  test("an unknown summary figure stays unavailable rather than becoming 0", async () => {
    const { model } = fakeModel({ async readGrowthSummary() { return { accounts: { total: 40 }, active: {} }; } });
    const payload = await getPlatformGrowth({}, model);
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
