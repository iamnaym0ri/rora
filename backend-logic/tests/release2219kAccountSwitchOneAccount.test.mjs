// Release 2.2.19k S3: a device that holds ONE account behaves exactly as before the account switch.
//   - its pushes are BYTE-IDENTICAL to today's (the REAL dispatcher's sendOne, the captured provider payload): no
//     `acct`, the same tag, the same protocol; also when the label read fails, and for a caller without the label read;
//   - the dispatch read answers exactly the account's own installations when it has no secondary binding;
//   - its registration's secondary-binding sync binds nothing;
//   - the account switcher lists only that account.
import { describe, expect, test, vi } from "vitest";
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const devices = await import("../roraArch/services/accountDevices.js");
const { sendOne } = await import("../pushArch/pushDispatchService.js");
const { buildPushPayload, assertPayloadIsPrivacySafe } = await import("../pushArch/pushContract.js");
const { attachmentTag } = await import("../pushArch/pushIdentity.js");
const { listDispatchable, resetSessionRefState } = await import("../pushArch/pushInstallationModel.js");
const { DEVICE_COOKIE, deviceCredentialHash, newDeviceCredential, securityStamp } = devices;

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";
const installation = { installation_id: INSTALLATION, platform: "android", provider: "fcm", app_namespace: "com.rorasocial.trial", environment: "development",
  token_hash: "hash-1", token_updated_at: "2026-09-23T09:00:00Z", user_id: 11, attachment_revision: 4, notifications_enabled: true, disabled_at: null, expires_at: "2099-01-01T00:00:00Z" };
const event = { id: 9001, user_id: 11, created_at: "2026-11-19T11:00:00Z", event_type: "verse_member_joined", status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room" } };
const delivery = { id: 501, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "verseMembership", attempts: 1 };
const TODAY = JSON.stringify(buildPushPayload({ eventType: event.event_type, eventId: event.id, attachmentTag: attachmentTag({ installationId: INSTALLATION, revision: 4 }), category: "verseMembership" }));

function harness(findAccountBinding) {
  const sent = [];
  const installationModel = { findByInstallationId: async () => installation, readToken: async () => "token", noteFailure: async () => {} };
  if (findAccountBinding) installationModel.findAccountBinding = vi.fn(findAccountBinding);
  return {
    sent, installationModel,
    deps: {
      db: null, now: () => Date.parse("2026-11-19T12:00:00Z"),
      providerStatus: () => ({ enabled: true, environment: "development", apns: { ready: true, appNamespace: "com.rorasocial.trial", topic: "t" }, fcm: { ready: true, appNamespace: "com.rorasocial.trial", projectId: "p" } }),
      installationModel,
      deliveryModel: { readEventForDelivery: async () => event, completeDelivery: async () => {}, suppressDelivery: async () => {}, failDelivery: async () => "retry" },
      authority: { checkCurrentEvent: async () => ({ ok: true }), getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }), ageStatus: async () => ({ minorMode: false }) },
      sendFcm: async ({ payload }) => { sent.push(payload); return { accepted: true, messageId: "m1" }; },
      sendApns: async () => { throw new Error("not this provider"); },
    },
  };
}

describe("push on a one-account device", () => {
  test("the payload is byte-identical to today's: the label read finds no other account, so there is no `acct`", async () => {
    const h = harness(async () => null);
    expect(await sendOne(delivery, h.deps)).toEqual({ outcome: "accepted" });
    expect(JSON.stringify(h.sent[0])).toBe(TODAY);
    expect("acct" in h.sent[0].data).toBe(false);
    expect(h.installationModel.findAccountBinding).toHaveBeenCalledWith({ installationId: INSTALLATION, userId: 11 }, null);
    assertPayloadIsPrivacySafe(h.sent[0]);
  });

  test("a failed label read sends today's payload rather than none; a caller without the label read sends today's payload", async () => {
    const flaky = harness(async () => { throw Object.assign(new Error("down"), { code: "08006" }); });
    expect(await sendOne(delivery, flaky.deps)).toEqual({ outcome: "accepted" });
    expect(JSON.stringify(flaky.sent[0])).toBe(TODAY);
    const legacy = harness(null);
    expect(await sendOne(delivery, legacy.deps)).toEqual({ outcome: "accepted" });
    expect(JSON.stringify(legacy.sent[0])).toBe(TODAY);
  });

  test("the dispatch read answers exactly the account's own installations when there is no secondary binding (or no migration 64)", async () => {
    resetSessionRefState();
    const own = [{ ...installation }];
    const db = (rpcAnswer) => ({
      from: () => { const q = { select: () => q, eq: () => q, is: () => q, gt: () => q, then: (r, j) => Promise.resolve({ data: own, error: null }).then(r, j) }; return q; },
      rpc: vi.fn(async () => rpcAnswer),
    });
    expect(await listDispatchable(11, db({ data: [], error: null }))).toEqual(own);
    expect(await listDispatchable(11, db({ data: null, error: { code: "PGRST202", message: "Could not find the function public.push_secondary_dispatchable_v1" } }))).toEqual(own);
  });
});

describe("the device itself", () => {
  test("its registration's sync binds nothing, and the switcher lists only the one account", async () => {
    const store = fakeAccountDeviceStore();
    const credential = newDeviceCredential();
    const deviceId = await store.issue(deviceCredentialHash(credential));
    const stamp = securityStamp({ userId: 11, passwordHash: "h", twoFactorEnabled: false });
    await store.link({ deviceId, userId: 11, via: "login", stamp });
    const { req } = fakeExchange({ userId: 11, cookies: { [DEVICE_COOKIE]: credential } });
    expect(await devices.syncInstallationAccounts(req, { installationId: INSTALLATION, userId: 11 }, { store })).toEqual({ ok: true, attached: 0, detached: 0 });
    const list = fakeExchange({ userId: 11, cookies: { [DEVICE_COOKIE]: credential } });
    await devices.listDeviceAccounts(list.req, list.res, {
      store: () => store,
      validateSession: async () => ({ ok: true }),
      loadAccounts: async () => new Map([[11, { id: 11, username: "nova", name: "Nova", password: "h", pfp: null, twoFactor: false }]]),
      profilePicture: async () => "https://cdn.example/default.png",
      rateLimit: async () => ({ allowed: true }),
      unread: async () => ({ notifications: 0, messages: 0 }),
    });
    expect(list.res.body).toEqual({ ok: true, cap: 5, accounts: [{ accountKey: store.links[0].id, username: "nova", displayName: "Nova", pfp: "https://cdn.example/default.png", active: true, signInRequired: false, unread: { notifications: 0, messages: 0 } }] });
  });
});
