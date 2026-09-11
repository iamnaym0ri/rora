#!/usr/bin/env node
/**
 * verse_feed_candidates_v1 / verse_post_detail_v1 — live proof.
 *
 * Phase 1 of the Aesthetic + Self-Verse data pipeline reconstruction.
 *
 * WHY THIS IS A LIVE PROOF RATHER THAN A PgProof
 *
 * The repo's convention for SQL is `*PgProof.mjs` against embedded PostgreSQL.
 * That convention cannot cover this artifact: embedded-postgres ships vanilla
 * PostgreSQL (verified: 18.4) with NO pgvector —
 *
 *     create extension vector  ->  extension "vector" is not available
 *
 * and every central claim here is about pgvector behavior: that the HNSW index
 * is reachable, that `hnsw.ef_search` is actually applied, and that the ordering
 * expression is indexable. A proof that stubbed those out would assert nothing.
 *
 * So this runs against a real database and is re-runnable by design. That is not
 * a compromise — Phase 9 requires exactly this proof to be re-run against OVH
 * before the endpoint cutover, because `ef_search` behavior under Supavisor
 * transaction pooling is precisely the thing that could silently regress.
 *
 * READ-ONLY. Every statement is a SELECT. No row is written, and the one GUC it
 * sets is transaction-local.
 *
 * Usage:
 *     node tests/verseFeedCandidatesLiveProof.mjs
 *     VERSE_TYPE=aesthetics USER_ID=28 SUBACCOUNT_ID=1 node tests/verseFeedCandidatesLiveProof.mjs
 *
 * Exit: 0 all proofs pass, 1 setup failure, 2 a proof failed.
 */

import "dotenv/config";
import { Client } from "pg";

const VERSE_TYPE = process.env.VERSE_TYPE || "aesthetics";
const USER_ID = Number(process.env.USER_ID || 28);
const SUBACCOUNT_ID = Number(process.env.SUBACCOUNT_ID || 1);
const BUDGET = Number(process.env.CANDIDATE_BUDGET || 200);

let passed = 0;
let failed = 0;

function check(label, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}${detail ? "  — " + detail : ""}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${label}${detail ? "  — " + detail : ""}`);
  }
}

function execMs(plan) {
  const m = plan.match(/Execution Time: ([\d.]+) ms/);
  return m ? Number(m[1]) : null;
}

// Certificate verification stays ON. Several older scripts in this repo pass
// `rejectUnauthorized: false`; that is not required here — the managed endpoint
// verifies cleanly against the default trust store, and this proof reads
// production, so it should not be the place that accepts an unverified peer.
const client = new Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: true },
});

try {
  await client.connect();
} catch (err) {
  console.error("SETUP FAILED: cannot reach the database —", err.message);
  process.exit(1);
}

async function explain(sql, params = []) {
  const r = await client.query(`explain (analyze) ${sql}`, params);
  return r.rows.map((x) => x["QUERY PLAN"]).join("\n");
}

try {
  await client.query("select 1"); // warm the connection so timings are steady

  console.log(`\nverse_feed_candidates_v1 live proof — verse_type=${VERSE_TYPE}, user=${USER_ID}\n`);

  // ── 0. The functions exist ───────────────────────────────────────────────
  const fns = await client.query(
    `select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname='public' and p.proname in
      ('verse_feed_candidates_v1','verse_post_detail_v1','_vfc_candidates',
       '_vfc_candidates_vector','_vfc_candidates_latest','_vfc_candidates_trending')`,
  );
  const names = new Set(fns.rows.map((r) => r.proname));
  console.log("Installed objects");
  for (const n of [
    "verse_feed_candidates_v1",
    "verse_post_detail_v1",
    "_vfc_candidates",
    "_vfc_candidates_vector",
    "_vfc_candidates_latest",
    "_vfc_candidates_trending",
  ]) {
    check(`${n} installed`, names.has(n));
  }

  // ── 1. THE ef_search PROOF ───────────────────────────────────────────────
  // The trap: pgvector's HNSW scan returns at most hnsw.ef_search rows
  // (default 40), silently. A budget of 200 that yields 40 would under-fill
  // every page after moderation/visibility filtering, with no error anywhere.
  console.log("\nef_search — the silent-truncation trap");

  const embRow = await client.query(
    `select taste_emb::text v from verse_feed_user_profiles
      where subaccount_id = $1 and verse_type = $2 and taste_emb is not null limit 1`,
    [SUBACCOUNT_ID, VERSE_TYPE],
  );
  if (!embRow.rows.length) {
    console.error("SETUP FAILED: no taste_emb for that subaccount; pass SUBACCOUNT_ID=");
    process.exit(1);
  }
  const emb = embRow.rows[0].v;

  // Without the setting, the same selector is capped at the default.
  await client.query("begin");
  await client.query("reset hnsw.ef_search");
  const uncapped = await client.query(
    `select count(*)::int n from _vfc_candidates_vector($1, $2::vector, $3, null)`,
    [VERSE_TYPE, emb, BUDGET],
  );
  await client.query("commit");

  // With the transaction-local setting the function itself applies, the full
  // budget is returned.
  await client.query("begin");
  await client.query(`select set_config('hnsw.ef_search', $1, true)`, [String(BUDGET)]);
  const capped = await client.query(
    `select count(*)::int n from _vfc_candidates_vector($1, $2::vector, $3, null)`,
    [VERSE_TYPE, emb, BUDGET],
  );
  await client.query("commit");

  check(
    `budget ${BUDGET} yields the full budget when ef_search is sized`,
    capped.rows[0].n >= BUDGET,
    `${capped.rows[0].n} rows`,
  );
  check(
    "the trap is real on this deployment (default ef_search truncates)",
    uncapped.rows[0].n < capped.rows[0].n,
    `default=${uncapped.rows[0].n} vs sized=${capped.rows[0].n}`,
  );

  // The dispatcher must apply it itself — a caller must not have to know.
  const viaFn = await client.query(
    `select count(*)::int n from verse_feed_candidates_v1($1,$2,$3,'for_you',null,96,$4)`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE, BUDGET],
  );
  check(
    "verse_feed_candidates_v1 applies ef_search without caller help",
    viaFn.rows[0].n > 40,
    `${viaFn.rows[0].n} rows returned`,
  );

  // ── 2. The ordering expression is indexable ──────────────────────────────
  // The claim under test is INDEX REACHABILITY, not a raw millisecond
  // comparison. Asserting on ms here would be unstable: at a 200-row candidate
  // budget the planner reasonably prefers a sequential scan (200 of ~3,000 rows
  // is a large fraction), so both forms seq-scan and their timings converge.
  // The difference that actually matters shows at PAGE size, where the index is
  // the right plan — and there the COALESCE form still cannot use it, because no
  // index can serve an ordering over a COALESCE expression.
  console.log("\nindexability of the KNN ordering (measured at page size)");
  const PAGE = 30;
  const usesHnsw = (plan) => /Index Scan using \S*hnsw/i.test(plan);

  await client.query("begin");
  await client.query(`select set_config('hnsw.ef_search', $1, true)`, [String(Math.max(40, PAGE))]);
  const planCoalesce = await explain(
    `select post_id from verse_feed_post_features
      where verse_type = $1 and coalesce(img_emb, txt_emb) is not null
      order by coalesce(img_emb, txt_emb) <=> $2::vector limit ${PAGE}`,
    [VERSE_TYPE, emb],
  );
  const planShipped = await explain(
    `select * from _vfc_candidates_vector($1, $2::vector, ${PAGE}, null)`,
    [VERSE_TYPE, emb],
  );
  await client.query("commit");

  check(
    "the COALESCE ordering cannot reach the HNSW index",
    !usesHnsw(planCoalesce),
    `${execMs(planCoalesce)}ms, ${/Seq Scan/.test(planCoalesce) ? "Seq Scan" : "no index scan"}`,
  );
  check(
    "the shipped selector DOES reach the HNSW index",
    usesHnsw(planShipped),
    `${execMs(planShipped)}ms`,
  );
  check(
    "and is faster at page size for it",
    (execMs(planShipped) ?? 1e9) < (execMs(planCoalesce) ?? 0),
    `shipped=${execMs(planShipped)}ms vs coalesce=${execMs(planCoalesce)}ms`,
  );

  // ── 3. Every mode returns rows, bounded and fast ─────────────────────────
  console.log("\nmodes");
  const seedRow = await client.query(
    `select seed_key from verse_aesthetics_seed
      where verse_type=$1 and kind='canonical' and is_active and seed_emb is not null limit 1`,
    [VERSE_TYPE],
  );
  const seedKey = seedRow.rows[0]?.seed_key ?? null;
  const postRow = await client.query(
    `select post_id from verse_feed_post_features
      where verse_type=$1 and img_emb is not null order by post_id desc limit 1`,
    [VERSE_TYPE],
  );
  const seedPostId = postRow.rows[0]?.post_id ?? null;

  const modes = [
    ["for_you", `select * from verse_feed_candidates_v1($1,$2,$3,'for_you',null,30,${BUDGET})`, [USER_ID, SUBACCOUNT_ID, VERSE_TYPE]],
    ["latest", `select * from verse_feed_candidates_v1($1,$2,$3,'latest',null,30,${BUDGET})`, [USER_ID, SUBACCOUNT_ID, VERSE_TYPE]],
    ["trending", `select * from verse_feed_candidates_v1($1,$2,$3,'trending',null,30,${BUDGET})`, [USER_ID, SUBACCOUNT_ID, VERSE_TYPE]],
  ];
  if (seedKey) {
    modes.push(["aesthetic", `select * from verse_feed_candidates_v1($1,$2,$3,'aesthetic',null,30,${BUDGET},null,'${seedKey}')`, [USER_ID, SUBACCOUNT_ID, VERSE_TYPE]]);
  }
  if (seedPostId) {
    modes.push(["related", `select * from verse_feed_candidates_v1($1,$2,$3,'related',null,24,${BUDGET},null,null,${seedPostId})`, [USER_ID, SUBACCOUNT_ID, VERSE_TYPE]]);
  }

  let worstMs = 0;
  for (const [label, sql, params] of modes) {
    const rows = await client.query(sql, params);
    const ms = execMs(await explain(sql, params));
    worstMs = Math.max(worstMs, ms ?? 0);
    check(`${label} returns a bounded page`, rows.rows.length > 0 && rows.rows.length <= 96, `${rows.rows.length} rows, ${ms}ms server`);
  }

  // ── 4. Post Focus by identity ────────────────────────────────────────────
  console.log("\npost detail");
  if (seedPostId) {
    const detailSql = `select * from verse_post_detail_v1($1,$2,$3)`;
    const detail = await client.query(detailSql, [seedPostId, USER_ID, VERSE_TYPE]);
    const detailMs = execMs(await explain(detailSql, [seedPostId, USER_ID, VERSE_TYPE]));
    check("verse_post_detail_v1 returns exactly one row", detail.rows.length === 1, `${detailMs}ms server`);
    check(
      "post detail is a lookup, not a scan",
      (detailMs ?? 999) < 25,
      `${detailMs}ms (the path it replaces measured 3,826ms p50 end-to-end)`,
    );
  }

  // ── 5. Payload and containment budgets ───────────────────────────────────
  console.log("\nbudgets and containment");
  const page = await client.query(
    `select * from verse_feed_candidates_v1($1,$2,$3,'for_you',null,30,${BUDGET})`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  const bytes = JSON.stringify(page.rows).length;
  const embCols = Object.keys(page.rows[0] || {}).filter((k) => /emb|vec/i.test(k));

  check("no embedding column is ever returned", embCols.length === 0, embCols.join(",") || "none");
  check(
    "a 30-item page fits the payload budget",
    bytes < 150 * 1024,
    `${(bytes / 1024).toFixed(1)} KB (the path it replaces moves ~10.5 MB)`,
  );
  check("worst mode stays well under the request budget", worstMs < 250, `${worstMs}ms server`);

  // ── 6. Eligibility — the future-timestamp defect ─────────────────────────
  console.log("\neligibility");
  const future = await client.query(
    `select count(*)::int n from verse_feed_candidates_v1($1,$2,$3,'latest',null,96,${BUDGET})
      where created_at > now() + interval '60 seconds'`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  check("no future-dated post is ever returned", future.rows[0].n === 0);

  const tsSample = page.rows[0]?.created_at;
  check(
    "created_at comes back as an unambiguous timestamptz",
    tsSample instanceof Date && !Number.isNaN(tsSample.valueOf()),
    tsSample instanceof Date ? tsSample.toISOString() : String(tsSample),
  );

  // ── 7. Moderation containment ────────────────────────────────────────────
  console.log("\nmoderation containment");
  const leaked = await client.query(
    `select count(*)::int n
       from verse_feed_candidates_v1($1,$2,$3,'latest',null,96,${BUDGET}) c
       join moderation_subject_state m
         on m.subject_type='post' and m.subject_id = c.id::text
      where m.visibility_state <> 'visible'`,
    [USER_ID, SUBACCOUNT_ID, VERSE_TYPE],
  );
  check("no non-visible post leaks through", leaked.rows[0].n === 0);

  console.log(`\n${passed} passed, ${failed} failed\n`);
  await client.end();
  process.exit(failed === 0 ? 0 : 2);
} catch (err) {
  console.error("\nPROOF ERROR:", err.message);
  try { await client.end(); } catch { /* already closing */ }
  process.exit(2);
}
