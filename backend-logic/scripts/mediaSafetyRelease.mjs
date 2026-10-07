// =====================================================================
// Media safety — release driver for MEDIA_SAFETY_2026-10-06 01..15
// =====================================================================
//
//   node scripts/mediaSafetyRelease.mjs plan                       (default; read-only)
//   node scripts/mediaSafetyRelease.mjs apply    --confirm MEDIA_SAFETY_2026-10-06 [--through 15]
//   node scripts/mediaSafetyRelease.mjs verify                     (read-only, plus rolled-back role reads)
//   node scripts/mediaSafetyRelease.mjs rollback --confirm MEDIA_SAFETY_2026-10-06 [--to 0]
//        [--discard-records] [--allow-enforcement-removal]
//   any mode: [--receipt <file.json>]
//
// The coordinator selects the window and an operator runs this; nothing here
// deploys or touches an environment variable (docs/media-safety/RELEASE-PACKAGE.md).
//
// Each migration file is one transaction (its own BEGIN/COMMIT) and is sent as
// ONE simple query, so it runs on one backend connection through the
// transaction pooler (:6543) with its SET LOCALs intact. A failed file leaves
// nothing behind; the driver stops at the first failure.
//
// `apply` runs only the migrations whose marker is absent, in order, and refuses
// an out-of-order state (a later migration present while an earlier one is not).
// The files are idempotent (each was rehearsed applying twice), so a re-run after
// a stop is safe. `rollback` runs the rollbacks in reverse and refuses BEFORE
// touching anything when records would be discarded (unless --discard-records)
// or when the range removes 04's database enforcement (unless
// --allow-enforcement-removal: set RORA_MEDIA_ADMISSION_MODE=refuse_new first).
// After a change the driver asks PostgREST to reload its schema cache, so the
// API's RPCs see the new functions without a restart.
//
// `verify` checks the live catalog (tables, RLS, grants, functions, triggers,
// role, bucket) and reads every new table and the worker's entry points as the
// backend's runtime role (D-066): over SQL as `service_role` inside a
// transaction that is always rolled back, and, when SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are available, through PostgREST with the backend's
// own service key. No secret is printed.

import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

export const CONFIRM_TOKEN = "MEDIA_SAFETY_2026-10-06";
export const MIGRATIONS = [
  "01_media_admissions", "02_delivery_order", "03_delivery_order_backfill", "04_admission_holds",
  "05_unread_visibility", "06_release_outbox", "07_release", "08_automated_decision", "09_human_decisions",
  "10_operation_cancellation", "11_screening_results", "12_storage_quicktime", "13_child_safety", "14_media_worker_role",
  "15_stage_lifetime",
];
// Owner decisions (AGENTS.md stop-and-ask), recorded in RELEASE-PACKAGE.md §2.
const STARRED = new Set(["03_delivery_order_backfill", "04_admission_holds", "09_human_decisions", "12_storage_quicktime",
  "13_child_safety", "14_media_worker_role", "15_stage_lifetime"]);

const sqlPath = (name, rollback = false) => resolve(__dirname, "sql", `MEDIA_SAFETY_2026-10-06_${name}${rollback ? ".rollback" : ""}.sql`);
const sha256 = (text) => createHash("sha256").update(text).digest("hex");

// One read-only probe per migration: true when its effect is present.
const MESSAGE_TABLES = ["main_messages", "dm_messages", "verse_chat_messages"];
const UNFILLED_SQL = `SELECT
   (SELECT count(*) FROM public.main_messages m WHERE m.visible_at IS NULL AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text))
 + (SELECT count(*) FROM public.dm_messages m WHERE m.visible_at IS NULL AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type='verse_dm_message' AND a.subject_id=m.id::text))
 + (SELECT count(*) FROM public.verse_chat_messages m WHERE m.visible_at IS NULL AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type='verse_chat_message' AND a.subject_id=m.id::text)) AS n`;

const one = async (c, sql, params = []) => (await c.query(sql, params)).rows[0];
const relExists = async (c, name) => Boolean((await one(c, "SELECT to_regclass($1) IS NOT NULL AS ok", [`public.${name}`])).ok);
const fnExists = async (c, name) => Boolean((await one(c, `SELECT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname=$1) AS ok`, [name])).ok);
const columnExists = async (c, table, column) => Boolean((await one(c, `SELECT EXISTS (SELECT 1 FROM information_schema.columns
  WHERE table_schema='public' AND table_name=$1 AND column_name=$2) AS ok`, [table, column])).ok);

export const MARKERS = {
  "01_media_admissions": (c) => relExists(c, "media_admissions"),
  "02_delivery_order": async (c) => {
    for (const t of MESSAGE_TABLES) if (!(await columnExists(c, t, "visible_at"))) return false;
    return true;
  },
  // Data, not catalog: done when no unheld row is left without a delivery time.
  "03_delivery_order_backfill": async (c) => {
    if (!(await relExists(c, "media_admissions")) || !(await MARKERS["02_delivery_order"](c))) return false;
    return Number((await one(c, UNFILLED_SQL)).n) === 0;
  },
  "04_admission_holds": async (c) => Number((await one(c, `SELECT count(*) n FROM pg_trigger WHERE tgname='a_media_admission' AND NOT tgisinternal
    AND tgrelid IN ('public.main_messages'::regclass,'public.dm_messages'::regclass,'public.verse_chat_messages'::regclass)`)).n) === 3,
  "05_unread_visibility": (c) => fnExists(c, "dm_thread_unread_counts_v1"),
  "06_release_outbox": (c) => relExists(c, "media_safety_release_outbox"),
  "07_release": (c) => fnExists(c, "media_safety_release_v1"),
  "08_automated_decision": (c) => fnExists(c, "media_safety_apply_automated_decision_v1"),
  "09_human_decisions": (c) => fnExists(c, "media_safety_human_decision_v1"),
  "10_operation_cancellation": (c) => relExists(c, "client_operation_tombstones"),
  "11_screening_results": (c) => relExists(c, "media_screening_results"),
  // A bucket with no list already accepts every type.
  "12_storage_quicktime": async (c) => {
    const row = await one(c, "SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'");
    return Boolean(row) && (row.allowed_mime_types === null || row.allowed_mime_types.includes("video/quicktime"));
  },
  "13_child_safety": (c) => relExists(c, "child_safety_report_submissions"),
  "14_media_worker_role": async (c) => Boolean((await one(c, "SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='rora_media_worker') AS ok")).ok),
  "15_stage_lifetime": async (c) => Boolean((await one(c, `SELECT coalesce(bool_or(p.prosrc LIKE '%media_admissions%'), false) AS ok
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='claim_expired_media_uploads_v1'`)).ok),
};

export async function readState(c) {
  const state = {};
  for (const name of MIGRATIONS) state[name] = await MARKERS[name](c);
  return state;
}

/** The first migration present after one that is absent, or null when the state is a clean prefix. */
export function outOfOrder(state, through = MIGRATIONS.length) {
  const names = MIGRATIONS.slice(0, through);
  const firstMissing = names.findIndex((n) => !state[n]);
  if (firstMissing < 0) return null;
  // 03 is data: a held-only fill can lag 04+ legitimately only if 02 exists; apply re-runs it.
  const later = names.slice(firstMissing + 1).find((n) => state[n] && n !== "03_delivery_order_backfill");
  return later ? { missing: names[firstMissing], present: later } : null;
}

// Records whose loss a rollback must not decide silently (each rollback file also refuses on its own),
// keyed to the migration whose rollback would discard them.
const RECORD_OWNER = {
  media_admissions: "01_media_admissions", release_outbox_undelivered: "06_release_outbox",
  operation_tombstones: "10_operation_cancellation", screening_pending_operations: "11_screening_results",
  child_safety_report_submissions: "13_child_safety", child_safety_case_provenance: "13_child_safety",
};
async function recordsAt(c) {
  const out = {};
  const count = async (key, table, where = "true") => {
    if (await relExists(c, table)) out[key] = Number((await one(c, `SELECT count(*) n FROM public.${table} WHERE ${where}`)).n);
  };
  await count("media_admissions", "media_admissions");
  await count("release_outbox_undelivered", "media_safety_release_outbox", "done_at IS NULL");
  await count("operation_tombstones", "client_operation_tombstones");
  await count("screening_pending_operations", "media_screening_results", "status = 'pending' AND operation_name IS NOT NULL");
  await count("child_safety_report_submissions", "child_safety_report_submissions");
  if (await columnExists(c, "child_safety_cases", "origin")) {
    await count("child_safety_case_provenance", "child_safety_cases", "origin IS NOT NULL OR resolved_by IS NOT NULL OR acknowledged_by IS NOT NULL");
  }
  if (await relExists(c, "media_admissions")) {
    out.held_open = Number((await one(c, "SELECT count(*) n FROM public.media_admissions WHERE state IN ('checking','awaiting_review')")).n);
  }
  return out;
}

// ── verify manifest ──────────────────────────────────────────────────
const NEW_TABLES = {
  media_admissions: { migration: "01_media_admissions", service: ["SELECT"] },
  media_safety_release_outbox: { migration: "06_release_outbox", service: ["SELECT"] },
  client_operation_tombstones: { migration: "10_operation_cancellation", service: ["SELECT"] },
  media_screening_results: { migration: "11_screening_results", service: ["SELECT", "INSERT", "UPDATE"] },
  child_safety_report_submissions: { migration: "13_child_safety", service: ["SELECT"] },
};
// Functions the API or worker calls as service_role; every other new function is internal.
const SERVICE_FUNCTIONS = {
  "01_media_admissions": ["media_safety_media_class_v1(text)", "media_safety_required_capabilities_v1(text[])", "media_safety_restricted_codes_v1()", "media_safety_revision_v1(jsonb, text)"],
  "05_unread_visibility": ["dm_thread_unread_counts_v1(bigint, uuid[])"],
  "06_release_outbox": ["media_safety_claim_release_outbox_v1(text, integer, integer)", "media_safety_complete_release_outbox_v1(bigint, text)",
    "media_safety_fail_release_outbox_v1(bigint, text, text, integer)", "media_safety_record_release_effect_v1(bigint, text, text)"],
  "07_release": ["media_safety_release_v1(uuid, text, jsonb)", "media_safety_admission_restricted_v1(uuid)", "media_safety_restricted_subject_v1(text, text)"],
  "08_automated_decision": ["media_safety_active_policy_v1()", "media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb)",
    "media_safety_claim_jobs_v1(text, integer, text[])", "media_safety_fail_job_v1(bigint, text, integer, text, integer, integer)"],
  "09_human_decisions": ["media_safety_human_decision_v1(uuid, uuid, uuid, text, text, text[], boolean, text, text)"],
  "10_operation_cancellation": ["cancel_client_operation_v1(bigint, text, uuid, text)"],
  "13_child_safety": ["prepare_child_safety_report_submission_v1(text, uuid, uuid, uuid, jsonb, text)",
    "transition_child_safety_report_submission_v1(uuid, text[], text, uuid, uuid, text, jsonb)"],
  "14_media_worker_role": ["media_safety_worker_legal_documents_v1()", "media_safety_record_worker_run_v1(text, text, timestamp with time zone, text, integer, integer, jsonb, text)"],
};
const WORKER_FUNCTIONS = ["media_safety_active_policy_v1()", "media_safety_claim_jobs_v1(text, integer, text[])",
  "media_safety_fail_job_v1(bigint, text, integer, text, integer, integer)",
  "media_safety_apply_automated_decision_v1(bigint, text, integer, uuid, text, uuid, jsonb)",
  "media_safety_worker_legal_documents_v1()", "media_safety_record_worker_run_v1(text, text, timestamp with time zone, text, integer, integer, jsonb, text)"];
const TRIGGERS = [
  ["main_messages", "thread_commit_order", "02_delivery_order"], ["dm_messages", "a_thread_commit_order", "02_delivery_order"],
  ["verse_chat_messages", "a_thread_commit_order", "02_delivery_order"],
  ...MESSAGE_TABLES.flatMap((t) => [[t, "a_media_admission", "04_admission_holds"], [t, "a_media_admission_record", "04_admission_holds"]]),
  ["channel_hub_message_attachments", "a_media_admission_attachment", "04_admission_holds"],
  ["media_admissions", "media_safety_admission_job", "04_admission_holds"], ["media_admissions", "media_safety_admission_supersede", "04_admission_holds"],
  ["main_messages", "a_client_operation_guard", "10_operation_cancellation"],
  ["media_screening_results", "media_screening_results_touch", "11_screening_results"],
];

export async function verify(c, state, { postgrest = null, expected = MIGRATIONS } = {}) {
  const checks = [];
  const check = (label, ok, detail = "") => checks.push({ label, ok: Boolean(ok), detail: String(detail) });
  for (const name of expected) check(`${name} present`, state[name]);

  for (const [table, spec] of Object.entries(NEW_TABLES)) {
    if (!state[spec.migration]) continue;
    const r = await one(c, `SELECT c.relrowsecurity rls,
        has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') anon_any,
        has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE') auth_any,
        has_table_privilege('service_role', c.oid, 'DELETE') service_delete
      FROM pg_class c WHERE c.oid = ('public.' || $1)::regclass`, [table]);
    check(`${table}: RLS on`, r.rls);
    check(`${table}: anon and authenticated have no table privilege`, !r.anon_any && !r.auth_any);
    for (const p of spec.service) {
      check(`${table}: service_role ${p}`, (await one(c, "SELECT has_table_privilege('service_role', ('public.' || $1)::regclass, $2) ok", [table, p])).ok);
    }
    check(`${table}: service_role cannot DELETE`, !r.service_delete);
  }

  for (const [migration, fns] of Object.entries(SERVICE_FUNCTIONS)) {
    if (!state[migration]) continue;
    for (const fn of fns) {
      const r = await one(c, `SELECT to_regprocedure($1) IS NOT NULL present,
          CASE WHEN to_regprocedure($1) IS NULL THEN NULL ELSE has_function_privilege('service_role', to_regprocedure($1), 'EXECUTE') END service,
          CASE WHEN to_regprocedure($1) IS NULL THEN NULL ELSE has_function_privilege('anon', to_regprocedure($1), 'EXECUTE') END anon,
          CASE WHEN to_regprocedure($1) IS NULL THEN NULL ELSE has_function_privilege('authenticated', to_regprocedure($1), 'EXECUTE') END auth`, [`public.${fn}`]);
      check(`${fn}: present, service_role EXECUTE, no anon/authenticated`, r.present && r.service && !r.anon && !r.auth,
        `present=${r.present} service=${r.service} anon=${r.anon} authenticated=${r.auth}`);
    }
  }
  // No function this release created may be callable by anon or authenticated.
  if (state["01_media_admissions"]) {
    const leaked = (await c.query(`SELECT p.oid::regprocedure::text sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND (p.proname LIKE 'media_safety%' OR p.proname LIKE 'media_screening%' OR p.proname IN
        ('cancel_client_operation_v1','client_operation_guard_v1','record_client_operation_v1','dm_thread_unread_counts_v1',
         'message_commit_order_v1','prepare_child_safety_report_submission_v1','transition_child_safety_report_submission_v1','child_safety_operator_session_v1'))
        AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))`)).rows.map((r) => r.sig);
    check("no media-safety function is executable by anon or authenticated", leaked.length === 0, leaked.join(", "));
  }

  for (const [table, trigger, migration] of TRIGGERS) {
    if (!state[migration]) continue;
    const r = await one(c, `SELECT tgenabled FROM pg_trigger WHERE tgrelid=('public.' || $1)::regclass AND tgname=$2 AND NOT tgisinternal`, [table, trigger]);
    check(`trigger ${table}.${trigger} enabled`, r?.tgenabled === "O", r?.tgenabled || "missing");
  }
  if (state["02_delivery_order"]) {
    for (const t of MESSAGE_TABLES) check(`${t}.visible_at timestamptz`, await columnExists(c, t, "visible_at"));
  }
  if (expected.includes("03_delivery_order_backfill")) {
    const n = state["01_media_admissions"] && state["02_delivery_order"] ? Number((await one(c, UNFILLED_SQL)).n) : null;
    check("every unheld message has a delivery time (03)", n === 0, `unfilled=${n}`);
  }
  if (state["12_storage_quicktime"]) {
    const row = await one(c, "SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'");
    check("bucket rora-media accepts video/quicktime", row && (row.allowed_mime_types === null || row.allowed_mime_types.includes("video/quicktime")),
      row?.allowed_mime_types ? row.allowed_mime_types.join(",") : "no list");
  }
  if (state["13_child_safety"]) {
    for (const col of ["origin", "resolved_by", "acknowledged_by"]) check(`child_safety_cases.${col}`, await columnExists(c, "child_safety_cases", col));
    check("child_safety_cases one-open-per-subject index", await relExists(c, "child_safety_cases_one_open_per_subject"));
  }
  if (state["14_media_worker_role"]) {
    const r = await one(c, "SELECT rolcanlogin, rolbypassrls, rolsuper, rolcreaterole, rolcreatedb FROM pg_roles WHERE rolname='rora_media_worker'");
    check("rora_media_worker: no login, no RLS bypass, no superuser/createrole/createdb",
      r && !r.rolcanlogin && !r.rolbypassrls && !r.rolsuper && !r.rolcreaterole && !r.rolcreatedb);
    for (const fn of WORKER_FUNCTIONS) {
      check(`rora_media_worker EXECUTE ${fn.split("(")[0]}`, (await one(c, "SELECT has_function_privilege('rora_media_worker', to_regprocedure($1), 'EXECUTE') ok", [`public.${fn}`])).ok);
    }
    check("rora_media_worker has no direct read of media_admissions",
      !(await one(c, "SELECT has_table_privilege('rora_media_worker', 'public.media_admissions', 'SELECT') ok")).ok);
  }

  // D-066: the backend's runtime role reads every new table and calls the read-only entry points.
  const runtime = await runtimeReads(c, state);
  for (const r of runtime) check(`runtime read as service_role (SQL): ${r.label}`, r.ok, r.detail);
  if (postgrest) {
    for (const r of await postgrestReads(postgrest, state)) check(`runtime read through PostgREST with the backend's key: ${r.label}`, r.ok, r.detail);
  }
  return checks;
}

async function runtimeReads(c, state) {
  const reads = [];
  for (const [table, spec] of Object.entries(NEW_TABLES)) if (state[spec.migration]) reads.push({ label: `SELECT ${table}`, sql: `SELECT count(*) n FROM public.${table}` });
  if (state["08_automated_decision"]) reads.push({ label: "media_safety_active_policy_v1() mappingVersion", sql: "SELECT media_safety_active_policy_v1() ->> 'mappingVersion' AS n" });
  if (state["05_unread_visibility"]) reads.push({ label: "dm_thread_unread_counts_v1(0, '{}')", sql: "SELECT count(*) n FROM dm_thread_unread_counts_v1(0, '{}'::uuid[])" });
  if (state["14_media_worker_role"]) reads.push({ label: "media_safety_worker_legal_documents_v1()", sql: "SELECT count(*) n FROM media_safety_worker_legal_documents_v1()" });
  const out = [];
  for (const r of reads) {
    // One simple query: the role switch and the read share a transaction that is always rolled back.
    try {
      const res = await c.query(`BEGIN; SET LOCAL ROLE service_role; ${r.sql}; ROLLBACK;`);
      const rows = Array.isArray(res) ? res.find((x) => x.command === "SELECT")?.rows : res.rows;
      out.push({ label: r.label, ok: true, detail: `→ ${JSON.stringify(rows?.[0]?.n)}` });
    } catch (error) {
      await c.query("ROLLBACK").catch(() => {});
      out.push({ label: r.label, ok: false, detail: error.message });
    }
  }
  return out;
}

async function postgrestReads({ url, key }, state) {
  const out = [];
  const headers = { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  for (const [table, spec] of Object.entries(NEW_TABLES)) {
    if (!state[spec.migration]) continue;
    const res = await fetch(`${url}/rest/v1/${table}?select=*&limit=0`, { headers }).catch((e) => ({ ok: false, status: e.message }));
    out.push({ label: `GET ${table}`, ok: res.ok, detail: `HTTP ${res.status}` });
  }
  if (state["08_automated_decision"]) {
    const res = await fetch(`${url}/rest/v1/rpc/media_safety_active_policy_v1`, { method: "POST", headers, body: "{}" }).catch((e) => ({ ok: false, status: e.message }));
    out.push({ label: "rpc media_safety_active_policy_v1", ok: res.ok, detail: `HTTP ${res.status}` });
  }
  return out;
}

// ── driver ───────────────────────────────────────────────────────────
function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* no file */ }
  return null;
}

function parseArgs(argv) {
  const args = { mode: "plan", through: MIGRATIONS.length, to: 0 };
  const rest = [...argv];
  if (rest[0] && !rest[0].startsWith("--")) args.mode = rest.shift();
  while (rest.length) {
    const flag = rest.shift();
    if (flag === "--confirm") args.confirm = rest.shift();
    else if (flag === "--through") args.through = Number(rest.shift());
    else if (flag === "--to") args.to = Number(rest.shift());
    else if (flag === "--receipt") args.receipt = rest.shift();
    else if (flag === "--discard-records") args.discard = true;
    else if (flag === "--allow-enforcement-removal") args.allowEnforcementRemoval = true;
    else throw new Error(`unknown argument ${flag}`);
  }
  if (!["plan", "apply", "verify", "rollback"].includes(args.mode)) throw new Error(`unknown mode ${args.mode}`);
  if (!(args.through >= 1 && args.through <= MIGRATIONS.length)) throw new Error("--through must be 1..15");
  if (!(args.to >= 0 && args.to < MIGRATIONS.length)) throw new Error("--to must be 0..14");
  return args;
}

const line = (ok, label, detail = "") => console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
const printState = (state) => MIGRATIONS.forEach((n) => console.log(`  ${state[n] ? "applied" : "pending"}  ${n}${STARRED.has(n) ? "  ★" : ""}`));

async function reloadPostgrest(c) {
  await c.query("NOTIFY pgrst, 'reload schema'");
}

export async function run(argv, { connectionString = readEnvValue("DATABASE_URL"), postgrest = undefined } = {}) {
  const args = parseArgs(argv);
  const artifacts = Object.fromEntries(MIGRATIONS.map((n) => [n, {
    sha256: sha256(readFileSync(sqlPath(n), "utf8")), rollbackSha256: sha256(readFileSync(sqlPath(n, true), "utf8")),
  }]));
  if (!connectionString) throw new Error("DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
  const local = /sslmode=disable/.test(connectionString);
  const c = new Client({ connectionString, ssl: local ? false : { rejectUnauthorized: false }, application_name: "media-safety-release" });
  await c.connect();
  const receipt = { mode: args.mode, startedAt: new Date().toISOString(), artifacts, steps: [] };
  let exitCode = 0;
  try {
    const who = await one(c, "SELECT current_database() db, current_user usr, version() v");
    console.log(`connected: db=${who.db} user=${who.usr} ${who.v.split(" ").slice(0, 2).join(" ")}`);
    receipt.connection = { db: who.db, user: who.usr };
    const before = await readState(c);
    receipt.before = before;
    receipt.recordsBefore = await recordsAt(c);
    console.log("state:");
    printState(before);
    console.log(`records: ${JSON.stringify(receipt.recordsBefore)}`);

    if (args.mode === "plan") {
      const disorder = outOfOrder(before);
      if (disorder) { line(false, `out-of-order state: ${disorder.present} present while ${disorder.missing} is not`); exitCode = 1; }
      const pending = MIGRATIONS.slice(0, args.through).filter((n) => !before[n]);
      console.log(`\napply would run ${pending.length}: ${pending.join(", ") || "nothing"}`);
      for (const n of pending) console.log(`  ${n}  sha256 ${artifacts[n].sha256}`);
      if (before["01_media_admissions"] === false && (await relExists(c, "child_safety_cases"))) {
        const dup = Number((await one(c, `SELECT count(*) n FROM (SELECT subject_type, subject_id FROM public.child_safety_cases
          WHERE state NOT IN ('resolved','closed_no_escalation') GROUP BY 1,2 HAVING count(*) > 1) d`)).n);
        line(dup === 0, "13 precondition: no subject has two open child-safety cases", `duplicates=${dup}`);
        if (dup) exitCode = 1;
      }
      const bucket = await one(c, "SELECT allowed_mime_types FROM storage.buckets WHERE id='rora-media'");
      line(Boolean(bucket), "12 precondition: bucket rora-media exists", bucket ? (bucket.allowed_mime_types || ["(any type)"]).join(",") : "missing");
      if (!bucket) exitCode = 1;
    }

    if (args.mode === "apply") {
      if (args.confirm !== CONFIRM_TOKEN) throw new Error(`apply needs --confirm ${CONFIRM_TOKEN}. Nothing done.`);
      const disorder = outOfOrder(before, args.through);
      if (disorder) throw new Error(`out-of-order state: ${disorder.present} present while ${disorder.missing} is not. Nothing done.`);
      for (const name of MIGRATIONS.slice(0, args.through)) {
        if (before[name] && name !== "03_delivery_order_backfill") { console.log(`  skip     ${name} (present)`); continue; }
        if (name === "03_delivery_order_backfill" && await MARKERS[name](c)) { console.log(`  skip     ${name} (nothing to fill)`); continue; }
        const started = Date.now();
        try {
          await c.query(readFileSync(sqlPath(name), "utf8"));
        } catch (error) {
          await c.query("ROLLBACK").catch(() => {});
          receipt.steps.push({ name, ok: false, error: error.message });
          throw new Error(`${name} failed and was rolled back: ${error.message}`);
        }
        const present = await MARKERS[name](c);
        receipt.steps.push({ name, ok: present, ms: Date.now() - started, sha256: artifacts[name].sha256 });
        line(present, `applied  ${name}`, `${Date.now() - started} ms`);
        if (!present) throw new Error(`${name} ran but its marker is absent`);
      }
      await reloadPostgrest(c);
      console.log("✓ PostgREST schema reload requested");
    }

    if (args.mode === "rollback") {
      if (args.confirm !== CONFIRM_TOKEN) throw new Error(`rollback needs --confirm ${CONFIRM_TOKEN}. Nothing done.`);
      const range = MIGRATIONS.slice(args.to).reverse();
      if (range.includes("04_admission_holds") && before["04_admission_holds"] && !args.allowEnforcementRemoval) {
        throw new Error("this range removes 04's database-enforced admission. Set RORA_MEDIA_ADMISSION_MODE=refuse_new on `rora` first, "
          + "then pass --allow-enforcement-removal. Nothing done.");
      }
      const records = receipt.recordsBefore;
      const atRisk = Object.entries(records).filter(([k, v]) => RECORD_OWNER[k] && range.includes(RECORD_OWNER[k]) && v > 0);
      if (atRisk.length && !args.discard) {
        throw new Error(`rollback would discard records (${atRisk.map(([k, v]) => `${k}=${v}`).join(", ")}). `
          + "Pass --discard-records only on the owner's decision. Nothing done.");
      }
      for (const name of range) {
        let sql = readFileSync(sqlPath(name, true), "utf8");
        if (args.discard) sql = sql.replace(/^BEGIN;\s*$/m, "BEGIN;\nSET LOCAL rora.media_safety_rollback_discard = 'yes';");
        const started = Date.now();
        try {
          await c.query(sql);
        } catch (error) {
          await c.query("ROLLBACK").catch(() => {});
          receipt.steps.push({ name, rollback: true, ok: false, error: error.message });
          throw new Error(`rollback of ${name} failed and was rolled back: ${error.message}`);
        }
        receipt.steps.push({ name, rollback: true, ok: true, ms: Date.now() - started });
        line(true, `rolled back ${name}`, `${Date.now() - started} ms`);
      }
      await reloadPostgrest(c);
      console.log("✓ PostgREST schema reload requested");
      if (records.held_open) console.log(`note: ${records.held_open} open admissions were held; their messages stay held (no automatic release).`);
    }

    const after = await readState(c);
    receipt.after = after;
    if (args.mode !== "plan") { console.log("state after:"); printState(after); }

    if (args.mode === "verify" || args.mode === "apply") {
      const pg = postgrest !== undefined ? postgrest
        : (readEnvValue("SUPABASE_URL") && readEnvValue("SUPABASE_SERVICE_ROLE_KEY")
          ? { url: readEnvValue("SUPABASE_URL").replace(/\/$/, ""), key: readEnvValue("SUPABASE_SERVICE_ROLE_KEY") } : null);
      if (pg && args.mode === "apply") await new Promise((r) => setTimeout(r, 1500)); // let the schema reload land
      const checks = await verify(c, after, { postgrest: pg, expected: MIGRATIONS.slice(0, args.mode === "apply" ? args.through : MIGRATIONS.length) });
      receipt.checks = checks;
      console.log("\nverification:");
      for (const k of checks) line(k.ok, k.label, k.detail);
      const failed = checks.filter((k) => !k.ok);
      console.log(`\n${checks.length - failed.length}/${checks.length} checks pass${pg ? "" : " (PostgREST reads skipped: SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY not set)"}`);
      if (failed.length) exitCode = 1;
    }
  } catch (error) {
    receipt.error = error.message;
    console.error(`✗ ${error.message}`);
    exitCode = exitCode || 1;
  } finally {
    receipt.finishedAt = new Date().toISOString();
    receipt.exitCode = exitCode;
    if (args.receipt) writeFileSync(args.receipt, `${JSON.stringify(receipt, null, 2)}\n`);
    await c.end().catch(() => {});
  }
  return { exitCode, receipt };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run(process.argv.slice(2)).then(({ exitCode }) => process.exit(exitCode)).catch((error) => {
    console.error(`✗ ${error.message}`);
    process.exit(1);
  });
}
