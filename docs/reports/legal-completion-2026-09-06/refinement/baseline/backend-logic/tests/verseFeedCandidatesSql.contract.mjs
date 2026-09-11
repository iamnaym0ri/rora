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

// ── Ranking blend and pipeline order ───────────────────────────────────────
{
  const dispatcher = sql.slice(
    sql.indexOf("CREATE OR REPLACE FUNCTION public.verse_feed_candidates_v1("),
    sql.indexOf("-- 4. Post Focus"),
  );

  // The pipeline order is load-bearing in both directions:
  //   filtered -> scored -> ranked -> project
  // `scored` must come BEFORE `ranked` so the blend sees every candidate — a
  // lower-similarity but very recent post has to be able to climb into the
  // page. `ranked` must come BEFORE the projection so the remaining per-row
  // work happens on the page, not the candidate set.
  const iFiltered = dispatcher.indexOf("filtered AS (");
  const iScored = dispatcher.indexOf("scored AS (");
  const iRanked = dispatcher.indexOf("ranked AS (");
  ok(iFiltered > -1 && iScored > -1 && iRanked > -1, "the pipeline CTEs must all exist");
  ok(iFiltered < iScored, "filtering must precede scoring");
  ok(
    iScored < iRanked,
    "the blend must be computed over the whole candidate set, before the LIMIT",
  );
  ok(/FROM ranked r/.test(dispatcher), "the projection must read from the limited set");

  // Counts are computed once in `scored` and reused. Recomputing them in the
  // projection would pay for them twice.
  const projection = dispatcher.slice(iRanked);
  ok(
    /r\.like_count/.test(projection) && /r\.comment_count/.test(projection),
    "the projection must reuse the counts computed during scoring",
  );
  ok(
    !/SELECT count\(DISTINCT l\.user_id\)[\s\S]{0,120}FROM public\.rora_post_likes/.test(projection),
    "the projection must not recompute like counts",
  );

  // The blend is a RELOCATION of getFeed's existing formula, not a redesign.
  // These weights must stay recognisable as that formula.
  ok(/0\.60 \* fl\.score/.test(dispatcher), "similarity weight must be 0.60");
  ok(/0\.24 \* exp\(/.test(dispatcher), "recency weight must be 0.24 with exponential decay");
  ok(/0\.12 \* \(ln\(1 \+ lk\.like_count \+ 0\.8 \* cm\.comment_count \+ 0\.1 \* fl\.view_count\)/.test(dispatcher),
     "popularity term must keep its log form and 0.8/0.1 sub-weights");
  ok(/- 0\.04 \* least\(im\.unengaged, 4\)/.test(dispatcher), "impression penalty must stay capped at 4");
  ok(/THEN 0\.08 ELSE 0/.test(dispatcher), "social boost must be 0.08");

  // Modes that must NOT be blended.
  ok(
    /WHEN v_mode IN \('latest', 'trending', 'related'\) THEN fl\.score/.test(dispatcher),
    "latest, trending and related must keep their own ordering, unblended",
  );

  // The cursor must key on the score the caller actually pages through.
  ok(
    /sc\.final_score < p_cursor_score/.test(dispatcher),
    "the keyset cursor must gate on the final blended score, not raw similarity",
  );
  ok(
    /ORDER BY sc\.final_score DESC, sc\.post_id DESC/.test(dispatcher),
    "ranking must order by the final score",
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
  // One live DROP is legitimate and intentional: the dispatcher gained a
  // trailing parameter after first install, and leaving the old arity
  // resolvable would make every call ambiguous. It must be IF EXISTS, and it
  // must only ever target this artifact's OWN functions — never anything the
  // artifact did not create.
  const liveBody = sql.split("-- ROLLBACK")[0];
  const liveDrops = liveBody.match(/DROP FUNCTION[^;]*;/g) || [];
  // The real invariant is not a count — it is that every live DROP targets a
  // function this artifact itself creates. Two exist today: the dispatcher
  // gained a trailing parameter, and verse_post_detail_v1 gained a return
  // column, and Postgres cannot CREATE OR REPLACE through either change.
  const created = new Set(
    (sql.match(/CREATE OR REPLACE FUNCTION public\.(\w+)\(/g) || [])
      .map((m) => m.replace(/CREATE OR REPLACE FUNCTION public\./, "").replace(/\($/, "")),
  );
  ok(created.size >= 5, "the artifact must create the expected functions");
  for (const d of liveDrops) {
    const target = (d.match(/DROP FUNCTION IF EXISTS public\.(\w+)\(/) || [])[1];
    ok(
      target && created.has(target),
      `a live DROP may only target a function this artifact creates (saw ${target})`,
    );
  }
  for (const d of liveDrops) {
    ok(/IF EXISTS/.test(d), "a live DROP FUNCTION must be guarded with IF EXISTS");
  }
  ok(!/DROP FUNCTION[^;]*all_verse_posts_with_users_and_likes/.test(liveBody),
     "the legacy feed RPCs must never be dropped by this artifact");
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
