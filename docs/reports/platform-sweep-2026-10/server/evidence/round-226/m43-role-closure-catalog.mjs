// Round 2.2.6 PS-SEC-DB-763 (iMac #2192 on 1526317c): the COMPLETE set of roles the API connection roles can
// SET ROLE to on live, read-only, audit role only. PostgreSQL 16+ allows SET ROLE through any chain of memberships
// whose SET option is true (independent of INHERIT), so a direct pg_auth_members lookup is not the closure.
// Two independent derivations: (1) a recursive walk of SET-enabled pg_auth_members edges; (2) pg_has_role(.., 'SET')
// over every role. Seeds: authenticator (PostgREST) and supabase_storage_admin (the Storage API's connection role).
// Role names, flags and counts only.
import fs from "node:fs";
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = "1";
const { withReadOnly } = await import("../catalog/ro-client.mjs");
const walk = (seed) => `WITH RECURSIVE reach(oid, via) AS (
    SELECT m.roleid, ARRAY[m.roleid] FROM pg_auth_members m WHERE m.member = (SELECT oid FROM pg_roles WHERE rolname = '${seed}') AND m.set_option
    UNION
    SELECT m.roleid, r.via || m.roleid FROM pg_auth_members m JOIN reach r ON m.member = r.oid
     WHERE m.set_option AND NOT m.roleid = ANY(r.via))
  SELECT g.rolname, g.rolbypassrls, g.rolsuper, bool_and(array_length(r.via, 1) = 1) AS direct_only,
         bool_or(NOT ((SELECT oid FROM pg_roles WHERE rolname = 'service_role') = ANY(r.via[1:array_length(r.via, 1) - 1]))) AS reachable_without_service_role,
         pg_has_role('postgres', g.oid, 'SET') AS postgres_can_set
    FROM reach r JOIN pg_roles g ON g.oid = r.oid GROUP BY g.rolname, g.rolbypassrls, g.rolsuper, g.oid ORDER BY 1`;
const viaHasRole = (seed) => `SELECT r.rolname FROM pg_roles r WHERE r.rolname <> '${seed}' AND pg_has_role('${seed}', r.oid, 'SET') ORDER BY 1`;
const out = await withReadOnly(async (q) => ({
  seeds: await q("seed roles exist, with login/superuser/BYPASSRLS flags",
    `SELECT rolname, rolcanlogin, rolsuper, rolbypassrls FROM pg_roles WHERE rolname IN ('authenticator','supabase_storage_admin') ORDER BY 1`),
  authenticatorWalk: await q("authenticator: SET-enabled membership closure (recursive walk)", walk("authenticator")),
  authenticatorHasRole: await q("authenticator: every role pg_has_role(..,'SET') is true for", viaHasRole("authenticator")),
  storageAdminWalk: await q("supabase_storage_admin: SET-enabled membership closure (recursive walk)", walk("supabase_storage_admin")),
  storageAdminHasRole: await q("supabase_storage_admin: every role pg_has_role(..,'SET') is true for", viaHasRole("supabase_storage_admin")),
  apiRoleMemberships: await q("memberships OF anon/authenticated/service_role (the next hop), with SET/INHERIT options",
    `SELECT u.rolname member, g.rolname granted, m.set_option, m.inherit_option FROM pg_auth_members m JOIN pg_roles u ON u.oid=m.member JOIN pg_roles g ON g.oid=m.roleid
      WHERE u.rolname IN ('anon','authenticated','service_role') ORDER BY 1,2`),
}));
fs.writeFileSync(new URL("./m43-role-closure-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
console.log("identity", out.identity, out.sessionRole, "readOnly", out.readOnly, out.startedAt);
