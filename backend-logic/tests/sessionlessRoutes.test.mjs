/**
 * The notification display routes never touch the web session, even when the
 * native renderer's request carries the WebView's session cookie (Android's
 * process-wide cookie handler): no store read, no re-save, no cookie refresh.
 * Every other route keeps the session exactly as before.
 *
 * Run: node --test tests/sessionlessRoutes.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import express from "express";
import session from "express-session";
import cookieParser from "cookie-parser";
import cookieSignature from "cookie-signature";
import request from "supertest";
import { isSessionlessRoute, unlessSessionless } from "../shared/sessionlessRoutes.js";
import sessionTimeout from "../middlewares/sessionTimeout.js";

const SECRET = "synthetic-session-secret";

function harness() {
  const store = new session.MemoryStore();
  const calls = { get: 0, set: 0, touch: 0 };
  for (const name of Object.keys(calls)) {
    const original = store[name].bind(store);
    store[name] = (...args) => { calls[name] += 1; return original(...args); };
  }
  const app = express();
  app.use(cookieParser());
  app.use(unlessSessionless(session({ secret: SECRET, store, resave: false, saveUninitialized: false, rolling: true, cookie: { maxAge: 60_000 } })));
  app.use(sessionTimeout);
  app.get("/rora/main/push/display", (req, res) => res.json({ hasSession: Boolean(req.session) }));
  app.get("/rora/main/push/display/avatar", (req, res) => res.status(204).end());
  app.get("/rora/main/push/display/binding", (req, res) => res.json({ hasSession: Boolean(req.session) }));
  app.get("/rora/main/push/badge", (req, res) => res.json({ user: req.session?.user?.id ?? null }));
  return { app, store, calls };
}

async function signedInCookie(store, activityAgeMs = 5_000) {
  const sid = "synthetic-sid-0123456789";
  await new Promise((resolve, reject) => store.set(sid, { cookie: { maxAge: 60_000, originalMaxAge: 60_000 }, user: { id: 30 }, lastActivity: Date.now() - activityAgeMs }, (e) => (e ? reject(e) : resolve())));
  return `connect.sid=${encodeURIComponent(`s:${cookieSignature.sign(sid, SECRET)}`)}`;
}

test("only the three display routes are sessionless", () => {
  for (const path of ["/rora/main/push/display", "/rora/main/push/display/avatar", "/rora/main/push/display/binding", "/rora/main/push/display/"]) {
    assert.equal(isSessionlessRoute(path), true, path);
  }
  for (const path of ["/rora/main/push/badge", "/rora/main/push/installations", "/rora/main/push/display/x", "/rora/main/push/displayx", "/rora/main/me", "/", ""]) {
    assert.equal(isSessionlessRoute(path), false, path);
  }
});

test("a display request carrying the session cookie never reads, extends or re-saves the session", async () => {
  const { app, store, calls } = harness();
  const cookie = await signedInCookie(store);
  calls.get = calls.set = calls.touch = 0;
  for (const path of ["/rora/main/push/display?e=1", "/rora/main/push/display/avatar?e=1", "/rora/main/push/display/binding"]) {
    const response = await request(app).get(path).set("Cookie", cookie);
    assert.equal(response.headers["set-cookie"]?.some((c) => c.startsWith("connect.sid=")) ?? false, false, `${path}: no session cookie refresh`);
    if (response.status === 200) assert.equal(response.body.hasSession, false);
  }
  assert.deepEqual(calls, { get: 0, set: 0, touch: 0 }, "the store was never consulted");
});

test("every other route keeps the session alive as before (rewritten only when the recorded activity is older than the activity interval: a minute in 2.2.15, ten minutes since 22 Nov 2026)", async () => {
  const { app, store, calls } = harness();
  const cookie = await signedInCookie(store);
  calls.get = calls.set = calls.touch = 0;
  let response = await request(app).get("/rora/main/push/badge").set("Cookie", cookie);
  assert.equal(response.body.user, 30);
  assert.equal(calls.get, 1);
  // Release 2.2.15 (root cause C): activity recorded 5 s ago is not re-recorded, so the session is NOT rewritten
  // (a rewrite here is what erased fields other requests had saved); the stored expiry is refreshed instead.
  assert.equal(calls.set, 0, "no rewrite within the activity interval");
  assert.equal(calls.touch, 1, "the stored expiry is refreshed (touch)");
  assert.equal(response.headers["set-cookie"].some((c) => c.startsWith("connect.sid=")), true, "rolling cookie as before");
  // Activity older than the interval (ten minutes) is stamped and saved, as before.
  const stale = await signedInCookie(store, 11 * 60_000);
  calls.get = calls.set = calls.touch = 0;
  response = await request(app).get("/rora/main/push/badge").set("Cookie", stale);
  assert.equal(response.body.user, 30);
  assert.equal(calls.set, 1, "sessionTimeout's lastActivity stamp is saved (at most once per ten minutes)");
});
