// PLATFORM-SWEEP release 2.2.3 (exec server-mvyw2q0i-htwhd), 069 extension: pin the admitted_at window of the one live
// awaiting_review admission against the grant smoke ledger (counts per state only; no ids). Audit role, READ ONLY.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const EDGES = ["2026-11-02T04:51:00Z", "2026-11-02T04:51:56Z", "2026-11-02T04:52:03Z", "2026-11-02T04:52:35Z", "2026-11-02T04:52:46Z", "2026-11-02T04:53:00Z"];
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const e of EDGES) {
    const x = await q(e, "SELECT * FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'state', 'admitted_at', $1::timestamptz)", [e]);
    r[`since ${e}`] = x.ok ? Object.fromEntries(x.rows.map((y) => [y.value, Number(y.row_count)])) : x.message;
  }
  return r;
});
fs.writeFileSync(new URL("./stale-admission-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1));
