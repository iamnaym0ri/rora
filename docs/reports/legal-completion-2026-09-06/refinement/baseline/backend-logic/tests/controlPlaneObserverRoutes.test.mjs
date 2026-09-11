import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("../observerArch/observerService.js", () => ({
  observerService: {
    runtimeStatus: vi.fn(async () => ({ status: "alive", alive: true })),
    runSweep: vi.fn(async ({ sweepId }) => ({ ok: true, lifecycle: "completed", sweepId, observations: 1 })),
  },
}));

vi.mock("../observerArch/model.js", () => ({
  observerModel: {
    recordObservations: vi.fn(async (rows) => rows.map((entry, index) => ({ id: `o-${index}`, ...entry.observation }))),
    createRecommendation: vi.fn(async (row) => ({ id: "r-1", ...row })),
  },
}));

const { default: observerRouter } = await import("../observerArch/observerRouter.js");

function app() {
  const instance = express();
  instance.use(express.json());
  instance.use("/internal/control-plane/observer", observerRouter);
  instance.use((error, _req, res, _next) => res.status(error.status || 500).json({ code: error.code, error: error.message }));
  return instance;
}

describe("resident observer system routes", () => {
  beforeEach(() => { process.env.RORA_OBSERVER_TOKEN = "phase3-test-token"; });
  afterEach(() => { delete process.env.RORA_OBSERVER_TOKEN; vi.clearAllMocks(); });

  test("missing and wrong bearer credentials are rejected without a browser session", async () => {
    expect((await request(app()).get("/internal/control-plane/observer/status")).status).toBe(403);
    expect((await request(app()).get("/internal/control-plane/observer/status").set("Authorization", "Bearer wrong")).status).toBe(403);
  });

  test("authenticated observer starts an idempotency-addressable sweep", async () => {
    const sweepId = "11111111-1111-4111-8111-111111111111";
    const response = await request(app()).post("/internal/control-plane/observer/sweeps")
      .set("Authorization", "Bearer phase3-test-token")
      .send({ sweepId });
    expect(response.status).toBe(202);
    expect(response.body.sweepId).toBe(sweepId);
    expect(response.body.lifecycle).toBe("completed");
  });

  test("publication validates the Phase 2 system/source contract", async () => {
    const response = await request(app()).post("/internal/control-plane/observer/observations")
      .set("Authorization", "Bearer phase3-test-token")
      .send({
        systemId: "postgres.primary", sourceId: "invented.source", mechanism: "poll", kind: "reachability",
        observedAt: new Date().toISOString(), healthImplication: "healthy",
      });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("observation_source_undeclared");
  });

  test("recommendation publication has no executable fields", async () => {
    const response = await request(app()).post("/internal/control-plane/observer/recommendations")
      .set("Authorization", "Bearer phase3-test-token")
      .send({
        recommendedOperationId: "ops.embed_jobs.reap_stale",
        scope: "system:worker.embed",
        rationale: "Inspect stale embedding locks.", confidence: 0.8, evidenceRefs: ["observation:1"],
      });
    expect(response.status).toBe(202);
    expect(response.body.recommendation.executable).toBe(false);
    expect(response.body.recommendation.authorizes).toBeNull();
  });
});
