// Phase 8B follow-up live checks after the deploy, controlled test account `testing` (78) only.
//
//   1. health: the API runs the expected commit;
//   2. a registration's binding is written, then confirmed (binding_confirmed_at set) and names its session;
//   3. /logout detaches that phone in the session delete's own transaction: detached (reason
//      `logout`) by the time the answer arrives; the signed-out cookie is refused by registration;
//   4. "end this session" from another session detaches only that session's phone (`session_revoked`);
//   5. the dispatcher's settle sweep is running (pg_stat_statements call delta over ~75 s).
//
// Footprint: three minted sessions (two signed out or revoked, one dropped) and two synthetic Android
// installations for 78 with random tokens, left DETACHED (the retention sweep removes retired rows;
// 78 has no conversations, so nothing is dispatched). Prints statuses, booleans and counts only.
//   node --env-file=<backend .env> live-followup-checks.mjs <expectedShaPrefix>
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/scripts/intelligence/e2eSession.mjs";
import { sessionRowKey } from "/home/iamnaym0ri/projects/rora-p8b-r3/backend-logic/roraArch/services/protectedSessionStore.js";
const require = createRequire("/home/iamnaym0ri/projects/rora/backend-logic/package.json");
const pg = require("pg");

const API = "https://api.rorasocial.com", ORIGIN = "https://rorasocial.com", USER = 78;
const DB = process.env.DATABASE_URL, SECRET = process.env.SESSION_SECRET;
const expected = process.argv[2];
const out = (o) => console.log(JSON.stringify({ at: new Date().toISOString(), ...o }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = new pg.Client({ connectionString: DB, application_name: "rora_p8f_live_checks" });
await db.connect();
const ro = async (sql, params) => {
  await db.query("begin transaction read only");
  try { return (await db.query(sql, params)).rows; } finally { await db.query("rollback"); }
};

async function signedIn() {
  const s = await mintSession({ userId: USER, connectionString: DB, secret: SECRET, ttlMs: 15 * 60 * 1000 });
  const { token } = await (await fetch(`${API}/rora/main/csrf`, { headers: { origin: ORIGIN, cookie: s.cookie } })).json();
  const cookie = `${s.cookie}; XSRF-TOKEN=${token}`;
  return {
    sid: s.sid,
    send: (method, path, body) => fetch(`${API}${path}`, { method, headers: { origin: ORIGIN, cookie, "x-csrf-token": token, "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined }),
  };
}
const syntheticToken = () => `p8fprobe:${crypto.randomBytes(120).toString("base64url")}`;
const binding = async (installationId) => (await ro(`select user_id, detached_reason, binding_confirmed_at is not null confirmed, session_ref
  from push_installations where installation_id = $1`, [installationId]))[0] || null;
const settleCalls = async () => Number((await ro(`select coalesce(sum(calls), 0)::bigint n from pg_stat_statements where query ilike '%push_settle_unconfirmed_bindings_v1%'`))[0].n);

const minted = [];
try {
  const health = await (await fetch(`${API}/health`)).json();
  out({ check: "health", status: health.status, deployedSha: String(health.deployedSha || "").slice(0, 12), checks: health.checks });
  if (expected && !String(health.deployedSha || "").startsWith(expected)) { out({ abort: "API not on the expected SHA" }); process.exit(2); }
  const settleBefore = await settleCalls();
  const settleStarted = Date.now();

  // 2 + 3: register, confirm, logout in one transaction.
  const a = await signedIn(); minted.push(a.sid);
  const reg = await a.send("POST", "/rora/main/push/installations", { platform: "android", token: syntheticToken() });
  const regBody = await reg.json().catch(() => ({}));
  const id = regBody?.registration?.installationId;
  const afterRegister = id ? await binding(id) : null;
  out({ check: "registration_confirmed_and_labelled", status: reg.status,
    pass: reg.status === 201 && afterRegister?.user_id === String(USER) && afterRegister?.confirmed === true && afterRegister?.session_ref === sessionRowKey(a.sid) });
  const logout = await a.send("POST", "/rora/main/logout");
  const afterLogout = id ? await binding(id) : null;
  out({ check: "logout_detaches_with_the_delete", status: logout.status, detachedReason: afterLogout?.detached_reason ?? null,
    pass: logout.status === 200 && afterLogout?.user_id === null && afterLogout?.detached_reason === "logout" });
  const late = await a.send("POST", "/rora/main/push/installations", { platform: "android", token: syntheticToken() });
  out({ check: "signed_out_cookie_refused", status: late.status, pass: late.status === 401 });

  // 4: end one session from another.
  const b = await signedIn(); minted.push(b.sid);
  const c = await signedIn(); minted.push(c.sid);
  const regC = await c.send("POST", "/rora/main/push/installations", { platform: "android", token: syntheticToken() });
  const idC = (await regC.json().catch(() => ({})))?.registration?.installationId;
  const revoke = await b.send("DELETE", `/rora/main/account/sessions/${encodeURIComponent(sessionRowKey(c.sid))}`);
  const afterRevoke = idC ? await binding(idC) : null;
  out({ check: "end_this_session_detaches_that_phone", registration: regC.status, status: revoke.status, detachedReason: afterRevoke?.detached_reason ?? null,
    pass: regC.status === 201 && revoke.status === 200 && afterRevoke?.user_id === null && afterRevoke?.detached_reason === "session_revoked" });

  // 5: the settle sweep runs about once a minute in the new dispatcher.
  const wait = Math.max(0, 75_000 - (Date.now() - settleStarted));
  await sleep(wait);
  const settleAfter = await settleCalls();
  out({ check: "settle_sweep_running", callsBefore: settleBefore, callsAfter: settleAfter, pass: settleAfter > settleBefore });
} catch (error) {
  out({ error: String(error?.message || error).slice(0, 200) });
  process.exitCode = 1;
} finally {
  for (const sid of minted) await dropSession({ sid, connectionString: DB }).catch(() => {});
  await db.end().catch(() => {});
}
