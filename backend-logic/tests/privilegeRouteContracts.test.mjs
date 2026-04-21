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
    nextIntentId: 1,
    nextRunId: 1,
  };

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
    rpc: vi.fn(async (name) => {
      if (name === "erase_user_cascade") {
        return {
          data: {
            username: "erased-user",
            sub_accounts_erased: 1,
            posts_erased: 2,
            boards_erased: 3,
          },
          error: null,
        };
      }
      if (name === "purge_user_mod_records") {
        return {
          data: { moderation_states_deleted: 1, reports_deleted: 2 },
          error: null,
        };
      }
      return { data: null, error: null };
    }),
  };

  return {
    state,
    supabase,
    authService: {
      validateSession: vi.fn(async () => ({ account: state.actor, session: state.session })),
      consumeStepUpToken: vi.fn(async (sessionId, token) => (
        sessionId === state.session.id && token === "valid-step-up"
      )),
      invalidateSession: vi.fn(async () => {}),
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
      executeReservationConfirmationBlast: vi.fn(async ({ limit, dryRun }) => ({
        dryRun,
        limit,
        stats: { sent: limit },
      })),
      executeReservationReopenBlast: vi.fn(async ({ limit, days, dryRun }) => ({
        dryRun,
        limit,
        days,
        stats: { sent: limit },
      })),
      generateBackerCodeBatch: vi.fn(async ({ count, tier, source, dryRun }) => ({
        dryRun,
        inserted: dryRun ? 0 : count,
        tier,
        source,
        codes: [],
      })),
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
const opsRunLedger = await import("../moderationArch/privilege/opsRunLedgerService.js");
const intentService = await import("../moderationArch/privilege/executionIntentService.js");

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

function resetState() {
  mocks.state.intents = [];
  mocks.state.runs = [];
  mocks.state.nextIntentId = 1;
  mocks.state.nextRunId = 1;
  mocks.state.actor = { ...mocks.state.defaultActor };
  mocks.state.session = { ...mocks.state.defaultSession };
  vi.clearAllMocks();
}

describe("privileged execution route contracts", () => {
  beforeEach(resetState);

  test.each([
    {
      name: "confirmation blast",
      path: "/fulfillment/reservations/confirmation-blast/execute",
      body: { limit: 2, typedAck: "SEND CONFIRMATION BLAST", reason: "operator verified recipients" },
    },
    {
      name: "reopen blast",
      path: "/fulfillment/reservations/reopen-blast/execute",
      body: { limit: 2, days: 30, typedAck: "SEND REOPEN BLAST", reason: "operator verified reopen window" },
    },
    {
      name: "backer code batch",
      path: "/fulfillment/backer-codes/generate",
      body: {
        count: 2,
        tier: "kickstarter_gradient",
        source: "contract_test",
        typedAck: "GENERATE BACKER CODES",
        reason: "operator verified code count",
      },
    },
    {
      name: "session revoke",
      path: "/sessions/44444444-4444-4444-8444-444444444444/revoke",
      body: {},
    },
    {
      name: "IP allowlist edit",
      path: "/accounts/33333333-3333-4333-8333-333333333333/ip-allowlist",
      body: { ipAllowlist: ["203.0.113.10"] },
    },
    {
      name: "user erase",
      path: "/users/123/erase",
      body: { typedAck: "ERASE USER", reason: "approved erasure request" },
    },
    {
      name: "user moderation-record purge",
      path: "/users/123/purge-records",
      body: { typedAck: "PURGE USER RECORDS", reason: "approved cleanup request" },
    },
  ])("$name rejects without intent and without step-up", async ({ path, body }) => {
    const response = await post(buildApp(), path, body);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_or_step_up_required");
  });

  test.each([
    {
      name: "confirmation blast",
      path: "/fulfillment/reservations/confirmation-blast/execute",
      body: { limit: 2, typedAck: "SEND CONFIRMATION BLAST", reason: "operator verified recipients" },
    },
    {
      name: "reopen blast",
      path: "/fulfillment/reservations/reopen-blast/execute",
      body: { limit: 2, days: 30, typedAck: "SEND REOPEN BLAST", reason: "operator verified reopen window" },
    },
    {
      name: "backer code batch",
      path: "/fulfillment/backer-codes/generate",
      body: {
        count: 2,
        tier: "kickstarter_gradient",
        source: "contract_test",
        typedAck: "GENERATE BACKER CODES",
        reason: "operator verified code count",
      },
    },
    {
      name: "session revoke",
      path: "/sessions/44444444-4444-4444-8444-444444444444/revoke",
      body: {},
    },
    {
      name: "IP allowlist edit",
      path: "/accounts/33333333-3333-4333-8333-333333333333/ip-allowlist",
      body: { ipAllowlist: ["203.0.113.10"] },
    },
    {
      name: "user erase",
      path: "/users/123/erase",
      body: { typedAck: "ERASE USER", reason: "approved erasure request" },
    },
    {
      name: "user moderation-record purge",
      path: "/users/123/purge-records",
      body: { typedAck: "PURGE USER RECORDS", reason: "approved cleanup request" },
    },
  ])("$name accepts valid step-up fallback and completes a run", async ({ path, body }) => {
    const response = await post(buildApp(), path, { ...body, stepUpToken: "valid-step-up" });
    expect(response.status).toBe(200);
    expect(response.body.runId).toBeTruthy();
    const run = mocks.state.runs.find((entry) => entry.id === response.body.runId);
    expect(run?.status).toBe("success");
    expect(run?.completed_at).toBeTruthy();
  });

  test("backer code batch accepts a valid execution intent", async () => {
    const app = buildApp();
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });

    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(200);
    expect(response.body.runId).toBe(1);
    expect(mocks.state.intents[0].consumed_by_run_id).toBe(1);
  });

  test("admin can use an execution intent for mod IP allowlist edit", async () => {
    const app = buildApp();
    mocks.state.actor = {
      ...mocks.state.actor,
      id: "55555555-5555-4555-8555-555555555555",
      username: "admin",
      tier: "admin",
    };
    const targetAccountId = "33333333-3333-4333-8333-333333333333";
    const scope = {
      targetAccountId,
      ipAllowlist: ["203.0.113.10"],
    };
    const intentToken = await issueIntent(app, {
      action: "set_ip_allowlist",
      targetType: "privileged_account",
      targetId: targetAccountId,
      scope,
    });

    const response = await post(app, `/accounts/${targetAccountId}/ip-allowlist`, {
      ipAllowlist: scope.ipAllowlist,
      intentToken,
    });
    expect(response.status).toBe(200);
    expect(response.body.runId).toBeTruthy();
  });

  test("account create rejects unsupported privileged tiers before service call", async () => {
    const response = await post(buildApp(), "/accounts/create", {
      username: "root-two",
      password: "ValidPassword123!",
      tier: "root",
      stepUpToken: "valid-step-up",
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("invalid_privileged_tier");
    expect(mocks.managementService.createAccount).not.toHaveBeenCalled();
  });

  test("admin account creation uses step-up fallback, approval, and run ledger", async () => {
    const response = await post(buildApp(), "/accounts/create", {
      username: "new-admin",
      password: "ValidPassword123!",
      tier: "admin",
      ipAllowlist: ["203.0.113.20"],
      typedAck: "CREATE ADMIN ACCOUNT",
      reason: "approved coverage change",
      stepUpToken: "valid-step-up",
    });
    expect(response.status).toBe(201);
    expect(response.body.runId).toBeTruthy();
    expect(mocks.managementService.createAccount).toHaveBeenCalled();
    const run = mocks.state.runs.find((entry) => entry.id === response.body.runId);
    expect(run?.command_key).toBe("promote_admin");
    expect(run?.status).toBe("success");
  });

  test("admin account revoke uses step-up fallback, approval, and run ledger", async () => {
    const targetAccountId = "77777777-7777-4777-8777-777777777777";
    mocks.accountModel.getAccountById.mockResolvedValueOnce({
      id: targetAccountId,
      username: "target-admin",
      tier: "admin",
      status: "active",
      ip_allowlist: [],
    });
    const response = await post(buildApp(), `/accounts/${targetAccountId}/revoke`, {
      typedAck: "REVOKE ADMIN ACCOUNT",
      reason: "access no longer required",
      stepUpToken: "valid-step-up",
    });
    expect(response.status).toBe(200);
    expect(response.body.runId).toBeTruthy();
    expect(mocks.managementService.revokeAccount).toHaveBeenCalledWith(
      mocks.state.actor,
      targetAccountId,
      expect.objectContaining({ stepUpVerified: true }),
    );
    const run = mocks.state.runs.find((entry) => entry.id === response.body.runId);
    expect(run?.command_key).toBe("revoke_admin");
    expect(run?.status).toBe("success");
  });

  test("session revoke only invalidates the selected session", async () => {
    const app = buildApp();
    const targetSessionId = "44444444-4444-4444-8444-444444444444";
    const response = await post(app, `/sessions/${targetSessionId}/revoke`, {
      stepUpToken: "valid-step-up",
    });
    expect(response.status).toBe(200);
    expect(mocks.authService.invalidateSession).toHaveBeenCalledTimes(1);
    expect(mocks.authService.invalidateSession).toHaveBeenCalledWith(targetSessionId);
    expect(mocks.authService.invalidateAllSessions).not.toHaveBeenCalled();
  });

  test("ops run ledger stores preview fingerprint from preview payload", async () => {
    const previewPayload = { count: 2, rows: [{ id: "b" }, { id: "a" }] };
    const scope = { limit: 2 };
    const run = await opsRunLedger.startRun({
      commandKey: "contract_preview",
      actor: mocks.state.actor,
      session: mocks.state.session,
      scope,
      previewPayload,
      ipAddress: "127.0.0.1",
    });
    const row = mocks.state.runs.find((entry) => entry.id === run.id);
    expect(row?.preview_fingerprint).toBe(intentService.hashPreviewFingerprint(previewPayload));
    expect(row?.preview_fingerprint).not.toBe(intentService.hashScope(scope));
  });

  test("backer code batch rejects replayed intent", async () => {
    const app = buildApp();
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });
    expect((await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken })).status).toBe(200);

    const replay = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(replay.status).toBe(403);
    expect(replay.body.code).toBe("intent_already_consumed");
  });

  test("backer code batch rejects scope mismatch", async () => {
    const app = buildApp();
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });
    const response = await post(app, "/fulfillment/backer-codes/generate", {
      count: 3,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
      intentToken,
    });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_scope_mismatch");
  });

  test("backer code batch rejects wrong action", async () => {
    const app = buildApp();
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "execute_username_confirmation_blast",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });
    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_action_mismatch");
  });

  test("backer code batch rejects target mismatch", async () => {
    const app = buildApp();
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "other_target",
      scope,
    });
    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_target_mismatch");
  });

  test("backer code batch rejects session mismatch", async () => {
    const app = buildApp();
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const scope = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      approval: { typedAck: "GENERATE BACKER CODES", reason: "operator verified code count" },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });
    mocks.state.session = {
      ...mocks.state.defaultSession,
      id: "99999999-9999-4999-8999-999999999999",
    };
    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_session_mismatch");
  });

  test("failed execution marks run failed", async () => {
    const app = buildApp();
    mocks.adminOpsService.generateBackerCodeBatch.mockRejectedValueOnce(
      Object.assign(new Error("batch failed"), { status: 503 }),
    );
    const response = await post(app, "/fulfillment/backer-codes/generate", {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
      stepUpToken: "valid-step-up",
    });
    expect(response.status).toBe(503);
    expect(mocks.state.runs[0]?.status).toBe("failed");
    expect(mocks.state.runs[0]?.error?.message).toBe("batch failed");
  });
});
