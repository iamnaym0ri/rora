// PLATFORM-SWEEP §1.4 / Part 2 §6 B: the portal ACTION pass on the two SWEEP-SOCIAL
// test reports only (reporter and subject owner are the owner's accounts 28 and 30,
// [sweep-test] DMs; checked read-only first in ../catalog/portal-pass-preflight.mjs).
// For each report: triage (report + queue item), one reversible action (soft-hide the
// DM), reverse it (restore), close the report (decide keep = resolved_no_action), then
// read the audit trail. ONE login for the whole pass (the 5-per-15-minute lockout).
// Fail-safe: if a step after the soft-hide fails, the DM is restored before stopping.
// Reads the sweep login from ~/.config/rora-sweep/portal.env at use time; prints only
// status codes, states, report ids, audit action types and booleans. Never prints a
// credential, TOTP code, token, path token or content value. Signs out at the end.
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
let csrfToken = "";
async function call(method, path, body) {
  const headers = { Accept: "application/json", "User-Agent": "rora-sweep-portal-action-pass/1", ...(jar.size ? { Cookie: cookieHeader() } : {}) };
  if (method !== "GET") headers["x-priv-csrf-token"] = csrfToken;
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${base}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  absorb(res); let json = null; try { json = await res.json(); } catch {}
  return { status: res.status, json };
}
const state = (s) => (s ? { visibility: s.visibility_state ?? null, decision: s.decision_state ?? null, reasons: s.reason_codes ?? null } : null);
const auditTypes = (j) => (j?.events || j?.entries || j?.audit || []).map((e) => ({ action: e.action_type || e.actionType || null, at: e.created_at || e.createdAt || null }));

const REPORTS = [
  { id: "7b819c68-2ede-4e19-b566-132a852236f9", subjectId: "336", reporter: 28, owner: 30 },
  { id: "6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73", subjectId: "337", reporter: 30, owner: 28 },
];
const SUBJECT = "main_dm_message";
const out = { startedAt: new Date().toISOString(), reports: [] };

csrfToken = (await call("GET", "/csrf")).json?.token || "";
const login = await call("POST", "/auth/login", { username: env.PORTAL_USER, password: env.PORTAL_PASSWORD, totpCode: totp(env.PORTAL_TOTP_SECRET) });
out.login = { status: login.status, tier: login.json?.tier ?? null, error: login.json?.error ?? null };
if (login.status !== 200) { console.log(JSON.stringify(out, null, 1)); process.exit(1); }
csrfToken = (await call("GET", "/csrf")).json?.token || csrfToken;

try {
  for (const r of REPORTS) {
    const rec = { report: r.id, subject: `${SUBJECT}:${r.subjectId}`, steps: {} };
    out.reports.push(rec);
    // 1. Triage: the report and its subject's queue item.
    const rep = await call("GET", `/reports/${r.id}`);
    const rr = rep.json?.report || {};
    rec.steps.triage = { status: rep.status, reportStatus: rr.status ?? null, subjectType: rr.subject_type ?? null, subjectId: rr.subject_id ?? null, reason: rr.reason_code ?? null };
    if (rep.status !== 200 || rr.subject_type !== SUBJECT || String(rr.subject_id) !== r.subjectId || rr.reason_code !== "spam" || rr.status !== "open") {
      rec.stopped = "triage_mismatch"; break;
    }
    const item = await call("GET", `/queue/item/${SUBJECT}/${r.subjectId}`);
    rec.steps.queueItem = { status: item.status, state: state(item.json?.state || item.json?.subjectState || item.json?.item?.state) };
    // 2. One reversible action: soft-hide the DM.
    const hide = await call("POST", "/actions/soft-hide", { subjectType: SUBJECT, subjectId: r.subjectId, reasonCodes: ["spam"],
      note: "[sweep-test] PLATFORM-SWEEP portal action pass: reversible soft-hide of a test DM" });
    rec.steps.softHide = { status: hide.status, state: state(hide.json?.updated), error: hide.status === 200 ? null : (hide.json?.code || hide.json?.error || null) };
    if (hide.status !== 200) { rec.stopped = "soft_hide_refused"; break; }
    // 3. The appeal path: filed only by the content owner from the app (POST /moderation/appeal);
    //    the portal can only uphold or overturn one. Read the queue for this subject; never file as a user.
    const appeals = await call("GET", "/appeals?limit=50");
    const rows = appeals.json?.appeals || [];
    rec.steps.appealPath = { status: appeals.status, appealsForSubject: rows.filter((a) => a.subject_type === SUBJECT && String(a.subject_id) === r.subjectId).length,
      note: "owner-filed only (POST /moderation/appeal from the app); not filed by the server" };
    // 4. Reverse it: restore.
    const restore = await call("POST", "/actions/restore", { subjectType: SUBJECT, subjectId: r.subjectId, note: "[sweep-test] reversing the sweep soft-hide" });
    rec.steps.restore = { status: restore.status, state: state(restore.json?.updated), error: restore.status === 200 ? null : (restore.json?.code || restore.json?.error || null) };
    if (restore.status !== 200) { rec.stopped = "restore_refused_DM_STILL_HIDDEN"; break; }
    // 5. Close the report (resolved_no_action: a test report, the action reversed).
    const close = await call("POST", `/reports/${r.id}/decide`, { decision: "keep", note: "[sweep-test] SWEEP-SOCIAL test report closed by the sweep; the reversible action was undone" });
    rec.steps.close = { status: close.status, reportStatus: close.json?.report?.status ?? null, resolvedAt: close.json?.report?.resolved_at ?? null,
      resolvedReportIds: close.json?.resolvedReportIds ?? null, error: close.status === 200 ? null : (close.json?.code || close.json?.error || null) };
    if (close.status !== 200) { rec.stopped = "close_refused"; break; }
    // 6. The audit trail for the subject and the report.
    const a1 = await call("GET", `/audit?targetId=${encodeURIComponent(`${SUBJECT}:${r.subjectId}`)}&limit=20`);
    const a2 = await call("GET", `/audit?targetId=${encodeURIComponent(r.id)}&limit=20`);
    rec.steps.audit = { subject: { status: a1.status, events: auditTypes(a1.json) }, report: { status: a2.status, events: auditTypes(a2.json) } };
    const after = await call("GET", `/reports/${r.id}`);
    rec.steps.afterClose = { status: after.status, reportStatus: after.json?.report?.status ?? null };
  }
} finally {
  // Fail-safe: any DM left hidden by this run is restored before signing out.
  for (const rec of out.reports) {
    if (rec.steps.softHide?.status === 200 && rec.steps.restore?.status !== 200) {
      const sid = rec.subject.split(":")[1];
      const again = await call("POST", "/actions/restore", { subjectType: SUBJECT, subjectId: sid, note: "[sweep-test] fail-safe restore" });
      rec.steps.failSafeRestore = { status: again.status, state: state(again.json?.updated) };
    }
  }
  const logout = await call("POST", "/auth/logout", {});
  out.logout = logout.status;
  out.finishedAt = new Date().toISOString();
  fs.writeFileSync(new URL("./portal-action-pass-output.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
  console.log(JSON.stringify(out, null, 1));
}
