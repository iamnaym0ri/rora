// 071 sizing: posts per persona (aggregate only; no ids). READ ONLY.
import { withReadOnly } from "../catalog/ro-client.mjs";
const out = await withReadOnly(async (q) => ({
  sizes: await q("sizes", "SELECT count(*)::int personas, max(c)::int max_posts, (percentile_disc(0.9) WITHIN GROUP (ORDER BY c))::int p90, sum(c)::int total FROM (SELECT count(*) c FROM public.rora_posts GROUP BY verse_subaccount_id) s"),
}));
console.log(JSON.stringify(out, null, 1));
