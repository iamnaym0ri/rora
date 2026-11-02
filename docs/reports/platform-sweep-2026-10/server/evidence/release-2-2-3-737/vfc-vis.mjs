// 737 audit: does the live candidate SQL apply post visibility on the instance (self-Verse) path? Function text only. READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  fns: await q("fns", "SELECT p.proname, md5(p.prosrc) md5, (SELECT array_agg(DISTINCT m[1]) FROM regexp_matches(p.prosrc, '(p\\.visibility[^\\n]{0,60})', 'g') m) vis_lines FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE '\\_vfc%' OR (n.nspname='public' AND p.proname='verse_feed_candidates_v1') ORDER BY 1"),
}));
for (const r of out.result.fns.rows || []) console.log(r.proname, r.md5, JSON.stringify(r.vis_lines));
console.log("identity", out.identity, out.readOnly);
