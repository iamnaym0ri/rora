#!/usr/bin/env node
/**
 * Propose the aesthetics the vocabulary is MISSING.
 *
 *   node scripts/proposeCanonicalGaps.mjs cluster
 *   node scripts/proposeCanonicalGaps.mjs propose --target=60 --out=docs/canonical-gaps.md
 *
 * ─── What it does ───────────────────────────────────────────────────────────
 *
 * Two populations tell you the vocabulary is short, and they say different
 * things:
 *
 *   BELOW FLOOR  — nothing in the vocabulary comes close. Genuinely unclaimed
 *                  territory, and the strongest evidence for a new canonical.
 *   AMBIGUOUS    — two existing canonicals fit equally well. Usually means a
 *                  distinction the vocabulary has not drawn yet, sitting
 *                  BETWEEN two names rather than outside all of them.
 *
 * Both are clustered together, because a new canonical can fix either.
 *
 * The clustering is greedy and single-pass on purpose: this is a PROPOSAL for
 * a human to curate, not a decision. Precision here would be false comfort —
 * the real check is a person looking at the representative images.
 */
import "dotenv/config";
import pg from "pg";
import fs from "node:fs";

const MODE = String(process.argv[2] || "cluster").toLowerCase();
const arg = (n, d) => {
  const m = process.argv.find((a) => a.startsWith(`--${n}=`));
  return m ? m.split("=").slice(1).join("=") : d;
};

const LINK = Number(arg("link", 0.62));
const MIN_SIZE = Number(arg("minSize", 6));
const TARGET = Number(arg("target", 60));
const SAMPLE = Number(arg("sample", 4000));
const FLOOR = Number(arg("floor", 0.20));
const MARGIN = Number(arg("margin", 0.02));

const url = String(process.env.DATABASE_URL || "").trim();
if (!url) { console.error("DATABASE_URL is not set."); process.exit(2); }
const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: true } });
await client.connect();

// ── 1. The gap pool ────────────────────────────────────────────────────────
const { rows: pool } = await client.query(`
with sample as (
  select f.asset_id, f.img_emb, a.image_url, a.thumb_url, a.storage_object_key, a.source_url
  from verse_seed_asset_features f
  join verse_seed_assets a on a.id = f.asset_id
  where f.verse_type='aesthetics' and f.img_emb is not null
  order by f.asset_id limit $1
),
scored as (
  select s.asset_id, (1 - (s.img_emb <=> k.seed_emb)) sim, k.seed_key,
         row_number() over (partition by s.asset_id order by (1 - (s.img_emb <=> k.seed_emb)) desc) rn
  from sample s join verse_aesthetics_seed k
    on k.verse_type='aesthetics' and k.kind='canonical' and k.is_active=true
   and k.seed_emb is not null and (k.meta->>'promoted_run_id') is null
),
t2 as (
  select asset_id,
    max(sim) filter (where rn=1) s1, max(sim) filter (where rn=2) s2,
    max(seed_key) filter (where rn=1) near1, max(seed_key) filter (where rn=2) near2
  from scored where rn<=2 group by asset_id
)
select s.asset_id, s.img_emb::text emb, s.image_url, s.thumb_url, s.storage_object_key, s.source_url,
       t2.s1, t2.near1, t2.near2,
       case when t2.s1 < $2 then 'below_floor' else 'ambiguous' end as gap_kind
from sample s join t2 on t2.asset_id = s.asset_id
where t2.s1 < $2 or (t2.s1 >= $2 and (t2.s1 - t2.s2) < $3)
`, [SAMPLE, FLOOR, MARGIN]);

console.log(`gap pool: ${pool.length} assets  (below_floor + ambiguous)`);

// ── 2. Greedy clustering ───────────────────────────────────────────────────
const parse = (t) => {
  const v = String(t).slice(1, -1).split(",").map(Number);
  let n = 0; for (const x of v) n += x * x;
  n = Math.sqrt(n) || 1;
  return v.map((x) => x / n);
};
const items = pool.map((r) => ({ ...r, v: parse(r.emb) }));
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

function cluster(link) {
  const used = new Array(items.length).fill(false);
  const out = [];
  for (let i = 0; i < items.length; i++) {
    if (used[i]) continue;
    const members = [i];
    used[i] = true;
    for (let j = i + 1; j < items.length; j++) {
      if (used[j]) continue;
      if (dot(items[i].v, items[j].v) >= link) { members.push(j); used[j] = true; }
    }
    if (members.length >= MIN_SIZE) out.push(members);
  }
  return out.sort((a, b) => b.length - a.length);
}

if (MODE === "cluster") {
  console.log("\n link   clusters>=" + MIN_SIZE + "   covered   largest");
  for (const l of [0.55, 0.58, 0.60, 0.62, 0.65, 0.68]) {
    const cs = cluster(l);
    const covered = cs.reduce((n, c) => n + c.length, 0);
    console.log(
      "  " + l.toFixed(2) + "      " + String(cs.length).padStart(4) +
      "      " + String(covered).padStart(5) + "     " + String(cs[0]?.length ?? 0).padStart(4));
  }
  await client.end();
  process.exit(0);
}

// ── 3. Representatives + naming ────────────────────────────────────────────
const clusters = cluster(LINK).slice(0, TARGET);
console.log(`clustering at link=${LINK}: ${clusters.length} clusters (target ${TARGET})`);

const BUCKET_BASE = String(process.env.SUPABASE_URL || "").replace(/\/+$/, "")
  + "/storage/v1/object/public/" + (process.env.SUPABASE_MEDIA_BUCKET || "rora-media") + "/";

// Prefer a DIRECT image file. `source_page_url` is an HTML gallery page and
// the model cannot open it — passing one is how every naming call in the first
// run came back null.
function imageFor(it) {
  if (it.image_url && /^https?:/i.test(it.image_url)) return it.image_url;
  if (it.thumb_url && /^https?:/i.test(it.thumb_url)) return it.thumb_url;
  if (it.storage_object_key) return BUCKET_BASE + it.storage_object_key;
  if (it.source_url && /\.(jpe?g|png|webp|avif)(\?|$)/i.test(it.source_url)) return it.source_url;
  return null;
}

const { nameEmergentAesthetic } = await import("../verseArch/aestheticNaming/aestheticNamingService.js");

const proposals = [];
for (let ci = 0; ci < clusters.length; ci++) {
  const members = clusters[ci].map((i) => items[i]);
  // Representative = closest to the cluster centroid, i.e. the most typical
  // member rather than an arbitrary one.
  const dim = members[0].v.length;
  const centroid = new Array(dim).fill(0);
  for (const m of members) for (let d = 0; d < dim; d++) centroid[d] += m.v[d];
  let norm = 0; for (const x of centroid) norm += x * x;
  norm = Math.sqrt(norm) || 1;
  for (let d = 0; d < dim; d++) centroid[d] /= norm;
  const rep = members.reduce((best, m) => (dot(m.v, centroid) > dot(best.v, centroid) ? m : best), members[0]);

  const neighbours = [...new Set(members.flatMap((m) => [m.near1, m.near2]).filter(Boolean))].slice(0, 5);
  const img = imageFor(rep);
  let named = null;
  if (img) {
    named = await nameEmergentAesthetic({
      imageUrl: img,
      captions: [],
      nearestCanonical: neighbours.map((k) => ({ seed_key: k })),
      clusterSize: members.length,
    });
  }
  proposals.push({
    index: ci + 1,
    size: members.length,
    gapKinds: members.reduce((a, m) => ((a[m.gap_kind] = (a[m.gap_kind] || 0) + 1), a), {}),
    neighbours,
    image: img,
    named,
  });
  process.stdout.write(`\r  naming ${ci + 1}/${clusters.length}`);
}
process.stdout.write("\n");

// ── 4. The proposal document ───────────────────────────────────────────────
const OUT = arg("out", "docs/reports/canonical-gap-proposals.md");
const lines = [
  "# Canonical vocabulary gaps — proposals",
  "",
  `Generated ${new Date().toISOString().slice(0, 10)} from ${pool.length} assets the current 40 canonicals do not serve.`,
  "",
  "Each entry is a CLUSTER of images that sit outside the vocabulary (below the",
  "similarity floor) or between two existing names (ambiguous). The name, blurb",
  "and tags are drafted by the naming model from the representative image; the",
  "six positive prompts and two negative prompts are yours to write.",
  "",
  "Prompt dimensions to cover, one positive each: **outfit · setting · palette &",
  "light · objects · beauty/grooming · cultural reference**. The two negatives",
  "should name the specific aesthetics this must not be confused with — the",
  "`near` list below is measured evidence of exactly which those are.",
  "",
  "---",
  "",
];
for (const p of proposals) {
  lines.push(`## ${p.index}. ${p.named?.title || "(unnamed — model declined)"}`);
  lines.push("");
  lines.push(`- **cluster size**: ${p.size}  (${Object.entries(p.gapKinds).map(([k, v]) => `${k}: ${v}`).join(", ")})`);
  lines.push(`- **near existing**: ${p.neighbours.join(", ") || "none"}`);
  if (p.named?.subtitle) lines.push(`- **what it looks like**: ${p.named.subtitle}`);
  if (p.named?.tags?.length) lines.push(`- **suggested tags**: ${p.named.tags.join(", ")}`);
  if (p.image) lines.push(`- **representative**: ${p.image}`);
  lines.push("");
  lines.push("```");
  lines.push(`seed_key: ${(p.named?.title || "unnamed").toLowerCase().replace(/[^a-z0-9]+/g, "_")}`);
  lines.push("positive:");
  for (const d of ["outfit", "setting", "palette & light", "objects", "beauty", "cultural reference"]) {
    lines.push(`  - # ${d}:`);
  }
  lines.push("negative:");
  for (const n of p.neighbours.slice(0, 2)) lines.push(`  - # not ${n}:`);
  lines.push("```");
  lines.push("");
}
fs.mkdirSync(OUT.split("/").slice(0, -1).join("/"), { recursive: true });
fs.writeFileSync(OUT, lines.join("\n"));
console.log(`\nwrote ${OUT}  (${proposals.length} proposals, ${proposals.filter((p) => p.named).length} named)`);
await client.end();
