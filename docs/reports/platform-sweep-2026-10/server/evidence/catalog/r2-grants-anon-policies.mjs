// Read-only: the permissive policies that would let anon (roles anon or public)
// write, and whether each one's expression is unconditional (catalog text only).
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => q("anon-covering write policies (table, policy, command, unconditional?, references auth.uid/role)",
  `SELECT tablename, policyname, cmd, roles::text[] roles,
          (coalesce(qual,'true') ~ '^\\s*\\(?true\\)?\\s*$' AND coalesce(with_check,'true') ~ '^\\s*\\(?true\\)?\\s*$') AS unconditional,
          (coalesce(qual,'')||coalesce(with_check,'')) ~ '(auth\\.uid|auth\\.role|current_setting|get_app_user_id)' AS identity_bound
     FROM pg_policies WHERE schemaname='public' AND permissive='PERMISSIVE'
      AND cmd IN ('INSERT','UPDATE','DELETE','ALL') AND (roles @> ARRAY['anon']::name[] OR roles @> ARRAY['public']::name[])
    ORDER BY 1, 2`));
const r = out.result;
fs.writeFileSync(new URL("./r2-grants-anon-policies-results.json", import.meta.url), JSON.stringify({ startedAt: out.startedAt, readOnly: out.readOnly, result: r.ok ? { rowCount: r.rowCount, rows: r.rows } : { error: r.code } }, null, 1) + "\n");
console.log(out.readOnly, r.rowCount); for (const x of r.rows || []) console.log(x.tablename, x.cmd, JSON.stringify(x.roles), 'unconditional=' + x.unconditional, 'identity=' + x.identity_bound);
