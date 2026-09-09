#!/usr/bin/env node
const EMERGENT_SAMPLING_RELEASED = false;
/**
 * discoverEmergentSeeds.js
 *
 * PLAN (current):
 * - Rotate out existing active emergent seeds each run (Explore refreshes every run).
 * - Pull posts whose top_aesthetic IS NULL (worker already did canonical matching).
 * - Cluster by cosine similarity (pgvector KNN + union-find).
 * - Compute centroid seed embedding per cluster (normalize(mean(normalized members))).
 * - Pick thumbnail = member with max sim to centroid.
 * - Optionally call external naming service (LLM/vision) for title + tags.
 * - Upsert as kind='emergent' with stability tracking in meta.
 * - Promote stable/strong emergents to kind='canonical' on later runs.
 *
 * Requires:
 *   DATABASE_URL
 *
 * Optional:
 *   NAME_API_URL, NAME_API_TOKEN
 *
 * Run:
 *   node scripts/discoverEmergentSeeds.js --verseType=aesthetics --windowHours=336
 */

import crypto from "crypto";
import process from "process";
import { Client } from "pg";
import pino from "pino";

// ---------------- CLI args ----------------
function parseArgs(argv) {
  const out = {};
  for (const a of argv.slice(2)) {
    const m = a.match(/^--([^=]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
    else if (a.startsWith("--")) out[a.slice(2)] = true;
  }
  return out;
}
const args = parseArgs(process.argv);

const logger = pino({
  level: process.env.LOG_LEVEL || "info",
  base: { service: "aesthetic-builder" },
  timestamp: pino.stdTimeFunctions.isoTime,
  transport: process.env.NODE_ENV !== "production"
    ? { target: "pino-pretty" }
    : undefined,
});

// ---------------- config ----------------
const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) throw new Error("Missing required env: DATABASE_URL");

const VERSE_TYPE = String(args.verseType || process.env.VERSE_TYPE || "aesthetics");

const EMBED_DIM = Number(process.env.EMBED_DIM || 512);
const VECTOR_DIM = Number.isFinite(EMBED_DIM) && EMBED_DIM > 0
  ? Math.floor(EMBED_DIM)
  : 512;
const VECTOR_CAST = `vector(${VECTOR_DIM})`;

const WINDOW_HOURS = Number(args.windowHours || process.env.WINDOW_HOURS || 336); // default 14d
const MAX_CANDIDATES = Number(args.maxCandidates || process.env.MAX_CANDIDATES || 2000);

// Base size gate (still used), but now we ALSO gate on cohesion + novelty.
const MIN_CLUSTER_SIZE = Number(args.minClusterSize || process.env.MIN_CLUSTER_SIZE || 20);

// NEW: emergent quality gates
const MIN_EMERGENT_P10 = Number(args.minEmergentP10 || process.env.MIN_EMERGENT_P10 || 0.30);
// optional: keep low default so p10 is the main cohesion gate
const MIN_EMERGENT_MEAN = Number(args.minEmergentMean || process.env.MIN_EMERGENT_MEAN || 0.0);

// NEW: novelty gate vs canonical (skip minting if too close to existing canonical)
const NOVELTY_MAX_CANON_SIM = Number(args.noveltyMaxCanonSim || process.env.NOVELTY_MAX_CANON_SIM || 0.45);

const NEIGHBORS_K = Number(args.neighborsK || process.env.NEIGHBORS_K || 30);
const LINK_SIM_THRESH = Number(args.linkSimThresh || process.env.LINK_SIM_THRESH || 0.38);

const MAX_CLUSTERS = Number(args.maxClusters || process.env.MAX_CLUSTERS || 25);
const INCLUDE_SEED_ASSETS_RAW = String(args.includeSeedAssets ?? process.env.INCLUDE_SEED_ASSETS ?? "1").trim().toLowerCase();
const INCLUDE_SEED_ASSETS = INCLUDE_SEED_ASSETS_RAW === "1" || INCLUDE_SEED_ASSETS_RAW === "true";

// Promotion controls (emergent -> canonical)
const PROMOTE_MIN_SIZE = Number(args.promoteMinSize || process.env.PROMOTE_MIN_SIZE || 30);
const PROMOTE_MIN_RUNS = Number(args.promoteMinRuns || process.env.PROMOTE_MIN_RUNS || 2);
const PROMOTE_MIN_P10 = Number(args.promoteMinP10 || process.env.PROMOTE_MIN_P10 || 0.30);

// Optional dedupe during promotion: if emergent is basically an existing canonical, merge/deactivate.
const PROMOTE_CANON_DUP_SIM = Number(args.promoteCanonDupSim || process.env.PROMOTE_CANON_DUP_SIM || 0.48);

// EMERGENT IDENTITY ACROSS RUNS.
//
// `buildStableSeedKey` hashes the centroid's first 32 dimensions at four
// decimal places. A cluster that gains or loses a single member moves those
// digits, so the hash changed on every run and every rediscovery of the SAME
// cluster was recorded as a brand-new emergent. `runs_seen` therefore never
// exceeded 1, and `PROMOTE_MIN_RUNS = 2` could never be satisfied: in 23 runs
// the builder created 23 emergents and promoted none.
//
// Identity is now resolved by asking whether this centroid IS an existing
// emergent, which is the question the hash was standing in for. 0.90 is
// deliberately high — two runs over an overlapping member set produce nearly
// parallel centroids, while two genuinely different clusters do not.
const EMERGENT_MATCH_SIM = Number(args.emergentMatchSim || process.env.EMERGENT_MATCH_SIM || 0.90);

// How many consecutive runs an emergent may go unseen before it is retired.
// It was retired after ONE, which meant a cluster had to be rediscovered in
// the very next run or be lost — and since a rediscovery minted a new key, it
// was lost either way. Three runs is three weeks at the current cadence.
const EMERGENT_STALE_RUNS = Number(args.emergentStaleRuns || process.env.EMERGENT_STALE_RUNS || 3);

// PROMOTION REACH CEILING — the guard that stops a corpus centroid becoming an
// aesthetic.
//
// Canonicals built by `expand_canonicals.py` are TEXT centroids, and CLIP
// image-to-text cosine similarity lives around 0.20-0.32. An emergent centroid
// is an IMAGE centroid, and image-to-image similarity lives around 0.60-0.80.
// They share one classification threshold (0.34), so a promoted emergent does
// not compete with the text canonicals — it outranks all of them for every
// image in the corpus.
//
// Measured on 2026-08-27: the first emergent ever promoted reached 400/400 of a
// sample at 0.34, while the 40 text canonicals reached 0-1. It was not an
// aesthetic; it was the middle of the corpus wearing a name, and the next
// worker pass would have labelled the entire verse with it.
//
// A real aesthetic describes a MINORITY of the corpus. Anything matching more
// than this fraction is refused, and the emergent stays an emergent.
const PROMOTE_MAX_REACH = Number(args.promoteMaxReach || process.env.PROMOTE_MAX_REACH || 0.25);
const PROMOTE_REACH_SAMPLE = Number(args.promoteReachSample || process.env.PROMOTE_REACH_SAMPLE || 500);
const PROMOTE_REACH_THRESH = Number(args.promoteReachThresh || process.env.PROMOTE_REACH_THRESH || 0.34);

// Naming API (external intelligence)
const NAME_API_URL = String(args.nameApiUrl || process.env.NAME_API_URL || "").trim();
const NAME_API_TOKEN = String(args.nameApiToken || process.env.NAME_API_TOKEN || "").trim();
const NAME_API_TIMEOUT_MS = Number(args.nameApiTimeoutMs || process.env.NAME_API_TIMEOUT_MS || 12000);

// posts/media lookup (best effort)
const POSTS_TABLE = String(args.postsTable || process.env.POSTS_TABLE || "rora_posts");
const POSTS_ID_COL = String(args.postsIdCol || process.env.POSTS_ID_COL || "id");
const POSTS_MEDIA_COL = String(args.postsMediaCol || process.env.POSTS_MEDIA_COL || "media");
const POSTS_CAPTION_COL = String(args.postsCaptionCol || process.env.POSTS_CAPTION_COL || "text_content");

// ---------------- utils ----------------
function sha1(s) {
  return crypto.createHash("sha1").update(String(s)).digest("hex");
}

function nowIso() {
  return new Date().toISOString();
}

function safeJsonParse(x) {
  if (!x) return null;
  if (typeof x === "object") return x;
  if (typeof x !== "string") return null;
  try {
    return JSON.parse(x);
  } catch {
    return null;
  }
}

// pgvector text looks like: "[0.1,0.2,...]"
function parseVectorLiteral(s) {
  if (!s || typeof s !== "string") return null;
  const t = s.trim();
  if (!t.startsWith("[") || !t.endsWith("]")) return null;
  const body = t.slice(1, -1).trim();
  if (!body) return null;
  const parts = body.split(",").map((x) => x.trim()).filter(Boolean);
  const out = new Array(parts.length);
  for (let i = 0; i < parts.length; i++) {
    const v = Number(parts[i]);
    out[i] = Number.isFinite(v) ? v : 0;
  }
  return out;
}

function toVectorLiteral(arr) {
  if (!Array.isArray(arr)) return null;
  return "[" + arr.map((x) => Number(x).toFixed(6)).join(",") + "]";
}

function l2Normalize(v) {
  if (!Array.isArray(v) || !v.length) return null;
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    const x = Number(v[i] || 0);
    s += x * x;
  }
  const n = Math.sqrt(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  const out = new Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = Number(v[i] || 0) / n;
  return out;
}

function dot(a, b) {
  if (!a || !b) return null;
  const n = Math.min(a.length, b.length);
  let s = 0;
  for (let i = 0; i < n; i++) s += (Number(a[i] || 0) * Number(b[i] || 0));
  return s;
}

function meanVec(vectors) {
  if (!vectors?.length) return null;
  const d = vectors[0].length;
  const acc = new Array(d).fill(0);
  let c = 0;
  for (const v of vectors) {
    if (!v || v.length !== d) continue;
    for (let i = 0; i < d; i++) acc[i] += Number(v[i] || 0);
    c++;
  }
  if (!c) return null;
  for (let i = 0; i < d; i++) acc[i] /= c;
  return acc;
}

function percentile(xs, p) {
  if (!xs?.length) return null;
  const arr = xs.slice().sort((a, b) => a - b);
  const idx = Math.max(0, Math.min(arr.length - 1, Math.floor((p / 100) * (arr.length - 1))));
  return arr[idx];
}

function simStats(vecs, proto) {
  const sims = vecs.map((v) => dot(v, proto)).filter((x) => typeof x === "number" && Number.isFinite(x));
  if (!sims.length) return null;
  const mean = sims.reduce((a, b) => a + b, 0) / sims.length;
  return {
    mean,
    p10: percentile(sims, 10),
    p50: percentile(sims, 50),
    p90: percentile(sims, 90),
    min: Math.min(...sims),
    max: Math.max(...sims),
  };
}

// Union-Find for clustering
class UnionFind {
  constructor(n) {
    this.p = Array.from({ length: n }, (_, i) => i);
    this.r = new Array(n).fill(0);
  }
  find(x) {
    while (this.p[x] !== x) {
      this.p[x] = this.p[this.p[x]];
      x = this.p[x];
    }
    return x;
  }
  union(a, b) {
    let ra = this.find(a), rb = this.find(b);
    if (ra === rb) return;
    if (this.r[ra] < this.r[rb]) [ra, rb] = [rb, ra];
    this.p[rb] = ra;
    if (this.r[ra] === this.r[rb]) this.r[ra]++;
  }
  groups() {
    const m = new Map();
    for (let i = 0; i < this.p.length; i++) {
      const r = this.find(i);
      if (!m.has(r)) m.set(r, []);
      m.get(r).push(i);
    }
    return [...m.values()];
  }
}

// ---------------- SQL ----------------
// Retire an emergent only once it has been ABSENT for several runs.
//
// This used to deactivate every emergent whose `run_id` was not the current
// one — that is, everything not rediscovered in this exact run. Combined with
// the unstable key it meant an emergent's entire life was one run: minted,
// then retired before it could ever be counted a second time.
//
// `misses` counts consecutive runs an emergent went unseen. Seeing it again
// resets the counter (in the upsert below), so a cluster that appears every
// other week accumulates rather than dying.
const SQL_ROTATE_OUT_STALE_EMERGENTS = `
update public.verse_aesthetics_seed
set is_active = case
      when coalesce((meta->>'misses')::int, 0) + 1 >= $3 then false
      else is_active
    end,
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'misses', coalesce((meta->>'misses')::int, 0) + 1,
      'last_missed_run_id', $2::text
    ) || case
      when coalesce((meta->>'misses')::int, 0) + 1 >= $3
        then jsonb_build_object('rotated_out_at', now(), 'rotated_out_run_id', $2)
      else '{}'::jsonb
    end
where verse_type = $1
  and kind = 'emergent'
  and is_active = true
  and (meta->>'run_id') is distinct from $2
returning seed_key, (meta->>'misses')::int as misses, is_active;
`;

// Every emergent this Verse still holds, with its centroid — the pool a new
// cluster is matched against. Inactive ones are included on purpose: a cluster
// that went quiet for a fortnight and came back is the SAME aesthetic, and
// minting it a second identity is exactly the bug being repaired.
const SQL_EMERGENT_IDENTITY_POOL = `
select seed_key, seed_emb::text as emb, is_active, meta
from public.verse_aesthetics_seed
where verse_type = $1
  and kind = 'emergent'
  and seed_emb is not null
order by updated_at desc
limit 200;
`;

const SQL_CANDIDATES = `
select
  entity_type,
  entity_id,
  img_emb::text as emb,
  thumb_url,
  caption_raw,
  aesthetic_vec,
  top_aesthetics,
  source_platform,
  source_page_url
from public.verse_builder_feature_sources
where verse_type = $1
  and top_aesthetic is null
  and img_emb is not null
  and emb_updated_at >= now() - ($2::text || ' hours')::interval
  and ($4::boolean = true or entity_type = 'post')
order by emb_updated_at desc
limit $3;
`;

const SQL_NEIGHBORS = `
select
  entity_type,
  entity_id,
  (1 - (img_emb <=> $1::${VECTOR_CAST})) as sim
from public.verse_builder_feature_sources
where verse_type = $2
  and top_aesthetic is null
  and img_emb is not null
  and emb_updated_at >= now() - ($3::text || ' hours')::interval
  and ($5::boolean = true or entity_type = 'post')
order by img_emb <=> $1::${VECTOR_CAST}
limit $4;
`;

const SQL_CANON_NEAREST = `
select
  seed_key,
  title,
  (1 - (seed_emb <=> $1::${VECTOR_CAST})) as sim
from public.verse_aesthetics_seed
where verse_type = $2
  and kind = 'canonical'
  and is_active = true
  and seed_emb is not null
order by seed_emb <=> $1::${VECTOR_CAST}
limit $3;
`;

const SQL_GET_SEED = `
select seed_key, kind, is_active, meta
from public.verse_aesthetics_seed
where verse_type = $1 and seed_key = $2
limit 1;
`;

const SQL_UPSERT_SEED = `
insert into public.verse_aesthetics_seed (
  verse_type, seed_key, kind,
  title, subtitle,
  seed_text, seed_tags,
  image_url,
  seed_vec,
  seed_emb,
  meta,
  is_active,
  updated_at
) values (
  $1, $2, $3,
  $4, $5,
  $6, $7,
  $8,
  $9::jsonb,
  $10::${VECTOR_CAST},
  $11::jsonb,
  $12,
  now()
)
on conflict (verse_type, seed_key)
do update set
  -- never downgrade canonical
  kind = case
    when public.verse_aesthetics_seed.kind = 'canonical' then 'canonical'
    else excluded.kind
  end,
  title = excluded.title,
  subtitle = excluded.subtitle,
  seed_text = excluded.seed_text,
  seed_tags = excluded.seed_tags,
  image_url = excluded.image_url,
  seed_vec = excluded.seed_vec,
  seed_emb = excluded.seed_emb,
  meta = excluded.meta,
  is_active = excluded.is_active,
  updated_at = excluded.updated_at;
`;

// `$2::text` and `$3::text` are load-bearing casts, not decoration.
//
// A parameter used ONLY as a `jsonb_build_object` value has no inferable type
// and Postgres refuses the statement outright with "could not determine data
// type of parameter $2". These two statements have carried that defect since
// they were written and never hit it, because promotion never fired: the
// unstable seed key kept `runs_seen` at 1, so the gate above was never passed
// and the SQL beneath it was never executed. Repairing the identity bug is
// what finally ran this line for the first time.
const SQL_PROMOTE_TO_CANONICAL = `
update public.verse_aesthetics_seed
set kind = 'canonical',
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'promoted_at', now(),
      'promoted_run_id', $2::text
    )
where verse_type = $1
  and seed_key = $3::text;
`;

// What fraction of the corpus would this centroid claim at the classifier's
// own threshold? Sampled rather than exhaustive: the answer is a proportion,
// and 500 rows settle it to well inside the precision the ceiling needs.
const SQL_PROMOTION_REACH = `
with sample as (
  select img_emb from public.verse_builder_feature_sources
  where verse_type = $2 and img_emb is not null
  limit $3
)
select
  count(*)::int as n,
  count(*) filter (where (1 - (img_emb <=> $1::${VECTOR_CAST})) >= $4)::int as reached
from sample;
`;

const SQL_DEACTIVATE_MERGED = `
update public.verse_aesthetics_seed
set is_active = false,
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'merged_into', $3::text,
      'merged_at', now(),
      'merged_run_id', $4::text
    )
where verse_type = $1
  and seed_key = $2;
`;

// best-effort thumb extraction from posts table or latest embedding job payload
async function tryGetThumbUrl(client, postId) {
  // 1) posts table (media)
  try {
    const q = `select ${POSTS_MEDIA_COL} as media from public.${POSTS_TABLE} where ${POSTS_ID_COL} = $1 limit 1;`;
    const r = await client.query(q, [postId]);
    const media = r.rows?.[0]?.media;
    const url = extractMediaThumb(media);
    if (url) return url;
  } catch {
    // ignore
  }

  // 2) embedding job payload fallback
  try {
    const r = await client.query(
      `select payload from public.verse_embedding_jobs where post_id = $1 order by created_at desc limit 1;`,
      [postId]
    );
    const payload = r.rows?.[0]?.payload;
    const url = extractMediaThumb(payload?.media);
    if (url) return url;
  } catch {
    // ignore
  }

  return null;
}

async function tryGetCaptions(client, postIds, max = 10) {
  const ids = (postIds || []).slice(0, Math.max(0, max)).map((x) => Number(x)).filter(Boolean);
  if (!ids.length) return [];
  try {
    // best-effort, column might not exist
    const q = `
      select ${POSTS_ID_COL} as id, ${POSTS_CAPTION_COL} as caption
      from public.${POSTS_TABLE}
      where ${POSTS_ID_COL} = any($1::int[])
      limit ${Math.max(1, ids.length)};
    `;
    const r = await client.query(q, [ids]);
    const rows = r.rows || [];
    return rows
      .map((x) => (x?.caption ? String(x.caption).trim() : ""))
      .filter((s) => s && s.length >= 2)
      .slice(0, max);
  } catch {
    return [];
  }
}

function extractMediaThumb(media) {
  if (!media) return null;
  let m = media;
  if (typeof m === "string") {
    try { m = JSON.parse(m); } catch { return null; }
  }
  if (!Array.isArray(m)) return null;

  // prefer cover
  for (const it of m) {
    if (it && typeof it === "object" && it.isCover && it.url) return String(it.url);
  }
  // then first image-ish
  for (const it of m) {
    if (!it || typeof it !== "object") continue;
    const kind = it.kind ? String(it.kind) : "image";
    if (kind !== "image") continue;
    const u = it.url || it.image || it.src;
    if (u) return String(u);
  }
  return null;
}

function buildSourceKey(row) {
  const entityType = String(row?.entity_type || "").trim();
  const entityId = String(row?.entity_id || "").trim();
  if (!entityType || !entityId) return null;
  return `${entityType}:${entityId}`;
}

function uniqueCaptionSamples(rows, max = 10) {
  const out = [];
  const seen = new Set();
  for (const row of rows || []) {
    const caption = String(row?.caption_raw || "").trim();
    if (!caption || seen.has(caption)) continue;
    seen.add(caption);
    out.push(caption);
    if (out.length >= max) break;
  }
  return out;
}

function buildStableSeedKey({ verseType, centroid }) {
  // Fingerprint based on centroid shape, not cluster size.
  // This keeps the seed_key stable across runs even if the cluster grows.
  const fp = centroid.slice(0, 32).map((x) => Number(x).toFixed(4)).join(",");
  const h = sha1(`${verseType}:${fp}`).slice(0, 12);
  return `emg_${verseType}_${h}`;
}

/**
 * Is this cluster one we already know?
 *
 * The centroid hash could only answer "are these the same numbers", and across
 * runs they never are. This asks the question the hash was standing in for —
 * "is this the same REGION of the embedding space" — by comparing the new
 * centroid against every emergent centroid this Verse holds.
 *
 * Returns the existing key on a match, so `runs_seen` accumulates against one
 * identity and the promotion gate can finally be reached. Falls back to the
 * hash for a genuinely new cluster, which keeps keys deterministic and keeps
 * an existing installation's keys unchanged.
 *
 * `pool` is read once per run by the caller: this is called per cluster, and
 * re-reading up to 200 rows for each of them would turn a linear pass into a
 * quadratic one for no new information.
 */
function resolveEmergentIdentity({ verseType, centroid, pool }) {
  const fallback = buildStableSeedKey({ verseType, centroid });
  if (!Array.isArray(pool) || pool.length === 0) {
    return { seedKey: fallback, matched: false, matchSim: null };
  }

  let best = null;
  let bestSim = -1;
  for (const row of pool) {
    const emb = parseVectorLiteral(row.emb);
    if (!emb || emb.length !== centroid.length) continue;
    // Both sides are L2-normalized, so the dot product IS cosine similarity.
    const sim = dot(centroid, emb);
    if (sim > bestSim) { bestSim = sim; best = row; }
  }

  if (best && bestSim >= EMERGENT_MATCH_SIM) {
    return { seedKey: String(best.seed_key), matched: true, matchSim: bestSim };
  }
  return { seedKey: fallback, matched: false, matchSim: bestSim >= 0 ? bestSim : null };
}

async function callNamingAPI({ verseType, seedKey, thumbUrl, captions, nearestCanon, clusterSize }) {
  if (!NAME_API_URL || !thumbUrl) return null;

  // Node 18+ has global fetch. If your environment is older, upgrade it instead of suffering.
  if (typeof fetch !== "function") return null;

  const payload = {
    verse_type: verseType,
    seed_key: seedKey,
    image_url: thumbUrl,
    captions: captions || [],
    nearest_canonical: nearestCanon || [],
    // How many images the vision model grouped together. It is the one signal
    // that tells the namer whether it is looking at a movement or an accident.
    cluster_size: clusterSize ?? null,
  };

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), NAME_API_TIMEOUT_MS);

  try {
    const res = await fetch(NAME_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(NAME_API_TOKEN ? { Authorization: `Bearer ${NAME_API_TOKEN}` } : {}),
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (!res.ok) return null;

    const out = await res.json().catch(() => null);
    if (!out || typeof out !== "object") return null;

    const title = out.title ? String(out.title).trim() : "";
    const subtitle = out.subtitle ? String(out.subtitle).trim() : "";
    const tags = Array.isArray(out.tags) ? out.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 12) : null;

    if (!title) return null;

    return { title, subtitle, tags };
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

function computeClusterSeedVec(memberSources) {
  const vec = {};

  for (const row of memberSources || []) {
    const fromAestheticVec = row?.aesthetic_vec && typeof row.aesthetic_vec === "object"
      ? row.aesthetic_vec
      : safeJsonParse(row?.aesthetic_vec);

    if (fromAestheticVec && typeof fromAestheticVec === "object" && !Array.isArray(fromAestheticVec)) {
      for (const [key, value] of Object.entries(fromAestheticVec)) {
        const sim = Number(value);
        if (!key || !Number.isFinite(sim) || sim <= 0) continue;
        vec[key] = (vec[key] || 0) + sim;
      }
      continue;
    }

    const topAesthetics = Array.isArray(row?.top_aesthetics)
      ? row.top_aesthetics
      : safeJsonParse(row?.top_aesthetics);

    if (!Array.isArray(topAesthetics)) continue;
    for (const entry of topAesthetics) {
      const key = typeof entry === "string"
        ? entry
        : (entry?.aesthetic || entry?.key || entry?.id || entry?.label);
      if (!key) continue;
      vec[key] = (vec[key] || 0) + 1;
    }
  }

  const total = Object.values(vec).reduce((a, b) => a + b, 0);
  if (total === 0) return {};
  return Object.fromEntries(
    Object.entries(vec).map(([k, v]) => [k, Number((v / total).toFixed(6))])
  );
}

// Part 8: Derive a human-readable name from the cluster's seed_vec keywords
function deriveEmergentName(seedVec) {
  const topKeys = Object.entries(seedVec)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 2)
    .map(([k]) => k);

  if (topKeys.length === 0) return null;
  if (topKeys.length === 1) return `${topKeys[0]} adjacent`;
  return `${topKeys[0]} \u00d7 ${topKeys[1]}`;
}

// Part 5: Reclassify cluster member sources after promotion
async function reclassifyClusterSources(client, sources, newCanonicalKey) {
  if (!sources || sources.length === 0) return { posts: 0, assets: 0 };
  const BATCH = 200;
  let posts = 0;
  let assets = 0;
  const postIds = (sources || [])
    .filter((row) => row?.entity_type === "post")
    .map((row) => Number(row.entity_id))
    .filter(Boolean);
  const assetIds = (sources || [])
    .filter((row) => row?.entity_type === "seed_asset")
    .map((row) => String(row.entity_id || "").trim())
    .filter(Boolean);

  for (let i = 0; i < postIds.length; i += BATCH) {
    const batch = postIds.slice(i, i + BATCH);
    try {
      const res = await client.query(
        `UPDATE public.verse_feed_post_features
         SET top_aesthetic = $1
         WHERE post_id = ANY($2::int[])
           AND top_aesthetic IS NULL`,
        [newCanonicalKey, batch]
      );
      posts += res.rowCount || 0;
    } catch (err) {
      logger.error({ err, newCanonicalKey, batch_start: i }, "Reclassification batch failed");
    }
  }

  for (let i = 0; i < assetIds.length; i += BATCH) {
    const batch = assetIds.slice(i, i + BATCH);
    try {
      const res = await client.query(
        `UPDATE public.verse_seed_asset_features
         SET top_aesthetic = $1
         WHERE asset_id = ANY($2::uuid[])
           AND top_aesthetic IS NULL`,
        [newCanonicalKey, batch]
      );
      assets += res.rowCount || 0;
    } catch (err) {
      logger.error({ err, newCanonicalKey, batch_start: i }, "Seed asset reclassification batch failed");
    }
  }

  return { posts, assets };
}

// SQL: persist run summary (Wave 3: added config_snapshot)
const SQL_INSERT_RUN_SUMMARY = `
INSERT INTO public.verse_aesthetic_builder_runs (
  run_id, verse_type, window_hours,
  candidates_processed, clusters_formed,
  emergents_created, emergents_promoted, emergents_rotated,
  duration_ms, status, error_message, config_snapshot
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
ON CONFLICT (run_id)
DO UPDATE SET
  verse_type = excluded.verse_type,
  window_hours = excluded.window_hours,
  candidates_processed = excluded.candidates_processed,
  clusters_formed = excluded.clusters_formed,
  emergents_created = excluded.emergents_created,
  emergents_promoted = excluded.emergents_promoted,
  emergents_rotated = excluded.emergents_rotated,
  duration_ms = excluded.duration_ms,
  status = excluded.status,
  error_message = excluded.error_message,
  config_snapshot = excluded.config_snapshot;
`;

function buildRunSummary(runId) {
  return {
    runId,
    verseType: VERSE_TYPE,
    windowHours: WINDOW_HOURS,
    candidatesProcessed: 0,
    clustersFormed: 0,
    emergentsCreated: 0,
    emergentsPromoted: 0,
    emergentsRotated: 0,
    durationMs: 0,
    status: "started",
    errorMessage: null,
  };
}

function summarizeError(err, maxLen = 1200) {
  if (!err) return null;
  const raw = String(err?.stack || err?.message || err).trim();
  if (!raw) return null;
  return raw.slice(0, maxLen);
}

function runSummaryParams(summary) {
  return [
    summary.runId,
    summary.verseType,
    summary.windowHours,
    summary.candidatesProcessed,
    summary.clustersFormed,
    summary.emergentsCreated,
    summary.emergentsPromoted,
    summary.emergentsRotated,
    summary.durationMs,
    summary.status,
    summary.errorMessage,
    JSON.stringify({
      link_sim_thresh: LINK_SIM_THRESH,
      min_cluster_size: MIN_CLUSTER_SIZE,
      min_emergent_p10: MIN_EMERGENT_P10,
      novelty_max_canon_sim: NOVELTY_MAX_CANON_SIM,
      include_seed_assets: INCLUDE_SEED_ASSETS,
      wave_version: "feed_intelligence",
    }),
  ];
}

async function persistRunSummary(summary, connectedClient = null) {
  const params = runSummaryParams(summary);

  if (connectedClient) {
    try {
      await connectedClient.query(SQL_INSERT_RUN_SUMMARY, params);
      return { usedFallbackClient: false };
    } catch (err) {
      logger.warn(
        {
          err,
          run_id: summary.runId,
          status: summary.status,
        },
        "Primary builder summary write failed; retrying with a fresh client"
      );
    }
  }

  const fallbackClient = new Client({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });

  await fallbackClient.connect();
  try {
    await fallbackClient.query(SQL_INSERT_RUN_SUMMARY, params);
    return { usedFallbackClient: true };
  } finally {
    await fallbackClient.end();
  }
}

// ---------------- main ----------------
async function main() {
  // Suspend sampling and reuse of old sample_sources as well as provider calls.
  // Source-rights and audience revalidation must precede a separate re-enable.
  if (!EMERGENT_SAMPLING_RELEASED) {
    logger.warn({ code: "source_permission_review_required" }, "Emergent sampling is paused pending source-permission and audience review");
    return;
  }
  const RUN_ID = `run_${new Date().toISOString().replace(/[:.]/g, "-")}_${sha1(Math.random()).slice(0, 6)}`;
  const startMs = Date.now();
  const summary = buildRunSummary(RUN_ID);
  let client = null;
  let clientConnected = false;
  let runError = null;

  logger.info({
    run_id: RUN_ID,
    verse_type: VERSE_TYPE,
    window_hours: WINDOW_HOURS,
    max_candidates: MAX_CANDIDATES,
    min_cluster_size: MIN_CLUSTER_SIZE,
    neighbors_k: NEIGHBORS_K,
    link_sim_thresh: LINK_SIM_THRESH,
    min_emergent_p10: MIN_EMERGENT_P10,
    novelty_max_canon_sim: NOVELTY_MAX_CANON_SIM,
    promote_min_size: PROMOTE_MIN_SIZE,
    promote_min_runs: PROMOTE_MIN_RUNS,
    include_seed_assets: INCLUDE_SEED_ASSETS,
    name_api: NAME_API_URL ? "on" : "off",
  }, "Clustering run started");

  try {
    client = new Client({
      connectionString: DATABASE_URL,
      ssl: { rejectUnauthorized: false },
    });
    await client.connect();
    clientConnected = true;

    // 1) Load candidate embeddings (NULL pool)
    const candRes = await client.query(SQL_CANDIDATES, [
      VERSE_TYPE,
      String(WINDOW_HOURS),
      MAX_CANDIDATES,
      INCLUDE_SEED_ASSETS,
    ]);
    const candidates = candRes.rows || [];
    summary.candidatesProcessed = candidates.length;
    logger.info({
      run_id: RUN_ID,
      candidates_count: candidates.length,
      include_seed_assets: INCLUDE_SEED_ASSETS,
    }, "Loaded unclassified candidates");

    if (candidates.length < MIN_CLUSTER_SIZE) {
      summary.status = "no_candidates";
      logger.info({
        run_id: RUN_ID,
        candidates_count: candidates.length,
        min_cluster_size: MIN_CLUSTER_SIZE,
      }, "Not enough candidates to cluster; run summary will still be persisted");
      return;
    }

    // 2) parse embeddings + index mapping
    const sourceRows = [];
    const embTextByKey = new Map();

    for (const row of candidates) {
      const sourceKey = buildSourceKey(row);
      const embText = row?.emb;
      if (!sourceKey || !embText) continue;
      sourceRows.push({ ...row, source_key: sourceKey });
      embTextByKey.set(sourceKey, embText);
    }

    const keyToIdx = new Map();
    for (let i = 0; i < sourceRows.length; i++) keyToIdx.set(sourceRows[i].source_key, i);

    const uf = new UnionFind(sourceRows.length);

    // 3) Neighbor linking via pgvector KNN
    for (let i = 0; i < sourceRows.length; i++) {
      const source = sourceRows[i];
      const embLit = embTextByKey.get(source.source_key);
      if (!embLit) continue;

      const nRes = await client.query(SQL_NEIGHBORS, [
        embLit,
        VERSE_TYPE,
        String(WINDOW_HOURS),
        NEIGHBORS_K,
        INCLUDE_SEED_ASSETS,
      ]);
      for (const n of (nRes.rows || [])) {
        const neighborKey = buildSourceKey(n);
        const sim = Number(n.sim);
        if (!neighborKey || !Number.isFinite(sim)) continue;
        if (neighborKey === source.source_key) continue;
        if (sim < LINK_SIM_THRESH) continue;
        const j = keyToIdx.get(neighborKey);
        if (j === undefined) continue;
        uf.union(i, j);
      }

      if ((i + 1) % 50 === 0) logger.debug({ progress: i + 1, total: sourceRows.length }, "KNN linking progress");
    }

    let groups = uf.groups();
    groups.sort((a, b) => b.length - a.length);

    // filter by size (base gate)
    groups = groups.filter((g) => g.length >= MIN_CLUSTER_SIZE);
    summary.clustersFormed = groups.length;
    logger.info({ clusters_passing_size: groups.length, min_cluster_size: MIN_CLUSTER_SIZE }, "Size-filtered clusters");

    if (!groups.length) {
      summary.status = "no_clusters";
      logger.info({
        run_id: RUN_ID,
        min_cluster_size: MIN_CLUSTER_SIZE,
      }, "No meaningful clusters survived; run summary will still be persisted");
      return;
    }

    const clustersToWrite = groups.slice(0, MAX_CLUSTERS);
    logger.info({ clusters_to_write: clustersToWrite.length, max_clusters: MAX_CLUSTERS }, "Writing clusters");

    let emergentsCreated = 0;

    // 4) Mint emergents
    //
    // Read ONCE. `resolveEmergentIdentity` runs per cluster, and re-reading the
    // pool inside the loop would make an O(clusters) pass O(clusters x rows)
    // for an answer that cannot change mid-run.
    let emergentIdentityPool = [];
    try {
      const poolRes = await client.query(SQL_EMERGENT_IDENTITY_POOL, [VERSE_TYPE]);
      emergentIdentityPool = poolRes.rows || [];
      logger.info({ pool_size: emergentIdentityPool.length, match_sim: EMERGENT_MATCH_SIM },
        "Emergent identity pool loaded");
    } catch (err) {
      // A failure here costs continuity, not correctness: every cluster falls
      // back to the centroid hash and behaves exactly as it did before.
      logger.warn({ err: String(err?.message || err) },
        "Emergent identity pool unavailable — falling back to centroid hashing");
      emergentIdentityPool = [];
    }

    for (let c = 0; c < clustersToWrite.length; c++) {
      const g = clustersToWrite[c];
      const memberSources = g
        .map((idx) => sourceRows[idx])
        .filter(Boolean);

      // normalize member vectors
      const vecs = [];
      for (const source of memberSources) {
        const t = embTextByKey.get(source.source_key);
        const raw = parseVectorLiteral(t);
        if (!raw || raw.length !== EMBED_DIM) continue;
        const v = l2Normalize(raw);
        if (v) vecs.push({ source, v });
      }

      if (vecs.length < MIN_CLUSTER_SIZE) continue;

      const centroid = l2Normalize(meanVec(vecs.map((x) => x.v)));
      if (!centroid || centroid.length !== EMBED_DIM) continue;

      const centroidLit = toVectorLiteral(centroid);

      // nearest canon is for metadata + naming context
      const canonRes = await client.query(SQL_CANON_NEAREST, [centroidLit, VERSE_TYPE, 5]);
      const nearestCanon = (canonRes.rows || []).map((r) => ({
        seed_key: r.seed_key,
        title: r.title,
        sim: Number(r.sim),
      }));

      const bestCanonSim =
        nearestCanon?.[0]?.sim != null && Number.isFinite(Number(nearestCanon[0].sim))
          ? Number(nearestCanon[0].sim)
          : null;

      // representative source (max sim to centroid)
      let repSource = vecs[0].source;
      let repSim = -Infinity;
      for (const it of vecs) {
        const s = dot(it.v, centroid);
        if (typeof s === "number" && s > repSim) {
          repSim = s;
          repSource = it.source;
        }
      }

      const thumbUrl =
        repSource?.thumb_url ||
        (repSource?.entity_type === "post" ? await tryGetThumbUrl(client, repSource.entity_id) : null);
      const stats = simStats(vecs.map((x) => x.v), centroid);

      // --- NEW: emergent quality gates (cohesion + novelty) ---
      const p10 = stats?.p10 != null ? Number(stats.p10) : null;
      const mean = stats?.mean != null ? Number(stats.mean) : null;

      if (!stats || p10 == null || mean == null) {
        logger.debug({ size: vecs.length }, "Skip cluster (no stats)");
        continue;
      }

      if (p10 < MIN_EMERGENT_P10) {
        logger.debug({ p10, threshold: MIN_EMERGENT_P10, size: vecs.length }, "Skip cluster (weak cohesion)");
        continue;
      }

      if (MIN_EMERGENT_MEAN > 0 && mean < MIN_EMERGENT_MEAN) {
        logger.debug({ mean, threshold: MIN_EMERGENT_MEAN, size: vecs.length }, "Skip cluster (weak mean)");
        continue;
      }

      if (bestCanonSim != null && bestCanonSim >= NOVELTY_MAX_CANON_SIM) {
        logger.debug({ bestCanonSim, threshold: NOVELTY_MAX_CANON_SIM, size: vecs.length, nearest: nearestCanon?.[0]?.seed_key }, "Skip cluster (not novel)");
        continue;
      }
      // -------------------------------------------------------

      const identity = resolveEmergentIdentity({
        verseType: VERSE_TYPE,
        centroid,
        pool: emergentIdentityPool,
      });
      const seedKey = identity.seedKey;
      if (identity.matched) {
        logger.info(
          { seed_key: seedKey, match_sim: Number(identity.matchSim.toFixed(4)), size: vecs.length },
          "Cluster matched an existing emergent — continuing its identity",
        );
      }

      // pull any prior meta so runs_seen increments across runs
      let prev = null;
      try {
        const r = await client.query(SQL_GET_SEED, [VERSE_TYPE, seedKey]);
        prev = r.rows?.[0] || null;
      } catch {
        prev = null;
      }

      const prevMeta = safeJsonParse(prev?.meta) || {};
      const runsSeenPrev = Number(prevMeta.runs_seen || 0) || 0;
      const firstSeenPrev = prevMeta.first_seen_at || null;

      // naming (optional)
      const captionSamples = uniqueCaptionSamples(memberSources, 10);
      const captions =
        captionSamples.length > 0
          ? captionSamples
          : await tryGetCaptions(
              client,
              memberSources
                .filter((row) => row?.entity_type === "post")
                .map((row) => Number(row.entity_id))
                .filter(Boolean),
              10,
            );
      const name = await callNamingAPI({
        verseType: VERSE_TYPE,
        seedKey,
        thumbUrl,
        captions,
        nearestCanon,
        clusterSize: vecs.length,
      });

      // Part 4: compute seed_vec from cluster member sources
      const seedVecJson = computeClusterSeedVec(memberSources);

      // Part 8: derive readable name from seed_vec keywords
      const derivedName = deriveEmergentName(seedVecJson);

      const title =
        (name?.title && name.title.length <= 80 ? name.title : "") ||
        derivedName ||
        (nearestCanon?.[0]?.seed_key ? `New vibe near ${nearestCanon[0].seed_key}` : "New vibe");

      const subtitle =
        (name?.subtitle && name.subtitle.length <= 140 ? name.subtitle : "") ||
        `cluster size ${vecs.length} | window ${WINDOW_HOURS}h`;

      const seedTags = Array.isArray(name?.tags) ? name.tags : [];

      const meta = {
        kind: "emergent",
        run_id: RUN_ID,

        // stability tracking
        first_seen_at: firstSeenPrev || nowIso(),
        last_seen_at: nowIso(),
        runs_seen: runsSeenPrev + 1,
        // Seeing it again clears the staleness counter. Without this a cluster
        // that missed two runs and then returned would be retired on its next
        // miss regardless of having come back.
        misses: 0,
        identity_matched: identity.matched,
        identity_match_sim: identity.matchSim != null ? Number(identity.matchSim.toFixed(4)) : null,

        window_hours: WINDOW_HOURS,
        thresholds: {
          link_sim_thresh: LINK_SIM_THRESH,
          min_cluster_size: MIN_CLUSTER_SIZE,
          neighbors_k: NEIGHBORS_K,
          min_emergent_p10: MIN_EMERGENT_P10,
          min_emergent_mean: MIN_EMERGENT_MEAN,
          novelty_max_canon_sim: NOVELTY_MAX_CANON_SIM,
        },
        member_count: vecs.length,

        representative_source: {
          entity_type: repSource?.entity_type || null,
          entity_id: repSource?.entity_id || null,
          sim_to_centroid: Number(repSim.toFixed(6)),
          thumb_url: thumbUrl,
          caption_raw: String(repSource?.caption_raw || "").trim() || null,
          source_platform: repSource?.source_platform || null,
          source_page_url: repSource?.source_page_url || null,
        },

        stats: stats
          ? {
              mean: Number(stats.mean.toFixed(6)),
              p10: Number((stats.p10 ?? 0).toFixed(6)),
              p50: Number((stats.p50 ?? 0).toFixed(6)),
              p90: Number((stats.p90 ?? 0).toFixed(6)),
              min: Number(stats.min.toFixed(6)),
              max: Number(stats.max.toFixed(6)),
            }
          : null,

        nearest_canonical: nearestCanon,
        best_canonical_sim: bestCanonSim,
        sample_sources: memberSources.slice(0, 50).map((row) => ({
          entity_type: row?.entity_type || null,
          entity_id: row?.entity_id || null,
          thumb_url: row?.thumb_url || null,
          caption_raw: String(row?.caption_raw || "").trim() || null,
          source_platform: row?.source_platform || null,
          source_page_url: row?.source_page_url || null,
        })),
        naming: {
          used_api: Boolean(name),
          captions_used: captions.slice(0, 10),
        },
      };

      logger.info({
        seed_key: seedKey,
        cluster_size: vecs.length,
        runs_seen: meta.runs_seen,
        p10_cohesion: meta.stats?.p10,
        top_canon_sim: bestCanonSim,
        title,
        seed_vec_keys: Object.keys(seedVecJson).length,
      }, "Emergent seed upserted");

      emergentsCreated++;

      await client.query(SQL_UPSERT_SEED, [
        VERSE_TYPE,
        seedKey,
        "emergent",
        title,
        subtitle,
        null, // seed_text
        seedTags,
        thumbUrl,
        JSON.stringify(seedVecJson),
        centroidLit,
        JSON.stringify(meta),
        true, // is_active
      ]);
    }

    // 5) Rotate out stale emergents (those NOT minted/refreshed in this run)
    const rot = await client.query(SQL_ROTATE_OUT_STALE_EMERGENTS, [VERSE_TYPE, RUN_ID, EMERGENT_STALE_RUNS]);
    // Only the ones that actually went inactive count as rotated. A miss that
    // has not yet reached the budget is an emergent still in play, and
    // reporting it as rotated is how the old counter made a treadmill look
    // like healthy turnover.
    const retired = (rot.rows || []).filter((r) => r.is_active === false);
    summary.emergentsRotated = retired.length;
    logger.info({
      missed_count: rot.rowCount || 0,
      rotated_count: retired.length,
      stale_budget: EMERGENT_STALE_RUNS,
    }, "Emergent staleness pass complete");

    // 6) Promotion step: emergent -> canonical if stable + strong
    logger.info("Promotion pass started");

    // pull active emergents we just minted/reactivated
    const promos = await client.query(
      `
      select seed_key, seed_emb::text as emb, meta
      from public.verse_aesthetics_seed
      where verse_type = $1
        and kind = 'emergent'
        and is_active = true
      `,
      [VERSE_TYPE]
    );

    let promoted = 0;
    let merged = 0;

    for (const row of (promos.rows || [])) {
      const seedKey = String(row.seed_key);
      const embLit = row.emb;
      const meta = safeJsonParse(row.meta) || {};

      const runs = Number(meta.runs_seen || 0) || 0;
      const size = Number(meta.member_count || 0) || 0;
      const p10 = Number(meta?.stats?.p10 || 0) || 0;

      if (runs < PROMOTE_MIN_RUNS) continue;
      if (size < PROMOTE_MIN_SIZE) continue;
      if (p10 < PROMOTE_MIN_P10) continue;
      if (!embLit) continue;

      // optional dedupe: if this is basically an existing canonical, merge/deactivate instead of promoting
      const canonRes = await client.query(SQL_CANON_NEAREST, [embLit, VERSE_TYPE, 1]);
      const bestCanon = canonRes.rows?.[0] || null;
      const bestSim = bestCanon?.sim != null ? Number(bestCanon.sim) : null;
      const bestKey = bestCanon?.seed_key ? String(bestCanon.seed_key) : null;

      if (bestKey && typeof bestSim === "number" && bestSim >= PROMOTE_CANON_DUP_SIM) {
        logger.info({ seed_key: seedKey, merged_into: bestKey, dup_sim: bestSim }, "Emergent merged into existing canonical");
        await client.query(SQL_DEACTIVATE_MERGED, [VERSE_TYPE, seedKey, bestKey, RUN_ID]);
        merged += 1;
        continue;
      }

      // Reach guard. See PROMOTE_MAX_REACH — an image centroid that matches
      // most of the corpus is the corpus, not an aesthetic.
      try {
        const reachRes = await client.query(SQL_PROMOTION_REACH, [
          embLit, VERSE_TYPE, PROMOTE_REACH_SAMPLE, PROMOTE_REACH_THRESH,
        ]);
        const sampled = Number(reachRes.rows?.[0]?.n || 0);
        const reached = Number(reachRes.rows?.[0]?.reached || 0);
        const reach = sampled > 0 ? reached / sampled : 0;
        if (sampled > 0 && reach > PROMOTE_MAX_REACH) {
          logger.warn({
            seed_key: seedKey,
            reach: Number(reach.toFixed(3)),
            ceiling: PROMOTE_MAX_REACH,
            sampled,
          }, "Promotion refused: this centroid claims too much of the corpus to be an aesthetic");
          continue;
        }
        logger.info({ seed_key: seedKey, reach: Number(reach.toFixed(3)), sampled }, "Reach guard passed");
      } catch (reachErr) {
        // Fail CLOSED. A promotion is permanent and reclassifies live content;
        // doing it without being able to check the guard is exactly the case
        // the guard exists for.
        logger.warn({ seed_key: seedKey, err: String(reachErr?.message || reachErr) },
          "Promotion refused: reach guard could not be evaluated");
        continue;
      }

      logger.info({ seed_key: seedKey, runs_seen: runs, cluster_size: size, p10 }, "Emergent promoted to canonical");
      await client.query(SQL_PROMOTE_TO_CANONICAL, [VERSE_TYPE, RUN_ID, seedKey]);

      // Part 5: reclassify cluster member sources after promotion
      const memberSources = safeJsonParse(meta.sample_sources) || [];
      const reclassified = await reclassifyClusterSources(client, memberSources, seedKey);
      if ((reclassified.posts || 0) > 0 || (reclassified.assets || 0) > 0) {
        logger.info({
          canonical: seedKey,
          posts_reclassified: reclassified.posts || 0,
          assets_reclassified: reclassified.assets || 0,
        }, "Source reclassification complete");
      }

      promoted += 1;
    }

    summary.emergentsCreated = emergentsCreated;
    summary.emergentsPromoted = promoted;
    summary.status = "completed";
    summary.durationMs = Date.now() - startMs;

    logger.info({
      run_id: RUN_ID,
      candidates_processed: summary.candidatesProcessed,
      clusters_formed: summary.clustersFormed,
      emergents_created: summary.emergentsCreated,
      emergents_promoted: summary.emergentsPromoted,
      emergents_rotated: summary.emergentsRotated,
      emergents_merged: merged,
      duration_ms: summary.durationMs,
    }, "Clustering run complete");
  } catch (err) {
    runError = err;
    summary.status = "failed";
    summary.errorMessage = summarizeError(err);
    summary.durationMs = Date.now() - startMs;
    logger.error({
      err,
      run_id: RUN_ID,
      status: summary.status,
    }, "Clustering run failed before normal completion");
  } finally {
    if (!summary.durationMs) {
      summary.durationMs = Date.now() - startMs;
    }

    logger.info({
      run_id: summary.runId,
      status: summary.status,
      candidates_processed: summary.candidatesProcessed,
      clusters_formed: summary.clustersFormed,
      emergents_created: summary.emergentsCreated,
      emergents_promoted: summary.emergentsPromoted,
      emergents_rotated: summary.emergentsRotated,
      duration_ms: summary.durationMs,
    }, "Attempting builder run summary persistence");

    try {
      const { usedFallbackClient } = await persistRunSummary(
        summary,
        clientConnected ? client : null,
      );
      logger.info({
        run_id: summary.runId,
        status: summary.status,
        used_fallback_client: usedFallbackClient,
      }, "Builder run summary persisted");
    } catch (summaryErr) {
      logger.error({
        err: summaryErr,
        run_id: summary.runId,
        status: summary.status,
      }, "Failed to persist builder run summary");
    }

    if (clientConnected && client) {
      await client.end();
    }
  }

  if (runError) throw runError;
}

main().catch((e) => {
  logger.fatal({ err: e }, "discoverEmergentSeeds failed");
  process.exit(1);
});
