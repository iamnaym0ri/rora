// PLATFORM-SWEEP 2.2.4 (070): the live verse_resources catalog the deleted-resource scrub must satisfy. Read-only
// (audit role): every column with its type, NOT NULL and default; every CHECK constraint (definition, validated);
// every trigger on the table. Catalog facts only; no row is read.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => ({
  columns: (await q("cols", `SELECT a.attname::text c, format_type(a.atttypid, a.atttypmod) t, a.attnotnull nn, pg_get_expr(d.adbin, d.adrelid) def
     FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'public.verse_resources'::regclass AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`)).rows,
  checks: (await q("chk", `SELECT conname::text n, contype::text k, convalidated v, pg_get_constraintdef(oid) d, md5(pg_get_constraintdef(oid)) m
     FROM pg_constraint WHERE conrelid = 'public.verse_resources'::regclass ORDER BY conname`)).rows,
  triggers: (await q("tg", `SELECT tgname::text n, tgtype::int t, tgenabled e, tgfoid::regproc::text f FROM pg_trigger
     WHERE tgrelid = 'public.verse_resources'::regclass AND NOT tgisinternal ORDER BY tgname`)).rows,
}));
fs.writeFileSync(new URL("./resource-catalog-30.json", import.meta.url), JSON.stringify({ startedAt: s.startedAt, sessionRole: s.sessionRole, ...s.result }, null, 1) + "\n");
console.log(JSON.stringify(s.result, null, 0));
