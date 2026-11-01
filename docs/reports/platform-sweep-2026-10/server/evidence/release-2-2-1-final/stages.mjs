// Are the 2 live 'stored' upload stages the grant smoke residue or phone orphans? Windowed counts per status only (created_at windows).
// 19:00:16Z and 20:04:27Z, cleaned by the stage cleaner after 24 h) or phone orphans? Windowed counts per status only.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const W = { since_1101: "2026-11-01T00:00:00Z", since_0030: "2026-11-01T00:30:00Z", since_0100: "2026-11-01T01:00:00Z", since_0200: "2026-11-01T02:00:00Z", since_0400: "2026-11-01T04:00:00Z", since_0600: "2026-11-01T06:00:00Z", since_0800: "2026-11-01T08:00:00Z", since_1000: "2026-11-01T10:00:00Z", since_1101_12: "2026-11-01T12:00:00Z" };
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [k, at] of Object.entries(W)) {
    const v = await q(k, "SELECT * FROM sweep_audit.value_counts('public.media_upload_stages'::regclass, 'status'::name, 'created_at'::name, $1::timestamptz)", [at]);
    r[k] = v.ok ? Object.fromEntries(v.rows.map((x) => [x.value, Number(x.row_count)])) : `ERR ${v.code}`;
  }
  return r;
});
fs.writeFileSync(new URL("./stages-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result));
