/**
 * verse_feed_candidates SQL artifact contract — Phase 1.
 *
 * The live proof (tests/verseFeedCandidatesLiveProof.mjs) verifies BEHAVIOR
 * against a real database with pgvector. This contract verifies the artifact's
 * SHAPE, and exists because several properties here are the kind that a
 * plausible-looking edit silently destroys:
 *
 *   - changing `LANGUAGE plpgsql` to `LANGUAGE sql` on the dispatcher would
 *     make the set_config statement impossible, and every KNN would quietly
 *     return 40 rows;
 *   - marking the dispatcher STABLE would be wrong for a function that sets a GUC;
 *   - "simplifying" the two KNN branches back into a COALESCE would look
 *     equivalent and silently lose the index (measured: 1.0ms -> 14.9ms at page
 *     size, HNSW index -> Seq Scan);
 *   - dropping the txt_emb fallback would look like dead code — 0 of 3,006 rows
 *     currently need it — and would break text-only posts, whose img_emb the
 *     worker sets to None by design;
 *   - moving hydration back above the LIMIT would restore the per-row cost over
 *     the whole candidate set (measured: 1,463ms -> 39ms when it was moved down).
 *
 * A contract that only checked "the file exists" would catch none of those.
 *
 * Run: node tests/verseFeedCandidatesSql.contract.mjs
 */

import assert from "node:assert/strict";
import fs from "node:fs";

const sql = fs.readFileSync(
  new URL("../scripts/sql/2026-09-02_verse_feed_candidates.sql", import.meta.url),
  "utf8",
);

let checks = 0;
const ok = (cond, label) => {
  assert.ok(cond, label);
  checks += 1;
};

// ── The ef_search trap ─────────────────────────────────────────────────────
{
  ok(
    /PERFORM set_config\('hnsw\.ef_search',\s*greatest\(40, v_budget\)::text,\s*true\)/.test(sql),
    "ef_search must be set transaction-locally and sized to the budget",
  );

  const dispatcher = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public.verse_feed_candidates_v1("),
    sql.indexOf("-- 4. Post Focus"),
  );
  ok(dispatcher.length > 0, "the dispatcher must be locatable");
  ok(
    /LANGUAGE plpgsql/.test(dispatcher),
    "the dispatcher must be plpgsql — a LANGUAGE sql body cannot run set_config before its query",
  );
  ok(
    !/^\s*STABLE\s*$/m.test(dispatcher),
    "the dispatcher must NOT be marked STABLE: it sets a GUC",
  );
  // The GUC must be its own statement. Inside a CTE it is not applied before the
  // index scan and the budget silently collapses to 40.
  ok(
    !/WITH[\s\S]{0,200}set_config\('hnsw\.ef_search'/.test(sql),
    "set_config must not be buried in a CTE",
  );
}

// ── Index reachability ─────────────────────────────────────────────────────
{
  const selector = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public._vfc_candidates_vector("),
    sql.indexOf("CREATE OR REPLACE FUNCTION public._vfc_candidates_latest("),
  );
  ok(selector.length > 0, "the vector selector must be locatable");
  ok(
    /ORDER BY f\.img_emb <=> p_query_emb/.test(selector),
    "the image branch must order by a bare column so the HNSW index is reachable",
  );
  ok(
    /ORDER BY f\.txt_emb <=> p_query_emb/.test(selector),
    "the text branch must order by a bare column too",
  );
  ok(
    !/ORDER BY COALESCE\([^)]*\) <=>/.test(selector),
    "ordering by a COALESCE expression must never return — no index can serve it",
  );
  // The two branches must partition, or a row with both embeddings is scored twice.
  ok(
    /f\.img_emb IS NOT NULL/.test(selector) && /f\.img_emb IS NULL[\s\S]*?f\.txt_emb IS NOT NULL/.test(selector),
    "the branches must partition on img_emb presence, preserving img-over-text preference",
  );
  ok(
    /verse_feed_post_features_txt_only_hnsw/.test(sql),
    "the img-less fallback branch needs its own partial index to stay indexed",
  );
}

// ── The text-only fallback must survive ────────────────────────────────────
{
  ok(
    /txt_emb/.test(sql),
    "the txt_emb fallback must exist — text-only posts have no img_emb by design",
  );
  ok(
    /COALESCE\(f\.img_emb, f\.txt_emb\)/.test(sql) === false ||
      /_vfc_candidates_vector/.test(sql),
    "the fallback must be expressed as branches, not a COALESCE ordering",
  );
}

// ── Hydration order ────────────────────────────────────────────────────────
{
  const dispatcher = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public.verse_feed_candidates_v1("),
    sql.indexOf("-- 4. Post Focus"),
  );
  ok(
    /ranked AS \(/.test(dispatcher),
    "there must be a ranked CTE that limits before hydration",
  );
  ok(
    dispatcher.indexOf("ranked AS (") < dispatcher.indexOf("rora_post_likes"),
    "the LIMIT must come before the per-row like/comment hydration",
  );
  ok(
    /FROM ranked r/.test(dispatcher),
    "hydration must read from the ranked (limited) set",
  );
}

// ── Eligibility and the timezone trap ──────────────────────────────────────
{
  ok(
    /p\.created_at <= \(\(now\(\) AT TIME ZONE 'UTC'\) \+ interval '60 seconds'\)/.test(sql),
    "eligibility must be evaluated in SQL with an explicit UTC basis",
  );
  ok(
    /\(p\.created_at AT TIME ZONE 'UTC'\)/.test(sql),
    "created_at must be returned as an unambiguous timestamptz",
  );
  ok(
    (sql.match(/AT TIME ZONE 'UTC'/g) || []).length >= 4,
    "every created_at read and comparison must carry the explicit UTC basis",
  );
}

// ── Containment: embeddings must never be returned ─────────────────────────
{
  const returnsBlocks = sql.match(/RETURNS TABLE \([\s\S]*?\)\nLANGUAGE/g) || [];
  ok(returnsBlocks.length >= 2, "the public functions must declare RETURNS TABLE");
  for (const block of returnsBlocks) {
    ok(
      !/\b(img_emb|txt_emb|taste_emb|seed_emb|aesthetic_vec)\b/.test(block),
      "no function may return an embedding column — embeddings are the 9.45 MB",
    );
  }
}

// ── Authority model ────────────────────────────────────────────────────────
{
  ok(
    /m\.visibility_state IS NULL OR m\.visibility_state = 'visible'/.test(sql),
    "moderation must be applied, matching Node's getNonVisibleSubjectIds",
  );
  // The visibility predicate must be scoped to the predefined path: on the
  // instance path the vocabulary is richer and membership decides, so applying
  // it there would be STRICTER than Node and would delete entitled content.
  ok(
    /p_verse_id IS NOT NULL\s*\n\s*OR p\.visibility IS NULL/.test(sql),
    "the visibility predicate must be limited to the predefined/template path",
  );
  ok(
    /Node keeps this authority/.test(sql),
    "the artifact must record that account privacy remains Node's authority",
  );
}

// ── Additive and reversible ────────────────────────────────────────────────
{
  ok(!/\bDROP TABLE\b/i.test(sql), "the artifact must not drop tables");
  ok(!/\bALTER TABLE\b/i.test(sql), "the artifact must not alter existing tables");
  ok(
    !/DROP FUNCTION(?![\s\S]{0,4000}ROLLBACK)/.test(sql.split("-- ROLLBACK")[0]),
    "no live DROP FUNCTION outside the rollback block",
  );
  ok(/^-- ROLLBACK$/m.test(sql) || /ROLLBACK/.test(sql), "a rollback block must be present");
  for (const fn of [
    "verse_post_detail_v1",
    "verse_feed_candidates_v1",
    "_vfc_candidates",
    "_vfc_candidates_trending",
    "_vfc_candidates_latest",
    "_vfc_candidates_vector",
  ]) {
    ok(
      new RegExp(`--\\s+DROP FUNCTION IF EXISTS public\\.${fn}\\(`).test(sql),
      `${fn} must appear in the rollback block`,
    );
  }
  for (const idx of [
    "rora_posts_verse_created_id_idx",
    "verse_feed_impressions_user_post_unengaged_idx",
    "verse_feed_events_verse_created_idx",
    "verse_feed_post_features_txt_only_hnsw",
  ]) {
    ok(sql.includes(`CREATE INDEX IF NOT EXISTS ${idx}`), `${idx} must be created idempotently`);
    ok(sql.includes(`DROP INDEX IF EXISTS public.${idx}`), `${idx} must appear in the rollback block`);
  }
}

// ── Exposure posture ───────────────────────────────────────────────────────
{
  ok(
    /REVOKE ALL ON FUNCTION public\.verse_feed_candidates_v1\([\s\S]*?\) FROM PUBLIC, anon, authenticated;/.test(sql),
    "the public entry point must be revoked from anon/authenticated",
  );
  ok(
    (sql.match(/GRANT EXECUTE ON FUNCTION[\s\S]*?TO service_role;/g) || []).length >= 5,
    "every installed function must be granted to service_role only",
  );
}

// ── Trending must not smuggle viewer taste in ──────────────────────────────
{
  const trending = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public._vfc_candidates_trending("),
    sql.indexOf("-- 3. Public dispatcher"),
  );
  ok(trending.length > 0, "the trending selector must be locatable");
  ok(
    !/taste_emb|taste_vec|aesthetic_vec/.test(trending),
    "Trending must take no viewer-taste input",
  );
  ok(
    /exp\(\s*\n?\s*-extract\(epoch FROM \(now\(\) - e\.created_at\)\)/.test(trending),
    "Trending must decay by event age — it is a rate, not a lifetime total",
  );
}

console.log(`verseFeedCandidatesSql.contract: ${checks} checks passed`);
