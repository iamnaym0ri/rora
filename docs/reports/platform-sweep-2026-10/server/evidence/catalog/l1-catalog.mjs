// CHILD-SAFETY-L1 catalog read (PLATFORM-SWEEP §1.3). Catalog shape, grants and
// aggregate counts only: no row values. Output: l1-catalog-results.json.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const TABLES = ["child_safety_cases", "child_safety_preservations", "child_safety_preserved_media",
  "child_safety_report_submissions", "safety_media_holds", "moderation_subject_state", "moderation_events",
  "privileged_audit_log", "privileged_audit_events", "verse_moderation_actions", "verse_moderation_reports",
  "media_admissions", "media_upload_stages", "owned_media_objects", "account_copy_reviews", "account_deletion_requests",
  "operator_alerts", "media_operator_alerts"];

const out = await withReadOnly(async (q) => ({
  version: await q("server_version", "SHOW server_version"),
  tables: await q("tables", `SELECT c.relname, c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND c.relname = ANY($1) ORDER BY 1`, [TABLES]),
  likeTables: await q("audit-like tables", `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind='r' AND (c.relname ILIKE '%audit%' OR c.relname ILIKE '%moderation%' OR c.relname ILIKE '%child_safety%' OR c.relname ILIKE '%alert%') ORDER BY 1`),
  columns: await q("columns", `SELECT table_name, column_name, data_type, is_nullable, column_default
    FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1) ORDER BY table_name, ordinal_position`,
    [["child_safety_cases", "moderation_subject_state", "moderation_events", "privileged_audit_log", "privileged_audit_events", "verse_moderation_actions"]]),
  constraints: await q("constraints", `SELECT conrelid::regclass::text tbl, conname, contype, pg_get_constraintdef(oid) def
    FROM pg_constraint WHERE conrelid = ANY (SELECT ('public.'||t)::regclass FROM unnest($1::text[]) t WHERE to_regclass('public.'||t) IS NOT NULL) ORDER BY 1,2`,
    [["child_safety_cases", "moderation_subject_state", "moderation_events"]]),
  indexes: await q("indexes", `SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename = ANY($1) ORDER BY 1,2`,
    [["child_safety_cases", "moderation_subject_state", "moderation_events"]]),
  grants: await q("table grants", `SELECT table_name, grantee, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
    FROM information_schema.role_table_grants WHERE table_schema='public'
     AND (table_name ILIKE '%moderation%' OR table_name ILIKE '%audit%' OR table_name ILIKE '%child_safety%' OR table_name = 'safety_media_holds')
     AND grantee IN ('anon','authenticated','service_role','PUBLIC','rora_media_worker')
    GROUP BY 1,2 ORDER BY 1,2`),
  triggers: await q("triggers on history tables", `SELECT event_object_table, trigger_name, event_manipulation, action_timing
    FROM information_schema.triggers WHERE event_object_schema='public' AND (event_object_table ILIKE '%moderation%' OR event_object_table ILIKE '%audit%' OR event_object_table ILIKE '%child_safety%') ORDER BY 1,2,3`),
  functions: await q("functions", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef secdef,
      array_to_string(p.proacl, ' ') acl
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname = ANY($1) ORDER BY 1`,
    [["open_child_safety_case_v1", "record_child_safety_report_v1", "preserve_child_safety_report_subject_v1", "child_safety_preservation_status_v1",
      "begin_media_storage_removal_v1", "account_is_hidden", "purge_account_database_v2", "reserve_media_upload_v1", "finish_media_upload_v1",
      "child_safety_operator_session_v1", "prepare_child_safety_report_submission_v1"]]),
  purgeTouches: await q("purge definition mentions", `SELECT p.proname,
      position('moderation_events' in pg_get_functiondef(p.oid)) > 0 AS mentions_moderation_events,
      position('child_safety' in pg_get_functiondef(p.oid)) > 0 AS mentions_child_safety,
      position('moderation_subject_state' in pg_get_functiondef(p.oid)) > 0 AS mentions_subject_state,
      position('verse_moderation_actions' in pg_get_functiondef(p.oid)) > 0 AS mentions_verse_actions
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='purge_account_database_v2'`),
  counts: await q("aggregate counts", `SELECT
      (SELECT count(*) FROM child_safety_cases) child_safety_cases,
      (SELECT count(*) FROM child_safety_preservations) child_safety_preservations,
      (SELECT count(*) FROM child_safety_report_submissions) child_safety_report_submissions`),
  extensions: await q("extensions", "SELECT extname, extversion FROM pg_extension ORDER BY 1"),
  roles: await q("runtime role", "SELECT current_user, session_user"),
}));
fs.writeFileSync(new URL("./l1-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log("ok", out.readOnly, out.startedAt, Object.entries(out.result).map(([k, v]) => `${k}:${v.ok ? v.rowCount : "ERR " + v.code}`).join(" "));
