// Release 2.2.19n, the account sheet (owner brief S1–S3, N9–N15), on the real accountDevices service with the
// migration 64 functions as the in-memory double (tests/helpers/fakeAccountDeviceStore.mjs).
//   S1: every account in the list carries unread { notifications, messages }; the list has a rate limit.
//   S2: POST /logout { switchToNext } chooses the next live account (most recently used, every switch gate) before
//       the sign-out and starts its session after it.
//   S3: deviceLink on a sign-in's answer; account A signed in, account B signs up: both listed, switching both ways.
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
const unreadFixture = vi.hoisted(() => ({ inbox: new Map(), messages: new Map() }));
vi.mock("../roraArch/services/inboxConversationService.js", () => ({
  unreadInboxV2: async (userId) => {
    const value = unreadFixture.inbox.get(Number(userId));
    if (value instanceof Error) throw value;
    return { version: 2, account: Number(userId), activity: value ?? 0, messages: 99, count: (value ?? 0) + 99 };
  },
}));
vi.mock("../roraArch/services/messagingService.js", () => ({
  unreadAlertMessageCount: async (userId) => {
    const value = unreadFixture.messages.get(Number(userId));
    if (value instanceof Error) throw value;
    return value ?? 0;
  },
}));

const svc = await import("../roraArch/services/accountDevices.js");
const { DEVICE_COOKIE, deviceCredentialHash, newDeviceCredential, securityStamp, setAccountDeviceStore } = svc;

const ACCOUNTS = {
  11: { id: 11, username: "nova", name: "Nova", password: "$2b$hash-11", pfp: null, twoFactor: false },
  12: { id: 12, username: "rhea", name: "Rhea", password: "$2b$hash-12", pfp: null, twoFactor: false },
  13: { id: 13, username: "ixa", name: "Ixa", password: "$2b$hash-13", pfp: null, twoFactor: false },
  14: { id: 14, username: "oro", name: "Oro", password: "$2b$hash-14", pfp: null, twoFactor: false },
};
const stampOf = (id) => securityStamp({ userId: id, passwordHash: ACCOUNTS[id].password, twoFactorEnabled: false });

let store;
let restore;
let deps;
const sessionsStarted = [];
function makeDeps(extra = {}) {
  return {
    store: () => store,
    validateSession: async (req) => ({ ok: Boolean(req.session?.user?.id) }),
    loadAccounts: async (ids) => new Map(ids.map(Number).filter((id) => ACCOUNTS[id]).map((id) => [id, { ...ACCOUNTS[id] }])),
    loadSessionUser: async (id) => (ACCOUNTS[id]
      ? { userRow: { id, username: ACCOUNTS[id].username, password: ACCOUNTS[id].password }, sessionUser: { id, username: ACCOUNTS[id].username } }
      : null),
    settingsRow: async () => ({ settings: {} }),
    findUser: async (id) => (ACCOUNTS[id] ? { id, password: ACCOUNTS[id].password } : null),
    accountBlock: vi.fn(async () => null),
    deactivation: vi.fn(async () => null),
    pendingDeletion: vi.fn(async () => null),
    region: vi.fn(async () => ({ outcome: "allowed" })),
    rateLimit: vi.fn(async () => ({ allowed: true })),
    rotate: vi.fn(async (req, sessionUser) => {
      await new Promise((resolve) => req.session.regenerate(resolve));
      req.session.user = sessionUser;
    }),
    startSession: vi.fn(async (req, sessionUser) => {
      // As identityService.startSessionAfterSignOut: a fresh session (new id) once the old one is gone.
      expect(req.session).toBeUndefined();
      req.sessionID = `fresh-${sessionsStarted.length + 1}`;
      req.session = { user: sessionUser, save: (cb) => cb?.(null), cookie: {} };
      sessionsStarted.push(sessionUser.id);
    }),
    endStreams: vi.fn(),
    profilePicture: async (value) => value || "https://cdn.example/default.png",
    ...extra,
  };
}
async function deviceWith(userIds, { stamps = {} } = {}) {
  const credential = newDeviceCredential();
  const id = await store.issue(deviceCredentialHash(credential));
  const keys = {};
  for (const userId of userIds) keys[userId] = (await store.link({ deviceId: id, userId, via: "login", stamp: stamps[userId] ?? stampOf(userId) })).link_id;
  return { id, credential, keys };
}
const cookieFor = (device) => ({ [DEVICE_COOKIE]: device.credential });

beforeEach(() => {
  store = fakeAccountDeviceStore();
  restore?.();
  restore = setAccountDeviceStore(store);
  deps = makeDeps();
  sessionsStarted.length = 0;
  unreadFixture.inbox = new Map();
  unreadFixture.messages = new Map();
});

describe("S1: unread counts per account", () => {
  test("every account, the active one included, carries unread { notifications, messages } from the real reader", async () => {
    const phone = await deviceWith([11, 12, 13]);
    unreadFixture.inbox.set(11, 2); unreadFixture.messages.set(11, 5);
    unreadFixture.inbox.set(12, 7); unreadFixture.messages.set(12, 120);
    const { unread: _drop, ...withRealReader } = makeDeps();
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    await svc.listDeviceAccounts(req, res, withRealReader);
    expect(res.statusCode).toBe(200);
    expect(res.body.accounts.map((a) => [a.username, a.active, a.unread])).toEqual([
      ["nova", true, { notifications: 2, messages: 5 }],
      ["rhea", false, { notifications: 7, messages: 120 }],
      ["ixa", false, { notifications: 0, messages: 0 }],
    ]);
    // notifications is the inbox ACTIVITY only (its message count, 99 here, is never added).
    expect(JSON.stringify(res.body)).not.toContain("99");
  });

  test("a count that cannot be read is 0 and the list still answers; a sign-in-again account shows 0s without a read", async () => {
    const phone = await deviceWith([11, 12, 13], { stamps: { 13: "0".repeat(64) } });
    unreadFixture.inbox.set(11, new Error("inbox down")); unreadFixture.messages.set(11, 4);
    unreadFixture.inbox.set(13, 9); unreadFixture.messages.set(13, 9);
    const { unread: _drop, ...withRealReader } = makeDeps();
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    await svc.listDeviceAccounts(req, res, withRealReader);
    expect(res.statusCode).toBe(200);
    const byName = Object.fromEntries(res.body.accounts.map((a) => [a.username, a]));
    expect(byName.nova.unread).toEqual({ notifications: 0, messages: 4 });
    expect(byName.ixa).toMatchObject({ signInRequired: true, unread: { notifications: 0, messages: 0 } });
  });

  test("the list is limited per account: 40 per 60 s; over it, 429 RATE_LIMITED with a message", async () => {
    const phone = await deviceWith([11]);
    expect(svc.ACCOUNT_LIST_LIMIT).toEqual({ windowSec: 60, limit: 40 });
    const rateLimit = vi.fn(async ({ key }) => ({ allowed: key !== "auth-accounts:11" }));
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    await svc.listDeviceAccounts(req, res, makeDeps({ rateLimit }));
    expect(rateLimit).toHaveBeenCalledWith({ key: "auth-accounts:11", windowSec: 60, limit: 40 });
    expect(res.statusCode).toBe(429);
    expect(res.body).toMatchObject({ ok: false, code: "RATE_LIMITED" });
    expect(res.body.userMessage.length).toBeGreaterThan(0);
  });
});

describe("S2: logout that switches", () => {
  test("chooses the most recently used other live account; skips revoked and refused ones; revokes a changed stamp", async () => {
    const phone = await deviceWith([11, 12, 13, 14], { stamps: { 14: "0".repeat(64) } });
    await store.use({ deviceId: phone.id, linkId: phone.keys[12] });
    await new Promise((r) => setTimeout(r, 5));
    await store.use({ deviceId: phone.id, linkId: phone.keys[13] });
    await new Promise((r) => setTimeout(r, 5));
    await store.use({ deviceId: phone.id, linkId: phone.keys[14] }); // most recent, but its password changed
    const { req } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    let plan = await svc.planLogoutSwitch(req, 11, deps);
    expect(plan.targetId).toBe(13);
    expect(store.calls).toContainEqual(["revokeLink", expect.objectContaining({ reason: "security_changed" })]);
    // 13 is suspended: the next most recent (12) is chosen.
    deps.accountBlock.mockImplementation(async (id) => (id === 13 ? { code: "account_suspended" } : null));
    plan = await svc.planLogoutSwitch(req, 11, deps);
    expect(plan.targetId).toBe(12);
    // A region refusal or a deactivation is skipped the same way.
    deps.region.mockImplementation(async (_req, id) => (id === 12 ? { outcome: "refused" } : { outcome: "allowed" }));
    expect(await svc.planLogoutSwitch(req, 11, deps)).toBeNull();
  });

  test("after the sign-out, the chosen account starts on a fresh session; the link's use is recorded; the answer names it", async () => {
    const phone = await deviceWith([11, 12]);
    const { req } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    const plan = await svc.planLogoutSwitch(req, 11, deps);
    delete req.session; // signOutThisSession took it away
    const before = store.calls.length;
    const out = await svc.switchAfterLogout(req, plan, { fromUserId: 11 }, deps);
    expect(out).toEqual({ switched: true, account: { accountKey: phone.keys[12], username: "rhea" }, user: { id: 12, username: "rhea" } });
    expect(sessionsStarted).toEqual([12]);
    expect(req.session.user).toEqual({ id: 12, username: "rhea" });
    expect(store.calls.slice(before)).toContainEqual(["use", { deviceId: phone.id, linkId: phone.keys[12] }]);
  });

  test("no other account, no device, or a session that cannot start: a plain logout (switched false)", async () => {
    const alone = await deviceWith([11]);
    const { req } = fakeExchange({ userId: 11, cookies: cookieFor(alone) });
    expect(await svc.planLogoutSwitch(req, 11, deps)).toBeNull();
    expect(await svc.switchAfterLogout(req, null, {}, deps)).toEqual({ switched: false });
    const { req: noDevice } = fakeExchange({ userId: 11 });
    expect(await svc.planLogoutSwitch(noDevice, 11, deps)).toBeNull();
    const phone = await deviceWith([11, 12]);
    const { req: failing } = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    const plan = await svc.planLogoutSwitch(failing, 11, deps);
    delete failing.session;
    const broken = makeDeps({ startSession: async () => { throw new Error("store down"); } });
    expect(await svc.switchAfterLogout(failing, plan, {}, broken)).toEqual({ switched: false });
  });
});

describe("S3: a new account is really added", () => {
  test("deviceLink: linked, full at five accounts, failed otherwise; recorded on the request", async () => {
    expect(svc.deviceLinkOutcome({ linked: true })).toBe("linked");
    expect(svc.deviceLinkOutcome({ linked: false, reason: "DEVICE_FULL" })).toBe("full");
    for (const reason of ["restricted", "unavailable", "account_missing", "invalid", "refused"]) {
      expect(svc.deviceLinkOutcome({ linked: false, reason })).toBe("failed");
    }
    const phone = await deviceWith([11, 12, 13, 14]);
    ACCOUNTS[15] = { id: 15, username: "lyn", name: "Lyn", password: "$2b$hash-15", pfp: null, twoFactor: false };
    ACCOUNTS[16] = { id: 16, username: "kai", name: "Kai", password: "$2b$hash-16", pfp: null, twoFactor: false };
    const five = fakeExchange({ userId: 15, cookies: cookieFor(phone) });
    await svc.linkSignedInAccount(five.req, { userId: 15, via: "signup" }, deps);
    expect(five.req.accountDeviceLink).toBe("linked");
    expect(svc.deviceLinkField(five.req)).toEqual({ deviceLink: "linked" });
    const six = fakeExchange({ userId: 16, cookies: cookieFor(phone) });
    await svc.linkSignedInAccount(six.req, { userId: 16, via: "login" }, deps);
    expect(six.req.accountDeviceLink).toBe("full");
    const blocked = fakeExchange({ userId: 16, cookies: cookieFor(phone) });
    await svc.linkSignedInAccount(blocked.req, { userId: 16, via: "login" }, makeDeps({ accountBlock: async () => ({ code: "account_banned" }) }));
    expect(blocked.req.accountDeviceLink).toBe("failed");
    expect(svc.deviceLinkField({})).toEqual({});
  });

  test("A is signed in; B signs up through the normal sign-up: the list shows both, and switching works both ways", async () => {
    const phone = await deviceWith([11]);
    // createUserAndSetSession: the session rotates to the new account, then it is linked ("signup").
    const signup = fakeExchange({ userId: 11, cookies: cookieFor(phone) });
    await new Promise((resolve) => signup.req.session.regenerate(resolve));
    signup.req.session.user = { id: 12, username: "rhea" };
    expect(await svc.linkSignedInAccount(signup.req, { userId: 12, via: "signup" }, deps)).toMatchObject({ linked: true, created: true });
    expect(signup.req.accountDeviceLink).toBe("linked");

    const asB = fakeExchange({ userId: 12, cookies: cookieFor(phone) });
    await svc.listDeviceAccounts(asB.req, asB.res, deps);
    expect(asB.res.body.accounts.map((a) => [a.username, a.active])).toEqual([["rhea", true], ["nova", false]]);

    const toA = fakeExchange({ userId: 12, cookies: cookieFor(phone), body: { accountKey: phone.keys[11] } });
    await svc.switchDeviceAccount(toA.req, toA.res, deps);
    expect(toA.res.statusCode).toBe(200);
    expect(toA.req.session.user).toEqual({ id: 11, username: "nova" });

    const bKey = asB.res.body.accounts.find((a) => a.username === "rhea").accountKey;
    const toB = fakeExchange({ userId: 11, cookies: cookieFor(phone), body: { accountKey: bKey } });
    await svc.switchDeviceAccount(toB.req, toB.res, deps);
    expect(toB.res.statusCode).toBe(200);
    expect(toB.req.session.user).toEqual({ id: 12, username: "rhea" });
  });
});
