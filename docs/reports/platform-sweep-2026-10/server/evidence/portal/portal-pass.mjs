// PLATFORM-SWEEP §1.4 portal pass (read-only views this run). Reads the sweep
// login from ~/.config/rora-sweep/portal.env at use time; prints only status
// codes, counts and booleans. Never prints a credential, code, token, path
// token or row value. Signs its own portal session out at the end.
import fs from "node:fs"; import os from "node:os"; import crypto from "node:crypto"; import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/projects/rora-main-b4/backend-logic/package.json");
const dotenv = require("dotenv");
const env = dotenv.parse(fs.readFileSync(`${os.homedir()}/.config/rora-sweep/portal.env`));
const u = new URL(env.PORTAL_URL);
const m = /^(\/p\/[^/]+)/.exec(u.pathname);
if (!m) { console.log("portal url shape: unexpected (no /p/<token> prefix)"); process.exit(2); }
const base = `${u.origin}${m[1]}`;
function base32(s) { const a = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"; let bits = ""; for (const c of s.replace(/=+$/,"").replace(/\s/g,"").toUpperCase()) { const v = a.indexOf(c); if (v < 0) throw new Error("secret_not_base32"); bits += v.toString(2).padStart(5, "0"); } const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2)); return Buffer.from(out); }
function totp(secretRaw, t = Date.now()) {
  let secret = secretRaw.trim(); if (secret.startsWith("otpauth://")) secret = new URL(secret).searchParams.get("secret") || "";
  const counter = Buffer.alloc(8); counter.writeBigUInt64BE(BigInt(Math.floor(t / 1000 / 30)));
  const h = crypto.createHmac("sha1", base32(secret)).update(counter).digest(); const o = h[h.length - 1] & 15;
  return String(((h.readUInt32BE(o) & 0x7fffffff) % 1e6)).padStart(6, "0");
}
const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
function absorb(res) { for (const c of res.headers.getSetCookie?.() || []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim()); } }
async function call(method, path, body, extra = {}) {
  const headers = { Accept: "application/json", "User-Agent": "rora-sweep-portal-pass/1", ...(jar.size ? { Cookie: cookieHeader() } : {}), ...extra };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  absorb(res); let json = null; try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
const out = {};
const csrf = await call("GET", "/csrf"); out.csrf = csrf.status; const token = csrf.json?.token || "";
const login = await call("POST", "/auth/login", { username: env.PORTAL_USER, password: env.PORTAL_PASSWORD, totpCode: totp(env.PORTAL_TOTP_SECRET) }, { "x-priv-csrf-token": token });
out.login = { status: login.status, tier: login.json?.tier ?? null, error: login.json?.error ?? null };
if (login.status === 200) {
  const me = await call("GET", "/auth/me"); out.me = { status: me.status, tier: me.json?.tier ?? me.json?.account?.tier ?? null };
  const reports = await call("GET", "/reports?status=open&limit=100"); const rows = reports.json?.reports || [];
  const ids = (r) => [r.reporter_id, r.reporterId, r.reporter_user_id, r.context?.reporterUserId].map(Number).filter(Boolean);
  const owners = (r) => [r.subject_owner_id, r.ownerUserId, r.context?.ownerUserId, r.context?.authorUserId, r.target_owner_id].map(Number).filter(Boolean);
  out.reports = { status: reports.status, open: rows.length, childSafetySection: (reports.json?.childSafetyReports || []).length,
    fromTestAccounts: rows.filter((r) => ids(r).some((x) => x === 30 || x === 28)).length,
    onTestAccountContent: rows.filter((r) => owners(r).some((x) => x === 30 || x === 28)).length,
    reporterFieldSeen: rows.some((r) => ids(r).length > 0), ownerFieldSeen: rows.some((r) => owners(r).length > 0),
    rowKeys: rows[0] ? Object.keys(rows[0]).sort() : [] };
  const held = await call("GET", "/held-media?limit=50"); out.heldMedia = { status: held.status, items: (held.json?.items || held.json?.admissions || held.json?.heldMedia || []).length, keys: Object.keys(held.json || {}).sort() };
  const cases = await call("GET", "/safety/cases?limit=50"); out.cases = { status: cases.status, count: cases.json?.count ?? null, reportPendingFlag: (cases.json?.cases || []).some((c) => "reportPending" in c) };
  const appeals = await call("GET", "/appeals?limit=50"); out.appeals = { status: appeals.status, count: (appeals.json?.appeals || []).length };
  const audit = await call("GET", "/audit?limit=20"); const arows = audit.json?.events || audit.json?.entries || audit.json?.audit || [];
  out.audit = { status: audit.status, rows: arows.length, keys: Object.keys(audit.json || {}).sort(), ownLoginSeen: arows.some((e) => String(e.action_type || e.actionType || "").includes("login")) };
  const logout = await call("POST", "/auth/logout", {}, { "x-priv-csrf-token": token }); out.logout = logout.status;
}
console.log(JSON.stringify(out, null, 1));
