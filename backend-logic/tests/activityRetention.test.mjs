// REFINEMENT #2956: activity retention prunes rows past each table's window, keeps newer rows, fails loudly, and is
// scheduled inside the API (the Railway cron it was written for never existed; the weekly tripwire pass never fired).
import fs from "node:fs";
import { describe, expect, test, vi } from "vitest";
import { createMemoryTables } from "./helpers/memoryTables.mjs";
import { ACTIVITY_RETENTION_TABLES, ACTIVITY_RETENTION_FIRST_RUN_MS, ACTIVITY_RETENTION_INTERVAL_MS, RETAIN_UNTIL_PASSES, pruneActivityRetention }
  from "../roraArch/services/activityRetention.js";
import { retentionJobsCollector } from "../observerArch/collectors/closureCollector.js";

const NOW = Date.parse("2026-12-04T03:00:00.000Z");
const DAY = 24 * 3600_000;
const ago = (days) => new Date(NOW - days * DAY).toISOString();
const quietLog = () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn() });

function seed() {
  return {
    friend_activity_events: [{ id: 1, created_at: ago(15) }, { id: 2, created_at: ago(14.01) }, { id: 3, created_at: ago(13.99) }, { id: 4, created_at: ago(1) }],
    user_verse_activity_events: [{ id: 11, created_at: ago(260) }, { id: 12, created_at: ago(20) }, { id: 13, created_at: ago(13) }],
    connector_activity: [{ id: 21, created_at: ago(31) }, { id: 22, created_at: ago(29) }],
    verse_classification_tripwire: [{ id: "a", timestamp: ago(180) }, { id: "b", timestamp: ago(59) }],
    verse_taste_update_tripwire: [{ id: "c", timestamp: ago(61) }],
    verse_feed_score_tripwire: [],
    verse_tracker_tripwire: [{ id: "d", timestamp: ago(93) }, { id: "e", timestamp: ago(2) }],
    verse_explore_engagement_tripwire: [],
    // #2956: their own retain_until (cutoff = now).
    platform_process_runs: [{ run_id: "old", retain_until: ago(1) }, { run_id: "new", retain_until: ago(-29) }],
    platform_probe_observations: [{ probe_key: "old", retain_until: ago(0.5) }, { probe_key: "new", retain_until: ago(-89) }],
  };
}

describe("activity retention", () => {
  test("the windows are the ones the code stated: 14, 14, 30 and 60 days for the five tripwires", () => {
    expect(ACTIVITY_RETENTION_TABLES.map(({ table, column, days }) => `${table}.${column}:${days}`)).toEqual([
      "friend_activity_events.created_at:14", "user_verse_activity_events.created_at:14", "connector_activity.created_at:30",
      "verse_classification_tripwire.timestamp:60", "verse_taste_update_tripwire.timestamp:60", "verse_feed_score_tripwire.timestamp:60",
      "verse_tracker_tripwire.timestamp:60", "verse_explore_engagement_tripwire.timestamp:60",
    ]);
  });

  test("rows past the window are pruned and newer rows are kept, in batches, with one log line per run", async () => {
    const memory = createMemoryTables(seed());
    const log = quietLog();
    const out = await pruneActivityRetention({ db: memory.client, now: NOW, batchSize: 1, log });
    const ids = (name) => memory.tables[name].map((row) => row.id);
    expect(ids("friend_activity_events")).toEqual([3, 4]);
    expect(ids("user_verse_activity_events")).toEqual([13]);
    expect(ids("connector_activity")).toEqual([22]);
    expect(ids("verse_classification_tripwire")).toEqual(["b"]);
    expect(ids("verse_taste_update_tripwire")).toEqual([]);
    expect(ids("verse_tracker_tripwire")).toEqual(["e"]);
    expect(memory.tables.platform_process_runs.map((row) => row.run_id)).toEqual(["new"]);
    expect(memory.tables.platform_probe_observations.map((row) => row.probe_key)).toEqual(["new"]);
    expect(out.tables.find((row) => row.table === "platform_process_runs")).toEqual({ table: "platform_process_runs", days: null, cutoff: ago(0), deleted: 1 });
    expect(out.rowsAffected).toBe(10);
    expect(out.tables.find((row) => row.table === "friend_activity_events")).toEqual({ table: "friend_activity_events", days: 14, cutoff: ago(14), deleted: 2 });
    // batchSize 1: each delete removed exactly one row.
    expect(memory.writes.filter((write) => write.op === "delete").every((write) => write.rows.length === 1)).toBe(true);
    expect(log.info).toHaveBeenCalledTimes(1);
    expect(log.warn).not.toHaveBeenCalled();
    const [fields, message] = log.info.mock.calls[0];
    expect(message).toBe("Activity retention run completed");
    expect(fields.deleted).toBe(10);
    expect(fields.tables.map((row) => Object.keys(row).sort().join(","))).toEqual(Array(10).fill("cutoff,days,deleted,table"));
  });

  test("batches are bounded by their last timestamp, never by an id list in the URL (1,000 UUIDs overflowed it in production)", async () => {
    const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
    const tracker = [...Array.from({ length: 5 }, (_, i) => ({ id: uuid(i), timestamp: ago(90 - i) })), { id: uuid(9), timestamp: ago(61) },
      { id: uuid(8), timestamp: ago(61) }, { id: uuid(7), timestamp: ago(3) }];
    const memory = createMemoryTables({ ...seed(), verse_tracker_tripwire: tracker });
    const chains = [];
    const client = { from(name) {
      const chain = { name, calls: [] };
      chains.push(chain);
      const target = memory.client.from(name);
      const proxy = new Proxy(target, { get(t, prop) {
        const value = t[prop];
        if (typeof value !== "function" || prop === "then") return value;
        return (...args) => { chain.calls.push(prop); const r = value.apply(t, args); return r === t ? proxy : r; };
      } });
      return proxy;
    } };
    const out = await pruneActivityRetention({ db: client, now: NOW, batchSize: 2, log: quietLog() });
    expect(memory.tables.verse_tracker_tripwire.map((row) => row.id)).toEqual([uuid(7)]);
    expect(out.tables.find((row) => row.table === "verse_tracker_tripwire").deleted).toBe(7);
    const windowed = new Set(ACTIVITY_RETENTION_TABLES.map((spec) => spec.table));
    const deletes = chains.filter((chain) => windowed.has(chain.name) && chain.calls.includes("delete"));
    expect(deletes.length).toBeGreaterThan(0);
    expect(deletes.every((chain) => !chain.calls.includes("in") && chain.calls.includes("lte") && chain.calls.includes("lt"))).toBe(true);
  });

  test("a failure without a database code keeps its HTTP status in the run's code", async () => {
    const fail = { data: null, error: { message: "Request-URI Too Large" }, status: 414 };
    const chain = { select: () => chain, lt: () => chain, order: () => chain, limit: () => chain, delete: () => chain, lte: () => chain,
      then: (resolve) => resolve(fail) };
    const log = quietLog();
    const error = await pruneActivityRetention({ db: { from: () => chain }, now: NOW, retainUntilPasses: [], log }).catch((err) => err);
    expect(error.code).toBe("activity_retention_failed");
    expect(log.warn.mock.calls[0][0].tables.every((row) => row.failed === "http_414")).toBe(true);
  });

  test("a second run deletes nothing", async () => {
    const memory = createMemoryTables(seed());
    await pruneActivityRetention({ db: memory.client, now: NOW, log: quietLog() });
    expect((await pruneActivityRetention({ db: memory.client, now: NOW, log: quietLog() })).rowsAffected).toBe(0);
  });

  test("a failing table fails the run loudly (warn + thrown code) and never stops the other tables", async () => {
    const memory = createMemoryTables(seed(), { failures: { "user_verse_activity_events:delete": { code: "42501", message: "denied" } } });
    const log = quietLog();
    const error = await pruneActivityRetention({ db: memory.client, now: NOW, log }).catch((err) => err);
    expect(error.code).toBe("activity_retention_failed");
    expect(memory.tables.friend_activity_events.map((row) => row.id)).toEqual([3, 4]);
    expect(memory.tables.verse_tracker_tripwire.map((row) => row.id)).toEqual(["e"]);
    expect(memory.tables.user_verse_activity_events).toHaveLength(3);
    expect(log.info).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalledTimes(1);
    expect(log.warn.mock.calls[0][0].tables.find((row) => row.table === "user_verse_activity_events").failed).toBe("42501");
  });

  test("the retain_until prunes that had no caller run from this job; a failing one fails the run like a table", async () => {
    expect(RETAIN_UNTIL_PASSES.map((pass) => pass.table)).toEqual(["platform_process_runs", "platform_probe_observations"]);
    const memory = createMemoryTables(seed(), { failures: { "platform_probe_observations:delete": { code: "57014", message: "timeout" } } });
    const log = quietLog();
    const error = await pruneActivityRetention({ db: memory.client, now: NOW, log }).catch((err) => err);
    expect(error.code).toBe("activity_retention_failed");
    expect(memory.tables.platform_process_runs.map((row) => row.run_id)).toEqual(["new"]);
    expect(memory.tables.friend_activity_events.map((row) => row.id)).toEqual([3, 4]);
    expect(log.warn.mock.calls[0][0].tables.find((row) => row.table === "platform_probe_observations").failed).toBe("PROBE_PRUNE_FAILED");
  });

  test("the observer's retention.logs signal: a failed last run is degraded, and a missing job shows as never observed", async () => {
    const key = "worker.retention_jobs:activity_retention";
    const others = ["seed_promotion", "impression_cleanup", "message_signal_cleanup", "taste_checkpoint_cleanup"].map((job, i) => ({
      process_key: `worker.retention_jobs:${job}`, run_id: String(i), outcome: "succeeded",
      started_at: new Date(NOW - 60_000).toISOString(), finished_at: new Date(NOW - 59_000).toISOString(), cadence_seconds: 86_400 }));
    const run = (state) => createMemoryTables({ platform_process_runs: [...others, ...state] }).client;
    const jobState = async (db) => (await retentionJobsCollector.collect({ now: new Date(NOW), db }))[0].value.jobs
      .find((job) => job.job === "activity_retention").state;
    expect(await jobState(run([]))).toBe("never_observed");
    const ok = { process_key: key, run_id: "1", outcome: "succeeded", started_at: ago(1), finished_at: ago(0.99), cadence_seconds: 86_400 };
    expect(await jobState(run([ok]))).toBe("healthy");
    const failed = { process_key: key, run_id: "2", outcome: "failed", started_at: ago(0.01), finished_at: ago(0.009), cadence_seconds: 86_400 };
    expect(await jobState(run([ok, failed]))).toBe("degraded");
  });

  test("the API schedules it: first pass ten minutes after start, then daily; no weekly tripwire timer is left", () => {
    expect(ACTIVITY_RETENTION_FIRST_RUN_MS).toBe(10 * 60 * 1000);
    expect(ACTIVITY_RETENTION_INTERVAL_MS).toBe(DAY);
    const server = fs.readFileSync(new URL("../server.js", import.meta.url), "utf8");
    expect(server).toMatch(/retentionJob\("activity_retention", ACTIVITY_RETENTION_INTERVAL_MS \/ 1000,/);
    expect(server).toMatch(/setInterval\(runActivityRetention, ACTIVITY_RETENTION_INTERVAL_MS\)[\s\S]{0,40}\}, ACTIVITY_RETENTION_FIRST_RUN_MS\)/);
    expect(server).not.toMatch(/tripwire_cleanup|cleanupTripwireTables/);
    const script = fs.readFileSync(new URL("../scripts/cleanupActivityRetention.js", import.meta.url), "utf8");
    expect(script).toMatch(/pruneActivityRetention/);
  });
});
