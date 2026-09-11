#!/usr/bin/env node
/**
 * Feed ranking diff — legacy corpus path vs bounded candidate path.
 *
 * Phase 2 of the Aesthetic + Self-Verse data pipeline reconstruction.
 *
 * The reconstruction deliberately changes what the feed shows. The legacy path
 * only ever ranked the 1,000 most recent posts — PostgREST caps the pool RPC at
 * 1,000 rows (`content-range: 0-999/3006`), so roughly 66% of the corpus was
 * structurally invisible to ranking. The new path selects across the whole
 * corpus inside the database. Composition SHOULD move, mostly by surfacing
 * posts that could never previously appear.
 *
 * "Should move" is not "moved correctly", so this script makes the change
 * visible before the flag is flipped rather than after. It reports overlap,
 * how much of the new page was previously unreachable, and how the ranking
 * signals differ — and it reads BOTH paths from the same database at the same
 * moment, so the comparison is not confounded by drift.
 *
 * READ-ONLY: every statement is a SELECT.
 *
 * Usage:
 *     node tests/performance/feedRankingDiff.mjs
 *     MODE=aesthetic SEED_KEY=scene node tests/performance/feedRankingDiff.mjs
 *     LIMIT=30 USER_ID=28 SUBACCOUNT_ID=1 node tests/performance/feedRankingDiff.mjs
 */

import "dotenv/config";
import { Client } from "pg";

const VERSE_TYPE = process.env.VERSE_TYPE || "aesthetics";
const USER_ID = Number(process.env.USER_ID || 28);
const SUBACCOUNT_ID = Number(process.env.SUBACCOUNT_ID || 1);
const LIMIT = Number(process.env.LIMIT || 30);
const BUDGET = Number(process.env.CANDIDATE_BUDGET || 200);
const MODE = process.env.MODE || "for_you";
const SEED_KEY = process.env.SEED_KEY || null;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
});
await client.connect();

const pct = (n, d) => (d ? ((n / d) * 100).toFixed(1) + "%" : "—");

try {
  console.log(`\nFeed ranking diff — ${VERSE_TYPE}, mode=${MODE}, page=${LIMIT}\n`);

  // ── The legacy reachable set ─────────────────────────────────────────────
  // The legacy path's pool RPC is capped at 1,000 rows ordered by created_at
  // DESC, so this is exactly the set it could ever have ranked.
  const reachable = await client.query(
    `select id from all_verse_posts_with_users_and_likes($1, $2) limit 1000`,
    [USER_ID, SUBACCOUNT_ID],
  );
  const reachableIds = new Set(reachable.rows.map((r) => String(r.id)));

  const corpus = await client.query(
    `select count(*)::int n from rora_posts p
       join verse_sub_accounts sa on sa.id = p.verse_subaccount_id
      where sa.versetype = $1`,
    [VERSE_TYPE],
  );

  console.log("Corpus reachability");
  console.log(`  total posts in scope .............. ${corpus.rows[0].n}`);
  console.log(`  reachable by the legacy path ...... ${reachableIds.size}`);
  console.log(`  structurally invisible before ..... ${corpus.rows[0].n - reachableIds.size} (${pct(corpus.rows[0].n - reachableIds.size, corpus.rows[0].n)})`);

  // ── Legacy page: reproduce its ordering over its own reachable set ───────
  // The legacy blend is 0.60*similarity + 0.24*recency + 0.12*popularity minus
  // an impression penalty. Similarity there was computed in Node from the
  // transferred embeddings; here the same arithmetic runs in SQL over the same
  // capped set, so the comparison isolates SELECTION rather than re-deriving
  // Node's floating point.
  const legacy = await client.query(
    `with pool as (
       select id from all_verse_posts_with_users_and_likes($1,$2) limit 1000
     ),
     taste as (
       select taste_emb from verse_feed_user_profiles
        where subaccount_id = $2 and verse_type = $3
     )
     select p.id,
            (1 - (f.img_emb <=> (select taste_emb from taste)))::float8 as similarity
       from pool
       join rora_posts p on p.id = pool.id
       join verse_feed_post_features f on f.post_id = p.id and f.verse_type = $3
      where f.img_emb is not null
      order by
        0.60 * (1 - (f.img_emb <=> (select taste_emb from taste)))
      + 0.24 * exp(-greatest(0, extract(epoch from ((now() at time zone 'UTC') - p.created_at))/3600.0)/48.0)
      + 0.12 * (ln(1 + coalesce(p.view_count,0) * 0.1) / 5.0)
        desc, p.id desc
      limit $4`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, LIMIT],
  );

  // ── New page ─────────────────────────────────────────────────────────────
  const next = await client.query(
    `select id, score, similarity, top_aesthetic, created_at
       from verse_feed_candidates_v1($1,$2,$3,$4,null,$5,$6,null,$7)`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, MODE, LIMIT, BUDGET, SEED_KEY],
  );

  const legacyIds = legacy.rows.map((r) => String(r.id));
  const nextIds = next.rows.map((r) => String(r.id));
  const legacySet = new Set(legacyIds);

  const overlap = nextIds.filter((id) => legacySet.has(id));
  const newlyReachable = nextIds.filter((id) => !reachableIds.has(id));

  console.log("\nPage composition");
  console.log(`  legacy page ....................... ${legacyIds.length} items`);
  console.log(`  new page .......................... ${nextIds.length} items`);
  console.log(`  in both ........................... ${overlap.length} (${pct(overlap.length, nextIds.length)})`);
  console.log(`  new only .......................... ${nextIds.length - overlap.length}`);
  console.log(`  of which PREVIOUSLY UNREACHABLE ... ${newlyReachable.length}`);

  if (newlyReachable.length) {
    console.log(`\n  Posts the legacy path could never have shown (first 10):`);
    for (const id of newlyReachable.slice(0, 10)) {
      const row = next.rows.find((r) => String(r.id) === id);
      console.log(
        `    post ${String(id).padStart(6)}  score=${Number(row.score).toFixed(4)}` +
        `  sim=${Number(row.similarity).toFixed(4)}` +
        `  aesthetic=${row.top_aesthetic ?? "—"}` +
        `  created=${row.created_at.toISOString().slice(0, 10)}`,
      );
    }
  }

  // ── Signal quality ───────────────────────────────────────────────────────
  // If the new page is not at least as similar to the viewer's taste, the
  // change is not an improvement and the flag should not be flipped.
  const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
  const legacySim = avg(legacy.rows.map((r) => Number(r.similarity)));
  const nextSim = avg(next.rows.map((r) => Number(r.similarity)));

  console.log("\nSignal quality");
  console.log(`  mean similarity, legacy page ...... ${legacySim.toFixed(4)}`);
  console.log(`  mean similarity, new page ......... ${nextSim.toFixed(4)}`);
  console.log(`  delta ............................. ${(nextSim - legacySim >= 0 ? "+" : "")}${(nextSim - legacySim).toFixed(4)}`);

  const labelled = next.rows.filter((r) => r.top_aesthetic).length;
  console.log(`  new page with an aesthetic label .. ${labelled}/${nextIds.length}`);

  // ── Eligibility ──────────────────────────────────────────────────────────
  const future = next.rows.filter((r) => r.created_at.valueOf() > Date.now() + 60_000).length;
  console.log(`\nEligibility`);
  console.log(`  future-dated items on the new page  ${future} ${future === 0 ? "(correct)" : "(REGRESSION)"}`);

  console.log(
    `\nVerdict: ${nextSim >= legacySim ? "the new page is at least as taste-aligned" : "REVIEW — the new page is less taste-aligned"}` +
    `, and ${newlyReachable.length} of ${nextIds.length} items were previously unreachable.\n`,
  );

  await client.end();
} catch (err) {
  console.error("DIFF FAILED:", err.message);
  try { await client.end(); } catch { /* already closing */ }
  process.exit(1);
}
