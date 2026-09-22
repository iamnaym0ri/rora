// Track A / A2c, R4–R6 — the two signals and the five metrics.
//
// Every metric is driven from fixtures: an immature cohort, an owner who must
// not be counted as a member, a recipe migration inside the window, a Verse
// past the retention floor, a truncated read, and a missing store.

import { describe, expect, it, vi } from "vitest";

import {
  CONTENT_KIND, classifyPostPublication, isReaderScaffold, publicationRecordForMessage,
  publicationRecordForPost,
} from "../verseArch/health/publicationSignal.js";
import { METRIC, METRIC_REASON } from "../verseArch/health/healthMetricContract.js";
import { isQualified } from "../verseArch/health/healthEventReader.js";
import { makeVerseHealthService } from "../verseArch/health/verseHealthService.js";

const VERSE = 42;
const OWNER = 5;
const OPERATOR = 28;
const MEMBER_A = 11;
const MEMBER_B = 12;
const READER_INSTANCE = "inst-reader";
const HUB_INSTANCE = "inst-hub";
const NOW = Date.parse("2026-09-22T12:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;
const iso = (ms) => new Date(ms).toISOString();

function metricOf(health, name) {
  return health.metrics.find((row) => row.metric === name);
}

function service({
  joins = [], publications = [], instances = [{ id: READER_INSTANCE, recipe_key: "reader", status: "active" }],
  actionsByInstance = {}, signalStartedAt = "2026-09-01T00:00:00.000Z", truncated = false,
  openRequests = 0, signalsThrow = null,
} = {}) {
  const signals = {
    isSignalStoreMissing: (error) => error?.code === "42P01",
    listFirstJoins: async ({ to }) => {
      if (signalsThrow) throw signalsThrow;
      return joins.filter((row) => !to || row.first_joined_at < to);
    },
    listPublications: async ({ from, to }) => {
      if (signalsThrow) throw signalsThrow;
      return publications.filter((row) => row.published_at >= from && row.published_at < to);
    },
    firstPublicationRecordedAt: async () => signalStartedAt,
  };
  const readActions = async ({ recipeInstanceId, window }) => {
    const rows = actionsByInstance[recipeInstanceId] || [];
    const inWindow = rows.filter((row) => row.at >= window.startedAt && row.at < window.endedAt);
    const actionsByActor = new Map();
    for (const row of inWindow) {
      actionsByActor.set(row.userId, [...(actionsByActor.get(row.userId) || []), row.at]);
    }
    return {
      ok: true,
      actions: inWindow.length,
      actors: new Set(actionsByActor.keys()),
      actionsByActor,
      truncated,
    };
  };
  return makeVerseHealthService({
    signals,
    listInstances: async () => instances,
    readActions,
    now: () => NOW,
    log: { warn: () => {}, error: () => {} },
  });
}

const health = (svc, overrides = {}) => svc.verseHealth({
  verseId: VERSE,
  ownerUserId: OWNER,
  operatorUserIds: [OPERATOR],
  countOpenRequests: async () => 0,
  ...overrides,
});

describe("what counts as a qualified action", () => {
  const base = {
    event_name: "activity.request", outcome: "succeeded", actor_user_id: MEMBER_A,
    metadata: { method: "GET", status: 200 },
  };

  it("accepts a successful authenticated runtime request, including a read", () => {
    expect(isQualified(base)).toBe(true);
    expect(isQualified({ ...base, metadata: { method: "POST", status: 201 } })).toBe(true);
  });

  it("rejects failures, anonymous rows, other event names and transport chatter", () => {
    expect(isQualified({ ...base, outcome: "observed" })).toBe(false);   // 4xx
    expect(isQualified({ ...base, outcome: "degraded" })).toBe(false);   // 5xx
    expect(isQualified({ ...base, actor_user_id: null })).toBe(false);
    expect(isQualified({ ...base, event_name: "entity.snapshot" })).toBe(false);
    expect(isQualified({ ...base, metadata: { method: "OPTIONS" } })).toBe(false);
    expect(isQualified({ ...base, metadata: { method: "HEAD" } })).toBe(false);
  });
});

describe("what counts as a publication", () => {
  it("NEVER counts an A2a Reader scaffold container", () => {
    const scaffold = {
      metadata: { readerScaffold: true, reader: { kind: "work", publishedAt: "2026-09-01T00:00:00Z" } },
      visibility: "private",
    };
    expect(isReaderScaffold(scaffold.metadata)).toBe(true);
    expect(classifyPostPublication(scaffold)).toBeNull();
    // Even if a scaffold were somehow public, the marker still excludes it.
    expect(classifyPostPublication({ ...scaffold, visibility: "public" })).toBeNull();
  });

  it("does not count a private draft — row creation is not publication", () => {
    expect(classifyPostPublication({ metadata: { reader: { kind: "work" } }, visibility: "private" })).toBeNull();
  });

  it("counts a work the moment it is visible to somebody else", () => {
    expect(classifyPostPublication({ metadata: { reader: { kind: "work" } }, visibility: "public" }))
      .toBe(CONTENT_KIND.READER_WORK);
    expect(classifyPostPublication({ metadata: { reader: { kind: "work" } }, visibility: "followers" }))
      .toBe(CONTENT_KIND.READER_WORK);
    expect(classifyPostPublication({ metadata: { showcase: { kind: "work" } }, visibility: "public" }))
      .toBe(CONTENT_KIND.SHOWCASE_WORK);
    expect(classifyPostPublication({ metadata: {}, visibility: "public" })).toBeNull();
  });

  it("records a message as published when it is sent, under the short recipe key", () => {
    expect(publicationRecordForMessage({
      verseId: VERSE, messageId: "msg-1", userId: MEMBER_A, publishedAt: iso(NOW),
    })).toMatchObject({ recipeKey: "channel_hub", contentKind: CONTENT_KIND.CHANNEL_MESSAGE, contentId: "msg-1" });
    expect(publicationRecordForMessage({ verseId: VERSE, messageId: null, userId: MEMBER_A })).toBeNull();
  });

  it("reduces a dotted recipe key to the spelling events and publications share", () => {
    expect(publicationRecordForPost({
      verseId: VERSE, postId: 9, userId: MEMBER_A, visibility: "public",
      metadata: { reader: { kind: "work" } }, recipeKey: "editorial_journal.reader",
    })).toMatchObject({ recipeKey: "reader" });
  });
});

describe("weekly active members", () => {
  it("counts each member once, however often they acted", async () => {
    const svc = service({
      actionsByInstance: {
        [READER_INSTANCE]: [
          { userId: MEMBER_A, at: iso(NOW - 2 * DAY) },
          { userId: MEMBER_A, at: iso(NOW - 1 * DAY) },
          { userId: MEMBER_A, at: iso(NOW - 3 * DAY) },
          { userId: MEMBER_B, at: iso(NOW - 1 * DAY) },
        ],
      },
    });
    const row = metricOf(await health(svc), METRIC.WEEKLY_ACTIVE_MEMBERS);
    expect(row).toMatchObject({ state: "ok", value: 2 });
    expect(row.label).toBe("members observed active");
  });

  it("EXCLUDES the owner and the operator", async () => {
    const svc = service({
      actionsByInstance: {
        [READER_INSTANCE]: [
          { userId: OWNER, at: iso(NOW - DAY) },
          { userId: OPERATOR, at: iso(NOW - DAY) },
          { userId: MEMBER_A, at: iso(NOW - DAY) },
        ],
      },
    });
    expect(metricOf(await health(svc), METRIC.WEEKLY_ACTIVE_MEMBERS)).toMatchObject({ state: "ok", value: 1 });
  });

  it("ignores action outside the window", async () => {
    const svc = service({
      actionsByInstance: { [READER_INSTANCE]: [{ userId: MEMBER_A, at: iso(NOW - 30 * DAY) }] },
    });
    expect(metricOf(await health(svc), METRIC.WEEKLY_ACTIVE_MEMBERS)).toMatchObject({ state: "ok", value: 0 });
  });

  it("surfaces truncation instead of publishing a capped number as complete", async () => {
    const svc = service({
      truncated: true,
      actionsByInstance: { [READER_INSTANCE]: [{ userId: MEMBER_A, at: iso(NOW - DAY) }] },
    });
    const row = metricOf(await health(svc), METRIC.WEEKLY_ACTIVE_MEMBERS);
    expect(row.coverage).toMatchObject({ truncated: true, complete: false });
  });

  it("is unavailable, not zero, when the recipe cannot be resolved", async () => {
    const svc = service({ instances: [] });
    expect(metricOf(await health(svc), METRIC.WEEKLY_ACTIVE_MEMBERS)).toMatchObject({
      state: "unavailable", reason: METRIC_REASON.RECIPE_UNKNOWN,
    });
  });

  it("counts a member across a recipe migration inside the window, once", async () => {
    const svc = service({
      instances: [
        { id: READER_INSTANCE, recipe_key: "reader", status: "archived" },
        { id: HUB_INSTANCE, recipe_key: "channel_hub", status: "active" },
      ],
      actionsByInstance: {
        [READER_INSTANCE]: [{ userId: MEMBER_A, at: iso(NOW - 5 * DAY) }],
        [HUB_INSTANCE]: [{ userId: MEMBER_A, at: iso(NOW - DAY) }],
      },
    });
    const result = await health(svc);
    expect(metricOf(result, METRIC.WEEKLY_ACTIVE_MEMBERS)).toMatchObject({ state: "ok", value: 1 });
    // Both generations are reported, with real identifiers.
    expect(result.recipes.map((r) => r.recipeInstanceId).sort()).toEqual([HUB_INSTANCE, READER_INSTANCE].sort());
    expect(metricOf(result, METRIC.WEEKLY_ACTIVE_MEMBERS).detail.byInstance).toHaveLength(2);
  });
});

describe("7-day return", () => {
  it("is NOT_APPLICABLE, never zero, while no cohort is old enough", async () => {
    const svc = service({ joins: [{ user_id: MEMBER_A, first_joined_at: iso(NOW - 2 * DAY) }] });
    const row = metricOf(await health(svc), METRIC.SEVEN_DAY_RETURN);
    expect(row.state).toBe("not_applicable");
    expect(row.reason).toBe(METRIC_REASON.COHORT_IMMATURE);
    expect(row.value).toBeUndefined();
  });

  it("counts a member who came back on a LATER DAY, not the join day itself", async () => {
    const joinedAt = NOW - 20 * DAY;
    const svc = service({
      joins: [
        { user_id: MEMBER_A, first_joined_at: iso(joinedAt) },
        { user_id: MEMBER_B, first_joined_at: iso(joinedAt) },
      ],
      actionsByInstance: {
        [READER_INSTANCE]: [
          // A returned the next day; B only acted on the join day.
          { userId: MEMBER_A, at: iso(joinedAt + 2 * 60 * 60 * 1000) },
          { userId: MEMBER_A, at: iso(joinedAt + 2 * DAY) },
          { userId: MEMBER_B, at: iso(joinedAt + 60 * 60 * 1000) },
        ],
      },
    });
    const row = metricOf(await health(svc), METRIC.SEVEN_DAY_RETURN);
    expect(row).toMatchObject({ state: "ok", value: 0.5 });
    expect(row.detail).toMatchObject({ cohortSize: 2, returned: 1 });
  });

  it("excludes the owner from the cohort", async () => {
    const joinedAt = NOW - 20 * DAY;
    const svc = service({ joins: [{ user_id: OWNER, first_joined_at: iso(joinedAt) }] });
    expect(metricOf(await health(svc), METRIC.SEVEN_DAY_RETURN).state).toBe("not_applicable");
  });

  it("is unavailable when the signal store is not deployed", async () => {
    const svc = service({ signalsThrow: Object.assign(new Error("missing"), { code: "42P01" }) });
    expect(metricOf(await health(svc), METRIC.SEVEN_DAY_RETURN)).toMatchObject({
      state: "unavailable", reason: METRIC_REASON.BACKEND_MISSING,
    });
  });
});

describe("publications per week", () => {
  it("reports per recipe and never sums across kinds", async () => {
    const svc = service({
      instances: [
        { id: READER_INSTANCE, recipe_key: "reader", status: "archived" },
        { id: HUB_INSTANCE, recipe_key: "channel_hub", status: "active" },
      ],
      publications: [
        { recipe_key: "reader", recipe_instance_id: READER_INSTANCE, content_kind: "reader_work", published_at: iso(NOW - DAY) },
        { recipe_key: "reader", recipe_instance_id: READER_INSTANCE, content_kind: "reader_work", published_at: iso(NOW - 2 * DAY) },
        { recipe_key: "channel_hub", recipe_instance_id: HUB_INSTANCE, content_kind: "channel_message", published_at: iso(NOW - DAY) },
      ],
    });
    const row = metricOf(await health(svc), METRIC.PUBLICATIONS_PER_WEEK);
    expect(row.state).toBe("ok");
    // No scalar: a work plus a message is not three of anything.
    expect(row.value).toBeUndefined();
    const reader = row.breakdown.find((b) => b.contentKind === "reader_work");
    const hub = row.breakdown.find((b) => b.contentKind === "channel_message");
    expect(reader).toMatchObject({ count: 2, label: "works published", recipeInstanceId: READER_INSTANCE });
    expect(hub).toMatchObject({ count: 1, label: "messages sent", recipeInstanceId: HUB_INSTANCE });
  });

  it("reports an observed zero for a recipe that published nothing", async () => {
    const svc = service({ publications: [] });
    const row = metricOf(await health(svc), METRIC.PUBLICATIONS_PER_WEEK);
    expect(row.breakdown).toEqual([
      expect.objectContaining({ recipeKey: "reader", count: 0, label: "works published" }),
    ]);
  });

  it("discloses that the signal started mid-window rather than reporting a low number", async () => {
    const svc = service({ publications: [], signalStartedAt: iso(NOW - 2 * DAY) });
    const row = metricOf(await health(svc), METRIC.PUBLICATIONS_PER_WEEK);
    expect(row.coverage).toMatchObject({ complete: false, signalCoversWindow: false });
  });
});

describe("owner last active", () => {
  it("reports the most recent owner action as a timestamp", async () => {
    const svc = service({
      actionsByInstance: {
        [READER_INSTANCE]: [
          { userId: OWNER, at: iso(NOW - 40 * DAY) },
          { userId: OWNER, at: iso(NOW - 3 * DAY) },
        ],
      },
    });
    const row = metricOf(await health(svc), METRIC.OWNER_LAST_ACTIVE);
    expect(row).toMatchObject({ state: "ok", at: iso(NOW - 3 * DAY) });
  });

  it('answers "unavailable", never "never", past the retention floor', async () => {
    const svc = service({
      actionsByInstance: { [READER_INSTANCE]: [{ userId: OWNER, at: iso(NOW - 200 * DAY) }] },
    });
    const row = metricOf(await health(svc), METRIC.OWNER_LAST_ACTIVE);
    expect(row).toMatchObject({ state: "unavailable", reason: METRIC_REASON.BEYOND_RETENTION });
    expect(row.at).toBeUndefined();
    expect(row.coverage.notes.join(" ")).toContain("not \"never\"");
  });
});

describe("open requests", () => {
  it("reports the count of Verse-linked feedback still open", async () => {
    const svc = service();
    const row = metricOf(await health(svc, { countOpenRequests: async () => 3 }), METRIC.OPEN_REQUESTS);
    expect(row).toMatchObject({ state: "ok", value: 3 });
  });

  it("is unavailable when the count cannot be read", async () => {
    const svc = service();
    const row = metricOf(
      await health(svc, { countOpenRequests: async () => { throw new Error("down"); } }),
      METRIC.OPEN_REQUESTS,
    );
    expect(row).toMatchObject({ state: "unavailable", reason: METRIC_REASON.READ_FAILED });
  });
});

describe("the whole payload", () => {
  it("carries asOf, window bounds and a definition version on every metric", async () => {
    const result = await health(service());
    expect(result.asOf).toBe(iso(NOW));
    expect(result.window).toMatchObject({ days: 7, endedAt: iso(NOW) });
    expect(result.metrics).toHaveLength(5);
    for (const row of result.metrics) {
      expect(row.definitionVersion).toBe("a2c.1");
      expect(row.coverage).toBeDefined();
      if (row.state !== "ok") expect(row.reason).toBeDefined();
    }
  });

  it("NEVER touches the telemetry service, whose read writes", async () => {
    const { readFileSync } = await import("node:fs");
    // Comments are stripped first: this asserts what the code DOES, not what
    // its prose says. The header deliberately names the thing it avoids.
    const code = [
      "verseArch/health/verseHealthService.js",
      "verseArch/health/healthEventReader.js",
    ]
      .map((file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8"))
      .join("\n")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "");

    // It may import the MODEL (whose listed reads are pure) but never the
    // service, whose `read()` inserts events and upserts rollups.
    expect(code).not.toMatch(/import[^;]*operationalTelemetryService/);
    expect(code).not.toMatch(/refreshCurrentMetrics\s*\(/);
    expect(code).not.toMatch(/\bpruneNow\s*\(/);
    expect(code).not.toMatch(/operational-telemetry/);
    // The writing model functions are equally out of bounds.
    for (const writer of ["insertOperationalEvent", "upsertOperationalRollup", "pruneOperationalRetention"]) {
      expect(code).not.toContain(writer);
    }
    expect(code).toContain("listOperationalEvents");
  });
});
