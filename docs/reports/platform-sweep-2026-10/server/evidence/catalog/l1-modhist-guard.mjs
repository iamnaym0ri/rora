// PLATFORM-SWEEP 02 pre-check (read-only): which functions mutate the three
// history tables, are they SECURITY DEFINER, and who owns them. Names only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const RX = "(update|delete\\s+from|truncate)\\s+(public\\.)?(moderation_events|privilege_audit_log|verse_moderation_actions)\\M";
const out = await withReadOnly(async (q) => ({
  mutators: await q("functions mutating history", `SELECT p.proname, p.prosecdef secdef, pg_get_userbyid(p.proowner) owner
     FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND p.prokind='f' AND pg_get_functiondef(p.oid) ~* $1 ORDER BY 1`, [RX]),
  invokerMutators: await q("invoker mutators (any)", `SELECT p.proname,
      has_function_privilege('anon', p.oid, 'EXECUTE') anon_x, has_function_privilege('authenticated', p.oid, 'EXECUTE') auth_x,
      has_function_privilege('service_role', p.oid, 'EXECUTE') service_x
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND NOT p.prosecdef AND p.prokind='f' AND pg_get_functiondef(p.oid) ~* $1`, [RX]),
  guard02: await q("02 guard (must be empty)", `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='public' AND NOT p.prosecdef AND p.prokind='f'
      AND (has_function_privilege('anon', p.oid, 'EXECUTE') OR has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('service_role', p.oid, 'EXECUTE'))
      AND pg_get_functiondef(p.oid) ~* $1`, [RX]),
  tableOwners: await q("table owners", `SELECT c.relname, pg_get_userbyid(c.relowner) owner FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
    WHERE n.nspname='public' AND c.relname IN ('moderation_events','privilege_audit_log','verse_moderation_actions','moderation_subject_state','child_safety_cases','child_safety_preserved_media') ORDER BY 1`),
  policies: await q("policies", `SELECT tablename, policyname, cmd, roles::text FROM pg_policies WHERE schemaname='public' AND tablename IN ('moderation_events','privilege_audit_log','verse_moderation_actions','moderation_subject_state') ORDER BY 1,2`),
  roraCols: await q("rora snapshot columns present", `SELECT column_name FROM information_schema.columns WHERE table_schema='public' AND table_name='rora'
    AND column_name IN ('id','username','name','email','email_enc','email_verified','created_via','created_at','last_login_at','age_band','is_minor') ORDER BY 1`),
}));
fs.writeFileSync(new URL("./l1-modhist-guard-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
