// PLATFORM-SWEEP release 2.2.1 final verification: was any person involved in the phone uploads' holds?
// Audit role only, one READ ONLY transaction, windowed row counts only (no ids, no values). The window starts at 21:38Z.
// Note: the column names are read from the catalog first; a table without a timestamp column is reported, not guessed.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PHONES = "2026-11-01T21:38:00Z";
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const t of ["moderation_events", "privilege_audit_log", "verse_moderation_actions"]) {
    const cols = await q(`cols.${t}`, "SELECT array_agg(attname::text ORDER BY attnum) c FROM pg_attribute WHERE attrelid = to_regclass($1) AND attnum > 0 AND NOT attisdropped AND atttypid IN ('timestamptz'::regtype, 'timestamp'::regtype)", [`public.${t}`]);
    const tcols = cols.ok ? (cols.rows[0].c || []) : [];
    const col = ["created_at", "occurred_at", "at", "recorded_at"].find((c) => tcols.includes(c));
    r[t] = { timestampColumns: tcols, windowColumn: col || null };
    if (col) {
      const n = await q(`n.${t}`, "SELECT sweep_audit.row_count($1::regclass, $2::name, $3::timestamptz) AS n", [`public.${t}`, col, PHONES]);
      r[t].sinceWindow = n.ok ? Number(n.rows[0].n) : `ERR ${n.code}`;
    }
  }
  return r;
});
fs.writeFileSync(new URL("./actors-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1), out.sessionRole, out.readOnly);
