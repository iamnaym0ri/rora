// Release 2.2.19k S3 (owner brief J1–J5): the account switch's routes and hooks, on the REAL service
// (roraArch/services/accountDevices.js) with the database replaced by the in-memory double of the migration 64
// functions (tests/helpers/fakeAccountDeviceStore.mjs; the SQL itself is proved in
// release2219kAccountDevices.pgproof.mjs). Everything outside the service (accounts, gates, rate limits, the session
// rotation) is injected through the routes' own dependency seam.
//   - GET /auth/accounts: issues the device credential (cookie attributes), links from the session, lists, labels the
//     active row, shows security-revoked rows as signInRequired, revokes a stale stamp, `full` at the cap;
//   - POST /auth/accounts/switch: every refusal (401, 404 ×4, 409 ×3, 403 per gate, 429 ×3, 503) with a userMessage and
//     nothing rotated; the success path rotates once, ends the old session's streams, answers the /me user;
//   - the cookie rolls with every read; a device unseen for 400 days is never read again and is pruned;
//   - DELETE /auth/accounts/:accountKey: another account (its rows deleted; a device left empty is deleted → cookie
//     cleared), the active one (the sign-out path), refusals;
//   - the link hook: after the sign-in, never for a banned account, never past the cap, never failing the sign-in.
//
//   SUPABASE_URL=http://127.0.0.1:9 SUPABASE_SERVICE_ROLE_KEY=x npx vitest run tests/release2219kAccountSwitch.test.mjs
import { beforeEach, describe, expect, test, vi } from "vitest";
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";

vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

const svc = await import("../roraArch/services/accountDevices.js");
const { DEVICE_COOKIE, deviceCredentialHash, newDeviceCredential, securityStamp, setAccountDeviceStore } = svc;

const ACCOUNTS = {
  11: { id: 11, username: "nova", name: "Nova", password: "$2b$hash-11", pfp: "https://cdn.example/11.png", twoFactor: false },
  12: { id: 12, username: "rhea", name: "Rhea", password: "$2b$hash-12", pfp: null, twoFactor: false },
  13: { id: 13, username: "ixa", name: "", password: "$2b$hash-13", pfp: null, twoFactor: true },
  14: { id: 14, username: "oro", name: "Oro", password: "$2b$hash-14", pfp: null, twoFactor: false },
  15: { id: 15, username: "lyn", name: "Lyn", password: "$2b$hash-15", pfp: null, twoFactor: false },
  16: { id: 16, username: "kai", name: "Kai", password: "$2b$hash-16", pfp: null, twoFactor: false },
};
const stampOf = (id) => securityStamp({ userId: id, passwordHash: ACCOUNTS[id].password, twoFactorEnabled: ACCOUNTS[id].twoFactor });

let store;
let restore;
let limits;
let deps;
function makeDeps() {
  return {
    store: () => store,
    validateSession: async (req) => ({ ok: Boolean(req.session?.user?.id) }),
    loadAccounts: async (ids) => new Map(ids.map(Number).filter((id) => ACCOUNTS[id]).map((id) => [id, { ...ACCOUNTS[id] }])),
    loadSessionUser: async (id) => (ACCOUNTS[id]
      ? { userRow: { id, username: ACCOUNTS[id].username, password: ACCOUNTS[id].password }, sessionUser: { id, username: ACCOUNTS[id].username } }
      : null),
    settingsRow: async (id) => ({ settings: { account: { twoFactorEnabled: ACCOUNTS[id]?.twoFactor === true } } }),
    findUser: async (id) => (ACCOUNTS[id] ? { id, password: ACCOUNTS[id].password } : null),
    accountBlock: vi.fn(async () => null),
    deactivation: vi.fn(async () => null),
    pendingDeletion: vi.fn(async () => null),
    region: vi.fn(async () => ({ outcome: "allowed" })),
    rateLimit: vi.fn(async ({ key }) => ({ allowed: !limits.has(key.split(":").slice(0, 2).join(":")) })),
    rotate: vi.fn(async (req, sessionUser) => {
      await new Promise((resolve) => req.session.regenerate(resolve));
      req.session.user = sessionUser;
    }),
    endStreams: vi.fn(),
    profilePicture: async (value) => value || "https://cdn.example/default.png",
    // 2.2.19n S1: each account's unread counts (the real reader is tested in release2219nAccountUnread.test.mjs).
    unread: vi.fn(async (userId) => ({ notifications: userId % 7, messages: userId % 5 })),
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
const expectRefusal = (res, status, code) => {
  expect(res.statusCode).toBe(status);
  expect(res.body).toMatchObject({ ok: false, code });
  expect(typeof res.body.userMessage).toBe("string");
  expect(res.body.userMessage.length).toBeGreaterThan(0);
};

beforeEach(() => {
  store = fakeAccountDeviceStore();
  restore?.();
  restore = setAccountDeviceStore(store);
  limits = new Set();
  deps = makeDeps();
  for (const id of Object.keys(ACCOUNTS)) Object.assign(ACCOUNTS[id], { password: `$2b$hash-${id}`, twoFactor: Number(id) === 13 });
});

describe("GET /auth/accounts", () => {
  test("signed out: 401 with a userMessage", async () => {
    const { req, res } = fakeExchange({ userId: null });
    await svc.listDeviceAccounts(req, res, deps);
    expectRefusal(res, 401, "UNAUTHORIZED");
  });

  test("first call from a signed-in session: issues the credential (httpOnly, Secure, SameSite=None, Path=/, 400 days), links the session's account, lists it", async () => {
    const { req, res } = fakeExchange({ userId: 11 });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.statusCode).toBe(200);
    const cookie = res.cookies.find((c) => c.name === DEVICE_COOKIE);
    expect(cookie.value).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(cookie.options).toMatchObject({ httpOnly: true, secure: true, sameSite: "none", path: "/", maxAge: 400 * 24 * 3600 * 1000 });
    // The server keeps only the hash.
    expect([...store.devices.values()][0].hash).toBe(deviceCredentialHash(cookie.value));
    expect(store.links).toHaveLength(1);
    expect(store.links[0]).toMatchObject({ user_id: 11, linked_via: "session", security_stamp: stampOf(11) });
    expect(req.session.accountDeviceId).toBe(store.links[0].device_id);
    expect(res.body).toEqual({ ok: true, cap: 5, accounts: [{
      accountKey: store.links[0].id, username: "nova", displayName: "Nova", pfp: "https://cdn.example/11.png", active: true, signInRequired: false,
      unread: { notifications: 4, messages: 1 },
    }] });
    expect(res.headers["Cache-Control"]).toBe("private, no-store");
  });

  test("the device's accounts: active first, then in the order added; opaque keys, never user ids; a security-revoked one shows signInRequired; a logged-out one is gone", async () => {
    const device = await deviceWith([12, 11, 13, 14]);
    await store.revokeLink({ deviceId: device.id, linkId: device.keys[13], reason: "password_changed" });
    await store.end({ deviceId: device.id, userId: 14, reason: "logout" });
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.statusCode).toBe(200);
    expect(res.body.accounts.map((a) => [a.username, a.active, a.signInRequired])).toEqual([["nova", true, false], ["rhea", false, false], ["ixa", false, true]]);
    for (const a of res.body.accounts) {
      expect(a.accountKey).toMatch(/^[0-9a-f-]{36}$/);
      expect(Object.values(a)).not.toContain(12);
    }
    expect(res.body.accounts[2].displayName).toBe("");
    // The cookie is re-issued (rolling); no new device or link was made.
    expect(res.cookies.find((c) => c.name === DEVICE_COOKIE).value).toBe(device.credential);
    expect(store.calls.filter(([op]) => op === "issue")).toHaveLength(1);
  });

  test("a live link whose account's password or second factor changed is revoked when listed, and shows signInRequired", async () => {
    const device = await deviceWith([11, 12]);
    ACCOUNTS[12].password = "$2b$hash-12-new";
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.body.accounts.find((a) => a.username === "rhea").signInRequired).toBe(true);
    expect(store.calls).toContainEqual(["revokeLink", { deviceId: device.id, linkId: device.keys[12], reason: "security_changed" }]);
  });

  test("the cookie is re-issued every time the server reads it; a device not seen for 400 days is never read again and is pruned (a fresh one is issued)", async () => {
    const device = await deviceWith([11, 12]);
    store.clock.now += 399 * 24 * 3600 * 1000;
    let { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.body.accounts).toHaveLength(2);
    expect(res.cookies.filter((c) => c.name === DEVICE_COOKIE)).toEqual([expect.objectContaining({ value: device.credential, options: expect.objectContaining({ maxAge: 400 * 24 * 3600 * 1000 }) })]);
    store.clock.now += 401 * 24 * 3600 * 1000;
    ({ req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) }));
    await svc.listDeviceAccounts(req, res, deps);
    expect(store.devices.has(device.id)).toBe(false);
    expect(store.links.some((l) => l.device_id === device.id)).toBe(false);
    expect(res.cookies.find((c) => c.name === DEVICE_COOKIE).value).not.toBe(device.credential);
    expect(res.body.accounts.map((a) => a.username)).toEqual(["nova"]);
  });

  test("a cookie that names no device any more (its last account erased, or pruned) is cleared; a restricted account on a device with no credential gets none and an empty list", async () => {
    const device = await deviceWith([11]);
    store.devices.delete(device.id);
    let { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    deps.accountBlock.mockResolvedValueOnce({ code: "account_banned" });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.cleared.map((c) => c.name)).toEqual([DEVICE_COOKIE]);
    expect(res.cookies).toEqual([]);
    expect(res.body).toEqual({ ok: true, cap: 5, accounts: [] });
    expect(store.calls.filter(([op]) => op === "issue")).toHaveLength(1); // only deviceWith's own
    ({ req, res } = fakeExchange({ userId: 11 }));
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.body.accounts.map((a) => a.username)).toEqual(["nova"]);
    expect(res.cookies.map((c) => c.name)).toEqual([DEVICE_COOKIE]);
  });

  test("`full: true` once the device holds 5 live accounts", async () => {
    const device = await deviceWith([11, 12, 13, 14, 15]);
    const { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    await svc.listDeviceAccounts(req, res, deps);
    expect(res.body).toMatchObject({ ok: true, cap: 5, full: true });
    expect(res.body.accounts).toHaveLength(5);
  });

  test("migration 64 absent: 501 ACCOUNTS_UNAVAILABLE (the client keeps one account); any other failure: 503, each with a userMessage", async () => {
    store.resolve = async () => { throw Object.assign(new Error("Could not find the function public.account_device_resolve_v1"), { code: "PGRST202" }); };
    let { req, res } = fakeExchange({ userId: 11, cookies: { [DEVICE_COOKIE]: newDeviceCredential() } });
    await svc.listDeviceAccounts(req, res, deps);
    expectRefusal(res, 501, "ACCOUNTS_UNAVAILABLE");
    store.resolve = async () => { throw Object.assign(new Error("connection reset"), { code: "08006" }); };
    ({ req, res } = fakeExchange({ userId: 11, cookies: { [DEVICE_COOKIE]: newDeviceCredential() } }));
    await svc.listDeviceAccounts(req, res, deps);
    expectRefusal(res, 503, "ACCOUNTS_FAILED");
  });
});

describe("POST /auth/accounts/switch", () => {
  async function switchTo(accountKey, { device, userId = 11, cookies } = {}) {
    const exchange = fakeExchange({ userId, cookies: cookies ?? (device ? cookieFor(device) : {}), body: { accountKey } });
    await svc.switchDeviceAccount(exchange.req, exchange.res, deps);
    return exchange;
  }

  test("success: the session rotates once onto the account, the old session's streams end, the link records its use, the answer is the /me user", async () => {
    const device = await deviceWith([11, 12]);
    const { req, res } = await switchTo(device.keys[12], { device });
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, user: { id: 12, username: "rhea" } });
    expect(deps.rotate).toHaveBeenCalledOnce();
    expect(req.sessionID).toBe("session-1-rotated-1");
    expect(req.session.user.id).toBe(12);
    expect(deps.endStreams).toHaveBeenCalledWith({ userId: 11, session: "session-1" });
    expect(store.calls).toContainEqual(["use", { deviceId: device.id, linkId: device.keys[12] }]);
    // The gates ran, for the account switched TO, with this request.
    expect(deps.accountBlock).toHaveBeenCalledWith(12);
    expect(deps.deactivation).toHaveBeenCalledWith(12);
    expect(deps.pendingDeletion).toHaveBeenCalledWith(12);
    expect(deps.region).toHaveBeenCalledWith(req, 12);
  });

  test("switching to the account already active: 200 with the same user, nothing rotates", async () => {
    const device = await deviceWith([11, 12]);
    const { res } = await switchTo(device.keys[11], { device });
    expect(res.statusCode).toBe(200);
    expect(res.body.user.id).toBe(11);
    expect(deps.rotate).not.toHaveBeenCalled();
  });

  test("401 signed out; 404 ACCOUNT_NOT_ON_DEVICE for a malformed key, no device credential, an unknown key, another device's key, a logged-out or removed link", async () => {
    const device = await deviceWith([11, 12, 13, 14]);
    const other = await deviceWith([15]);
    let { res } = await switchTo(device.keys[12], { device, userId: null });
    expectRefusal(res, 401, "UNAUTHORIZED");
    for (const [key, opts] of [
      ["not-a-key", { device }],
      [device.keys[12], { cookies: {} }],
      [device.keys[12], { cookies: { [DEVICE_COOKIE]: newDeviceCredential() } }],
      ["00000000-0000-4000-8000-999999999999", { device }],
      [other.keys[15], { device }],
    ]) {
      ({ res } = await switchTo(key, opts));
      expectRefusal(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    }
    await store.end({ deviceId: device.id, userId: 13, reason: "logout" });
    await store.revokeLink({ deviceId: device.id, linkId: device.keys[14], reason: "removed" });
    for (const key of [device.keys[13], device.keys[14]]) {
      ({ res } = await switchTo(key, { device }));
      expectRefusal(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    }
    expect(deps.rotate).not.toHaveBeenCalled();
  });

  test("409 SIGN_IN_REQUIRED: a security-revoked link; a stamp that no longer matches (the link is revoked then); a 16-17 account whose state is unknown", async () => {
    const device = await deviceWith([11, 12, 13, 14]);
    await store.revokeLink({ deviceId: device.id, linkId: device.keys[12], reason: "sessions_revoked" });
    let { res } = await switchTo(device.keys[12], { device });
    expectRefusal(res, 409, "SIGN_IN_REQUIRED");
    expect(res.body.reason).toBe("sessions_revoked");

    // Password changed after the link was made.
    ACCOUNTS[13].password = "$2b$changed";
    ({ res } = await switchTo(device.keys[13], { device }));
    expectRefusal(res, 409, "SIGN_IN_REQUIRED");
    expect(res.body).toMatchObject({ reason: "security_changed", userMessage: "Sign in to @ixa again to switch to it." });
    expect(store.links.find((l) => l.id === device.keys[13])).toMatchObject({ revoked_reason: "security_changed" });

    // Two-factor turned on after the link was made.
    ACCOUNTS[14].twoFactor = true;
    ({ res } = await switchTo(device.keys[14], { device }));
    expectRefusal(res, 409, "SIGN_IN_REQUIRED");
    expect(store.links.find((l) => l.id === device.keys[14]).revoked_reason).toBe("security_changed");

    // Region: no step for a declared state during a switch; the link is NOT revoked.
    const fresh = await deviceWith([11, 15]);
    deps.region.mockResolvedValueOnce({ outcome: "region_required", status: 428, body: { code: "region_required" } });
    ({ res } = await switchTo(fresh.keys[15], { device: fresh }));
    expectRefusal(res, 409, "SIGN_IN_REQUIRED");
    expect(res.body.reason).toBe("region_required");
    expect(store.links.find((l) => l.id === fresh.keys[15]).revoked_at).toBeNull();
    expect(deps.rotate).not.toHaveBeenCalled();
  });

  test("403 with the gate's own code: banned, suspended, dormant, scheduled for deletion, region refused; 503 when the age read fails; nothing rotates", async () => {
    const device = await deviceWith([11, 12]);
    const cases = [
      [() => deps.accountBlock.mockResolvedValueOnce({ code: "account_banned", message: "banned" }), 403, "account_banned", "@rhea has been permanently banned."],
      [() => deps.accountBlock.mockResolvedValueOnce({ code: "account_suspended", message: "suspended", suspended_until: "2099-01-01" }), 403, "account_suspended", "@rhea is suspended."],
      [() => deps.deactivation.mockResolvedValueOnce({ reactivateAfter: "2099-01-01" }), 403, "account_deactivated", "@rhea is deactivated for now."],
      [() => deps.pendingDeletion.mockResolvedValueOnce({ status: "pending", purge_after: "2099-01-01" }), 403, "account_pending_deletion", null],
      [() => deps.region.mockResolvedValueOnce({ outcome: "refused", status: 403, body: { ok: false, code: "region_requires_adult", message: "Not available in your state." } }), 403, "region_requires_adult", null],
      [() => deps.region.mockResolvedValueOnce({ outcome: "unavailable", status: 503, body: { ok: false, code: "age_status_unavailable", message: "x" } }), 503, "age_status_unavailable", null],
    ];
    for (const [arrange, status, code, message] of cases) {
      arrange();
      const { res } = await switchTo(device.keys[12], { device });
      expectRefusal(res, status, code);
      if (message) expect(res.body.userMessage).toBe(message);
    }
    expect(deps.rotate).not.toHaveBeenCalled();
    // The link stays: a gate is not a security change.
    expect(store.links.find((l) => l.id === device.keys[12]).revoked_at).toBeNull();
  });

  test("429 RATE_LIMITED per device per minute, per device per hour, and per account switched to; the device limits apply before any account is read", async () => {
    const device = await deviceWith([11, 12]);
    for (const bucket of ["account_switch:device", "account_switch:device_hour", "account_switch:account"]) {
      limits = new Set([bucket]);
      store.calls.length = 0;
      const { res } = await switchTo(device.keys[12], { device });
      expectRefusal(res, 429, "RATE_LIMITED");
      if (bucket !== "account_switch:account") expect(store.calls.some(([op]) => op === "list")).toBe(false);
    }
    expect(deps.rotate).not.toHaveBeenCalled();
    const keys = deps.rateLimit.mock.calls.map(([opts]) => opts);
    expect(keys).toContainEqual({ key: `account_switch:device:${device.id}`, windowSec: 60, limit: 10 });
    expect(keys).toContainEqual({ key: `account_switch:device_hour:${device.id}`, windowSec: 3600, limit: 60 });
    expect(keys).toContainEqual({ key: "account_switch:account:12", windowSec: 3600, limit: 30 });
  });

  test("a read that fails while checking the account: 503 account_status_unavailable; a rotation that fails: 503 SWITCH_FAILED; neither switches", async () => {
    const device = await deviceWith([11, 12]);
    deps.accountBlock.mockRejectedValueOnce(Object.assign(new Error("down"), { code: "08006" }));
    let { res, req } = await switchTo(device.keys[12], { device });
    expectRefusal(res, 503, "account_status_unavailable");
    expect(req.session.user.id).toBe(11);
    deps.rotate.mockRejectedValueOnce(new Error("store down"));
    ({ res, req } = await switchTo(device.keys[12], { device }));
    expectRefusal(res, 503, "SWITCH_FAILED");
    expect(deps.endStreams).not.toHaveBeenCalled();
  });
});

describe("DELETE /auth/accounts/:accountKey", () => {
  test("another account: its rows on this device are deleted (live or 'sign in again'); a device left with no account is deleted and its cookie cleared", async () => {
    const device = await deviceWith([11, 12]);
    await store.revokeLink({ deviceId: device.id, linkId: device.keys[11], reason: "password_changed" });
    let { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device), params: { accountKey: device.keys[12] } });
    const signOut = vi.fn();
    await svc.removeDeviceAccount(req, res, { signOut }, deps);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true, removed: true, signedOut: false });
    expect(signOut).not.toHaveBeenCalled();
    expect(store.links.some((l) => l.user_id === 12)).toBe(false);
    expect(res.cleared).toHaveLength(0);
    // The last row (the active account's own security-revoked link) removed: the device row is deleted.
    ({ req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device), params: { accountKey: device.keys[11] } }));
    req.session.user.id = 99; // signed in as an account this device does not hold
    await svc.removeDeviceAccount(req, res, { signOut }, deps);
    expect(res.body).toEqual({ ok: true, removed: true, signedOut: false });
    expect(res.cleared.map((c) => c.name)).toEqual([DEVICE_COOKIE]);
    expect(store.devices.has(device.id)).toBe(false);
    expect(store.links).toEqual([]);
  });

  test("the active account: a full sign-out through the logout path; a sign-out that did not happen answers its 503 with a userMessage", async () => {
    const device = await deviceWith([11, 12]);
    let { req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device), params: { accountKey: device.keys[11] } });
    const signOut = vi.fn(async () => ({ ok: true }));
    await svc.removeDeviceAccount(req, res, { signOut }, deps);
    expect(signOut).toHaveBeenCalledWith(req, res);
    expect(res.body).toEqual({ ok: true, removed: true, signedOut: true });
    ({ req, res } = fakeExchange({ userId: 11, cookies: cookieFor(device), params: { accountKey: device.keys[11] } }));
    await svc.removeDeviceAccount(req, res, { signOut: async () => ({ ok: false, status: 503, body: { code: "logout_incomplete" } }) }, deps);
    expectRefusal(res, 503, "logout_incomplete");
  });

  test("refusals: 401 signed out; 404 for a malformed key, no device, a key this device does not hold", async () => {
    const device = await deviceWith([11, 12]);
    const other = await deviceWith([13]);
    let { req, res } = fakeExchange({ userId: null, cookies: cookieFor(device), params: { accountKey: device.keys[12] } });
    await svc.removeDeviceAccount(req, res, {}, deps);
    expectRefusal(res, 401, "UNAUTHORIZED");
    for (const [cookies, key] of [[cookieFor(device), "nope"], [{}, device.keys[12]], [cookieFor(device), other.keys[13]]]) {
      ({ req, res } = fakeExchange({ userId: 11, cookies, params: { accountKey: key } }));
      await svc.removeDeviceAccount(req, res, {}, deps);
      expectRefusal(res, 404, "ACCOUNT_NOT_ON_DEVICE");
    }
  });
});

describe("the link hook (every full sign-in path calls it after its gates)", () => {
  const linkDeps = () => ({
    store: () => store,
    accountBlock: vi.fn(async () => null),
    findUser: async (id) => ({ id, password: ACCOUNTS[id].password }),
    settingsRow: async (id) => ({ settings: { account: { twoFactorEnabled: ACCOUNTS[id].twoFactor } } }),
  });

  test("links the signed-in account with how it signed in and the stamp of its password hash and second factor; issues the device when there is none", async () => {
    const { req, res } = fakeExchange({ userId: 13 });
    const outcome = await svc.linkSignedInAccount(req, { userRow: { id: 13, password: ACCOUNTS[13].password }, via: "2fa" }, linkDeps());
    expect(outcome).toMatchObject({ linked: true, created: true });
    expect(store.links[0]).toMatchObject({ user_id: 13, linked_via: "2fa", security_stamp: stampOf(13) });
    expect(res.cookies.map((c) => c.name)).toEqual([DEVICE_COOKIE]);
    expect(req.session.accountDeviceId).toBe(store.links[0].device_id);
    // The same device again: the same key, refreshed.
    const again = fakeExchange({ userId: 13, cookies: { [DEVICE_COOKIE]: res.cookies[0].value } });
    expect(await svc.linkSignedInAccount(again.req, { userId: 13, via: "login" }, linkDeps())).toEqual({ linked: true, linkId: outcome.linkId, created: false });
    expect(store.calls.filter(([op]) => op === "issue")).toHaveLength(1);
  });

  test("a full device is left as it is; a banned or suspended account is never linked (and no credential is issued for it); bad input and a store failure answer quietly", async () => {
    const device = await deviceWith([11, 12, 13, 14, 15]);
    let { req } = fakeExchange({ userId: 16, cookies: cookieFor(device) });
    expect(await svc.linkSignedInAccount(req, { userId: 16, via: "login" }, linkDeps())).toEqual({ linked: false, reason: "DEVICE_FULL" });
    await store.end({ deviceId: device.id, userId: 15, reason: "logout" });
    const blocked = linkDeps();
    blocked.accountBlock.mockResolvedValueOnce({ code: "account_banned" });
    const fresh = fakeExchange({ userId: 16 });
    expect(await svc.linkSignedInAccount(fresh.req, { userId: 16, via: "login" }, blocked)).toEqual({ linked: false, reason: "restricted" });
    expect(fresh.res.cookies).toHaveLength(0);
    expect(store.links.filter((l) => l.user_id === 16)).toHaveLength(0);
    ({ req } = fakeExchange({ userId: 16, cookies: cookieFor(device) }));
    expect(await svc.linkSignedInAccount(req, { userId: 16, via: "carrier-pigeon" }, linkDeps())).toEqual({ linked: false, reason: "invalid" });
    const broken = { ...linkDeps(), store: () => ({ ...store, resolve: async () => { throw new Error("down"); } }) };
    ({ req } = fakeExchange({ userId: 16, cookies: cookieFor(device) }));
    await expect(svc.linkSignedInAccount(req, { userId: 16, via: "login" }, broken)).resolves.toEqual({ linked: false, reason: "unavailable" });
    ({ req } = fakeExchange({ userId: 16, cookies: cookieFor(device) }));
    expect(await svc.linkSignedInAccount(req, { userId: 16, via: "login" }, linkDeps())).toMatchObject({ linked: true, created: true });
  });

  test("the stamp: a different password hash, second-factor state or account gives a different stamp", () => {
    const base = securityStamp({ userId: 11, passwordHash: "h", twoFactorEnabled: false });
    expect(securityStamp({ userId: 11, passwordHash: "h2", twoFactorEnabled: false })).not.toBe(base);
    expect(securityStamp({ userId: 11, passwordHash: "h", twoFactorEnabled: true })).not.toBe(base);
    expect(securityStamp({ userId: 12, passwordHash: "h", twoFactorEnabled: false })).not.toBe(base);
    expect(base).toMatch(/^[0-9a-f]{64}$/);
  });

  test("prepareSessionDevice resolves (never issues) this request's device and records it in the session", async () => {
    const device = await deviceWith([11]);
    let { req } = fakeExchange({ userId: 11, cookies: cookieFor(device) });
    expect((await svc.prepareSessionDevice(req, { store })).id).toBe(device.id);
    expect(req.session.accountDeviceId).toBe(device.id);
    ({ req } = fakeExchange({ userId: 11 }));
    expect(await svc.prepareSessionDevice(req, { store })).toBeNull();
    expect(req.session.accountDeviceId).toBeUndefined();
    expect(store.calls.filter(([op]) => op === "issue")).toHaveLength(1);
  });
});
