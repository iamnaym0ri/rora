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
    settings: {
      signupMode: "waitlist_only",
      waitlistUrl: "https://join.rorasocial.com",
      backerClaimMode: "codes_only",
      emailSenderMode: "log",
    },
    moderationRows: [],
    rateLimitAllowed: true,
    failOpsRunInsert: false,
    failOpsRunUpdate: false,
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
    if (table === "moderation_subject_state") return state.moderationRows;
    if (table === "rora") return [{ id: 123, birth_date: "2000-01-01", eligibility_review_required: false }];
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
        if (this.table === "privileged_ops_runs" && state.failOpsRunInsert) {
          return { data: null, error: new Error("ops run insert unavailable") };
        }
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
        if (this.table === "privileged_ops_runs" && state.failOpsRunUpdate) {
          return { data: null, error: new Error("ops run update unavailable") };
        }
        const matched = rows.filter((row) => matches(row, this.filters));
        for (const row of matched) Object.assign(row, this.payload);
        return { data: matched, error: null };
      }

      return { data: rows.filter((row) => matches(row, this.filters)), error: null };
    }

    async single() {
      const result = await this.execute();
      if (result.error) return result;
      const data = Array.isArray(result.data) ? result.data[0] : result.data;
      return data ? { data, error: null } : { data: null, error: new Error("No rows") };
    }

    async maybeSingle() {
      const result = await this.execute();
      if (result.error) return result;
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
      verifyPasswordOnlyStepUp: vi.fn(async ({ accountId, password, sessionId }) => (
        accountId === state.actor.id && sessionId === state.session.id && password === "valid-password"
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
    emergencyService: {
      getEmergencyState: vi.fn(async () => ({ state: "normal", message: "" })),
      activateWritesDisabled: vi.fn(async () => ({ state: "writes_disabled", message: "incident containment" })),
      activateFullLockdown: vi.fn(async () => ({ state: "full_lockdown", message: "critical incident" })),
      deactivateKillSwitch: vi.fn(async () => ({ state: "normal", message: "" })),
      massSessionRevoke: vi.fn(async () => ({ revoked: 3 })),
    },
    repository: {
      // CLOSURE PHASE — reads back what `upsertSubjectState` wrote.
      //
      // It returned a flat `null` before, which was fine while nothing read it.
      // `platform.users.restrict` now runs at `moderated_subject_mutation`,
      // whose verification is REQUIRED and reads the enforcement point back —
      // so a mock that never returns a row makes every restriction land
      // `verification_failed` and answer 409. Making the fixture consistent
      // with itself is what lets the test prove the verifier works.
      getSubjectState: vi.fn(async (subjectType, subjectId) => state.moderationRows.find(
        (row) => row.subject_type === subjectType && String(row.subject_id) === String(subjectId),
      ) || null),
      upsertSubjectState: vi.fn(async (entry) => {
        const row = {
          id: "subject-state-one",
          subject_type: entry.subjectType,
          subject_id: entry.subjectId,
          visibility_state: entry.visibilityState,
          decision_state: entry.decisionState,
          metadata: entry.metadata || {},
          updated_at: new Date().toISOString(),
        };
        state.moderationRows = state.moderationRows.filter((current) => !(
          current.subject_type === row.subject_type && current.subject_id === row.subject_id
        ));
        state.moderationRows.push(row);
        return { id: row.id, ...entry };
      }),
      updateSubjectState: vi.fn(async (_subjectType, _subjectId, updates) => updates),
      listPolicyVersions: vi.fn(async () => []),
      createPolicyVersion: vi.fn(async ({ version, policyConfig, createdBy }) => ({
        id: 42,
        version,
        policy_config: policyConfig,
        created_by: createdBy,
      })),
      activatePolicyVersion: vi.fn(async (policyId) => ({ id: policyId, active: true })),
    },
    policyService: {
      getActivePolicy: vi.fn(async () => ({ id: 1, version: "active", policy_config: {} })),
      invalidatePolicyCache: vi.fn(() => {}),
    },
    systemSettings: {
      resolveSignupMode: vi.fn(async () => state.settings.signupMode),
      getSignupModeOverride: vi.fn(async () => state.settings.signupMode),
      setSignupMode: vi.fn(async (mode) => {
        state.settings.signupMode = mode;
      }),
      resolveWaitlistUrl: vi.fn(async () => state.settings.waitlistUrl),
      getWaitlistUrlOverride: vi.fn(async () => state.settings.waitlistUrl),
      setWaitlistUrl: vi.fn(async (url) => {
        state.settings.waitlistUrl = url;
      }),
      resolveBackerClaimMode: vi.fn(async () => state.settings.backerClaimMode),
      getBackerClaimModeOverride: vi.fn(async () => state.settings.backerClaimMode),
      setBackerClaimMode: vi.fn(async (mode) => {
        state.settings.backerClaimMode = mode;
      }),
      resolveEmailSenderMode: vi.fn(async () => state.settings.emailSenderMode),
      getEmailSenderModeOverride: vi.fn(async () => state.settings.emailSenderMode),
      setEmailSenderMode: vi.fn(async (mode) => {
        state.settings.emailSenderMode = mode;
      }),
    },
    portalOpsService: {
      reapStaleEmbedJobs: vi.fn(async ({ dryRun }) => ({ dryRun, reaped: dryRun ? 0 : 2 })),
      cleanupAuthOnboarding: vi.fn(async ({ dryRun }) => ({ dryRun, deleted: dryRun ? 0 : 4 })),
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
      sendTestEmail: vi.fn(async ({ to }) => ({ ok: true, to })),
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../roraArch/models/lifecycleVisibility.js", () => ({ getAccountLifecycle: vi.fn(async () => null) }));
vi.mock("../roraArch/services/legalConsentService.js", () => ({ getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));
vi.mock("../roraArch/contracts/sessionGuard.js", () => ({
  validateSessionUser: vi.fn(async (req) => {
    req.user = { id: 123 };
    return { ok: true, user: req.user };
  }),
  clearSessionUser: vi.fn(async () => {}),
}));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: mocks.state.rateLimitAllowed, remaining: 99, resetAt: Date.now() + 60_000 })),
  getRateLimitHealth: vi.fn(async () => ({ backend: "redis", configured: true, ready: true, latencyMs: 1 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => mocks.authService);
vi.mock("../moderationArch/privilege/privilegeAccountModel.js", () => mocks.accountModel);
vi.mock("../moderationArch/privilege/privilegeManagementService.js", () => mocks.managementService);
vi.mock("../moderationArch/privilege/emergencyService.js", () => mocks.emergencyService);
vi.mock("../moderationArch/moderation/repository.js", () => mocks.repository);
vi.mock("../moderationArch/shared/audit.js", () => ({
  recordPrivilegedEvent: vi.fn(async () => {}),
  getSubjectAuditTrail: vi.fn(async () => []),
}));
vi.mock("../moderationArch/moderation/policyService.js", () => mocks.policyService);
vi.mock("../roraArch/contracts/systemSettings.js", () => mocks.systemSettings);
vi.mock("../roraArch/services/portalOpsService.js", () => mocks.portalOpsService);
vi.mock("../roraArch/services/adminOpsService.js", () => mocks.adminOpsService);
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => ({
  recordAuditEvent: vi.fn(async () => {}),
  recordAuditEventRequired: vi.fn(async () => ({ ok: true })),
}));
vi.mock("../moderationArch/emergencyMiddleware.js", () => ({
  invalidateEmergencyCache: vi.fn(() => {}),
}));

const { default: privilegeRouter } = await import("../moderationArch/privilege/privilegeRouter.js");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");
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
  mocks.state.moderationRows = [];
  mocks.state.rateLimitAllowed = true;
  mocks.state.failOpsRunInsert = false;
  mocks.state.failOpsRunUpdate = false;
  mocks.state.actor = { ...mocks.state.defaultActor };
  mocks.state.session = { ...mocks.state.defaultSession };
  mocks.state.settings = {
    signupMode: "waitlist_only",
    waitlistUrl: "https://join.rorasocial.com",
    backerClaimMode: "codes_only",
    emailSenderMode: "log",
  };
  vi.clearAllMocks();
}

describe("privileged execution route contracts", () => {
  beforeEach(resetState);

  test("support catalog is reachable on the portal path and blocks decorative runtime switches", async () => {
    const app = buildApp();
    const list = await request(app).get("/priv/support-services").set("Cookie", csrfCookie);
    expect(list.status).toBe(200);
    expect(list.body.services).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: "recommendation_engine",
        runtimeControllable: true,
        runtimeEffect: "runtime_confirmed",
      }),
      expect.objectContaining({
        id: "content_delivery",
        runtimeControllable: false,
        runtimeEffect: "catalog_policy_only",
      }),
    ]));

    const rejected = await request(app)
      .patch("/priv/support-services/content_delivery/policy")
      .set("Cookie", csrfCookie)
      .set("x-priv-csrf-token", "test-csrf")
      .send({ platformEnabled: false });
    expect(rejected.status).toBe(409);
    expect(rejected.body.errorCode).toBe("support.policy.no_runtime_consumer");
  });

  // CLOSURE PHASE — the outside-in guarantee is UNCHANGED and the input
  // contract got stricter. `platform.users.restrict` moved onto the operation
  // engine at the new `moderated_subject_mutation` risk level, which requires a
  // stated reason. Everything this test proved before it still proves: the
  // suspension state is written, sessions are revoked, and the normal
  // authenticated boundary refuses the user afterwards.
  test("a temporary restriction REQUIRES a stated reason", async () => {
    const response = await post(buildApp(), "/users/123/restrict", {
      duration: 24,
      restrictions: { reasons: ["spam"] },
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("reason_required");
    // And nothing happened: a refused restriction must not have written state.
    expect(mocks.repository.upsertSubjectState).not.toHaveBeenCalled();
  });

  test("temporary restriction blocks the user at the normal authenticated boundary", async () => {
    mocks.supabase.rpc.mockResolvedValueOnce({ data: 1, error: null });
    const app = buildApp();
    app.get("/main/protected", requireAuth, (_req, res) => res.json({ ok: true }));

    const restricted = await post(app, "/users/123/restrict", {
      duration: 24,
      restrictions: { reasons: ["spam"] },
      reason: "repeated spam reports, 24h cool-off",
    });
    expect(restricted.status).toBe(200);
    expect(restricted.body).toEqual(expect.objectContaining({
      restricted: true,
      durationHours: 24,
      sessionsRevoked: 1,
      sessionRevocationFailed: false,
    }));
    expect(mocks.repository.upsertSubjectState).toHaveBeenCalledWith(expect.objectContaining({
      visibilityState: "removed",
      decisionState: "actioned",
      metadata: expect.objectContaining({
        ban_type: "suspension",
        restriction_kind: "temporary_access_block",
      }),
    }));

    const protectedResponse = await request(app).get("/main/protected");
    expect(protectedResponse.status).toBe(403);
    expect(protectedResponse.body.code).toBe("account_suspended");
  });

  test("emergency inspection is still Root-gated after the edge recovery exception", async () => {
    mocks.state.actor = { ...mocks.state.actor, tier: "mod", username: "moderator" };
    const denied = await request(buildApp()).get("/priv/emergency/state").set("Cookie", csrfCookie);
    expect(denied.status).toBe(403);

    mocks.state.actor = { ...mocks.state.defaultActor };
    const allowed = await request(buildApp()).get("/priv/emergency/state").set("Cookie", csrfCookie);
    expect(allowed.status).toBe(200);
  });

  test("step-up attempts are actor/session keyed, rate limited, and auditable", async () => {
    mocks.state.rateLimitAllowed = false;
    const response = await post(buildApp(), "/auth/step-up", {
      password: "wrong",
      totpCode: "000000",
    });
    expect(response.status).toBe(429);
    expect(response.body.code).toBe("step_up_rate_limited");
    expect(response.headers["retry-after"]).toBeTruthy();
  });

  test("critical action stops before effect when durable run evidence cannot start", async () => {
    const app = buildApp();
    const body = {
      mode: "public",
      typedAck: "SET SIGNUP MODE",
      reason: "phase 1 durability injection",
    };
    const intentToken = await issueIntent(app, {
      action: "configure_signup_mode",
      targetType: "platform_setting",
      targetId: "signup_mode",
      scope: {
        setting: "signup_mode",
        mode: "public",
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    mocks.state.failOpsRunInsert = true;
    const response = await post(app, "/system-settings/signup-mode", { ...body, intentToken });
    expect(response.status).toBe(500);
    expect(mocks.state.settings.signupMode).toBe("waitlist_only");
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("critical action never returns success when completion evidence fails after effect", async () => {
    const app = buildApp();
    const body = {
      mode: "public",
      typedAck: "SET SIGNUP MODE",
      reason: "phase 1 durability injection",
    };
    const intentToken = await issueIntent(app, {
      action: "configure_signup_mode",
      targetType: "platform_setting",
      targetId: "signup_mode",
      scope: {
        setting: "signup_mode",
        mode: "public",
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    mocks.state.failOpsRunUpdate = true;
    const response = await post(app, "/system-settings/signup-mode", { ...body, intentToken });
    expect(response.status).toBe(500);
    expect(mocks.state.settings.signupMode).toBe("public");
    expect(mocks.state.runs[0]).toEqual(expect.objectContaining({ status: "running" }));
  });

  const highRiskExecutionRoutes = [
    {
      name: "policy create",
      path: "/policy/create",
      // R0 / F-24: the route now validates the draft against
      // `policyContract.js` BEFORE consuming the approval, so that a rejected
      // draft does not burn a single-use intent. `version: "contract-test"`
      // and an `autoFlagThresholds.harassment` field are both refused by that
      // contract, which would make this test pass on a 400 while proving
      // nothing about intents. Same treatment the confirmation blast got: the
      // body satisfies every OTHER precondition so the assertion below is
      // still the real guarantee.
      body: {
        version: "9.9.9",
        policyConfig: { autoFlagThresholds: { reportCount: 2, confidenceScore: 0.7 } },
        typedAck: "CREATE POLICY",
        reason: "operator reviewed policy config",
      },
      expectedStatus: 201,
    },
    {
      name: "policy activate",
      path: "/policy/42/activate",
      // R0 / F-24: an activation must state which active version it was
      // compared against, checked before the approval is consumed. `1` is the
      // id the mocked `getActivePolicy` returns.
      body: { typedAck: "ACTIVATE POLICY", reason: "operator reviewed active policy", expectedActivePolicyId: 1 },
    },
    {
      name: "writes-disabled emergency control",
      path: "/emergency/writes-disabled",
      body: { message: "incident containment", typedAck: "DISABLE WRITES", reason: "active incident containment" },
    },
    {
      name: "full-lockdown emergency control",
      path: "/emergency/full-lockdown",
      body: { message: "critical incident", typedAck: "FULL LOCKDOWN", reason: "critical incident containment" },
    },
    {
      name: "emergency deactivate control",
      path: "/emergency/deactivate",
      body: { typedAck: "DEACTIVATE EMERGENCY", reason: "incident resolved" },
    },
    {
      name: "mass privileged session revoke",
      path: "/emergency/mass-revoke-sessions",
      body: { typedAck: "REVOKE SESSIONS", reason: "privileged session hygiene reset" },
    },
    {
      name: "signup mode switch",
      path: "/system-settings/signup-mode",
      body: { mode: "public", typedAck: "SET SIGNUP MODE", reason: "private beta capacity update" },
    },
    {
      name: "waitlist URL update",
      path: "/system-settings/waitlist-url",
      body: { url: "https://join.rorasocial.com/waitlist", typedAck: "SET WAITLIST URL", reason: "campaign URL update" },
    },
    {
      name: "backer claim mode switch",
      path: "/system-settings/backer-claim-mode",
      body: { mode: "hybrid", typedAck: "SET BACKER CLAIM MODE", reason: "Kickstarter rollout update" },
    },
    {
      name: "email sender mode switch",
      path: "/system-settings/email-sender-mode",
      body: { mode: "resend", typedAck: "SET EMAIL SENDER MODE", reason: "transactional delivery cutover" },
    },
    {
      name: "privileged credential reset",
      path: "/accounts/33333333-3333-4333-8333-333333333333/reset-credentials",
      body: {
        newPassword: "AnotherValidPassword123!",
        resetTotp: true,
        typedAck: "RESET CREDENTIALS",
        reason: "approved credential rotation",
      },
    },
    {
      name: "confirmation blast",
      path: "/fulfillment/reservations/confirmation-blast/execute",
      // `previewPayload` is new: `high_blast` sets `previewBinding: "required"`,
      // so without one the engine refuses at 400 `preview_required` and this
      // test would never reach the intent check it exists to make.
      body: {
        limit: 2,
        typedAck: "SEND CONFIRMATION BLAST",
        reason: "operator verified recipients",
        previewPayload: { limit: 2, pending: 2, cohortFingerprint: "test-cohort", cohortSize: 2 },
      },
    },
    {
      name: "reopen blast",
      path: "/fulfillment/reservations/reopen-blast/execute",
      // R0 / C-1: this moved onto the operation engine and its `high_blast`
      // policy now requires a bound preview, exactly as the confirmation blast
      // does. `cohortIds` is the dispatch list — the adapter refuses an
      // unbound send outright rather than degrading to "inconclusive".
      body: {
        limit: 2,
        days: 30,
        typedAck: "SEND REOPEN BLAST",
        reason: "operator verified reopen window",
        previewPayload: { limit: 2, days: 30, pending: 2, cohortIds: ["1", "2"], cohortFingerprint: "test-cohort", cohortSize: 2 },
      },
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
  ];

  // CLOSURE PHASE — a note on what changed and what did not.
  //
  // `confirmation blast` and, as of R0, `reopen blast` moved onto the
  // operation engine, whose `high_blast`
  // policy checks the typed acknowledgement, the reason and the preview binding
  // BEFORE the execution intent. A body missing all four now fails on the first
  // one with a 400 rather than reaching the 403.
  //
  // That is a stronger refusal, not a weaker one — but it would let this test
  // pass while proving something trivial, so the blast's body now satisfies
  // every OTHER precondition. The assertion is therefore the real guarantee:
  // with a correct typed ack, a reason and an approved preview, the request is
  // still refused for want of an intent.
  test.each([
    ...highRiskExecutionRoutes,
  ])("$name rejects without an execution intent", async ({ path, body }) => {
    const response = await post(buildApp(), path, body);
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("execution_intent_required");
  });

  test.each([
    ...highRiskExecutionRoutes,
  ])("$name rejects a bare reusable step-up token", async ({ path, body }) => {
    const response = await post(buildApp(), path, { ...body, stepUpToken: "valid-step-up" });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("execution_intent_required");
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("bulk moderation-record purge cannot bypass individual review, even with step-up", async () => {
    for (const credentials of [{}, { stepUpToken: "valid-step-up" }]) {
      const response = await post(buildApp(), "/users/123/purge-records", {
        typedAck: "PURGE USER RECORDS", reason: "cleanup", ...credentials,
      });
      expect(response.status).toBe(409);
      expect(response.body.code).toBe("individual_record_review_required");
      expect(mocks.state.runs).toHaveLength(0);
    }
  });

  test("system controls reject password-only approval", async () => {
    const response = await post(buildApp(), "/system-settings/signup-mode", {
      mode: "public",
      typedAck: "SET SIGNUP MODE",
      reason: "private beta capacity update",
      password: "valid-password",
    });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("execution_intent_required");
    expect(mocks.state.settings.signupMode).toBe("waitlist_only");
    expect(mocks.authService.verifyPasswordOnlyStepUp).not.toHaveBeenCalled();
    expect(mocks.authService.consumeStepUpToken).not.toHaveBeenCalled();
  });

  test("emergency controls do not accept password-only approval", async () => {
    const response = await post(buildApp(), "/emergency/writes-disabled", {
      message: "incident containment",
      typedAck: "DISABLE WRITES",
      reason: "active incident containment",
      password: "valid-password",
    });

    expect(response.status).toBe(403);
    expect(response.body.code).toBe("execution_intent_required");
    expect(mocks.authService.verifyPasswordOnlyStepUp).not.toHaveBeenCalled();
  });

  test.each([
    {
      name: "reap stale embed jobs",
      path: "/ops/reap-embed-jobs",
      body: { staleMinutes: 30, dryRun: false },
      service: () => mocks.portalOpsService.reapStaleEmbedJobs,
      commandKey: "run_ops_reap_embed_jobs",
    },
    {
      name: "cleanup auth onboarding",
      path: "/ops/cleanup-auth-onboarding",
      body: { daysCodes: 14, dryRun: false },
      service: () => mocks.portalOpsService.cleanupAuthOnboarding,
      commandKey: "run_ops_cleanup_auth_onboarding",
    },
  ])("$name executes through the curated ops run ledger", async ({ path, body, service, commandKey }) => {
    const response = await post(buildApp(), path, body);
    expect(response.status).toBe(200);
    expect(response.body.runId).toBeTruthy();
    expect(service()).toHaveBeenCalledWith(expect.objectContaining({ dryRun: false }));
    const run = mocks.state.runs.find((entry) => entry.id === response.body.runId);
    expect(run?.command_key).toBe(commandKey);
    expect(run?.status).toBe("success");
  });

  test("mail test send executes through the configured admin ops service", async () => {
    const response = await post(buildApp(), "/mail/test-send", {
      to: "operator@example.com",
      subject: "Portal test",
    });
    expect(response.status).toBe(200);
    expect(mocks.adminOpsService.sendTestEmail).toHaveBeenCalledWith({
      to: "operator@example.com",
      subject: "Portal test",
    });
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

  test("admin account creation uses an action-bound intent and run ledger", async () => {
    const app = buildApp();
    const body = {
      username: "new-admin",
      password: "ValidPassword123!",
      tier: "admin",
      ipAllowlist: ["203.0.113.20"],
      typedAck: "CREATE ADMIN ACCOUNT",
      reason: "approved coverage change",
    };
    const intentToken = await issueIntent(app, {
      action: "promote_admin",
      targetType: "privileged_account",
      targetId: "new:new-admin",
      scope: {
        username: "new-admin",
        tier: "admin",
        linkedUserId: null,
        ipAllowlist: ["203.0.113.20"],
        passwordProvided: true,
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    const response = await post(app, "/accounts/create", { ...body, intentToken });
    expect(response.status).toBe(201);
    expect(response.body.runId).toBeTruthy();
    expect(mocks.managementService.createAccount).toHaveBeenCalled();
    const run = mocks.state.runs.find((entry) => entry.id === response.body.runId);
    expect(run?.command_key).toBe("promote_admin");
    expect(run?.status).toBe("success");
  });

  test("admin account revoke uses an action-bound intent and run ledger", async () => {
    const app = buildApp();
    const targetAccountId = "77777777-7777-4777-8777-777777777777";
    const target = {
      id: targetAccountId,
      username: "target-admin",
      tier: "admin",
      status: "active",
      ip_allowlist: [],
    };
    mocks.accountModel.getAccountById.mockResolvedValue(target);
    const body = {
      typedAck: "REVOKE ADMIN ACCOUNT",
      reason: "access no longer required",
    };
    const intentToken = await issueIntent(app, {
      action: "revoke_admin",
      targetType: "privileged_account",
      targetId: targetAccountId,
      scope: {
        targetAccountId,
        targetTier: "admin",
        targetUsername: "target-admin",
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    const response = await post(app, `/accounts/${targetAccountId}/revoke`, { ...body, intentToken });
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
    const targetAccountId = "33333333-3333-4333-8333-333333333333";
    const intentToken = await issueIntent(app, {
      action: "revoke_sessions",
      targetType: "privileged_session",
      targetId: targetSessionId,
      scope: { targetAccountId, targetSessionId },
    });
    const response = await post(app, `/sessions/${targetSessionId}/revoke`, { intentToken });
    expect(response.status).toBe(200);
    expect(mocks.authService.invalidateSession).toHaveBeenCalledTimes(1);
    expect(mocks.authService.invalidateSession).toHaveBeenCalledWith(targetSessionId);
    expect(mocks.authService.invalidateAllSessions).not.toHaveBeenCalled();
  });

  test("main user ban waits for Rora session revocation", async () => {
    mocks.supabase.rpc.mockResolvedValueOnce({ data: 2, error: null });

    const response = await post(buildApp(), "/users/123/ban", {
      reason: "policy_violation",
    });

    expect(response.status).toBe(200);
    expect(mocks.repository.upsertSubjectState).toHaveBeenCalledWith(expect.objectContaining({
      subjectType: "user_profile",
      subjectId: "123",
      visibilityState: "removed",
      metadata: { ban_type: "permanent" },
    }));
    expect(mocks.supabase.rpc).toHaveBeenCalledWith("revoke_user_sessions", {
      p_user_id: 123,
    });
    // 2.2.19k S3: and every device link of the account ends, so no device can switch back into it.
    expect(mocks.supabase.rpc).toHaveBeenCalledWith("account_device_revoke_account_v1", {
      p_user: 123, p_reason: "account_restricted", p_keep_device: null,
    });
    expect(response.body).toEqual(expect.objectContaining({
      banned: true,
      sessionsRevoked: 2,
      sessionRevocationFailed: false,
    }));
  });

  test("main user suspension waits for Rora session revocation", async () => {
    mocks.supabase.rpc.mockResolvedValueOnce({ data: 1, error: null });

    const response = await post(buildApp(), "/users/123/suspend", {
      reason: "temporary_review",
      duration_days: 3,
    });

    expect(response.status).toBe(200);
    expect(mocks.repository.upsertSubjectState).toHaveBeenCalledWith(expect.objectContaining({
      subjectType: "user_profile",
      subjectId: "123",
      visibilityState: "removed",
      metadata: expect.objectContaining({ ban_type: "suspension" }),
    }));
    expect(mocks.supabase.rpc).toHaveBeenCalledWith("revoke_user_sessions", {
      p_user_id: 123,
    });
    // 2.2.19k S3: and every device link of the account ends, so no device can switch back into it.
    expect(mocks.supabase.rpc).toHaveBeenCalledWith("account_device_revoke_account_v1", {
      p_user: 123, p_reason: "account_restricted", p_keep_device: null,
    });
    expect(response.body).toEqual(expect.objectContaining({
      suspended: true,
      duration_days: 3,
      sessionsRevoked: 1,
      sessionRevocationFailed: false,
    }));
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

  test("backer code batch rejects an expired intent", async () => {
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
      approval: { typedAck: body.typedAck, reason: body.reason },
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope,
    });
    mocks.state.intents[0].expires_at = new Date(Date.now() - 1000).toISOString();
    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(403);
    expect(response.body.code).toBe("intent_expired");
  });

  test("failed execution marks run failed", async () => {
    const app = buildApp();
    mocks.adminOpsService.generateBackerCodeBatch.mockRejectedValueOnce(
      Object.assign(new Error("batch failed"), { status: 503 }),
    );
    const body = {
      count: 2,
      tier: "kickstarter_gradient",
      source: "contract_test",
      typedAck: "GENERATE BACKER CODES",
      reason: "operator verified code count",
    };
    const intentToken = await issueIntent(app, {
      action: "generate_backer_code_batch",
      targetType: "platform",
      targetId: "backer_claim_codes",
      scope: {
        count: 2,
        tier: "kickstarter_gradient",
        source: "contract_test",
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    const response = await post(app, "/fulfillment/backer-codes/generate", { ...body, intentToken });
    expect(response.status).toBe(503);
    expect(mocks.state.runs[0]?.status).toBe("failed");
    expect(mocks.state.runs[0]?.error?.message).toBe("batch failed");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// R0 — the repairs, exercised over the real routes with safe dependencies
// ═══════════════════════════════════════════════════════════════════════════

describe("R0 / F-24 — a policy draft is validated before anything is created", () => {
  beforeEach(resetState);

  test("an untouched editor's empty config is refused, and no run is started", async () => {
    const app = buildApp();
    const response = await post(app, "/policy/create", {
      version: "9.9.9",
      policyConfig: {},
      typedAck: "CREATE POLICY",
      reason: "operator reviewed policy config",
    });

    expect(response.status).toBe(400);
    expect(response.body.code).toBe("policy_invalid");
    expect(response.body.errors[0].message).toMatch(/discards every tuned value/);
    // Rejected BEFORE the approval is consumed, so no intent is burned and no
    // durable run is opened for a draft that was never valid.
    expect(mocks.state.runs).toHaveLength(0);
    expect(mocks.repository.createPolicyVersion).not.toHaveBeenCalled();
  });

  test("an unrecognised section and an out-of-range value are both reported", async () => {
    const response = await post(buildApp(), "/policy/create", {
      version: "9.9.9",
      policyConfig: { autoFlagThresholds: { confidenceScore: 4 }, madeUpSection: {} },
      typedAck: "CREATE POLICY",
      reason: "operator reviewed policy config",
    });

    expect(response.status).toBe(400);
    const paths = response.body.errors.map((entry) => entry.path);
    expect(paths).toContain("autoFlagThresholds.confidenceScore");
    expect(paths).toContain("madeUpSection");
  });

  test("a non-semver version label is refused", async () => {
    const response = await post(buildApp(), "/policy/create", {
      version: "next",
      policyConfig: { autoFlagThresholds: { reportCount: 2 } },
      typedAck: "CREATE POLICY",
      reason: "operator reviewed policy config",
    });
    expect(response.status).toBe(400);
    expect(response.body.errors.some((entry) => entry.path === "version")).toBe(true);
  });

  test("a valid draft still requires an execution intent, and then creates an INACTIVE version", async () => {
    const app = buildApp();
    const body = {
      version: "9.9.9",
      policyConfig: { autoFlagThresholds: { reportCount: 2, confidenceScore: 0.7 } },
      typedAck: "CREATE POLICY",
      reason: "operator reviewed policy config",
    };

    const withoutIntent = await post(app, "/policy/create", body);
    expect(withoutIntent.status).toBe(403);
    expect(withoutIntent.body.code).toBe("execution_intent_required");

    // The scope must be EXACTLY what the route computes — `{version,
    // policyConfig, approval}`. An extra key changes the canonical hash and
    // `consumeIntent` refuses, which is the binding working.
    const intentToken = await issueIntent(app, {
      action: "create_policy_version",
      targetType: "policy",
      targetId: body.version,
      scope: {
        version: body.version,
        policyConfig: body.policyConfig,
        approval: { typedAck: body.typedAck, reason: body.reason },
      },
    });
    const created = await post(app, "/policy/create", { ...body, intentToken });
    expect(created.status).toBe(201);
    // Drafting is separate from activation: the repository mock records what
    // was written, and `is_active` is never part of it.
    expect(mocks.repository.createPolicyVersion).toHaveBeenCalledWith(
      expect.objectContaining({ version: "9.9.9" }),
    );
    expect(mocks.repository.activatePolicyVersion).not.toHaveBeenCalled();
  });
});

describe("R0 / F-24 — activation requires a current comparison basis", () => {
  beforeEach(resetState);

  test("an activation that states no basis is refused", async () => {
    const response = await post(buildApp(), "/policy/42/activate", {
      typedAck: "ACTIVATE POLICY",
      reason: "operator reviewed active policy",
    });
    expect(response.status).toBe(400);
    expect(response.body.code).toBe("comparison_basis_required");
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("a basis that no longer matches the active policy is refused, with the current difference", async () => {
    const response = await post(buildApp(), "/policy/42/activate", {
      typedAck: "ACTIVATE POLICY",
      reason: "operator reviewed active policy",
      // The mocked active policy is id 1; this operator diffed against 999.
      expectedActivePolicyId: 999,
    });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe("comparison_basis_stale");
    expect(response.body.activePolicyId).toBe(1);
    expect(mocks.repository.activatePolicyVersion).not.toHaveBeenCalled();
    expect(mocks.state.runs).toHaveLength(0);
  });

  test("a current basis proceeds through the normal intent gate", async () => {
    const app = buildApp();
    const body = { typedAck: "ACTIVATE POLICY", reason: "operator reviewed active policy", expectedActivePolicyId: 1 };
    const intentToken = await issueIntent(app, {
      action: "activate_policy",
      targetType: "policy",
      targetId: "42",
      scope: { policyId: "42", approval: { typedAck: body.typedAck, reason: body.reason }, expectedActivePolicyId: "1" },
    });
    const response = await post(app, "/policy/42/activate", { ...body, intentToken });
    expect(response.status).toBe(200);
    expect(mocks.repository.activatePolicyVersion).toHaveBeenCalledWith("42");
    expect(response.body.appliedDiff).toBeTruthy();
  });
});

describe("R0 / C-1 — the reopen blast will not send without an approved cohort", () => {
  beforeEach(resetState);

  test("an execute with no bound preview is refused before any effect", async () => {
    const app = buildApp();
    const body = {
      limit: 2,
      days: 30,
      typedAck: "SEND REOPEN BLAST",
      reason: "operator verified reopen window",
    };
    const intentToken = await issueIntent(app, {
      action: "execute_username_reopen_blast",
      targetType: "platform",
      targetId: "username_reservations",
      scope: { limit: 2, days: 30, approval: { typedAck: body.typedAck, reason: body.reason } },
    });

    const response = await post(app, "/fulfillment/reservations/reopen-blast/execute", { ...body, intentToken });

    // The engine refuses a `high_blast` with no preview binding. Whichever
    // refusal lands first, the guarantee is the same and it is the one that
    // matters: no mail was dispatched.
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(mocks.adminOpsService.executeReservationReopenBlast).not.toHaveBeenCalledWith(
      expect.objectContaining({ dryRun: false }),
    );
  });

  test("the dry run still needs no intent and sends nothing", async () => {
    const response = await post(buildApp(), "/fulfillment/reservations/reopen-blast/execute", {
      limit: 2, days: 30, dryRun: true,
    });
    expect(response.status).toBe(200);
    const calls = mocks.adminOpsService.executeReservationReopenBlast.mock.calls;
    expect(calls.length).toBeGreaterThan(0);
    expect(calls.every(([args]) => args.dryRun === true)).toBe(true);
  });
});

describe("R0 / C-7 — the restore tier gate applies to both subject branches", () => {
  beforeEach(resetState);

  test("a restore is refused for an actor without restore_content_own, and nothing is written", async () => {
    // `restore_content_own` is `mod`, so drop the actor below every tier.
    mocks.state.actor = { ...mocks.state.actor, tier: "none" };
    const app = buildApp();

    for (const subjectType of ["post", "seed_asset"]) {
      const response = await post(app, "/actions/restore", { subjectType, subjectId: "s-1" });
      expect(response.status, `${subjectType} was not refused`).toBe(403);
    }

    // The seed-asset branch used to skip the gate entirely; the denial now
    // happens on both paths BEFORE either helper runs, so no moderation state
    // was written on either.
    expect(mocks.repository.updateSubjectState).not.toHaveBeenCalled();
    expect(mocks.state.moderationRows).toHaveLength(0);
    mocks.state.actor = { ...mocks.state.defaultActor };
  });
});
