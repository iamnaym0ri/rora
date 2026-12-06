#!/usr/bin/env node
// PROTECTED DATA ROLLOUT — one executable sequence, each step refusing to run
// until its prerequisites are true.
//
//   cd backend-logic
//   node --env-file=/abs/.env scripts/protectedRollout.mjs <step> [--candidate=<pushed sha>] [--target=production|rehearsal] [--allow-any-target]
//
//   status                read-only: every check below, nothing changed
//   preflight             before the push: recovery point + tested key, bundle/env/Railway key agreement,
//                         compatible migrations verified, Railway modes staged for dual
//   verify-deploy         after the push: production serves the candidate commit in dual mode
//   backfill              seal sessions, identifiers, birthdays, address copies, messages, previews;
//                         hash leftover invites; repeat until nothing raced or failed
//   seal-precheck         nothing unsealed, a recovery point newer than the backfill, no older build serving
//   apply-sealed          the sealed-phase SQL through the ledger
//   verify-sealed-live    Railway modes sealed, legacy reads off, a restart after the change, candidate serving
//   retire                empty readable copies whose envelopes open to them; verify --phase=sealed
//   post-verify           counts, function privileges, sample decryption, recovery status, health
//   rollback --confirm-rollback
//                         readable copies written back from their envelopes (after the owner sets dual)
//
// `--target=rehearsal` runs the database steps against DATABASE_URL (any host)
// and skips the provider checks (Railway, VPS, public health), which a
// quarantine stack does not have. No secret value is printed: keys are
// compared by keyed fingerprint, Railway variables by name and mode value.

import { execFileSync, spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BL = path.resolve(HERE, "..");
const REPO = path.resolve(BL, "..");
const args = Object.fromEntries(process.argv.slice(3).map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; }));
const step = process.argv[2];
const REHEARSAL = args.target === "rehearsal";
const PROJECT = "694d97d3-76cc-4fac-a1e0-1c376221b722";
const ENVIRONMENT = "85b92c97-449a-42ec-9919-0be2d81e43b8";
const RORA_SERVICE = "6c69ae7e-7a42-40a1-9cf7-45936d7e298c";
const API = "https://api.rorasocial.com";
const BUNDLE = path.join(process.env.HOME || "", ".config/rora/recovery");
const KEY_NAMES = ["RORA_DATA_KEY_ACTIVE", "RORA_INDEX_KEY_ACTIVE", "RORA_VERIFIER_KEY_ACTIVE"];

const results = [];
function record(label, ok, detail = undefined) {
  results.push({ label, ok: Boolean(ok), ...(detail === undefined ? {} : { detail }) });
  console.log(`${ok ? "✓" : "✗"} ${label}${detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  return Boolean(ok);
}
const fingerprint = (value) => createHmac("sha256", "rora-rollout-key-fingerprint").update(String(value || "")).digest("hex").slice(0, 12);

// ─── Providers ───────────────────────────────────────────────────────────────

async function railway(query, variables) {
  const cfg = JSON.parse(readFileSync(path.join(process.env.HOME, ".railway/config.json"), "utf8"));
  const r = await fetch("https://backboard.railway.com/graphql/v2", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${cfg.user?.accessToken}` }, body: JSON.stringify({ query, variables }), signal: AbortSignal.timeout(30_000) });
  const j = await r.json();
  if (j.errors) throw Object.assign(new Error("railway_query_failed"), { code: /Not Authorized/.test(JSON.stringify(j.errors)) ? "railway_session_expired_run_railway_whoami" : "railway_query_failed" });
  return j.data;
}

// A service runs the backend when it builds with the backend Dockerfile or
// watches the backend/shared sources; a repository-root service with no watch
// paths counts too. A service rooted elsewhere never loads this code: in this
// project the weekly `builder` (/aestheticBuilder) and the sleeping embedding
// worker (/embed-worker), neither of which reads or writes an address,
// birthday, session or message (checked in their sources, 2026-09-14). They
// keep their own commits, so they are listed, not required to match.
function runsBackendCode(instance) {
  if (instance.dockerfilePath === "infra/legal-release/backend.Dockerfile") return true;
  const watches = instance.watchPatterns || [];
  if (watches.some((pattern) => /^\/?(backend-logic|shared)(\/|$)/.test(pattern))) return true;
  const root = String(instance.rootDirectory || "/").replace(/\/+$/, "") || "/";
  return root === "/" && watches.length === 0;
}

async function railwayState() {
  const vars = (await railway(`query($p:String!,$e:String!,$s:String!){ variables(projectId:$p, environmentId:$e, serviceId:$s) }`, { p: PROJECT, e: ENVIRONMENT, s: RORA_SERVICE })).variables || {};
  const deployments = (await railway(`query($s:String!,$e:String!){ deployments(first:5, input:{serviceId:$s, environmentId:$e}) { edges { node { status createdAt meta } } } }`, { s: RORA_SERVICE, e: ENVIRONMENT })).deployments.edges.map((e) => e.node);
  const services = (await railway(`query($id:String!){ project(id:$id){ services { edges { node { id name serviceInstances { edges { node { environmentId rootDirectory dockerfilePath watchPatterns source { repo } latestDeployment { status createdAt meta } } } } } } } } }`, { id: PROJECT })).project.services.edges.map((e) => e.node);
  const modes = Object.fromEntries(["RORA_PROTECTED_FIELDS", "RORA_PROTECTED_CONVERSATIONS", "RORA_SESSION_LEGACY_READS", "RORA_INVITE_LEGACY_LOOKUP"].map((k) => [k, vars[k] ?? null]));
  const keys = Object.fromEntries(KEY_NAMES.map((k) => [k, vars[k] ?? null]));
  const material = {};
  for (const family of ["DATA", "INDEX", "VERIFIER"]) {
    const active = vars[`RORA_${family}_KEY_ACTIVE`];
    material[family] = active ? fingerprint(vars[`RORA_${family}_KEY_${String(active).toUpperCase()}`]) : null;
  }
  const repoServices = services.map((s) => ({ name: s.name, instance: s.serviceInstances.edges.map((e) => e.node).find((i) => i.environmentId === ENVIRONMENT) }))
    .filter((s) => s.instance?.source?.repo)
    .map((s) => ({ name: s.name, runsBackend: runsBackendCode(s.instance), root: s.instance.rootDirectory || "/", status: s.instance.latestDeployment?.status || null, commit: s.instance.latestDeployment?.meta?.commitHash || null, at: s.instance.latestDeployment?.createdAt || null }));
  return { modes, keys, material, sessionRole: Boolean(vars.SESSION_DATABASE_URL), deployments, repoServices };
}

// The pushed commit. `--candidate=<full sha>` pins it, so a later local commit
// (notes, receipts) cannot make the checks compare against the wrong build.
function candidateCommit() {
  if (typeof args.candidate === "string") {
    if (!/^[0-9a-f]{40}$/.test(args.candidate)) throw Object.assign(new Error("candidate_must_be_a_full_sha"), { code: "candidate_must_be_a_full_sha" });
    return args.candidate;
  }
  return execFileSync("git", ["-C", REPO, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
}

async function health() {
  const r = await fetch(`${API}/health`, { signal: AbortSignal.timeout(15_000) });
  const j = await r.json().catch(() => ({}));
  return { status: r.status, sha: j.deployedSha || null, checks: j.checks || {} };
}

function vpsRecoveryStatus() {
  const out = execFileSync("ssh", ["-o", "BatchMode=yes", "-o", "HostName=rora-data-vps.tail3e8e6b.ts.net", "rora-vps", "sudo -n cat /var/lib/rora-recovery/status.json; echo; sudo -n python3 -c \"import json;c=json.load(open('/etc/rora-recovery/config.json'));print(json.dumps({k:c.get(k) for k in ('approved','keyRecoveryTested','destinationMode','keepDaily')}))\""], { encoding: "utf8", timeout: 60_000 });
  const [status, config] = out.trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  return { status, config };
}

// ─── Database ────────────────────────────────────────────────────────────────

async function withDb(fn) {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set (use --env-file)");
  if (!REHEARSAL && args["allow-any-target"] !== true && new URL(url).hostname !== "rora-data-vps.tail3e8e6b.ts.net") throw new Error("unexpected_target");
  const db = new pg.Client({ connectionString: url, application_name: "rora_protected_rollout", statement_timeout: 60_000 });
  await db.connect();
  try { return await fn(db); } finally { await db.end(); }
}

const progressSql = "SELECT protected_fields_progress_v1() AS fields, protected_fields_copies_progress_v1() AS copies, protected_conversations_progress_v1() AS messages, (SELECT count(*) FILTER (WHERE (sess->>'enc') IS NULL)::int FROM session) AS legacy_sessions, (SELECT count(*)::int FROM verse_invites WHERE token IS NOT NULL) AS invite_plaintext";
const MESSAGE_TABLES = ["dm_messages", "verse_chat_messages", "main_messages", "dm_threads", "verse_activity_events"];

function unsealed(p) {
  return {
    accounts: p.fields.rora.total - p.fields.rora.emailSealed,
    birthdays: p.fields.rora.birthdayPlaintext - p.fields.rora.birthdaySealed > 0 ? p.fields.rora.birthdayPlaintext - p.fields.rora.birthdaySealed : 0,
    pending: p.fields.pending_signups.total - p.fields.pending_signups.sealed,
    codes: p.fields.email_verification_codes.total - p.fields.email_verification_codes.indexed,
    waitlist: p.fields.waitlist_signups.total - p.fields.waitlist_signups.sealed,
    reservations: p.copies.username_reservations.total - p.copies.username_reservations.sealed,
    messages: Object.fromEntries(MESSAGE_TABLES.map((t) => [t, p.messages[t].unsealedText])),
    legacySessions: p.legacy_sessions,
    invitePlaintext: p.invite_plaintext,
  };
}
const allZero = (u) => Object.values(u).every((v) => (typeof v === "object" ? Object.values(v).every((x) => x === 0) : v === 0));

function runScript(file, scriptArgs, env = {}) {
  // Run from the scripts directory so no `.env` is picked up implicitly; the
  // caller's --env-file values are already in this process's environment.
  const r = spawnSync(process.execPath, [path.join(HERE, file), ...scriptArgs, ...(REHEARSAL || args["allow-any-target"] === true ? (file === "protectedDataMigrations.mjs" ? ["--allow-any-target"] : []) : [])], { cwd: HERE, env: { ...process.env, ...env }, encoding: "utf8", maxBuffer: 64 << 20, timeout: 3_600_000 });
  const lines = (r.stdout || "").split("\n").filter((l) => l.startsWith("{"));
  const rows = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  return { status: r.status, rows, marks: (r.stdout || "").split("\n").filter((l) => /^[✓✗]/.test(l)), stderr: (r.stderr || "").slice(-400) };
}

const keyIds = () => ({ data: process.env.RORA_DATA_KEY_ACTIVE, index: process.env.RORA_INDEX_KEY_ACTIVE });

// ─── Steps ───────────────────────────────────────────────────────────────────

async function checkRecovery({ after = null } = {}) {
  const { status, config } = vpsRecoveryStatus();
  record("same-server recovery job approved with a tested recovery key", config.approved === true && config.keyRecoveryTested === true && config.destinationMode === "same_host", config);
  const age = status?.completedAt ? (Date.now() - Date.parse(status.completedAt)) / 3_600_000 : Infinity;
  // The job writes state "succeeded" with completedAt; a failed run writes "failed" with failedAt.
  record("the latest recovery point completed within 26 hours", status?.state === "succeeded" && age < 26, { state: status?.state, hoursAgo: Math.round(age * 10) / 10, point: status?.point || null });
  if (after) record("a recovery point completed after the backfill finished", Date.parse(status?.completedAt || 0) > Date.parse(after), { completedAt: status?.completedAt, backfillFinishedAt: after });
  // The job applies keepDaily on every run and opens a review for a failed run, a missing daily point,
  // or a last usable point kept past the window (infra/vps/recovery-backup.py).
  record("the recovery job applied its retention and has no open review", Boolean(status?.retention?.points) && status?.review?.required === false, { retention: status?.retention || null, review: status?.review || null });
}

function checkBundle() {
  const present = ["recipient.key", "recipient.crt", "app-keys.env"].every((f) => existsSync(path.join(BUNDLE, f)));
  record("the private recovery bundle is present on this workstation", present);
  if (!present) return null;
  const bundle = Object.fromEntries(readFileSync(path.join(BUNDLE, "app-keys.env"), "utf8").split("\n").filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim()]));
  const prints = (source) => Object.fromEntries(["DATA", "INDEX", "VERIFIER"].map((f) => [f, source[`RORA_${f}_KEY_ACTIVE`] ? fingerprint(source[`RORA_${f}_KEY_${String(source[`RORA_${f}_KEY_ACTIVE`]).toUpperCase()}`]) : null]));
  const bundlePrints = prints(bundle); const envPrints = prints(process.env);
  record("the bundle's application keys match this environment's keys (by fingerprint)", JSON.stringify(bundlePrints) === JSON.stringify(envPrints));
  return bundlePrints;
}

async function checkRailway({ expectModes, expectCandidate = false, bundlePrints = null }) {
  const state = await railwayState();
  if (bundlePrints) record("Railway's application keys match the recovery bundle (by fingerprint)", JSON.stringify(state.material) === JSON.stringify(bundlePrints));
  record("the narrow session database role is configured on Railway", state.sessionRole);
  const modesOk = Object.entries(expectModes).every(([k, v]) => String(state.modes[k] ?? (k.includes("LEGACY") ? "true" : "off")).toLowerCase() === v);
  record(`Railway modes are ${JSON.stringify(expectModes)}`, modesOk, state.modes);
  if (expectCandidate) {
    const candidate = candidateCommit();
    const h = await health();
    record("production /health serves the candidate commit", h.status === 200 && h.sha === candidate, { status: h.status, serving: h.sha?.slice(0, 12), candidate: candidate.slice(0, 12) });
    const stale = state.repoServices.filter((s) => s.runsBackend && s.commit && s.commit !== candidate && ["SUCCESS", "DEPLOYING", "BUILDING"].includes(s.status));
    record("no service that runs the backend code still runs an older build", stale.length === 0, stale.map((s) => ({ name: s.name, commit: s.commit?.slice(0, 8), status: s.status })));
    const separate = state.repoServices.filter((s) => !s.runsBackend);
    if (separate.length) record("services built from another directory (informational)", true, separate.map((s) => ({ name: s.name, root: s.root, commit: s.commit?.slice(0, 8), status: s.status })));
    const active = state.deployments.filter((d) => ["SUCCESS", "DEPLOYING"].includes(d.status));
    record("exactly one active backend deployment", active.length === 1 && active[0].meta?.commitHash === candidate, active.map((d) => ({ status: d.status, commit: d.meta?.commitHash?.slice(0, 8) })));
  }
  return state;
}

async function stepBackfill() {
  if (!REHEARSAL) { const bundlePrints = checkBundle(); await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual" }, expectCandidate: true, bundlePrints }); if (results.some((r) => !r.ok)) return; }
  const ids = keyIds();
  for (let pass = 1; pass <= 5; pass += 1) {
    const sessions = runScript("protectedSessionsBackfill.mjs", ["run", `--confirm-deployment-key=${ids.data}`], { SESSION_DATABASE_URL: process.env.DATABASE_URL });
    const fields = runScript("protectedFieldsBackfill.mjs", ["run", `--confirm-deployment-keys=${ids.data}/${ids.index}`], { RORA_PROTECTED_FIELDS: "dual" });
    const messages = runScript("protectedConversationsBackfill.mjs", ["run", `--confirm-deployment-key=${ids.data}`]);
    const troubled = [...fields.rows, ...messages.rows].filter((r) => (r.table || r.retirement) && (r.raced > 0 || r.failed > 0));
    record(`backfill pass ${pass}`, sessions.status === 0 && fields.status !== 1 && messages.status !== 1, { raced: troubled.reduce((n, r) => n + (r.raced || 0), 0), failed: troubled.reduce((n, r) => n + (r.failed || 0), 0) });
    if (!troubled.length && fields.status === 0 && messages.status === 0) break;
  }
  await withDb(async (db) => {
    const { rowCount } = await db.query("UPDATE verse_invites SET token_hash = rtrim(translate(encode(extensions.digest('rora-protected-data/v1|verse_invite|' || token, 'sha256'), 'base64'), '+/', '-_'), '='), token_tail = right(token, 6), token = NULL WHERE token IS NOT NULL AND token_hash IS NULL");
    record("invites minted by the older build are hashed", true, { hashed: rowCount });
    const u = unsealed((await db.query(progressSql)).rows[0]);
    record("nothing remains unsealed", allZero(u), u);
  });
  console.log(JSON.stringify({ backfillFinishedAt: new Date().toISOString() }));
}

async function stepSealPrecheck() {
  await withDb(async (db) => { const u = unsealed((await db.query(progressSql)).rows[0]); record("nothing remains unsealed", allZero(u), u); });
  if (!REHEARSAL) {
    if (!args["backfill-finished-at"]) record("--backfill-finished-at=<ISO time printed by the backfill step> supplied", false);
    await checkRecovery({ after: args["backfill-finished-at"] || null });
    await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual" }, expectCandidate: true });
  }
}

async function stepApplySealed() {
  await stepSealPrecheck();
  if (results.some((r) => !r.ok)) return;
  const applied = runScript("protectedDataMigrations.mjs", ["apply", "--phase=sealed"]);
  record("sealed-phase SQL applied through the ledger", applied.status === 0, applied.rows.map((r) => r.id || r.status).filter(Boolean));
  const verified = runScript("protectedDataMigrations.mjs", ["verify"]);
  record(`compatible checks still pass (${verified.marks.filter((m) => m.startsWith("✓")).length}/${verified.marks.length})`, verified.status === 0, verified.marks.filter((m) => m.startsWith("✗")));
}

async function stepVerifySealedLive() {
  const state = await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "sealed", RORA_PROTECTED_CONVERSATIONS: "sealed", RORA_SESSION_LEGACY_READS: "false", RORA_INVITE_LEGACY_LOOKUP: "false" }, expectCandidate: true });
  const latest = state.deployments.find((d) => d.status === "SUCCESS");
  if (args["modes-changed-at"]) record("the serving deployment started after the mode change", latest && Date.parse(latest.createdAt) > Date.parse(args["modes-changed-at"]), { deployedAt: latest?.createdAt, modesChangedAt: args["modes-changed-at"] });
  else record("--modes-changed-at=<ISO time the owner saved the sealed modes> supplied", false);
}

async function stepRetire() {
  if (!REHEARSAL) { await stepVerifySealedLive(); if (results.some((r) => !r.ok)) return; }
  const ids = keyIds();
  const fields = runScript("protectedFieldsBackfill.mjs", ["retire", `--confirm-deployment-keys=${ids.data}/${ids.index}`, "--confirm-sealed-reads-live"], { RORA_PROTECTED_FIELDS: "sealed" });
  const messages = runScript("protectedConversationsBackfill.mjs", ["retire", `--confirm-deployment-key=${ids.data}`, "--confirm-sealed-reads-live"], { RORA_PROTECTED_CONVERSATIONS: "sealed" });
  const summary = (rows) => rows.filter((r) => r.retirement).map((r) => ({ t: r.retirement, retired: r.retired, raced: r.raced, refused: r.refused, failed: r.failed, reasons: r.reasons }));
  record("readable identifiers, birthdays and address copies retired", fields.status === 0, summary(fields.rows));
  record("readable message bodies and previews retired", messages.status === 0, summary(messages.rows));
  const verified = runScript("protectedDataMigrations.mjs", ["verify", "--phase=sealed"]);
  record(`sealed verification (${verified.marks.filter((m) => m.startsWith("✓")).length}/${verified.marks.length})`, verified.status === 0, verified.marks.filter((m) => m.startsWith("✗")));
}

async function stepPostVerify() {
  await withDb(async (db) => {
    const p = (await db.query(progressSql)).rows[0];
    const readable = { accounts: p.fields.rora.emailPlaintext, birthdays: p.fields.rora.birthdayPlaintext, codes: p.copies.email_verification_codes.plaintext, oauth: p.copies.oauth_identities.plaintext, reservations: p.copies.username_reservations.plaintext, settingsSnapshots: p.copies.rora_main_settings.snapshotEmailPresent, messages: Object.fromEntries(MESSAGE_TABLES.map((t) => [t, p.messages[t].readableText])) };
    record("no readable identifier, birthday, address copy, message body or preview remains", allZero(readable), readable);
    const acl = (await db.query("SELECT p.proname, has_function_privilege('anon', p.oid, 'EXECUTE') anon, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname IN ('allocate_main_message_id_v1','protected_conversations_progress_v1','protected_fields_copies_progress_v1','protected_fields_progress_v1','mutate_owned_dm_message_v1','mutate_owned_verse_chat_message_v1','mutate_owned_main_message_v1','apply_channel_hub_message_send','get_channel_hub_attachment_access_target','save_user_v2','review_account_birthday_v2')")).rows;
    record("no new or replaced function is executable by anon or authenticated", acl.length >= 9 && acl.every((r) => !r.anon && !r.auth), acl.filter((r) => r.anon || r.auth).map((r) => r.proname));
    const { openMessage, openActivityRow } = await import("../roraArch/contracts/protectedConversations.js");
    const { openEmail, openBirthday } = await import("../roraArch/contracts/protectedFields.js");
    const sample = { ok: 0, failed: 0 };
    const tryOpen = (fn) => { try { fn(); sample.ok += 1; } catch { sample.failed += 1; } };
    for (const row of (await db.query("SELECT id, email_enc, birth_date_enc FROM rora WHERE email_enc IS NOT NULL ORDER BY random() LIMIT 25")).rows) { tryOpen(() => openEmail({ id: row.id, sealed: row.email_enc })); if (row.birth_date_enc) tryOpen(() => openBirthday({ id: row.id, sealed: row.birth_date_enc })); }
    for (const [table, col] of [["dm_messages", "content_enc"], ["verse_chat_messages", "content_enc"], ["main_messages", "body_enc"], ["dm_threads", "last_message_text_enc"]]) {
      for (const row of (await db.query(`SELECT id, ${col} AS enc FROM ${table} WHERE ${col} IS NOT NULL ORDER BY random() LIMIT 25`)).rows) tryOpen(() => openMessage({ table, id: table === "main_messages" ? Number(row.id) : row.id, sealed: row.enc }));
    }
    for (const row of (await db.query("SELECT * FROM verse_activity_events WHERE payload ? 'messagePreviewEnc' ORDER BY random() LIMIT 25")).rows) tryOpen(() => openActivityRow({ row }));
    record("a random sample of envelopes opens with the deployment keys", sample.failed === 0 && sample.ok > 0, sample);
  });
  if (!REHEARSAL) { await checkRecovery(); const h = await health(); record("production health checks pass", h.status === 200 && Object.values(h.checks).every((v) => v === "healthy"), h.checks); }
}

async function stepRollback() {
  if (args["confirm-rollback"] !== true) { record("--confirm-rollback supplied", false); return; }
  if (!REHEARSAL) await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual", RORA_SESSION_LEGACY_READS: "true", RORA_INVITE_LEGACY_LOOKUP: "true" } });
  if (results.some((r) => !r.ok)) return;
  const ids = keyIds();
  const fields = runScript("protectedFieldsBackfill.mjs", ["restore", `--confirm-deployment-keys=${ids.data}/${ids.index}`, "--confirm-rollback"], { RORA_PROTECTED_FIELDS: "dual" });
  const messages = runScript("protectedConversationsBackfill.mjs", ["restore", `--confirm-deployment-key=${ids.data}`, "--confirm-rollback"]);
  record("readable identifiers, birthdays and address copies restored from envelopes", fields.status === 0, fields.rows.filter((r) => r.restoration).map((r) => ({ t: r.restoration, restored: r.restored, failed: r.failed })));
  record("readable message bodies and previews restored from envelopes", messages.status === 0, messages.rows.filter((r) => r.restoration).map((r) => ({ t: r.restoration, restored: r.restored, failed: r.failed })));
  await withDb(async (db) => {
    const p = (await db.query(progressSql)).rows[0];
    record("every sealed account address is readable again, envelopes kept", p.fields.rora.emailPlaintext === p.fields.rora.total && p.fields.rora.emailSealed === p.fields.rora.total, { total: p.fields.rora.total, readable: p.fields.rora.emailPlaintext, sealed: p.fields.rora.emailSealed });
    record("every sealed message body is readable again", MESSAGE_TABLES.every((t) => p.messages[t].readableText >= p.messages[t].sealed), Object.fromEntries(MESSAGE_TABLES.map((t) => [t, { readable: p.messages[t].readableText, sealed: p.messages[t].sealed }])));
  });
}

async function stepPreflight() {
  await checkRecovery();
  const bundlePrints = checkBundle();
  const verified = runScript("protectedDataMigrations.mjs", ["verify"]);
  record(`compatible migrations verified (${verified.marks.filter((m) => m.startsWith("✓")).length}/${verified.marks.length})`, verified.status === 0, verified.marks.filter((m) => m.startsWith("✗")));
  await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual" }, bundlePrints });
  const dirty = execFileSync("git", ["-C", REPO, "status", "--porcelain", "--", "backend-logic", "shared"], { encoding: "utf8" }).split("\n").filter((l) => l && !l.startsWith("??"));
  record("the candidate's backend and shared sources are committed", dirty.length === 0, dirty.slice(0, 5));
}

async function stepStatus() {
  for (const fn of [stepPreflight]) await fn().catch((e) => record("preflight readable", false, { error: e.code || e.message }));
  await withDb(async (db) => { const u = unsealed((await db.query(progressSql)).rows[0]); record("unsealed rows (informational)", true, u); }).catch((e) => record("progress readable", false, { error: e.code || e.message }));
  if (!REHEARSAL) { const h = await health().catch(() => ({})); record("serving commit (informational)", true, { serving: h.sha?.slice(0, 12), candidate: candidateCommit().slice(0, 12) }); }
}

const STEPS = { status: stepStatus, preflight: stepPreflight, "verify-deploy": async () => { const bundlePrints = checkBundle(); await checkRailway({ expectModes: { RORA_PROTECTED_FIELDS: "dual", RORA_PROTECTED_CONVERSATIONS: "dual" }, expectCandidate: true, bundlePrints }); }, backfill: stepBackfill, "seal-precheck": stepSealPrecheck, "apply-sealed": stepApplySealed, "verify-sealed-live": stepVerifySealedLive, retire: stepRetire, "post-verify": stepPostVerify, rollback: stepRollback };

if (!STEPS[step]) { console.error(`usage: protectedRollout.mjs ${Object.keys(STEPS).join("|")} [--target=rehearsal]`); process.exit(2); }
try {
  await STEPS[step]();
} catch (error) {
  record(`${step} stopped`, false, { error: error.code || String(error.message).slice(0, 200) });
}
const failed = results.filter((r) => !r.ok && !/informational/.test(r.label));
console.log(JSON.stringify({ step, target: REHEARSAL ? "rehearsal" : "production", passed: results.length - failed.length, failed: failed.map((r) => r.label) }));
process.exitCode = failed.length ? 1 : 0;
