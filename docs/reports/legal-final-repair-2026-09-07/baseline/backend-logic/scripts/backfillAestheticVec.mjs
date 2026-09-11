#!/usr/bin/env node
/**
 * Backfill `aesthetic_vec` — the taste distribution the tracker reads.
 *
 *   node scripts/backfillAestheticVec.mjs              # plan only
 *   node scripts/backfillAestheticVec.mjs --apply
 *
 * ─── Why this exists ───────────────────────────────────────────────────────
 *
 * The classifier writes `top_aesthetic` (scalar), `top_aesthetics` (top-k array)
 * and `top_aesthetic_sim` (top-1 similarity). The aesthetic tracker reads NONE of
 * those. It reads `aesthetic_vec`, a jsonb {aesthetic: weight} distribution — and
 * nothing in the pipeline has ever written it. Measured before this script:
 * 2,968 of 3,003 post rows held `{}`, and the 35 that held anything carried the
 * pre-expansion six-key vocabulary including the retired `pink`.
 *
 * So every classification improvement stopped short of the tracker. This closes
 * that gap and is the backfill half; the worker writes it going forward.
 *
 * ─── The weighting, and why not raw cosine ─────────────────────────────────
 *
 * Text-to-image cosines here occupy a narrow band (~0.20-0.40). Weighting by raw
 * similarity would hand a 0.30 top match and a 0.22 third place nearly equal
 * shares, which badly understates the winner.
 *
 * Instead each candidate is weighted by its margin ABOVE the classification
 * floor, then normalised:
 *
 *     weight_i = max(0, sim_i - FLOOR)      FLOOR = the live threshold, 0.20
 *
 * A post at (0.30, 0.28, 0.22) becomes (0.50, 0.40, 0.10) — genuinely ambiguous
 * between its top two, with a weak third. A post at (0.30, 0.21, 0.20) becomes
 * (0.91, 0.09, 0) — decisive. Anything at or below the floor contributes nothing,
 * which is the same rule the classifier applies, so the two agree by construction.
 */
import pg from "pg";
import fs from "node:fs";

const APPLY = process.argv.includes("--apply");
const FLOOR = Number(process.env.AESTHETIC_MATCH_THRESH ?? 0.20);
const TOPK = Number(process.env.AESTHETIC_TOPK ?? 3);
const BATCH = 500;

const url = fs.readFileSync(new URL("../.env", import.meta.url), "utf8")
  .match(/^DATABASE_URL=(.*)$/m)[1].trim();
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 25000 });

// Build the sparse vector for every row in one pass. The lateral picks each row's
// top-K seeds by cosine, the outer aggregate turns them into a normalised jsonb
// object. Rows whose best match sits at or below the floor get '{}' — explicitly,
// so "classified as nothing" is recorded rather than left as a stale prior value.
const SQL_BUILD = (table, idCol) => `
  with cand as (
    select f.${idCol} as id, s.seed_key, (1 - (f.img_emb <=> s.seed_emb)) as sim
    from ${table} f
    -- ORDER BY the derived similarity DESC, never seed_emb <=> f.img_emb ASC.
    -- verse_aesthetics_seed carries an IVFFlat index (vector_cosine_ops, lists=100)
    -- over ~100 rows, so each list holds about one vector. With pgvector's default
    -- ivfflat.probes = 1 an index-eligible ORDER BY scans a single list and returns
    -- near-random neighbours: measured on post 2077 it answered neon_ringmaster
    -- 0.2106 when the true nearest was horned_metal 0.2814. Ordering on a computed
    -- alias is not index-eligible, which forces the exact scan. On 100 rows that is
    -- microseconds, so there is nothing to reclaim by using the index.
    join lateral (
      select v.seed_key, v.seed_emb
      from verse_aesthetics_seed v
      where v.kind='canonical' and v.is_active=true and v.verse_type='aesthetics'
        and v.seed_emb is not null
      order by (1 - (v.seed_emb <=> f.img_emb)) desc, v.seed_key asc
      limit ${TOPK}
    ) s on true
    where f.verse_type='aesthetics' and f.img_emb is not null
  ),
  w as (select id, seed_key, greatest(0, sim - ${FLOOR}) as wt from cand),
  tot as (select id, sum(wt) as total from w group by id)
  select w.id,
         case when tot.total > 0
              then jsonb_object_agg(w.seed_key, round((w.wt / tot.total)::numeric, 6))
                   filter (where w.wt > 0)
              else '{}'::jsonb end as vec
  from w join tot on tot.id = w.id
  group by w.id, tot.total
`;

await client.connect();
console.log(`floor ${FLOOR}  top-k ${TOPK}  mode ${APPLY ? "APPLY" : "PLAN"}\n`);

for (const [table, idCol] of [["verse_feed_post_features", "post_id"], ["verse_seed_asset_features", "asset_id"]]) {
  const before = (await client.query(
    `select count(*)::int total,
            count(*) filter (where aesthetic_vec is null or aesthetic_vec='{}'::jsonb)::int empty
     from ${table} where verse_type='aesthetics'`)).rows[0];

  const { rows } = await client.query(SQL_BUILD(table, idCol));
  const nonEmpty = rows.filter((r) => Object.keys(r.vec).length);
  const sizes = nonEmpty.map((r) => Object.keys(r.vec).length);
  const tops = nonEmpty.map((r) => Math.max(...Object.values(r.vec).map(Number)));

  console.log(`${table}`);
  console.log(`  rows total          ${before.total}   (empty before: ${before.empty})`);
  console.log(`  vectors computed    ${rows.length}`);
  console.log(`  non-empty           ${nonEmpty.length}  (${(100 * nonEmpty.length / (rows.length || 1)).toFixed(1)}%)`);
  if (sizes.length) {
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    console.log(`  mean keys/vector    ${mean(sizes).toFixed(2)}`);
    console.log(`  mean top weight     ${mean(tops).toFixed(3)}   (1.0 = unambiguous, 0.33 = three-way tie)`);
    console.log(`  decisive (>=0.60)   ${tops.filter((t) => t >= 0.6).length}`);
    console.log(`  contested (<0.45)   ${tops.filter((t) => t < 0.45).length}`);
  }

  if (!APPLY) { console.log(`  -> plan only\n`); continue; }

  let written = 0;
  for (let i = 0; i < rows.length; i += BATCH) {
    const chunk = rows.slice(i, i + BATCH);
    await client.query(
      `update ${table} f set aesthetic_vec = v.vec, updated_at = now()
       from (select unnest($1::text[]) as id, unnest($2::jsonb[]) as vec) v
       where f.${idCol}::text = v.id::text and f.verse_type='aesthetics'`,
      [chunk.map((r) => String(r.id)), chunk.map((r) => JSON.stringify(r.vec))]);
    written += chunk.length;
    process.stdout.write(`\r  writing ${written}/${rows.length}`);
  }
  console.log(`\r  wrote ${written} rows${" ".repeat(20)}\n`);
}

if (APPLY) {
  const after = (await client.query(
    `select count(*)::int total,
            count(*) filter (where aesthetic_vec <> '{}'::jsonb)::int populated
     from verse_feed_post_features where verse_type='aesthetics'`)).rows[0];
  console.log(`VERIFIED: ${after.populated}/${after.total} post rows now carry a taste vector`);
}
await client.end();
