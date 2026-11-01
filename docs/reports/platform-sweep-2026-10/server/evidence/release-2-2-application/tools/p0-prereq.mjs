// PLATFORM-SWEEP release 2.2 §3.1 prerequisite reads for migrations 22-25 (proposal §3.1 "Prerequisite reads").
// Audit role only (rora_audit_ro from ~/.config/rora-sweep/audit-db.env; RORA_SWEEP_REQUIRE_AUDIT_ROLE=1 semantics:
// no privileged fallback), one REPEATABLE READ READ ONLY transaction, rolled back. Names, booleans and counts only.
// Every query is recorded with its result in the output file.
//   node p0-prereq.mjs
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire("/home/iamnaym0ri/rora-ps-release22/src/backend-logic/package.json");
const pg = require("pg"); const dotenv = require("dotenv");
const AUDIT_FILE = `${process.env.HOME}/.config/rora-sweep/audit-db.env`;
if (!fs.existsSync(AUDIT_FILE) || (fs.statSync(AUDIT_FILE).mode & 0o077)) throw new Error("audit login file absent or not mode 600; refusing (no privileged fallback)");
const env = dotenv.parse(fs.readFileSync(AUDIT_FILE));
const c = new pg.Client({ connectionString: env.AUDIT_DATABASE_URL, application_name: "rora-release22-p0-prereq", statement_timeout: 30000 });
const res = { at: new Date().toISOString(), queries: [] };
await c.connect();
try {
  await c.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
  res.readOnly = (await c.query("SHOW transaction_read_only")).rows[0].transaction_read_only;
  if (res.readOnly !== "on") throw new Error("not read-only; refusing");
  res.sessionRole = (await c.query("SELECT current_user u")).rows[0].u;
  if (res.sessionRole !== "rora_audit_ro") throw new Error("not the audit role; refusing");
  res.server = (await c.query("SHOW server_version")).rows[0].server_version;
  const checks = [];
  const q = async (mig, label, sql, pred) => {
    await c.query("SAVEPOINT q");
    let rows, err;
    try { rows = (await c.query(sql)).rows; await c.query("RELEASE SAVEPOINT q"); } catch (e) { err = { code: e.code, message: String(e.message).slice(0, 160) }; await c.query("ROLLBACK TO SAVEPOINT q"); }
    const pass = !err && pred(rows);
    res.queries.push({ mig, label, sql, rows: rows ?? null, error: err ?? null, pass });
    checks.push({ mig, label, pass });
  };
  const reg = (t) => `SELECT to_regclass('public.${t}') IS NOT NULL AS present`;
  const present = (r) => r[0].present === true, absent = (r) => r[0].present === false;
  // 22
  await q("22", "verse_chat_messages present", reg("verse_chat_messages"), present);
  await q("22", "verse_chat_messages has none of client_operation_id, client_request_hash, replaces_message_id",
    "SELECT count(*)::int n FROM pg_attribute WHERE attrelid = 'public.verse_chat_messages'::regclass AND NOT attisdropped AND attname IN ('client_operation_id','client_request_hash','replaces_message_id')", (r) => r[0].n === 0);
  await q("22", "verse_chat_operation_receipts absent", reg("verse_chat_operation_receipts"), absent);
  await q("22", "verse_chat_operation_tombstones absent", reg("verse_chat_operation_tombstones"), absent);
  await q("22", "no trigger a_verse_chat_operation_guard / record_verse_chat_operation",
    "SELECT count(*)::int n FROM pg_trigger WHERE NOT tgisinternal AND tgname IN ('a_verse_chat_operation_guard','record_verse_chat_operation')", (r) => r[0].n === 0);
  await q("22", "the file's other prerequisites present: verse_sub_accounts, media_admissions, moderation_subject_state",
    "SELECT bool_and(to_regclass('public.'||t) IS NOT NULL) AS present FROM unnest(ARRAY['verse_sub_accounts','media_admissions','moderation_subject_state']) t", present);
  await q("22", "none of the three functions exists yet (CREATE FUNCTION, not OR REPLACE)",
    "SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname IN ('verse_chat_operation_guard_v1','record_verse_chat_operation_v1','cancel_verse_chat_operation_v1')", (r) => r[0].n === 0);
  await q("22", "BEFORE INSERT row triggers already on verse_chat_messages (names only, informational)",
    "SELECT array_agg(tgname ORDER BY tgname) names FROM pg_trigger WHERE tgrelid = 'public.verse_chat_messages'::regclass AND NOT tgisinternal", () => true);
  // 23
  await q("23", "media_prescreen_jobs absent", reg("media_prescreen_jobs"), absent);
  await q("23", "media_screening_results present", reg("media_screening_results"), present);
  await q("23", "role rora_media_worker present", "SELECT count(*)::int n FROM pg_roles WHERE rolname = 'rora_media_worker'", (r) => r[0].n === 1);
  await q("23", "none of the three prescreen functions exists yet",
    "SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname IN ('enqueue_media_prescreen_v1','claim_media_prescreen_v1','finish_media_prescreen_v1')", (r) => r[0].n === 0);
  // 24
  await q("24", "media_recheck_control, media_recheck_mode_log, media_recheck_items, media_object_withholds, media_object_withhold_events absent",
    "SELECT bool_and(to_regclass('public.'||t) IS NULL) AS all_absent FROM unnest(ARRAY['media_recheck_control','media_recheck_mode_log','media_recheck_items','media_object_withholds','media_object_withhold_events']) t", (r) => r[0].all_absent === true);
  await q("24", "enqueue_media_invalidation_v1() present (prerequisite)", "SELECT to_regprocedure('public.enqueue_media_invalidation_v1()') IS NOT NULL AS present", present);
  await q("24", "child_safety_preserved_media present", reg("child_safety_preserved_media"), present);
  await q("24", "the file's other prerequisites present: storage.objects, owned_media_objects, media_storage_references, media_storage_fences",
    "SELECT to_regclass('storage.objects') IS NOT NULL AND to_regclass('public.owned_media_objects') IS NOT NULL AND to_regclass('public.media_storage_references') IS NOT NULL AND to_regclass('public.media_storage_fences') IS NOT NULL AS present", present);
  await q("24", "none of the eight re-check/withhold functions exists yet",
    "SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname IN ('set_media_recheck_mode_v1','media_recheck_tick_v1','finish_media_recheck_v1','media_object_withholds_v1','release_media_withhold_v1','request_media_recheck_v1','media_recheck_status_v1','media_object_withhold_events_append_only_v1')", (r) => r[0].n === 0);
  // 25
  await q("25", "channel_hub_send_receipts present", reg("channel_hub_send_receipts"), present);
  await q("25", "channel_hub_send_receipt_tombstones absent", reg("channel_hub_send_receipt_tombstones"), absent);
  await q("25", "no trigger on channel_hub_send_receipts named for tombstones",
    "SELECT count(*)::int n FROM pg_trigger WHERE tgrelid = 'public.channel_hub_send_receipts'::regclass AND NOT tgisinternal AND tgname ILIKE '%tombstone%'", (r) => r[0].n === 0);
  await q("25", "account_deletion_requests present, with cleanup_user_id and status",
    "SELECT count(*)::int n FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'account_deletion_requests' AND column_name IN ('cleanup_user_id','status')", (r) => r[0].n === 2);
  await q("25", "none of the three receipt functions exists yet",
    "SELECT count(*)::int n FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = 'public' AND p.proname IN ('channel_hub_receipt_lock_v1','channel_hub_receipt_tombstone_v1','channel_hub_receipt_tombstone_guard_v1')", (r) => r[0].n === 0);
  // Grants a new table or function receives before the file's own REVOKE/GRANT run (default privileges).
  await q("all", "default privileges in schema public (grantor, object type, grantees and privileges)",
    `SELECT pg_get_userbyid(d.defaclrole) AS grantor, d.defaclobjtype AS objtype, coalesce(n.nspname, '(all schemas)') AS schema,
            array_agg(coalesce(g.rolname, 'PUBLIC') || '=' || a.privilege_type ORDER BY coalesce(g.rolname, 'PUBLIC'), a.privilege_type) AS entries
       FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
       CROSS JOIN LATERAL aclexplode(d.defaclacl) a LEFT JOIN pg_roles g ON g.oid = a.grantee
      WHERE n.nspname = 'public' OR d.defaclnamespace = 0
      GROUP BY 1, 2, 3 ORDER BY 1, 2, 3`, () => true);
  res.checks = checks;
  res.pass = checks.every((x) => x.pass);
} finally { await c.query("ROLLBACK").catch(() => {}); await c.end().catch(() => {}); }
fs.writeFileSync("/home/iamnaym0ri/rora-ps-release22/p0/prereq.json", JSON.stringify(res, null, 1) + "\n");
console.log(JSON.stringify({ at: res.at, sessionRole: res.sessionRole, readOnly: res.readOnly, server: res.server, pass: res.pass, checks: res.checks.map((x) => `${x.pass ? "PASS" : "FAIL"} [${x.mig}] ${x.label}`) }, null, 1));
for (const x of res.queries.filter((x) => x.mig === "all" || /informational/.test(x.label))) console.log(x.label, JSON.stringify(x.rows));
