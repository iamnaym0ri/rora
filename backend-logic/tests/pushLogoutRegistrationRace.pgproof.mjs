/**
 * Logout versus registration, on the real stack (Phase 8B round 3, S1).
 *
 * Android's round-2 review: `/logout` started the push detach without awaiting
 * it while it destroyed the session, and a registration request already in
 * flight -- one that loaded its session before the sign-out -- could reach
 * the unattached -> attachAccount path and bind the signed-out phone to the
 * account again. The phone dropping the push locally does not make the
 * server's binding correct.
 *
 * Proved with deterministic barriers over the real pieces: PostgreSQL 17 (the
 * data plane's image), PostgREST v14 in front of it, the real push DDL and both
 * later migrations, the real protected session store on the same database,
 * express-session, the real sessionTimeout and cookie-parser, and the real Main
 * router (its /logout, /push/installations, /account/sessions and
 * /push/display/binding routes). Doubled: requireAuth (it needs the database for
 * its account checks; the double keeps its one rule -- no session user, no
 * route -- and adds a hold that parks a request AFTER it has loaded its
 * session), the lifecycle read, and ioredis.
 *
 * Barriers:
 *   - a request parked in requireAuth, having loaded its session;
 *   - a PostgREST request or response held in the in-process gateway;
 *   - a session-store DELETE held before it runs.
 *
 * Every case asserts the final binding, not the order of internal calls, so
 * the same file runs against the code before the fix and after it.
 *
 *   node --experimental-test-module-mocks --test tests/pushLogoutRegistrationRace.pgproof.mjs   (needs docker)
 *   RORA_RACE_EVIDENCE=<file.json> also writes one record per case.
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
const NAMESPACE = "com.rorasocial.raceproof";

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
  pgdb = await startDisposablePostgres("push-race");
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
  // The binding-confirmation migration (8B follow-up) when this code ships it;
  // RORA_RACE_WITHOUT_CONFIRMATION=1 runs the orderings on the schema without
  // it (the code's fallback, e.g. after its rollback).
  const confirmation = "TRACK_B_2026-10-03_push_binding_confirmation.sql";
  if (existsSync(new URL(`../scripts/sql/${confirmation}`, import.meta.url)) && process.env.RORA_RACE_WITHOUT_CONFIRMATION !== "1") psql(SQL(confirmation));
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
    RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: "rora-race-proof", client_email: "proof@rora-race-proof.invalid", private_key: "not-a-real-key" }),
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
  if (process.env.RORA_RACE_EVIDENCE) writeFileSync(process.env.RORA_RACE_EVIDENCE, `${JSON.stringify(evidence, null, 1)}\n`);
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
  await q("insert into public.rora (id, username, birth_date_enc, age_band, is_minor) values ($1, $2, 'sealed', '18_24', false)", [id, `race${id}`]);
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
  const { rows } = await q(`select user_id, attachment_revision, session_ref, detached_reason
    from push_installations where installation_id = $1`, [installationId]);
  return rows[0] ? { ...rows[0], user_id: rows[0].user_id == null ? null : Number(rows[0].user_id) } : null;
}
async function liveSessions(userId) {
  const { rows } = await q("select count(*)::int n from public.session where (sess->'user'->>'id') = $1", [String(userId)]);
  return rows[0].n;
}
async function bindingAnswer(credential) {
  if (!credential) return null;
  const res = await fetch(`${base}/rora/main/push/display/binding`, { headers: { authorization: `Bearer ${credential}` } });
  return { status: res.status, code: (await res.json().catch(() => ({})))?.code ?? null };
}
const credentialOf = (result) => result?.body?.registration?.display?.credential ?? null;
const settledFlag = (promise) => { const state = { settled: false }; promise.then(() => { state.settled = true; }, () => { state.settled = true; }); return state; };

/** A phone signed in to `userId` with an attached installation, plus a second phone of the same account. */
async function signedInPhones(userId) {
  const phone = device("phone");
  await phone.login(userId);
  const token = androidToken();
  const first = await phone.register({ token });
  assert.equal(first.status, 201, `setup registration: ${JSON.stringify(first.body)}`);
  const installationId = first.body.registration.installationId;
  const other = device("other phone");
  await other.login(userId);
  const otherReg = await other.register({ token: androidToken() });
  assert.equal(otherReg.status, 201);
  return { phone, token, installationId, other, otherInstallationId: otherReg.body.registration.installationId };
}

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
    try { await fn(); } finally { if (evidence.length > before) unfinished.delete(title); }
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

// ─── Cases ──────────────────────────────────────────────────────────────────

raceCase("baseline: a registration that finished before the logout is detached by it, and only that phone", async () => {
  const user = await account();
  const { phone, installationId, otherInstallationId } = await signedInPhones(user);
  const out = await phone.logout();
  await quiesce();
  const observed = { logout: out.status, phone: (await row(installationId)).user_id, otherPhone: (await row(otherInstallationId)).user_id, sessions: await liveSessions(user) };
  verify("baseline", "register -> logout", observed, () => {
    assert.equal(observed.logout, 200);
    assert.equal(observed.phone, null, "the signed-out phone is detached");
    assert.equal(observed.otherPhone, user, "the account's other phone stays attached (D3)");
    assert.equal(observed.sessions, 1, "only the other phone's session is left");
  });
});

raceCase("a registration in flight across a whole logout cannot re-attach the signed-out phone (the reported ordering)", async () => {
  const user = await account();
  const { phone, token, installationId, otherInstallationId } = await signedInPhones(user);
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered; // it has loaded the session
  const out = await phone.logout();
  await quiesce();
  const afterLogout = (await row(installationId)).user_id;
  parked.release();
  const answer = await late;
  await quiesce();
  const observed = {
    logout: out.status, afterLogout, lateStatus: answer.status, lateCode: answer.body?.code ?? null, phone: (await row(installationId)).user_id,
    lateCredential: await bindingAnswer(credentialOf(answer)), otherPhone: (await row(otherInstallationId)).user_id,
  };
  verify("in_flight_across_logout", "register loads session -> logout completes -> register reads and writes", observed, () => {
    assert.equal(observed.afterLogout, null);
    assert.equal(observed.phone, null, `the late registration re-attached the signed-out phone (answered ${answer.status})`);
    assert.ok(observed.lateStatus >= 400, "a registration whose session ended does not answer success");
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked", "no live display credential for a signed-out phone");
    assert.equal(observed.otherPhone, user);
  });
});

raceCase("a registration that read the row before the detach and writes after it leaves the phone detached", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered;
  const read = holdGateway({ method: "GET", query: `installation_id=eq.${installationId}`, phase: "response" });
  parked.release();
  await read.entered; // the registration has read the row: attached, same token
  const out = await phone.logout();
  read.release();
  const answer = await late;
  await quiesce();
  const observed = { logout: out.status, lateStatus: answer.status, lateCode: answer.body?.code ?? null, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("read_before_detach_write_after", "register reads -> logout completes -> register writes", observed, () => {
    assert.equal(observed.phone, null);
    assert.ok(observed.lateStatus >= 400, `a registration that lost its binding mid-flight does not answer success (got ${answer.status})`);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("an attach in flight across a logout (installation unattached at the start) does not survive it", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  assert.equal((await phone.logout()).status, 200);
  await quiesce();
  await phone.login(user); // a new session; this phone has not registered in it yet
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered;
  const out = await phone.logout();
  parked.release();
  const answer = await late;
  await quiesce();
  const observed = { logout: out.status, lateStatus: answer.status, lateCode: answer.body?.code ?? null, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("attach_in_flight_unattached_start", "login -> register loads session -> logout (no carrier yet) -> register attaches", observed, () => {
    assert.equal(observed.phone, null, `the attach landed after the logout and stayed (answered ${answer.status})`);
    assert.ok(observed.lateStatus >= 400);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("an attach whose write and session check both land before the logout's session delete is still detached by the logout", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  assert.equal((await phone.logout()).status, 200);
  await quiesce();
  await phone.login(user);
  const sid = phone.sessionId();
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered;
  const deleteHeld = gate();
  storeHolds.set(sid, deleteHeld);
  const logout = phone.logout();
  await deleteHeld.entered; // the logout is about to delete the session row
  parked.release();
  const answer = await late; // attached, and its session was still there when it looked
  const midway = (await row(installationId)).user_id;
  deleteHeld.release();
  const out = await logout;
  await quiesce();
  const observed = { lateStatus: answer.status, midway, logout: out.status, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("attach_and_check_before_session_delete", "logout reaches DELETE (held) -> register attaches + checks -> DELETE -> logout detaches", observed, () => {
    assert.equal(observed.lateStatus, 201, "the session was live when the registration wrote and looked");
    assert.equal(observed.phone, null, "the logout must find the binding its own session wrote");
    assert.deepEqual(observed.lateCredential, { status: 401, code: "credential_revoked" }, "and that binding's credential dies with it");
  });
});

raceCase("a write landing between the logout's session delete and its detach is detached", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered;
  const detachRead = holdGateway({ method: "GET", query: `installation_id=eq.${installationId}`, phase: "request" });
  const logout = phone.logout();
  await detachRead.entered; // the logout's own detach is about to read the row
  parked.release();
  const answer = await late; // the registration renews the binding now
  detachRead.release();
  const out = await logout;
  await quiesce();
  const observed = { logout: out.status, lateStatus: answer.status, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("write_between_delete_and_detach", "logout starts -> register renews -> logout detaches", observed, () => {
    assert.equal(observed.phone, null);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked", "a credential issued in that window dies with the binding");
  });
});

raceCase("the logout answers only after its detach has run", async () => {
  const user = await account();
  const { phone, installationId } = await signedInPhones(user);
  // Before the 8B follow-up the detach was a write through PostgREST after the
  // delete (held here); since, the store detaches in the delete's own
  // transaction and the follow-up write finds nothing left to do. Either way:
  // when the logout answers, the phone is already detached.
  const detachWrite = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: '"user_id":null', phase: "request" });
  const logout = phone.logout();
  const state = settledFlag(logout);
  const reached = await Promise.race([detachWrite.entered.then(() => "held"), logout.then(() => "answered")]);
  let answeredBeforeDetach = false, attachedWhenAnswered = null;
  if (reached === "held") {
    await sleep(400);
    answeredBeforeDetach = state.settled;
    attachedWhenAnswered = answeredBeforeDetach ? (await row(installationId)).user_id : null;
    detachWrite.release();
  } else {
    attachedWhenAnswered = (await row(installationId)).user_id;
  }
  const out = await logout;
  await quiesce();
  const observed = { detachedBy: reached === "held" ? "follow-up write" : "the delete's transaction", answeredBeforeDetach, attachedWhenAnswered, logout: out.status, phone: (await row(installationId)).user_id };
  verify("logout_awaits_detach", "logout -> detach write held 400 ms (if the follow-up write is the detach)", observed, () => {
    assert.equal(answeredBeforeDetach, false, "the logout answered success while the phone was still attached");
    assert.equal(observed.attachedWhenAnswered, null, "attached when the logout answered");
    assert.equal(observed.logout, 200);
    assert.equal(observed.phone, null);
  });
});

raceCase("a logout whose detach stalls still answers within its bound, and the detach completes afterwards", async () => {
  const user = await account();
  const { phone, installationId } = await signedInPhones(user);
  const detachWrite = holdGateway({ method: "PATCH", query: `installation_id=eq.${installationId}`, body: '"user_id":null', phase: "request" });
  const started = Date.now();
  const out = await phone.logout(); // the detach is still held
  const answeredAfterMs = Date.now() - started;
  const attachedWhenAnswered = (await row(installationId)).user_id;
  detachWrite.release();
  await quiesce();
  const observed = { logout: out.status, answeredAfterMs: Math.round(answeredAfterMs / 100) * 100, attachedWhenAnswered, phone: (await row(installationId)).user_id };
  verify("logout_detach_bound", "logout -> detach write held past the bound", observed, () => {
    assert.equal(observed.logout, 200, "signing out never fails because a push detach is slow");
    assert.ok(answeredAfterMs < 10_000, "the wait is bounded");
    assert.equal(observed.phone, null, "the detach still lands");
  });
});

raceCase("ending a session from another device while that session's registration is in flight", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  const browser = device("browser");
  await browser.login(user);
  const parked = holdNextAuth();
  const late = phone.register({ token, installationId });
  await parked.entered;
  const revoked = await browser.send("DELETE", `/rora/main/account/sessions/${encodeURIComponent(phone.sessionRef())}`);
  await quiesce();
  const afterRevoke = (await row(installationId)).user_id;
  parked.release();
  const answer = await late;
  await quiesce();
  const observed = { revoke: revoked.status, afterRevoke, lateStatus: answer.status, lateCode: answer.body?.code ?? null, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("revoke_session_in_flight", "register loads session -> session ended elsewhere -> register reads and writes", observed, () => {
    assert.equal(observed.revoke, 200);
    assert.equal(observed.afterRevoke, null);
    assert.equal(observed.phone, null, `the revoked session's registration re-attached the phone (answered ${answer.status})`);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("a stale logout does not detach the same phone's new sign-in", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  const detachRead = holdGateway({ method: "GET", query: `installation_id=eq.${installationId}`, phase: "request" });
  const logout = phone.logout();
  await detachRead.entered; // the old session's detach has not run yet
  await phone.login(user); // signed in again on the same phone
  const again = await phone.register({ token, installationId });
  const newRef = phone.sessionRef();
  detachRead.release();
  const out = await logout;
  await quiesce();
  const final = await row(installationId);
  const observed = { logout: out.status, reRegister: again.status, phone: final.user_id, boundToNewSession: final.session_ref === newRef, newCredential: await bindingAnswer(credentialOf(again)) };
  verify("stale_logout_vs_relogin", "logout (detach held) -> login again -> register -> old detach runs", observed, () => {
    // 200: re-labelled (the old session's detach had not run yet); 201:
    // re-attached (since the 8B follow-up the old session's phone is detached
    // with the session delete itself). What matters is the final binding.
    assert.ok([200, 201].includes(observed.reRegister), `re-registration answered ${observed.reRegister}`);
    assert.equal(observed.phone, user, "the old session's logout detached the new sign-in's binding");
    assert.equal(observed.boundToNewSession, true);
    assert.deepEqual(observed.newCredential, { status: 200, code: null }, "the new sign-in's credential stays valid");
  });
});

raceCase("a new account on the same phone: no stale write of the old account moves the binding back", async () => {
  const userA = await account();
  const userB = await account();
  const { phone, token, installationId } = await signedInPhones(userA);
  const parked = holdNextAuth();
  const staleA = phone.clone("stale A request").register({ token, installationId }); // A's session, parked
  await parked.entered;
  const out = await phone.logout();
  await quiesce();
  await phone.login(userB);
  const asB = await phone.register({ token, installationId });
  parked.release();
  const lateA = await staleA;
  await quiesce();
  const final = await row(installationId);
  const { rows: aRows } = await q("select count(*)::int n from push_installations where user_id = $1 and token_hash = (select token_hash from push_installations where installation_id = $2)", [userA, installationId]);
  const observed = { logout: out.status, asB: asB.status, lateA: lateA.status, phone: final.user_id, rowsForAWithThisToken: aRows[0].n, bCredential: await bindingAnswer(credentialOf(asB)) };
  verify("account_switch", "A registers (parked) -> A logs out -> B signs in and registers -> A's stale registration", observed, () => {
    assert.equal(observed.asB, 201);
    assert.equal(observed.phone, userB, "the binding must stay with the account now signed in");
    assert.equal(observed.rowsForAWithThisToken, 0, "no row binds the old account to this phone's token");
    assert.equal(observed.lateA, 401, "the old account's request finds its session gone before it writes");
    assert.deepEqual(observed.bCredential, { status: 200, code: null });
  });
});

raceCase("a registration that starts after the logout finished is refused", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  assert.equal((await phone.logout()).status, 200);
  const answer = await phone.register({ token, installationId });
  await quiesce();
  const observed = { status: answer.status, phone: (await row(installationId)).user_id };
  verify("after_logout", "logout -> register", observed, () => {
    assert.equal(observed.status, 401);
    assert.equal(observed.phone, null);
  });
});

// ─── Bindings retained across a session end (independent review of 86c7f502) ──
// After an ordinary session end (or a sign-in that regenerates the session),
// the binding stays attached under the ended session's label (r5 keeps
// enrollment). The next session's first registration re-labels it. These
// cases race that first registration, and stale requests of an ended session.

raceCase("E: a new session's first registration racing that session's logout leaves the phone detached", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  await phone.login(user); // S1 ends without a push detach; the binding stays, naming S1
  await quiesce();
  const before = await row(installationId);
  const parked = holdNextAuth();
  const late = phone.clone("S2 registration").register({ token, installationId });
  await parked.entered;
  const out = await phone.logout(); // S2 signs out; nothing yet names S2
  await quiesce();
  parked.release();
  const answer = await late;
  await quiesce();
  const final = await row(installationId);
  const observed = { before: before.user_id, logout: out.status, lateStatus: answer.status, phone: final.user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("E_first_registration_vs_logout", "S1 ends (binding kept) -> S2 registers (parked) -> S2 logs out -> S2's registration", observed, () => {
    assert.equal(observed.before, user);
    assert.equal(observed.phone, null, `the signed-out phone is still attached (late answered ${answer.status})`);
    assert.ok(observed.lateStatus >= 400);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("E': the same, with the registration's read before the logout and its write after", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  await phone.login(user);
  await quiesce();
  const parked = holdNextAuth();
  const late = phone.clone("S2 registration").register({ token, installationId });
  await parked.entered;
  const read = holdGateway({ method: "GET", query: `installation_id=eq.${installationId}`, phase: "response" });
  parked.release();
  await read.entered;
  const out = await phone.logout();
  read.release();
  const answer = await late;
  await quiesce();
  const observed = { logout: out.status, lateStatus: answer.status, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("E2_read_before_logout_write_after", "S2 registration reads -> S2 logs out -> S2 registration writes", observed, () => {
    assert.equal(observed.phone, null, `the signed-out phone is still attached (late answered ${answer.status})`);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("F: a stale request of an ended session cannot re-label the new sign-in's binding away from it", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  const parked = holdNextAuth();
  const stalePhone = phone.clone("stale S1 request");
  const stale = stalePhone.register({ token, installationId }); // S1, parked after loading its session
  await parked.entered;
  const out1 = await phone.logout(); // S1 out: detached
  await quiesce();
  await phone.login(user); // S2
  const again = await phone.register({ token, installationId });
  const s2Ref = phone.sessionRef();
  parked.release();
  const staleAnswer = await stale;
  await quiesce();
  const mid = await row(installationId);
  const out2 = await phone.logout(); // S2 out
  await quiesce();
  const final = await row(installationId);
  const observed = { out1: out1.status, again: again.status, staleStatus: staleAnswer.status, stillAttachedForS2: mid.user_id === user,
    midNamesS2: mid.session_ref === s2Ref, out2: out2.status, phone: final.user_id };
  verify("F_stale_relabel", "S1 registration parked -> S1 logout -> S2 signs in and registers -> S1 registration -> S2 logout", observed, () => {
    assert.equal(observed.again, 201);
    assert.equal(observed.staleStatus, 401);
    assert.equal(observed.stillAttachedForS2, true, "the stale request must not take the new sign-in's binding");
    assert.equal(observed.midNamesS2, true, "and must not re-label it");
    assert.equal(observed.phone, null, "the new session's logout then finds and detaches it");
  });
});

raceCase("R: ending a session from another device while its first registration is in flight", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  await phone.login(user); // S1 ends without a push detach
  await quiesce();
  const browser = device("browser");
  await browser.login(user);
  const parked = holdNextAuth();
  const late = phone.clone("S2 registration").register({ token, installationId });
  await parked.entered;
  const revoked = await browser.send("DELETE", `/rora/main/account/sessions/${encodeURIComponent(phone.sessionRef())}`);
  await quiesce();
  parked.release();
  const answer = await late;
  await quiesce();
  const observed = { revoke: revoked.status, lateStatus: answer.status, phone: (await row(installationId)).user_id, lateCredential: await bindingAnswer(credentialOf(answer)) };
  verify("R_revoke_vs_first_registration", "S1 ends -> S2 registers (parked) -> S2 ended elsewhere -> S2 registration", observed, () => {
    assert.equal(observed.revoke, 200);
    assert.equal(observed.phone, null, `the revoked phone is still attached (late answered ${answer.status})`);
    assert.ok(!observed.lateCredential || observed.lateCredential.code === "credential_revoked");
  });
});

raceCase("N: a binding that names no session (written before session_ref existed) is still detached by its logout", async () => {
  const user = await account();
  const { phone, installationId } = await signedInPhones(user);
  await q("update push_installations set session_ref = null where installation_id = $1", [installationId]);
  const out = await phone.logout();
  await quiesce();
  const observed = { logout: out.status, phone: (await row(installationId)).user_id };
  verify("N_unlabelled_binding", "label cleared -> logout", observed, () => {
    assert.equal(observed.logout, 200);
    assert.equal(observed.phone, null);
  });
});

raceCase("the binding names its session before the registration looks again (same statement as the write)", async () => {
  const user = await account();
  const { phone, token, installationId } = await signedInPhones(user);
  await phone.logout();
  await quiesce();
  await phone.login(user); // a session that has not registered: the attach looks before and after
  const sid = phone.sessionId();
  const reads = countStoreReads(sid);
  const lookAfter = gate();
  storeGetHolds.set(sid, { nth: reads + 3, gate: lookAfter }); // load, look before, look after
  const pending = phone.register({ token, installationId });
  await lookAfter.entered;
  const atLook = await row(installationId);
  lookAfter.release();
  const answer = await pending;
  await quiesce();
  const observed = { attachedAtLook: atLook.user_id === user, namesSessionAtLook: atLook.session_ref === phone.sessionRef(), status: answer.status };
  verify("label_before_look_after", "attach -> (look after held) -> read the row", observed, () => {
    assert.equal(observed.attachedAtLook, true);
    assert.equal(observed.namesSessionAtLook, true, "a logout searching by label at this moment must find it");
    assert.equal(observed.status, 201);
  });
});

raceCase("a logout whose session delete keeps failing says so (503), detaches nothing, and a retry completes it", async () => {
  const user = await account();
  const { phone, installationId } = await signedInPhones(user);
  storeDeleteFailures.set(phone.sessionId(), 2); // the delete and its one retry
  const failed = await phone.logout();
  await quiesce();
  const afterFailure = { status: failed.status, code: failed.body?.code ?? null, phone: (await row(installationId)).user_id, sessions: await liveSessions(user) };
  const retried = await phone.logout();
  await quiesce();
  const observed = { afterFailure, retry: retried.status, phone: (await row(installationId)).user_id };
  verify("logout_delete_failure", "logout (delete fails twice) -> logout again", observed, () => {
    assert.deepEqual(afterFailure, { status: 503, code: "logout_incomplete", phone: user, sessions: 2 });
    assert.equal(observed.retry, 200);
    assert.equal(observed.phone, null);
  });
});
