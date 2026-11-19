// Release 2.2.19k S3 (owner, 19 Nov: "all accounts, labelled"): push for every account signed in on a device, on
// the REAL dispatcher (pushArch/pushDispatchService.js), the REAL contract (pushArch/pushContract.js) and the REAL
// installation model's dispatch read, with the database and providers as recorders. The SQL of the secondary
// bindings (sync, detach on revocation, the dispatcher's two reads) is proved in release2219kAccountDevices.pgproof.mjs.
//   - the label: `acct` is one JSON string {"key","username"} in `data`, in the exact shape the client reads; the
//     privacy check refuses any other shape; the visible copy never changes;
//   - a delivery queued under a SECONDARY binding (negative revision): sent only while that binding is live, at that
//     revision, and labellable; protocol 1 always (no conversation payload, no badge); its tag is the one the
//     installation carries once that account is active on the device (revision + 1), which a tap that switches is
//     replayed against;
//   - the active account's push on a multi-account device is labelled; on a one-account device it is exactly today's;
//   - the enqueue queues secondary deliveries with the binding's negated revision; the dispatch read keeps the
//     account's own installations first, and loses only the secondary rows when that read fails;
//   - the registration's secondary-binding sync takes the request's device and the active account.
import { describe, expect, test, vi } from "vitest";
import { readFileSync } from "node:fs";
// Protocol 2's conversation key is derived from the session secret.
process.env.SESSION_SECRET ||= "account-switch-push-suite-secret";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const { sendOne, evaluateEligibility, enqueueForInboxEvent } = await import("../pushArch/pushDispatchService.js");
const contract = await import("../pushArch/pushContract.js");
const { attachmentTag } = await import("../pushArch/pushIdentity.js");
const { listDispatchable, resetSessionRefState } = await import("../pushArch/pushInstallationModel.js");
const { PROTOCOL_V2 } = await import("../pushArch/pushProtocol.js");
const { buildPushPayload, assertPayloadIsPrivacySafe, accountLabel, withAccountLabel } = contract;

const INSTALLATION = "9f1c7c22-0000-4000-8000-00000000abcd";
const KEY_RHEA = "00000000-0000-4000-8000-000000000012";
const KEY_NOVA = "00000000-0000-4000-8000-000000000011";
const installation = (over = {}) => ({ installation_id: INSTALLATION, platform: "android", provider: "fcm", app_namespace: "com.rorasocial.trial",
  environment: "development", token_hash: "hash-1", token_updated_at: "2026-09-23T09:00:00Z", user_id: 11, attachment_revision: 4,
  notifications_enabled: true, disabled_at: null, expires_at: "2099-01-01T00:00:00Z", ...over });
const eventFor = (userId, over = {}) => ({ id: 9001, user_id: userId, created_at: "2026-11-19T11:00:00Z", event_type: "verse_member_joined", status: "unread",
  nav_target: { route: "verse_enter", slug: "quiet-room" }, ...over });
const SECONDARY = { binding: "secondary", linkId: KEY_RHEA, username: "rhea", revision: 2 };
const PRIMARY = { binding: "primary", linkId: KEY_NOVA, username: "nova", revision: null };

function harness({ inst = installation(), binding = SECONDARY, event = eventFor(12), protocol = 1 } = {}) {
  const sent = [];
  const outcome = { suppressed: [], failed: [] };
  const deps = {
    db: null, now: () => Date.parse("2026-11-19T12:00:00Z"),
    providerStatus: () => ({ enabled: true, environment: "development", apns: { ready: true, appNamespace: "com.rorasocial.trial", topic: "t" }, fcm: { ready: true, appNamespace: "com.rorasocial.trial", projectId: "p" } }),
    installationModel: { findByInstallationId: async () => inst, readToken: async () => "token", noteFailure: async () => {}, findAccountBinding: vi.fn(async () => binding) },
    deliveryModel: { readEventForDelivery: async () => event, completeDelivery: async () => {}, suppressDelivery: async (r) => { outcome.suppressed.push(r.reason); }, failDelivery: async (r) => { outcome.failed.push(r.code); return "retry"; } },
    authority: { checkCurrentEvent: async () => ({ ok: true }), getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }), ageStatus: async () => ({ minorMode: false }) },
    conversation: {
      protocolFor: vi.fn(async () => protocol), superseded: async () => false, unread: async () => 3, alertDecision: async () => ({ alert: true }), badgeTotal: async () => ({ badge: 7 }),
    },
    sendFcm: async ({ payload }) => { sent.push(payload); return { accepted: true, messageId: "m1" }; },
    sendApns: async ({ payload }) => { sent.push(payload); return { accepted: true, messageId: "m1" }; },
  };
  return { deps, sent, outcome };
}
const secondaryDelivery = (over = {}) => ({ id: 601, event_id: 9001, user_id: 12, installation_id: INSTALLATION, attachment_revision: -2, category: "verseMembership", attempts: 1, ...over });
const primaryDelivery = (over = {}) => ({ id: 501, event_id: 9001, user_id: 11, installation_id: INSTALLATION, attachment_revision: 4, category: "verseMembership", attempts: 1, ...over });

describe("the label in the contract", () => {
  test("acct is one JSON string with the link key and the username, in the shape the client reads", () => {
    expect(accountLabel({ key: KEY_RHEA, username: "@rhea" })).toBe(`{"key":"${KEY_RHEA}","username":"rhea"}`);
    for (const bad of [{ key: "bad key", username: "rhea" }, { key: KEY_RHEA, username: "r h" }, { key: KEY_RHEA, username: "x".repeat(31) },
      { key: "", username: "rhea" }, { key: KEY_RHEA, username: "" }, { key: KEY_RHEA, username: 'a"b' }]) expect(accountLabel(bad)).toBeNull();
    const base = buildPushPayload({ eventType: "verse_member_joined", eventId: 1, attachmentTag: "a".repeat(32), category: "verseMembership" });
    expect(withAccountLabel(base, null)).toBe(base);
    const labelled = withAccountLabel(base, { key: KEY_RHEA, username: "rhea" });
    expect(labelled.visible).toEqual(base.visible);
    expect(JSON.parse(labelled.data.acct)).toEqual({ key: KEY_RHEA, username: "rhea" });
    expect(assertPayloadIsPrivacySafe(labelled)).toBe(true);
  });

  test("the privacy check refuses any other acct shape, in protocol 1 and 2", () => {
    const base = buildPushPayload({ eventType: "verse_member_joined", eventId: 1, attachmentTag: "a".repeat(32), category: "verseMembership" });
    const conversation = contract.buildConversationPayload({ eventId: 2, attachmentTag: "b".repeat(32), groupKey: "c".repeat(32), unread: 2, alert: false, badge: 3 });
    expect(assertPayloadIsPrivacySafe(withAccountLabel(conversation, { key: KEY_RHEA, username: "rhea" }))).toBe(true);
    for (const acct of [{ key: KEY_RHEA, username: "rhea" }, `{"username":"rhea","key":"${KEY_RHEA}"}`, `{"key":"${KEY_RHEA}","username":"rhea","id":12}`,
      '{"key":"k","username":"https://evil"}', "rhea", `{"key":"${KEY_RHEA}","username":"rhea"} `]) {
      expect(() => assertPayloadIsPrivacySafe({ ...base, data: { ...base.data, acct } }), String(acct)).toThrow(/push_payload_bad_account/);
      expect(() => assertPayloadIsPrivacySafe({ ...conversation, data: { ...conversation.data, acct } }), String(acct)).toThrow(/push_payload_bad_account/);
    }
  });
});

describe("a secondary binding's delivery", () => {
  test("sent labelled, protocol 1 even on a protocol-2 installation, no badge, tagged for the installation's next binding", async () => {
    const h = harness({ inst: installation({ provider: "apns", platform: "ios" }), protocol: PROTOCOL_V2, event: eventFor(12, { event_type: "direct_message_received", nav_target: { route: "messages", threadId: "77" } }) });
    expect(await sendOne(secondaryDelivery({ category: "directMessages" }), h.deps)).toEqual({ outcome: "accepted" });
    const payload = h.sent[0];
    expect(payload.data).toEqual({ v: "1", e: "9001", a: attachmentTag({ installationId: INSTALLATION, revision: 5 }), c: "directMessages", acct: `{"key":"${KEY_RHEA}","username":"rhea"}` });
    expect(payload.visible).toEqual({ title: "New message", body: "You have a new message." });
    expect(payload.apns).toBeUndefined();
    expect(h.deps.conversation.protocolFor).not.toHaveBeenCalled();
    // The tag never matches the binding the device holds now (revision 4): a client that ignores `acct` ignores the push.
    expect(payload.data.a).not.toBe(attachmentTag({ installationId: INSTALLATION, revision: 4 }));
  });

  test("never sent when the binding moved on: another revision, detached, the account now the active one, unlabellable; retried when unreadable", async () => {
    const cases = [
      [{ binding: { ...SECONDARY, revision: 3 } }, "binding_superseded"],
      [{ binding: null }, "account_changed"],
      [{ binding: PRIMARY }, "account_changed"],
      [{ binding: SECONDARY, inst: installation({ user_id: 12 }) }, "binding_superseded"],
      [{ binding: { ...SECONDARY, username: "not ok!" } }, "account_unlabelled"],
    ];
    for (const [arrange, reason] of cases) {
      const h = harness(arrange);
      expect(await sendOne(secondaryDelivery(), h.deps)).toEqual({ outcome: "suppressed", reason });
      expect(h.sent).toEqual([]);
    }
    const h = harness();
    h.deps.installationModel.findAccountBinding = async () => { throw Object.assign(new Error("down"), { code: "08006" }); };
    expect(await sendOne(secondaryDelivery(), h.deps)).toEqual({ outcome: "retry", reason: "binding_unavailable" });
    expect(h.outcome.failed).toEqual(["binding_unavailable"]);
    // Evaluated on its own (no binding handed in), it looks the binding up itself.
    const alone = harness();
    expect(await evaluateEligibility({ delivery: secondaryDelivery(), installation: installation(), event: eventFor(12) }, alone.deps)).toEqual({ ok: true });
    expect(alone.deps.installationModel.findAccountBinding).toHaveBeenCalledWith({ installationId: INSTALLATION, userId: 12 }, null);
  });

  test("the installation's own state still applies to every account on it: switched off, disabled, expired", async () => {
    for (const [inst, reason] of [[installation({ notifications_enabled: false }), "device_off"], [installation({ disabled_at: "2026-11-01T00:00:00Z" }), "installation_disabled"],
      [installation({ expires_at: "2026-11-01T00:00:00Z" }), "attachment_expired"]]) {
      const h = harness({ inst });
      expect((await sendOne(secondaryDelivery(), h.deps)).reason).toBe(reason);
    }
  });

  test("the account's own preferences decide, as for any push: push off for that account, the category off", async () => {
    const h = harness();
    h.deps.authority.getSettingsRow = async (userId) => ({ settings: { notifications: { push: { enabled: userId !== 12 } } } });
    expect(await sendOne(secondaryDelivery(), h.deps)).toEqual({ outcome: "suppressed", reason: "push_off" });
  });
});

describe("the active account's push", () => {
  test("on a device that carries other accounts: labelled with its own link; everything else exactly as before (tag, protocol 2 conversation)", async () => {
    const v1 = harness({ binding: PRIMARY, event: eventFor(11) });
    await sendOne(primaryDelivery(), v1.deps);
    const expected = buildPushPayload({ eventType: "verse_member_joined", eventId: 9001, attachmentTag: attachmentTag({ installationId: INSTALLATION, revision: 4 }), category: "verseMembership" });
    expect(v1.sent[0]).toEqual({ ...expected, data: { ...expected.data, acct: `{"key":"${KEY_NOVA}","username":"nova"}` } });
    const v2 = harness({ binding: PRIMARY, protocol: PROTOCOL_V2, inst: installation({ provider: "apns", platform: "ios" }),
      event: eventFor(11, { event_type: "direct_message_received", nav_target: { route: "messages", threadId: "77" } }) });
    await sendOne(primaryDelivery({ category: "directMessages" }), v2.deps);
    expect(v2.sent[0].data).toMatchObject({ v: "2", a: attachmentTag({ installationId: INSTALLATION, revision: 4 }), acct: `{"key":"${KEY_NOVA}","username":"nova"}` });
  });

  test("on a one-account device: byte-identical to today's; a failed label read sends it unlabelled rather than not at all", async () => {
    const today = JSON.stringify(buildPushPayload({ eventType: "verse_member_joined", eventId: 9001, attachmentTag: attachmentTag({ installationId: INSTALLATION, revision: 4 }), category: "verseMembership" }));
    const solo = harness({ binding: null, event: eventFor(11) });
    await sendOne(primaryDelivery(), solo.deps);
    expect(JSON.stringify(solo.sent[0])).toBe(today);
    const flaky = harness({ event: eventFor(11) });
    flaky.deps.installationModel.findAccountBinding = async () => { throw new Error("down"); };
    expect(await sendOne(primaryDelivery(), flaky.deps)).toEqual({ outcome: "accepted" });
    expect(JSON.stringify(flaky.sent[0])).toBe(today);
    // A harness without the lookup (every push suite before 2.2.19k) is unchanged too.
    const legacy = harness({ event: eventFor(11) });
    delete legacy.deps.installationModel.findAccountBinding;
    await sendOne(primaryDelivery(), legacy.deps);
    expect(JSON.stringify(legacy.sent[0])).toBe(today);
  });

  test("another account's delivery on a primary revision is still refused (account A never reaches B)", async () => {
    const h = harness({ binding: null, event: eventFor(12) });
    expect(await sendOne(primaryDelivery({ user_id: 12 }), h.deps)).toEqual({ outcome: "suppressed", reason: "account_changed" });
  });
});

describe("enqueue and the dispatch read", () => {
  test("a secondary binding is queued with its negated revision; the account's own installation as before", async () => {
    const enqueued = [];
    const deps = {
      db: null, now: () => Date.parse("2026-11-19T11:00:01Z"), providerStatus: () => ({ enabled: true }),
      authority: { getSettingsRow: async () => ({ settings: { notifications: { push: { enabled: true } } } }) },
      installationModel: { listDispatchable: async () => [installation({ user_id: 12, attachment_revision: 9, attached_at: "2026-11-01T00:00:00Z" }),
        { installation_id: "11111111-0000-4000-8000-000000000001", attachment_revision: -2, attached_at: "2026-11-02T00:00:00Z", binding: "secondary" }] },
      deliveryModel: { enqueueDeliveries: async (rows) => { enqueued.push(...rows); return rows.length; } },
    };
    expect(await enqueueForInboxEvent(eventFor(12), deps)).toBe(2);
    expect(enqueued.map((r) => [r.installation_id, r.user_id, r.attachment_revision])).toEqual([[INSTALLATION, 12, 9], ["11111111-0000-4000-8000-000000000001", 12, -2]]);
  });

  test("the REAL dispatch read: the account's own installations, then its secondary bindings (negated revision), never the same installation twice; a failed secondary read costs only those rows", async () => {
    resetSessionRefState();
    const own = [installation({ user_id: 12 })];
    const db = (rpc) => ({
      from: () => { const q = { select: () => q, eq: () => q, is: () => q, gt: () => q, then: (r, j) => Promise.resolve({ data: own, error: null }).then(r, j) }; return q; },
      rpc: vi.fn(rpc),
    });
    const ok = db(async () => ({ data: [{ installation_id: "11111111-0000-4000-8000-000000000001", attachment_revision: 2, attached_at: "2026-11-02T00:00:00Z" },
      { installation_id: INSTALLATION, attachment_revision: 5, attached_at: "2026-11-02T00:00:00Z" }], error: null }));
    const rows = await listDispatchable(12, ok);
    expect(rows.map((r) => [r.installation_id, Number(r.attachment_revision), r.binding])).toEqual([[INSTALLATION, 4, undefined], ["11111111-0000-4000-8000-000000000001", -2, "secondary"]]);
    expect(ok.rpc).toHaveBeenCalledWith("push_secondary_dispatchable_v1", { p_user: 12 });
    const failing = db(async () => ({ data: null, error: { code: "08006", message: "down" } }));
    expect(await listDispatchable(12, failing)).toEqual(own);
    const missing = db(async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.push_secondary_dispatchable_v1" } }));
    expect(await listDispatchable(12, missing)).toEqual(own);
  });
});

describe("the 400-day prune", () => {
  test("the dispatcher's timer runs it; it repeats while batches come back full (bounded), and answers null before migration 64", async () => {
    const source = readFileSync(new URL("../scripts/runPushDispatcher.mjs", import.meta.url), "utf8");
    expect(source).toMatch(/PRUNE_DEVICES_EVERY_MS = 10 \* 60_000/);
    expect(source).toMatch(/await pruneAccountDevices\(\)/);
    const { pruneAccountDevices } = await import("../pushArch/pushInstallationModel.js");
    const answers = [100, 100, 7];
    const db = { rpc: vi.fn(async (name) => { expect(name).toBe("account_device_prune_v1"); return { data: answers.shift(), error: null }; }) };
    expect(await pruneAccountDevices({}, db)).toBe(207);
    expect(db.rpc).toHaveBeenCalledTimes(3);
    const full = { rpc: vi.fn(async () => ({ data: 100, error: null })) };
    expect(await pruneAccountDevices({ maxBatches: 4 }, full)).toBe(400);
    expect(full.rpc).toHaveBeenCalledTimes(4);
    const missing = { rpc: async () => ({ data: null, error: { code: "PGRST202", message: "Could not find the function public.account_device_prune_v1" } }) };
    expect(await pruneAccountDevices({}, missing)).toBeNull();
  });
});

describe("the registration's sync", () => {
  test("after a successful registration the handler syncs the installation's secondary bindings for the active account and this request's device", async () => {
    const source = readFileSync(new URL("../pushArch/pushRegistrationService.js", import.meta.url), "utf8");
    const handler = source.slice(source.indexOf("export const registerInstallation"), source.indexOf("export const detachInstallation"));
    expect(handler).toMatch(/if \(result\?\.status < 300 && typeof installationId === "string"\) \{[\s\S]*syncInstallationAccounts\(req, \{ installationId, userId \}\)/);
    const { fakeAccountDeviceStore, fakeExchange } = await import("./helpers/fakeAccountDeviceStore.mjs");
    const devices = await import("../roraArch/services/accountDevices.js");
    const store = fakeAccountDeviceStore();
    const credential = devices.newDeviceCredential();
    const deviceId = await store.issue(devices.deviceCredentialHash(credential));
    for (const userId of [11, 12]) await store.link({ deviceId, userId, via: "login", stamp: "a".repeat(64) });
    let { req } = fakeExchange({ userId: 11, cookies: { [devices.DEVICE_COOKIE]: credential } });
    expect(await devices.syncInstallationAccounts(req, { installationId: INSTALLATION, userId: 11 }, { store })).toEqual({ ok: true, attached: 1, detached: 0 });
    expect(store.calls.at(-1)).toEqual(["syncPush", { installationId: INSTALLATION, deviceId, userId: 11 }]);
    // No device credential on the request: every secondary binding of the installation is detached (deviceId null).
    ({ req } = fakeExchange({ userId: 11 }));
    await devices.syncInstallationAccounts(req, { installationId: INSTALLATION, userId: 11 }, { store });
    expect(store.calls.at(-1)).toEqual(["syncPush", { installationId: INSTALLATION, deviceId: null, userId: 11 }]);
  });
});
