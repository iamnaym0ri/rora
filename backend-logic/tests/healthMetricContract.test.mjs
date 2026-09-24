// Track A / A2c, R5 — the metric definitions themselves: windows, coverage,
// and the rule that only `ok` ever carries a value.

import { describe, expect, it } from "vitest";

import {
  METRIC, METRIC_DEFINITION_VERSION, METRIC_LABEL, METRIC_REASON, RAW_EVENT_RETENTION_DAYS,
  coverage, metric, metricNotApplicable, metricOk, metricUnavailable, publicationKindFor,
  shortRecipeKey, timestampOk, trailingWindow, unavailableHealth, withinRetention,
} from "../verseArch/health/healthMetricContract.js";

const NOW = Date.parse("2026-09-22T12:00:00.000Z");

describe("the window", () => {
  it("is a trailing 7 days, reported as absolute bounds", () => {
    expect(trailingWindow(NOW)).toEqual({
      days: 7,
      startedAt: "2026-09-15T12:00:00.000Z",
      endedAt: "2026-09-22T12:00:00.000Z",
    });
  });

  it("accepts a Date as readily as a number", () => {
    expect(trailingWindow(new Date(NOW)).startedAt).toBe("2026-09-15T12:00:00.000Z");
  });
});

describe("only ok carries a value", () => {
  it("publishes a number only in the ok state", () => {
    const ok = metric(METRIC.WEEKLY_ACTIVE_MEMBERS, metricOk(4), { window: trailingWindow(NOW) });
    expect(ok).toMatchObject({ state: "ok", value: 4, definitionVersion: METRIC_DEFINITION_VERSION });

    const down = metric(METRIC.WEEKLY_ACTIVE_MEMBERS, metricUnavailable(METRIC_REASON.READ_FAILED));
    expect(down.state).toBe("unavailable");
    expect(down.value).toBeUndefined();
    expect(down.reason).toBe("read_failed");

    const immature = metric(METRIC.SEVEN_DAY_RETURN, metricNotApplicable(METRIC_REASON.COHORT_IMMATURE));
    expect(immature.state).toBe("not_applicable");
    expect(immature.value).toBeUndefined();
    expect(immature.reason).toBe("cohort_not_old_enough");
  });

  it("carries its definition version, window and coverage on every envelope", () => {
    const envelope = metric(METRIC.OPEN_REQUESTS, metricOk(2), {
      window: trailingWindow(NOW),
      coverage: coverage({ truncated: false }),
    });
    expect(envelope.definitionVersion).toBe(METRIC_DEFINITION_VERSION);
    expect(envelope.window.startedAt).toBe("2026-09-15T12:00:00.000Z");
    expect(envelope.coverage.complete).toBe(true);
  });
});

describe("labels say what was actually counted", () => {
  it("calls weekly actives 'members observed active', not 'active members'", () => {
    expect(METRIC_LABEL[METRIC.WEEKLY_ACTIVE_MEMBERS]).toBe("members observed active");
  });

  it("never calls a Channel Hub message a post", () => {
    expect(publicationKindFor("channel_hub")).toEqual({ kind: "channel_message", label: "messages sent" });
    expect(publicationKindFor("reader").label).toBe("works published");
    expect(publicationKindFor("showcase_wall").label).toBe("works posted");
  });

  it("answers the same for both spellings of a recipe, short and dotted", () => {
    // Events and instance rows carry `reader`; the registry carries
    // `editorial_journal.reader`. Neither spelling may return null.
    for (const [dotted, short] of [
      ["editorial_journal.reader", "reader"],
      ["gallery_showcase.showcase_wall", "showcase_wall"],
      ["chat_community.channel_hub", "channel_hub"],
    ]) {
      expect(shortRecipeKey(dotted)).toBe(short);
      expect(publicationKindFor(dotted)).toEqual(publicationKindFor(short));
    }
    expect(publicationKindFor("something.else")).toBeNull();
    expect(publicationKindFor(null)).toBeNull();
    expect(shortRecipeKey("  READER ")).toBe("reader");
  });
});

describe("coverage", () => {
  it("is complete only when nothing was truncated and the signal covers the window", () => {
    const window = trailingWindow(NOW);
    expect(coverage({ truncated: false, signalStartedAt: "2026-09-01T00:00:00Z", windowStartedAt: window.startedAt }))
      .toMatchObject({ complete: true, signalCoversWindow: true });

    // The signal started mid-window: the number is a floor, and says so.
    expect(coverage({ truncated: false, signalStartedAt: "2026-09-18T00:00:00Z", windowStartedAt: window.startedAt }))
      .toMatchObject({ complete: false, signalCoversWindow: false });

    expect(coverage({ truncated: true }).complete).toBe(false);
  });

  it("keeps its notes, so a caveat travels with the number", () => {
    const cov = coverage({ notes: ["route coverage is incomplete"] });
    expect(cov.notes).toEqual(["route coverage is incomplete"]);
  });
});

describe("the retention floor", () => {
  it("treats anything older than 90 days as unknowable, not as never", () => {
    expect(RAW_EVENT_RETENTION_DAYS).toBe(90);
    expect(withinRetention("2026-09-20T00:00:00Z", NOW)).toBe(true);
    expect(withinRetention("2026-05-01T00:00:00Z", NOW)).toBe(false);
    expect(withinRetention(null, NOW)).toBe(false);
    expect(withinRetention("not a date", NOW)).toBe(false);
  });

  it("gives a timestamp answer only in ok", () => {
    expect(timestampOk("2026-09-21T00:00:00Z")).toEqual({ state: "ok", at: "2026-09-21T00:00:00Z" });
    expect(metricUnavailable(METRIC_REASON.BEYOND_RETENTION)).toEqual({
      state: "unavailable", reason: "beyond_retention_floor",
    });
  });
});

describe("a whole Verse that could not be read (A4R, R4)", () => {
  it("answers in the same shape as a successful read, with every metric unavailable", () => {
    const health = unavailableHealth(101, METRIC_REASON.VERSE_READ_FAILED, NOW);
    expect(health.verseId).toBe(101);
    expect(health.asOf).toBe("2026-09-22T12:00:00.000Z");
    expect(health.definitionVersion).toBe(METRIC_DEFINITION_VERSION);
    expect(health.window).toEqual(trailingWindow(NOW));
    // Nothing could be read, including which recipes were running.
    expect(health.recipes).toEqual([]);
    expect(health.metrics.map((m) => m.metric).sort()).toEqual(Object.values(METRIC).sort());
  });

  it("carries no value in any of its three spellings", () => {
    for (const envelope of unavailableHealth(101, METRIC_REASON.VERSE_ROW_MISSING, NOW).metrics) {
      expect(envelope.state).toBe("unavailable");
      expect(envelope.reason).toBe("verse_row_missing");
      expect(envelope.value).toBeUndefined();
      expect(envelope.breakdown).toBeUndefined();
      expect(envelope.at).toBeUndefined();
      // And it says outright that nothing here was measured, rather than
      // claiming complete coverage of a Verse it never read.
      expect(envelope.coverage.complete).toBe(false);
      expect(envelope.coverage.notes.join(" ")).toMatch(/nothing here is a measurement/);
    }
  });

  it("defaults to a read failure rather than to a reason it cannot know", () => {
    expect(unavailableHealth(101, undefined, NOW).metrics[0].reason).toBe("verse_read_failed");
    expect(METRIC_REASON.VERSE_READ_FAILED).toBe("verse_read_failed");
    expect(METRIC_REASON.VERSE_ROW_MISSING).toBe("verse_row_missing");
  });
});
