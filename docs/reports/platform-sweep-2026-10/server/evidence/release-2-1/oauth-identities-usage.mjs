// Migration 21 prerequisite (owner decision 31 Oct, receipt apple-column-and-timers.md @95e50ded): prove from the LIVE catalog that
// nothing gives anon or authenticated a use of public.oauth_identities other than the table grants being revoked.
// Audit role, one READ ONLY transaction, catalog only (no row of the table is read).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  tableAcl: await q("acl", `SELECT g.rolname AS grantee, a.privilege_type AS priv FROM pg_class c
      CROSS JOIN LATERAL aclexplode(c.relacl) a LEFT JOIN pg_roles g ON g.oid=a.grantee
      WHERE c.oid='public.oauth_identities'::regclass ORDER BY 1,2`),
  columnAcls: await q("colacl", `SELECT count(*)::int AS n FROM pg_attribute WHERE attrelid='public.oauth_identities'::regclass AND attacl IS NOT NULL AND attnum>0`),
  rls: await q("rls", `SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE oid='public.oauth_identities'::regclass`),
  policies: await q("pol", `SELECT policyname, roles::text, cmd FROM pg_policies WHERE schemaname='public' AND tablename='oauth_identities' ORDER BY 1`),
  triggers: await q("trg", `SELECT tgname, tgenabled FROM pg_trigger WHERE tgrelid='public.oauth_identities'::regclass AND NOT tgisinternal ORDER BY 1`),
  functions: await q("fn", `SELECT n.nspname||'.'||p.proname AS fn, p.prosecdef AS definer,
      has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec, has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname NOT IN ('pg_catalog','information_schema') AND p.prosrc ILIKE '%oauth_identities%' ORDER BY 1`),
  views: await q("views", `SELECT n.nspname||'.'||c.relname AS v, c.relkind,
      has_table_privilege('anon', c.oid, 'SELECT') AS anon_sel, has_table_privilege('authenticated', c.oid, 'SELECT') AS auth_sel
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE c.relkind IN ('v','m') AND n.nspname NOT IN ('pg_catalog','information_schema') AND pg_get_viewdef(c.oid) ILIKE '%oauth_identities%'`),
  dependents: await q("deps", `SELECT d.classid::regclass::text AS kind, count(*)::int AS n FROM pg_depend d
      WHERE d.refobjid='public.oauth_identities'::regclass AND d.deptype='n' GROUP BY 1`),
  publications: await q("pub", `SELECT pubname FROM pg_publication_tables WHERE schemaname='public' AND tablename='oauth_identities'`),
  column: await q("col", `SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND table_name='oauth_identities' AND column_name='provider_refresh_token_enc'`),
  serverVersion: await q("ver", `SELECT current_setting('server_version') AS v`),
}));
fs.writeFileSync(new URL("./oauth-identities-usage-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : "ERR " + v.code + " " + v.message);
console.log("identity", out.sessionRole, out.readOnly);
