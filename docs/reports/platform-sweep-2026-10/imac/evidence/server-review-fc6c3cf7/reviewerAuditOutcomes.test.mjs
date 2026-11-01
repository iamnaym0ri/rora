/**
 * PS-ADMIN-API-054: privileged-account management and the emergency controls
 * write their audit row as a REQUIRED write BEFORE the change. If the row
 * cannot be persisted the action does not happen (503
 * privilege_audit_unavailable). REAL services; the models, the policy gate and
 * the session guard are recorders.
 *
 *   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/privilegedAuditRequired.test.mjs
 */
import { beforeEach, describe, expect, test, vi } from "vitest";

const calls = vi.hoisted(() => ({ log: [], auditFails: false, rows: [], failAction: null }));
const rec = (name, value) => vi.fn(async (...args) => { calls.log.push(name); if (calls.failAction === name) throw new Error("fixture mutation failed"); return typeof value === "function" ? value(...args) : value; });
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
    recordAuditEventRequired: vi.fn(async (row) => { calls.rows.push(row); calls.log.push("requiredAudit"); if (calls.auditFails) throw new PrivilegedAuditPersistenceError(); return { ok: true }; }),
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

const management = await import("../moderationArch/privilege/privilegeManagementService.js");
const emergency = await import("../moderationArch/privilege/emergencyService.js");
const ROOT = { id: "root-1", tier: "root" };
const ctx = { ipAddress: "203.0.113.1", sessionId: "s-1", stepUpVerified: true };
const STRONG = "Fixture-Passw0rd-Long-Enough!";
const ACTIONS = [
  ["createAccount", () => management.createAccount(ROOT, { username: "fixture_mod", password: STRONG, tier: "mod" }, ctx), "createAccount"],
  ["suspendAccount", () => management.suspendAccount(ROOT, "t-1", ctx), "suspendAccount"],
  ["revokeAccount", () => management.revokeAccount(ROOT, "t-1", ctx), "revokeAccount"],
  ["reactivateAccount", () => management.reactivateAccount(ROOT, "suspended-1", ctx), "reactivateAccount"],
  ["demoteAccount", () => management.demoteAccount(ROOT, "t-1", "mod", ctx), "updateAccount"],
  ["resetCredentials", () => management.resetCredentials(ROOT, "t-1", { newPassword: STRONG, resetTotp: true }, ctx), "resetPassword"],
  ["updateIpAllowlist", () => management.updateIpAllowlist(ROOT, "t-1", ["203.0.113.0/24"], ctx), "updateAccount"],
  ["activateWritesDisabled", () => emergency.activateWritesDisabled(ROOT, {}, ctx), "updateEmergencyState"],
  ["activateFullLockdown", () => emergency.activateFullLockdown(ROOT, {}, ctx), "updateEmergencyState"],
  ["deactivateKillSwitch", () => emergency.deactivateKillSwitch(ROOT, ctx), "updateEmergencyState"],
  ["massSessionRevoke", () => emergency.massSessionRevoke(ROOT, ctx), "invalidateAll"],
  ["forceAccountSuspend", () => emergency.forceAccountSuspend(ROOT, "t-1", ctx), "suspendAccount"],
];

beforeEach(() => { calls.log.length = 0; calls.auditFails = false; });


beforeEach(()=>{ calls.rows.length=0; calls.failAction=null; });
test.each(ACTIONS)("054 acceptance: %s mutation failure leaves correlated attempt and failure",async (_name,run,firstChange)=>{
  calls.failAction=firstChange;
  await expect(run()).rejects.toThrow("fixture mutation failed");
  expect(calls.rows.map(r=>r.actionType)).toEqual(["privileged_change_attempted","privileged_change_failed"]);
  expect(calls.rows[1].correlationId).toBe(calls.rows[0].correlationId);
  expect(calls.rows[1].payload.completedSteps).toEqual([]);
  expect(calls.rows[1].payload.failedStep).toBeTruthy();
});
test("054 acceptance: successful creation is findable by the created id",async()=>{
  const result=await management.createAccount(ROOT,{username:"fixture_mod",password:STRONG,tier:"mod"},ctx);
  expect(result.account.id).toBe("new-1");
  expect(calls.rows).toHaveLength(2);
  expect(calls.rows[0].targetId).toBeNull();
  expect(calls.rows[1]).toMatchObject({actionType:"account_created",targetId:"new-1",correlationId:calls.rows[0].correlationId});
});
