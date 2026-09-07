// The audience metric definitions.
//
// These are the tests that matter for this feature, because the whole risk in
// a growth chart is not that it fails — it is that it renders a confident
// number nobody measured. Most of what follows asserts that a missing figure
// stays missing.

import { describe, expect, test, vi } from "vitest";
import {
  AGE_BANDS,
  DEFAULT_INACTIVE_AFTER_DAYS,
  MAX_RANGE_DAYS,
  SESSION_WINDOW_DAYS,
  ageBandFor,
  ageFromBirthDate,
  dayKey,
  dayRange,
  describeSeries,
  fillSeries,
  summariseAges,
  summariseRange,
} from "../roraArch/contracts/audienceMetrics.js";

const AT = new Date("2026-09-07T12:00:00.000Z");

describe("day keys and ranges", () => {
  test("a day key is the UTC calendar day", () => {
    expect(dayKey("2026-09-07T23:59:59.000Z")).toBe("2026-09-07");
    expect(dayKey(new Date("2026-01-01T00:00:00.000Z"))).toBe("2026-01-01");
  });

  test("an unreadable date is null, not today", () => {
    expect(dayKey("last tuesday")).toBeNull();
    expect(dayKey(null)).toBeNull();
  });

  test("a range is inclusive at both ends", () => {
    expect(dayRange("2026-09-05", "2026-09-07")).toEqual(["2026-09-05", "2026-09-06", "2026-09-07"]);
  });

  test("a range crosses a month and a year boundary correctly", () => {
    expect(dayRange("2026-12-30", "2027-01-02"))
      .toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  test("an inverted range is empty rather than reversed", () => {
    expect(dayRange("2026-09-07", "2026-09-01")).toEqual([]);
  });

  test("a single day is one day", () => {
    expect(dayRange("2026-09-07", "2026-09-07")).toEqual(["2026-09-07"]);
  });
});

describe("age", () => {
  test("a birthday that has not come round yet this year is a year younger", () => {
    // Born 1990-12-31, measured on 2026-09-07: 35, not 36.
    expect(ageFromBirthDate("1990-12-31", AT)).toBe(35);
    expect(ageFromBirthDate("1990-01-01", AT)).toBe(36);
  });

  test("a birthday today counts", () => {
    expect(ageFromBirthDate("2000-09-07", AT)).toBe(26);
  });

  test("a malformed or impossible birthday is null, not zero", () => {
    // Zero would drag an average toward an age nobody is.
    expect(ageFromBirthDate("not-a-date", AT)).toBeNull();
    expect(ageFromBirthDate("", AT)).toBeNull();
    expect(ageFromBirthDate(null, AT)).toBeNull();
    expect(ageFromBirthDate("2030-01-01", AT)).toBeNull();   // future
    expect(ageFromBirthDate("1800-01-01", AT)).toBeNull();   // beyond plausible
  });

  test("bands cover every plausible age with no gap and no overlap", () => {
    for (let age = 16; age <= 120; age += 1) {
      expect(ageBandFor(age), `age ${age}`).not.toBeNull();
    }
    for (const band of AGE_BANDS) {
      const others = AGE_BANDS.filter((other) => other.id !== band.id);
      for (const other of others) {
        const overlaps = band.min <= other.max && other.min <= band.max;
        expect(overlaps, `${band.id} overlaps ${other.id}`).toBe(false);
      }
    }
  });
});

describe("summariseAges", () => {
  test("reports the mean, the median and the band histogram", () => {
    const result = summariseAges(["2000-01-01", "1990-01-01", "1980-01-01"], { asOf: AT, totalAccounts: 3 });
    expect(result.averageAge).toBe(Number(((26 + 36 + 46) / 3).toFixed(1)));
    expect(result.medianAge).toBe(36);
    expect(result.bands["25_34"]).toBe(1);
    expect(result.bands["35_44"]).toBe(1);
    expect(result.bands["45_54"]).toBe(1);
  });

  test("COVERAGE is reported against the whole account base, not the sample", () => {
    // This is the finding that matters: an average age over 12% of accounts is
    // a real number about 12% of accounts.
    const result = summariseAges(["2000-01-01"], { asOf: AT, totalAccounts: 100 });
    expect(result.withBirthDate).toBe(1);
    expect(result.totalAccounts).toBe(100);
    expect(result.coverage).toBe(0.01);
  });

  test("no usable birthday gives a NULL average, never 0", () => {
    const result = summariseAges([], { asOf: AT, totalAccounts: 40 });
    expect(result.averageAge).toBeNull();
    expect(result.medianAge).toBeNull();
    expect(result.coverage).toBe(0);
  });

  test("unusable rows are counted, not silently dropped", () => {
    const result = summariseAges(["2000-01-01", "garbage", null], { asOf: AT, totalAccounts: 3 });
    expect(result.withBirthDate).toBe(1);
    expect(result.unusableBirthDates).toBe(2);
  });

  test("an even sample takes the midpoint of the two middle ages", () => {
    const result = summariseAges(["2000-01-01", "1990-01-01"], { asOf: AT, totalAccounts: 2 });
    expect(result.medianAge).toBe(31);
  });
});

describe("fillSeries", () => {
  const days = ["2026-09-05", "2026-09-06", "2026-09-07"];

  test("a day nobody recorded is MISSING, not zero", () => {
    // A day the job did not run is not a day with no signups. Drawing it at
    // zero puts a trough in a growth chart that describes an outage.
    const series = fillSeries([{ day: "2026-09-05", new_users: 4, total_users: 100, activity_recorded: false }], days);
    expect(series[0]).toMatchObject({ day: "2026-09-05", recorded: true, newUsers: 4 });
    expect(series[1]).toMatchObject({ day: "2026-09-06", recorded: false, newUsers: null, totalUsers: null });
    expect(series[2].recorded).toBe(false);
  });

  test("a recorded day with unmeasured activity keeps its signups and nulls the rest", () => {
    const series = fillSeries([
      { day: "2026-09-05", new_users: 4, total_users: 100, active_users: null, activity_recorded: false },
    ], days);
    expect(series[0].newUsers).toBe(4);
    expect(series[0].activeUsers).toBeNull();
    expect(series[0].activityRecorded).toBe(false);
  });

  test("both column spellings are read, so the job and the API agree", () => {
    const snake = fillSeries([{ day: "2026-09-05", new_users: 7, activity_recorded: true, active_users: 3 }], days);
    const camel = fillSeries([{ day: "2026-09-05", newUsers: 7, activityRecorded: true, activeUsers: 3 }], days);
    expect(snake[0].newUsers).toBe(camel[0].newUsers);
    expect(snake[0].activityRecorded).toBe(camel[0].activityRecorded);
  });

  test("every requested day appears exactly once, in order", () => {
    const series = fillSeries([{ day: "2026-09-07", new_users: 1 }], days);
    expect(series.map((entry) => entry.day)).toEqual(days);
  });
});

describe("describeSeries", () => {
  test("counts recorded, missing and activity days apart", () => {
    const series = fillSeries([
      { day: "2026-09-05", new_users: 1, activity_recorded: false },
      { day: "2026-09-07", new_users: 2, active_users: 5, activity_recorded: true },
    ], ["2026-09-05", "2026-09-06", "2026-09-07"]);
    const described = describeSeries(series);
    expect(described).toMatchObject({ days: 3, recordedDays: 2, missingDays: 1, daysWithActivity: 1 });
    expect(described.activityAvailable).toBe(true);
    expect(described.complete).toBe(false);
  });

  test("a series with no activity days says activity is unavailable", () => {
    // Without this the screen would draw a flat zero line for returning users
    // and an operator would read it as nobody coming back.
    const series = fillSeries([{ day: "2026-09-05", new_users: 1, activity_recorded: false }], ["2026-09-05"]);
    expect(describeSeries(series).activityAvailable).toBe(false);
  });
});

describe("summariseRange", () => {
  const days = ["2026-09-05", "2026-09-06", "2026-09-07"];

  test("sums signups over recorded days and says how many it counted", () => {
    const series = fillSeries([
      { day: "2026-09-05", new_users: 4, total_users: 100 },
      { day: "2026-09-07", new_users: 6, total_users: 110 },
    ], days);
    const summary = summariseRange(series);
    expect(summary.newUsers).toBe(10);
    expect(summary.newUsersDaysCounted).toBe(2);
  });

  test("a missing day is skipped, not counted as zero", () => {
    const series = fillSeries([{ day: "2026-09-07", new_users: 6, total_users: 110 }], days);
    expect(summariseRange(series).newUsers).toBe(6);
    expect(summariseRange(series).newUsersDaysCounted).toBe(1);
  });

  test("growth needs BOTH ends known", () => {
    const oneEnd = fillSeries([{ day: "2026-09-07", total_users: 110 }], days);
    expect(summariseRange(oneEnd).growth).toBeNull();

    const bothEnds = fillSeries([
      { day: "2026-09-05", total_users: 100 },
      { day: "2026-09-07", total_users: 110 },
    ], days);
    expect(summariseRange(bothEnds).growth).toBe(10);
  });

  test("the total is the LATEST known one, and says which day it is from", () => {
    const series = fillSeries([
      { day: "2026-09-05", total_users: 100 },
      { day: "2026-09-06", total_users: 105 },
    ], days);
    const summary = summariseRange(series);
    expect(summary.totalUsers).toBe(105);
    expect(summary.totalUsersAsOf).toBe("2026-09-06");
  });

  test("activity figures come from the latest day that MEASURED them", () => {
    const series = fillSeries([
      { day: "2026-09-05", active_users: 40, returning_users: 30, activity_recorded: true },
      { day: "2026-09-07", new_users: 2, activity_recorded: false },
    ], days);
    const summary = summariseRange(series);
    expect(summary.activeUsers).toBe(40);
    expect(summary.activityAsOf).toBe("2026-09-05");
  });

  test("with no measured activity at all, every activity figure is null", () => {
    const series = fillSeries([{ day: "2026-09-07", new_users: 2, total_users: 9 }], days);
    const summary = summariseRange(series);
    expect(summary.activeUsers).toBeNull();
    expect(summary.returningUsers).toBeNull();
    expect(summary.inactiveUsers).toBeNull();
    expect(summary.activityAsOf).toBeNull();
    // …while the figures that ARE derivable still come through.
    expect(summary.totalUsers).toBe(9);
  });
});

describe("declared limits", () => {
  test("the inactivity default does not exceed what the session window can vouch for", () => {
    // Claiming "inactive for 60 days" from a store that forgets after 30 would
    // count every 31-to-60-day absence as certainty it does not have.
    expect(DEFAULT_INACTIVE_AFTER_DAYS).toBeLessThanOrEqual(SESSION_WINDOW_DAYS);
  });

  test("a range is bounded", () => {
    expect(MAX_RANGE_DAYS).toBe(365);
    expect(dayRange("2020-01-01", "2026-09-07").length).toBeLessThanOrEqual(MAX_RANGE_DAYS + 2);
  });
});

// ─── The preserving write ───────────────────────────────────────────────────
//
// The single most destructive thing this feature could do is overwrite a day's
// measured activity with a backfill's nulls. Sessions are gone after 30 days,
// so that figure cannot be recomputed — unlike signups, totals and ages, which
// can be rebuilt at any time.

describe("upsertDailyPreservingActivity", () => {
  const load = async () => (await import("../roraArch/models/audienceDailyModel.js")).upsertDailyPreservingActivity;
  const capture = () => { const writes = []; return { writes, write: async (row) => { writes.push(row); return row; } }; };

  test("a row that measured activity is written as-is", async () => {
    const preserve = await load();
    const { writes, write } = capture();
    await preserve(
      { day: "2026-09-07", new_users: 3, active_users: 44, activity_recorded: true },
      { write, read: async () => { throw new Error("must not read when activity was measured"); } },
    );
    expect(writes[0].active_users).toBe(44);
    expect(writes[0].activity_recorded).toBe(true);
  });

  test("a backfill over a day with NO measured activity writes its nulls", async () => {
    const preserve = await load();
    const { writes, write } = capture();
    await preserve(
      { day: "2026-09-07", new_users: 9, total_users: 110, active_users: null, activity_recorded: false },
      { write, read: async () => ({ rows: [{ day: "2026-09-07", activity_recorded: false, active_users: null }] }) },
    );
    expect(writes[0].activity_recorded).toBe(false);
    expect(writes[0].active_users).toBeNull();
  });

  test("a backfill over MEASURED activity keeps the activity and refreshes the rest", async () => {
    const preserve = await load();
    const { writes, write } = capture();
    await preserve(
      { day: "2026-09-07", new_users: 9, total_users: 110, active_users: null, returning_users: null, inactive_users: null, activity_recorded: false },
      { write, read: async () => ({ rows: [{
        day: "2026-09-07", activity_recorded: true,
        active_users: 77, returning_users: 55, inactive_users: 900, inactive_window_days: 30,
      }] }) },
    );
    const written = writes[0];
    // The unrecoverable figures survive…
    expect(written.active_users).toBe(77);
    expect(written.returning_users).toBe(55);
    expect(written.inactive_users).toBe(900);
    expect(written.inactive_window_days).toBe(30);
    expect(written.activity_recorded).toBe(true);
    // …and the recomputable ones are refreshed.
    expect(written.new_users).toBe(9);
    expect(written.total_users).toBe(110);
  });

  test("an unreadable existing row does not silently claim activity", async () => {
    const preserve = await load();
    const { writes, write } = capture();
    await preserve(
      { day: "2026-09-07", new_users: 9, activity_recorded: false },
      { write, read: async () => ({ rows: [] }) },
    );
    expect(writes[0].activity_recorded).toBe(false);
  });
});
