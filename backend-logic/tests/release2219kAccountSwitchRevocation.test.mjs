// Release 2.2.19k S3 (owner brief J1–J5): every revocation hook of the account switch, on the REAL services that own
// the event (accountSecurityService, accountDeletionService, accountLifecycleService, controlPlane usersAdapter) and
// the REAL account-device service, with the migration 64 functions replaced by the in-memory double
// (tests/helpers/fakeAccountDeviceStore.mjs; the SQL is proved in release2219kAccountDevices.pgproof.mjs). Sessions,
// push and the models are doubles; the moderation portal's ban/suspend route is asserted in
// privilegeRouteContracts.test.mjs, the logout route in release2219kAccountSwitchRoutes.test.mjs.
//   - ending ONE session from the security page ends that session's device link (and only that one);
//   - "log out of all": every other device; this device keeps its link;
//   - password change: every other device; this device's link takes the new stamp;
//   - password reset (signed out): every device;
//   - two-factor on, two-factor off: every other device; this device re-stamped;
//   - deletion request, deactivation, restriction: every device;
//   - a store failure never fails the action it rides on.
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
// The account switch ships OFF (RORA_ACCOUNT_SWITCH); this suite runs it ON. Its off state: release2219kAccountSwitchDark.test.mjs.
process.env.RORA_ACCOUNT_SWITCH = "on";
afterAll(() => { delete process.env.RORA_ACCOUNT_SWITCH; });
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.RORA_VERIFIER_KEY_ACTIVE ||= "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const m = vi.hoisted(() => ({ user: null, sessions: [], codes: new Map(), settings: null, rpc: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../shared/db.js", () => ({ supabase: {
  from() { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, async maybeSingle() { return { data: null }; }, then(r, j) { return Promise.resolve({ data: [] }).then(r, j); } }; return q; },
  async rpc(name, args) { m.rpc.push([name, args]); return { data: 1, error: null }; },
} }));
vi.mock("bcrypt", () => ({ default: { compare: vi.fn(async (given) => given === "right-password"), hash: vi.fn(async () => "$2b$new-hash") } }));
vi.mock("../roraArch/models/sessionModel.js", () => ({
  listSessionsForUser: vi.fn(async () => m.sessions),
  deleteSessionForUser: vi.fn(async () => true),
  deleteOtherSessionsForUser: vi.fn(async () => 1),
}));
vi.mock("../pushArch/pushInstallationModel.js", () => ({
  detachForSessionRefs: vi.fn(async () => 0), detachAllForUser: vi.fn(async () => 0), revokeSignedOutBindings: vi.fn(),
}));
vi.mock("../roraArch/models/identityModel.js", () => ({
  findUserByIdentifier: vi.fn(async () => m.user), findUserById: vi.fn(async () => m.user), findUser: vi.fn(async () => m.user),
  updatePassword: vi.fn(async (_id, hash) => { m.user.password = hash; }),
}));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({
  expireActiveVerificationCodes: vi.fn(), createVerificationCode: vi.fn(async (row) => { m.codes.set(`${row.purpose}:${row.email}`, { id: 1, ...row, expires_at: row.expiresAt, code_hash: row.codeHash }); }),
  getActiveVerificationCode: vi.fn(async (email, purpose) => m.codes.get(`${purpose}:${email}`) || null),
  incrementAndGetVerification: vi.fn(async () => ({ attempts: 1, max_attempts: 8 })), consumeVerificationCode: vi.fn(),
}));
vi.mock("../roraArch/models/settingsModel.js", () => ({
  getSettingsRow: vi.fn(async () => m.settings),
  updateSettingsDocument: vi.fn(async (_id, update) => { m.settings = { settings: update(m.settings?.settings || {}) }; }),
}));
vi.mock("../roraArch/services/emailSender.js", () => ({ sendVerificationEmail: vi.fn() }));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({
  findPendingRequest: vi.fn(async () => null),
  createRequest: vi.fn(async () => ({ purge_after: "2099-01-01T00:00:00Z", plan_snapshot: {} })),
}));
vi.mock("../roraArch/services/verseOwnershipService.js", () => ({ loadOwnedVerseSummaries: vi.fn(async () => []) }));
vi.mock("../mediaArch/mediaInvalidation.js", () => ({ dispatchMediaInvalidation: vi.fn() }));
vi.mock("../roraArch/models/accountLifecycleModel.js", () => ({
  findActiveDeactivation: vi.fn(async () => null), beginVerseDormancy: vi.fn(), createDeactivation: vi.fn(), restoreVerseDormancy: vi.fn(),
}));
vi.mock("../moderationArch/feedback/feedbackService.js", () => ({ submitFeedback: vi.fn() }));
vi.mock("../moderationArch/moderation/repository.js", () => ({ upsertSubjectState: vi.fn() }));
vi.mock("../moderationArch/shared/audit.js", () => ({ recordPrivilegedEvent: vi.fn(async () => {}) }));

const devices = await import("../roraArch/services/accountDevices.js");
const security = await import("../roraArch/services/accountSecurityService.js");
const deletion = await import("../roraArch/services/accountDeletionService.js");
const lifecycle = await import("../roraArch/services/accountLifecycleService.js");
const users = await import("../controlPlaneArch/adapters/usersAdapter.js");
const { verificationCodeDigest } = await import("../roraArch/contracts/verificationCode.js");
const { DEVICE_COOKIE, deviceCredentialHash, newDeviceCredential, securityStamp, setAccountDeviceStore } = devices;

const ME = 30;
let store;
let restore;
async function device(userIds) {
  const credential = newDeviceCredential();
  const id = await store.issue(deviceCredentialHash(credential));
  for (const userId of userIds) await store.link({ deviceId: id, userId, via: "login", stamp: "a".repeat(64) });
  return { id, credential };
}
const liveOn = (dev, userId = ME) => store.links.some((l) => l.device_id === dev.id && l.user_id === userId && !l.revoked_at);
const reasonOn = (dev, userId = ME) => store.links.find((l) => l.device_id === dev.id && l.user_id === userId)?.revoked_reason ?? null;
const stampOn = (dev, userId = ME) => store.links.find((l) => l.device_id === dev.id && l.user_id === userId && !l.revoked_at)?.security_stamp;
const here = (dev, extra = {}) => fakeExchange({ userId: ME, cookies: { [DEVICE_COOKIE]: dev.credential }, ...extra });

let phone;
let laptop;
let tablet;
beforeEach(async () => {
  store = fakeAccountDeviceStore();
  restore?.();
  restore = setAccountDeviceStore(store);
  m.user = { id: ME, username: "me", email: "me@example.test", password: "old-hash" };
  m.settings = null;
  m.sessions = [];
  m.codes.clear();
  m.rpc.length = 0;
  phone = await device([ME, 31]);
  laptop = await device([ME]);
  tablet = await device([ME, 32]);
});

describe("revocation hooks", () => {
  test("ending one session from the security page ends that session's device link only", async () => {
    m.sessions = [{ sid: "stored-key-laptop", sess: { user: { id: ME }, accountDeviceId: laptop.id } }];
    const { req, res } = here(phone, { params: { sessionId: "stored-key-laptop" } });
    await security.revokeSession(req, res);
    expect(res.statusCode).toBe(200);
    expect(reasonOn(laptop)).toBe("session_revoked");
    expect(liveOn(phone)).toBe(true);
    expect(liveOn(tablet)).toBe(true);
    // A session with no recorded device (a browser before 2.2.19k) ends no link.
    m.sessions = [{ sid: "old", sess: { user: { id: ME } } }];
    const again = here(phone, { params: { sessionId: "old" } });
    await security.revokeSession(again.req, again.res);
    expect(liveOn(tablet)).toBe(true);
  });

  test("log out of all: every other device's link ends (listed, sign in again); this device keeps its link; other accounts untouched", async () => {
    const { req, res } = here(phone);
    await security.revokeOtherSessions(req, res);
    expect(res.statusCode).toBe(200);
    expect([liveOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual([true, "sessions_revoked", "sessions_revoked"]);
    expect(liveOn(phone, 31)).toBe(true);
    expect(liveOn(tablet, 32)).toBe(true);
  });

  test("password change: every other device; this device's link takes the new password's stamp", async () => {
    const { req, res } = here(phone, { body: { currentPassword: "right-password", newPassword: "A-much-better-password-1!" } });
    await security.changePassword(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect([liveOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual([true, "password_changed", "password_changed"]);
    expect(stampOn(phone)).toBe(securityStamp({ userId: ME, passwordHash: "$2b$new-hash", twoFactorEnabled: false }));
  });

  test("password reset (signed out): every device's link ends", async () => {
    const email = "me@example.test";
    const code = "654321";
    m.codes.set(`password_reset:${email}`, { id: 9, purpose: "password_reset", email, expires_at: "2099-01-01T00:00:00Z",
      code_hash: verificationCodeDigest({ purpose: "password_reset", email, code }) });
    const { req, res } = fakeExchange({ userId: null, body: { email, code, newPassword: "A-much-better-password-1!" } });
    await security.confirmPasswordReset(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect([reasonOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual(["password_reset", "password_reset", "password_reset"]);
  });

  test("two-factor turned on, then off: every other device each time; this device re-stamped each time", async () => {
    const email = "me@example.test";
    const code = "112233";
    m.codes.set(`two_factor_enroll:${email}`, null);
    const enroll = here(phone);
    enroll.req.session.user.email = email;
    await security.startTwoFactorEnrollment(enroll.req, enroll.res);
    const issued = [...m.codes.entries()].find(([key, value]) => value && key.endsWith(email) && !key.startsWith("password"));
    issued[1].code_hash = verificationCodeDigest({ purpose: issued[1].purpose, email, code });
    const confirm = here(phone, { body: { code } });
    confirm.req.session.user.email = email;
    await security.confirmTwoFactorEnrollment(confirm.req, confirm.res);
    expect(confirm.res.statusCode, JSON.stringify(confirm.res.body)).toBe(200);
    expect([liveOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual([true, "two_factor_changed", "two_factor_changed"]);
    expect(stampOn(phone)).toBe(securityStamp({ userId: ME, passwordHash: "old-hash", twoFactorEnabled: true }));

    const laptopAgain = await device([ME]);
    const off = here(phone, { body: { password: "right-password" } });
    await security.disableTwoFactor(off.req, off.res);
    expect(off.res.statusCode).toBe(200);
    expect(reasonOn(laptopAgain)).toBe("two_factor_changed");
    expect(stampOn(phone)).toBe(securityStamp({ userId: ME, passwordHash: "old-hash", twoFactorEnabled: false }));
  });

  test("deletion request: every device, this one too", async () => {
    const { req, res } = here(phone, { body: { password: "right-password", confirm: true } });
    await deletion.requestDeletion(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect([reasonOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual(["deletion_requested", "deletion_requested", "deletion_requested"]);
    expect(liveOn(phone, 31)).toBe(true);
  });

  test("deactivation: every device", async () => {
    const { req, res } = here(phone, { body: { password: "right-password", durationDays: 30 } });
    req.session.destroy = (callback) => callback();
    await lifecycle.requestDeactivation(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect([reasonOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual(["deactivated", "deactivated", "deactivated"]);
  });

  test("restriction (the control plane's temporary access block): every device, after the session revocation it rides with", async () => {
    const result = await users.executeRestrictUser({ legacyActor: { id: "a", tier: "root" }, params: { userId: String(ME), durationHours: 12, reasons: ["spam"] } });
    expect(result).toMatchObject({ restricted: true, sessionsRevoked: 1, sessionRevocationFailed: false });
    expect(m.rpc[0]).toEqual(["revoke_user_sessions", { p_user_id: ME }]);
    expect([reasonOn(phone), reasonOn(laptop), reasonOn(tablet)]).toEqual(["account_restricted", "account_restricted", "account_restricted"]);
  });

  test("a store that fails never fails the action: the password still changes, with an error logged", async () => {
    restore();
    restore = setAccountDeviceStore({ ...store, revokeAccount: async () => { throw Object.assign(new Error("down"), { code: "08006" }); }, resolve: store.resolve, restamp: store.restamp });
    const { req, res } = here(phone, { body: { currentPassword: "right-password", newPassword: "A-much-better-password-1!" } });
    await security.changePassword(req, res);
    expect(res.statusCode).toBe(200);
    const { logger } = await import("../shared/logger.js");
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({ context: "accountDevices.revokeAccount", reason: "password_changed" }), expect.any(String));
  });
});
