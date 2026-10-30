// PLATFORM-SWEEP Round 2 grants (PS-SEC-DB-004/016/017; owner: "revoke
// anon/authenticated writes and the anon EXECUTE no client path needs, in one
// reviewed grant migration"). Read-only (§1.3): the live ACLs, RLS flags and
// policies that decide the revoke set. Names and privilege names only.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";

const out = await withReadOnly(async (q) => {
  const grants = await q("direct write-class grants to anon/authenticated on public relations",
    `SELECT c.relname, c.relkind::text kind, c.relrowsecurity rls, c.relforcerowsecurity force_rls, r.rolname grantee, a.privilege_type priv
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       CROSS JOIN LATERAL aclexplode(c.relacl) a JOIN pg_roles r ON r.oid = a.grantee
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p','v','m','f')
        AND r.rolname IN ('anon','authenticated') AND a.privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')
      ORDER BY 1, 5, 6`);
  const publicGrants = await q("write-class grants to PUBLIC on public relations (count)",
    `SELECT count(*)::int n FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace CROSS JOIN LATERAL aclexplode(c.relacl) a
      WHERE n.nspname='public' AND a.grantee = 0 AND a.privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')`);
  const policies = await q("policies on public tables (table, roles, command, permissive)",
    `SELECT tablename, roles::text[] roles, cmd, permissive FROM pg_policies WHERE schemaname = 'public' ORDER BY 1, 3`);
  const helpers = await q("the id-taking membership helpers: signature, definer, ACL grantees",
    `SELECT p.proname, pg_get_function_identity_arguments(p.oid) args, p.prosecdef definer,
            coalesce((SELECT array_agg(CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE r.rolname END ORDER BY 1)
                        FROM aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a LEFT JOIN pg_roles r ON r.oid = a.grantee
                       WHERE a.privilege_type = 'EXECUTE'), '{}') execute_grantees
       FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.proname IN ('get_app_user_id','has_active_subaccount_for_versetype','is_active_chat_room_member','is_active_verse_member','owns_verse_of_chat_room','shares_active_user_created_verse')
      ORDER BY 1, 2`);
  const helperUse = await q("policies whose expressions call those helpers (table, roles, command)",
    `SELECT tablename, roles::text[] roles, cmd FROM pg_policies WHERE schemaname='public'
      AND (coalesce(qual,'') ~ '(has_active_subaccount_for_versetype|is_active_chat_room_member|is_active_verse_member|owns_verse_of_chat_room|shares_active_user_created_verse)'
        OR coalesce(with_check,'') ~ '(has_active_subaccount_for_versetype|is_active_chat_room_member|is_active_verse_member|owns_verse_of_chat_room|shares_active_user_created_verse)') ORDER BY 1`);
  const helperCallers = await q("functions whose source calls those helpers (names only)",
    `SELECT p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname='public'
      AND p.prosrc ~ '(has_active_subaccount_for_versetype|is_active_chat_room_member|is_active_verse_member|owns_verse_of_chat_room|shares_active_user_created_verse)'
      AND p.proname NOT IN ('has_active_subaccount_for_versetype','is_active_chat_room_member','is_active_verse_member','owns_verse_of_chat_room','shares_active_user_created_verse') ORDER BY 1`);
  return { grants, publicGrants, policies, helpers, helperUse, helperCallers };
});
const strip = (v) => (v.ok ? { label: v.label, rowCount: v.rowCount, rows: v.rows } : { label: v.label, error: v.code, message: v.message });
const result = Object.fromEntries(Object.entries(out.result).map(([k, v]) => [k, strip(v)]));
fs.writeFileSync(new URL("./r2-grants-plan-results.json", import.meta.url), JSON.stringify({ startedAt: out.startedAt, readOnly: out.readOnly, result }, null, 1) + "\n");
const g = result.grants.rows || [];
console.log("readOnly", out.readOnly, "| write-class grant rows", g.length, "| tables", new Set(g.map((x) => x.relname)).size, "| PUBLIC", JSON.stringify(result.publicGrants.rows), "| policies", result.policies.rowCount);
console.log("kinds", JSON.stringify(g.reduce((m, x) => ((m[x.kind] = (m[x.kind] || 0) + 1), m), {})), "rls-off rels", [...new Set(g.filter((x) => !x.rls && x.kind !== "v").map((x) => x.relname))].join(","));
console.log("helpers", JSON.stringify(result.helpers.rows));
console.log("helperUse", JSON.stringify(result.helperUse.rows));
console.log("helperCallers", JSON.stringify(result.helperCallers.rows));
