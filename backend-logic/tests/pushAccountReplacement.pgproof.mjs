/**
 * Account replacement on one phone, and bindings a registration could neither
 * confirm nor undo -- on the real stack (Phase 8B follow-up after checkpoint 3).
 *
 * Android's round 3 report (§8.3): "when another account signs in on a phone
 * whose previous account's session merely ended, both bindings share the
 * token, so the phone keeps receiving the previous account's pushes". The
 * live-token unique index means there is only ever ONE live row per token, so
 * the measurable defect is: the new account's registration is refused (409)
 * and the previous account's binding stays on the phone. These cases tell the
 * boundaries apart -- ordinary expiry (r5: the binding stays), explicit
 * logout, revoked session, account replacement with and without the previous
 * session still live, token rotation, a genuine second installation, a stale
 * request of the previous account, and concurrent registration -- and assert
 * the final binding, the previous account's queued delivery (the dispatcher's
 * own eligibility check over the real row) and both display credentials (the
 * r5 binding route).
 *
 * The second half fault-injects the residual the round 3 report recorded: a
 * registration whose session ended after its write, and whose two undo
 * attempts both fail. Before: the binding stays attached and deliverable until
 * its 90-day attachment expiry. After: it was written unconfirmed, the
 * dispatcher retries rather than sends, and the settle sweep detaches it.
 *
 * Same real pieces as tests/pushLogoutRegistrationRace.pgproof.mjs:
 * PostgreSQL 17, PostgREST v14, the real push DDL and its migrations (the
 * binding-confirmation migration when present, so this file also runs against
 * the code before it), the real protected session store, express-session,
 * sessionTimeout, cookie-parser and the real Main router. Doubled: requireAuth
 * (with a hold), the lifecycle read, ioredis.
 *
 *   node --experimental-test-module-mocks --test tests/pushAccountReplacement.pgproof.mjs   (needs docker)
 *   RORA_REPLACEMENT_EVIDENCE=<file.json> also writes one record per case.
 *   RORA_REPLACEMENT_WITHOUT_CONFIRMATION=1 skips the confirmation migration (after its rollback).
 */
import { test, before, after, mock } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import { createHmac, randomBytes } from "node:crypto";
import { startDisposablePostgres } from "./helpers/disposablePostgres.mjs";

const POSTGREST_IMAGE = "postgrest/postgrest:v14.12";
const SQL = (name) => readFileSync(new URL(`../scripts/sql/${name}`, import.meta.url), "utf8");
const NAMESPACE = "com.rorasocial.replacementproof";
const CONFIRMATION_SQL = "TRACK_B_2026-10-03_push_binding_confirmation.sql";
// RORA_REPLACEMENT_WITHOUT_CONFIRMATION=1: the schema after the migration's rollback (the code's fallback).
const confirmationShipped = existsSync(new URL(`../scripts/sql/${CONFIRMATION_SQL}`, import.meta.url))
  && process.env.RORA_REPLACEMENT_WITHOUT_CONFIRMATION !== "1";

const docker = (args, input) => execFileSync("docker", args, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], input, maxBuffer: 64 << 20 });
const b64url = (value) => Buffer.from(value).toString("base64url");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
function hs256(payload, secret) {
  const head = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = b64url(JSON.stringify(payload));
  return `${head}.${body}.${createHmac("sha256", secret).update(`${head}.${body}`).digest("base64url")}`;
}
function gate() {
  const g = {};
  g.entered = new Promise((done) => { g.signal = done; });
  g.released = new Promise((done) => { g.release = done; });
  return g;
}

// ─── Barrier 1: requireAuth, parked after the session is loaded ─────────────
const authHolds = [];
function holdNextAuth() { const g = gate(); authHolds.push(g); return g; }
mock.module("../middlewares/requireAuth.js", {
  defaultExport: async function requireAuthDouble(req, res, next) {
    const hold = authHolds.shift();
    if (hold) { hold.signal(); await hold.released; }
    const user = req.session?.user;
    if (!user?.id) return res.status(401).json({ code: "unauthorized" });
    req.user = user;
    return next();
  },
});
mock.module("../roraArch/models/lifecycleVisibility.js", {
  namedExports: {
    getAccountLifecycle: async () => null,
    hiddenSubjectIds: async () => new Set(),
    filterLifecycleContent: async (items) => items || [],
  },
});
class FakeRedis {
  constructor() { this.handlers = {}; }
  on(event, handler) { (this.handlers[event] ||= []).push(handler); return this; }
  async connect() { for (const handler of this.handlers.ready || []) handler(); }
  async subscribe() {}
  async publish() { return 1; }
  async quit() {}
}
mock.module("ioredis", { defaultExport: FakeRedis });

// ─── Barrier 2: the PostgREST gateway ───────────────────────────────────────
// A hold matches one request by method, table, a query fragment and a body
// fragment, and parks it before forwarding ("request") or before answering
// ("response"). Each hold is used once.
const gatewayHolds = [];
function holdGateway({ method, table = "push_installations", query = "", body = null, phase = "request" }) {
  const g = gate();
  gatewayHolds.push({ ...g, method, table, query, body, phase });
  return g;
}
// Failures: a matching request is answered 503 without reaching PostgREST,
// `times` times (the "database unavailable" a compensation write can meet).
const gatewayFailures = [];
function failGateway({ method, table = "push_installations", query = "", body = null, times = 1 }) {
  const failure = { method, table, query, body, times, hits: 0 };
  gatewayFailures.push(failure);
  return failure;
}
function takeGatewayFailure(method, url, bodyText) {
  const failure = gatewayFailures.find((f) => f.times > 0 && f.method === method && url.includes(`/${f.table}?`)
    && url.includes(f.query) && (!f.body || bodyText.includes(f.body)));
  if (!failure) return null;
  failure.times -= 1;
  failure.hits += 1;
  return failure;
}
function takeGatewayHold(method, url, bodyText) {
  const at = gatewayHolds.findIndex((h) => h.method === method && url.includes(`/${h.table}?`)
    && url.includes(h.query) && (!h.body || bodyText.includes(h.body)));
  return at < 0 ? null : gatewayHolds.splice(at, 1)[0];
}

// ─── Barrier 3: the session store ──────────────────────────────────────────
const storeHolds = new Map(); // raw session id -> gate, holding its DELETE
const storeDeleteFailures = new Map(); // raw session id -> how many DELETEs fail
const storeGetHolds = new Map(); // raw session id -> { nth, gate }: hold its nth read

let pgdb, restName, proxy, server, base, store, restUrl;
let countStoreReads = () => 0;
let inFlight = 0;
let sessionRowKey;
let installationModel, dispatch;
const evidence = [];
const psql = (sql) => docker(["exec", "-i", pgdb.name, "psql", "-X", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A"], sql).trim();
const q = (sql, params = []) => pgdb.query(sql, params);
const ip = (name) => JSON.parse(docker(["inspect", name]))[0].NetworkSettings.Networks[pgdb.name].IPAddress;

async function waitFor(check, what, timeoutMs = 60_000) {
  const until = Date.now() + timeoutMs;
  let last;
  while (Date.now() < until) {
    try { if (await check()) return; } catch (error) { last = error; }
    await sleep(300);
  }
  throw new Error(`timed out waiting for ${what}${last ? `: ${last.message}` : ""}`);
}

before(async () => {
  pgdb = await startDisposablePostgres("push-replace");
  await q(`
    create role anon nologin; create role authenticated nologin;
    create role service_role nologin bypassrls;
    create role authenticator login noinherit;
    grant anon, authenticated, service_role to authenticator;
    grant usage on schema public to anon, authenticated, service_role;

    create table public.rora (id bigint primary key, username text, name text, birth_date date, birth_date_enc text,
      age_band text, is_minor boolean, eligibility_review_required boolean not null default false);
    create table public.user_profiles (user_id bigint primary key, profile_picture text);
    create table public.main_message_threads (id bigint primary key, kind text not null, title text);
    create table public.main_message_participants (
      thread_id bigint not null, user_id bigint not null, joined_at timestamptz not null default now() - interval '1 day',
      last_read_at timestamptz, closed_at timestamptz, role text, primary key (thread_id, user_id));
    create table public.main_messages (
      id bigint generated by default as identity primary key, thread_id bigint not null,
      sender_id bigint not null, created_at timestamptz not null default now());
    create table public.inbox_events (
      id bigint generated by default as identity primary key, user_id bigint not null, actor_id bigint,
      event_type text not null, status text not null default 'unread', message text,
      target_type text, target_id text, parent_type text, parent_id text,
      nav_target jsonb not null default '{}', action_payload jsonb not null default '{}',
      idempotency_key text unique, created_at timestamptz not null default now());
    create table public.account_deletion_requests (id bigint generated by default as identity primary key,
      cleanup_user_id bigint, status text);
    create table public.moderation_subject_state (subject_type text, subject_id text, visibility_state text,
      metadata jsonb, updated_at timestamptz not null default now());
    -- The session table as production has it (protectedSessionStore.js).
    create table public.session (sid varchar not null collate "default", sess json not null, expire timestamp(6) not null,
      constraint session_pkey primary key (sid));
    create index session_user_id_idx on public.session ((sess->'user'->>'id'));
    grant select, insert, update, delete on all tables in schema public to service_role;
  `);
  // The real push DDL and both later migrations, the way production applied them.
  psql(SQL("TRACK_B_2026-09-23_push_delivery.sql"));
  psql(SQL("TRACK_B_2026-10-02_push_protocol_v2.sql"));
  psql(SQL("TRACK_B_2026-10-03_push_session_ref.sql"));
  if (confirmationShipped) psql(SQL(CONFIRMATION_SQL));
  await q("grant select, insert, update, delete on all tables in schema public to service_role");

  const jwtSecret = randomBytes(48).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const serviceKey = hs256({ role: "service_role", iat: now, exp: now + 7200 }, jwtSecret);
  restName = `${pgdb.name}-rest`;
  docker(["run", "-d", "--name", restName, "--network", pgdb.name, "--label", "rora.restore=quarantine", "--memory=256m",
    "-e", `PGRST_DB_URI=postgres://authenticator@${pgdb.host}:5432/postgres`,
    "-e", "PGRST_DB_SCHEMAS=public", "-e", "PGRST_DB_ANON_ROLE=anon",
    "-e", `PGRST_JWT_SECRET=${jwtSecret}`, "-e", "PGRST_DB_CHANNEL_ENABLED=true", POSTGREST_IMAGE]);
  restUrl = `http://${ip(restName)}:3000`;
  await waitFor(async () => (await fetch(`${restUrl}/`, { headers: { authorization: `Bearer ${serviceKey}` } })).ok, "PostgREST");

  // supabase-js speaks `/rest/v1/...`; PostgREST serves `/...`. The holds sit here.
  proxy = http.createServer(async (req, res) => {
    inFlight += 1;
    res.on("close", () => { inFlight -= 1; });
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    if (takeGatewayFailure(req.method, req.url, body.toString("utf8"))) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ code: "PGRST000", message: "injected: database unavailable" }));
      return;
    }
    const hold = takeGatewayHold(req.method, req.url, body.toString("utf8"));
    if (hold?.phase === "request") { hold.signal(); await hold.released; }
    const target = new URL(req.url.replace(/^\/rest\/v1/, "") || "/", restUrl);
    const upstream = http.request(target, { method: req.method, headers: { ...req.headers, host: target.host } }, (answer) => {
      const parts = [];
      answer.on("data", (part) => parts.push(part));
      answer.on("end", async () => {
        if (hold?.phase === "response") { hold.signal(); await hold.released; }
        res.writeHead(answer.statusCode, answer.headers);
        res.end(Buffer.concat(parts));
      });
    });
    upstream.on("error", (error) => { res.writeHead(502); res.end(String(error)); });
    upstream.end(body);
  });
  await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));

  Object.assign(process.env, {
    NODE_ENV: "test",
    SUPABASE_URL: `http://127.0.0.1:${proxy.address().port}`,
    SUPABASE_SERVICE_ROLE_KEY: serviceKey,
    SESSION_SECRET: randomBytes(32).toString("base64url"),
    RORA_DATA_KEY_ACTIVE: "p1",
    RORA_DATA_KEY_P1: randomBytes(32).toString("base64"),
    RORA_PUSH_ENABLED: "1",
    RORA_PUSH_ENVIRONMENT: "development",
    RORA_PUSH_ANDROID_PACKAGE: NAMESPACE,
    RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: "rora-replacement-proof", client_email: "proof@rora-replacement-proof.invalid", private_key: "not-a-real-key" }),
    // Every account in this file is in the v2 cohort, so a registration that
    // succeeds is answered with a display credential (contract r5 §3).
    RORA_PUSH_V2_COHORT: "all",
  });
  delete process.env.REDIS_URL;

  const { default: express } = await import("express");
  const { default: session } = await import("express-session");
  const { default: cookieParser } = await import("cookie-parser");
  const { default: sessionTimeout } = await import("../middlewares/sessionTimeout.js");
  const storeModule = await import("../roraArch/services/protectedSessionStore.js");
  sessionRowKey = storeModule.sessionRowKey;
  const { default: mainRouter } = await import("../roraArch/mainController.js");
  installationModel = await import("../pushArch/pushInstallationModel.js");
  dispatch = await import("../pushArch/pushDispatchService.js");

  const getCounts = new Map();
  class HoldableStore extends storeModule.ProtectedSessionStore {
    destroy(sid, callback) {
      const failures = storeDeleteFailures.get(String(sid)) || 0;
      if (failures > 0) {
        storeDeleteFailures.set(String(sid), failures - 1);
        setImmediate(() => callback?.(Object.assign(new Error("injected delete failure"), { code: "57P01" })));
        return undefined;
      }
      const hold = storeHolds.get(String(sid));
      if (!hold) return super.destroy(sid, callback);
      storeHolds.delete(String(sid));
      hold.signal();
      hold.released.then(() => super.destroy(sid, callback));
      return undefined;
    }
    // `/logout` deletes through `signOut` (the delete and its push revocation in
    // one transaction) when the store has it; the same holds and failures apply.
    async signOut(sid, options) {
      const failures = storeDeleteFailures.get(String(sid)) || 0;
      if (failures > 0) {
        storeDeleteFailures.set(String(sid), failures - 1);
        throw Object.assign(new Error("injected delete failure"), { code: "57P01" });
      }
      const hold = storeHolds.get(String(sid));
      if (hold) { storeHolds.delete(String(sid)); hold.signal(); await hold.released; }
      return super.signOut(sid, options);
    }
    get(sid, callback) {
      const n = (getCounts.get(String(sid)) || 0) + 1;
      getCounts.set(String(sid), n);
      const hold = storeGetHolds.get(String(sid));
      if (!hold || hold.nth !== n) return super.get(sid, callback);
      storeGetHolds.delete(String(sid));
      hold.gate.signal();
      hold.gate.released.then(() => super.get(sid, callback));
      return undefined;
    }
  }
  countStoreReads = (sid) => getCounts.get(String(sid)) || 0;
  store = new HoldableStore({ connectionString: pgdb.connectionString, pruneIntervalSeconds: 0, env: process.env });
  storeModule.registerProtectedSessionStore(store);

  const app = express();
  app.use(cookieParser());
  app.use(session({ name: "connect.sid", secret: process.env.SESSION_SECRET, store, resave: false, saveUninitialized: false, rolling: true,
    cookie: { httpOnly: true, secure: false, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 } }));
  app.use(express.json());
  app.use(sessionTimeout);
  // Sign-in itself is not under test: a minted session, as e2eSession does.
  app.post("/test/login", (req, res) => req.session.regenerate((error) => {
    if (error) return res.status(500).json({ code: "login_failed" });
    req.session.user = { id: Number(req.body.userId) };
    return res.json({ ok: true });
  }));
  app.use("/rora/main", mainRouter);
  server = app.listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  for (const title of unfinished) evidence.push({ case: title, pass: false, failure: `did not complete within ${CASE_TIMEOUT_MS / 1000} s (a barrier the code under test never reached)` });
  if (process.env.RORA_REPLACEMENT_EVIDENCE) writeFileSync(process.env.RORA_REPLACEMENT_EVIDENCE, `${JSON.stringify(evidence, null, 1)}\n`);
  server?.close();
  proxy?.close();
  await store?.close().catch(() => {});
  try { docker(["rm", "-f", restName]); } catch { /* gone */ }
  pgdb?.stop();
});

// ─── Clients, accounts, rows ────────────────────────────────────────────────

let nextAccount = 1000;
async function account() {
  const id = (nextAccount += 1);
  await q("insert into public.rora (id, username, birth_date_enc, age_band, is_minor) values ($1, $2, 'sealed', '18_24', false)", [id, `swap${id}`]);
  return id;
}
const androidToken = () => `fcm-${randomBytes(80).toString("base64url")}`;

/** One device or browser: a cookie jar and the requests it makes. */
function device(label) {
  const jar = new Map();
  const send = async (method, path, { body, headers = {} } = {}) => {
    const cookie = [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
    const res = await fetch(`${base}${path}`, {
      method,
      headers: { ...(cookie ? { cookie } : {}), ...(body ? { "content-type": "application/json" } : {}), ...headers },
      body: body ? JSON.stringify(body) : undefined,
    });
    for (const line of res.headers.getSetCookie()) {
      const [pair, ...attributes] = line.split(";").map((part) => part.trim());
      const at = pair.indexOf("=");
      const name = pair.slice(0, at), value = pair.slice(at + 1);
      const expired = !value || attributes.some((a) => /^max-age=0$/i.test(a) || (/^expires=/i.test(a) && Date.parse(a.slice(8)) < Date.now()));
      if (expired) jar.delete(name); else jar.set(name, value);
    }
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text.slice(0, 120) }; }
    return { status: res.status, body: json };
  };
  const sessionId = () => {
    const raw = decodeURIComponent(jar.get("connect.sid") || "");
    return raw.startsWith("s:") ? raw.slice(2, raw.lastIndexOf(".")) : null;
  };
  return {
    label, send, sessionId, jar,
    /** The same cookies in a separate jar: a stale request's late Set-Cookie must not move the device. */
    clone(cloneLabel) { const copy = device(cloneLabel); for (const [name, value] of jar) copy.jar.set(name, value); return copy; },
    sessionRef: () => sessionRowKey(sessionId()),
    login: (userId) => send("POST", "/test/login", { body: { userId } }),
    logout: () => send("POST", "/rora/main/logout"),
    register: ({ token, installationId, capabilities = { notifications: 2 } }) => send("POST", "/rora/main/push/installations",
      { body: { platform: "android", token, ...(installationId ? { installationId } : {}), capabilities } }),
  };
}

async function row(installationId) {
  const { rows } = await q(`select user_id, attachment_revision, session_ref, detached_reason, expires_at,
      (to_jsonb(p) ? 'binding_confirmed_at') as has_confirmation, to_jsonb(p) ->> 'binding_confirmed_at' as confirmed_at
    from push_installations p where installation_id = $1`, [installationId]);
  const r = rows[0];
  if (!r) return null;
  return {
    user_id: r.user_id == null ? null : Number(r.user_id),
    revision: Number(r.attachment_revision),
    session_ref: r.session_ref,
    detached_reason: r.detached_reason,
    expiresInDays: Math.round((Date.parse(r.expires_at) - Date.now()) / 86_400_000),
    confirmation: r.has_confirmation ? (r.confirmed_at ? "confirmed" : "unconfirmed") : "no_column",
  };
}
/** Live rows holding this provider token (the live-token unique index allows one). */
async function liveRowsFor(token) {
  const { rows } = await q("select installation_id from push_installations where token_hash = $1 and disabled_at is null", [installationModel.hashToken(token)]);
  return rows.map((r) => r.installation_id);
}
async function bindingAnswer(credential) {
  if (!credential) return null;
  const res = await fetch(`${base}/rora/main/push/display/binding`, { headers: { authorization: `Bearer ${credential}` } });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, state: json?.status ?? json?.code ?? null };
}
const credentialOf = (result) => result?.body?.registration?.display?.credential ?? null;

/** An idle expiry: the row stays until pruned, but it is no longer a live session (r5's "ordinary expiry"). */
async function expireSession(sid) {
  await q("update public.session set expire = now() - interval '1 minute' where sid = $1", [sessionRowKey(sid)]);
}

const PUSH_ON = { settings: { notifications: { push: { enabled: true } } } };
/** A conversation push queued for `userId` on this installation now, under the binding's current revision. */
async function queue(userId, installationId) {
  const r = await row(installationId);
  return { id: `queued-${userId}`, event_id: "1", user_id: userId, installation_id: installationId, attachment_revision: r.revision, category: "directMessages" };
}
/**
 * The dispatcher's own eligibility verdict for that delivery, over the
 * installation row as it is now (read through PostgREST by the real model).
 * Preferences and the event's own authority are answered "allowed": only the
 * binding is under test.
 */
async function verdict(delivery) {
  const installation = await installationModel.findByInstallationId(delivery.installation_id);
  const event = { id: "1", user_id: delivery.user_id, event_type: "direct_message_received", status: "unread" };
  const deps = { ...dispatch.defaultDeps, authority: { getSettingsRow: async () => PUSH_ON, checkCurrentEvent: async () => ({ ok: true }), ageStatus: async () => ({ minorMode: false }) }, now: () => Date.now() };
  const v = await dispatch.evaluateEligibility({ delivery, installation, event }, deps);
  return v.ok ? "sendable" : `${v.suppress ? "suppressed" : "retry"}:${v.reason}`;
}
/** The settle sweep, when this code has one. */
async function settle() {
  if (typeof installationModel.settleUnconfirmedBindings !== "function") return "absent";
  return installationModel.settleUnconfirmedBindings({ minAgeSeconds: 120 });
}
async function ageBinding(installationId, minutes) {
  await q("update push_installations set last_seen_at = now() - make_interval(mins => $2) where installation_id = $1", [installationId, minutes]);
}
/** Resolves with "held" when the hold is reached first, or "answered" when the request finished without reaching it. */
const firstOf = (hold, request) => Promise.race([hold.entered.then(() => "held"), request.then(() => "answered")]);

/** Wait until no database request has been in flight for a moment: work the code left running settles first. */
async function quiesce() {
  let quietSince = Date.now();
  const until = Date.now() + 10_000;
  while (Date.now() < until) {
    if (inFlight > 0) quietSince = Date.now();
    else if (Date.now() - quietSince >= 300) return;
    await sleep(50);
  }
}

/**
 * A case, bounded: on code that never reaches one of its barriers (the code
 * before the fix has no look before or after a write) it fails after 30 s
 * instead of hanging the run, and is recorded as not completed.
 */
const CASE_TIMEOUT_MS = 30_000;
const unfinished = new Set();
function raceCase(title, fn) {
  test(title, { timeout: CASE_TIMEOUT_MS }, async () => {
    unfinished.add(title);
    const before = evidence.length;
    try { await fn(); } finally {
      if (evidence.length > before) unfinished.delete(title);
      // A barrier a case set but the code never reached must not catch the next case's request.
      gatewayHolds.length = 0; gatewayFailures.length = 0; authHolds.length = 0;
    }
  });
}

/** Run the case's assertions and record the outcome, pass or fail, as evidence. */
function verify(name, ordering, observed, assertions) {
  try {
    assertions();
    evidence.push({ case: name, ordering, observed, pass: true });
  } catch (error) {
    evidence.push({ case: name, ordering, observed, pass: false, failure: String(error.message).split("\n")[0] });
    throw error;
  }
}


// ─── Cases: which account a phone's token belongs to ────────────────────────
// Each records `kind`: "defect" (Android's report or the round 3 residual,
// expected to fail before the fix), "invariant" (must hold before and after),
// or "mechanism" (exercises a part only the fix has).

/** A phone signed in to `userId`, registered with a fresh token. */
async function phoneOf(userId, label = "phone") {
  const phone = device(label);
  await phone.login(userId);
  const token = androidToken();
  const reg = await phone.register({ token });
  assert.equal(reg.status, 201, `setup registration: ${JSON.stringify(reg.body)}`);
  return { phone, token, installationId: reg.body.registration.installationId, credential: credentialOf(reg) };
}

raceCase("defect: another account signs in after the previous account's session merely ended -- the phone moves, the previous account stops reaching it", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId, credential: credA } = await phoneOf(a);
  const queuedForA = await queue(a, installationId);
  await expireSession(phone.sessionId()); // idle expiry: no sign-out reached the server
  const afterExpiry = { holder: (await row(installationId)).user_id, credentialA: await bindingAnswer(credA), deliveryForA: await verdict(queuedForA) };
  await phone.login(b); // the same app on the same phone
  // The app dropped its installation id at the session boundary, so it sends only the OS token (pushReconciler.reset).
  const regB = await phone.register({ token });
  await quiesce();
  const now = await row(installationId);
  const observed = {
    afterExpiry, registrationB: regB.status, answerB: regB.body?.reason ?? regB.body?.code ?? null,
    sameInstallation: regB.body?.registration?.installationId === installationId,
    holder: now.user_id, labelledByB: now.session_ref === phone.sessionRef(), confirmation: now.confirmation,
    liveRowsForToken: (await liveRowsFor(token)).length,
    credentialA: await bindingAnswer(credA), credentialB: await bindingAnswer(credentialOf(regB)), deliveryForA: await verdict(queuedForA),
  };
  verify("expiry_then_other_account", "A registers -> A's session expires -> B signs in on the phone -> B registers the same token", { kind: "defect", ...observed }, () => {
    assert.equal(afterExpiry.holder, a, "r5: an ordinary expiry alone does not detach");
    assert.equal(afterExpiry.credentialA?.state, "active");
    assert.equal(afterExpiry.deliveryForA, "sendable");
    assert.equal(observed.registrationB, 201, `B's registration was refused (${observed.answerB}); the phone stays A's`);
    assert.equal(observed.holder, b);
    assert.ok(observed.sameInstallation, "the same installation moved");
    assert.ok(observed.labelledByB);
    assert.notEqual(observed.confirmation, "unconfirmed");
    assert.equal(observed.liveRowsForToken, 1);
    assert.deepEqual(observed.credentialA, { status: 401, state: "credential_revoked" }, "A's display credential is revoked");
    assert.equal(observed.credentialB?.state, "active");
    assert.equal(observed.deliveryForA, "suppressed:account_changed", "A's queued push no longer reaches the phone");
  });
});

raceCase("defect: another account signs in while the previous account's cookie is still on the phone -- the sign-in ends it, and the phone moves", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId, credential: credA } = await phoneOf(a);
  const queuedForA = await queue(a, installationId);
  await phone.login(b); // regenerate: the previous session is destroyed by this sign-in, not by a logout
  const regB = await phone.register({ token, installationId }); // this build still remembered the id
  await quiesce();
  const now = await row(installationId);
  const observed = { registrationB: regB.status, answerB: regB.body?.reason ?? regB.body?.code ?? null, holder: now.user_id,
    credentialA: await bindingAnswer(credA), deliveryForA: await verdict(queuedForA), liveRowsForToken: (await liveRowsFor(token)).length };
  verify("replacement_over_previous_cookie", "A registers -> B signs in on the phone (A's session destroyed by the sign-in) -> B registers id + token", { kind: "defect", ...observed }, () => {
    assert.equal(observed.registrationB, 201, `refused (${observed.answerB})`);
    assert.equal(observed.holder, b);
    assert.equal(observed.credentialA?.state, "credential_revoked");
    assert.equal(observed.deliveryForA, "suppressed:account_changed");
    assert.equal(observed.liveRowsForToken, 1);
  });
});

raceCase("invariant: an explicit logout, then another account -- the logout detaches, the new account attaches", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId, credential: credA } = await phoneOf(a);
  const out = await phone.logout();
  await quiesce();
  const afterLogout = (await row(installationId)).user_id;
  await phone.login(b);
  const regB = await phone.register({ token });
  await quiesce();
  const observed = { logout: out.status, afterLogout, registrationB: regB.status, holder: (await row(installationId)).user_id, credentialA: await bindingAnswer(credA) };
  verify("logout_then_other_account", "A registers -> A logs out -> B signs in -> B registers", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.afterLogout, null);
    assert.equal(observed.registrationB, 201);
    assert.equal(observed.holder, b);
    assert.equal(observed.credentialA?.state, "credential_revoked");
  });
});

raceCase("invariant: a revoked session, then another account -- the revoke detaches that phone only, the new account attaches", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId } = await phoneOf(a);
  const other = await phoneOf(a, "A's other phone");
  const browser = device("A's browser");
  await browser.login(a);
  const revoked = await browser.send("DELETE", `/rora/main/account/sessions/${encodeURIComponent(phone.sessionRef())}`);
  await quiesce();
  const afterRevoke = { phone: (await row(installationId)).user_id, otherPhone: (await row(other.installationId)).user_id };
  await phone.login(b);
  const regB = await phone.register({ token });
  await quiesce();
  const observed = { revoked: revoked.status, afterRevoke, registrationB: regB.status, holder: (await row(installationId)).user_id, otherPhone: (await row(other.installationId)).user_id };
  verify("revoke_then_other_account", "A registers -> A ends that session from a browser -> B signs in on the phone -> B registers", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.revoked, 200);
    assert.equal(afterRevoke.phone, null);
    assert.equal(afterRevoke.otherPhone, a, "A's other phone is untouched");
    assert.equal(observed.registrationB, 201);
    assert.equal(observed.holder, b);
    assert.equal(observed.otherPhone, a);
  });
});

raceCase("invariant: the same account signs in again after expiry -- same binding, same revision, queued work survives (r5)", async () => {
  const a = await account();
  const { phone, token, installationId, credential: credA } = await phoneOf(a);
  const before = await row(installationId);
  const queuedForA = await queue(a, installationId);
  await expireSession(phone.sessionId());
  await phone.login(a);
  const again = await phone.register({ token });
  await quiesce();
  const now = await row(installationId);
  const observed = { registration: again.status, holder: now.user_id, sameRevision: now.revision === before.revision, labelledByNewSession: now.session_ref === phone.sessionRef(),
    confirmation: now.confirmation, credentialA: await bindingAnswer(credA), deliveryForA: await verdict(queuedForA) };
  verify("expiry_then_same_account", "A registers -> A's session expires -> A signs in again -> A registers", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.registration, 200);
    assert.equal(observed.holder, a);
    assert.ok(observed.sameRevision, "a re-label is not a new binding");
    assert.ok(observed.labelledByNewSession);
    assert.notEqual(observed.confirmation, "unconfirmed");
    assert.equal(observed.credentialA?.state, "active");
    assert.equal(observed.deliveryForA, "sendable");
  });
});

raceCase("invariant: an ordinary session expiry alone detaches nothing (r5)", async () => {
  const a = await account();
  const { phone, installationId, credential: credA } = await phoneOf(a);
  const queuedForA = await queue(a, installationId);
  await expireSession(phone.sessionId());
  await quiesce();
  const observed = { holder: (await row(installationId)).user_id, credentialA: await bindingAnswer(credA), deliveryForA: await verdict(queuedForA) };
  verify("expiry_alone", "A registers -> A's session expires", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.holder, a);
    assert.equal(observed.credentialA?.state, "active");
    assert.equal(observed.deliveryForA, "sendable");
  });
});

raceCase("invariant: a token whose previous holder's session is still live is not moved (409), and nothing else changes", async () => {
  const a = await account(), b = await account();
  const { token, installationId } = await phoneOf(a);
  const before = await row(installationId);
  const elsewhere = device("B, a jar without A's cookie");
  await elsewhere.login(b);
  const attempt = await elsewhere.register({ token });
  await quiesce();
  const now = await row(installationId);
  const observed = { registrationB: attempt.status, answer: attempt.body?.reason ?? attempt.body?.code ?? null, holder: now.user_id, unchanged: now.revision === before.revision, liveRowsForToken: (await liveRowsFor(token)).length };
  verify("previous_session_live_not_moved", "A registers (A's session live) -> B presents A's token from a jar without A's cookie", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.registrationB, 409);
    assert.equal(observed.holder, a);
    assert.ok(observed.unchanged);
    assert.equal(observed.liveRowsForToken, 1);
  });
});

raceCase("invariant: account replacement with a rotated token -- a new installation for the new account; the old row is the provider's to retire", async () => {
  const a = await account(), b = await account();
  const { phone, installationId } = await phoneOf(a);
  await expireSession(phone.sessionId());
  await phone.login(b);
  const rotated = androidToken();
  const regB = await phone.register({ token: rotated });
  await quiesce();
  const observed = { registrationB: regB.status, newInstallation: regB.body?.registration?.installationId !== installationId, previousRowHolder: (await row(installationId)).user_id };
  verify("replacement_with_rotated_token", "A registers -> A's session expires -> B signs in -> B registers a NEW token", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.registrationB, 201);
    assert.ok(observed.newInstallation, "nothing links the new token to the old row");
    assert.equal(observed.previousRowHolder, a, "the old token's row is retired by the provider's UNREGISTERED at its next send, not here");
  });
});

raceCase("defect: moving one phone leaves both accounts' other installations alone", async () => {
  const a = await account(), b = await account();
  const first = await phoneOf(a, "A's phone 1");
  const second = await phoneOf(a, "A's phone 2");
  const bOwn = await phoneOf(b, "B's own phone");
  const queuedForASecond = await queue(a, second.installationId);
  const queuedForBOwn = await queue(b, bOwn.installationId);
  await expireSession(first.phone.sessionId());
  await first.phone.login(b);
  const regB = await first.phone.register({ token: first.token });
  await quiesce();
  const observed = { registrationB: regB.status, phone1: (await row(first.installationId)).user_id, phone2: (await row(second.installationId)).user_id,
    bOwnPhone: (await row(bOwn.installationId)).user_id, deliveryForAOnPhone2: await verdict(queuedForASecond), deliveryForBOnOwnPhone: await verdict(queuedForBOwn) };
  verify("other_installations_untouched", "A has phones 1 and 2, B has a phone -> A's phone 1 session expires -> B signs in on phone 1", { kind: "defect", ...observed }, () => {
    assert.equal(observed.registrationB, 201);
    assert.equal(observed.phone1, b);
    assert.equal(observed.phone2, a);
    assert.equal(observed.bOwnPhone, b);
    assert.equal(observed.deliveryForAOnPhone2, "sendable");
    assert.equal(observed.deliveryForBOnOwnPhone, "sendable");
  });
});

raceCase("defect: a stale request of the previous account, in flight across the switch, cannot take the phone back", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId } = await phoneOf(a);
  const stale = phone.clone("A's request in flight");
  const parked = holdNextAuth();
  const late = stale.register({ token, installationId });
  await parked.entered; // it has loaded A's session
  await phone.login(b); // the sign-in ends A's session
  const regB = await phone.register({ token });
  await quiesce();
  const afterB = (await row(installationId)).user_id;
  parked.release();
  const lateAnswer = await late;
  await quiesce();
  const observed = { registrationB: regB.status, afterB, staleAnswer: lateAnswer.status, holder: (await row(installationId)).user_id, liveRowsForToken: (await liveRowsFor(token)).length };
  verify("stale_previous_account_request", "A's registration loads A's session -> B signs in and registers -> A's registration proceeds", { kind: "defect", ...observed }, () => {
    assert.equal(observed.registrationB, 201);
    assert.equal(observed.afterB, b);
    assert.ok(observed.staleAnswer >= 400, "the previous account's late request does not succeed");
    assert.equal(observed.holder, b);
    assert.equal(observed.liveRowsForToken, 1);
  });
});

raceCase("defect: the new account signs out while its move is in flight -- nobody keeps the phone, and the previous account does not get it back", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId } = await phoneOf(a);
  await expireSession(phone.sessionId());
  await phone.login(b);
  const move = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: `"user_id":${b}`, phase: "request" });
  const registering = phone.register({ token });
  const reached = await firstOf(move, registering);
  let logout = null;
  if (reached === "held") {
    logout = await phone.clone("B signs out").logout(); // deletes B's session and finds nothing labelled by it yet
    move.release();
  }
  const answer = await registering;
  await quiesce();
  const observed = { moveReached: reached, logout: logout?.status ?? null, registrationB: answer.status, holder: (await row(installationId)).user_id };
  verify("move_racing_new_account_logout", "B's move held before its write -> B logs out -> the move writes", { kind: "defect", ...observed }, () => {
    assert.equal(observed.moveReached, "held", `the move never happened (B answered ${answer.status})`);
    assert.ok(observed.registrationB >= 400);
    assert.equal(observed.holder, null, "the signed-out phone is held by nobody");
  });
});

// ─── Cases: a write its registration could neither confirm nor undo ─────────

raceCase("defect: the undo fails twice -- the signed-out phone is never sent to, and the sweep detaches it", async () => {
  const a = await account();
  const phone = device("phone");
  await phone.login(a);
  const token = androidToken();
  const insert = holdGateway({ method: "POST", phase: "request" });
  const registering = phone.register({ token });
  await insert.entered; // looked (live) and about to create the binding
  const logout = await phone.clone("signs out").logout(); // deletes the session; no binding to find yet
  const undo = failGateway({ method: "PATCH", body: '"detached_reason":"session_ended"', times: 2 });
  insert.release();
  const answer = await registering;
  await quiesce();
  const [installationId] = await liveRowsFor(token);
  const left = await row(installationId);
  const queuedForA = await queue(a, installationId);
  const beforeSweep = await verdict(queuedForA);
  const youngSweep = await settle(); // too young: left alone
  await ageBinding(installationId, 5);
  const sweep = await settle();
  const after = await row(installationId);
  const observed = { logout: logout.status, registration: answer.status, undoFailures: undo.hits, residualHolder: left.user_id, residualConfirmation: left.confirmation,
    attachmentExpiresInDays: left.expiresInDays, deliveryBeforeSweep: beforeSweep, youngSweep, sweep, holderAfterSweep: after.user_id, detachedReason: after.detached_reason,
    deliveryAfterSweep: await verdict(queuedForA) };
  verify("undo_fails_twice", "register looks (live) -> INSERT held -> logout completes -> INSERT -> look (ended) -> undo fails x2", { kind: "defect", ...observed }, () => {
    assert.equal(observed.undoFailures, 2, "both undo attempts met the injected failure");
    assert.equal(observed.registration, 401);
    assert.equal(observed.residualHolder, a, "the residual binding exists (the round 3 report's case)");
    assert.notEqual(observed.deliveryBeforeSweep, "sendable", `the signed-out phone would be notified for ${observed.attachmentExpiresInDays} days`);
    assert.equal(observed.deliveryBeforeSweep, "retry:binding_unconfirmed");
    assert.deepEqual(observed.youngSweep, { confirmed: 0, detached: 0 });
    assert.deepEqual(observed.sweep, { confirmed: 0, detached: 1 });
    assert.equal(observed.holderAfterSweep, null);
    assert.equal(observed.detachedReason, "binding_unconfirmed");
    assert.equal(observed.deliveryAfterSweep, "suppressed:account_changed");
  });
});

raceCase("defect: a move whose undo fails twice is never sent to either, and the sweep detaches it (the previous account does not get it back)", async () => {
  const a = await account(), b = await account();
  const { phone, token, installationId } = await phoneOf(a);
  await expireSession(phone.sessionId());
  await phone.login(b);
  const move = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: `"user_id":${b}`, phase: "request" });
  const registering = phone.register({ token });
  const reached = await firstOf(move, registering);
  let undo = { hits: 0 };
  if (reached === "held") {
    await phone.clone("B signs out").logout();
    undo = failGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: '"detached_reason":"session_ended"', times: 2 });
    move.release();
  }
  const answer = await registering;
  await quiesce();
  const left = await row(installationId);
  const queuedForB = await queue(b, installationId);
  const beforeSweep = await verdict(queuedForB);
  await ageBinding(installationId, 5);
  const sweep = await settle();
  const observed = { moveReached: reached, registrationB: answer.status, undoFailures: undo.hits, residualHolder: left.user_id, residualConfirmation: left.confirmation,
    deliveryBeforeSweep: beforeSweep, sweep, holderAfterSweep: (await row(installationId)).user_id };
  verify("move_undo_fails_twice", "B's move held -> B logs out -> move writes -> look (ended) -> undo fails x2", { kind: "defect", ...observed }, () => {
    assert.equal(observed.moveReached, "held", `the move never happened (B answered ${answer.status})`);
    assert.equal(observed.undoFailures, 2);
    assert.equal(observed.residualHolder, b);
    assert.equal(observed.deliveryBeforeSweep, "retry:binding_unconfirmed");
    assert.deepEqual(observed.sweep, { confirmed: 0, detached: 1 });
    assert.equal(observed.holderAfterSweep, null);
  });
});

raceCase("mechanism: a confirmation that fails twice only delays -- the sweep confirms a binding whose session is live", async () => {
  const a = await account();
  const phone = device("phone");
  await phone.login(a);
  const token = androidToken();
  const confirm = failGateway({ method: "PATCH", body: '"binding_confirmed_at":"', times: 2 });
  const answer = await phone.register({ token });
  await quiesce();
  const installationId = answer.body?.registration?.installationId;
  const left = await row(installationId);
  const queued = await queue(a, installationId);
  const beforeSweep = await verdict(queued);
  await ageBinding(installationId, 5);
  const sweep = await settle();
  const observed = { registration: answer.status, confirmFailures: confirm.hits, confirmation: left.confirmation, deliveryBeforeSweep: beforeSweep, sweep,
    confirmationAfterSweep: (await row(installationId)).confirmation, deliveryAfterSweep: await verdict(queued) };
  verify("confirm_fails_twice", "register (session live) -> confirm fails x2 -> sweep", { kind: "mechanism", ...observed }, () => {
    assert.equal(observed.registration, 201);
    assert.equal(observed.confirmFailures, 2);
    assert.equal(observed.confirmation, "unconfirmed");
    assert.equal(observed.deliveryBeforeSweep, "retry:binding_unconfirmed");
    assert.deepEqual(observed.sweep, { confirmed: 1, detached: 0 });
    assert.equal(observed.confirmationAfterSweep, "confirmed");
    assert.equal(observed.deliveryAfterSweep, "sendable");
  });
});

// ─── Cases from the independent review of 9763f9cd ──────────────────────────
// P1/P1b: a renewal under an old session, written late, must not re-label a
// binding a newer sign-in has rewritten. P2*: an explicit sign-out's detach
// must not be lost when every follow-up write through PostgREST fails.

raceCase("defect: a stale renewal landing after a logout and a new sign-in cannot re-label the phone to the dead session (the next logout still detaches it)", async () => {
  const a = await account();
  const { phone, token, installationId } = await phoneOf(a); // session S1
  const s1 = phone.sessionRef();
  const stale = phone.clone("A's slow renewal under S1");
  const hold = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: `"session_ref":"${s1}"`, phase: "request" });
  const late = stale.register({ token, installationId });
  const reached = await firstOf(hold, late);
  const out1 = await phone.logout();
  await quiesce();
  await phone.login(a); // S2
  const s2 = phone.sessionRef();
  const reg2 = await phone.register({ token });
  await quiesce();
  hold.release();
  const lateAnswer = await late;
  await quiesce();
  const afterStale = await row(installationId);
  const out2 = await phone.logout();
  await quiesce();
  const afterLogout2 = await row(installationId);
  const observed = { reached, out1: out1.status, reg2: reg2.status, staleAnswer: lateAnswer.status, labelAfterStale: afterStale.session_ref === s2 ? "S2" : afterStale.session_ref === s1 ? "S1" : String(afterStale.session_ref),
    out2: out2.status, holderAfterSecondLogout: afterLogout2.user_id };
  verify("stale_renewal_after_relogin", "S1 renewal held after its read -> logout S1 -> login S2 -> register S2 -> S1 renewal writes -> logout S2", { kind: "defect", ...observed }, () => {
    assert.equal(observed.reached, "held");
    assert.equal(observed.reg2, 201);
    assert.ok(observed.staleAnswer >= 400, `the stale renewal succeeded (${observed.staleAnswer})`);
    assert.equal(observed.labelAfterStale, "S2", "the binding still names the live sign-in");
    assert.equal(observed.holderAfterSecondLogout, null, "the second logout detaches the phone");
  });
});

raceCase("defect: a stale renewal landing between a new sign-in's write and its confirmation does not get the live phone detached by the sweep", async () => {
  const a = await account();
  const { phone, token, installationId } = await phoneOf(a);
  const s1 = phone.sessionRef();
  const stale = phone.clone("A's slow renewal under S1");
  const hold = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: `"session_ref":"${s1}"`, phase: "request" });
  const late = stale.register({ token, installationId });
  const reached = await firstOf(hold, late);
  await phone.logout();
  await quiesce();
  await phone.login(a); // S2
  const s2 = phone.sessionRef();
  const confirmHold = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: '"binding_confirmed_at":"', phase: "request" });
  const reg2p = phone.register({ token });
  const confirmReached = await firstOf(confirmHold, reg2p);
  hold.release();
  const lateAnswer = await late;
  confirmHold.release();
  const reg2 = await reg2p;
  await quiesce();
  const beforeSweep = await row(installationId);
  await ageBinding(installationId, 5);
  const sweep = await settle();
  const afterSweep = await row(installationId);
  const observed = { reached, confirmReached, staleAnswer: lateAnswer.status, reg2: reg2.status, labelIsS2: beforeSweep.session_ref === s2,
    confirmation: beforeSweep.confirmation, sweep, holderAfterSweep: afterSweep.user_id, s2Live: await store.hasLiveKey(s2) };
  verify("stale_renewal_before_confirm", "S1 renewal held -> logout S1 -> login S2 -> S2 attach writes, confirm held -> S1 renewal writes -> S2 confirms -> sweep", { kind: "defect", ...observed }, () => {
    assert.equal(observed.reached, "held");
    assert.equal(observed.reg2, 201);
    assert.ok(observed.s2Live);
    assert.ok(observed.labelIsS2, "the stale renewal did not re-label it");
    assert.equal(observed.confirmation, "confirmed");
    assert.equal(observed.holderAfterSweep, a, "the live phone keeps its binding");
  });
});

/** Every follow-up detach write through PostgREST for this installation fails (the gateway answers 503). */
const failDetaches = (installationId) => failGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: '"user_id":null', times: 20 });

raceCase("defect: a logout whose follow-up detach writes all fail still leaves the phone detached (revoked with the session delete)", async () => {
  const a = await account();
  const { phone, installationId, credential } = await phoneOf(a);
  const queued = await queue(a, installationId);
  const fail = failDetaches(installationId);
  const out = await phone.logout();
  await quiesce();
  const left = await row(installationId);
  const observed = { logout: out.status, followUpFailures: fail.hits, holder: left.user_id, detachedReason: left.detached_reason,
    delivery: await verdict(queued), credential: await bindingAnswer(credential), expiresInDays: left.expiresInDays };
  verify("logout_follow_up_detach_fails", "register -> logout; every PostgREST detach write fails", { kind: "defect", ...observed }, () => {
    assert.equal(observed.logout, 200);
    assert.equal(observed.holder, null, `the signed-out phone stays attached and ${observed.delivery} for ${observed.expiresInDays} days`);
    assert.equal(observed.detachedReason, "logout");
    assert.notEqual(observed.delivery, "sendable");
    assert.equal(observed.credential?.state, "credential_revoked");
  });
});

raceCase("defect: ending one session from another device, with every follow-up detach failing, still detaches that phone only", async () => {
  const a = await account();
  const { phone, installationId } = await phoneOf(a);
  const other = await phoneOf(a, "A's other phone");
  const browser = device("A's browser");
  await browser.login(a);
  const fail = failDetaches(installationId);
  const revoked = await browser.send("DELETE", `/rora/main/account/sessions/${encodeURIComponent(phone.sessionRef())}`);
  await quiesce();
  const observed = { revoked: revoked.status, followUpFailures: fail.hits, phone: (await row(installationId)).user_id, otherPhone: (await row(other.installationId)).user_id,
    detachedReason: (await row(installationId)).detached_reason };
  verify("revoke_one_follow_up_detach_fails", "register x2 -> browser ends phone 1's session; every PostgREST detach write for phone 1 fails", { kind: "defect", ...observed }, () => {
    assert.equal(observed.revoked, 200);
    assert.equal(observed.phone, null);
    assert.equal(observed.detachedReason, "session_revoked");
    assert.equal(observed.otherPhone, a, "the account's other phone is untouched");
  });
});

raceCase("defect: signing out every other device, with every follow-up detach failing, still detaches them", async () => {
  const a = await account();
  const first = await phoneOf(a, "A's phone 1");
  const second = await phoneOf(a, "A's phone 2");
  const browser = device("A's browser");
  await browser.login(a);
  const fails = [failDetaches(first.installationId), failDetaches(second.installationId)];
  const out = await browser.send("POST", "/rora/main/account/sessions/revoke-others");
  await quiesce();
  const observed = { status: out.status, revoked: out.body?.revoked ?? null, followUpFailures: fails.map((f) => f.hits),
    phone1: (await row(first.installationId)).user_id, phone2: (await row(second.installationId)).user_id };
  verify("revoke_others_follow_up_detach_fails", "two phones -> browser signs out every other device; every PostgREST detach write fails", { kind: "defect", ...observed }, () => {
    assert.equal(observed.status, 200);
    assert.equal(observed.phone1, null);
    assert.equal(observed.phone2, null);
  });
});

raceCase("invariant: a sign-in's regenerate and an idle expiry revoke nothing (r5), even with the transactional sign-out", async () => {
  const a = await account();
  const { phone, installationId } = await phoneOf(a);
  await expireSession(phone.sessionId());
  await phone.login(a); // regenerate destroys the expired row: not a sign-out
  await quiesce();
  const observed = { holder: (await row(installationId)).user_id };
  verify("regenerate_and_expiry_revoke_nothing", "register -> idle expiry -> sign in again (regenerate)", { kind: "invariant", ...observed }, () => {
    assert.equal(observed.holder, a);
  });
});
