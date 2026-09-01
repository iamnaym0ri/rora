import "dotenv/config";
import pg from "pg";
import { logger } from "../shared/logger.js";

const { Client } = pg;

const DATABASE_URL = String(process.env.DATABASE_URL || "").trim();

if (!DATABASE_URL) {
  throw new Error("Missing DATABASE_URL");
}

const DEFAULT_VERSE_TYPE = "aesthetics";
// MUST MATCH `AESTHETIC_MATCH_THRESH` in embed-worker/rora_embed_worker.py.
// This sat at 0.30 while the worker used 0.20 — the exact two-paths-disagree
// failure the margin comment below warns about. Measured against the 100-centroid
// vocabulary, 0.30 would label only 11.4% of the corpus against 58.7% at 0.20.
const DEFAULT_THRESHOLD = 0.20;
// MUST MATCH `AESTHETIC_MATCH_MARGIN` in embed-worker/rora_embed_worker.py.
//
// Two paths write `top_aesthetic`: the worker, when it processes a job, and
// this script, when an operator relabels in bulk. If they apply different
// rules the corpus ends up labelled two different ways depending on which one
// touched a row last, and neither is wrong on its own — which makes the
// disagreement invisible until someone compares counts.
const DEFAULT_MARGIN = 0.013;  // re-derived for 100 centroids; see the worker for the derivation
const DEFAULT_TOPK = 3;

function parseArgs(argv = process.argv.slice(2)) {
  const out = {};
  for (const arg of argv) {
    if (arg === "--apply") {
      out.apply = "1";
      continue;
    }
    if (arg === "--dry-run" || arg === "--dryRun") {
      out.dryRun = "1";
      continue;
    }
    const match = arg.match(/^--([^=]+)=(.*)$/);
    if (match) out[match[1]] = match[2];
  }
  return out;
}

function toBoolean(value, defaultValue = false) {
  if (value == null || value === "") return defaultValue;
  const normalized = String(value).trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes" || normalized === "on";
}

function toNumber(value, fallback) {
  if (value == null || value === "") return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function buildDistributionObject(rows = []) {
  const out = {};
  for (const row of rows) {
    const key = String(row.top_aesthetic ?? "NULL");
    out[key] = Number(row.count || 0);
  }
  return out;
}

async function getLiveFeatureMetrics(client, verseType, tableName) {
  const result = await client.query(
    `
      select
        count(*) filter (where img_emb is not null or txt_emb is not null)::int as total,
        count(*) filter (where (img_emb is not null or txt_emb is not null) and top_aesthetic is null)::int as null_count
      from ${tableName}
      where verse_type = $1
    `,
    [verseType],
  );

  const distribution = await client.query(
    `
      select coalesce(top_aesthetic, 'NULL') as top_aesthetic, count(*)::int as count
      from ${tableName}
      where verse_type = $1
        and (img_emb is not null or txt_emb is not null)
      group by 1
      order by count desc, 1 asc
    `,
    [verseType],
  );

  return {
    total: Number(result.rows[0]?.total || 0),
    nullCount: Number(result.rows[0]?.null_count || 0),
    distributionRows: distribution.rows,
    distribution: buildDistributionObject(distribution.rows),
  };
}

async function getCanonicalSeedKeys(client, verseType) {
  const result = await client.query(
    `
      select seed_key
      from verse_aesthetics_seed
      where verse_type = $1
        and kind = 'canonical'
        and is_active = true
        and seed_emb is not null
      order by seed_key asc
    `,
    [verseType],
  );
  return result.rows.map((row) => String(row.seed_key));
}

async function createProjectionTables(client, verseType, threshold, topK, margin) {
  await client.query(`
    create temp table tmp_reclass_canon (
      seed_key text not null,
      seed_emb vector(512) not null
    ) on commit drop
  `);

  await client.query(
    `
      insert into tmp_reclass_canon (seed_key, seed_emb)
      select seed_key, seed_emb
      from verse_aesthetics_seed
      where verse_type = $1
        and kind = 'canonical'
        and is_active = true
        and seed_emb is not null
    `,
    [verseType],
  );

  const canonCount = await client.query(`select count(*)::int as count from tmp_reclass_canon`);
  const canonicalCount = Number(canonCount.rows[0]?.count || 0);
  if (canonicalCount <= 0) {
    throw new Error(`No active canonical seed embeddings found for verse_type='${verseType}'`);
  }

  await client.query(
    `
      create temp table tmp_post_reclass on commit drop as
      select
        pf.post_id,
        pf.verse_type,
        pf.top_aesthetic as old_top_aesthetic,
        pf.top_aesthetics as old_top_aesthetics,
        pf.top_aesthetic_sim as old_top_aesthetic_sim,
        best.best_seed_key,
        best.best_sim,
        case
          -- Two gates, the same pair the worker applies: close enough at all,
          -- AND clearly closer than the runner-up. A single canonical has no
          -- runner-up, so a null second_sim satisfies the margin.
          when best.best_sim is not null
           and best.best_sim >= $2
           and (best.second_sim is null or (best.best_sim - best.second_sim) >= $4)
            then best.best_seed_key
          else null
        end as new_top_aesthetic,
        coalesce(best.top_seed_keys, '{}'::text[]) as new_top_aesthetics
      from verse_feed_post_features pf
      cross join lateral (
        select coalesce(pf.img_emb, pf.txt_emb) as query_emb
      ) q
      cross join lateral (
        select
          (array_agg(r.seed_key order by r.dist asc, r.seed_key asc))[1] as best_seed_key,
          ((array_agg(r.sim order by r.dist asc, r.seed_key asc))[1])::real as best_sim,
          ((array_agg(r.sim order by r.dist asc, r.seed_key asc))[2])::real as second_sim,
          array_agg(r.seed_key order by r.dist asc, r.seed_key asc) as top_seed_keys
        from (
          select
            c.seed_key,
            (q.query_emb <=> c.seed_emb) as dist,
            (1 - (q.query_emb <=> c.seed_emb)) as sim
          from tmp_reclass_canon c
          order by q.query_emb <=> c.seed_emb asc, c.seed_key asc
          limit $3
        ) r
      ) best
      where pf.verse_type = $1
        and q.query_emb is not null
    `,
    [verseType, threshold, topK, margin],
  );

  await client.query(
    `
      create temp table tmp_seed_reclass on commit drop as
      select
        sf.asset_id,
        sf.verse_type,
        sf.top_aesthetic as old_top_aesthetic,
        sf.top_aesthetics as old_top_aesthetics,
        sf.top_aesthetic_sim as old_top_aesthetic_sim,
        best.best_seed_key,
        best.best_sim,
        case
          -- Two gates, the same pair the worker applies: close enough at all,
          -- AND clearly closer than the runner-up. A single canonical has no
          -- runner-up, so a null second_sim satisfies the margin.
          when best.best_sim is not null
           and best.best_sim >= $2
           and (best.second_sim is null or (best.best_sim - best.second_sim) >= $4)
            then best.best_seed_key
          else null
        end as new_top_aesthetic,
        coalesce(best.top_seed_keys, '{}'::text[]) as new_top_aesthetics
      from verse_seed_asset_features sf
      cross join lateral (
        select coalesce(sf.img_emb, sf.txt_emb) as query_emb
      ) q
      cross join lateral (
        select
          (array_agg(r.seed_key order by r.dist asc, r.seed_key asc))[1] as best_seed_key,
          ((array_agg(r.sim order by r.dist asc, r.seed_key asc))[1])::real as best_sim,
          ((array_agg(r.sim order by r.dist asc, r.seed_key asc))[2])::real as second_sim,
          array_agg(r.seed_key order by r.dist asc, r.seed_key asc) as top_seed_keys
        from (
          select
            c.seed_key,
            (q.query_emb <=> c.seed_emb) as dist,
            (1 - (q.query_emb <=> c.seed_emb)) as sim
          from tmp_reclass_canon c
          order by q.query_emb <=> c.seed_emb asc, c.seed_key asc
          limit $3
        ) r
      ) best
      where sf.verse_type = $1
        and q.query_emb is not null
    `,
    [verseType, threshold, topK, margin],
  );

  await client.query(
    `
      create temp table tmp_promoted_post_sync on commit drop as
      select
        sa.promoted_post_id as post_id,
        sa.verse_type,
        pf.top_aesthetic as old_top_aesthetic,
        pf.top_aesthetics as old_top_aesthetics,
        pf.top_aesthetic_sim as old_top_aesthetic_sim,
        sr.new_top_aesthetic,
        sr.new_top_aesthetics,
        sr.best_sim as new_top_aesthetic_sim
      from verse_seed_assets sa
      join tmp_seed_reclass sr
        on sr.asset_id = sa.id
       and sr.verse_type = sa.verse_type
      join verse_feed_post_features pf
        on pf.post_id = sa.promoted_post_id
       and pf.verse_type = sa.verse_type
      where sa.verse_type = $1
        and sa.promoted_post_id is not null
    `,
    [verseType],
  );

  return { canonicalCount };
}

async function getProjectionStats(client, tempTable, idColumn) {
  const summary = await client.query(`
    select
      count(*)::int as total_examined,
      count(*) filter (
        where old_top_aesthetic is distinct from new_top_aesthetic
      )::int as top_label_changes,
      count(*) filter (
        where old_top_aesthetic is null and new_top_aesthetic is not null
      )::int as null_to_canonical,
      count(*) filter (
        where old_top_aesthetic is not null and new_top_aesthetic is null
      )::int as canonical_to_null,
      count(*) filter (
        where old_top_aesthetic is distinct from new_top_aesthetic
          and old_top_aesthetic is not null
          and new_top_aesthetic is not null
      )::int as canonical_to_canonical,
      count(*) filter (
        where old_top_aesthetic is not distinct from new_top_aesthetic
      )::int as unchanged_top_label,
      count(*) filter (
        where old_top_aesthetics is distinct from new_top_aesthetics
           or old_top_aesthetic_sim is distinct from best_sim
      )::int as secondary_field_changes,
      count(*) filter (
        where old_top_aesthetic is distinct from new_top_aesthetic
           or old_top_aesthetics is distinct from new_top_aesthetics
           or old_top_aesthetic_sim is distinct from best_sim
      )::int as rows_needing_update,
      count(*) filter (
        where new_top_aesthetic is null
      )::int as projected_null_count
    from ${tempTable}
  `);

  const distribution = await client.query(`
    select coalesce(new_top_aesthetic, 'NULL') as top_aesthetic, count(*)::int as count
    from ${tempTable}
    group by 1
    order by count desc, 1 asc
  `);

  const examples = await client.query(`
    select
      ${idColumn}::text as id,
      old_top_aesthetic,
      new_top_aesthetic,
      round(best_sim::numeric, 4) as best_sim,
      new_top_aesthetics
    from ${tempTable}
    where old_top_aesthetic is distinct from new_top_aesthetic
    order by best_sim desc nulls last, ${idColumn} asc
    limit 10
  `);

  return {
    ...summary.rows[0],
    distributionRows: distribution.rows,
    distribution: buildDistributionObject(distribution.rows),
    examples: examples.rows,
  };
}

async function getPromotedSyncStats(client) {
  const summary = await client.query(`
    select
      count(*)::int as total_promoted_rows,
      count(*) filter (
        where old_top_aesthetic is distinct from new_top_aesthetic
           or old_top_aesthetics is distinct from new_top_aesthetics
           or old_top_aesthetic_sim is distinct from new_top_aesthetic_sim
      )::int as rows_needing_update
    from tmp_promoted_post_sync
  `);

  const examples = await client.query(`
    select
      post_id::text as post_id,
      old_top_aesthetic,
      new_top_aesthetic,
      round(new_top_aesthetic_sim::numeric, 4) as new_top_aesthetic_sim
    from tmp_promoted_post_sync
    where old_top_aesthetic is distinct from new_top_aesthetic
       or old_top_aesthetics is distinct from new_top_aesthetics
       or old_top_aesthetic_sim is distinct from new_top_aesthetic_sim
    order by post_id asc
    limit 10
  `);

  return {
    ...summary.rows[0],
    examples: examples.rows,
  };
}

async function applyProjectedUpdates(client) {
  const postUpdate = await client.query(`
    update verse_feed_post_features pf
    set
      top_aesthetic = tp.new_top_aesthetic,
      top_aesthetics = tp.new_top_aesthetics,
      top_aesthetic_sim = tp.best_sim,
      updated_at = now()
    from tmp_post_reclass tp
    where pf.post_id = tp.post_id
      and pf.verse_type = tp.verse_type
      and (
        pf.top_aesthetic is distinct from tp.new_top_aesthetic
        or pf.top_aesthetics is distinct from tp.new_top_aesthetics
        or pf.top_aesthetic_sim is distinct from tp.best_sim
      )
  `);

  const seedUpdate = await client.query(`
    update verse_seed_asset_features sf
    set
      top_aesthetic = ts.new_top_aesthetic,
      top_aesthetics = ts.new_top_aesthetics,
      top_aesthetic_sim = ts.best_sim,
      updated_at = now()
    from tmp_seed_reclass ts
    where sf.asset_id = ts.asset_id
      and sf.verse_type = ts.verse_type
      and (
        sf.top_aesthetic is distinct from ts.new_top_aesthetic
        or sf.top_aesthetics is distinct from ts.new_top_aesthetics
        or sf.top_aesthetic_sim is distinct from ts.best_sim
      )
  `);

  const promotedUpdate = await client.query(`
    update verse_feed_post_features pf
    set
      top_aesthetic = ps.new_top_aesthetic,
      top_aesthetics = ps.new_top_aesthetics,
      top_aesthetic_sim = ps.new_top_aesthetic_sim,
      updated_at = now()
    from tmp_promoted_post_sync ps
    where pf.post_id = ps.post_id
      and pf.verse_type = ps.verse_type
      and (
        pf.top_aesthetic is distinct from ps.new_top_aesthetic
        or pf.top_aesthetics is distinct from ps.new_top_aesthetics
        or pf.top_aesthetic_sim is distinct from ps.new_top_aesthetic_sim
      )
  `);

  return {
    postFeatureRowsUpdated: postUpdate.rowCount,
    seedFeatureRowsUpdated: seedUpdate.rowCount,
    promotedPostRowsResynced: promotedUpdate.rowCount,
  };
}

async function insertTripwireSnapshot(client, {
  batchId,
  waveVersion,
  notes,
  entity,
  totalProcessed,
  nullCount,
  distribution,
}) {
  await client.query(
    `
      insert into verse_classification_tripwire (
        batch_id,
        timestamp,
        total_processed,
        null_count,
        distribution,
        wave_version,
        notes
      ) values (
        $1,
        now(),
        $2,
        $3,
        $4::jsonb,
        $5,
        $6
      )
    `,
    [
      `${batchId}_${entity}`,
      totalProcessed,
      nullCount,
      JSON.stringify(distribution),
      waveVersion,
      notes,
    ],
  );
}

async function main() {
  const args = parseArgs();
  const verseType = String(args.verseType || process.env.VERSE_TYPE || DEFAULT_VERSE_TYPE).trim() || DEFAULT_VERSE_TYPE;
  const threshold = toNumber(args.threshold ?? process.env.RECLASSIFY_THRESHOLD, DEFAULT_THRESHOLD);
  const margin = toNumber(args.margin ?? process.env.RECLASSIFY_MARGIN, DEFAULT_MARGIN);
  const topK = Math.max(1, Math.floor(toNumber(args.topK ?? process.env.RECLASSIFY_TOPK, DEFAULT_TOPK)));
  const apply = toBoolean(args.apply ?? process.env.APPLY, false) && !toBoolean(args.dryRun ?? process.env.DRY_RUN, false);

  const timestamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const batchId = `batch_reclassification_${verseType}_${timestamp}`;
  const waveVersion = "batch_reclassification";

  const client = new Client({ connectionString: DATABASE_URL });
  await client.connect();

  try {
    const canonicalSeedKeys = await getCanonicalSeedKeys(client, verseType);
    const beforePosts = await getLiveFeatureMetrics(client, verseType, "verse_feed_post_features");
    const beforeSeeds = await getLiveFeatureMetrics(client, verseType, "verse_seed_asset_features");

    await client.query("begin");

    const { canonicalCount } = await createProjectionTables(client, verseType, threshold, topK, margin);
    const projectedPosts = await getProjectionStats(client, "tmp_post_reclass", "post_id");
    const projectedSeeds = await getProjectionStats(client, "tmp_seed_reclass", "asset_id");
    const promotedSync = await getPromotedSyncStats(client);

    const summary = {
      mode: apply ? "apply" : "dry_run",
      verseType,
      threshold,
      topK,
      batchId,
      canonicalCount,
      canonicalSeedKeys,
      before: {
        posts: beforePosts,
        seedAssets: beforeSeeds,
      },
      projected: {
        posts: projectedPosts,
        seedAssets: projectedSeeds,
        promotedSync,
      },
    };

    if (!apply) {
      await client.query("rollback");
      logger.info(
        { context: "reclassifyExpandedCanonicals.dryRun", summary },
        "Expanded canonical reclassification dry-run completed"
      );
      return;
    }

    const updates = await applyProjectedUpdates(client);

    const postTripwireNotes = JSON.stringify({
      source: "scripts/reclassifyExpandedCanonicals.js",
      verseType,
      threshold,
      topK,
      entity: "posts",
      rowUpdates: updates.postFeatureRowsUpdated,
      promotedResyncRows: updates.promotedPostRowsResynced,
    });
    const seedTripwireNotes = JSON.stringify({
      source: "scripts/reclassifyExpandedCanonicals.js",
      verseType,
      threshold,
      topK,
      entity: "seed_assets",
      rowUpdates: updates.seedFeatureRowsUpdated,
    });

    await insertTripwireSnapshot(client, {
      batchId,
      waveVersion,
      notes: postTripwireNotes,
      entity: "posts",
      totalProcessed: Number(projectedPosts.total_examined || 0),
      nullCount: Number(projectedPosts.projected_null_count || 0),
      distribution: projectedPosts.distribution,
    });
    await insertTripwireSnapshot(client, {
      batchId,
      waveVersion,
      notes: seedTripwireNotes,
      entity: "seed_assets",
      totalProcessed: Number(projectedSeeds.total_examined || 0),
      nullCount: Number(projectedSeeds.projected_null_count || 0),
      distribution: projectedSeeds.distribution,
    });

    await client.query("commit");

    const afterPosts = await getLiveFeatureMetrics(client, verseType, "verse_feed_post_features");
    const afterSeeds = await getLiveFeatureMetrics(client, verseType, "verse_seed_asset_features");

    logger.info(
      {
        context: "reclassifyExpandedCanonicals.complete",
        summary: {
          ...summary,
          updates,
          after: {
            posts: afterPosts,
            seedAssets: afterSeeds,
          },
        },
      },
      "Expanded canonical reclassification completed"
    );
  } catch (err) {
    try {
      await client.query("rollback");
    } catch (_) {
      // Ignore rollback failure after the original error.
    }
    logger.error({ err, context: "reclassifyExpandedCanonicals" }, "Expanded canonical reclassification failed");
    process.exitCode = 1;
  } finally {
    await client.end();
  }
}

main();
