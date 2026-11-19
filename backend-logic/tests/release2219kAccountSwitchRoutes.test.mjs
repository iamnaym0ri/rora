// Release 2.2.19k S3 (owner brief J1–J5): the account switch on the REAL main router (mainController, mounted at
// /rora/main), with the database as in-memory tables (tests/helpers/memoryTables.mjs) and the migration 64 functions
// as the in-memory double (tests/helpers/fakeAccountDeviceStore.mjs).
//   - the three routes exist beside the other /auth/* routes and are not behind requireAuth (an account held at a
//     gate can still switch away); each ends in the service's handler;
//   - POST /logout ends THIS device's link to the account (not listed again) and, with nothing left to list,
//     retires the credential and clears its cookie; another device's link and another account's are untouched;
//   - DELETE /auth/accounts/:key of the ACTIVE account is that same sign-out;
//   - POST /auth/region links the account with how its pending sign-in started (password, second factor, OAuth).
import { afterAll, beforeEach, describe, expect, test, vi } from "vitest";
// The account switch ships OFF (RORA_ACCOUNT_SWITCH); this suite runs it ON. Its off state: release2219kAccountSwitchDark.test.mjs.
process.env.RORA_ACCOUNT_SWITCH = "on";
afterAll(() => { delete process.env.RORA_ACCOUNT_SWITCH; });
import { fakeAccountDeviceStore, fakeExchange } from "./helpers/fakeAccountDeviceStore.mjs";
import { generateKeyMaterial } from "../shared/protectedData.js";

process.env.RORA_VERIFIER_KEY_ACTIVE ||= "k1";
process.env.RORA_VERIFIER_KEY_K1 ||= generateKeyMaterial();

const h = vi.hoisted(() => ({ memory: null }));
vi.mock("../shared/db.js", () => ({ supabase: { from: (...a) => h.memory.client.from(...a), rpc: (...a) => h.memory.client.rpc(...a) } }));
vi.mock("../shared/logger.js", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn(), fatal: vi.fn(), child: () => ({ info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() }) } }));

const { createMemoryTables } = await import("./helpers/memoryTables.mjs");
h.memory = createMemoryTables({});
const { default: router } = await import("../roraArch/mainController.js");
const { default: requireAuth } = await import("../middlewares/requireAuth.js");
const devices = await import("../roraArch/services/accountDevices.js");
const { DEVICE_COOKIE, deviceCredentialHash, newDeviceCredential, setAccountDeviceStore } = devices;

const route = (method, path) => router.stack.find((l) => l.route?.path === path && l.route.methods[method]);
const handlerOf = (method, path) => route(method, path).route.stack.at(-1).handle;

let store;
let restore;
async function device(userIds) {
  const credential = newDeviceCredential();
  const id = await store.issue(deviceCredentialHash(credential));
  const keys = {};
  for (const userId of userIds) keys[userId] = (await store.link({ deviceId: id, userId, via: "login", stamp: "a".repeat(64) })).link_id;
  return { id, credential, keys };
}
function signedInOn(dev, { userId = 30, params = {}, body = {} } = {}) {
  const exchange = fakeExchange({ userId, cookies: dev ? { [DEVICE_COOKIE]: dev.credential } : {}, params, body });
  exchange.req.session.destroy = (callback) => { delete exchange.req.session; callback(null); };
  return exchange;
}

beforeEach(() => {
  h.memory = createMemoryTables({
    rora: [{ id: 42, username: "person", password: "stored-hash", birth_date: "2000-01-01", role: "user" },
      { id: 30, username: "me", password: "my-hash", birth_date: "2000-01-01", role: "user" }],
    user_profiles: [{ user_id: 42, profile_picture: null }],
    rora_main_settings: [],
    moderation_subject_state: [],
  });
  store = fakeAccountDeviceStore();
  restore?.();
  restore = setAccountDeviceStore(store);
});

describe("the routes on the real main router", () => {
  test("GET /auth/accounts, POST /auth/accounts/switch, DELETE /auth/accounts/:accountKey: one handler each, not behind requireAuth", () => {
    for (const [method, path] of [["get", "/auth/accounts"], ["post", "/auth/accounts/switch"], ["delete", "/auth/accounts/:accountKey"]]) {
      const layer = route(method, path);
      expect(layer, `${method} ${path}`).toBeTruthy();
      expect(layer.route.stack).toHaveLength(1);
      expect(layer.route.stack[0].handle).not.toBe(requireAuth);
    }
    const order = router.stack.filter((l) => l.route).map((l) => l.route.path);
    expect(order.indexOf("/auth/accounts")).toBeGreaterThan(order.indexOf("/logout"));
  });
});

describe("POST /logout", () => {
  test("ends this device's link to the account (not listed again); the device's other accounts and other devices keep theirs; the response is unchanged", async () => {
    const phone = await device([30, 31]);
    const laptop = await device([30]);
    const { req, res } = signedInOn(phone);
    await handlerOf("post", "/logout")(req, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ message: "Successfully logged out :)" });
    expect(store.calls).toContainEqual(["end", { deviceId: phone.id, userId: 30, reason: "logout" }]);
    expect((await store.list(phone.id)).map((r) => r.user_id)).toEqual([31]);
    expect((await store.list(laptop.id)).map((r) => r.user_id)).toEqual([30]);
    expect(res.cleared.map((c) => c.name)).not.toContain(DEVICE_COOKIE);
    expect(res.cleared.map((c) => c.name)).toContain("connect.sid");
  });

  test("with nothing left to list, the credential is retired and its cookie cleared", async () => {
    const solo = await device([30]);
    const { req, res } = signedInOn(solo);
    await handlerOf("post", "/logout")(req, res);
    expect(res.statusCode).toBe(200);
    expect(store.devices.get(solo.id).revoked).toBe(true);
    expect(res.cleared.map((c) => c.name)).toContain(DEVICE_COOKIE);
  });

  test("without a readable device cookie, the device recorded in the session at sign-in is the one whose link ends", async () => {
    const phone = await device([30, 31]);
    const { req, res } = signedInOn(null);
    req.session.accountDeviceId = phone.id;
    await handlerOf("post", "/logout")(req, res);
    expect(res.statusCode).toBe(200);
    expect(store.calls).toContainEqual(["end", { deviceId: phone.id, userId: 30, reason: "logout" }]);
  });

  test("a sign-out that did not happen (the session row stands) ends no link", async () => {
    const phone = await device([30]);
    const { req, res } = signedInOn(phone);
    req.session.destroy = (callback) => callback(new Error("store down"));
    req.sessionStore = { destroy: (_id, callback) => callback(new Error("store down")) };
    await handlerOf("post", "/logout")(req, res);
    expect(res.statusCode).toBe(503);
    expect(store.calls.some(([op]) => op === "end")).toBe(false);
  });
});

describe("DELETE /auth/accounts/:accountKey (the active account)", () => {
  test("is the logout: the session ends and this device's link ends; the answer says signedOut", async () => {
    const phone = await device([30, 31]);
    const { req, res } = signedInOn(phone, { params: { accountKey: phone.keys[30] } });
    await handlerOf("delete", "/auth/accounts/:accountKey")(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect(res.body).toEqual({ ok: true, removed: true, signedOut: true });
    expect(req.session).toBeUndefined();
    expect(store.calls).toContainEqual(["end", { deviceId: phone.id, userId: 30, reason: "logout" }]);
    expect((await store.list(phone.id)).map((r) => r.user_id)).toEqual([31]);
  });
});

describe("POST /auth/region (a pending sign-in finished by declaring a state)", () => {
  test.each([["password", "login"], ["two_factor", "2fa"], ["oauth", "oauth"]])("started by %s: linked '%s'", async (startedBy, via) => {
    const { req, res } = signedInOn(null, { userId: null, body: { region: "CA" } });
    req.session.pendingRegionSignIn = { userId: 42, via: startedBy, at: Date.now() };
    await handlerOf("post", "/auth/region")(req, res);
    expect(res.statusCode, JSON.stringify(res.body)).toBe(200);
    expect(req.session.user.id).toBe(42);
    const linked = store.calls.find(([op]) => op === "link");
    expect(linked?.[1]).toMatchObject({ userId: 42, via });
  });
});
