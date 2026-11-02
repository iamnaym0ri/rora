// Read-only (audit role, ONE READ ONLY transaction): when the one awaiting_review admission was admitted (windowed counts only).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const o = {};
  for (const [label, since] of [["since_2026-10-01", "2026-10-01T00:00:00Z"], ["since_2026-11-01", "2026-11-01T00:00:00Z"], ["since_r221_19:56Z", "2026-11-01T19:56:00Z"], ["since_grant_04:29Z", "2026-11-02T04:29:00Z"], ["since_phones_05:30Z", "2026-11-02T05:30:00Z"]]) {
    const r = await q(label, "SELECT * FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'state', 'admitted_at', $1::timestamptz)", [since]);
    o[label] = r.ok ? Object.fromEntries(r.rows.map((x) => [x.value, Number(x.row_count)])) : `${r.code} ${r.message}`;
    const h = await q(label + ".hold", "SELECT * FROM sweep_audit.value_counts('public.media_admissions'::regclass, 'hold_reason', 'admitted_at', $1::timestamptz)", [since]);
    o[label + ".hold_reason"] = h.ok ? Object.fromEntries(h.rows.map((x) => [x.value ?? "null", Number(x.row_count)])) : `${h.code} ${h.message}`;
  }
  return o;
});
fs.writeFileSync(new URL("./awaiting-results.json", import.meta.url), JSON.stringify(s, null, 2) + "\n");
console.log(JSON.stringify(s.result, null, 1), s.sessionRole, s.readOnly);
