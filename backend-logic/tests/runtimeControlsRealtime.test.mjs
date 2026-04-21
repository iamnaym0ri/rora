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

  return {
    state,
    supabase: {
      from(table) {
        expect(table).toBe("platform_emergency_state");
        return new EmergencyQuery();
      },
    },
    repository: {
      getActivePolicy: vi.fn(async () => state.policy),
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: mocks.supabase }));
vi.mock("../moderationArch/moderation/repository.js", () => mocks.repository);

const { default: emergencyMiddleware } = await import("../moderationArch/emergencyMiddleware.js");
const policyService = await import("../moderationArch/moderation/policyService.js");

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

describe("runtime admin controls apply from database on the next operation", () => {
  beforeEach(() => {
    mocks.state.emergency = { state: "normal", message: null };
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
});
