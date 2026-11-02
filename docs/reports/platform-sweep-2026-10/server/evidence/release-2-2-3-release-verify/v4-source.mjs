// Read-only (audit role): the live source of authorize_owned_media_v4 and media_resolve_verse_v1 (catalog source only),
// written to local files for the 732 trace; md5s are printed.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const s = await withReadOnly(async (q) => {
  const who = (await q("who", "SELECT current_user u, current_setting('transaction_read_only') ro")).rows[0];
  const v4 = (await q("v4", "SELECT pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure) d")).rows[0].d;
  const rv = await q("rv", "SELECT p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) d FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='media_resolve_verse_v1'");
  const oc = await q("oc", "SELECT attname::text c, format_type(atttypid,atttypmod) t FROM pg_attribute WHERE attrelid='public.owned_media_objects'::regclass AND attnum>0 AND NOT attisdropped ORDER BY attnum");
  return { who, v4, rv: rv.rows, oc: oc.rows };
});
fs.writeFileSync("/tmp/v223r/v4.sql", s.result.v4);
for (const r of s.result.rv) fs.appendFileSync("/tmp/v223r/resolve.sql", r.d + "\n");
console.log(JSON.stringify({ who: s.result.who, v4bytes: s.result.v4.length, resolveSigs: s.result.rv.map((r) => r.sig), ownedMediaColumns: s.result.oc.map((c) => `${c.c}:${c.t}`) }, null, 1));
