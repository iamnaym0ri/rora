// PLATFORM-SWEEP §6 A (catalog) + D2 state, read-only (§1.3). Names and counts only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  anonTableWrites: await q("anon table write grants", `SELECT count(*)::int grants, count(DISTINCT table_name)::int tables FROM information_schema.role_table_grants
     WHERE table_schema='public' AND grantee='anon' AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE')`),
  authTableWrites: await q("authenticated table write grants", `SELECT count(*)::int grants, count(DISTINCT table_name)::int tables FROM information_schema.role_table_grants
     WHERE table_schema='public' AND grantee='authenticated' AND privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE')`),
  anonSelect: await q("anon SELECT grants (tables)", `SELECT count(DISTINCT table_name)::int tables FROM information_schema.role_table_grants WHERE table_schema='public' AND grantee='anon' AND privilege_type='SELECT'`),
  fnExec: await q("public functions executable", `SELECT count(*)::int total,
      count(*) FILTER (WHERE has_function_privilege('anon', p.oid, 'EXECUTE'))::int anon_exec,
      count(*) FILTER (WHERE has_function_privilege('authenticated', p.oid, 'EXECUTE'))::int auth_exec,
      count(*) FILTER (WHERE p.proacl IS NULL OR array_to_string(p.proacl, ',') ~ '(^|,)=X')::int public_exec,
      count(*) FILTER (WHERE p.prosecdef AND has_function_privilege('anon', p.oid, 'EXECUTE'))::int anon_exec_definer
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prokind='f'`),
  anonDefinerNames: await q("SECURITY DEFINER functions anon can execute (names)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND p.prosecdef AND has_function_privilege('anon', p.oid, 'EXECUTE') ORDER BY 1`),
  rlsOff: await q("public tables with RLS disabled", `SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity ORDER BY 1`),
  rlsOffAnon: await q("RLS-disabled tables anon can read or write", `SELECT c.relname,
      has_table_privilege('anon', c.oid, 'SELECT') sel, has_table_privilege('anon', c.oid, 'INSERT') ins,
      has_table_privilege('anon', c.oid, 'UPDATE') upd, has_table_privilege('anon', c.oid, 'DELETE') del
    FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity
      AND (has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('anon', c.oid, 'INSERT') OR has_table_privilege('anon', c.oid, 'UPDATE') OR has_table_privilege('anon', c.oid, 'DELETE')) ORDER BY 1`),
  vri: await q("verse_recipe_instances RLS and grants (GAP 4)", `SELECT c.relrowsecurity rls, c.relforcerowsecurity forced,
      has_table_privilege('anon', c.oid, 'SELECT') anon_sel, has_table_privilege('anon', c.oid, 'INSERT') anon_ins,
      has_table_privilege('authenticated', c.oid, 'SELECT') auth_sel, has_table_privilege('service_role', c.oid, 'SELECT') svc_sel,
      (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='verse_recipe_instances')::int policies
    FROM pg_class c WHERE c.oid='public.verse_recipe_instances'::regclass`),
  anonPolicies: await q("policies that apply to anon or public", `SELECT tablename, policyname, cmd FROM pg_policies WHERE schemaname='public' AND (roles::text ~ 'anon' OR roles::text ~ 'public') ORDER BY 1,2`),
  roles: await q("login roles (names, attributes)", `SELECT rolname, rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolcanlogin AND rolname NOT LIKE 'pg_%' ORDER BY 1`),
  // D2 state
  policy: await q("active moderation policy: media scanning flags", `SELECT id, is_active, (config->'classifiers'->'mediaScanning') media_scanning, (config->'mediaSafety'->'reporting'->'enabled') reporting_enabled, created_at
    FROM moderation_policy_versions WHERE is_active ORDER BY created_at DESC LIMIT 2`),
  policyCols: await q("moderation_policy_versions columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='moderation_policy_versions' ORDER BY ordinal_position`),
  admissions: await q("media_admissions by state (counts)", `SELECT state, count(*)::int n FROM media_admissions GROUP BY 1 ORDER BY 1`),
  mediaJobs: await q("moderation_media_jobs by status (counts)", `SELECT status, count(*)::int n FROM moderation_media_jobs GROUP BY 1 ORDER BY 1`),
  cases: await q("child_safety_cases by state/report status/origin (counts)", `SELECT state, external_report_status, origin, count(*)::int n FROM child_safety_cases GROUP BY 1,2,3 ORDER BY 1,2,3`),
  holds: await q("safety_media_holds and preservations (counts)", `SELECT (SELECT count(*) FROM safety_media_holds)::int holds, (SELECT count(*) FROM child_safety_preservations)::int preservations, (SELECT count(*) FROM child_safety_preserved_media)::int preserved_media`),
  reports: await q("content_reports by reason (counts)", `SELECT reason_code, count(*)::int n FROM content_reports GROUP BY 1 ORDER BY 2 DESC`),
  minors: await q("accounts by age band (counts)", `SELECT age_band, is_minor, count(*)::int n FROM rora GROUP BY 1,2 ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./a-grants-rls-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 1500) : `ERR ${v.code} ${v.message}`);
