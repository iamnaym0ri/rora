#!/usr/bin/env node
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
const MIN_CLUSTER_SIZE = Number(args.minClusterSize || process.env.MIN_CLUSTER_SIZE || 12);

// NEW: emergent quality gates
const MIN_EMERGENT_P10 = Number(args.minEmergentP10 || process.env.MIN_EMERGENT_P10 || 0.30);
// optional: keep low default so p10 is the main cohesion gate
const MIN_EMERGENT_MEAN = Number(args.minEmergentMean || process.env.MIN_EMERGENT_MEAN || 0.0);

// NEW: novelty gate vs canonical (skip minting if too close to existing canonical)
const NOVELTY_MAX_CANON_SIM = Number(args.noveltyMaxCanonSim || process.env.NOVELTY_MAX_CANON_SIM || 0.45);

const NEIGHBORS_K = Number(args.neighborsK || process.env.NEIGHBORS_K || 30);
const LINK_SIM_THRESH = Number(args.linkSimThresh || process.env.LINK_SIM_THRESH || 0.34);

const MAX_CLUSTERS = Number(args.maxClusters || process.env.MAX_CLUSTERS || 25);

// Promotion controls (emergent -> canonical)
const PROMOTE_MIN_SIZE = Number(args.promoteMinSize || process.env.PROMOTE_MIN_SIZE || 50);
const PROMOTE_MIN_RUNS = Number(args.promoteMinRuns || process.env.PROMOTE_MIN_RUNS || 2);
const PROMOTE_MIN_P10 = Number(args.promoteMinP10 || process.env.PROMOTE_MIN_P10 || 0.30);

// Optional dedupe during promotion: if emergent is basically an existing canonical, merge/deactivate.
const PROMOTE_CANON_DUP_SIM = Number(args.promoteCanonDupSim || process.env.PROMOTE_CANON_DUP_SIM || 0.48);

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
const SQL_ROTATE_OUT_STALE_EMERGENTS = `
update public.verse_aesthetics_seed
set is_active = false,
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'rotated_out_at', now(),
      'rotated_out_run_id', $2
    )
where verse_type = $1
  and kind = 'emergent'
  and is_active = true
  and (meta->>'run_id') is distinct from $2;
`;

const SQL_CANDIDATES = `
select
  post_id,
  img_emb::text as emb
from public.verse_feed_post_features
where verse_type = $1
  and top_aesthetic is null
  and img_emb is not null
  and emb_updated_at >= now() - ($2::text || ' hours')::interval
order by emb_updated_at desc
limit $3;
`;

const SQL_NEIGHBORS = `
select
  post_id,
  (1 - (img_emb <=> $1::${VECTOR_CAST})) as sim
from public.verse_feed_post_features
where verse_type = $2
  and top_aesthetic is null
  and img_emb is not null
  and emb_updated_at >= now() - ($3::text || ' hours')::interval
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

const SQL_PROMOTE_TO_CANONICAL = `
update public.verse_aesthetics_seed
set kind = 'canonical',
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'promoted_at', now(),
      'promoted_run_id', $2
    )
where verse_type = $1
  and seed_key = $3;
`;

const SQL_DEACTIVATE_MERGED = `
update public.verse_aesthetics_seed
set is_active = false,
    updated_at = now(),
    meta = coalesce(meta, '{}'::jsonb) || jsonb_build_object(
      'merged_into', $3,
      'merged_at', now(),
      'merged_run_id', $4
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

function buildStableSeedKey({ verseType, centroid }) {
  // Fingerprint based on centroid shape, not cluster size.
  // This keeps the seed_key stable across runs even if the cluster grows.
  const fp = centroid.slice(0, 32).map((x) => Number(x).toFixed(4)).join(",");
  const h = sha1(`${verseType}:${fp}`).slice(0, 12);
  return `emg_${verseType}_${h}`;
}

async function callNamingAPI({ verseType, seedKey, thumbUrl, captions, nearestCanon }) {
  if (!NAME_API_URL || !thumbUrl) return null;

  // Node 18+ has global fetch. If your environment is older, upgrade it instead of suffering.
  if (typeof fetch !== "function") return null;

  const payload = {
    verse_type: verseType,
    seed_key: seedKey,
    image_url: thumbUrl,
    captions: captions || [],
    nearest_canonical: nearestCanon || [],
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

// ---------------- main ----------------
async function main() {
  const RUN_ID = `run_${new Date().toISOString().replace(/[:.]/g, "-")}_${sha1(Math.random()).slice(0, 6)}`;

  console.log(`\nSeed discovery (emergent -> canonical pipeline)`);
  console.log(`run_id: ${RUN_ID}`);
  console.log(`verse_type: ${VERSE_TYPE}`);
  console.log(`window_hours: ${WINDOW_HOURS}`);
  console.log(`max_candidates: ${MAX_CANDIDATES}`);
  console.log(`min_cluster_size: ${MIN_CLUSTER_SIZE}`);
  console.log(`neighbors_k: ${NEIGHBORS_K}`);
  console.log(`link_sim_thresh: ${LINK_SIM_THRESH}`);
  console.log(`min_emergent_p10: ${MIN_EMERGENT_P10}`);
  console.log(`min_emergent_mean: ${MIN_EMERGENT_MEAN}`);
  console.log(`novelty_max_canon_sim: ${NOVELTY_MAX_CANON_SIM}`);
  console.log(`promote_min_size: ${PROMOTE_MIN_SIZE}`);
  console.log(`promote_min_runs: ${PROMOTE_MIN_RUNS}`);
  console.log(`promote_min_p10: ${PROMOTE_MIN_P10}`);
  console.log(`name_api: ${NAME_API_URL ? "on" : "off"}\n`);

  const client = new Client({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
  });
  await client.connect();

  try {
    // 1) Load candidate embeddings (NULL pool)
    const candRes = await client.query(SQL_CANDIDATES, [VERSE_TYPE, String(WINDOW_HOURS), MAX_CANDIDATES]);
    const candidates = candRes.rows || [];
    console.log(`candidates (top_aesthetic is null): ${candidates.length}`);

    if (candidates.length < MIN_CLUSTER_SIZE) {
      console.log("Not enough candidates to cluster. Done.\n");
      return;
    }

    // 2) parse embeddings + index mapping
    const postIds = [];
    const embTextById = new Map();

    for (const row of candidates) {
      const postId = Number(row.post_id);
      const embText = row.emb;
      if (!postId || !embText) continue;
      postIds.push(postId);
      embTextById.set(postId, embText);
    }

    const idToIdx = new Map();
    for (let i = 0; i < postIds.length; i++) idToIdx.set(postIds[i], i);

    const uf = new UnionFind(postIds.length);

    // 3) Neighbor linking via pgvector KNN
    for (let i = 0; i < postIds.length; i++) {
      const pid = postIds[i];
      const embLit = embTextById.get(pid);
      if (!embLit) continue;

      const nRes = await client.query(SQL_NEIGHBORS, [embLit, VERSE_TYPE, String(WINDOW_HOURS), NEIGHBORS_K]);
      for (const n of (nRes.rows || [])) {
        const nid = Number(n.post_id);
        const sim = Number(n.sim);
        if (!nid || !Number.isFinite(sim)) continue;
        if (nid === pid) continue;
        if (sim < LINK_SIM_THRESH) continue;
        const j = idToIdx.get(nid);
        if (j === undefined) continue;
        uf.union(i, j);
      }

      if ((i + 1) % 50 === 0) console.log(`linked ${i + 1}/${postIds.length}`);
    }

    let groups = uf.groups();
    groups.sort((a, b) => b.length - a.length);

    // filter by size (base gate)
    groups = groups.filter((g) => g.length >= MIN_CLUSTER_SIZE);
    console.log(`clusters >= ${MIN_CLUSTER_SIZE}: ${groups.length}`);

    if (!groups.length) {
      console.log("No meaningful clusters. Done.\n");
      return;
    }

    const clustersToWrite = groups.slice(0, MAX_CLUSTERS);
    console.log(`writing up to ${clustersToWrite.length} clusters (MAX_CLUSTERS=${MAX_CLUSTERS})\n`);

    // 4) Mint emergents
    for (let c = 0; c < clustersToWrite.length; c++) {
      const g = clustersToWrite[c];
      const memberIds = g.map((idx) => postIds[idx]);

      // normalize member vectors
      const vecs = [];
      for (const mid of memberIds) {
        const t = embTextById.get(mid);
        const raw = parseVectorLiteral(t);
        if (!raw || raw.length !== EMBED_DIM) continue;
        const v = l2Normalize(raw);
        if (v) vecs.push({ postId: mid, v });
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

      // representative post (max sim to centroid)
      let rep = vecs[0].postId;
      let repSim = -Infinity;
      for (const it of vecs) {
        const s = dot(it.v, centroid);
        if (typeof s === "number" && s > repSim) {
          repSim = s;
          rep = it.postId;
        }
      }

      const thumbUrl = await tryGetThumbUrl(client, rep);
      const stats = simStats(vecs.map((x) => x.v), centroid);

      // --- NEW: emergent quality gates (cohesion + novelty) ---
      const p10 = stats?.p10 != null ? Number(stats.p10) : null;
      const mean = stats?.mean != null ? Number(stats.mean) : null;

      if (!stats || p10 == null || mean == null) {
        console.log(`- skip cluster (no stats) | size=${vecs.length}`);
        continue;
      }

      if (p10 < MIN_EMERGENT_P10) {
        console.log(`- skip cluster (weak cohesion p10=${p10.toFixed(4)} < ${MIN_EMERGENT_P10}) | size=${vecs.length}`);
        continue;
      }

      if (MIN_EMERGENT_MEAN > 0 && mean < MIN_EMERGENT_MEAN) {
        console.log(`- skip cluster (weak mean=${mean.toFixed(4)} < ${MIN_EMERGENT_MEAN}) | size=${vecs.length}`);
        continue;
      }

      if (bestCanonSim != null && bestCanonSim >= NOVELTY_MAX_CANON_SIM) {
        console.log(
          `- skip cluster (not novel, bestCanonSim=${bestCanonSim.toFixed(4)} >= ${NOVELTY_MAX_CANON_SIM}) | size=${vecs.length} | nearest=${nearestCanon?.[0]?.seed_key || "n/a"}`
        );
        continue;
      }
      // -------------------------------------------------------

      const seedKey = buildStableSeedKey({ verseType: VERSE_TYPE, centroid });

      // pull any prior meta so runs_seen increments across runs (even though we rotate out each run)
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
      const captions = await tryGetCaptions(client, memberIds, 10);
      const name = await callNamingAPI({
        verseType: VERSE_TYPE,
        seedKey,
        thumbUrl,
        captions,
        nearestCanon,
      });

      const title =
        (name?.title && name.title.length <= 80 ? name.title : "") ||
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

        representative: {
          post_id: rep,
          sim_to_centroid: Number(repSim.toFixed(6)),
          thumb_url: thumbUrl,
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
        sample_post_ids: memberIds.slice(0, 50),
        naming: {
          used_api: Boolean(name),
          captions_used: captions.slice(0, 10),
        },
      };

      console.log(
        `+ upsert emergent ${seedKey} | size=${vecs.length} | runs=${meta.runs_seen} | p10=${meta.stats?.p10 ?? "n/a"} | canonSim=${bestCanonSim != null ? bestCanonSim.toFixed(4) : "n/a"} | thumb=${thumbUrl ? "yes" : "no"}`
      );

      // seed_vec kept empty for MVP (you can add text vec / tag vec later)
      const seedVecJson = {};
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
    const rot = await client.query(SQL_ROTATE_OUT_STALE_EMERGENTS, [VERSE_TYPE, RUN_ID]);
    console.log(`\nrotated out stale emergents: ${rot.rowCount || 0}`);

    // 6) Promotion step: emergent -> canonical if stable + strong
    console.log(`Promotion pass (emergent -> canonical)...`);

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
        console.log(`- merge ${seedKey} into ${bestKey} (dup sim=${bestSim.toFixed(4)})`);
        await client.query(SQL_DEACTIVATE_MERGED, [VERSE_TYPE, seedKey, bestKey, RUN_ID]);
        merged += 1;
        continue;
      }

      console.log(`* promote ${seedKey} -> canonical (runs=${runs}, size=${size}, p10=${p10.toFixed(4)})`);
      await client.query(SQL_PROMOTE_TO_CANONICAL, [VERSE_TYPE, RUN_ID, seedKey]);
      promoted += 1;
    }

    console.log(`\nDone.`);
    console.log(`promoted: ${promoted}`);
    console.log(`merged/deactivated: ${merged}`);
    console.log(`active emergents this run: explore gets fresh blood 🩸\n`);
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error("\n❌ discoverEmergentSeeds failed:", e?.message || e);
  process.exit(1);
});
