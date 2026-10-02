// Phase 8B live proof of D3 on production, as the designated test account mr.test (id 50).
// One synthetic Android installation (a well-formed fake FCM token; nothing is ever delivered
// to it) is registered by a "phone" session; a separate "browser" session of the same account
// signs out (the phone must stay attached); then the phone session signs out (only it detaches,
// reason "logout"). Sessions are minted with scripts/intelligence/e2eSession.mjs and destroyed by
// the sign-outs (dropped again in finally). The detached row is left for the existing push
// retention purge. Prints only sanitized facts: statuses, revisions, cookie NAMES/attributes,
// installation id prefix. Run: node --env-file=<backend .env> liveLogoutScope.mjs
import crypto from "node:crypto";
import { createRequire } from "node:module";
const pg = createRequire("/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/package.json")("pg");
import { mintSession, dropSession } from "/home/iamnaym0ri/projects/rora-p8b-integration/backend-logic/scripts/intelligence/e2eSession.mjs";
const API = "https://api.rorasocial.com";
const USER_ID = 50;
const DB = process.env.DATABASE_URL; const SECRET = process.env.SESSION_SECRET;
if (!DB || !SECRET) throw new Error("env missing");
const out = []; const log = (step, data = {}) => { const row = { at: new Date().toISOString(), step, ...data }; out.push(row); console.log(JSON.stringify(row)); };
const db = new pg.Client({ connectionString: DB, application_name: "rora_p8b_live_logout_scope" }); await db.connect();
const readRow = async (id) => (await db.query(`select user_id, attachment_revision, attached_at is not null as attached, detached_reason, detached_at is not null as detached, platform, environment from public.push_installations where installation_id = $1`, [id])).rows[0] || null;
const cookieHeader = (jar) => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
function absorb(jar, res) {
  const seen = [];
  for (const line of res.headers.getSetCookie()) {
    const [pair, ...attrs] = line.split(";").map((part) => part.trim());
    const at = pair.indexOf("="); const name = pair.slice(0, at); const value = pair.slice(at + 1);
    const lower = attrs.map((a) => a.toLowerCase());
    const cleared = lower.some((a) => a.startsWith("expires=thu, 01 jan 1970")) || value === "";
    if (cleared) jar.delete(name); else jar.set(name, value);
    seen.push({ name, cleared, path: (attrs.find((a) => /^path=/i.test(a)) || "").slice(5) || null, httpOnly: lower.includes("httponly"), secure: lower.includes("secure"), sameSite: (attrs.find((a) => /^samesite=/i.test(a)) || "").slice(9) || null });
  }
  return seen;
}
async function call(jar, method, path, body) {
  const headers = { origin: "https://localhost", cookie: cookieHeader(jar) };
  if (jar.has("XSRF-TOKEN")) headers["x-csrf-token"] = decodeURIComponent(jar.get("XSRF-TOKEN"));
  if (body) headers["content-type"] = "application/json";
  const res = await fetch(`${API}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const cookies = absorb(jar, res);
  let json = null; try { json = await res.json(); } catch { /* no body */ }
  return { status: res.status, json, cookies };
}
async function session() {
  const s = await mintSession({ userId: USER_ID, connectionString: DB, secret: SECRET, ttlMs: 10 * 60 * 1000 });
  const jar = new Map([[s.cookie.split("=")[0], s.cookie.slice(s.cookie.indexOf("=") + 1)]]);
  const csrf = await call(jar, "GET", "/rora/main/csrf");
  return { s, jar, csrfStatus: csrf.status };
}
let phone, browser, installationId;
try {
  phone = await session(); browser = await session();
  log("sessions_minted", { user: USER_ID, phoneCsrf: phone.csrfStatus, browserCsrf: browser.csrfStatus });
  const token = `rora-p8b-synthetic-${crypto.randomBytes(48).toString("hex")}`;
  const reg = await call(phone.jar, "POST", "/rora/main/push/installations", { platform: "android", token });
  installationId = reg.json?.registration?.installationId || null;
  log("phone_registered", { status: reg.status, installation: installationId ? `${installationId.slice(0, 8)}…` : null, setCookies: reg.cookies.filter((c) => c.name !== "connect.sid") });
  if (!installationId) throw new Error(`registration failed: ${reg.status} ${JSON.stringify(reg.json)}`);
  log("row_after_register", await readRow(installationId));
  const webOut = await call(browser.jar, "POST", "/rora/main/logout");
  await new Promise((r) => setTimeout(r, 1500));
  log("browser_signed_out", { status: webOut.status, row: await readRow(installationId) });
  const phoneOut = await call(phone.jar, "POST", "/rora/main/logout");
  await new Promise((r) => setTimeout(r, 1500));
  log("phone_signed_out", { status: phoneOut.status, clearedCookies: phoneOut.cookies.filter((c) => c.cleared).map((c) => c.name), row: await readRow(installationId) });
  const remaining = (await db.query(`select count(*)::int n from public.session where sid = $1 or sid = $2`, [phone.s.sid, browser.s.sid])).rows[0].n;
  log("sessions_remaining_raw_sid_match", { n: remaining });
} finally {
  for (const x of [phone, browser]) if (x) await dropSession({ sid: x.s.sid, connectionString: DB }).catch(() => {});
  await db.end();
  console.log(JSON.stringify({ done: true, steps: out.length }));
}
