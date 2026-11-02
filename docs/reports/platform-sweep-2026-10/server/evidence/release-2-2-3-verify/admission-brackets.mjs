// Read-only (audit role): media_admissions timestamp columns, then state counts by time window (29's backfill and the smoke).
// Catalog facts and value_counts only; no row read, no value printed beyond status codes and counts.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const who = (await q("who", "SELECT current_user u, current_setting('transaction_read_only') ro")).rows[0];
  const cols = (await q("cols", "SELECT attname::text c, format_type(atttypid,atttypmod) t, attnotnull nn FROM pg_attribute WHERE attrelid='public.media_admissions'::regclass AND attnum>0 AND NOT attisdropped AND format_type(atttypid,atttypmod) LIKE 'timestamp%' ORDER BY attnum")).rows;
  const out = { who, cols, counts: {} };
  const vc = async (label, col, at) => { const r = await q(label, "SELECT value, row_count::bigint n FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'state', $1, $2::timestamptz)", [col, at]); out.counts[label] = r.ok ? Object.fromEntries(r.rows.map((x) => [x.value ?? "null", Number(x.n)])) : { code: r.code, message: r.message }; };
  const whole = await q("whole", "SELECT value, row_count::bigint n FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'state')");
  out.counts["state, whole table"] = whole.ok ? Object.fromEntries(whole.rows.map((x) => [x.value ?? "null", Number(x.n)])) : { code: whole.code };
  for (const c of cols) for (const at of ["2026-11-02T15:48:00Z", "2026-11-02T15:49:00Z", "2026-11-02T16:13:03Z"]) await vc(`state, ${c.c} >= ${at}`, c.c, at);
  return out;
});
fs.writeFileSync(new URL("./admission-brackets.txt", import.meta.url), JSON.stringify({ startedAt: s.startedAt, identity: s.identity, sessionRole: s.sessionRole, ...s.result }, null, 1) + "\n");
console.log(JSON.stringify(s.result, null, 1));
