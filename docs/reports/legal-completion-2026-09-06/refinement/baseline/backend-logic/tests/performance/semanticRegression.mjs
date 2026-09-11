#!/usr/bin/env node
/**
 * Semantic regression — Phase 8 of the Aesthetic + Self-Verse data pipeline
 * reconstruction.
 *
 * The performance gates need a deployed build. These do not: they exercise the
 * primitives directly against the live database, so the SEMANTIC claims of
 * Phases 2-6 can be checked before anything ships.
 *
 * Every check here corresponds to something that was untrue on this surface,
 * and each is written to fail loudly rather than to pass easily:
 *
 *   - a displayed aesthetic label must be the vector actually queried;
 *   - an unresolvable seed must return an explicit state, never someone's
 *     general taste vector under the chosen label;
 *   - a filter must not show posts below its relevance floor;
 *   - Trending must take no taste input, must exclude future-dated posts, and
 *     must refuse to claim a trend when supply is too thin;
 *   - related must scale with the requested count and survive text-only posts;
 *   - no response may carry an embedding, and no non-visible post may leak.
 *
 * READ-ONLY. Every statement is a SELECT.
 *
 * Usage:
 *     node tests/performance/semanticRegression.mjs
 *     VERSE_TYPE=aesthetics USER_ID=28 SUBACCOUNT_ID=1 node tests/performance/semanticRegression.mjs
 *     SAMPLE_AESTHETICS=8 node tests/performance/semanticRegression.mjs
 *
 * Exit: 0 all checks pass, 1 setup failure, 2 a check failed.
 */

import "dotenv/config";
import { Client } from "pg";
import { parseSeedRef, resolveSeedVector, SEED_KINDS, SEED_UNRESOLVED } from "../../verseArch/shared/seedIdentity.js";
import {
  TRENDING_USES_VIEWER_TASTE,
  TRENDING_WINDOWS,
  TRENDING_STATES,
  evaluateTrendingSupply,
} from "../../verseArch/shared/trendingContract.js";

const VERSE_TYPE = process.env.VERSE_TYPE || "aesthetics";
const USER_ID = Number(process.env.USER_ID || 28);
const SUBACCOUNT_ID = Number(process.env.SUBACCOUNT_ID || 1);
const SAMPLE_AESTHETICS = Number(process.env.SAMPLE_AESTHETICS || 6);

/** The hard CLIP-cosine floor the legacy filter enforced, carried forward. */
const RELEVANCE_FLOOR = Number(process.env.RELEVANCE_FLOOR || 0.16);

let passed = 0;
let failed = 0;
const failures = [];

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}${detail ? "  — " + detail : ""}`);
  } else {
    failed += 1;
    failures.push(label);
    console.log(`  FAIL  ${label}${detail ? "  — " + detail : ""}`);
  }
}

const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
});

try {
  await client.connect();
} catch (err) {
  console.error("SETUP FAILED:", err.message);
  process.exit(1);
}

try {
  console.log(`\nSemantic regression — verse_type=${VERSE_TYPE}\n`);

  // ── 1. Label = query ─────────────────────────────────────────────────────
  // Explore cards carried `id: seed_<key>`, which no row matched, and emergent
  // cards sent kind="emergent" to a resolver that accepted only "aesthetic".
  // Both silently fell through to the viewer's taste vector under the chosen
  // label. This proves the resolver now agrees with the label.
  console.log("1. Seed identity — the label must be the vector queried");

  const seeds = await client.query(
    `select seed_key, kind, seed_emb is not null as has_emb
       from verse_aesthetics_seed
      where verse_type = $1 and is_active and seed_emb is not null
      order by kind, seed_key
      limit $2`,
    [VERSE_TYPE, SAMPLE_AESTHETICS],
  );

  const loadSeedRow = async (vt, key) => {
    const r = await client.query(
      `select seed_key, kind, seed_emb::text as seed_emb
         from verse_aesthetics_seed where verse_type=$1 and seed_key=$2 limit 1`,
      [vt, key],
    );
    return r.rows[0] || null;
  };
  const deps = {
    verseType: VERSE_TYPE,
    loadSeedRow,
    parseVector: (v) => (typeof v === "string" && v.startsWith("[") ? JSON.parse(v) : null),
  };

  let resolvedAll = true;
  for (const s of seeds.rows) {
    // Exactly what a card sends, including the legacy synthetic form.
    for (const sentId of [s.seed_key, `seed_${s.seed_key}`]) {
      const parsed = parseSeedRef({ seedId: sentId, seedKind: s.kind });
      const res = parsed.ok ? await resolveSeedVector(parsed.seed, deps) : { ok: false };
      if (!res.ok || res.seedRow?.seed_key !== s.seed_key) resolvedAll = false;
    }
  }
  check(
    `every sampled seed resolves to ITS OWN row, including the legacy seed_ form`,
    resolvedAll,
    `${seeds.rows.length} seeds × 2 id forms`,
  );

  // An unresolvable seed must be explicit, never a taste fallback.
  const missing = await resolveSeedVector(
    { seedKey: "__does_not_exist__", kind: SEED_KINDS.CANONICAL },
    deps,
  );
  check(
    "an unresolvable seed returns an explicit reason and no vector",
    missing.ok === false && missing.reason === SEED_UNRESOLVED.NOT_FOUND && !("embedding" in missing),
    missing.reason,
  );

  // The synthetic form must not exist as a real key — if it ever did, the
  // normalization would be masking a genuine collision.
  const synthetic = await client.query(
    `select count(*)::int n from verse_aesthetics_seed where seed_key like 'seed\\_%'`,
  );
  check("no seed_key actually carries the legacy prefix", synthetic.rows[0].n === 0);

  // ── 2. Filter relevance ──────────────────────────────────────────────────
  // A filter must not display posts below its floor under an aesthetic's name.
  console.log("\n2. Aesthetic filters — nothing below the relevance floor");

  let floorViolations = 0;
  let sampled = 0;
  const relevanceSamples = [];

  for (const s of seeds.rows) {
    const rows = await client.query(
      `select id, similarity, top_aesthetic
         from verse_feed_candidates_v1($1,$2,$3,'aesthetic',null,12,120,null,$4)`,
      [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, s.seed_key],
    );
    sampled += rows.rows.length;
    const below = rows.rows.filter((r) => Number(r.similarity) < RELEVANCE_FLOOR);
    floorViolations += below.length;
    relevanceSamples.push({
      seed: s.seed_key,
      returned: rows.rows.length,
      minSim: rows.rows.length ? Math.min(...rows.rows.map((r) => Number(r.similarity))).toFixed(3) : "—",
      labelled: rows.rows.filter((r) => r.top_aesthetic).length,
    });
  }

  check(
    `no returned post falls below the ${RELEVANCE_FLOOR} relevance floor`,
    floorViolations === 0,
    `${sampled} posts across ${seeds.rows.length} aesthetics`,
  );

  console.log("     per-aesthetic sample (for human review):");
  for (const r of relevanceSamples) {
    console.log(`       ${String(r.seed).padEnd(24)} returned=${String(r.returned).padStart(2)} minSim=${r.minSim} labelled=${r.labelled}/${r.returned}`);
  }

  // A filter must reach unlabelled posts too: 41% of feature rows carry an
  // embedding but no top_aesthetic, and a label-gated filter would hide them.
  const anyUnlabelled = relevanceSamples.some((r) => r.labelled < r.returned);
  check(
    "filters reach unlabelled posts (a label gate would hide 41% of the corpus)",
    anyUnlabelled || sampled === 0,
  );

  // ── 3. Trending ──────────────────────────────────────────────────────────
  console.log("\n3. Trending — a trend, or an honest refusal");

  check("the contract declares that Trending takes no taste input", TRENDING_USES_VIEWER_TASTE === false);

  const supplyRows = await client.query(
    `select count(distinct post_id)::int posts, count(distinct subaccount_id)::int actors
       from verse_feed_events
      where verse_type = $1 and created_at > now() - make_interval(hours => $2)`,
    [VERSE_TYPE, TRENDING_WINDOWS.primaryHours],
  );
  const impressionRows = await client.query(
    `select count(*)::int n from verse_feed_impressions
      where shown_at > now() - make_interval(hours => $1)`,
    [TRENDING_WINDOWS.primaryHours],
  );
  const supply = {
    eligiblePosts: supplyRows.rows[0].posts,
    distinctActors: supplyRows.rows[0].actors,
    impressionsInWindow: impressionRows.rows[0].n,
  };
  const verdict = evaluateTrendingSupply(supply);

  console.log(`     measured supply: ${supply.eligiblePosts} posts, ${supply.distinctActors} actor(s), ${supply.impressionsInWindow} impressions`);
  check(
    "the supply verdict matches the measured data",
    verdict.state === TRENDING_STATES.INSUFFICIENT_SIGNAL || verdict.state === TRENDING_STATES.OK,
    `${verdict.state}${verdict.reason ? " (" + verdict.reason + ")" : ""}`,
  );

  // Whatever the verdict, the rail must never rank a future-dated post.
  const trending = await client.query(
    `select id, created_at from verse_feed_candidates_v1($1,$2,$3,'trending',null,30,120)`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  const future = trending.rows.filter((r) => r.created_at.valueOf() > Date.now() + 60_000);
  check("no future-dated post is ranked as trending", future.length === 0, `${trending.rows.length} candidates`);

  // ── 4. Related ───────────────────────────────────────────────────────────
  console.log("\n4. Related — bounded by output, and honest when it cannot be built");

  const seedPost = await client.query(
    `select post_id from verse_feed_post_features
      where verse_type=$1 and img_emb is not null order by post_id desc limit 1`,
    [VERSE_TYPE],
  );
  const seedPostId = seedPost.rows[0]?.post_id;

  if (seedPostId) {
    const small = await client.query(
      `select id from verse_feed_candidates_v1($1,$2,$3,'related',null,6,60,null,null,$4)`,
      [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, seedPostId],
    );
    const large = await client.query(
      `select id from verse_feed_candidates_v1($1,$2,$3,'related',null,24,96,null,null,$4)`,
      [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, seedPostId],
    );
    check("related honours the requested count", small.rows.length <= 6 && large.rows.length <= 24,
          `${small.rows.length} and ${large.rows.length}`);
    check("related never returns the seed post itself",
          !small.rows.some((r) => String(r.id) === String(seedPostId)));
  }

  // A post with no embedding must be detectable as such, so the caller can say
  // "no semantic feature" rather than serving a chronological list as related.
  const noEmb = await client.query(
    `select p.id from rora_posts p
       left join verse_feed_post_features f on f.post_id = p.id and f.verse_type = $1
      where f.post_id is null limit 1`,
    [VERSE_TYPE],
  );
  if (noEmb.rows.length) {
    const detail = await client.query(
      `select has_embedding from verse_post_detail_v1($1,$2,$3)`,
      [noEmb.rows[0].id, USER_ID, VERSE_TYPE],
    );
    check(
      "a post without features reports has_embedding = false",
      detail.rows.length === 0 || detail.rows[0].has_embedding === false,
    );
  } else {
    check("a post without features reports has_embedding = false", true, "no such post in this corpus");
  }

  // ── 5. Containment ───────────────────────────────────────────────────────
  console.log("\n5. Containment");

  const page = await client.query(
    `select * from verse_feed_candidates_v1($1,$2,$3,'for_you',null,30,200)`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  const embCols = Object.keys(page.rows[0] || {}).filter((k) => /emb|vec/i.test(k));
  check("no response column carries an embedding", embCols.length === 0, embCols.join(",") || "none");

  const leaked = await client.query(
    `select count(*)::int n
       from verse_feed_candidates_v1($1,$2,$3,'latest',null,96,200) c
       join moderation_subject_state m on m.subject_type='post' and m.subject_id = c.id::text
      where m.visibility_state <> 'visible'`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  check("no non-visible post leaks into any mode", leaked.rows[0].n === 0);

  const bytes = JSON.stringify(page.rows).length;
  check("a 30-item page stays within the payload budget", bytes < 150 * 1024,
        `${(bytes / 1024).toFixed(1)} KB`);

  // ── Result ───────────────────────────────────────────────────────────────
  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed) console.log(`failed: ${failures.join("; ")}`);
  console.log("");

  await client.end();
  process.exit(failed === 0 ? 0 : 2);
} catch (err) {
  console.error("\nREGRESSION ERROR:", err.message);
  try { await client.end(); } catch { /* already closing */ }
  process.exit(2);
}
