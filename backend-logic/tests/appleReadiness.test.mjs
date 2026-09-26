import test from "node:test";
import assert from "node:assert/strict";
import { appleStorageReady, appleAvailability, requireAppleReady, resetAppleReadinessCache } from "../roraArch/contracts/appleReadiness.js";
import { resetAppleConfigCache } from "../roraArch/contracts/appleConfig.js";
import { authProvidersProjection } from "../roraArch/contracts/authProviderAvailability.js";

const APPLE_ENV = ["APPLE_CLIENT_ID", "APPLE_TEAM_ID", "APPLE_KEY_ID", "APPLE_PRIVATE_KEY", "APPLE_PRIVATE_KEY_PATH", "APPLE_CALLBACK_URL"];

function fakeDb(answer) {
  const calls = [];
  return {
    calls,
    from(table) {
      calls.push(table);
      return {
        select() { return this; },
        limit() { return Promise.resolve(answer); },
      };
    },
  };
}

function withEnv(values, fn) {
  const saved = Object.fromEntries(APPLE_ENV.map((name) => [name, process.env[name]]));
  for (const name of APPLE_ENV) delete process.env[name];
  Object.assign(process.env, values);
  resetAppleConfigCache();
  resetAppleReadinessCache();
  return Promise.resolve().then(fn).finally(() => {
    for (const name of APPLE_ENV) {
      if (saved[name] === undefined) delete process.env[name];
      else process.env[name] = saved[name];
    }
    resetAppleConfigCache();
    resetAppleReadinessCache();
  });
}

const configured = {
  APPLE_CLIENT_ID: "com.example.web",
  APPLE_TEAM_ID: "TEAM",
  APPLE_KEY_ID: "KEY",
  APPLE_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\nnotreal\n-----END PRIVATE KEY-----",
  APPLE_CALLBACK_URL: "https://api.example.test/rora/main/auth/apple/callback",
};

test("a missing token column means not ready, and is re-checked later rather than remembered forever", async () => {
  resetAppleReadinessCache();
  const db = fakeDb({ error: { code: "42703", message: 'column "provider_refresh_token_enc" does not exist' } });
  assert.equal(await appleStorageReady({ db, now: 1_000 }), false);
  assert.equal(await appleStorageReady({ db, now: 2_000 }), false, "within the interval: cached");
  assert.equal(db.calls.length, 1);
  assert.equal(await appleStorageReady({ db, now: 100_000 }), false, "after the interval: probed again");
  assert.equal(db.calls.length, 2);
});

test("a present column is ready and stays ready without another probe", async () => {
  resetAppleReadinessCache();
  const db = fakeDb({ data: [], error: null });
  assert.equal(await appleStorageReady({ db, now: 1_000 }), true);
  assert.equal(await appleStorageReady({ db, now: 900_000 }), true);
  assert.equal(db.calls.length, 1);
});

test("any other failure is not ready — never ready by accident", async () => {
  resetAppleReadinessCache();
  const db = fakeDb({ error: { code: "08006", message: "connection failure" } });
  assert.equal(await appleStorageReady({ db, now: 1_000 }), false);
});

test("availability requires configuration AND storage, and names the missing prerequisite", async () => {
  await withEnv({}, async () => {
    const unconfigured = await appleAvailability({ db: fakeDb({ data: [], error: null }) });
    assert.deepEqual(unconfigured, { configured: false, storage: false, ready: false, missing: "configuration" });
  });
  await withEnv(configured, async () => {
    const noStorage = await appleAvailability({ db: fakeDb({ error: { code: "PGRST204", message: "unknown column" } }), now: 1 });
    assert.deepEqual(noStorage, { configured: true, storage: false, ready: false, missing: "storage_migration" });
  });
  await withEnv(configured, async () => {
    const ready = await appleAvailability({ db: fakeDb({ data: [], error: null }), now: 1 });
    assert.deepEqual(ready, { configured: true, storage: true, ready: true, missing: null });
  });
});

test("the start-route guard redirects with the existing unavailable code when Apple is not ready", async () => {
  await withEnv({}, async () => {
    const guard = requireAppleReady(() => "https://app.example.test/login", { appendQueryParams: (base, params) => `${base}?${new URLSearchParams(params)}` });
    let redirected = null;
    let passed = 0;
    await guard({}, { redirect: (url) => { redirected = url; } }, () => { passed += 1; });
    assert.equal(passed, 0);
    assert.equal(redirected, "https://app.example.test/login?error=oauth_provider_unavailable&provider=apple");
  });
});

test("the public projection is one boolean per provider and nothing else", () => {
  const projection = authProvidersProjection({ google: true, discord: true, apple: false, secret: "x" });
  assert.deepEqual(JSON.parse(JSON.stringify(projection)), {
    providers: { google: { available: true }, discord: { available: true }, apple: { available: false } },
  });
  assert.deepEqual(JSON.parse(JSON.stringify(authProvidersProjection({}))), {
    providers: { google: { available: false }, discord: { available: false }, apple: { available: false } },
  });
  assert.equal(JSON.stringify(projection).includes("secret"), false);
});
