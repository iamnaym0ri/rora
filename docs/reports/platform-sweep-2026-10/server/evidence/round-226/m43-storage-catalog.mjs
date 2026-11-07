// Round 2.2.6 PS-SAFE-DB-116 (migration 43 vs live storage delete protection): read-only catalog facts, audit role
// only. The audit role has no USAGE on schema storage, so every read goes through the public system catalogs by OID
// (pg_class, pg_trigger, pg_proc, pg_policy, pg_constraint, pg_auth_members, pg_db_role_setting) and the privilege
// inquiry functions. Names, booleans, md5 digests and counts only; no row of any storage table is read.
import fs from "node:fs";
process.env.RORA_SWEEP_REQUIRE_AUDIT_ROLE = "1";
const { withReadOnly } = await import("../catalog/ro-client.mjs");
const rel = `SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname IN ('buckets','objects')`;
const out = await withReadOnly(async (q) => ({
  triggers: await q("storage.buckets/objects triggers: name, table, enabled, statement-level, BEFORE DELETE, function, md5(def)",
    `SELECT c.relname tbl, t.tgname, t.tgenabled::text enabled, (t.tgtype & 1) = 0 AS statement_level,
            (t.tgtype & 2) <> 0 AS before, (t.tgtype & 8) <> 0 AS on_delete, p.proname fn, md5(pg_get_triggerdef(t.oid)) def_md5
       FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_proc p ON p.oid=t.tgfoid
      WHERE t.tgrelid IN (${rel}) AND NOT t.tgisinternal ORDER BY 1,2`),
  protectDelete: await q("storage.protect_delete(): md5 of its source, language, security definer, owner",
    `SELECT p.proname, l.lanname, p.prosecdef, pg_get_userbyid(p.proowner) owner, md5(p.prosrc) src_md5
       FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname='storage' AND p.proname='protect_delete'`),
  privileges: await q("table privileges of the migration identity and the API roles on storage.buckets/objects",
    `SELECT c.relname tbl, r.rolname,
            has_table_privilege(r.oid, c.oid, 'SELECT') sel, has_table_privilege(r.oid, c.oid, 'INSERT') ins,
            has_table_privilege(r.oid, c.oid, 'UPDATE') upd, has_table_privilege(r.oid, c.oid, 'DELETE') del
       FROM pg_class c CROSS JOIN pg_roles r
      WHERE c.oid IN (${rel}) AND r.rolname IN ('postgres','anon','authenticated','service_role') ORDER BY 1,2`),
  policies: await q("policies on storage.buckets/objects (count per table)",
    `SELECT c.relname tbl, count(p.oid)::int n FROM pg_class c LEFT JOIN pg_policy p ON p.polrelid=c.oid WHERE c.oid IN (${rel}) GROUP BY 1 ORDER BY 1`),
  bucketReferences: await q("constraints referencing storage.buckets (table and constraint names, on-delete action)",
    `SELECT cr.relname tbl, k.conname, k.confdeltype::text on_delete FROM pg_constraint k JOIN pg_class cr ON cr.oid=k.conrelid
      WHERE k.contype='f' AND k.confrelid=(SELECT c.oid FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='storage' AND c.relname='buckets') ORDER BY 1,2`),
  // PS-SEC-DB-763 (iMac #2192): the complete SET-enabled closure, the same walk the corrected verify uses (the 22:24Z
  // run read only authenticator's DIRECT memberships). Cross-checked in m43-role-closure-catalog.mjs.
  authenticatorRoles: await q("verify targets: SET-enabled closure of authenticator and supabase_storage_admin (not through service_role), with BYPASSRLS flag and whether postgres can SET each",
    `WITH RECURSIVE reach(oid) AS (
       SELECT m.roleid FROM pg_auth_members m JOIN pg_roles s ON s.oid = m.member
        WHERE s.rolname IN ('authenticator', 'supabase_storage_admin') AND m.set_option
       UNION
       SELECT m.roleid FROM pg_auth_members m JOIN reach x ON m.member = x.oid JOIN pg_roles p ON p.oid = x.oid
        WHERE m.set_option AND p.rolname <> 'service_role')
     SELECT g.rolname, g.rolbypassrls, pg_has_role('postgres', g.oid, 'SET') postgres_can_set,
            has_schema_privilege(g.oid, 'storage'::regnamespace, 'USAGE') storage_usage
       FROM reach x JOIN pg_roles g ON g.oid = x.oid ORDER BY 1`),
  operatorRoles: await q("roles postgres is a member of (names) and its superuser/BYPASSRLS flags",
    `SELECT (SELECT array_agg(r.rolname ORDER BY r.rolname) FROM pg_auth_members m JOIN pg_roles r ON r.oid=m.roleid
              WHERE m.member=o.oid) member_of, o.rolsuper, o.rolbypassrls FROM pg_roles o WHERE o.rolname='postgres'`),
  serverVersion: await q("server version number", `SELECT current_setting('server_version_num') v`),
  operatorCanSetRole: await q("can postgres SET ROLE to each API role (PG16+ SET option) and is it a member",
    `SELECT r rolname, pg_has_role('postgres', r, 'MEMBER') member, pg_has_role('postgres', r, 'SET') can_set
       FROM unnest(ARRAY['anon','authenticated','service_role']) r ORDER BY 1`),
  allowDeleteDefaults: await q("database/role defaults that mention storage.allow_delete_query (count, and how many set it true)",
    `SELECT count(*)::int entries, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM unnest(s.setconfig) x WHERE x='storage.allow_delete_query=true'))::int set_true
       FROM pg_db_role_setting s WHERE EXISTS (SELECT 1 FROM unnest(s.setconfig) x WHERE x LIKE 'storage.allow_delete_query=%')`),
}));
fs.writeFileSync(new URL("./m43-storage-catalog-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? `${v.rowCount} rows` : `ERR ${v.code} ${v.message}`);
console.log("identity", out.identity, out.sessionRole, "readOnly", out.readOnly);
