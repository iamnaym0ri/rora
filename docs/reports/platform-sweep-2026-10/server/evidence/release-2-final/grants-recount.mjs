// 004/016/017 live recount (catalog only, audit role, READ ONLY): anon/authenticated write-class table privileges in public,
// and anon EXECUTE on the five helpers migration 10 revoked.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const HELPERS = ["has_active_subaccount_for_versetype(bigint,text)","is_active_chat_room_member(bigint,bigint)","is_active_verse_member(bigint,bigint)",
  "owns_verse_of_chat_room(bigint,bigint)","shares_active_user_created_verse(bigint,bigint,text)"];
const out = await withReadOnly(async (q) => ({
  writeGrants: await q("write", `
    SELECT g.rolname AS grantee, a.privilege_type AS priv, count(*)::int AS n
      FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace
      CROSS JOIN LATERAL aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
      JOIN pg_roles g ON g.oid=a.grantee
     WHERE ns.nspname='public' AND c.relkind IN ('r','p','v','m') AND g.rolname IN ('anon','authenticated')
       AND a.privilege_type IN ('INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER')
     GROUP BY 1,2 ORDER BY 1,2`),
  helperAnonExecute: await q("helpers", `
    SELECT p.oid::regprocedure::text AS fn, has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec, has_function_privilege('service_role', p.oid, 'EXECUTE') AS sr_exec
      FROM pg_proc p JOIN pg_namespace ns ON ns.oid=p.pronamespace WHERE ns.nspname='public' AND p.oid::regprocedure::text = ANY($1)`, [HELPERS.map(h => "public." + h).concat(HELPERS)]),
}));
fs.writeFileSync(new URL("./grants-recount-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
const w = out.result.writeGrants.rows; const tot = w.reduce((s, r) => s + r.n, 0);
console.log("identity", out.sessionRole, out.readOnly, "write-class total", tot, JSON.stringify(w));
console.log("helpers", JSON.stringify(out.result.helperAnonExecute.rows));
