#!/usr/bin/env node
/**
 * Backfill the embeddings that promotion dropped.
 *
 *   node scripts/backfillPromotedPostEmbeddings.mjs plan
 *   node scripts/backfillPromotedPostEmbeddings.mjs apply --yes
 *
 * ─── Why this exists ────────────────────────────────────────────────────────
 *
 * `seedAssetPromotionService.coerceVectorLiteral` required `Array.isArray`,
 * and PostgREST returns a `vector` column as a STRING. So every promoted post
 * copied its aesthetic LABEL across and silently dropped the VECTOR. 2,950 of
 * 2,985 posts in the Aesthetics verse ended up carrying a name the feed could
 * read with no embedding the feed could reason about.
 *
 * The coercion is fixed, so new promotions are correct. This repairs the ones
 * already written.
 *
 * NOTHING IS RECOMPUTED. The vector for each of these images already exists —
 * it was computed by the worker when the image was ingested as a seed asset,
 * and lives in `verse_seed_asset_features` keyed by `asset_id`. This is a copy
 * across a join, not a CLIP run: no GPU, no queue, no worker involvement.
 *
 * ─── Safety ─────────────────────────────────────────────────────────────────
 *
 *   * Only touches rows whose post feature has NO `img_emb`. A post that
 *     already has a vector is never overwritten, so a re-run cannot damage a
 *     correct row and cannot undo a later worker result.
 *   * Only touches posts that ARE promotions (`metadata ? 'seedAsset'`).
 *     Authored posts are the worker's business and are left alone.
 *   * Labels are filled only where the post has none. A label written by the
 *     worker after promotion is newer evidence than the seed asset's and wins.
 *   * One transaction, batched, with a verification read before commit.
 */
import "dotenv/config";
import pg from "pg";

const MODE = String(process.argv[2] || "plan").toLowerCase();
const CONFIRMED = process.argv.includes("--yes");
const BATCH = Number(process.env.BACKFILL_BATCH || 500);

if (!["plan", "apply"].includes(MODE)) {
  console.error("Usage: node scripts/backfillPromotedPostEmbeddings.mjs <plan|apply> [--yes]");
  process.exit(2);
}
if (MODE === "apply" && !CONFIRMED) {
  console.error("Refusing to write without --yes.");
  process.exit(2);
}

const DATABASE_URL = String(process.env.DATABASE_URL || "").trim();
if (!DATABASE_URL) {
  console.error("DATABASE_URL is not set.");
  process.exit(2);
}

// The one predicate the whole script is built on, written once so the plan and
// the apply cannot describe different row sets.
const CANDIDATE_PREDICATE = `
  from public.rora_posts p
  join public.verse_feed_post_features pf
    on pf.post_id = p.id and pf.verse_type = p.verse_type
  join public.verse_seed_asset_features sf
    on sf.asset_id = nullif(p.metadata->'seedAsset'->>'id','')::uuid
  where p.metadata ? 'seedAsset'
    and pf.img_emb is null
    and sf.img_emb is not null
`;

// TLS IS VERIFIED. Most scripts in this repo pass `rejectUnauthorized: false`,
// and `accountDeletionManifest.pgproof.mjs` records why: it is "a real weakness
// — a MITM on this connection would go unnoticed", left in place because the
// fix was believed to be repo-wide.
//
// It is not. Supabase's certificate chains to a public CA, so Node's default
// trust store validates it with no `ca` option and no pinning — verified on
// 2026-08-27 against this exact DATABASE_URL. This script carries database
// credentials over the public internet and rewrites 2,949 rows, so it verifies.
//
// The escape hatch is explicit and opt-in, for a deployment behind a TLS proxy
// with a private CA. Default is secure; disabling it takes a deliberate act.
const allowInsecureTls = String(process.env.PGSSL_ALLOW_INSECURE || "").trim() === "1";
if (allowInsecureTls) {
  console.warn("  WARNING: PGSSL_ALLOW_INSECURE=1 — certificate verification is OFF for this run.");
}
const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: allowInsecureTls ? { rejectUnauthorized: false } : { rejectUnauthorized: true },
});
await client.connect();

function say(label, value) {
  console.log(`  ${label.padEnd(34)} ${value}`);
}

try {
  // ── Survey ───────────────────────────────────────────────────────────────
  const before = await client.query(`
    select
      count(*)::int total,
      count(*) filter (where p.metadata ? 'seedAsset')::int promotions,
      count(pf.img_emb)::int with_vector
    from public.rora_posts p
    join public.verse_feed_post_features pf
      on pf.post_id = p.id and pf.verse_type = p.verse_type
  `);

  const candidates = await client.query(`select count(*)::int c ${CANDIDATE_PREDICATE}`);
  const orphans = await client.query(`
    select count(*)::int c
    from public.rora_posts p
    join public.verse_feed_post_features pf
      on pf.post_id = p.id and pf.verse_type = p.verse_type
    left join public.verse_seed_asset_features sf
      on sf.asset_id = nullif(p.metadata->'seedAsset'->>'id','')::uuid
    where p.metadata ? 'seedAsset'
      and pf.img_emb is null
      and (sf.asset_id is null or sf.img_emb is null)
  `);

  const b = before.rows[0];
  console.log(`\n  ── Before ${"─".repeat(46)}`);
  say("post feature rows", b.total);
  say("of which promotions", b.promotions);
  say("with a vector", `${b.with_vector}  (${((b.with_vector / b.total) * 100).toFixed(1)}%)`);
  console.log(`\n  ── Repairable ${"─".repeat(42)}`);
  say("copyable from seed features", candidates.rows[0].c);
  say("no seed vector to copy", `${orphans.rows[0].c}  (needs a real CLIP run)`);

  if (MODE === "plan") {
    const projected = b.with_vector + candidates.rows[0].c;
    console.log(`\n  ── After (projected) ${"─".repeat(35)}`);
    say("would have a vector", `${projected}  (${((projected / b.total) * 100).toFixed(1)}%)`);
    console.log("\n  plan only — nothing written. Re-run with `apply --yes`.\n");
    process.exit(0);
  }

  // ── Apply ────────────────────────────────────────────────────────────────
  await client.query("begin");

  let copied = 0;
  for (;;) {
    // Batched by primary key rather than OFFSET: the predicate stops matching
    // as rows are repaired, so an offset would skip rows on every pass.
    const res = await client.query(
      `
      with batch as (
        select p.id as post_id, p.verse_type
        ${CANDIDATE_PREDICATE}
        order by p.id
        limit $1
      )
      update public.verse_feed_post_features pf
         set img_emb        = sf.img_emb,
             txt_emb        = coalesce(sf.txt_emb, pf.txt_emb),
             emb_model      = coalesce(sf.emb_model, pf.emb_model),
             emb_version    = coalesce(sf.emb_version, pf.emb_version),
             emb_updated_at = coalesce(sf.emb_updated_at, now()),
             -- Labels fill a GAP, never overwrite. A label already on the post
             -- came from the worker and is newer evidence than the asset's.
             aesthetic_vec     = case when pf.aesthetic_vec = '{}'::jsonb
                                      then coalesce(sf.aesthetic_vec, pf.aesthetic_vec)
                                      else pf.aesthetic_vec end,
             top_aesthetic     = coalesce(pf.top_aesthetic, sf.top_aesthetic),
             top_aesthetic_sim = coalesce(pf.top_aesthetic_sim, sf.top_aesthetic_sim),
             top_aesthetics    = case when coalesce(cardinality(pf.top_aesthetics), 0) = 0
                                      then coalesce(sf.top_aesthetics, pf.top_aesthetics)
                                      else pf.top_aesthetics end,
             updated_at     = now()
        from batch b
        join public.rora_posts p2 on p2.id = b.post_id
        join public.verse_seed_asset_features sf
          on sf.asset_id = nullif(p2.metadata->'seedAsset'->>'id','')::uuid
       where pf.post_id = b.post_id and pf.verse_type = b.verse_type
      returning pf.post_id
      `,
      [BATCH],
    );
    if (res.rowCount === 0) break;
    copied += res.rowCount;
    process.stdout.write(`\r  copying… ${copied}`);
  }
  process.stdout.write("\r" + " ".repeat(40) + "\r");

  // ── Verify inside the transaction, before commit ─────────────────────────
  const after = await client.query(`
    select count(*)::int total, count(pf.img_emb)::int with_vector
    from public.rora_posts p
    join public.verse_feed_post_features pf
      on pf.post_id = p.id and pf.verse_type = p.verse_type
  `);
  const remaining = await client.query(`select count(*)::int c ${CANDIDATE_PREDICATE}`);
  const dims = await client.query(`
    select count(*)::int bad
    from public.verse_feed_post_features
    where img_emb is not null and vector_dims(img_emb) <> 512
  `);

  if (remaining.rows[0].c !== 0) {
    await client.query("rollback");
    console.error(`\n  ROLLED BACK — ${remaining.rows[0].c} candidates still unrepaired after the loop.\n`);
    process.exit(1);
  }
  if (dims.rows[0].bad !== 0) {
    await client.query("rollback");
    console.error(`\n  ROLLED BACK — ${dims.rows[0].bad} rows have a non-512 vector.\n`);
    process.exit(1);
  }

  await client.query("commit");

  const a = after.rows[0];
  console.log(`\n  ── After ${"─".repeat(47)}`);
  say("rows repaired", copied);
  say("with a vector", `${a.with_vector}  (${((a.with_vector / a.total) * 100).toFixed(1)}%)`);
  say("still without", a.total - a.with_vector);
  console.log("\n  committed.\n");
} catch (err) {
  try { await client.query("rollback"); } catch { /* already closed */ }
  console.error(`\n  FAILED — ${err.message}\n`);
  process.exitCode = 1;
} finally {
  await client.end();
}
