// Read-only: does essential_worker_v1 accept a new job name (claim inserts the
// state row) or require registration? Function shape only; no rows.
import fs from "node:fs";
import { withReadOnly } from "./ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  def: await q("essential_worker_v1 claim behaviour", `SELECT p.prosecdef, pg_get_function_identity_arguments(p.oid) args,
      position('INSERT INTO' in upper(pg_get_functiondef(p.oid))) > 0 AS inserts, position('ON CONFLICT' in upper(pg_get_functiondef(p.oid))) > 0 AS on_conflict,
      substring(pg_get_functiondef(p.oid) from '(?i)(insert into[^;]{0,200})') insert_text, substring(pg_get_functiondef(p.oid) from '(?i)(if[^;]{0,160}invalid_worker)') guard_text
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='essential_worker_v1'`),
  names: await q("registered essential names (count)", `SELECT count(*)::int n FROM essential_worker_state`),
}));
fs.writeFileSync(new URL("./essential-worker-def-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
for (const [k, v] of Object.entries(out.result)) console.log(k, v.ok ? JSON.stringify(v.rows) : `ERR ${v.code} ${v.message}`);
