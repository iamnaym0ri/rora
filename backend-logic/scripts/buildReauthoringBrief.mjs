#!/usr/bin/env node
/**
 * Build the re-authoring brief for the EXISTING canonical vocabulary.
 *
 *   node scripts/buildReauthoringBrief.mjs --out=../docs/reports/canonical-reauthoring-brief.md
 *
 * ─── Why a second brief ─────────────────────────────────────────────────────
 *
 * The first brief (`canonical-prompt-authoring-brief.md`) covers 60 NEW
 * aesthetics found by clustering the images the vocabulary fails to serve.
 * This one covers the 40 that already exist, and it is a different job with a
 * different failure mode:
 *
 *   33 have source prompts in `aestheticBuilder/expand_canonicals.py`. Those
 *      bundles WORK — they passed pairwise validation and they label live
 *      content. The job is refinement, and the danger is DRIFT: a refined
 *      `alt` that no longer labels the images `alt` currently labels has been
 *      broken, not improved.
 *
 *    6 have no source prompts anywhere — goth, grunge, pink, scene, softgirl,
 *      y2k. These are the legacy originals. Nobody can say what they mean,
 *      only what they currently match. They need full authoring, and because
 *      their definitions are unknown their CURRENT LABELS ARE NOT EVIDENCE OF
 *      CORRECTNESS — they are evidence of what an undocumented vector happens
 *      to attract. This script pulls real images for each so the author can
 *      judge coherence rather than trust the label.
 */
import "dotenv/config";
import pg from "pg";
import fs from "node:fs";

const arg = (n, d) => process.argv.find((a) => a.startsWith(`--${n}=`))?.split("=").slice(1).join("=") ?? d;
const OUT = arg("out", "../docs/reports/canonical-reauthoring-brief.md");
const SAMPLES = Number(arg("samples", 8));
const PY = arg("py", "../aestheticBuilder/expand_canonicals.py");

const url = String(process.env.DATABASE_URL || "").trim();
if (!url) { console.error("DATABASE_URL is not set."); process.exit(2); }
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: true }, connectionTimeoutMillis: 30000 });
await client.connect();

// ── Existing prompt bundles, parsed out of the Python source ───────────────
const pySrc = fs.readFileSync(PY, "utf8");
function parseBundles(src) {
  const out = {};
  const re = /\{\s*"seed_key":\s*"([a-z_]+)",\s*"title":\s*"([^"]*)",\s*"positive":\s*\[([\s\S]*?)\],\s*"negative":\s*\[([\s\S]*?)\],\s*"tags":\s*\[([\s\S]*?)\],?\s*\}/g;
  const strs = (block) => [...block.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]);
  let m;
  while ((m = re.exec(src)) !== null) {
    out[m[1]] = { key: m[1], title: m[2], positive: strs(m[3]), negative: strs(m[4]), tags: strs(m[5]) };
  }
  return out;
}
const bundles = parseBundles(pySrc);

// ── The live vocabulary ────────────────────────────────────────────────────
const { rows: canon } = await client.query(`
  select seed_key, title, coalesce(cardinality(seed_tags),0) tag_count
  from verse_aesthetics_seed
  where verse_type='aesthetics' and kind='canonical' and is_active=true
    and (meta->>'promoted_run_id') is null
  order by seed_key`);

// How much live content each one carries. A canonical with a large share is
// one whose refinement moves the most user-visible ground.
const { rows: usage } = await client.query(`
  select top_aesthetic k, count(*)::int n
  from verse_feed_post_features
  where verse_type='aesthetics' and top_aesthetic is not null
  group by 1`);
const usageBy = Object.fromEntries(usage.map((r) => [r.k, r.n]));

// Nearest canonical neighbours, per canonical — the measured evidence for
// which two aesthetics each one's negatives must push against.
const { rows: near } = await client.query(`
  select a.seed_key k,
         string_agg(b.seed_key || ' (' || round((1 - (a.seed_emb <=> b.seed_emb))::numeric, 3) || ')',
                    ', ' order by (a.seed_emb <=> b.seed_emb) asc) neighbours
  from verse_aesthetics_seed a
  join lateral (
    select b.seed_key, b.seed_emb from verse_aesthetics_seed b
    where b.verse_type='aesthetics' and b.kind='canonical' and b.is_active=true
      and b.seed_key <> a.seed_key and b.seed_emb is not null
      and (b.meta->>'promoted_run_id') is null
    order by a.seed_emb <=> b.seed_emb asc limit 4
  ) b on true
  where a.verse_type='aesthetics' and a.kind='canonical' and a.is_active=true
    and a.seed_emb is not null and (a.meta->>'promoted_run_id') is null
  group by 1`);
const nearBy = Object.fromEntries(near.map((r) => [r.k, r.neighbours]));

// ── Image evidence for the six with no recoverable definition ──────────────
const ORPHANS = ["goth", "grunge", "pink", "scene", "softgirl", "y2k"];
const BUCKET = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "")
  + "/storage/v1/object/public/" + (process.env.SUPABASE_MEDIA_BUCKET || "rora-media") + "/";

const evidence = {};
for (const key of ORPHANS) {
  // Spread across the similarity range, not just the top: an author judging
  // whether a label is COHERENT needs to see its edges, and the strongest
  // matches all look right by construction.
  const { rows } = await client.query(`
    with labelled as (
      select f.asset_id, f.img_emb, f.top_aesthetic_sim sim,
             coalesce(a.image_url, a.thumb_url) img
      from verse_seed_asset_features f
      join verse_seed_assets a on a.id = f.asset_id
      where f.verse_type='aesthetics' and f.top_aesthetic = $1
        and f.img_emb is not null and coalesce(a.image_url, a.thumb_url) is not null
    ),
    ranked as (select *, ntile($2) over (order by sim desc nulls last) bucket from labelled)
    select distinct on (bucket) bucket, img, round(sim::numeric, 3) sim
    from ranked order by bucket, sim desc`, [key, SAMPLES]);

  // Is what this labels ONE thing, or several? Mean pairwise similarity among
  // its own members answers that directly.
  const { rows: coh } = await client.query(`
    with s as (
      select img_emb from verse_seed_asset_features
      where verse_type='aesthetics' and top_aesthetic = $1 and img_emb is not null limit 120
    )
    select count(*)::int n,
           round(avg(1 - (a.img_emb <=> b.img_emb))::numeric, 3) mean_pairwise
    from s a join s b on a.img_emb <> b.img_emb`, [key]);

  evidence[key] = {
    images: rows,
    labelled: usageBy[key] ?? 0,
    coherence: coh[0]?.mean_pairwise ?? null,
    compared: coh[0]?.n ?? 0,
  };
  process.stdout.write(`\r  evidence ${Object.keys(evidence).length}/${ORPHANS.length}`);
}
process.stdout.write("\n");
await client.end();
fs.writeFileSync("/tmp/reauthor-data.json", JSON.stringify({ canon, bundles, usageBy, nearBy, evidence }, null, 1));
console.log(`collected: ${canon.length} canonicals, ${Object.keys(bundles).length} bundles, ${ORPHANS.length} evidence sets`);
console.log("data cached at /tmp/reauthor-data.json — run with --render to build the document");
