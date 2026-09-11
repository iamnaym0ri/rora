import { readFile } from "node:fs/promises";
import { describe, expect, test } from "vitest";
import {
  observeCountRows,
  observeLatestHeartbeat,
  observeLatestProbes,
} from "../roraArch/services/adminOpsService.js";

function countDb(result) {
  const query = {
    select: () => query,
    eq: () => query,
    then: (resolve) => Promise.resolve(result).then(resolve),
  };
  return { from: () => query };
}

describe("platform readiness truth", () => {
  test("a failed count is unavailable and never fabricated as zero", async () => {
    const observation = await observeCountRows(
      "content_reports",
      (query) => query.eq("status", "open"),
      { db: countDb({ count: null, error: new Error("database offline") }) },
    );
    expect(observation).toEqual(expect.objectContaining({
      status: "unavailable",
      value: null,
      source: "content_reports",
    }));
  });

  test("a successful empty count remains an available, truthful zero", async () => {
    const observation = await observeCountRows(
      "content_reports",
      (query) => query.eq("status", "open"),
      { db: countDb({ count: 0, error: null }) },
    );
    expect(observation).toEqual({
      status: "available",
      value: 0,
      source: "content_reports",
      reason: null,
    });
  });

  test("heartbeat age is explicit and stale evidence cannot look current", async () => {
    const now = new Date("2026-08-29T12:00:00.000Z");
    const observation = await observeLatestHeartbeat({
      now,
      model: {
        cadenceSeconds: 300,
        readCoverageWindow: async () => ({
          ok: true,
          slots: ["2026-08-29T11:30:00.000Z"],
          writersInWindow: 1,
        }),
      },
    });
    expect(observation.status).toBe("stale");
    expect(observation.value.ageSeconds).toBe(1800);
  });

  test("probe read failure and stale observations stay distinguishable", async () => {
    const failed = await observeLatestProbes({
      model: { readLatestObservations: async () => ({ ok: false, code: "PROBE_READ_FAILED" }) },
    });
    expect(failed).toEqual(expect.objectContaining({ status: "unavailable", value: null }));

    const stale = await observeLatestProbes({
      now: new Date("2026-08-29T12:00:00.000Z"),
      model: {
        cadenceSeconds: 300,
        readLatestObservations: async () => ({
          ok: true,
          observations: new Map([["database.primary", {
            probe_key: "database.primary",
            observed_at: "2026-08-29T11:30:00.000Z",
            outcome: "available",
            cadence_seconds: 300,
          }]]),
        }),
      },
    });
    expect(stale.status).toBe("stale");
    expect(stale.value[0].freshness).toBe("stale");
  });

  test("snapshot queries canonical audit and moderation sources", async () => {
    const source = await readFile(new URL("../roraArch/services/adminOpsService.js", import.meta.url), "utf8");
    expect(source).toContain('q.eq("action_type", "login")');
    expect(source).toContain('observeCountRows("content_reports"');
    expect(source).toContain('observeCountRows("appeal_submissions"');
    expect(source).not.toContain('q.eq("action_type", "login_success")');
    expect(source).not.toContain('countRowsSafe("reports"');
    expect(source).not.toContain('countRowsSafe("appeals"');
  });
});
