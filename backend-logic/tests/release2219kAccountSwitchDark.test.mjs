// Release 2.2.19k S3: the account switch SHIPS OFF. With RORA_ACCOUNT_SWITCH unset (or anything but "on"):
//   - GET /rora/main/auth/accounts, POST …/switch and DELETE …/:accountKey answer 404 ACCOUNT_SWITCH_UNAVAILABLE
//     (the laptop client then keeps today's one account), before reading a session or a cookie;
//   - a sign-in (the REAL password login, the REAL OAuth callback) reads no `rora_device` cookie, sets none, and
//     writes no device row or link, even with a credential cookie present;
//   - no push secondary binding is read or synced, a binding queued while it was on is never sent, and a one-account
//     push payload is BYTE-IDENTICAL to today's (the REAL dispatcher's sendOne, the captured provider payload);
//   - the revocation hooks still run (revoking nothing is harmless; rows made while it was on stay consistent).
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";

const m = vi.hoisted(() => ({ user: null, rpc: [] }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("../shared/rateLimit.js", () => ({ rateLimitKeyed: async () => ({ allowed: true }) }));
vi.mock("../shared/db.js", () => ({ supabase: {
  from() { const q = { select: () => q, eq: () => q, order: () => q, limit: () => q, in: () => q, gt: () => q, is: () => q, async maybeSingle() { return { data: null }; }, then(r, j) { return Promise.resolve({ data: [], error: null }).then(r, j); } }; return q; },
  async rpc(name, args) { m.rpc.push([name, args]); return { data: [], error: null }; },
} }));
vi.mock("bcrypt", () => ({ default: { compare: vi.fn(async () => true) } }));
vi.mock("../roraArch/models/identityModel.js", () => ({
  findUserByIdentifier: vi.fn(async () => m.user), findUserById: vi.fn(async () => m.user), findUserProfile: vi.fn(async () => ({})), findUserByEmail: vi.fn(async () => null),
}));
vi.mock("../roraArch/models/authOnboardingModel.js", () => ({ listOAuthProviders: vi.fn(async () => []), findOAuthIdentity: vi.fn(async () => ({ user_id: 42 })), updateLastLogin: vi.fn() }));
vi.mock("../roraArch/models/settingsModel.js", () => ({ getSettingsRow: vi.fn(async () => null) }));
vi.mock("../roraArch/models/accountDeletionModel.js", () => ({ findPendingRequest: async () => null }));
vi.mock("../roraArch/services/accountLifecycleService.js", () => ({ resolveDeactivationForLogin: vi.fn(async () => null) }));
vi.mock("../moderationArch/privilege/privStreamNotify.js", () => ({ notifyPrivilegedChange: vi.fn() }));

const devices = await import("../roraArch/services/accountDevices.js");
const { login } = await import("../roraArch/services/identityService.js");
const { handleOAuthCallback } = await import("../roraArch/services/authOnboardingService.js");
const { sendOne } = await import("../pushArch/pushDispatchService.js");
const { buildPushPayload, assertPayloadIsPrivacySafe } = await import("../pushArch/pushContract.js");
const { attachmentTag } = await import("../pushArch/pushIdentity.js");
const { listDispatchable } = await import("../pushArch/pushInstallationModel.js");
const { DEVICE_COOKIE, accountSwitchEnabled, deviceCredentialHash, newDeviceCredential, setAccountDeviceStore } = devices;

let store;
beforeEach(() => {
  delete process.env.RORA_ACCOUNT_SWITCH;
  store = fakeAccountDeviceStore();
  setAccountDeviceStore(store);
  m.user = { id: 42, username: "person", email: "person@example.test", password: "stored-hash", role: "user", birth_date: "2000-01-01" };
  m.rpc.length = 0;
});

test("the switch: on only for exactly RORA_ACCOUNT_SWITCH=on; unset, empty or anything else is off", () => {
  for (const value of [undefined, "", "1", "true", "ON", "yes", " on"]) expect(accountSwitchEnabled({ RORA_ACCOUNT_SWITCH: value })).toBe(false);
  expect(accountSwitchEnabled({})).toBe(false);
  expect(accountSwitchEnabled({ RORA_ACCOUNT_SWITCH: "on" })).toBe(true);
  expect(accountSwitchEnabled()).toBe(false); // this process, as shipped
});

describe("off: the routes do not exist", () => {
  test.each([["list", devices.listDeviceAccounts, {}], ["switch", devices.switchDeviceAccount, { body: { accountKey: "00000000-0000-4000-8000-000000000001" } }],
    ["remove", devices.removeDeviceAccount, { params: { accountKey: "00000000-0000-4000-8000-000000000001" } }]])("%s: 404 ACCOUNT_SWITCH_UNAVAILABLE, before any session, cookie or store is touched", async (_name, handler, extra) => {
    const credential = newDeviceCredential();
    await store.issue(deviceCredentialHash(credential));
    store.calls.length = 0;
    const { req, res } = fakeExchange({ userId: 11, cookies: { [DEVICE_COOKIE]: credential }, ...extra });
    const validateSession = vi.fn(async () => ({ ok: true }));
    if (handler === devices.removeDeviceAccount) await handler(req, res, { signOut: vi.fn() }, { validateSession, store: () => store });
    else await handler(req, res, { validateSession, store: () => store });
    expect(res.statusCode).toBe(404);
    expect(res.body).toMatchObject({ ok: false, code: "ACCOUNT_SWITCH_UNAVAILABLE" });
    expect(typeof res.body.userMessage).toBe("string");
    expect(validateSession).not.toHaveBeenCalled();
    expect(store.calls).toEqual([]);
    expect(res.cookies).toEqual([]);
  });
});

describe("off: a sign-in stores nothing new", () => {
  test("password sign-in: no device row, no link, no cookie read or set, no device in the session (with and without a credential cookie)", async () => {
    const credential = newDeviceCredential();
    const deviceId = await store.issue(deviceCredentialHash(credential));
    store.calls.length = 0;
    for (const cookies of [{}, { [DEVICE_COOKIE]: credential }]) {
      const { req, res } = fakeExchange({ userId: 7, cookies, body: { identifier: "person", password: "right" } });
      await login(req, res);
      expect(res.statusCode).toBe(200);
      expect(req.session.user.id).toBe(42);
      expect(req.session.accountDeviceId).toBeUndefined();
      expect(res.cookies.filter((c) => c.name === DEVICE_COOKIE)).toEqual([]);
      expect(res.cleared).toEqual([]);
    }
    expect(store.calls).toEqual([]);
    expect(store.links).toEqual([]);
    expect([...store.devices.keys()]).toEqual([deviceId]);
  });

  test("OAuth sign-in: the same; and signed in, a Create account round trip is still refused as before 2.2.19k", async () => {
    const { req, res } = fakeExchange({ userId: null });
    await handleOAuthCallback(req, res, { provider: "google", providerUserId: "google-42", email: null, emailVerified: false });
    expect(req.session.user.id).toBe(42);
    expect(store.calls).toEqual([]);
    expect(res.cookies).toEqual([]);
    const auth = await import("../roraArch/models/authOnboardingModel.js");
    auth.findOAuthIdentity.mockResolvedValueOnce(null);
    const signedIn = fakeExchange({ userId: 7 });
    signedIn.req.session.oauthIntent = { provider: "google", intent: "signup", createdAt: Date.now() };
    await handleOAuthCallback(signedIn.req, signedIn.res, { provider: "google", providerUserId: "google-new", email: null });
    expect(signedIn.res.location).toContain("oauth_already_signed_in");
  });

  test("the hooks a sign-in and a registration call are no-ops (no store call)", async () => {
    const { req } = fakeExchange({ userId: 42, cookies: { [DEVICE_COOKIE]: newDeviceCredential() } });
    expect(await devices.linkSignedInAccount(req, { userId: 42, via: "login" })).toEqual({ linked: false, reason: "disabled" });
    expect(await devices.prepareSessionDevice(req)).toBeNull();
    expect(await devices.syncInstallationAccounts(req, { installationId: "9f1c7c22-0000-4000-8000-00000000abcd", userId: 42 })).toBeNull();
    expect(await devices.currentDevice(req)).toBeNull();
    expect(store.calls).toEqual([]);
  });

  test("the revocation hooks still run: revoking an account's links (rows made while it was on) still works", async () => {
    const credential = newDeviceCredential();
    const id = await store.issue(deviceCredentialHash(credential));
    process.env.RORA_ACCOUNT_SWITCH = "on";
    await store.link({ deviceId: id, userId: 42, via: "login", stamp: "a".repeat(64) });
    delete process.env.RORA_ACCOUNT_SWITCH;
    expect(await devices.revokeAccountLinks(42, "password_changed")).toBe(1);
    expect(store.links[0].revoked_reason).toBe("password_changed");
  });
});

describe("off: push", () => {
  const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";
  const installation = { installation_id: INSTALLATION, platform: "android", provider: "fcm", app_namespace: "com.rorasocial.trial", environment: "development",
    token_hash: "hash-1", token_updated_at: "2026-09-23T09:00:00Z", user_id: 11, attachment_revision: 4, notifications_enabled: true, disabled_at: null, expires_at: "2099-01-01T00:00:00Z" };
  const event = { id: 9001, user_id: 11, created_at: "2026-11-19T11:00:00Z", event_type: "verse_member_joined", status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room" } };
  function harness({ binding = { binding: "primary", linkId: "00000000-0000-4000-8000-000000000011", username: "nova", revision: null } } = {}) {
    const sent = [];
    const suppressed = [];
    return {
      sent, suppressed,
      deps: {
        db: null, now: () => Date.parse("2026-11-19T12:00:00Z"),
        providerStatus: () => ({ enabled: true, environment: "development", apns: { ready: true, appNamespace: "com.rorasocial.trial", topic: "t" }, fcm: { ready: true, appNamespace: "com.rorasocial.trial", projectId: "p" } }),
        installationModel: { findByInstallationId: async () => installation, readToken: async () => "token", noteFailure: async () => {}, findAccountBinding: vi.fn(async () => binding) },
        deliveryModel: { readEventForDelivery: async () => event, completeDelivery: async () => {}, suppressDelivery: async (row) => { suppressed.push(row.reason); }, failDelivery: async () => "retry" },
        authority: { checkCurrentEvent: async () => ({ ok: true }), getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }), ageStatus: async () => ({ minorMode: false }) },
        sendFcm: async ({ payload }) => { sent.push(payload); return { accepted: true, messageId: "m1" }; },
        sendApns: async () => { throw new Error("not this provider"); },
      },
    };
  }
  const delivery = { id: 501, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "verseMembership", attempts: 1 };
  const today = JSON.stringify(buildPushPayload({ eventType: event.event_type, eventId: event.id, attachmentTag: attachmentTag({ installationId: INSTALLATION, revision: 4 }), category: "verseMembership" }));

  test("a one-account push payload is byte-identical to today's, even when the label lookup would answer (it is never asked)", async () => {
    const h = harness();
    expect(await sendOne(delivery, h.deps)).toEqual({ outcome: "accepted" });
    expect(JSON.stringify(h.sent[0])).toBe(today);
    expect(h.deps.installationModel.findAccountBinding).not.toHaveBeenCalled();
    expect("acct" in h.sent[0].data).toBe(false);
    assertPayloadIsPrivacySafe(h.sent[0]);
    // On, a device with one account (no binding found) gets the same bytes; a multi-account device's is labelled.
    process.env.RORA_ACCOUNT_SWITCH = "on";
    try {
      const solo = harness({ binding: null });
      await sendOne(delivery, solo.deps);
      expect(JSON.stringify(solo.sent[0])).toBe(today);
      const multi = harness();
      await sendOne(delivery, multi.deps);
      expect(multi.sent[0].data.acct).toBe('{"key":"00000000-0000-4000-8000-000000000011","username":"nova"}');
    } finally { delete process.env.RORA_ACCOUNT_SWITCH; }
  });

  test("a delivery queued under a secondary binding while it was on is never sent once it is off", async () => {
    const h = harness({ binding: { binding: "secondary", linkId: "00000000-0000-4000-8000-000000000012", username: "rhea", revision: 2 } });
    expect(await sendOne({ ...delivery, user_id: 12, attachment_revision: -2 }, { ...h.deps, deliveryModel: { ...h.deps.deliveryModel, readEventForDelivery: async () => ({ ...event, user_id: 12 }) } }))
      .toEqual({ outcome: "suppressed", reason: "account_switch_off" });
    expect(h.sent).toEqual([]);
  });

  test("no secondary binding is read for the enqueue: the dispatch read is exactly the account's own installations", async () => {
    const rows = [{ ...installation }];
    const db = {
      from: () => { const q = { select: () => q, eq: () => q, is: () => q, gt: () => q, then: (r, j) => Promise.resolve({ data: rows, error: null }).then(r, j) }; return q; },
      rpc: vi.fn(async () => ({ data: [{ installation_id: "other", attachment_revision: 1, attached_at: "2026-11-19T00:00:00Z" }], error: null })),
    };
    expect(await listDispatchable(11, db)).toEqual(rows);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
