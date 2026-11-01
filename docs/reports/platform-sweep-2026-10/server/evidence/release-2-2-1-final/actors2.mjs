// Follow-up to actors.mjs: which kind of moderation event were the 3 in the window? Catalog first (column names and
// types of public.moderation_events), then sweep_audit.value_counts on enum/boolean columns only (no ids, no values).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PHONES = "2026-11-01T21:38:00Z";
const out = await withReadOnly(async (q) => {
  const cols = await q("cols", "SELECT a.attname::text n, format_type(a.atttypid, a.atttypmod) t, (t.typtype = 'e') is_enum FROM pg_attribute a JOIN pg_type t ON t.oid = a.atttypid WHERE a.attrelid = 'public.moderation_events'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum");
  const r = { columns: cols.ok ? cols.rows : cols, counts: {} };
  for (const c of (cols.ok ? cols.rows : [])) {
    if (c.is_enum || c.t === "boolean") {
      const v = await q(`vc.${c.n}`, "SELECT * FROM sweep_audit.value_counts('public.moderation_events'::regclass, $1::name, 'created_at'::name, $2::timestamptz)", [c.n, PHONES]);
      r.counts[c.n] = v.ok ? Object.fromEntries(v.rows.map((x) => [x.value, Number(x.row_count)])) : `ERR ${v.code}`;
    }
  }
  return r;
});
fs.writeFileSync(new URL("./actors2-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify({ columns: out.result.columns.map((c) => `${c.n}:${c.t}${c.is_enum ? "(enum)" : ""}`), counts: out.result.counts }, null, 1));
