// Read-only (audit role): date the whole-table pending_review subject states by created_at / updated_at windows (counts only).
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const out = {};
  for (const [col, at] of [["created_at", "2026-09-01T00:00:00Z"], ["created_at", "2026-10-01T00:00:00Z"], ["created_at", "2026-10-28T00:00:00Z"], ["created_at", "2026-11-01T00:00:00Z"], ["updated_at", "2026-11-01T00:00:00Z"], ["updated_at", "2026-11-02T17:00:00Z"]]) {
    const r = await q(`${col}>=${at}`, "SELECT value, row_count::bigint n FROM sweep_audit.value_counts('public.moderation_subject_state'::regclass, 'decision_state', $1, $2::timestamptz)", [col, at]);
    out[`decision_state, ${col} >= ${at}`] = r.ok ? Object.fromEntries(r.rows.map((x) => [x.value, Number(x.n)])) : { code: r.code };
  }
  return out;
});
fs.writeFileSync(new URL("./queue-dates.txt", import.meta.url), JSON.stringify({ startedAt: s.startedAt, sessionRole: s.sessionRole, ...s.result }, null, 1) + "\n");
console.log(JSON.stringify(s.result, null, 1));
