import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const account = {
    id: "11111111-1111-4111-8111-111111111111",
    username: "root",
    tier: "root",
    status: "active",
    password_hash: "hash",
    ip_allowlist: [],
  };
  return {
    account,
    currentAccount: account,
    passwordValid: true,
    totpValid: true,
    audit: {
      recordAuditEventRequired: vi.fn(async () => ({ ok: true })),
      recordAuditEvent: vi.fn(async () => ({ ok: true })),
    },
    accountModel: {
      getAccountByUsername: vi.fn(async () => mocks.currentAccount),
      verifyPassword: vi.fn(async () => mocks.passwordValid),
      getDecryptedTotpSecret: vi.fn(() => "secret"),
      verifyTotp: vi.fn(() => mocks.totpValid),
      suspendAccount: vi.fn(async () => {}),
    },
  };
});

vi.mock("../shared/db.js", () => ({ supabase: { from: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({
  rateLimitKeyed: vi.fn(async () => ({ allowed: true, remaining: 4, resetAt: Date.now() + 60_000 })),
  resetRateLimitKey: vi.fn(async () => {}),
}));
vi.mock("../moderationArch/privilege/privilegeAccountModel.js", () => mocks.accountModel);
vi.mock("../moderationArch/privilege/privilegeAuditService.js", () => mocks.audit);

const { authenticate } = await import("../moderationArch/privilege/privilegeAuthService.js");

async function rejectedLogin() {
  return authenticate({
    username: "root",
    password: "wrong-or-right",
    totpCode: "123456",
    ipAddress: "203.0.113.10",
    userAgent: "phase-1-test",
  });
}

function expectTruthfulFailure(reason, targetId = null) {
  expect(mocks.audit.recordAuditEventRequired).toHaveBeenCalledWith(expect.objectContaining({
    actorKind: "unauthenticated",
    actorAccountId: null,
    actorTier: null,
    actionType: "login_failed",
    targetId,
    payload: expect.objectContaining({ username: "root", reason }),
  }));
}

describe("failed privileged login audit", () => {
  beforeEach(() => {
    mocks.currentAccount = { ...mocks.account };
    mocks.passwordValid = true;
    mocks.totpValid = true;
    vi.clearAllMocks();
  });

  test("unknown account attempt is durably represented", async () => {
    mocks.currentAccount = null;
    await expect(rejectedLogin()).rejects.toMatchObject({ status: 401 });
    expectTruthfulFailure("account_not_found");
  });

  test("bad password attempt is durably represented", async () => {
    mocks.passwordValid = false;
    await expect(rejectedLogin()).rejects.toMatchObject({ status: 401 });
    expectTruthfulFailure("bad_password", mocks.account.id);
  });

  test("bad TOTP attempt is durably represented", async () => {
    mocks.totpValid = false;
    await expect(rejectedLogin()).rejects.toMatchObject({ status: 401 });
    expectTruthfulFailure("bad_totp", mocks.account.id);
  });

  test("inactive/locked account attempt is durably represented", async () => {
    mocks.currentAccount = { ...mocks.account, status: "suspended" };
    await expect(rejectedLogin()).rejects.toMatchObject({ status: 401 });
    expectTruthfulFailure("account_inactive", mocks.account.id);
  });

  test("an audit outage cannot be mistaken for a normally recorded denial", async () => {
    mocks.currentAccount = null;
    mocks.audit.recordAuditEventRequired.mockRejectedValueOnce(
      Object.assign(new Error("audit unavailable"), { status: 503, code: "privilege_audit_unavailable" }),
    );
    await expect(rejectedLogin()).rejects.toMatchObject({ status: 503, code: "privilege_audit_unavailable" });
  });
});
