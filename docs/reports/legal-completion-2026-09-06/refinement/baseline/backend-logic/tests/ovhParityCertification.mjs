/**
 * PHASE 9 — OVH parity certification.
 *
 * Everything the reconstruction created was applied and proven on managed
 * Supabase. This proves the SAME objects exist, behave and are permissioned the
 * same way on the self-hosted stack, BEFORE any endpoint is switched.
 *
 * It changes nothing. Every statement is a read, plus one KNN select.
 *
 * ── Why this cannot be skipped ────────────────────────────────────────────
 *
 * Logical replication carries ROWS, not DDL. A dump-and-restore carries what
 * existed at dump time. Neither carries a function applied to managed
 * afterwards. So every object below is absent on the standby by default, and
 * "the dump handled it" is an assumption this script exists to refuse.
 *
 * ── The gate that matters most ───────────────────────────────────────────
 *
 * `hnsw.ef_search` defaults to 40 and silently truncates: a KNN asking for 200
 * candidates returns 40, with no error. The primitive sets it per-transaction
 * with set_config(..., true) as its own statement, which is the only form that
 * works.
 *
 * On managed Supabase we connect through a SESSION-mode pooler. OVH serves
 * :6543 in TRANSACTION mode, where session state does not survive between
 * transactions. If the GUC were ever set session-level, it would work on
 * managed and silently regress to 40 candidates after cutover — a 5x quieter
 * feed with no error anywhere.
 *
 * Low concurrency gives a FALSE POSITIVE here: with one client, a transaction
 * pooler can hand back the same backend every time and look session-like. The
 * proof below therefore runs CONCURRENT clients to force backend rotation.
 *
 * ── Usage ─────────────────────────────────────────────────────────────────
 *
 *   STANDBY_DATABASE_URL='postgresql://user:pass@host:6543/postgres' \
 *     node tests/ovhParityCertification.mjs
 *
 * Managed comes from DATABASE_URL. Credentials are operator-supplied and are
 * never read from a repository .env for the standby side.
 */

import pg from "pg";
import "dotenv/config";

const MANAGED = process.env.DATABASE_URL;
const STANDBY = process.env.STANDBY_DATABASE_URL || process.env.OVH_DATABASE_URL || null;

const CONCURRENCY = Number(process.env.PARITY_CONCURRENCY || 12);
const EF_BUDGET = 200;

let pass = 0;
let fail = 0;
const failures = [];

const ok = (cond, label, detail = "") => {
  if (cond) { pass += 1; console.log(`  PASS  ${label}${detail ? `  — ${detail}` : ""}`); }
  else { fail += 1; failures.push(label); console.log(`  FAIL  ${label}${detail ? `  — ${detail}` : ""}`); }
};
const section = (t) => console.log(`\n${t}`);

/** Objects the reconstruction created. Absent on a standby unless applied. */
const REQUIRED_FUNCTIONS = [
  ["verse_feed_candidates_v1", "plpgsql", "v"],
  ["verse_post_detail_v1", "sql", "s"],
  ["_vfc_candidates", "plpgsql", "s"],
  ["_vfc_candidates_vector", "sql", "s"],
  ["_vfc_candidates_latest", "sql", "s"],
  ["_vfc_candidates_trending", "sql", "s"],
  ["verse_tracker_snapshot_put", "plpgsql", "v"],
  ["verse_tracker_stale_snapshots", "sql", "s"],
  ["self_verse_reclaim_expired_jobs", "plpgsql", "v"],
  ["self_verse_fail_job", "plpgsql", "v"],
  ["self_verse_job_health", "sql", "s"],
];

/** Dropped in Phase 7. They must be absent on BOTH sides, not just managed. */
const MUST_BE_ABSENT = ["aesthetic_knn_post_ids", "aesthetic_related_post_ids"];

const REQUIRED_INDEXES = [
  "verse_feed_post_features_img_emb_hnsw",
  "verse_feed_post_features_txt_emb_hnsw",
  "verse_feed_impressions_user_post_unengaged_idx",
  "verse_tracker_snapshots_staleness_idx",
];

const REQUIRED_TABLES = ["verse_tracker_snapshots", "self_verse_target_feature_jobs"];

async function connect(url, label) {
  // Self-hosted commonly presents a private CA; managed does not. Verification
  // is kept ON for managed and is configurable for the standby rather than
  // being silently disabled for both.
  const isManaged = /supabase\.(com|co)/.test(url);
  const ssl = isManaged
    ? { rejectUnauthorized: true }
    : (process.env.STANDBY_SSL === "off" ? false : { rejectUnauthorized: false });
  const c = new pg.Client({ connectionString: url, ssl, connectionTimeoutMillis: 20000 });
  await c.connect();
  return c;
}

async function inventory(client) {
  const fns = await client.query(`
    SELECT p.proname, l.lanname, p.provolatile,
           pg_get_function_identity_arguments(p.oid) AS args,
           md5(COALESCE(p.prosrc, '')) AS body_md5,
           COALESCE(array_to_string(p.proacl, ','), '') AS acl
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    JOIN pg_language l ON l.oid = p.prolang
    WHERE n.nspname = 'public'
    ORDER BY 1`);
  const idx = await client.query(`
    SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'`);
  const tbl = await client.query(`
    SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`);
  const col = await client.query(`
    SELECT table_name, column_name, data_type, is_nullable
    FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = ANY($1)
    ORDER BY table_name, ordinal_position`, [REQUIRED_TABLES]);
  const ext = await client.query(`SELECT extname, extversion FROM pg_extension ORDER BY 1`);
  return {
    fns: new Map(fns.rows.map((r) => [`${r.proname}(${r.args})`, r])),
    fnNames: new Set(fns.rows.map((r) => r.proname)),
    idx: new Map(idx.rows.map((r) => [r.indexname, r.indexdef])),
    tbl: new Set(tbl.rows.map((r) => r.table_name)),
    col: col.rows,
    ext: new Map(ext.rows.map((r) => [r.extname, r.extversion])),
  };
}

/**
 * The ef_search proof, run under real concurrency.
 *
 * Each client opens its own transaction, sets the GUC transaction-locally, and
 * asks for EF_BUDGET candidates. Under a transaction pooler these interleave
 * across rotating backends, which is exactly the condition a single-client test
 * cannot reproduce.
 */
async function efSearchProof(url, label) {
  const runOne = async (i) => {
    const c = await connect(url, `${label}#${i}`);
    try {
      await c.query("BEGIN");
      await c.query("SELECT set_config('hnsw.ef_search', $1, true)", [String(EF_BUDGET)]);
      const seed = await c.query(
        `SELECT seed_emb FROM verse_aesthetics_seed
         WHERE verse_type = 'aesthetics' AND seed_emb IS NOT NULL LIMIT 1`);
      if (!seed.rows.length) { await c.query("ROLLBACK"); return { skipped: true }; }
      const r = await c.query(
        `SELECT count(*)::int AS n FROM (
           SELECT f.post_id FROM verse_feed_post_features f
           WHERE f.verse_type = 'aesthetics' AND f.img_emb IS NOT NULL
           ORDER BY f.img_emb <=> $1 LIMIT ${EF_BUDGET}) q`,
        [seed.rows[0].seed_emb]);
      const backend = await c.query("SELECT pg_backend_pid() AS pid");
      await c.query("COMMIT");
      return { n: r.rows[0].n, pid: backend.rows[0].pid };
    } finally { await c.end().catch(() => {}); }
  };
  const results = await Promise.all(
    Array.from({ length: CONCURRENCY }, (_, i) => runOne(i).catch((e) => ({ err: e.message }))));
  return results;
}

async function main() {
  console.log("\nOVH parity certification (read-only)");
  console.log(`  managed : ${MANAGED ? "DATABASE_URL set" : "MISSING"}`);
  console.log(`  standby : ${STANDBY ? "STANDBY_DATABASE_URL set" : "MISSING"}`);
  console.log(`  concurrency for the ef_search proof: ${CONCURRENCY}`);

  if (!MANAGED) { console.error("\nDATABASE_URL is required."); process.exit(2); }
  if (!STANDBY) {
    console.error(`
STANDBY_DATABASE_URL is not set, so parity CANNOT be certified.

This is a refusal, not a pass. The objects this script checks are created by
DDL, and neither logical replication nor a point-in-time dump carries DDL
applied afterwards — so absent proof, assume they are missing on the standby.

Supply an operator credential for the self-hosted pooler and re-run:

  STANDBY_DATABASE_URL='postgresql://<user>:<pass>@<host>:6543/postgres' \\
    node tests/ovhParityCertification.mjs
`);
    process.exit(2);
  }

  const m = await connect(MANAGED, "managed");
  const s = await connect(STANDBY, "standby");
  const [mi, si] = [await inventory(m), await inventory(s)];

  section("1. Functions the reconstruction created");
  for (const [name, lang, vol] of REQUIRED_FUNCTIONS) {
    const mKey = [...mi.fns.keys()].find((k) => k.startsWith(`${name}(`));
    const sKey = [...si.fns.keys()].find((k) => k.startsWith(`${name}(`));
    ok(Boolean(sKey), `${name} exists on the standby`);
    if (!sKey || !mKey) continue;
    const mr = mi.fns.get(mKey), sr = si.fns.get(sKey);
    ok(mKey === sKey, `${name} signature matches`, sKey === mKey ? "" : `managed ${mKey} vs standby ${sKey}`);
    ok(sr.lanname === lang, `${name} is ${lang}`, `got ${sr.lanname}`);
    // Volatility is not cosmetic: a KNN branch that sets a transaction-local
    // GUC must not be marked STABLE, or the planner may cache across it.
    ok(sr.provolatile === vol, `${name} volatility is '${vol}'`, `got '${sr.provolatile}'`);
    ok(mr.body_md5 === sr.body_md5, `${name} body is byte-identical`,
       mr.body_md5 === sr.body_md5 ? "" : "bodies differ — the standby is running different code");
    ok(mr.acl === sr.acl, `${name} grants match`, mr.acl === sr.acl ? "" : `managed [${mr.acl}] vs standby [${sr.acl}]`);
  }

  section("2. Objects Phase 7 dropped must be absent on BOTH sides");
  for (const name of MUST_BE_ABSENT) {
    ok(!mi.fnNames.has(name), `${name} is absent on managed`);
    ok(!si.fnNames.has(name), `${name} is absent on the standby`,
       si.fnNames.has(name) ? "still present — it is PUBLIC-EXECUTE and takes a caller-supplied vector" : "");
  }

  section("3. Indexes");
  for (const name of REQUIRED_INDEXES) {
    ok(si.idx.has(name), `${name} exists on the standby`);
    if (si.idx.has(name) && mi.idx.has(name)) {
      const norm = (d) => d.replace(/\s+/g, " ").trim();
      ok(norm(mi.idx.get(name)) === norm(si.idx.get(name)), `${name} definition matches`,
         norm(mi.idx.get(name)) === norm(si.idx.get(name)) ? "" : "definitions differ");
    }
  }

  section("4. Tables and columns");
  for (const t of REQUIRED_TABLES) ok(si.tbl.has(t), `${t} exists on the standby`);
  const key = (r) => `${r.table_name}.${r.column_name}:${r.data_type}:${r.is_nullable}`;
  const mCols = new Set(mi.col.map(key));
  const sCols = new Set(si.col.map(key));
  const missing = [...mCols].filter((k) => !sCols.has(k));
  ok(missing.length === 0, "every managed column is present with the same type and nullability",
     missing.length ? `missing/differing: ${missing.slice(0, 5).join(", ")}${missing.length > 5 ? ` (+${missing.length - 5})` : ""}` : "");

  section("5. Extensions");
  for (const [name, ver] of mi.ext) {
    if (!["vector", "pg_trgm", "pgcrypto", "uuid-ossp"].includes(name)) continue;
    ok(si.ext.has(name), `${name} installed on the standby`);
    if (si.ext.has(name)) {
      ok(si.ext.get(name) === ver, `${name} version matches`, `managed ${ver} vs standby ${si.ext.get(name)}`);
    }
  }

  await m.end(); await s.end();

  section(`6. ef_search under transaction pooling (${CONCURRENCY} concurrent clients)`);
  const results = await efSearchProof(STANDBY, "standby");
  const errs = results.filter((r) => r.err);
  const skipped = results.filter((r) => r.skipped);
  const counts = results.filter((r) => typeof r.n === "number").map((r) => r.n);
  const pids = new Set(results.filter((r) => r.pid != null).map((r) => String(r.pid)));

  if (errs.length) {
    ok(false, "every concurrent client completed", `${errs.length} failed: ${errs[0].err.slice(0, 90)}`);
  } else if (skipped.length === results.length) {
    ok(false, "a seed embedding is available to query with", "no seed rows — the standby has no data to prove against");
  } else {
    ok(true, "every concurrent client completed", `${counts.length} of ${CONCURRENCY}`);
    const min = Math.min(...counts);
    // THE GATE. 40 is the default ef_search truncation.
    ok(min >= EF_BUDGET, `every client got ${EF_BUDGET} candidates, not 40`,
       min >= EF_BUDGET ? `min=${min}` : `min=${min} — ef_search is NOT taking effect under transaction pooling`);
    ok(new Set(counts).size === 1, "all clients agree",
       `counts: ${[...new Set(counts)].join(", ")}`);
    // Evidence the pooler actually rotated backends; without it the proof is
    // a false positive from a single reused session.
    ok(pids.size > 1, "the pooler rotated backends, so this is a real transaction-mode test",
       `${pids.size} distinct backend pid(s) across ${CONCURRENCY} clients`);
  }

  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) {
    console.log("\nFailed gates:");
    for (const f of failures) console.log(`  - ${f}`);
    console.log("\nDO NOT CUT OVER until every gate above passes.");
  }
  process.exit(fail ? 1 : 0);
}

main().catch((e) => { console.error(`\ncertification aborted: ${e.message}`); process.exit(2); });
