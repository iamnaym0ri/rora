// PLATFORM-SWEEP §6 A: effective anon access through RLS policies (read-only).
// Policy predicates are schema code; no row is read.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  policies: await q("anon/public policies with predicates and anon grants", `SELECT p.tablename, p.policyname, p.cmd, p.roles::text roles,
      left(coalesce(p.qual, ''), 200) qual, left(coalesce(p.with_check, ''), 200) with_check,
      has_table_privilege('anon', ('public.'||p.tablename)::regclass, 'SELECT') anon_sel,
      has_table_privilege('anon', ('public.'||p.tablename)::regclass, 'INSERT') anon_ins,
      has_table_privilege('anon', ('public.'||p.tablename)::regclass, 'UPDATE') anon_upd,
      has_table_privilege('anon', ('public.'||p.tablename)::regclass, 'DELETE') anon_del
    FROM pg_policies p WHERE p.schemaname='public' AND (p.roles::text ~ 'anon' OR p.roles::text ~ 'public') ORDER BY 1,2`),
  definerArgs: await q("anon-executable definer helpers: signatures", `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, pg_get_function_result(p.oid) result
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.prosecdef AND has_function_privilege('anon', p.oid, 'EXECUTE') ORDER BY 1`),
  authUid: await q("auth.uid / auth.role exist", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='auth' AND p.proname IN ('uid','role','jwt') ORDER BY 1`),
  policyCfg: await q("active policy: media scanning flags", `SELECT version, is_active, policy_config->'classifiers' classifiers, policy_config->'mediaSafety'->'reporting' reporting, activated_at
    FROM moderation_policy_versions WHERE is_active ORDER BY activated_at DESC NULLS LAST LIMIT 1`),
  jobCols: await q("moderation_media_jobs columns", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='moderation_media_jobs' ORDER BY ordinal_position`),
}));
fs.writeFileSync(new URL("./a-anon-policies-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const r of out.result.policies.rows || []) console.log(r.tablename, '|', r.policyname, '|', r.cmd, r.roles, '| q:', r.qual.slice(0,90), '| c:', r.with_check.slice(0,60), '| anon', r.anon_sel, r.anon_ins, r.anon_upd, r.anon_del);
for (const k of ['definerArgs','authUid','policyCfg','jobCols']) { const v = out.result[k]; console.log(k, v.ok ? JSON.stringify(v.rows).slice(0, 1500) : `ERR ${v.code} ${v.message}`); }
