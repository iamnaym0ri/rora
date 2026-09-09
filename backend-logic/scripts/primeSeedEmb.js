#!/usr/bin/env node
/**
 * primeSeedEmb.js
 *
 * Walk datasets//(pos|neg), upload images to Supabase Storage,
 * embed via worker /embed/image, compute canonical prototype seed embedding,
 * and upsert into public.verse_aesthetics_seed.
 *
 * Expected folder structure:
 *   datasets/
 *     grunge/
 *       pos/  (50 imgs)
 *       neg/  (50 imgs)
 *     scene/
 *       pos/
 *       neg/
 *     ...
 *
 * Env required:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 *   SUPABASE_BUCKET              (optional, default "rora-media")
 *   EMBED_WORKER_URL
 *   EMBED_WORKER_TOKEN           (must match worker auth)
 *
 * Optional env:
 *   VERSE_TYPE                   (default "aesthetics")
 *   UPLOAD_PREFIX                (default "aesthetic-seeds")
 *   CONCURRENCY_UPLOAD           (default 6)
 *   CONCURRENCY_EMBED            (default 4)
 *   DRY_RUN                      ("1" to skip DB upsert)
 *
 * Run:
 *   node scripts/primeSeedEmb.js --datasets=./datasets --verseType=aesthetics
 */

import fs from "fs/promises";
import path from "path";
import crypto from "crypto";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";

// Historical inventory classification grants no permission to reprocess this
// corpus. A separate reviewed source/purpose decision is required to resume.
if (process.env.RORA_REVIEWED_SEED_PROCESSING !== 'true') {
  throw Object.assign(new Error('Seed processing is paused pending source and purpose review'), { code: 'seed_processing_paused' });
}

// ------------------------- CLI args -------------------------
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

const DATASETS_DIR = path.resolve(args.datasets || "./datasets");
const VERSE_TYPE = String(args.verseType || process.env.VERSE_TYPE || "aesthetics");
const BUCKET = String(args.bucket || process.env.SUPABASE_BUCKET || "rora-media");
const UPLOAD_PREFIX = String(args.uploadPrefix || process.env.UPLOAD_PREFIX || "aesthetic-seeds");

const CONCURRENCY_UPLOAD = Number(args.concUpload || process.env.CONCURRENCY_UPLOAD || 6);
const CONCURRENCY_EMBED = Number(args.concEmbed || process.env.CONCURRENCY_EMBED || 4);

const DRY_RUN = String(args.dryRun || process.env.DRY_RUN || "0") === "1";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const EMBED_WORKER_URL = process.env.EMBED_WORKER_URL;
const EMBED_WORKER_TOKEN = process.env.EMBED_WORKER_TOKEN;

// ------------------------- sanity checks -------------------------
function must(v, name) {
  if (!v) throw new Error(`Missing required env: ${name}`);
  return v;
}
must(SUPABASE_URL, "SUPABASE_URL");
must(SUPABASE_SERVICE_ROLE_KEY, "SUPABASE_SERVICE_ROLE_KEY");
must(EMBED_WORKER_URL, "EMBED_WORKER_URL");
must(EMBED_WORKER_TOKEN, "EMBED_WORKER_TOKEN");

// ------------------------- supabase client -------------------------
const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

// ------------------------- canonical config -------------------------
const CANON = {
  grunge: {
    title: "Grunge",
    subtitle: "Rust, chains, distortion",
    seedText: "grunge rust chains flash distortion band merch distressed industrial",
    seedTags: ["grunge", "rust", "chains", "distortion", "industrial"],
  },
  y2k: {
    title: "Y2K",
    subtitle: "Chrome pop, cyber-glam, flash",
    seedText: "y2k chrome glossy cyber glam flash metallic futuristic",
    seedTags: ["y2k", "chrome", "glossy", "cyber", "flash"],
  },
  softgirl: {
    title: "Soft Girl",
    subtitle: "Pastels, cozy minimal, cute",
    seedText: "soft girl pastel cozy minimal cute blush bows gentle",
    seedTags: ["softgirl", "pastel", "cozy", "cute", "bows"],
  },
  scene: {
    title: "Scene",
    subtitle: "Neon, emo, myspace energy",
    seedText: "scene neon emo myspace hair striped rawr alt",
    seedTags: ["scene", "neon", "emo", "myspace", "alt"],
  },
  pink: {
    title: "Pink",
    subtitle: "Sweet, dreamy, glossy charm",
    seedText: "pink dreamy glossy bows blush sweet sparkle",
    seedTags: ["pink", "dreamy", "glossy", "sweet", "sparkle"],
  },
  goth: {
    title: "Goth",
    subtitle: "Black lace, silver, cathedrals",
    seedText: "goth black lace cathedral silver dark noir vamp",
    seedTags: ["goth", "dark", "black", "lace", "cathedral"],
  },
};

// ------------------------- small utils -------------------------
const IMG_EXT = new Set([".jpg", ".jpeg", ".png", ".webp"]);

function extToMime(ext) {
  const e = ext.toLowerCase();
  if (e === ".png") return "image/png";
  if (e === ".webp") return "image/webp";
  return "image/jpeg";
}

function sha1(s) {
  return crypto.createHash("sha1").update(String(s)).digest("hex");
}

async function listDirs(p) {
  const ents = await fs.readdir(p, { withFileTypes: true });
  return ents.filter((e) => e.isDirectory()).map((e) => e.name);
}

async function listImages(dir) {
  let ents = [];
  try {
    ents = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  return ents
    .filter((e) => e.isFile())
    .map((e) => e.name)
    .filter((n) => IMG_EXT.has(path.extname(n).toLowerCase()))
    .map((n) => path.join(dir, n));
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function toVectorLiteral(v) {
  if (!Array.isArray(v) || !v.length) return null;
  // safety: ensure finite numbers
  for (const x of v) if (!Number.isFinite(Number(x))) throw new Error("seedEmb has non-finite value");
  return `[${v.map((x) => Number(x)).join(",")}]`;
}


// concurrency mapper
async function mapLimit(items, limit, fn, onDone) {
  const out = new Array(items.length);
  let idx = 0;

  const workers = Array.from({ length: Math.max(1, limit) }, async () => {
    while (true) {
      const i = idx++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
      if (onDone) onDone(1, i);
    }
  });

  await Promise.all(workers);
  return out;
}

//progress helpers
function makeTicker(label, total, opts = {}) {
  const every = Number(opts.every || 10);
  const start = Date.now();
  let done = 0;

  function render(final = false) {
    const ms = Date.now() - start;
    const rate = ms > 0 ? (done / (ms / 1000)) : 0;
    const pct = total ? Math.floor((done / total) * 100) : 100;

    const msg = `${label} ${done}/${total} (${pct}%) | ${rate.toFixed(2)}/s`;
    process.stdout.write(`\r${msg}${" ".repeat(8)}`);
    if (final) process.stdout.write("\n");
  }

  return function tick(n = 1) {
    done += n;
    if (done === total || done % every === 0) render(done === total);
  };
}

// ------------------------- vector math -------------------------
function l2Normalize(v) {
  if (!Array.isArray(v)) return null;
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
  let count = 0;

  for (const v of vectors) {
    if (!v || v.length !== d) continue;
    for (let i = 0; i < d; i++) acc[i] += Number(v[i] || 0);
    count++;
  }
  if (!count) return null;
  for (let i = 0; i < d; i++) acc[i] /= count;
  return acc;
}

function subScaled(a, b, alpha) {
  if (!a) return null;
  const out = new Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = Number(a[i] || 0) - alpha * Number(b?.[i] || 0);
  return out;
}

function percentile(arr, p) {
  if (!arr?.length) return null;
  const xs = arr.slice().sort((x, y) => x - y);
  const idx = Math.max(0, Math.min(xs.length - 1, Math.floor((p / 100) * (xs.length - 1))));
  return xs[idx];
}

function statsSims(vectors, proto) {
  if (!vectors?.length || !proto) return null;
  const sims = vectors.map((v) => dot(v, proto)).filter((x) => typeof x === "number" && Number.isFinite(x));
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

// ------------------------- keyword vec (optional but nice) -------------------------
const AESTHETICS = [
  { id: "grunge",  keywords: ["grunge","distressed","chains","punk","riot","rust","industrial","denim","garage","concrete"] },
  { id: "y2k",     keywords: ["y2k","chrome","cyber","bling","futuristic","2000","glossy","metallic"] },
  { id: "softgirl",keywords: ["softgirl","pastel","cozy","cute","gentle","minimal","makeup","bows","blush"] },
  { id: "scene",   keywords: ["scene","neon","emo","alt","myspace","hair","striped","rawr"] },
  { id: "pink",    keywords: ["pink","princess","barbie","gloss","sparkle","rosy"] },
  { id: "goth",    keywords: ["goth","black","dark","lace","vamp","cathedral","noir"] },
];

function normalizeMap(m) {
  let s = 0;
  for (const k of Object.keys(m)) s += Math.max(0, Number(m[k] || 0));
  const out = {};
  if (s <= 0) {
    for (const a of AESTHETICS) out[a.id] = 0;
    return out;
  }
  for (const a of AESTHETICS) out[a.id] = Math.max(0, Number(m[a.id] || 0)) / s;
  return out;
}

function computeSeedVec(seedText, seedTags = []) {
  const text = `${seedText || ""} ${(seedTags || []).join(" ")}`.toLowerCase();
  const raw = {};
  for (const a of AESTHETICS) raw[a.id] = 0;

  for (const a of AESTHETICS) {
    for (const kw of a.keywords) {
      if (!kw) continue;
      const k = String(kw).toLowerCase();
      if (text.includes(k)) raw[a.id] += 1;
    }
  }
  return normalizeMap(raw);
}

// ------------------------- Supabase upload -------------------------
async function uploadToSupabase(localPath, seedKey, kind) {
  const buf = await fs.readFile(localPath);
  const ext = path.extname(localPath).toLowerCase();
  const mime = extToMime(ext);
  const base = path.basename(localPath);

  // stable-ish key: hash path + size to avoid collisions
  const h = sha1(`${seedKey}:${kind}:${base}:${buf.length}`);
  const objectKey = `${UPLOAD_PREFIX}/${VERSE_TYPE}/${seedKey}/${kind}/${h}${ext || ".jpg"}`;

  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(objectKey, buf, { contentType: mime, upsert: true });

  if (upErr) throw new Error(`upload failed: ${objectKey} :: ${upErr.message}`);

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(objectKey);
  const publicUrl = data?.publicUrl;

  if (!publicUrl) throw new Error(`publicUrl missing for ${objectKey}`);
  return { objectKey, publicUrl };
}

// ------------------------- Worker embed call -------------------------
async function embedImageUrl(url, traceId) {
  const endpoint = `${String(EMBED_WORKER_URL).replace(/\/+$/, "")}/embed/image`;
  const headers = {
    Authorization: `Bearer ${EMBED_WORKER_TOKEN}`,
    "Content-Type": "application/json",
    "X-Request-Id": traceId,
  };

  // light retry because networks love drama
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await axios.post(endpoint, { url }, { headers, timeout: 120000 });
      const emb = r?.data?.embedding || null;
      return emb;
    } catch (e) {
      const msg = e?.response?.data?.error || e?.message || String(e);
      if (attempt === 3) throw new Error(`embed failed: ${msg}`);
      await sleep(800 * attempt);
    }
  }
  return null;
}

// ------------------------- Prototype search -------------------------
function computePrototype(posVecs, negVecs) {
  // ensure normalized vectors
  const pos = posVecs.map(l2Normalize).filter(Boolean);
  const neg = negVecs.map(l2Normalize).filter(Boolean);

  if (pos.length < 3) throw new Error(`not enough positive embeddings (${pos.length})`);
  const dim = pos[0].length;
  if (!pos.every((v) => v.length === dim)) throw new Error("pos dim mismatch");
  if (neg.length && !neg.every((v) => v.length === dim)) throw new Error("neg dim mismatch");

  const TRIM_FRACS = [0, 0.05, 0.10, 0.15, 0.20];

  const meanNeg = neg.length ? l2Normalize(meanVec(neg)) : null;

  let best = null;

  for (const trimFrac of TRIM_FRACS) {
    // baseline mean from all pos
    const baseMean = l2Normalize(meanVec(pos));
    if (!baseMean) continue;

    // trim bottom fraction by sim to base mean
    let kept = pos;
    if (trimFrac > 0) {
      const sims = pos
        .map((v) => ({ v, s: dot(v, baseMean) }))
        .filter((x) => typeof x.s === "number" && Number.isFinite(x.s))
        .sort((a, b) => b.s - a.s);

      const dropN = Math.floor(trimFrac * sims.length);
      kept = sims.slice(0, Math.max(3, sims.length - dropN)).map((x) => x.v);
    }

    const meanPos = l2Normalize(meanVec(kept));
    if (!meanPos) continue;

    // alpha grid: coarse then refine
    const coarse = [];
    for (let a = 0; a <= 1.5 + 1e-9; a += 0.05) coarse.push(Number(a.toFixed(2)));

    function evalAlpha(alpha) {
      const raw = meanNeg ? subScaled(meanPos, meanNeg, alpha) : meanPos;
      const proto = l2Normalize(raw);
      if (!proto) return null;

      const pStats = statsSims(pos, proto);
      const nStats = neg.length ? statsSims(neg, proto) : { mean: 0, p90: 0 };

      if (!pStats) return null;

      // objective: strong positives, low negatives, plus tail separation
      const posMean = pStats.mean;
      const negMean = nStats?.mean ?? 0;
      const posP10 = pStats.p10 ?? posMean;
      const negP90 = nStats?.p90 ?? negMean;

      const obj = (posMean - negMean) + 0.25 * (posP10 - negP90);

      return {
        obj,
        alpha,
        trimFrac,
        proto,
        pStats,
        nStats,
        keptPosCount: kept.length,
      };
    }

    let localBest = null;
    for (const a of coarse) {
      const r = evalAlpha(a);
      if (!r) continue;
      if (!localBest || r.obj > localBest.obj) localBest = r;
    }

    if (localBest) {
      const a0 = localBest.alpha;
      const fine = [];
      const lo = Math.max(0, a0 - 0.12);
      const hi = Math.min(2.0, a0 + 0.12);
      for (let a = lo; a <= hi + 1e-9; a += 0.01) fine.push(Number(a.toFixed(2)));

      for (const a of fine) {
        const r = evalAlpha(a);
        if (!r) continue;
        if (!localBest || r.obj > localBest.obj) localBest = r;
      }
    }

    if (localBest && (!best || localBest.obj > best.obj)) best = localBest;
  }

  if (!best?.proto) throw new Error("prototype search failed");
  return best;
}

// ------------------------- DB upsert -------------------------
async function upsertSeedRow({
  verseType,
  seedKey,
  title,
  subtitle,
  seedText,
  seedTags,
  imageUrl,
  seedVec,
  seedEmb,
  meta,
}) {
  const payload = {
    verse_type: verseType,
    seed_key: seedKey,
    kind: "canonical",
    title,
    subtitle: subtitle || null,
    seed_text: seedText || null,
    seed_tags: Array.isArray(seedTags) ? seedTags : [],
    image_url: imageUrl || null,
    seed_vec: seedVec || null,
    seed_emb: seedEmb ? toVectorLiteral(seedEmb) : null, 
    meta: meta || {},
    is_active: true,
    updated_at: new Date().toISOString(),
  };

  if (DRY_RUN) {
    console.log(`[DRY_RUN] would upsert ${verseType}:${seedKey}`);
    return { ok: true, id: null };
  }

  const ups = await supabase
    .from("verse_aesthetics_seed")
    .upsert(payload, { onConflict: "verse_type,seed_key" })
    .select("id")
    .single();

  if (ups.error) throw new Error(`upsert failed: ${ups.error.message}`);
  return { ok: true, id: ups.data.id };
}

// ------------------------- main pipeline -------------------------
async function main() {
  console.log(`\nprimeSeedEmb.js`);
  console.log(`datasets: ${DATASETS_DIR}`);
  console.log(`verseType: ${VERSE_TYPE}`);
  console.log(`bucket: ${BUCKET}`);
  console.log(`uploadPrefix: ${UPLOAD_PREFIX}`);
  console.log(`dryRun: ${DRY_RUN}\n`);

  const seedFolders = await listDirs(DATASETS_DIR);
  if (!seedFolders.length) throw new Error(`No subfolders found under ${DATASETS_DIR}`);

  // only run folders that have pos/neg
  const targets = [];
  for (const f of seedFolders) {
    const base = path.join(DATASETS_DIR, f);
    const posDir = path.join(base, "pos");
    const negDir = path.join(base, "neg");

    const pos = await listImages(posDir);
    const neg = await listImages(negDir);

    if (!pos.length) {
      console.warn(`- skip ${f}: missing/empty pos/`);
      continue;
    }
    if (!neg.length) {
      console.warn(`- warn ${f}: missing/empty neg/ (will run without push-away)`);
    }

    targets.push({ seedKey: f, posDir, negDir, pos, neg });
  }

  if (!targets.length) throw new Error(`No valid datasets found (need datasets/<key>/pos at least)`);

  console.log(`Found ${targets.length} dataset(s): ${targets.map((t) => t.seedKey).join(", ")}\n`);

  for (const t of targets) {
    const traceId = `prime_${t.seedKey}_${Date.now()}_${Math.random().toString(16).slice(2)}`;
    console.log(`\n=== ${t.seedKey} ===`);
    console.log(`pos: ${t.pos.length} file(s)`);
    console.log(`neg: ${t.neg.length} file(s)`);

    // 1) upload
    console.log(`Uploading… (conc=${CONCURRENCY_UPLOAD})`);

    const tickPosUp = makeTicker(`upload ${t.seedKey} pos`, t.pos.length, { every: 5 });
    const posUp = await mapLimit(
        t.pos,
        CONCURRENCY_UPLOAD,
        async (p) => uploadToSupabase(p, t.seedKey, "pos"),
        () => tickPosUp(1)
    );

    const tickNegUp = makeTicker(`upload ${t.seedKey} neg`, t.neg.length, { every: 5 });
    const negUp = t.neg.length
    ? await mapLimit(
        t.neg,
        CONCURRENCY_UPLOAD,
        async (p) => uploadToSupabase(p, t.seedKey, "neg"),
        () => tickNegUp(1)
        )
    : [];

    // 2) embed
    console.log(`Embedding via worker… (conc=${CONCURRENCY_EMBED})`);

    const tickPosEmb = makeTicker(`embed ${t.seedKey} pos`, posUp.length, { every: 5 });
    const posEmbRaw = await mapLimit(
        posUp,
        CONCURRENCY_EMBED,
        async (u, i) => {
            const emb = await embedImageUrl(u.publicUrl, traceId);
            if (!Array.isArray(emb) || emb.length !== 512) {
            throw new Error(`pos emb bad shape at ${i} (len=${emb?.length})`);
            }
            return emb;
        },
        () => tickPosEmb(1)
    );

    const tickNegEmb = makeTicker(`embed ${t.seedKey} neg`, negUp.length, { every: 5 });
    const negEmbRaw = negUp.length
    ? await mapLimit(
        negUp,
        CONCURRENCY_EMBED,
        async (u, i) => {
            const emb = await embedImageUrl(u.publicUrl, traceId);
            if (!Array.isArray(emb) || emb.length !== 512) {
            throw new Error(`neg emb bad shape at ${i} (len=${emb?.length})`);
            }
            return emb;
        },
        () => tickNegEmb(1)
        )
    : [];

    // 3) prototype search
    console.log(`Computing prototype (trim + alpha search)…`);
    const best = computePrototype(posEmbRaw, negEmbRaw);

    const seedEmb = best.proto;
    const posEmbNorm = posEmbRaw.map(l2Normalize);

    let bestIdx = 0;
    let bestSim = -Infinity;

    for (let i = 0; i < posEmbNorm.length; i++) {
        const v = posEmbNorm[i];
        if (!v) continue;
        const s = dot(v, seedEmb);
        if (typeof s === "number" && s > bestSim) {
            bestSim = s;
            bestIdx = i;
        }
    }

    const thumb = posUp[bestIdx]?.publicUrl || posUp[0]?.publicUrl || null;
    const meta = {
      method: negEmbRaw.length ? "pos-neg+trim" : "mean_norm+trim",
      alpha: best.alpha,
      trimFrac: best.trimFrac,
      objective: Number(best.obj.toFixed(6)),
      n_images: {
        pos: posEmbRaw.length,
        neg: negEmbRaw.length,
        kept_pos: best.keptPosCount,
      },
      sims: {
        pos: {
          mean: Number(best.pStats.mean.toFixed(6)),
          p10: Number((best.pStats.p10 ?? 0).toFixed(6)),
          p50: Number((best.pStats.p50 ?? 0).toFixed(6)),
          p90: Number((best.pStats.p90 ?? 0).toFixed(6)),
          min: Number(best.pStats.min.toFixed(6)),
          max: Number(best.pStats.max.toFixed(6)),
        },
        neg: best.nStats
          ? {
              mean: Number((best.nStats.mean ?? 0).toFixed(6)),
              p90: Number((best.nStats.p90 ?? 0).toFixed(6)),
              min: Number((best.nStats.min ?? 0).toFixed(6)),
              max: Number((best.nStats.max ?? 0).toFixed(6)),
            }
          : null,
      },
      samples: {
        pos_object_keys: posUp.slice(0, 5).map((x) => x.objectKey),
        neg_object_keys: negUp.slice(0, 5).map((x) => x.objectKey),
      },
      worker: {
        embed_worker_url: EMBED_WORKER_URL,
        endpoint: "/embed/image",
      },
      traceId,
      generated_at: new Date().toISOString(),
    };

    // 4) row payload
    const conf = CANON[t.seedKey] || {
      title: t.seedKey,
      subtitle: null,
      seedText: `${t.seedKey} aesthetic`,
      seedTags: [t.seedKey],
    };

    const seedVec = computeSeedVec(conf.seedText, conf.seedTags);

    // 5) upsert
    console.log(`Upserting verse_aesthetics_seed row…`);
    const out = await upsertSeedRow({
      verseType: VERSE_TYPE,
      seedKey: t.seedKey,
      title: conf.title,
      subtitle: conf.subtitle,
      seedText: conf.seedText,
      seedTags: conf.seedTags,
      imageUrl: thumb,
      seedVec,
      seedEmb,
      meta,
    });

    console.log(`✅ ${t.seedKey} saved`, {
      id: out.id,
      alpha: best.alpha,
      trim: best.trimFrac,
      obj: Number(best.obj.toFixed(4)),
      posMean: Number(best.pStats.mean.toFixed(4)),
      negMean: Number((best.nStats?.mean ?? 0).toFixed(4)),
    });
  }

  console.log(`\nDone. Your canonical seeds are primed. Try not to become addicted to clustering next.\n`);
}

main().catch((e) => {
  console.error(`\n❌ primeSeedEmb failed:`, e?.message || e);
  process.exit(1);
});
