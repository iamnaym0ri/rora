// PLATFORM-SWEEP release 1 (CHILD-SAFETY-L1, R 662e3cf2): the server's
// independent read-only deploy verification (task server-verify-deploy).
// One REPEATABLE READ READ ONLY transaction, rolled back (ro-client.mjs).
// Assertions over the catalog for migrations 01-04, the essential worker row,
// aggregate counts, and the D-066 runtime reads under SET LOCAL ROLE
// service_role. Names, booleans and counts only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const L1_TABLES = ["child_safety_known_content_evidence", "child_safety_evidence_access_log", "child_safety_known_content_alerts", "child_safety_known_content_pending"];
const SERVICE_FNS = [
  "record_known_content_match_v1(uuid,bigint,jsonb,jsonb)", "mark_known_content_bytes_preserved_v1(uuid,text)", "known_content_match_status_v1(uuid)",
  "claim_known_content_alerts_v1(integer)", "finish_known_content_alert_v1(bigint,boolean,text)", "known_content_alert_states_v1(text[])",
  "account_child_safety_hold_v1(bigint)", "clear_known_content_pending_v1(uuid,text)", "known_content_evidence_store_ready_v1()",
  "list_known_content_pending_v1(integer)", "read_known_content_pending_seal_v1(uuid)",
];
const NO_API_FNS = ["export_known_content_evidence_v1(uuid,uuid,uuid,text)", "child_safety_hold_guard_v1()", "known_content_pending_guard_v1()", "known_content_pending_immutable_v1()"];
const APPEND_ONLY = ["moderation_events", "privilege_audit_log", "verse_moderation_actions"];

const out = await withReadOnly(async (q) => {
  const checks = [];
  const pass = (name, ok, detail = null) => checks.push({ name, ok: Boolean(ok), ...(detail != null ? { detail } : {}) });
  const one = async (label, sql, params) => { const r = await q(label, sql, params); if (!r.ok) return { __error: r.code }; return r.rows[0] || {}; };

  for (const t of L1_TABLES) {
    const r = await one(`table ${t}`, `SELECT c.relrowsecurity rls,
      has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE') anon,
      has_table_privilege('authenticated', c.oid, 'SELECT,INSERT,UPDATE,DELETE') authn,
      has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE') svc
      FROM pg_class c WHERE c.oid = to_regclass('public.' || $1)`, [t]);
    pass(`01/04 ${t}: exists, RLS on, no privilege for anon/authenticated/service_role`, r.rls === true && r.anon === false && r.authn === false && r.svc === false, r.__error || null);
  }
  for (const f of SERVICE_FNS) {
    const r = await one(`fn ${f}`, `SELECT has_function_privilege('service_role', to_regprocedure('public.' || $1), 'EXECUTE') svc,
      has_function_privilege('anon', to_regprocedure('public.' || $1), 'EXECUTE') anon,
      has_function_privilege('authenticated', to_regprocedure('public.' || $1), 'EXECUTE') authn`, [f]);
    pass(`01/04 ${f}: EXECUTE service_role only`, r.svc === true && r.anon === false && r.authn === false, r.__error || null);
  }
  for (const f of NO_API_FNS) {
    const r = await one(`fn ${f}`, `SELECT has_function_privilege('service_role', to_regprocedure('public.' || $1), 'EXECUTE') svc,
      has_function_privilege('anon', to_regprocedure('public.' || $1), 'EXECUTE') anon,
      has_function_privilege('authenticated', to_regprocedure('public.' || $1), 'EXECUTE') authn`, [f]);
    pass(`01/04 ${f}: no API role`, r.svc === false && r.anon === false && r.authn === false, r.__error || null);
  }
  for (const f of ["known_content_seal_envelope_valid_v1(jsonb)", "known_content_seal_digest_v1(jsonb)"]) {
    const r = await one(`fn ${f}`, `SELECT has_function_privilege('anon', to_regprocedure('public.' || $1), 'EXECUTE') anon,
      has_function_privilege('authenticated', to_regprocedure('public.' || $1), 'EXECUTE') authn`, [f]);
    pass(`01 ${f}: not anon/authenticated`, r.anon === false && r.authn === false, r.__error || null);
  }
  const cases = await one("cases check", `SELECT pg_get_constraintdef(oid) LIKE '%upload_admission%' ok FROM pg_constraint WHERE conname='child_safety_cases_subject_type_check'`);
  pass("01 child_safety_cases_subject_type_check includes upload_admission", cases.ok === true, cases.__error || null);
  const seal = await one("seal check", `SELECT count(*)::int n FROM pg_constraint WHERE conrelid=to_regclass('public.child_safety_known_content_evidence') AND contype='c' AND pg_get_constraintdef(oid) LIKE '%known_content_seal_envelope_valid_v1%'`);
  pass("01 evidence seal CHECK calls known_content_seal_envelope_valid_v1", seal.n >= 1, seal.__error || null);
  const trig = await one("triggers", `SELECT
      (SELECT count(*)::int FROM pg_trigger WHERE tgname='rora_child_safety_hold_guard' AND tgrelid='public.rora'::regclass AND NOT tgisinternal AND (tgtype & 2) = 2 AND (tgtype & 8) = 8) hold_guard,
      (SELECT count(*)::int FROM pg_trigger WHERE tgname='child_safety_known_content_pending_immutable' AND NOT tgisinternal AND (tgtype & 2) = 2 AND (tgtype & 16) = 16) immutable,
      (SELECT count(*)::int FROM pg_trigger WHERE tgname='child_safety_known_content_pending_guard' AND NOT tgisinternal AND (tgtype & 2) = 2 AND (tgtype & 8) = 8) guard`);
  pass("01/04 triggers: rora_child_safety_hold_guard BEFORE DELETE on rora; pending immutable BEFORE UPDATE; pending guard BEFORE DELETE", trig.hold_guard === 1 && trig.immutable === 1 && trig.guard === 1, trig.__error || trig);
  const bucket = await one("bucket", `SELECT public, file_size_limit, allowed_mime_types FROM storage.buckets WHERE id='child-safety-evidence'`);
  pass("01 bucket child-safety-evidence private, 67108864, application/octet-stream", bucket.public === false && Number(bucket.file_size_limit) === 67108864 && JSON.stringify(bucket.allowed_mime_types) === JSON.stringify(["application/octet-stream"]), bucket.__error || null);
  for (const t of APPEND_ONLY) {
    const r = await one(`append-only ${t}`, `SELECT
      has_table_privilege('anon', to_regclass('public.' || $1), 'UPDATE,DELETE,TRUNCATE') anon,
      has_table_privilege('authenticated', to_regclass('public.' || $1), 'UPDATE,DELETE,TRUNCATE') authn,
      has_table_privilege('service_role', to_regclass('public.' || $1), 'UPDATE,DELETE,TRUNCATE') svc,
      has_table_privilege('service_role', to_regclass('public.' || $1), 'INSERT') svc_insert`, [t]);
    pass(`02 ${t}: no UPDATE/DELETE/TRUNCATE for anon/authenticated/service_role; service_role INSERT kept`, r.anon === false && r.authn === false && r.svc === false && r.svc_insert === true, r.__error || null);
  }
  const hb = await one("heartbeat column", `SELECT
      (SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='platform_heartbeats' AND column_name='components') dt,
      (SELECT count(*)::int FROM pg_constraint WHERE conname='platform_heartbeats_components_object') ck`);
  pass("03 platform_heartbeats.components jsonb + platform_heartbeats_components_object", hb.dt === "jsonb" && hb.ck === 1, hb.__error || null);
  const cols = await q("essential_worker_state columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='essential_worker_state' ORDER BY ordinal_position`);
  const names = cols.ok ? cols.rows.map((r) => r.column_name) : [];
  const started = names.find((c) => /start/.test(c) && /_at$/.test(c));
  const succeeded = names.find((c) => /(succe|success|finish|complet)/.test(c) && /_at$/.test(c));
  const worker = started && succeeded ? await one("essential worker row", `SELECT count(*)::int n, bool_and("${started}" IS NOT NULL) started, bool_and("${succeeded}" IS NOT NULL) succeeded FROM essential_worker_state WHERE name='essential.known_content_recovery'`)
    : await one("essential worker row", `SELECT count(*)::int n FROM essential_worker_state WHERE name='essential.known_content_recovery'`);
  pass("essential.known_content_recovery row present, started and succeeded", worker.n === 1 && (!(started && succeeded) || (worker.started === true && worker.succeeded === true)), worker.__error || { columns: names, started, succeeded, ...worker });
  const counts = await one("aggregate counts", `SELECT
      (SELECT count(*)::int FROM child_safety_known_content_evidence) evidence,
      (SELECT count(*)::int FROM child_safety_known_content_pending) pending,
      (SELECT count(*)::int FROM child_safety_known_content_alerts) alerts,
      (SELECT count(*)::int FROM child_safety_evidence_access_log) access_log`);
  pass("aggregate counts read (expected 0 before any upload)", !counts.__error, counts);

  // D-066: the API's runtime identity.
  const d066 = await q("D-066 as service_role", `SELECT current_user u,
      public.account_child_safety_hold_v1(0) hold,
      (SELECT recorded FROM public.known_content_match_status_v1('00000000-0000-0000-0000-000000000000')) recorded,
      public.known_content_evidence_store_ready_v1() ready,
      (SELECT count(*)::int FROM public.list_known_content_pending_v1(1)) pending`, []);
  // Run the role switch inside its own savepoint: q() wraps it.
  const asService = await q("set role", `SET LOCAL ROLE service_role`);
  const d = await q("D-066 reads", `SELECT current_user u, public.account_child_safety_hold_v1(0) hold,
      (SELECT recorded FROM public.known_content_match_status_v1('00000000-0000-0000-0000-000000000000')) recorded,
      public.known_content_evidence_store_ready_v1() ready, (SELECT count(*)::int FROM public.list_known_content_pending_v1(1)) pending`);
  const row = d.ok ? d.rows[0] : {};
  pass("D-066 service_role: current_user, hold(0) NULL, match_status recorded false, evidence_store_ready true, pending list readable",
    asService.ok && d.ok && row.u === "service_role" && row.hold === null && row.recorded === false && row.ready === true && Number.isInteger(row.pending), d.ok ? { u: row.u, ready: row.ready, pending: row.pending } : d.code);
  for (const t of L1_TABLES) {
    const r = await q(`D-066 direct read ${t}`, `SELECT 1 FROM public.${t} LIMIT 1`);
    pass(`D-066 service_role cannot read ${t} directly (42501)`, !r.ok && r.code === "42501", r.ok ? "readable" : r.code);
  }
  return { passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).length, checks, adminReadForContext: d066.ok ? "ok" : d066.code };
});
fs.writeFileSync(new URL("./release-1-postdeploy-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(JSON.stringify({ readOnly: out.readOnly, passed: out.result.passed, failed: out.result.failed }));
for (const c of out.result.checks) if (!c.ok) console.log("FAIL", c.name, JSON.stringify(c.detail));
