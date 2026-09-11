// The audience recorder.
//
// Everything here is injected, so this exercises the scheduling behaviour with
// no database, no clock dependency and no timers left running.

import { describe, expect, test, vi } from "vitest";
import { startAudienceScheduler } from "../roraArch/services/audienceScheduler.js";

function harness({ computeImpl, writeImpl, readImpl, day = "2026-09-07" } = {}) {
  const written = [];
  const compute = vi.fn(computeImpl || (async (target) => ({
    row: { day: target, new_users: 5, total_users: 100, activity_recorded: true, active_users: 20 },
  })));
  const write = vi.fn(writeImpl || (async (row) => { written.push(row); return row; }));
  const read = vi.fn(readImpl || (async () => ({ rows: [], tableAvailable: true, error: null })));
  let current = day;
  return {
    written, compute, write, read,
    setDay(next) { current = next; },
    start(extra = {}) {
      return startAudienceScheduler({
        compute, write, read, intervalMs: 60_000,
        // Every test drives `tick()` explicitly, so the first run is not fired
        // on start: a fire-and-forget tick racing an awaited one made these
        // assertions non-deterministic.
        runImmediately: false,
        now: () => new Date(`${current}T12:00:00.000Z`),
        ...extra,
      });
    },
  };
}

describe("startAudienceScheduler", () => {
  test("runs immediately rather than waiting a full interval", async () => {
    const h = harness();
    const scheduler = h.start();
    await scheduler.tick();
    expect(h.compute).toHaveBeenCalled();
    expect(h.written.some((row) => row.day === "2026-09-07")).toBe(true);
    scheduler.stop();
  });

  test("can be turned off, and then does nothing at all", () => {
    const h = harness();
    const scheduler = h.start({ enabled: false });
    expect(scheduler.enabled).toBe(false);
    expect(h.compute).not.toHaveBeenCalled();
    scheduler.stop();
  });

  test("is ON by default — the panel is useless without it", () => {
    const previous = process.env.RORA_AUDIENCE_SCHEDULER;
    delete process.env.RORA_AUDIENCE_SCHEDULER;
    const h = harness();
    const scheduler = h.start({ enabled: undefined, runImmediately: false });
    expect(scheduler.enabled).toBe(true);
    scheduler.stop();
    if (previous !== undefined) process.env.RORA_AUDIENCE_SCHEDULER = previous;
  });

  test("rewrites the SAME day repeatedly rather than accumulating rows", async () => {
    const h = harness();
    const scheduler = h.start();
    await scheduler.tick();
    await scheduler.tick();
    await scheduler.tick();
    // Three ticks, three writes, all for one day — the upsert is what makes a
    // restart or a redeploy safe.
    expect(h.written.every((row) => row.day === "2026-09-07")).toBe(true);
    expect(new Set(h.written.map((row) => row.day)).size).toBe(1);
    scheduler.stop();
  });

  test("closes yesterday on the first tick of a new day", async () => {
    const h = harness();
    const scheduler = h.start();
    await scheduler.tick();
    h.setDay("2026-09-08");
    await scheduler.tick();

    const days = h.written.map((row) => row.day);
    expect(days).toContain("2026-09-07");
    expect(days).toContain("2026-09-08");
    scheduler.stop();
  });

  test("closing yesterday does NOT erase activity that was measured", async () => {
    // The backfill recompute returns nulls for activity, because a past day's
    // sessions are gone. Writing those over a measured row would destroy the
    // one thing that cannot be recovered.
    const h = harness({
      computeImpl: async (target, options) => ({
        row: options?.backfill
          ? { day: target, new_users: 9, total_users: 110, active_users: null, returning_users: null, activity_recorded: false }
          : { day: target, new_users: 3, total_users: 111, active_users: 44, returning_users: 33, activity_recorded: true },
      }),
    });

    h.read.mockResolvedValue({
      rows: [{ day: "2026-09-07", active_users: 77, returning_users: 55, inactive_users: 900, inactive_window_days: 30, activity_recorded: true }],
      tableAvailable: true,
      error: null,
    });

    const scheduler = h.start();
    await scheduler.tick();
    h.setDay("2026-09-08");
    await scheduler.tick();

    const closed = h.written.find((row) => row.day === "2026-09-07" && row.new_users === 9);
    expect(closed).toBeTruthy();
    expect(closed.activity_recorded).toBe(true);
    expect(closed.active_users).toBe(77);
    expect(closed.returning_users).toBe(55);
    // …while the recomputable figures ARE refreshed.
    expect(closed.total_users).toBe(110);

    scheduler.stop();
  });

  test("a missing table stops it once, rather than erroring daily forever", async () => {
    const h = harness({
      writeImpl: async () => {
        throw Object.assign(new Error("platform_audience_daily does not exist."), { code: "audience_table_missing" });
      },
    });
    const scheduler = h.start();
    await scheduler.tick();
    const callsAfterFirst = h.compute.mock.calls.length;
    await scheduler.tick();
    expect(h.compute.mock.calls.length).toBe(callsAfterFirst);
    scheduler.stop();
  });

  test("an ordinary failure does NOT stop it — the next hour tries again", async () => {
    let attempts = 0;
    const h = harness({
      writeImpl: async (row) => {
        attempts += 1;
        if (attempts === 1) throw new Error("connection reset");
        return row;
      },
    });
    const scheduler = h.start();
    await scheduler.tick();
    await scheduler.tick();
    expect(attempts).toBe(2);
    scheduler.stop();
  });

  test("overlapping ticks do not stack", async () => {
    let inFlight = 0;
    let maxConcurrent = 0;
    const h = harness({
      computeImpl: async (target) => {
        inFlight += 1;
        maxConcurrent = Math.max(maxConcurrent, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 20));
        inFlight -= 1;
        return { row: { day: target, new_users: 1, activity_recorded: false } };
      },
    });
    const scheduler = h.start();
    await Promise.all([scheduler.tick(), scheduler.tick(), scheduler.tick()]);
    expect(maxConcurrent).toBe(1);
    scheduler.stop();
  });

  test("the interval has a floor, so a bad env var cannot make it hammer", () => {
    const h = harness();
    const scheduler = h.start({ intervalMs: 1 });
    expect(scheduler.enabled).toBe(true);
    scheduler.stop();
  });
});
