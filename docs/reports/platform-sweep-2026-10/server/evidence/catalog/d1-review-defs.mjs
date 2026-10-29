// PS-DEL-API-008 (Phase 3, 29 Oct): read-only capture of the live definitions the
// root-only deletion review builds on, so the disposable-Postgres proof runs the
// LIVE function text rather than a repo copy. Definitions (code), column lists,
// constraints, grants and COUNTS only; no row values.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const FUNCS = ["assert_legal_admin_task_v1", "admin_json_mentions_subject_v1", "admin_privacy_candidates_internal_v1",
  "admin_privacy_candidates_v1", "admin_record_hash_v1", "apply_admin_record_review_v1", "assert_admin_erasure_ready_v1",
  "record_account_copy_review_v1", "create_legal_admin_task_v1", "list_account_legacy_media_v1",
  "open_account_deletion_review_v1", "account_deletion_review_status_v1"];
const TABLES = ["account_deletion_requests", "legal_admin_tasks", "privileged_accounts", "admin_record_controls",
  "account_copy_reviews", "user_case_notes", "privilege_audit_log", "platform_audience_daily", "verse_resources",
  "verse_sub_accounts", "channel_hub_attachment_stages", "admin_retention_rules"];

const out = await withReadOnly(async (q) => ({
  functions: await q("functions", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef, p.provolatile,
      pg_get_functiondef(p.oid) def,
      has_function_privilege('service_role', p.oid, 'EXECUTE') service_role_exec,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon_exec,
      has_function_privilege('authenticated', p.oid, 'EXECUTE') authenticated_exec
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname = ANY($1) ORDER BY 1,2`, [FUNCS]),
  columns: await q("columns", `SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, ordinal_position
    FROM information_schema.columns WHERE table_schema='public' AND table_name = ANY($1) ORDER BY table_name, ordinal_position`, [TABLES]),
  roraColumns: await q("rora columns (names used by the candidate list)", `SELECT column_name, data_type, is_nullable FROM information_schema.columns
    WHERE table_schema='public' AND table_name='rora' AND column_name IN ('id','username','name','email','email_enc') ORDER BY ordinal_position`),
  constraints: await q("constraints", `SELECT c.conrelid::regclass::text tbl, c.conname, c.contype, pg_get_constraintdef(c.oid) def
    FROM pg_constraint c JOIN pg_class r ON r.oid=c.conrelid JOIN pg_namespace n ON n.oid=r.relnamespace
    WHERE n.nspname='public' AND r.relname = ANY($1) ORDER BY 1,2`, [TABLES]),
  tableGrants: await q("table grants (service_role)", `SELECT table_name, string_agg(privilege_type, ',' ORDER BY privilege_type) privs
    FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee='service_role' AND table_name = ANY($1) GROUP BY 1 ORDER BY 1`, [TABLES]),
  counts: await q("counts", `SELECT
      (SELECT count(*) FROM account_deletion_requests WHERE status IN ('pending','purging')) open_requests,
      (SELECT count(*) FROM legal_admin_tasks WHERE closed_at IS NULL AND expires_at>now()) open_tasks,
      (SELECT count(*) FROM account_copy_reviews) copy_reviews,
      (SELECT count(*) FROM admin_record_controls) record_controls,
      (SELECT count(*) FROM platform_audience_daily) audience_days,
      (SELECT count(*) FROM admin_retention_rules WHERE enabled) enabled_retention_rules,
      (SELECT count(*) FROM privileged_accounts WHERE tier='root' AND status='active') active_root_accounts`),
  retentionRules: await q("retention rules (config, no personal data)", `SELECT purpose, enabled, retention_days, review_days FROM admin_retention_rules ORDER BY 1`),
}));
// Function definitions are code; strip CR (some were created from Windows).
for (const f of out.result.functions.rows || []) f.def = String(f.def).replace(/\r/g, "");
fs.writeFileSync(new URL("./d1-review-defs-results.json", import.meta.url), JSON.stringify(out, null, 1) + "\n");
const r = out.result;
console.log(JSON.stringify({ readOnly: out.readOnly, functions: (r.functions.rows || []).map((f) => `${f.proname}(${f.args}) svc=${f.service_role_exec}`),
  columns: r.columns.rowCount, constraints: r.constraints.rowCount, counts: r.counts.rows?.[0], retention: r.retentionRules.rows,
  errors: Object.values(r).filter((x) => !x.ok).map((x) => `${x.label}: ${x.code}`) }, null, 1));
