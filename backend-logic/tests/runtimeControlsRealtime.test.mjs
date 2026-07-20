import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const state = {
    emergency: { state: "normal", message: null },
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

const { default: emergencyMiddleware } = await import("../moderationArch/emergencyMiddleware.js");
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
    mocks.state.accountModeration = null;
    mocks.state.policy = {
      id: "policy-one",
      version: "1.0.0",
      policy_config: { classifiers: { textPatternMatching: true } },
      is_active: true,
    };
    vi.clearAllMocks();
  });

  test("emergency middleware reads the current database state on each request", async () => {
    const firstNext = vi.fn();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, responseDouble(), firstNext);
    expect(firstNext).toHaveBeenCalledTimes(1);

    mocks.state.emergency = { state: "writes_disabled", message: "writes paused" };
    const blockedRes = responseDouble();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, blockedRes, vi.fn());
    expect(blockedRes.status).toHaveBeenCalledWith(503);
    expect(blockedRes.json).toHaveBeenCalledWith(expect.objectContaining({ code: "writes_disabled" }));

    mocks.state.emergency = { state: "normal", message: null };
    const finalNext = vi.fn();
    await emergencyMiddleware({ method: "POST", path: "/rora/main/posts" }, responseDouble(), finalNext);
    expect(finalNext).toHaveBeenCalledTimes(1);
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
