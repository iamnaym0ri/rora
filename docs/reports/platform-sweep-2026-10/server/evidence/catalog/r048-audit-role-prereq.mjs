// PS-OPS-INFRA-048 prerequisites (read-only, 30 Oct): names are free, what the migration runner may do, the server
// version, and the status-like columns the sweep's count reads group by. Names, types and counts only; no row values.
import { withReadOnly } from "./ro-client.mjs";
const TABLES = ["account_deletion_requests", "account_cleanup_steps", "content_reports", "moderation_subject_state", "moderation_media_jobs",
  "moderation_events", "media_upload_stages", "media_admissions", "owned_media_objects", "child_safety_cases", "legal_admin_tasks",
  "essential_worker_state", "privileged_sessions", "verse_moderation_reports", "takedown_requests", "held_texts", "rora_posts", "rora_comments"];
const out = await withReadOnly(async (q) => [
  await q("server_version", "SELECT current_setting('server_version_num') AS v"),
  await q("runner", "SELECT current_user AS who, r.rolsuper, r.rolcreaterole, r.rolbypassrls FROM pg_roles r WHERE r.rolname = current_user"),
  await q("names_taken", "SELECT (SELECT count(*) FROM pg_roles WHERE rolname IN ('rora_audit_ro','rora_audit_reader')) AS roles, (SELECT count(*) FROM pg_namespace WHERE nspname = 'sweep_audit') AS schemas"),
  await q("runner_database", "SELECT has_database_privilege(current_user, current_database(), 'CREATE') AS can_create_schema, (SELECT pg_get_userbyid(datdba) = current_user FROM pg_database WHERE datname = current_database()) AS owns_database"),
  await q("public_create", "SELECT has_schema_privilege('public', 'public', 'CREATE') AS public_can_create_in_public"),
  await q("database_connect_public", "SELECT has_database_privilege('public', current_database(), 'CONNECT') AS public_connect"),
  await q("hba_readable", "SELECT count(*) AS rules FROM pg_hba_file_rules"),
  await q("status_columns", `SELECT c.relname AS table_name, a.attname AS column_name, format_type(a.atttypid, a.atttypmod) AS type, t.typtype
       FROM pg_attribute a JOIN pg_class c ON c.oid = a.attrelid JOIN pg_namespace n ON n.oid = c.relnamespace JOIN pg_type t ON t.oid = a.atttypid
      WHERE n.nspname = 'public' AND c.relname = ANY($1) AND a.attnum > 0 AND NOT a.attisdropped
        AND (a.attname ~ '(^|_)(status|state|kind|tier|code|outcome|decision|reason|reason_code|surface|provider|mode|stage|phase|action|result)$' OR t.typtype = 'e' OR a.atttypid = 'boolean'::regtype)
      ORDER BY 1, 2`, [TABLES]),
  await q("default_acl", "SELECT r.rolname AS for_role, coalesce(n.nspname, '(all schemas)') AS schema_name, d.defaclobjtype AS objtype, array_length(d.defaclacl, 1) AS entries FROM pg_default_acl d JOIN pg_roles r ON r.oid = d.defaclrole LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace ORDER BY 1, 2, 3"),
  await q("public_select_tables", "SELECT count(*) AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND c.relkind IN ('r','p','v','m') AND EXISTS (SELECT 1 FROM aclexplode(c.relacl) x WHERE x.grantee = 0 AND x.privilege_type = 'SELECT')"),
  await q("public_exec_definer_in_public", "SELECT count(*) AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prosecdef AND (p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE'))"),
  await q("public_select_table_names", "SELECT n.nspname AS schema_name, c.relname AS table_name, c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND c.relkind IN ('r','p','v','m') AND EXISTS (SELECT 1 FROM aclexplode(c.relacl) x WHERE x.grantee = 0 AND x.privilege_type = 'SELECT') ORDER BY 1, 2"),
  await q("public_exec_definer_names", "SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args, p.provolatile FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.prosecdef AND (p.proacl IS NULL OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) x WHERE x.grantee = 0 AND x.privilege_type = 'EXECUTE'))"),
  await q("public_usage_on_public", "SELECT has_schema_privilege('public', 'public', 'USAGE') AS public_usage"),
  await q("temp_public", "SELECT has_database_privilege('public', current_database(), 'TEMPORARY') AS public_temp"),
  await q("tables_present", "SELECT count(*) AS n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname='public' AND c.relname = ANY($1)", [TABLES]),
]);
console.log(JSON.stringify(out, null, 1));
