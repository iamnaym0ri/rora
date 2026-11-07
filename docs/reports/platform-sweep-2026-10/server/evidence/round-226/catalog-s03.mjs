// Round 2.2.6 S-03 read-only catalog prerequisites (audit role, READ ONLY). Shapes only, no row values.
import fs from "node:fs";
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = "1";
const { withReadOnly } = await import("../catalog/ro-client.mjs");
const out = await withReadOnly(async (q) => ({
  casesCols: await q("child_safety_cases columns (not null, default)", `SELECT a.attname AS col, format_type(a.atttypid,a.atttypmod) AS type, a.attnotnull AS is_not_null, pg_get_expr(d.adbin,d.adrelid) AS dflt
    FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
    WHERE a.attrelid='public.child_safety_cases'::regclass AND a.attnum>0 AND NOT a.attisdropped ORDER BY a.attnum`),
  casesTriggers: await q("child_safety_cases triggers", `SELECT tgname, pg_get_triggerdef(oid) def, tgenabled FROM pg_trigger WHERE tgrelid='public.child_safety_cases'::regclass AND NOT tgisinternal ORDER BY 1`),
  casesRls: await q("child_safety_cases rls and grants", `SELECT c.relrowsecurity, c.relforcerowsecurity, (SELECT array_agg(DISTINCT grantee||':'||privilege_type ORDER BY grantee||':'||privilege_type) FROM information_schema.role_table_grants g WHERE g.table_schema='public' AND g.table_name='child_safety_cases') grants FROM pg_class c WHERE c.oid='public.child_safety_cases'::regclass`),
  casesPolicies: await q("child_safety_cases policies (count)", `SELECT count(*)::int n FROM pg_policies WHERE schemaname='public' AND tablename='child_safety_cases'`),
  casesIndexes: await q("child_safety_cases indexes", `SELECT indexname, indexdef FROM pg_indexes WHERE schemaname='public' AND tablename='child_safety_cases' ORDER BY 1`),
  caseCount: await q("cases (count by origin)", `SELECT sweep_audit.row_count('child_safety_cases') n`),
  fnMd5: await q("functions touching cases", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, md5(pg_get_functiondef(p.oid)) md5 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('record_known_content_match_v1','record_child_safety_report_v1','open_child_safety_case_v1') ORDER BY 1`),
  triggerFns: await q("trigger function bodies md5", `SELECT p.proname, md5(pg_get_functiondef(p.oid)) md5, length(pg_get_functiondef(p.oid)) len FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid WHERE t.tgrelid='public.child_safety_cases'::regclass AND NOT t.tgisinternal ORDER BY 1`),
}));
fs.writeFileSync(new URL("./catalog-s03-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 1500) : `ERR ${v.code} ${v.message}`);
console.log("identity", out.identity, out.sessionRole, "readOnly", out.readOnly);
