// PLATFORM-SWEEP release 2.2.3 (server-fix-release exec server-mvyw2q0i-htwhd, 2 Nov 2026), PS-FUNC-IOS-732 sibling
// audit (Postgres ARE: \\y is the word boundary): which LIVE public functions compare a verse_id to a persona's raw verse_id (the 732 class). Catalog only
// (pg_proc.prosrc); prints function names and match counts, never bodies. Audit role, one READ ONLY transaction.
import fs from "node:fs";
import { withReadOnly } from "../catalog/ro-client.mjs";
const PATTERNS = {
  raw_persona_join: "[a-z_]+\\.verse_id\\s*=\\s*(a|sa|sub|seat|persona|s)\\.verse_id\\y|\\y(a|sa|sub|persona)\\.verse_id\\s*=\\s*[a-z_]+\\.verse_id",
};
const out = await withReadOnly(async (q) => {
  const r = {};
  for (const [k, re] of Object.entries(PATTERNS)) {
    const x = await q(k, `SELECT p.oid::regprocedure::text sig, (SELECT count(*) FROM regexp_matches(p.prosrc, $1, 'g')) hits,
        md5(pg_get_functiondef(p.oid)) md5
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.prokind='f' AND p.prosrc ~ $1 ORDER BY 1`, [re]);
    r[k] = x.ok ? x.rows.map((row) => ({ sig: row.sig, hits: Number(row.hits), md5: row.md5 })) : { code: x.code, message: x.message };
  }
  return r;
});
fs.writeFileSync(new URL("./sibling-audit-results.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
console.log(JSON.stringify(out.result, null, 1), out.sessionRole, out.readOnly);
