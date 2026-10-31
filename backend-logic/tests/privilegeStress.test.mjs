import express from "express";
import cookieParser from "cookie-parser";
import request from "supertest";
import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const actor = {
    id: "11111111-1111-4111-8111-111111111111",
    username: "root",
    tier: "root",
    status: "active",
  };
  const defaultSession = {
    id: "22222222-2222-4222-8222-222222222222",
    account_id: actor.id,
    tier_at_creation: "root",
  };
  const state = {
    actor: { ...actor },
    defaultActor: actor,
    session: { ...defaultSession },
    defaultSession,
    intents: [],
    runs: [],
    invalidatedSessionIds: [],
    nextIntentId: 1,
    nextRunId: 1,
    delayIntentReadMs: 0,
  };

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function matches(row, filters) {
    return filters.every((filter) => {
      if (filter.type === "eq") return row[filter.column] === filter.value;
      if (filter.type === "is") return row[filter.column] === filter.value;
      return true;
    });
  }

  function rowsFor(table) {
    if (table === "privileged_execution_intents") return state.intents;
    if (table === "privileged_ops_runs") return state.runs;
    return [];
  }

  class Query {
    constructor(table) {
      this.table = table;
      this.filters = [];
      this.operation = "select";
      this.payload = null;
    }

    insert(payload) {
      this.operation = "insert";
      this.payload = payload;
      return this;
    }

    update(payload) {
      this.operation = "update";
      this.payload = payload;
      return this;
    }

    select() {
      return this;
    }

    order() {
      return this;
    }

    limit() {
      return this;
    }

    eq(column, value) {
      this.filters.push({ type: "eq", column, value });
      return this;
    }

    is(column, value) {
      this.filters.push({ type: "is", column, value });
      return this;
    }

    async execute() {
      const rows = rowsFor(this.table);
      if (this.operation === "insert") {
        const inserted = Array.isArray(this.payload) ? this.payload : [this.payload];
        const out = inserted.map((entry) => {
          if (this.table === "privileged_execution_intents") {
            const row = {
              id: state.nextIntentId++,
              issued_at: new Date().toISOString(),
              consumed_at: null,
              consumed_by_run_id: null,
              ...entry,
            };
            state.intents.push(row);
            return row;
          }
          if (this.table === "privileged_ops_runs") {
            const row = {
              id: state.nextRunId++,
              started_at: new Date().toISOString(),
              completed_at: null,
              status: "running",
              ...entry,
            };
            state.runs.push(row);
            return row;
          }
          return entry;
        });
        return { data: Array.isArray(this.payload) ? out : out[0], error: null };
      }

      if (this.operation === "update") {
        const matched = rows.filter((row) => matches(row, this.filters));
        for (const row of matched) Object.assign(row, this.payload);
        return { data: matched, error: null };
      }

      return { data: rows.filter((row) => matches(row, this.filters)), error: null };
    }

    async single() {
      const result = await this.execute();
      const data = Array.isArray(result.data) ? result.data[0] : result.data;
      return data ? { data, error: null } : { data: null, error: new Error("No rows") };
    }

    async maybeSingle() {
      const result = await this.execute();
      if (
        this.table === "privileged_execution_intents" &&
        this.operation === "select" &&
        state.delayIntentReadMs > 0
      ) {
        await sleep(state.delayIntentReadMs);
      }
      const data = Array.isArray(result.data) ? result.data[0] || null : result.data || null;
      return { data, error: null };
    }

    then(resolve, reject) {
      return this.execute().then(resolve, reject);
    }
  }

  const supabase = {
    from(table) {
      return new Query(table);
    },
    rpc: vi.fn(async () => ({ data: null, error: null })),
  };

  async function defaultBackerCodeGenerate({ count, tier, source, dryRun }) {
    await sleep(4);
    if (String(source || "").startsWith("fail-")) {
      throw Object.assign(new Error("forced batch failure"), { status: 503, code: "forced_failure" });
    }
    return {
      dryRun,
      inserted: dryRun ? 0 : count,
      tier,
      source,
      codes: [],
    };
  }

  return {
    state,
    sleep,
    defaultBackerCodeGenerate,
    supabase,
    authService: {
      validateSession: vi.fn(async () => ({ account: state.actor, session: state.session })),
      consumeStepUpToken: vi.fn(async (sessionId, token) => (
        sessionId === state.session.id && token === "valid-step-up"
      )),
      invalidateSession: vi.fn(async (sessionId) => {
        state.invalidatedSessionIds.push(String(sessionId));
      }),
      getSessionMetaById: vi.fn(async (sessionId) => ({
        id: sessionId,
        account_id: "33333333-3333-4333-8333-333333333333",
        invalidated_at: null,
        expires_at: new Date(Date.now() + 60_000).toISOString(),
      })),
      listActiveSessions: vi.fn(async () => []),
      invalidateAllSessions: vi.fn(async () => {}),
    },
    accountModel: {
      getAccountById: vi.fn(async (id) => ({
        id,
        username: "target",
        tier: "mod",
        status: "active",
        ip_allowlist: [],
      })),
    },
    managementService: {
      createAccount: vi.fn(async (_actor, body) => ({
        account: {
          id: "66666666-6666-4666-8666-666666666666",
          username: body.username,
          tier: body.tier,
        },
        totpSecretPlain: "TOTPSECRET",
      })),
      revokeAccount: vi.fn(async () => ({ revoked: true })),
      updateIpAllowlist: vi.fn(async (_actor, accountId, ipAllowlist) => ({
        account: { id: accountId, ip_allowlist: ipAllowlist },
      })),
      resetCredentials: vi.fn(async () => ({ reset: true, newTotpSecret: null })),
    },
    adminOpsService: {
      executeReservationConfirmationBlast: vi.fn(async ({ limit, dryRun }) => {
        await sleep(3);
        return { dryRun, limit, stats: { sent: limit } };
      }),
      executeReservationReopenBlast: vi.fn(async ({ limit, days, dryRun }) => {
        await sleep(3);
        return { dryRun, limit, days, stats: { sent: limit } };
      }),
      generateBackerCodeBatch: vi.fn(defaultBackerCodeGenerate),
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 99, resetAt: Date.now() + 60_000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "redis", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => mocks.authService);
vi.mock("../moderationArch/privilege/privilegeAccountModel.js", () => mocks.accountModel);
vi.mock("../moderationArch/privilege/privilegeManagementService.js", () => mocks.managementService);
vi.mock("../roraArch/services/adminOpsService.js", () => mocks.adminOpsService);
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => ({
  recordAuditEvent: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({
  invalidateEmergencyCache: vi.fn(() => {}),
}));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");

function buildApp() {
  const app = express();
  app.use(cookieParser());
  app.use(express.json());
  app.use("/priv", privilegeRouter);
  return app;
}

const csrfCookie = "priv_csrf=test-csrf; priv_session=session-token";

function post(app, path, body = {}) {
  return request(app)
    .post(`/priv${path}`)
    .set("Cookie", csrfCookie)
    .set("x-priv-csrf-token", "test-csrf")
    .send(body);
}

async function issueIntent(app, { action, targetType, targetId, scope }) {
  const response = await post(app, "/auth/execution-intent/issue", {
    stepUpToken: "valid-step-up",
    action,
    targetType,
    targetId,
    scope,
  });
  expect(response.status).toBe(200);
  expect(response.body.intentToken).toBeTruthy();
  return response.body.intentToken;
}

function backerBody(overrides = {}) {
  return {
    count: 2,
    tier: "kickstarter_gradient",
    source: "stress_test",
    typedAck: "GENERATE BACKER CODES",
    reason: "operator verified stress harness request",
    ...overrides,
  };
}

function backerScope(body) {
  return {
    count: Number.parseInt(body.count, 10),
    tier: body.tier || "kickstarter_gradient",
    source: body.source || "kickstarter_code_v1",
    approval: {
      typedAck: body.typedAck,
      reason: body.reason,
    },
  };
}

function resetState() {
  mocks.state.intents = [];
  mocks.state.runs = [];
  mocks.state.invalidatedSessionIds = [];
  mocks.state.nextIntentId = 1;
  mocks.state.nextRunId = 1;
  mocks.state.delayIntentReadMs = 0;
  mocks.state.actor = { ...mocks.state.defaultActor };
  mocks.state.session = { ...mocks.state.defaultSession };
  vi.clearAllMocks();
  mocks.adminOpsService.generateBackerCodeBatch.mockImplementation(mocks.defaultBackerCodeGenerate);
}

async function runScenario(jobs) {
  const results = await Promise.all(jobs.map(async (job) => {
    const response = await job();
    return {
      status: response.status,
      code: response.body?.code || null,
    };
  }));
  const statusCounts = results.reduce((acc, result) => {
    acc[result.status] = (acc[result.status] || 0) + 1;
    return acc;
  }, {});
  const codeCounts = results.reduce((acc, result) => {
    const key = result.code || "none";
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  return { statusCounts, codeCounts };
}

describe("privileged route stress harness", () => {
  beforeEach(resetState);

  test("duplicate execution-intent submits produce one execution and reject replays", async () => {
    const app = buildApp();
    const body = backerBody();
    const scope = backerScope(body);
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });

    mocks.state.delayIntentReadMs = 15;
    const jobs = Array.from({ length: 32 }, () => () =>
      post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken }));
    const { statusCounts, codeCounts } = await runScenario(jobs);

    expect(statusCounts[200]).toBe(1);
    expect(statusCounts[403]).toBe(31);
    expect(codeCounts.intent_already_consumed).toBe(31);
    expect(mocks.adminOpsService.generateBackerCodeBatch).toHaveBeenCalledTimes(1);

    const successRuns = mocks.state.runs.filter((run) => run.status === "success");
    const failedRuns = mocks.state.runs.filter((run) => run.status === "failed");
    expect(successRuns).toHaveLength(1);
    expect(failedRuns).toHaveLength(0);
    expect(mocks.state.intents[0].consumed_at).toBeTruthy();
    expect(mocks.state.intents[0].consumed_by_run_id).toBe(successRuns[0].id);
  });

  test("scope, action, target, and session mismatches reject under load without ledger runs", async () => {
    const app = buildApp();
    const body = backerBody();
    const scope = backerScope(body);
    const firstPhaseJobs = [];

    for (let i = 0; i < 8; i += 1) {
      const intentToken = await issueIntent(app, {
        action: "generate_backer_code_batch",
        targetType: "platform",
        targetId: "backer_claim_codes",
        scope,
      });
      firstPhaseJobs.push(() =>
        post(app, "/fulfillment/backer-codes/generate", {
          ...body,
          count: 3,
          intentToken,
        }));
    }

    for (let i = 0; i < 8; i += 1) {
      const intentToken = await issueIntent(app, {
        action: "execute_username_confirmation_blast",
        targetType: "platform",
        targetId: "backer_claim_codes",
        scope,
      });
      firstPhaseJobs.push(() =>
        post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken }));
    }

    for (let i = 0; i < 8; i += 1) {
      const intentToken = await issueIntent(app, {
        action: "generate_backer_code_batch",
        targetType: "platform",
        targetId: "other_target",
        scope,
      });
      firstPhaseJobs.push(() =>
        post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken }));
    }

    const firstPhase = await runScenario(firstPhaseJobs);
    expect(firstPhase.statusCounts[403]).toBe(24);
    expect(firstPhase.codeCounts.intent_scope_mismatch).toBe(8);
    expect(firstPhase.codeCounts.intent_action_mismatch).toBe(8);
    expect(firstPhase.codeCounts.intent_target_mismatch).toBe(8);
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.adminOpsService.generateBackerCodeBatch).not.toHaveBeenCalled();

    const sessionMismatchJobs = [];
    for (let i = 0; i < 8; i += 1) {
      const intentToken = await issueIntent(app, {
        action: "generate_backer_code_batch",
        targetType: "platform",
        targetId: "backer_claim_codes",
        scope,
      });
      sessionMismatchJobs.push(() =>
        post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken }));
    }
    mocks.state.session = {
      ...mocks.state.defaultSession,
      id: "99999999-9999-4999-8999-999999999999",
    };

    const secondPhase = await runScenario(sessionMismatchJobs);
    expect(secondPhase.statusCounts[403]).toBe(8);
    expect(secondPhase.codeCounts.intent_session_mismatch).toBe(8);
    expect(mocks.state.runs).toHaveLength(0);
  });

  // The raw step-up fallback was removed from requireExecutionIntentOrStepUp (a
  // hardening: every high-blast action needs a fresh action-bound intent), so
  // this pressure case now runs through the required intent path. It still
  // proves that every success and every failure closes its run.
  test("intent-bound pressure records success and failure run lifecycles", async () => {
    const app = buildApp();
    const jobs = [];
    for (let index = 0; index < 20; index += 1) {
      const shouldFail = index % 2 === 1;
      const body = backerBody({ count: 1, source: shouldFail ? `fail-${index}` : `ok-${index}` });
      const intentToken = await issueIntent(app, { action: "generate_backer_code_batch", targetType: "platform", targetId: "backer_claim_codes", scope: backerScope(body) });
      jobs.push(() => post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken }));
    }

    const { statusCounts } = await runScenario(jobs);

    expect(statusCounts[200]).toBe(10);
    expect(statusCounts[503]).toBe(10);
    expect(mocks.state.runs.filter((run) => run.status === "success")).toHaveLength(10);
    expect(mocks.state.runs.filter((run) => run.status === "failed")).toHaveLength(10);
    expect(mocks.state.runs.filter((run) => run.status === "running")).toHaveLength(0);
  });

  test("approval enforcement under high-blast pressure rejects before execution", async () => {
    const app = buildApp();
    const jobs = [];
    for (let i = 0; i < 15; i += 1) {
      jobs.push(() => post(app, "/fulfillment/backer-codes/generate", {
        ...backerBody({ typedAck: "WRONG ACK", stepUpToken: "valid-step-up" }),
      }));
      jobs.push(() => post(app, "/fulfillment/backer-codes/generate", {
        ...backerBody({ reason: "", stepUpToken: "valid-step-up" }),
      }));
    }

    const { statusCounts, codeCounts } = await runScenario(jobs);

    expect(statusCounts[400]).toBe(30);
    expect(codeCounts.typed_ack_required).toBe(15);
    expect(codeCounts.reason_required).toBe(15);
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.adminOpsService.generateBackerCodeBatch).not.toHaveBeenCalled();
  });

  test("targeted session revocation pressure invalidates only selected sessions", async () => {
    const app = buildApp();
    const targetSessionIds = Array.from({ length: 12 }, (_, index) =>
      `44444444-4444-4444-8444-${String(index + 1).padStart(12, "0")}`);
    // One action-bound intent per target session (the step-up fallback was removed; see above).
    const jobs = [];
    for (const sessionId of targetSessionIds) {
      const intentToken = await issueIntent(app, { action: "revoke_sessions", targetType: "privileged_session", targetId: sessionId,
        scope: { targetAccountId: "33333333-3333-4333-8333-333333333333", targetSessionId: sessionId } });
      jobs.push(() => post(app, `/sessions/${sessionId}/revoke`, { intentToken }));
    }

    const { statusCounts } = await runScenario(jobs);

    expect(statusCounts[200]).toBe(12);
    expect(mocks.state.invalidatedSessionIds.sort()).toEqual([...targetSessionIds].sort());
    expect(mocks.authService.invalidateAllSessions).not.toHaveBeenCalled();
    expect(mocks.state.runs.filter((run) => run.status === "success")).toHaveLength(12);
    expect(mocks.state.runs.filter((run) => run.status === "failed")).toHaveLength(0);
  });
});
