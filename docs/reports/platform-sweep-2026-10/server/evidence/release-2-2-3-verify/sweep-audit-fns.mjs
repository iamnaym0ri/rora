// Read-only: the sweep_audit helper signatures and the value_counts allow-list (catalog source only, audit role).
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const who = (await q("who", "SELECT current_user u, current_setting('transaction_read_only') ro")).rows[0];
  const fns = await q("fns", "SELECT p.oid::regprocedure::text sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='sweep_audit' ORDER BY 1");
  const vc = await q("vc", "SELECT pg_get_functiondef(p.oid) d FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='sweep_audit' AND p.proname IN ('value_counts','row_count')");
  return { who, fns: fns.rows, defs: vc.ok ? vc.rows.map((r) => r.d) : vc };
});
console.log(JSON.stringify(s.result, null, 1));
