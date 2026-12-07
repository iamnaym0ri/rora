/**
 * 2.2.19z: GET /priv/platform/uptime (admin portal "Uptime"). The REAL privilege router and uptime service over a
 * mocked database: who may read it, what it returns, and how a missing migration surfaces.
 *
 *   npx vitest run tests/uptimeAdminRoute2219z.test.mjs
 */
import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({ state: { tier: "admin", rpcCalls: [], rpcResult: { data: null, error: null } } }));

vi.mock("../shared/db.js", () => {
  const EMPTY = { data: [], error: null, count: 0 };
  const builder = new Proxy(function noop() {}, {
    apply: () => builder,
    get(_target, prop) {
      if (prop === "then") return (resolve) => resolve(EMPTY);
      if (prop === "maybeSingle" || prop === "single") return async () => ({ data: null, error: null, count: 0 });
      return () => builder;
    },
  });
  return {
    supabase: {
      from: () => builder,
      rpc: (name, args) => {
        if (name === "uptime_overview_v1") { mocks.state.rpcCalls.push(name); return Promise.resolve(mocks.state.rpcResult); }
        return builder;
      },
    },
  };
});
vi.mock("../moderationArch/privilege/privilegeSessionMiddleware.js", () => ({
  default: (req, _res, next) => {
    req.privilegedActor = { id: "11111111-1111-4111-8111-111111111111", username: "operator", tier: mocks.state.tier, status: "active" };
    req.privilegedSession = { id: "22222222-2222-4222-8222-222222222222" };
    next();
  },
  cookieOptions: {},
  getCookieName: () => "priv_session",
}));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { shapeOverview, describeWindow } = await import("../roraArch/services/uptimeService.js");
const app = express();
app.use(cookieParser());
app.use(express.json());
app.use("/priv", privilegeRouter);

const RAW = {
  generatedAt: "2026-11-23T21:00:00Z",
  targets: [
    { target: "api", isTest: false, last: { checkedAt: "2026-11-23T20:59:00Z", ok: true, httpStatus: 200, latencyMs: 140, errorCode: null },
      openIncident: null, uptime: { h24: { checks: 1440, okChecks: 1438, minutes: 1440 }, d7: { checks: 720, okChecks: 720, minutes: 10080 } },
      latency24h: { p50: 120, p95: 300 } },
    { target: "site", isTest: false, last: { checkedAt: "2026-11-23T20:59:00Z", ok: false, httpStatus: 502, latencyMs: 90, errorCode: "http_502" },
      openIncident: { id: 4, startedAt: "2026-11-23T20:58:00Z", openedAt: "2026-11-23T20:59:00Z", lastError: "http_502", failedChecks: 2 },
      uptime: { h24: { checks: 10, okChecks: 8, minutes: 1440 } }, latency24h: null },
    { target: "test-dryrun", isTest: true, last: { checkedAt: "2026-11-23T20:00:00Z", ok: true, httpStatus: 200, latencyMs: 80, errorCode: null },
      openIncident: null, uptime: { h24: { checks: 3, okChecks: 1, minutes: 1440 } }, latency24h: null },
  ],
  hourly: [{ target: "api", hour: "2026-11-23T20:00:00+00:00", checks: 60, okChecks: 60, avgMs: 130, p95Ms: 250 }],
  daily: [],
  incidents: [{ id: 4, target: "site", isTest: false, startedAt: "2026-11-23T20:58:00Z", openedAt: "2026-11-23T20:59:00Z", closedAt: null,
    firstError: "http_502", lastError: "http_502", failedChecks: 2, openAlertSentAt: null, closeAlertSentAt: null }],
};

beforeEach(() => {
  mocks.state.tier = "admin";
  mocks.state.rpcCalls = [];
  mocks.state.rpcResult = { data: RAW, error: null };
});

describe("GET /platform/uptime", () => {
  test("an admin reads it: every configured target, state, uptime %, coverage, incidents with labels; no-store", async () => {
    const response = await request(app).get("/priv/platform/uptime");
    expect(response.status).toBe(200);
    expect(response.headers["cache-control"]).toMatch(/no-store/);
    const { targets, incidents, hourly, checker } = response.body;
    expect(targets.map((t) => [t.target, t.state, t.isTest])).toEqual([
      ["api", "up", false], ["app", "unknown", false], ["site", "down", false], ["admin", "unknown", false],
      ["media-queue", "unknown", false], ["recovery", "unknown", false], ["test-dryrun", "up", true]]);
    expect(targets.find((t) => t.target === "media-queue").label).toBe("Media queue");
    expect(targets.find((t) => t.target === "recovery").label).toBe("Backups");
    expect(targets[0].uptime.h24).toEqual({ checks: 1440, okChecks: 1438, uptimePct: 99.86, coveragePct: 100 });
    expect(targets[0].uptime.d7).toEqual({ checks: 720, okChecks: 720, uptimePct: 100, coveragePct: 7.1 });
    expect(targets[0].uptime.d30).toEqual({ checks: 0, okChecks: 0, uptimePct: null, coveragePct: 0 });
    expect(targets[1].last).toBeNull();
    expect(incidents[0]).toMatchObject({ id: 4, label: "Website", closedAt: null });
    expect(hourly).toHaveLength(1);
    expect(checker.blindSpot).toContain("If both are down at once, no alert is sent.");
    expect(JSON.stringify(response.body)).not.toMatch(/\/p\//);
    expect(mocks.state.rpcCalls).toEqual(["uptime_overview_v1"]);
  });

  test("a MOD may not read it, and nothing is read before the refusal", async () => {
    mocks.state.tier = "mod";
    const response = await request(app).get("/priv/platform/uptime");
    expect(response.status).toBe(403);
    expect(mocks.state.rpcCalls).toEqual([]);
  });

  test("a missing migration answers 503 uptime_migration_missing, any other read error 503 uptime_unavailable", async () => {
    mocks.state.rpcResult = { data: null, error: { code: "PGRST202", message: "Could not find the function" } };
    let response = await request(app).get("/priv/platform/uptime");
    expect(response.status).toBe(503);
    expect(response.body.code).toBe("uptime_migration_missing");
    mocks.state.rpcResult = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
    response = await request(app).get("/priv/platform/uptime");
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ error: "Uptime records could not be read.", code: "uptime_unavailable" });
  });
});

describe("shape", () => {
  test("an empty answer still lists the six targets as unknown", () => {
    const shaped = shapeOverview(null);
    expect(shaped.targets.map((t) => `${t.target}:${t.state}`)).toEqual(["api:unknown", "app:unknown", "site:unknown", "admin:unknown", "media-queue:unknown", "recovery:unknown"]);
    expect(shaped.incidents).toEqual([]);
  });
  test("a window with no checks has no uptime figure (not 0 %, not 100 %)", () => {
    expect(describeWindow({ checks: 0, okChecks: 0, minutes: 1440 }).uptimePct).toBeNull();
    expect(describeWindow(undefined).uptimePct).toBeNull();
  });
});
