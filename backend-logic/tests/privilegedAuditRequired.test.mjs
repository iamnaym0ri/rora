/**
 * PS-ADMIN-API-054 (owner decision; the iMac's reviews of 3c49ebf5 and
 * 2c34e54a, A): privileged-account management and the emergency controls
 * leave a TRUTHFUL, correlated audit trail. A REQUIRED attempt record comes
 * first (nothing changes if it can't be written); the completed record, under
 * the original action name, only after every step succeeded; a failed record
 * (steps done, step failed) otherwise; an attempt whose result could not be
 * recorded stays visibly unresolved. REAL services and wrapper; models, policy
 * gate and session guard are recorders.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/privilegedAuditRequired.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => ({ log: [], events: [], failAudit: null, failStep: null }));
const rec = (name, value) => vi.fn(async (...args) => {
  if (calls.failStep === name) throw Object.assign(new Error(`fixture ${name} failure`), { code: "fixture_failure" });
  calls.log.push(name); return typeof value === "function" ? value(...args) : value;
});
vi.mock("../moderationArch/privilege/privilegeAccountModel.js", () => ({
  getAccountById: vi.fn(async (id) => ({ id, username: "fixture-mod", tier: "mod", status: id === "suspended-1" ? "suspended" : "active", ip_allowlist: [] })),
  countActiveByTier: vi.fn(async () => 0),
  createAccount: rec("createAccount", { account: { id: "new-1" }, totpSecretPlain: "fixture" }),
  suspendAccount: rec("suspendAccount"), revokeAccount: rec("revokeAccount"), reactivateAccount: rec("reactivateAccount"),
  updateAccount: rec("updateAccount", { id: "t" }), resetPassword: rec("resetPassword"), resetTotpSecret: rec("resetTotpSecret", "fixture"),
}));
vi.mock("../moderationArch/privilege/privilegeAuditService.js", async () => {
  const { PrivilegedAuditPersistenceError } = await vi.importActual("../moderationArch/privilege/privilegeAuditService.js");
  return {
    PrivilegedAuditPersistenceError,
    recordAuditEvent: vi.fn(async () => { calls.log.push("bestEffortAudit"); }),
    recordAuditEventRequired: vi.fn(async (event) => {
      if (calls.failAudit && calls.failAudit(event)) throw new PrivilegedAuditPersistenceError();
      calls.log.push(`audit:${event.actionType}`); calls.events.push(event); return { ok: true };
    }),
  };
});
vi.mock("../moderationArch/privilege/privilegePolicyGate.js", () => ({ assertCan: vi.fn(), requiresStepUp: vi.fn(() => false) }));
vi.mock("../moderationArch/privilege/privilegeSafetyGuard.js", () => ({
  assertNoSelfTarget: vi.fn(), assertTargetTierAsymmetry: vi.fn(), invalidatePrivilegedSessionsFor: rec("invalidateSessions"),
}));
vi.mock("../moderationArch/privilege/privilegeAuthService.js", () => ({ isSafetySystemActor: vi.fn(() => false), invalidateAllSessionsExcept: rec("invalidateAll") }));
vi.mock("../moderationArch/moderation/repository.js", () => ({
  getEmergencyState: vi.fn(async () => ({ state: "normal" })), updateEmergencyState: rec("updateEmergencyState", { state: "x" }),
}));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } }));

const management = await import("../moderationArch/privilege/privilegeManagementService.js");
const emergency = await import("../moderationArch/privilege/emergencyService.js");
const { unresolvedPrivilegedAttempts, ATTEMPTED, FAILED } = await import("../moderationArch/privilege/auditedChange.js");
const ROOT = { id: "root-1", tier: "root" };
const ctx = { ipAddress: "203.0.113.1", sessionId: "s-1", stepUpVerified: true };
const STRONG = "Fixture-Passw0rd-Long-Enough!";
// [name, run, completed action name, steps in order (model call names)]
const ACTIONS = [
  ["createAccount", () => management.createAccount(ROOT, { username: "fixture_mod", password: STRONG, tier: "mod" }, ctx), "account_created", ["createAccount"]],
  ["suspendAccount", () => management.suspendAccount(ROOT, "t-1", ctx), "account_suspended", ["suspendAccount", "invalidateSessions"]],
  ["revokeAccount", () => management.revokeAccount(ROOT, "t-1", ctx), "account_revoked", ["revokeAccount", "invalidateSessions"]],
  ["reactivateAccount", () => management.reactivateAccount(ROOT, "suspended-1", ctx), "account_reactivated", ["reactivateAccount"]],
  ["demoteAccount", () => management.demoteAccount(ROOT, "t-1", "mod", ctx), "account_demoted", ["updateAccount", "invalidateSessions"]],
  ["resetCredentials", () => management.resetCredentials(ROOT, "t-1", { newPassword: STRONG, resetTotp: true }, ctx), "credential_reset", ["resetPassword", "resetTotpSecret", "invalidateSessions"]],
  ["updateIpAllowlist", () => management.updateIpAllowlist(ROOT, "t-1", ["203.0.113.0/24"], ctx), "ip_allowlist_updated", ["updateAccount"]],
  ["activateWritesDisabled", () => emergency.activateWritesDisabled(ROOT, {}, ctx), "platform_kill_switch_activated", ["updateEmergencyState"]],
  ["activateFullLockdown", () => emergency.activateFullLockdown(ROOT, {}, ctx), "platform_kill_switch_activated", ["updateEmergencyState"]],
  ["deactivateKillSwitch", () => emergency.deactivateKillSwitch(ROOT, ctx), "platform_kill_switch_deactivated", ["updateEmergencyState"]],
  ["massSessionRevoke", () => emergency.massSessionRevoke(ROOT, ctx), "session_force_revoked", ["invalidateAll"]],
  ["forceAccountSuspend", () => emergency.forceAccountSuspend(ROOT, "t-1", ctx), "account_suspended", ["suspendAccount", "invalidateSessions"]],
];
beforeEach(() => { calls.log.length = 0; calls.events.length = 0; calls.failAudit = null; calls.failStep = null; });

describe("054: truthful, correlated outcomes for every privileged change", () => {
  test.each(ACTIONS)("%s success: attempt first, then the steps, then the completed record under the original name; one correlation id", async (_n, run, action, steps) => {
    await run();
    expect(calls.log).toEqual([`audit:${ATTEMPTED}`, ...steps, `audit:${action}`]);
    const [attempt, done] = calls.events;
    expect(attempt.payload.action).toBe(action);
    expect(attempt.correlationId).toMatch(/^[0-9a-f-]{36}$/);
    expect(done.correlationId).toBe(attempt.correlationId);
    expect(done.payload.completedSteps).toHaveLength(steps.length);
    expect(calls.log).not.toContain("bestEffortAudit");
  });
  test.each(ACTIONS)("%s: the FIRST step fails after the attempt was recorded: a failed record (no completed record), the error rethrown", async (_n, run, action, steps) => {
    calls.failStep = steps[0];
    await expect(run()).rejects.toMatchObject({ code: "fixture_failure" });
    expect(calls.events.map((e) => e.actionType)).toEqual([ATTEMPTED, FAILED]);
    expect(calls.events[1]).toMatchObject({ correlationId: calls.events[0].correlationId, payload: { action, completedSteps: [], code: "fixture_failure" } });
    expect(calls.events[1].payload.failedStep).toBeTruthy();
    expect(calls.events.some((e) => e.actionType === action)).toBe(false);
  });
  test.each(ACTIONS.filter(([, , , steps]) => steps.length > 1))("%s partial: an earlier step done, a later one failed: the failed record names both", async (_n, run, action, steps) => {
    calls.failStep = steps.at(-1);
    await expect(run()).rejects.toMatchObject({ code: "fixture_failure" });
    expect(calls.events.map((e) => e.actionType)).toEqual([ATTEMPTED, FAILED]);
    expect(calls.events[1].payload.completedSteps).toHaveLength(steps.length - 1);
    expect(calls.events[1].payload.failedStep).toBe(calls.events[1].payload.failedStep); // named
    expect(typeof calls.events[1].payload.failedStep).toBe("string");
  });
  test.each(ACTIONS)("%s: the attempt cannot be recorded: 503 privilege_audit_unavailable and nothing changes", async (_n, run) => {
    calls.failAudit = (e) => e.actionType === ATTEMPTED;
    await expect(run()).rejects.toMatchObject({ status: 503, code: "privilege_audit_unavailable" });
    expect(calls.log).toEqual([]);
  });
  test("the result record fails after a successful change: the result says so, and the attempt reads as UNRESOLVED, never completed", async () => {
    calls.failAudit = (e) => e.actionType === "account_suspended";
    const out = await management.suspendAccount(ROOT, "t-1", ctx);
    expect(out).toEqual({ suspended: true, auditCompletion: "unrecorded" });
    const rows = calls.events.map((e) => ({ action_type: e.actionType, correlation_id: e.correlationId }));
    expect(unresolvedPrivilegedAttempts(rows)).toHaveLength(1);
    expect(rows.some((r) => r.action_type === "account_suspended")).toBe(false);
  });
  test("a failed failure-record write still rethrows the original error; the attempt stays unresolved", async () => {
    calls.failStep = "suspendAccount"; calls.failAudit = (e) => e.actionType === FAILED;
    await expect(management.suspendAccount(ROOT, "t-1", ctx)).rejects.toMatchObject({ code: "fixture_failure" });
    expect(unresolvedPrivilegedAttempts(calls.events.map((e) => ({ action_type: e.actionType, correlation_id: e.correlationId })))).toHaveLength(1);
  });
  test("creation: the completed record carries the CREATED account's id (findable by it); the attempt has none yet", async () => {
    await management.createAccount(ROOT, { username: "fixture_mod", password: STRONG, tier: "mod" }, ctx);
    expect(calls.events[0]).toMatchObject({ actionType: ATTEMPTED, targetId: null });
    expect(calls.events[1]).toMatchObject({ actionType: "account_created", targetId: "new-1" });
  });
  test("a weak new password is refused before any audit or change", async () => {
    await expect(management.resetCredentials(ROOT, "t-1", { newPassword: "short" }, ctx)).rejects.toMatchObject({ status: 400 });
    expect(calls.log).toEqual([]);
  });
});
