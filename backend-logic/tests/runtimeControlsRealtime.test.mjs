import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    emergency: { state: "normal", message: null },
    emergencyLookupMode: "success",
    emergencyReadCount: 0,
    emergencyDeferred: null,
    policy: {
      id: "policy-one",
      version: "1.0.0",
      policy_config: { classifiers: { textPatternMatching: true } },
      is_active: true,
    },
    accountModeration: null,
  };

  class EmergencyQuery {
    select() {
      return this;
    }

    eq() {
      return this;
    }

    single() {
      state.emergencyReadCount += 1;
      if (state.emergencyLookupMode === "hang") return new Promise(() => {});
      if (state.emergencyLookupMode === "deferred") return state.emergencyDeferred;
      if (state.emergencyLookupMode === "error") {
        return Promise.resolve({
          data: null,
          error: { code: "PGRST_TIMEOUT", message: "database did not respond" },
        });
      }
      return Promise.resolve({ data: state.emergency, error: null });
    }
  }

  class AccountModerationQuery {
    select() {
      return this;
    }

    eq() {
      return this;
    }

    order() {
      return this;
    }

    limit() {
      return Promise.resolve({
        data: state.accountModeration ? [state.accountModeration] : [],
        error: null,
      });
    }

    update(payload) {
      state.accountModeration = {
        ...(state.accountModeration || {}),
        ...payload,
      };
      return this;
    }

    maybeSingle() {
      return Promise.resolve({ data: state.accountModeration, error: null });
    }

    then(resolve, reject) {
      return Promise.resolve({ data: state.accountModeration, error: null }).then(resolve, reject);
    }
  }

  return {
    state,
    supabase: {
      from(table) {
        if (table === "platform_emergency_state") {
          return new EmergencyQuery();
        }
        if (table === "moderation_subject_state") {
          return new AccountModerationQuery();
        }
        // The account checks requireAuth gained after this suite was written
        // (the eligibility row, the deletion lifecycle, a parent's time limit):
        // an eligible adult account with nothing pending and no parent link.
        if (["rora", "account_deletion_requests", "parent_link_controls"].includes(table)) {
          const rows = table === "rora" ? { birth_date: "1990-01-15", eligibility_review_required: false } : null;
          const q = { select: () => q, eq: () => q, in: () => q, gte: () => q, order: () => q, limit: () => q,
            maybeSingle: async () => ({ data: rows, error: null }), then: (resolve, reject) => Promise.resolve({ data: rows ? [rows] : [], error: null }).then(resolve, reject) };
          return q;
        }
        throw new Error(`Unexpected table ${table}`);
      },
    },
    repository: {
      getActivePolicy: vi.fn(async () => state.policy),
    },
    sessionGuard: {
      validateSessionUser: vi.fn(async (req) => {
        req.user = req.session?.user;
        return { ok: true, user: req.session?.user, source: "test" };
      }),
      clearSessionUser: vi.fn(async (req) => {
        delete req.user;
        if (req.session) delete req.session.user;
      }),
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../moderationArch/moderation/repository.js", () => mocks.repository);
vi.mock("../roraArch/contracts/sessionGuard.js", () => mocks.sessionGuard);
// Legal acceptance is current (requireAuth checks it before the moderation state).
vi.mock("../roraArch/services/legalConsentService.js", async (importOriginal) => ({ ...(await importOriginal()), getLegalStatusForUser: vi.fn(async () => ({ acceptedAll: true })) }));

const {
  default: emergencyMiddleware,
  classifyEmergencyRequest,
  emergencyStateRuntimeConfig,
  invalidateEmergencyCache,
} = await import("../moderationArch/emergencyMiddleware.js");
const policyService = await import("../moderationArch/moderation/policyService.js");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");

function responseDouble() {
  return {
    status: vi.fn(function status() {
      return this;
    }),
    json: vi.fn(function json() {
      return this;
    }),
    setHeader: vi.fn(function setHeader() {
      return this;
    }),
  };
}

function authedRequest(userId = 123) {
  return {
    session: {
      user: {
        id: userId,
        username: "live-target",
      },
    },
  };
}

describe("runtime admin controls apply from database on the next operation", () => {
  beforeEach(() => {
    mocks.state.emergency = { state: "normal", message: null };
    mocks.state.emergencyLookupMode = "success";
    mocks.state.emergencyReadCount = 0;
    mocks.state.emergencyDeferred = null;
    mocks.state.accountModeration = null;
    mocks.state.policy = {
      id: "policy-one",
      version: "1.0.0",
      policy_config: { classifiers: { textPatternMatching: true } },
      is_active: true,
    };
    invalidateEmergencyCache();
    vi.clearAllMocks();
  });

  test("emergency request matrix preserves ordinary reads, write containment, and only the Root recovery chain", () => {
    expect(classifyEmergencyRequest({
      state: "normal", databaseAvailable: true, method: "POST",
    })).toMatchObject({ allow: true, reason: "normal" });

    expect(classifyEmergencyRequest({
      state: "writes_disabled", databaseAvailable: true, method: "GET",
    })).toMatchObject({ allow: true, reason: "read_allowed" });
    expect(classifyEmergencyRequest({
      state: "writes_disabled", databaseAvailable: true, method: "POST",
    })).toMatchObject({ allow: false, reason: "writes_disabled" });
    expect(classifyEmergencyRequest({
      state: "writes_disabled", databaseAvailable: true, method: "POST", portalPath: "/actions/remove",
    })).toMatchObject({ allow: true, reason: "portal_operations_during_write_containment" });

    expect(classifyEmergencyRequest({
      state: "full_lockdown", databaseAvailable: true, method: "POST", portalPath: "/emergency/deactivate",
    })).toMatchObject({ allow: true, reason: "portal_recovery" });
    expect(classifyEmergencyRequest({
      state: "full_lockdown", databaseAvailable: true, method: "POST", portalPath: "/auth/execution-intent/issue",
    })).toMatchObject({ allow: true, reason: "portal_recovery" });
    expect(classifyEmergencyRequest({
      state: "full_lockdown", databaseAvailable: true, method: "GET", portalPath: "/emergency",
    })).toMatchObject({ allow: true, reason: "portal_recovery" });
    expect(classifyEmergencyRequest({
      state: "full_lockdown", databaseAvailable: true, method: "POST", portalPath: "/system-settings/signup-mode",
    })).toMatchObject({ allow: false, reason: "platform_lockdown" });
    expect(classifyEmergencyRequest({
      state: "full_lockdown", databaseAvailable: true, method: "GET",
    })).toMatchObject({ allow: false, reason: "platform_lockdown" });

    expect(classifyEmergencyRequest({
      state: "normal", databaseAvailable: false, method: "POST", portalPath: "/emergency/deactivate",
    })).toMatchObject({ allow: true, reason: "portal_recovery" });
    expect(classifyEmergencyRequest({
      state: "normal", databaseAvailable: false, method: "GET",
    })).toMatchObject({ allow: false, reason: "database_unavailable" });
  });

  test("emergency middleware caches reads and applies invalidated state on the next request", async () => {
    const firstNext = vi.fn();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, responseDouble(), firstNext);
    expect(firstNext).toHaveBeenCalledTimes(1);
    expect(mocks.state.emergencyReadCount).toBe(1);

    mocks.state.emergency = { state: "writes_disabled", message: "writes paused" };
    const cachedNext = vi.fn();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, responseDouble(), cachedNext);
    expect(cachedNext).toHaveBeenCalledTimes(1);
    expect(mocks.state.emergencyReadCount).toBe(1);

    invalidateEmergencyCache();
    const blockedRes = responseDouble();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, blockedRes, vi.fn());
    expect(blockedRes.status).toHaveBeenCalledWith(503);
    expect(blockedRes.json).toHaveBeenCalledWith(expect.objectContaining({ code: "writes_disabled" }));
    expect(mocks.state.emergencyReadCount).toBe(2);

    mocks.state.emergency = { state: "normal", message: null };
    invalidateEmergencyCache(mocks.state.emergency);
    const finalNext = vi.fn();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, responseDouble(), finalNext);
    expect(finalNext).toHaveBeenCalledTimes(1);
    expect(mocks.state.emergencyReadCount).toBe(2);
  });

  test("database errors open a circuit and return a structured 503 without repeated reads", async () => {
    mocks.state.emergencyLookupMode = "error";
    const firstRes = responseDouble();
    const firstNext = vi.fn();
    await emergencyMiddleware(
      { method: "GET", path: "/rora/main/feed", requestId: "request-one" },
      firstRes,
      firstNext,
    );

    expect(firstNext).not.toHaveBeenCalled();
    expect(firstRes.status).toHaveBeenCalledWith(503);
    expect(firstRes.json).toHaveBeenCalledWith(expect.objectContaining({
      code: "database_unavailable",
      dependency: "supabase_database",
      requestId: "request-one",
      retryable: true,
    }));
    expect(mocks.state.emergencyReadCount).toBe(1);

    const secondRes = responseDouble();
    await emergencyMiddleware(
      { method: "GET", path: "/rora/main/feed", requestId: "request-two" },
      secondRes,
      vi.fn(),
    );
    expect(secondRes.status).toHaveBeenCalledWith(503);
    expect(mocks.state.emergencyReadCount).toBe(1);
  });

  test("concurrent requests share one emergency-state refresh", async () => {
    let resolveLookup;
    mocks.state.emergencyLookupMode = "deferred";
    mocks.state.emergencyDeferred = new Promise((resolve) => {
      resolveLookup = resolve;
    });

    const nextCalls = [vi.fn(), vi.fn(), vi.fn()];
    const requests = nextCalls.map((next, index) => emergencyMiddleware(
      { method: "GET", path: "/rora/main/feed", requestId: `parallel-${index}` },
      responseDouble(),
      next,
    ));
    await Promise.resolve();

    expect(mocks.state.emergencyReadCount).toBe(1);
    resolveLookup({ data: { state: "normal", message: null }, error: null });
    await Promise.all(requests);

    for (const next of nextCalls) expect(next).toHaveBeenCalledTimes(1);
    expect(mocks.state.emergencyReadCount).toBe(1);
  });

  test("a stalled emergency-state read is bounded by the lookup deadline", async () => {
    vi.useFakeTimers();
    try {
      mocks.state.emergencyLookupMode = "hang";
      const response = responseDouble();
      const next = vi.fn();
      const request = emergencyMiddleware(
        { method: "GET", path: "/rora/main/feed", requestId: "timeout-request" },
        response,
        next,
      );

      await vi.advanceTimersByTimeAsync(emergencyStateRuntimeConfig.lookupTimeoutMs + 1);
      await request;

      expect(next).not.toHaveBeenCalled();
      expect(response.status).toHaveBeenCalledWith(503);
      expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
        code: "database_unavailable",
        requestId: "timeout-request",
      }));
      expect(mocks.state.emergencyReadCount).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  test("moderation policy service reads the active policy on every decision", async () => {
    expect((await policyService.getActivePolicy()).id).toBe("policy-one");

    mocks.state.policy = {
      id: "policy-two",
      version: "2.0.0",
      policy_config: { classifiers: { textPatternMatching: false } },
      is_active: true,
    };

    expect((await policyService.getActivePolicy()).id).toBe("policy-two");
    expect(mocks.repository.getActivePolicy).toHaveBeenCalledTimes(2);
  });

  test("account bans are enforced on the next authenticated platform request", async () => {
    const firstNext = vi.fn();
    await requireAuth(authedRequest(), responseDouble(), firstNext);
    expect(firstNext).toHaveBeenCalledTimes(1);

    mocks.state.accountModeration = {
      visibility_state: "removed",
      metadata: { ban_type: "permanent" },
    };

    const blockedRes = responseDouble();
    const blockedNext = vi.fn();
    await requireAuth(authedRequest(), blockedRes, blockedNext);

    expect(blockedNext).not.toHaveBeenCalled();
    expect(blockedRes.status).toHaveBeenCalledWith(403);
    expect(blockedRes.json).toHaveBeenCalledWith(expect.objectContaining({
      code: "account_banned",
    }));
    expect(mocks.sessionGuard.clearSessionUser).toHaveBeenCalledTimes(1);
  });

  test("account suspensions are enforced on the next authenticated platform request", async () => {
    const suspendedUntil = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    mocks.state.accountModeration = {
      visibility_state: "removed",
      metadata: { ban_type: "suspension", suspended_until: suspendedUntil },
    };

    const blockedRes = responseDouble();
    await requireAuth(authedRequest(), blockedRes, vi.fn());

    expect(blockedRes.status).toHaveBeenCalledWith(403);
    expect(blockedRes.json).toHaveBeenCalledWith(expect.objectContaining({
      code: "account_suspended",
      suspended_until: suspendedUntil,
      appeal_eligible: true,
    }));
  });
});
