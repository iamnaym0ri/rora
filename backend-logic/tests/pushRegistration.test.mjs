/**
 * Registration, attachment and detachment, against a fake store that records
 * the exact conditional writes the real model performs.
 *
 * The fake enforces the two conditions the database enforces — a write matches
 * only when the installation id AND the attachment revision match — so a test
 * that passes here is testing the same rule the schema does, not a friendlier
 * one. (`tests/pushDeliverySchema.pgproof.mjs` checks the schema itself on a
 * real Postgres.)
 *
 * Run: node --test tests/pushRegistration.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";

import {
  attachInstallation, detachInstallationFor, detachSessionInstallation, detachSignedOutSession, readPushState,
  rememberSessionInstallation, sessionInstallationId,
  SESSION_INSTALLATION_COOKIE, sessionInstallationCookieValue, sessionInstallationFromCookie,
  resolveTap, savePushPreferences, tokenLooksRight, followPhoneGrant,
} from "../pushArch/pushRegistrationService.js";
import sessionTimeout from "../middlewares/sessionTimeout.js";
import { attachmentTag } from "../pushArch/pushIdentity.js";

const IOS_TOKEN = "a".repeat(64);
const IOS_TOKEN_2 = "b".repeat(64);
const ANDROID_TOKEN = "z".repeat(150);

/** A store with the model's conditional-write semantics. */
function fakeStore(seed = []) {
  const rows = new Map(seed.map((row) => [row.installation_id, { ...row }]));
  let minted = 0;
  const hashToken = (token) => `h:${token}`;

  return {
    rows,
    model: {
      hashToken,
      isPushStoreMissing: () => false,
      async findByInstallationId(id) { return rows.get(id) ? { ...rows.get(id) } : null; },
      async findLiveByTokenHash({ provider, appNamespace, environment, tokenHash }) {
        for (const row of rows.values()) {
          if (row.provider === provider && row.app_namespace === appNamespace &&
              row.environment === environment && row.token_hash === tokenHash && !row.disabled_at) {
            return { ...row };
          }
        }
        return null;
      },
      async createAttachedInstallation({ platform, provider, appNamespace, environment, token, userId, sessionRef = null, unconfirmed = false }) {
        // push_installations_live_token_idx: one live row per token.
        for (const row of rows.values()) {
          if (row.token_hash === hashToken(token) && !row.disabled_at) throw Object.assign(new Error("duplicate key"), { code: "23505" });
        }
        minted += 1;
        const row = {
          installation_id: `minted-${minted}`,
          platform, provider, app_namespace: appNamespace, environment,
          token_hash: hashToken(token), token_updated_at: new Date().toISOString(),
          user_id: userId, attachment_revision: 1, notifications_enabled: true,
          disabled_at: null, expires_at: new Date(Date.now() + 86400000).toISOString(),
          last_seen_at: new Date().toISOString(),
          session_ref: sessionRef,
          ...(unconfirmed ? { binding_confirmed_at: null } : {}),
        };
        rows.set(row.installation_id, row);
        return { ...row };
      },
      async attachAccount({ installation, userId, token, sessionRef = null, from = null, unconfirmed = false }) {
        const row = rows.get(installation.installation_id);
        // The condition the SQL enforces.
        if (!row || row.attachment_revision !== installation.attachment_revision) return null;
        // A transfer's extra conditions: still the holder's, live, same label.
        if (from && (Number(row.user_id) !== from.userId || row.disabled_at
          || (from.sessionRef !== undefined && (row.session_ref ?? null) !== from.sessionRef))) return null;
        if (unconfirmed) row.binding_confirmed_at = null;
        row.user_id = userId;
        row.attachment_revision += 1;
        row.disabled_at = null;
        if (token) { row.token_hash = hashToken(token); row.token_updated_at = new Date().toISOString(); }
        if (sessionRef) row.session_ref = sessionRef;
        return { ...row };
      },
      async replaceToken({ installation, token, sessionRef = null, unconfirmed = false }) {
        const row = rows.get(installation.installation_id);
        if (!row || row.attachment_revision !== installation.attachment_revision) return null;
        // The label as read (the model's scopedToRead).
        if (installation.session_ref !== undefined && (row.session_ref ?? null) !== (installation.session_ref ?? null)) return null;
        if (unconfirmed) row.binding_confirmed_at = null;
        row.token_hash = hashToken(token);
        row.token_updated_at = new Date().toISOString();
        if (sessionRef) row.session_ref = sessionRef;
        return { ...row };
      },
      async detachAccount({ installationId, expectedRevision, boundTo = null }) {
        const row = rows.get(installationId);
        if (!row || row.attachment_revision !== expectedRevision || row.user_id == null) return null;
        // The session scope the model adds (`boundTo`).
        if (boundTo && !(row.session_ref === boundTo.sessionRef || (boundTo.allowUnknown && row.session_ref == null))) return null;
        row.user_id = null;
        row.attachment_revision += 1;
        return { ...row };
      },
      async touchAttachment({ installationId, userId, sessionRef = null, unconfirmed = false, expectedRevision, expectedLabel }) {
        const row = rows.get(installationId);
        if (!row || Number(row.user_id) !== userId) return null;
        // The binding as read (the model's scopedToRead).
        if (expectedRevision !== undefined && expectedRevision !== null && row.attachment_revision !== expectedRevision) return null;
        if (expectedLabel !== undefined && (row.session_ref ?? null) !== expectedLabel) return null;
        if (unconfirmed) row.binding_confirmed_at = null;
        row.last_seen_at = new Date().toISOString();
        if (sessionRef) row.session_ref = sessionRef;
        return { ...row };
      },
      async confirmBinding({ installationId, expectedRevision, userId, sessionRef = null }) {
        const row = rows.get(installationId);
        if (!row || row.attachment_revision !== expectedRevision || Number(row.user_id) !== userId
          || row.binding_confirmed_at !== null || (sessionRef && row.session_ref !== sessionRef)) return false;
        row.binding_confirmed_at = new Date().toISOString();
        return true;
      },
      async listForUser(userId) {
        return [...rows.values()].filter((row) => Number(row.user_id) === userId);
      },
      async setDevicePreference({ installationId, userId, notificationsEnabled }) {
        const row = rows.get(installationId);
        if (!row || Number(row.user_id) !== userId) return null;
        row.notifications_enabled = notificationsEnabled;
        return { ...row };
      },
    },
  };
}

function deps({ store = fakeStore(), settings = {}, enabled = true, ready = true, event = null } = {}) {
  const saved = [];
  return {
    store, saved,
    deps: {
      checkCurrentEvent: async () => ({ ok: true }),
      installationModel: store.model,
      settingsModel: {
        getSettingsRow: async () => ({ settings }),
        // The compare-and-set updater: the mutation applied to the stored document.
        updateSettingsDocument: async (_userId, mutate) => { const next = await mutate(JSON.parse(JSON.stringify(settings))); saved.push(next); return { settings: next }; },
      },
      deliveryModel: {
        readEventForDelivery: async () => event,
        isPushStoreMissing: () => false,
      },
      providerStatus: () => ({
        enabled,
        environment: "development",
        apns: { ready, reason: ready ? null : "apns_config_file_unset", appNamespace: "com.rorasocial.trial", topic: "com.rorasocial.trial" },
        fcm: { ready, reason: ready ? null : "fcm_service_account_file_unset", appNamespace: "com.rorasocial.trial", projectId: "p" },
        available: { ios: ready, android: ready },
      }),
      now: () => Date.now(),
    },
  };
}

test("a token of the wrong shape for its platform is refused", () => {
  assert.equal(tokenLooksRight("ios", IOS_TOKEN), true);
  // An FCM token posted as an iOS registration. The plugin's own docs say iOS
  // carries an APNs token and Android an FCM one; crossing them is how a
  // sender ends up posting hex to FCM.
  assert.equal(tokenLooksRight("ios", ANDROID_TOKEN), false);
  assert.equal(tokenLooksRight("android", "short"), false);
  assert.equal(tokenLooksRight("android", ANDROID_TOKEN), true);
});

test("a first registration mints an installation the client did not choose", async () => {
  const h = deps();
  const result = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);

  assert.equal(result.status, 201);
  const view = result.body.registration;
  assert.ok(view.installationId, "the server mints the id");
  assert.equal(view.attachmentTag, attachmentTag({ installationId: view.installationId, revision: 1 }));
  // The token never comes back, in any form.
  const wire = JSON.stringify(result.body);
  assert.ok(!wire.includes(IOS_TOKEN) && !wire.includes("token_hash") && !wire.includes("h:"), "no token material may be echoed");
});

test("registering again with the same token is idempotent and keeps the binding", async () => {
  const h = deps();
  const first = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const id = first.body.registration.installationId;

  const second = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN, installationId: id }, h.deps);

  assert.equal(second.status, 200);
  assert.equal(h.store.rows.size, 1, "an ordinary app launch must not mint a second device");
  assert.equal(second.body.registration.attachmentTag, first.body.registration.attachmentTag,
    "an unchanged binding keeps its tag, so queued work stays valid");
});

test("a rotated token keeps the binding, so queued work is not invalidated", async () => {
  const h = deps();
  const first = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const id = first.body.registration.installationId;

  const rotated = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN_2, installationId: id }, h.deps);

  assert.equal(rotated.status, 200);
  assert.equal(h.store.rows.size, 1, "a new token is not a new device");
  assert.equal(h.store.rows.get(id).attachment_revision, 1, "a rotation is not a re-binding");
  assert.equal(h.store.rows.get(id).token_hash, "h:" + IOS_TOKEN_2);
});

test("a reinstall presenting the same token adopts the existing row", async () => {
  const h = deps();
  await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  // New installation id the client no longer has; same token from the OS.
  const again = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);

  assert.equal(h.store.rows.size, 1, "a reinstall must not leave a duplicate registration behind");
  assert.equal(again.status, 200);
});

test("an installation id belonging to another account cannot be taken over", async () => {
  const h = deps();
  const theirs = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const theirId = theirs.body.registration.installationId;

  // Account 22 presents account 11's installation id.
  const attempt = await attachInstallation({
    userId: 22, platform: "ios", token: IOS_TOKEN_2, installationId: theirId,
  }, h.deps);

  assert.equal(h.store.rows.get(theirId).user_id, 11, "the other account's binding must be untouched");
  assert.notEqual(attempt.body.registration.installationId, theirId, "a new installation is minted instead");
});

test("account A → B on one device: B attaches, and A's binding is superseded", async () => {
  const h = deps();
  const a = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const id = a.body.registration.installationId;

  // A signs out.
  const detached = await detachInstallationFor({ userId: 11, installationId: id }, h.deps);
  assert.equal(detached.body.detached, true);
  assert.equal(h.store.rows.get(id).user_id, null);
  const revisionAfterDetach = h.store.rows.get(id).attachment_revision;

  // B signs in on the same phone with the same OS token.
  const b = await attachInstallation({ userId: 22, platform: "android", token: ANDROID_TOKEN, installationId: id }, h.deps);
  assert.equal(h.store.rows.get(id).user_id, 22);
  assert.ok(h.store.rows.get(id).attachment_revision > revisionAfterDetach, "attaching must bump the revision");
  assert.notEqual(b.body.registration.attachmentTag, a.body.registration.attachmentTag,
    "B's tag must differ from A's, so a push queued for A is recognisably not B's");
});

test("A's detach replayed after B attaches changes nothing", async () => {
  const h = deps();
  const a = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const id = a.body.registration.installationId;
  await detachInstallationFor({ userId: 11, installationId: id }, h.deps);
  await attachInstallation({ userId: 22, platform: "android", token: ANDROID_TOKEN, installationId: id }, h.deps);

  // The phone was offline during A's logout and only now delivers the detach.
  const replay = await detachInstallationFor({ userId: 11, installationId: id }, h.deps);

  assert.equal(replay.body.detached, false);
  assert.equal(h.store.rows.get(id).user_id, 22, "B's live registration must survive A's replayed detach");
});

test("detaching someone else's installation answers exactly like detaching a missing one", async () => {
  const h = deps();
  const a = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const id = a.body.registration.installationId;

  const other = await detachInstallationFor({ userId: 99, installationId: id }, h.deps);
  const missing = await detachInstallationFor({ userId: 99, installationId: "9f1c7c22-0000-4000-8000-0000000000ff" }, h.deps);

  // Identical, so a caller cannot use detach as an oracle for guessing ids.
  assert.deepEqual(other, missing);
  assert.equal(h.store.rows.get(id).user_id, 11);
});

test("an unconfigured build says so honestly instead of pretending to register", async () => {
  const disabled = deps({ enabled: false });
  const off = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, disabled.deps);
  assert.equal(off.status, 503);
  assert.equal(off.body.reason, "push_disabled");
  assert.equal(disabled.store.rows.size, 0, "nothing may be stored for a build that cannot send");

  const unconfigured = deps({ ready: false });
  const missing = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, unconfigured.deps);
  assert.equal(missing.status, 503);
  assert.equal(missing.body.reason, "provider_not_configured");
  // No filesystem path, env var name or credential detail reaches the client.
  assert.ok(!/file|env|key|\.json|\/[a-z]/i.test(missing.body.message));
});

test("push is off until asked for, and turning it off detaches nothing", async () => {
  const h = deps({ settings: { notifications: {} } });
  const a = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const id = a.body.registration.installationId;

  const before = await readPushState({ userId: 11 }, h.deps);
  assert.equal(before.body.enabled, false, "an account that never asked must read as off");

  const on = await savePushPreferences({ userId: 11, enabled: true }, h.deps);
  assert.equal(on.status, 200);
  assert.equal(h.saved[0].notifications.push.enabled, true);

  await savePushPreferences({ userId: 11, enabled: false }, h.deps);
  // Silencing notifications is not a request to be un-registered: keeping the
  // registration is what lets it resume without a fresh OS permission prompt.
  assert.equal(h.store.rows.get(id).user_id, 11);
});

test("a per-device switch is separate from the account switch", async () => {
  const h = deps({ settings: { notifications: { push: { enabled: true } } } });
  const a = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const id = a.body.registration.installationId;

  const result = await savePushPreferences({ userId: 11, installationId: id, deviceEnabled: false }, h.deps);
  assert.equal(result.status, 200);
  assert.equal(result.body.enabled, true, "the account switch is untouched");
  assert.equal(result.body.devices.find((d) => d.installationId === id).notificationsEnabled, false);

  const foreign = await savePushPreferences({ userId: 99, installationId: id, deviceEnabled: false }, h.deps);
  assert.equal(foreign.status, 404, "another account's device is not addressable");
});

test("push state names devices without naming tokens", async () => {
  const h = deps({ settings: { notifications: { push: { enabled: true } } } });
  await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const state = await readPushState({ userId: 11 }, h.deps);

  const wire = JSON.stringify(state.body);
  assert.ok(!wire.includes(IOS_TOKEN) && !wire.includes("h:"), "no token material in a settings read");
  assert.ok(!wire.includes("apns_config") && !wire.includes("fcm_service_account"), "no credential diagnostics either");
  assert.deepEqual(Object.keys(state.body).sort(), ["available", "devices", "enabled", "environment"]);
});

test("a tap resolves only for the account the notification was written for", async () => {
  const mine = deps({ event: { id: 9001, user_id: 11, status: "unread", nav_target: { route: "verse_enter", slug: "quiet-room" } } });
  const ok = await resolveTap({ userId: 11, eventId: "9001" }, mine.deps);
  assert.equal(ok.status, 200);
  assert.equal(ok.body.destination, "/verse/quiet-room");
  assert.equal(ok.body.status, "unread", "a tap reports status; it does not mark anything read");

  // Someone else's event id. An event reference is not a bearer grant.
  const theirs = await resolveTap({ userId: 22, eventId: "9001" }, mine.deps);
  assert.equal(theirs.status, 404);
  assert.equal(theirs.body.destination, "/app");

  const gone = deps({ event: null });
  const missing = await resolveTap({ userId: 11, eventId: "9001" }, gone.deps);
  // A deleted notification and another account's notification answer
  // identically, so neither discloses anything about the other.
  assert.deepEqual(missing.body, theirs.body);
});

// ─── Signing out detaches only the device that signs out (8B, 2026-10-01) ───

test("a successful registration is remembered in the session that made it", async () => {
  const h = deps();
  const result = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const session = {};
  assert.equal(rememberSessionInstallation(session, result), true);
  assert.equal(sessionInstallationId(session), result.body.registration.installationId);

  const refused = {};
  assert.equal(rememberSessionInstallation(refused, { status: 400, body: { code: "invalid_token" } }), false);
  assert.equal(sessionInstallationId(refused), null);
});

test("signing out of one phone leaves the account's other phone attached", async () => {
  const h = deps();
  const phoneA = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const phoneB = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const sessionA = {};
  rememberSessionInstallation(sessionA, phoneA);

  const out = await detachSessionInstallation({ userId: 11, session: sessionA }, h.deps);

  assert.equal(out.detached, true);
  assert.equal(h.store.rows.get(phoneA.body.registration.installationId).user_id, null, "the phone that signed out is detached");
  assert.equal(h.store.rows.get(phoneB.body.registration.installationId).user_id, 11, "the other phone keeps its binding");
});

test("signing out of the website detaches no phone", async () => {
  const h = deps();
  const phone = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const browserSession = { user: { id: 11 } };

  const out = await detachSessionInstallation({ userId: 11, session: browserSession }, h.deps);

  assert.equal(out.detached, false);
  assert.equal(h.store.rows.get(phone.body.registration.installationId).user_id, 11);
});

test("a session cannot detach a device another account now holds", async () => {
  const h = deps();
  const a = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  const id = a.body.registration.installationId;
  const staleSessionOfA = {};
  rememberSessionInstallation(staleSessionOfA, a);
  await detachInstallationFor({ userId: 11, installationId: id }, h.deps);
  await attachInstallation({ userId: 22, platform: "android", token: ANDROID_TOKEN, installationId: id }, h.deps);

  const out = await detachSessionInstallation({ userId: 11, session: staleSessionOfA }, h.deps);

  assert.equal(out.detached, false);
  assert.equal(h.store.rows.get(id).user_id, 22, "B's binding survives A's stale session signing out");
});

// ─── The binding survives concurrent session writes (server integration) ───

const BINDING_SECRET = "push-binding-test-secret";

test("the binding cookie names only this session's installation", () => {
  const value = sessionInstallationCookieValue({ installationId: "minted-1", sessionId: "sid-a", secret: BINDING_SECRET });
  assert.match(value, /^v1\.minted-1\.[A-Za-z0-9_-]{43}$/);
  assert.equal(sessionInstallationFromCookie({ value, sessionId: "sid-a", secret: BINDING_SECRET }), "minted-1");
  assert.equal(sessionInstallationFromCookie({ value, sessionId: "sid-b", secret: BINDING_SECRET }), null, "another session's cookie names nothing");
  assert.equal(sessionInstallationFromCookie({ value, sessionId: "sid-a", secret: "another-secret" }), null);
  const forged = value.replace(/^v1\.minted-1\./, "v1.minted-2.");
  assert.equal(sessionInstallationFromCookie({ value: forged, sessionId: "sid-a", secret: BINDING_SECRET }), null, "the id cannot be swapped");
  assert.equal(sessionInstallationFromCookie({ value: "minted-1", sessionId: "sid-a", secret: BINDING_SECRET }), null);
  assert.equal(sessionInstallationCookieValue({ installationId: "minted-1", sessionId: "sid-a", secret: "" }), null, "no key, no cookie");
});

/**
 * The production session path, end to end: express-session (MemoryStore has
 * the same whole-blob write as the protected store), the real sessionTimeout
 * (which makes every request a session write), cookie-parser, and routes that
 * call the real registration and sign-out functions over the fake store.
 */
async function sessionHarness() {
  const h = deps();
  const store = new session.MemoryStore();
  const app = express();
  let releaseSlow;
  const slowGate = new Promise((resolve) => { releaseSlow = resolve; });
  let slowEntered;
  const slowStarted = new Promise((resolve) => { slowEntered = resolve; });
  app.use(cookieParser());
  app.use(session({ secret: "express-session-test", resave: false, saveUninitialized: false, rolling: true, store,
    cookie: { httpOnly: true, secure: false, sameSite: "lax", maxAge: 60_000 } }));
  app.use(express.json());
  app.use(sessionTimeout);
  app.post("/login", (req, res) => { req.session.user = { id: 11 }; res.json({ ok: true }); });
  app.get("/slow", async (req, res) => { slowEntered(); await slowGate; res.json({ ok: true }); });
  app.post("/register", async (req, res) => {
    const result = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
    rememberSessionInstallation(req.session, result, { res, sessionId: req.sessionID, secret: BINDING_SECRET });
    res.status(result.status).json(result.body);
  });
  app.post("/logout", async (req, res) => {
    const out = await detachSessionInstallation({
      userId: req.session.user.id, session: req.session, sessionId: req.sessionID,
      cookieValue: req.cookies?.[SESSION_INSTALLATION_COOKIE], secret: BINDING_SECRET,
    }, h.deps);
    req.session.destroy(() => res.json(out));
  });
  const server = app.listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const jar = new Map();
  const send = async (method, path, { withPushCookie = true } = {}) => {
    const cookie = [...jar].filter(([name]) => withPushCookie || name !== SESSION_INSTALLATION_COOKIE)
      .map(([name, value]) => `${name}=${value}`).join("; ");
    const res = await fetch(`${base}${path}`, { method, headers: cookie ? { cookie } : {} });
    for (const line of res.headers.getSetCookie()) {
      const [pair] = line.split(";");
      const at = pair.indexOf("=");
      jar.set(pair.slice(0, at), pair.slice(at + 1));
    }
    return { status: res.status, body: await res.json() };
  };
  const storedSession = () => new Promise((resolve, reject) => store.all((err, all) => (err ? reject(err) : resolve(Object.values(all || {})[0] || null))));
  return { h, send, releaseSlow, slowStarted, storedSession, close: () => server.close() };
}

async function registerDuringASlowRequest(harness) {
  await harness.send("POST", "/login");
  const slow = harness.send("GET", "/slow");
  await harness.slowStarted; // it has loaded the session, without the installation
  const registered = await harness.send("POST", "/register");
  harness.releaseSlow();
  await slow; // and now writes that copy back
  return registered.body.registration.installationId;
}

test("a concurrent request erases the session's copy of the binding (why the cookie exists)", async () => {
  const harness = await sessionHarness();
  try {
    await registerDuringASlowRequest(harness);
    const stored = await harness.storedSession();
    assert.equal(stored.user.id, 11);
    assert.equal(stored.pushInstallationId, undefined, "the slow request's write-back dropped the id");
  } finally { harness.close(); }
});

test("signing out still detaches its own phone after the session copy was erased", async () => {
  const harness = await sessionHarness();
  try {
    const id = await registerDuringASlowRequest(harness);
    const out = await harness.send("POST", "/logout");
    assert.deepEqual(out.body, { detached: true });
    assert.equal(harness.h.store.rows.get(id).user_id, null, "the signed-out phone no longer receives the account's notifications");
  } finally { harness.close(); }
});

test("without the cookie, the erased session copy would have left the phone attached", async () => {
  const harness = await sessionHarness();
  try {
    const id = await registerDuringASlowRequest(harness);
    const out = await harness.send("POST", "/logout", { withPushCookie: false });
    assert.deepEqual(out.body, { detached: false }, "no carrier, no detach -- never the whole account");
    assert.equal(harness.h.store.rows.get(id).user_id, 11);
  } finally { harness.close(); }
});

// ─── A registration racing its own session's end (8B round 3) ────────────────
// The real-stack proof of the orderings is tests/pushLogoutRegistrationRace.pgproof.mjs.
// These pin the decisions the service takes at each step.

const REF_A = "session-ref-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const REF_B = "session-ref-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
const unattached = (overrides = {}) => ({
  installation_id: "inst-1", platform: "android", provider: "fcm", app_namespace: "com.rorasocial.trial", environment: "development",
  token_hash: `h:${ANDROID_TOKEN}`, user_id: null, attachment_revision: 3, notifications_enabled: true, disabled_at: null,
  expires_at: new Date(Date.now() + 86400000).toISOString(), session_ref: null, ...overrides,
});

/** A session that answers each look in turn: `looks("live", "ended")`. Throws for "unknown". */
function looks(...answers) {
  const calls = [];
  const fn = async () => {
    const answer = answers[calls.length] ?? answers[answers.length - 1];
    calls.push(answer);
    if (answer === "unknown") throw Object.assign(new Error("down"), { code: "08006" });
    return answer === "live";
  };
  fn.calls = calls;
  return fn;
}

test("a request whose session has already ended writes nothing, and the answer is 401", async () => {
  const h = deps({ store: fakeStore([unattached()]) });
  const sessionLive = looks("ended");
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 401);
  assert.deepEqual(out.body, { code: "unauthenticated", reason: "session_ended" });
  const row = h.store.rows.get("inst-1");
  assert.equal(row.user_id, null, "nothing attached");
  assert.equal(row.attachment_revision, 3, "nothing written at all");
  assert.deepEqual(sessionLive.calls, ["ended"]);
});

test("a binding created by a session that ends before it looks again is undone, and the answer is 401", async () => {
  const h = deps({ store: fakeStore([unattached()]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("live", "ended") }, h.deps);
  assert.equal(out.status, 401);
  const row = h.store.rows.get("inst-1");
  assert.equal(row.user_id, null, "the attach is undone");
  assert.equal(row.attachment_revision, 5, "attach (3 -> 4) then undo (4 -> 5): anything issued under 4 is dead");
});

test("a session that cannot be read: nothing is written before, an attach is undone after, and the answer is 503", async () => {
  const before = deps({ store: fakeStore([unattached()]) });
  const refused = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("unknown") }, before.deps);
  assert.equal(refused.status, 503);
  assert.equal(before.store.rows.get("inst-1").attachment_revision, 3);
  const after = deps({ store: fakeStore([unattached()]) });
  const undone = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("live", "unknown") }, after.deps);
  assert.equal(undone.status, 503);
  assert.equal(after.store.rows.get("inst-1").user_id, null);
});

test("a live session keeps the binding it created, and the binding names that session", async () => {
  const h = deps({ store: fakeStore([unattached()]) });
  const sessionLive = looks("live");
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 201);
  assert.equal(h.store.rows.get("inst-1").user_id, 11);
  assert.equal(h.store.rows.get("inst-1").session_ref, REF_A);
  assert.deepEqual(sessionLive.calls, ["live", "live"], "looked before and after the write");
});

test("a renewal of a binding this session already names is not looked at (the hot path)", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_A })]) });
  const sessionLive = looks("unknown");
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 200);
  assert.deepEqual(sessionLive.calls, [], "no session read");
});

test("re-labelling another session's binding: a live session takes it, looking before and after", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B })]) });
  const sessionLive = looks("live");
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive, sessionKeyLive: async () => { throw new Error("not needed"); } }, h.deps);
  assert.equal(out.status, 200);
  assert.equal(h.store.rows.get("inst-1").session_ref, REF_A);
  assert.deepEqual(sessionLive.calls, ["live", "live"]);
});

test("re-labelling, but this session has ended: a device no live session holds is released (it signed out)", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B })]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("ended"), sessionKeyLive: async (key) => { assert.equal(key, REF_B); return false; } }, h.deps);
  assert.equal(out.status, 401);
  const row = h.store.rows.get("inst-1");
  assert.equal(row.user_id, null, "the phone that signed out stops being notified");
  assert.equal(row.session_ref, REF_B, "and was never re-labelled to the ended session");
});

test("re-labelling, but this session has ended: a binding a live session holds is left alone (a newer sign-in)", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B })]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("ended"), sessionKeyLive: async () => true }, h.deps);
  assert.equal(out.status, 401);
  const row = h.store.rows.get("inst-1");
  assert.equal(row.user_id, 11, "the newer sign-in keeps its binding");
  assert.equal(row.session_ref, REF_B, "under its own label");
  assert.equal(row.attachment_revision, 3);
});

test("a re-label whose session ends before it looks again is undone", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B })]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: looks("live", "ended"), sessionKeyLive: async () => true }, h.deps);
  assert.equal(out.status, 401);
  assert.equal(h.store.rows.get("inst-1").user_id, null, "its own write, under its own label, is taken back");
});

test("a renewal that loses its row to a sign-out mid-flight is decided again, and the sign-out wins", async () => {
  const store = fakeStore([unattached({ user_id: 11, session_ref: REF_A })]);
  const touch = store.model.touchAttachment;
  let signedOut = false;
  store.model.touchAttachment = async (args) => {
    if (!signedOut) { signedOut = true; await store.model.detachAccount({ installationId: "inst-1", expectedRevision: 3, boundTo: { sessionRef: REF_A } }); }
    return touch(args);
  };
  const h = deps({ store });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: async () => false }, h.deps);
  assert.equal(out.status, 401, "not the old answer: 200 with the tag of a binding that no longer exists");
  assert.equal(store.rows.get("inst-1").user_id, null);
});

test("a token another account's LIVE session still holds answers 409 token_in_use, not 500, and moves nothing", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 22, session_ref: REF_B })]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1",
    sessionRef: REF_A, sessionLive: async () => true, sessionKeyLive: async (key) => { assert.equal(key, REF_B); return true; } }, h.deps);
  assert.equal(out.status, 409);
  assert.equal(out.body.code, "registration_conflict");
  assert.equal(out.body.reason, "token_in_use");
  assert.equal(h.store.rows.get("inst-1").attachment_revision, 3, "nothing written");
  assert.equal(h.store.rows.get("inst-1").user_id, 22, "it stays theirs until they detach");
  assert.equal(h.store.rows.size, 1, "no second live row for the token");
});

// ─── Account replacement on one phone, and confirmation (8B follow-up) ─────
// Real-stack proof: tests/pushAccountReplacement.pgproof.mjs.

const REF_C = "session-ref-cccccccccccccccccccccccccccccccc";
const heldBy = (userId, overrides = {}) => unattached({ user_id: userId, session_ref: REF_B, ...overrides });

test("account replacement after the previous account's session ended: the phone moves to the account signing in", async () => {
  const h = deps({ store: fakeStore([heldBy(22)]) });
  const sessionLive = looks("live");
  const keys = [];
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive,
    sessionKeyLive: async (key) => { keys.push(key); return false; } }, h.deps);
  assert.equal(out.status, 201);
  const row = h.store.rows.get("inst-1");
  assert.equal(h.store.rows.size, 1, "the same installation moves; no second row for the token");
  assert.equal(row.user_id, 11);
  assert.equal(row.attachment_revision, 4, "a new revision: the previous account's queued work and display credential stop applying");
  assert.equal(row.session_ref, REF_A, "labelled by the session that took it");
  assert.equal(typeof row.binding_confirmed_at, "string", "confirmed after the look after the write");
  assert.deepEqual(keys, [REF_B], "the previous holder's session was checked");
  assert.deepEqual(sessionLive.calls, ["live", "live"], "this session looked at before and after the move");
  assert.notEqual(out.body.registration.attachmentTag, attachmentTag({ installationId: "inst-1", revision: 3 }));
});

test("the previous account's installation id never moves a phone; the token does", async () => {
  const otherToken = "y".repeat(150);
  const h = deps({ store: fakeStore([heldBy(22)]) });
  const byId = await attachInstallation({ userId: 11, platform: "android", token: otherToken, installationId: "inst-1", sessionRef: REF_A,
    sessionLive: looks("live"), sessionKeyLive: async () => false }, h.deps);
  assert.equal(byId.status, 201);
  assert.notEqual(byId.body.registration.installationId, "inst-1", "another device's id alone: a new installation, nothing moved");
  assert.equal(h.store.rows.get("inst-1").user_id, 22);
  const byToken = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A,
    sessionLive: looks("live"), sessionKeyLive: async () => false }, h.deps);
  assert.equal(byToken.status, 201);
  assert.equal(byToken.body.registration.installationId, "inst-1");
  assert.equal(h.store.rows.get("inst-1").user_id, 11);
});

test("a binding that names no session (written before labels existed) does not move on knowledge of the token alone", async () => {
  const h = deps({ store: fakeStore([heldBy(22, { session_ref: null })]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("live"),
    sessionKeyLive: async () => { throw new Error("not consulted"); } }, h.deps);
  assert.equal(out.status, 409);
  assert.equal(out.body.reason, "token_in_use");
  assert.equal(h.store.rows.get("inst-1").user_id, 22);
});

test("a renewal is conditional on the binding as read: one that lands after a newer sign-in rewrote it is decided again and refused", async () => {
  // Session A's renewal read the binding (labelled A, revision 3); before its
  // write, the phone signed out and back in, and the new session B rewrote it.
  const store = fakeStore([unattached({ user_id: 11, session_ref: REF_A })]);
  const touch = store.model.touchAttachment;
  let rewritten = false;
  store.model.touchAttachment = async (args) => {
    if (!rewritten) {
      rewritten = true;
      Object.assign(store.rows.get("inst-1"), { attachment_revision: 5, session_ref: REF_B, binding_confirmed_at: "2026-10-03T21:00:00Z" });
    }
    return touch(args);
  };
  const h = deps({ store });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A,
    sessionLive: looks("ended"), sessionKeyLive: async (key) => key === REF_B }, h.deps);
  assert.equal(out.status, 401, "re-read: the binding names the live session B, and this session has ended");
  const row = store.rows.get("inst-1");
  assert.equal(row.session_ref, REF_B, "never re-labelled to the ended session");
  assert.equal(row.user_id, 11);
  assert.equal(row.binding_confirmed_at, "2026-10-03T21:00:00Z", "B's confirmation stands");
});

test("the previous holder's session cannot be checked: nothing moves, and the answer is 503", async () => {
  const h = deps({ store: fakeStore([heldBy(22)]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("live"),
    sessionKeyLive: async () => { throw Object.assign(new Error("down"), { code: "08006" }); } }, h.deps);
  assert.equal(out.status, 503);
  assert.equal(h.store.rows.get("inst-1").user_id, 22);
  assert.equal(h.store.rows.get("inst-1").attachment_revision, 3);
});

test("this request's own session already ended: nothing moves, and the answer is 401", async () => {
  const h = deps({ store: fakeStore([heldBy(22)]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("ended"),
    sessionKeyLive: async () => false }, h.deps);
  assert.equal(out.status, 401);
  assert.equal(h.store.rows.get("inst-1").user_id, 22);
});

test("a move whose session ends before it looks again is undone: nobody holds the phone, not even the previous account", async () => {
  const h = deps({ store: fakeStore([heldBy(22)]) });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("live", "ended"),
    sessionKeyLive: async () => false }, h.deps);
  assert.equal(out.status, 401);
  const row = h.store.rows.get("inst-1");
  assert.equal(row.user_id, null);
  assert.equal(row.attachment_revision, 5, "move (3 -> 4) then undo (4 -> 5)");
});

test("once moved, a stale request from the previous account cannot take the phone back", async () => {
  const h = deps({ store: fakeStore([heldBy(22)]) });
  await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("live"),
    sessionKeyLive: async () => false }, h.deps);
  // The previous account's request, its session (REF_B) somehow still live: the new holder's (REF_A) is live too.
  const stale = await attachInstallation({ userId: 22, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_B,
    sessionLive: looks("live"), sessionKeyLive: async (key) => key === REF_A }, h.deps);
  assert.equal(stale.status, 409);
  assert.equal(stale.body.reason, "token_in_use");
  assert.equal(h.store.rows.get("inst-1").user_id, 11);
  // And with its session ended, as it is after a sign-in replaced it: refused before anything is read about the holder.
  const ended = await attachInstallation({ userId: 22, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_B,
    sessionLive: looks("ended"), sessionKeyLive: async () => false }, h.deps);
  assert.equal(ended.status, 401);
  assert.equal(h.store.rows.get("inst-1").user_id, 11);
});

test("a move is conditional on the holder as read: a binding re-labelled in between is decided again", async () => {
  const store = fakeStore([heldBy(22)]);
  const attach = store.model.attachAccount;
  let relabelled = false;
  store.model.attachAccount = async (args) => {
    if (!relabelled) { relabelled = true; store.rows.get("inst-1").session_ref = REF_C; }
    return attach(args);
  };
  const h = deps({ store });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive: looks("live"),
    sessionKeyLive: async (key) => key === REF_C }, h.deps);
  assert.equal(out.status, 409, "the re-read finds a live holder");
  assert.equal(store.rows.get("inst-1").user_id, 22);
  assert.equal(store.rows.get("inst-1").session_ref, REF_C);
});

test("a binding a registration writes is unconfirmed until the look after the write, then confirmed", async () => {
  const h = deps();
  const seen = [];
  const sessionLive = async () => {
    for (const row of h.store.rows.values()) seen.push(row.binding_confirmed_at);
    return true;
  };
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 201);
  assert.deepEqual(seen, [null], "at the look after the write, the new binding is not yet deliverable");
  const [row] = h.store.rows.values();
  assert.equal(typeof row.binding_confirmed_at, "string");
});

test("the undo fails twice: the binding stays, but unconfirmed (never sent to), and the answer is 401", async () => {
  const store = fakeStore([unattached()]);
  store.model.detachAccount = async () => { throw Object.assign(new Error("gateway down"), { code: "PGRST000" }); };
  const h = deps({ store });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A,
    sessionLive: looks("live", "ended") }, h.deps);
  assert.equal(out.status, 401);
  const row = store.rows.get("inst-1");
  assert.equal(row.user_id, 11, "the residual binding exists");
  assert.equal(row.binding_confirmed_at, null, "and is not deliverable: the dispatcher retries, the sweep detaches it");
});

test("the confirmation fails twice: the registration still succeeds, and the binding waits for the sweep", async () => {
  const store = fakeStore([unattached()]);
  store.model.confirmBinding = async () => { throw Object.assign(new Error("gateway down"), { code: "PGRST000" }); };
  const h = deps({ store });
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A,
    sessionLive: looks("live") }, h.deps);
  assert.equal(out.status, 201);
  assert.equal(store.rows.get("inst-1").binding_confirmed_at, null);
});

test("a renewal of an unconfirmed binding by the session that wrote it looks after, and confirms", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_A, binding_confirmed_at: null })]) });
  const sessionLive = looks("live");
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 200);
  assert.deepEqual(sessionLive.calls, ["live"], "no look before (it re-labels nothing), one after");
  assert.equal(typeof h.store.rows.get("inst-1").binding_confirmed_at, "string");
});

test("a re-label stores the binding unconfirmed until its look after the write", async () => {
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B })]) });
  const seen = [];
  const sessionLive = async () => { seen.push(h.store.rows.get("inst-1").binding_confirmed_at); return true; };
  const out = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN, installationId: "inst-1", sessionRef: REF_A, sessionLive }, h.deps);
  assert.equal(out.status, 200);
  assert.deepEqual(seen, [undefined, null], "confirmed (old row) at the look before; unconfirmed at the look after");
  assert.equal(typeof h.store.rows.get("inst-1").binding_confirmed_at, "string");
});

test("a sign-out's detach leaves alone a binding a newer session renewed, and takes one that names no session", async () => {
  const sessionId = "raw-session-id-for-scope";
  const h = deps({ store: fakeStore([unattached({ user_id: 11, session_ref: REF_B }), unattached({ installation_id: "inst-2", user_id: 11, token_hash: "h:other" })]) });
  const renewedElsewhere = await detachSessionInstallation({ userId: 11, session: { pushInstallationId: "inst-1" }, sessionId }, h.deps);
  assert.deepEqual(renewedElsewhere, { detached: false });
  assert.equal(h.store.rows.get("inst-1").user_id, 11, "the newer sign-in keeps its binding");
  const unknownSession = await detachSessionInstallation({ userId: 11, session: { pushInstallationId: "inst-2" }, sessionId }, h.deps);
  assert.deepEqual(unknownSession, { detached: true });
  assert.equal(h.store.rows.get("inst-2").user_id, null, "a binding written before session_ref existed is still detached");
});

test("a sign-out never waits on its push detach longer than its bound, and never throws", async () => {
  const stalled = { installationModel: { findByInstallationId: () => new Promise(() => {}), isPushStoreMissing: () => false } };
  const started = Date.now();
  const out = await detachSignedOutSession({ userId: 11, session: { pushInstallationId: "inst-1" }, sessionId: "s" }, stalled, { waitMs: 50 });
  assert.deepEqual(out, { detached: false, pending: true });
  assert.ok(Date.now() - started < 1000);
  const failing = { installationModel: { findByInstallationId: async () => { throw Object.assign(new Error("down"), { code: "08006" }); }, isPushStoreMissing: () => false } };
  assert.deepEqual(await detachSignedOutSession({ userId: 11, session: { pushInstallationId: "inst-1" }, sessionId: "s" }, failing, { waitMs: 1000 }), { detached: false });
});

// ─── 2.2.19z #2695: the phone's grant switches Rora's push on, once ─────────

const pushWrites = (h) => h.saved.filter((doc) => doc?.notifications?.push);

test("#2695: a first registration (the phone allowed notifications) turns on the switch of an account that never set it", async () => {
  const h = deps({ settings: {} });
  const result = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  assert.equal(result.status, 201);
  assert.deepEqual(pushWrites(h).map((doc) => doc.notifications.push), [{ enabled: true }], "on, and NOT marked as the person's choice");
});

test("#2695: a stored enabled:false with no marker (a whole-document save's default) is 'never set': the renewal turns it on", async () => {
  const h = deps({ settings: { notifications: { push: { enabled: false }, emailDigest: { enabled: false } } } });
  const first = await attachInstallation({ userId: 11, platform: "android", token: ANDROID_TOKEN }, h.deps);
  assert.equal(first.status, 201);
  assert.deepEqual(pushWrites(h).at(-1).notifications, { push: { enabled: true }, emailDigest: { enabled: false } }, "only the push switch changes");
});

test("#2695: an account whose person turned it off stays off, at every registration", async () => {
  const h = deps({ settings: { notifications: { push: { enabled: false, setByUser: true } } } });
  const first = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const again = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN, installationId: first.body.registration.installationId }, h.deps);
  assert.deepEqual([first.status, again.status], [201, 200]);
  assert.equal(pushWrites(h).length, 0, "nothing written");
});

test("#2695: a second account registering on a phone that already allowed notifications is switched on the moment it registers", async () => {
  const h = deps({ settings: {} });
  await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, h.deps);
  const before = pushWrites(h).length;
  // Another account registers (on its own phone token): it is switched on at that registration.
  const second = await attachInstallation({ userId: 12, platform: "ios", token: IOS_TOKEN_2 }, h.deps);
  assert.equal(second.status, 201);
  assert.equal(pushWrites(h).length, before + 1);
  assert.deepEqual(pushWrites(h).at(-1).notifications.push, { enabled: true });
});

test("#2695: followPhoneGrant: an already-on switch and a device with notifications off write nothing; a failed write never fails the registration", async () => {
  const on = deps({ settings: { notifications: { push: { enabled: true } } } });
  assert.equal(await followPhoneGrant({ userId: 11, installation: { notifications_enabled: true, platform: "ios" } }, on.deps), false);
  assert.equal(pushWrites(on).length, 0);
  const deviceOff = deps({ settings: {} });
  assert.equal(await followPhoneGrant({ userId: 11, installation: { notifications_enabled: false, platform: "ios" } }, deviceOff.deps), false);
  assert.equal(deviceOff.saved.length, 0);
  const failing = deps({ settings: {} });
  failing.deps.settingsModel.updateSettingsDocument = async () => { throw Object.assign(new Error("db"), { code: "XX000" }); };
  assert.equal(await followPhoneGrant({ userId: 11, installation: { notifications_enabled: true, platform: "ios" } }, failing.deps), false);
  const result = await attachInstallation({ userId: 11, platform: "ios", token: IOS_TOKEN }, failing.deps);
  assert.equal(result.status, 201, "the registration still succeeds");
});

test("#2695: the person's own switch (POST /push/preferences) marks it setByUser, on or off", async () => {
  const h = deps({ settings: { notifications: { push: { enabled: false } } } });
  await savePushPreferences({ userId: 11, enabled: false }, h.deps);
  assert.deepEqual(pushWrites(h).at(-1).notifications.push, { enabled: false, setByUser: true });
});
