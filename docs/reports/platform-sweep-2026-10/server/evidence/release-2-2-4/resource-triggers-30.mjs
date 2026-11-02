// PLATFORM-SWEEP 2.2.4 (070): the live source of every trigger function on verse_resources (catalog source only,
// audit role), and each trigger's column list, to see what the scrub's UPDATE will fire once the NOT NULL no longer
// stops it. No row is read.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => (await q("t", `SELECT t.tgname::text n, t.tgtype::int ty, t.tgfoid::regproc::text f,
    coalesce((SELECT array_agg(a.attname::text) FROM pg_attribute a WHERE a.attrelid = t.tgrelid AND a.attnum = ANY (t.tgattr::int2[])), '{}') cols,
    md5(pg_get_functiondef(t.tgfoid)) m, pg_get_functiondef(t.tgfoid) d
  FROM pg_trigger t WHERE t.tgrelid = 'public.verse_resources'::regclass AND NOT t.tgisinternal ORDER BY 1`)).rows);
fs.writeFileSync(new URL("./resource-triggers-30.json", import.meta.url), JSON.stringify({ startedAt: s.startedAt, sessionRole: s.sessionRole, triggers: s.result }, null, 1) + "\n");
for (const t of s.result) console.log(`== ${t.n} type=${t.ty} cols=${JSON.stringify(t.cols)} fn=${t.f} md5=${t.m} (${t.d.length} chars)`);
