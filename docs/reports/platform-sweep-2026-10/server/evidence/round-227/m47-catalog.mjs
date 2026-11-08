// Read-only, audit role (round 2.2.7, android #2235 R227-492): catalog facts migration 47 depends on. Names, types,
// privileges and counts only.
import fs from 'node:fs';
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = '1';
const { withReadOnly } = await import('../catalog/ro-client.mjs');
const Q = {
  consumer_table: `SELECT c.relname, c.relrowsecurity FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = 'composer_stage_consumers'`,
  consumer_columns: `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a WHERE a.attrelid = 'public.composer_stage_consumers'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`,
  consumer_privileges: `SELECT r AS role, has_table_privilege(r, 'public.composer_stage_consumers', 'SELECT') AS sel FROM unnest(ARRAY['anon','authenticated','service_role']) r`,
  stage_columns: `SELECT a.attname, format_type(a.atttypid, a.atttypmod) AS type FROM pg_attribute a WHERE a.attrelid = 'public.media_upload_stages'::regclass AND a.attname IN ('id','request_key','owner_user_id','status') ORDER BY 1`,
  stage_unique_request_key: `SELECT indexrelid::regclass::text AS name, indisunique FROM pg_index WHERE indrelid = 'public.media_upload_stages'::regclass AND pg_get_indexdef(indexrelid) ~ '\\(request_key\\)'`,
  name_collision: `SELECT count(*) AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public' AND p.proname = 'composer_stage_consumer_v1'`,
  consumer_trigger: `SELECT tgrelid::regclass::text AS tbl, tgenabled FROM pg_trigger WHERE tgname = 'composer_stage_single_parent' ORDER BY 1`,
  consumer_rows: `SELECT sweep_audit.row_count('public.composer_stage_consumers') AS n`,
  stage_status: `SELECT value, row_count FROM sweep_audit.value_counts('public.media_upload_stages', 'status')`,
};
const out = await withReadOnly(async (q) => { const r = {}; for (const [k, sql] of Object.entries(Q)) r[k] = await q(k, sql); return r; });
out.queries = Q;
fs.writeFileSync(new URL('m47-catalog.json', import.meta.url), JSON.stringify(out, null, 2) + '\n');
console.log(out.identity, out.sessionRole, out.readOnly);
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message?.slice(0, 100)}`);
