// Apply the self-verse adaptive-foundation SQL artifacts (Phase 4A signals +
// Phase 4B media/vector features) directly against the configured database,
// then verify + smoke-check the result.
//
// Usage (from repo root or backend-logic/):
//   node backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs
//   node backend-logic/scripts/applySelfVerseAdaptiveFoundationSql.mjs --verify-only
//
// Reads DATABASE_URL from the environment or backend-logic/.env (same source
// `psql "$DATABASE_URL"` would use — this script exists because the operator
// environment has node+pg but no psql/supabase CLI).
//
// Safety:
//   * both artifacts are fully idempotent (CREATE ... IF NOT EXISTS /
//     CREATE OR REPLACE FUNCTION) — re-running is a no-op;
//   * each artifact is applied inside ONE transaction (all-or-nothing);
//   * the write smoke-check runs inside a transaction that is ROLLED BACK, so
//     it leaves zero residue;
//   * no secrets are ever printed (db name + user only).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const SQL_FILES = [
  resolve(__dirname, "sql/2026-07-08_self_verse_signals.sql"),
  resolve(__dirname, "sql/2026-07-08_self_verse_media_features.sql"),
];

const EXPECTED_TABLES = [
  "self_verse_signal_events",
  "self_verse_interest_profiles",
  "self_verse_target_signal_stats",
  "self_verse_target_features",
  "self_verse_media_clusters",
  "self_verse_target_feature_jobs",
];

const EXPECTED_FUNCTIONS = [
  "self_verse_similar_targets",
  "self_verse_related_targets",
];

function resolveDatabaseUrl() {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(/^DATABASE_URL=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    // fall through
  }
  return null;
}

const verifyOnly = process.argv.includes("--verify-only");
const dbUrl = resolveDatabaseUrl();
if (!dbUrl) {
  console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing applied.");
  process.exit(2);
}

const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });

function vecLiteral(n, dim = 512) {
  return "[" + Array.from({ length: dim }, (_, i) => (i === 0 ? n : 0)).join(",") + "]";
}

let failures = 0;
function check(label, ok, detail = "") {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failures += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

try {
  await client.connect();
  const who = await client.query("select current_database() as db, current_user as usr");
  console.log(`Connected: db=${who.rows[0].db} user=${who.rows[0].usr}`);

  if (!verifyOnly) {
    for (const file of SQL_FILES) {
      const sql = readFileSync(file, "utf8");
      console.log(`Applying ${file.split("/").slice(-1)[0]} …`);
      try {
        await client.query("BEGIN");
        await client.query(sql);
        await client.query("COMMIT");
        console.log("  ✓ applied (transaction committed)");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => {});
        console.error(`  ✗ apply failed, rolled back: ${err.message}`);
        process.exit(1);
      }
    }
  }

  console.log("Verifying schema …");
  const tables = await client.query(
    `select tablename, rowsecurity from pg_tables where schemaname='public' and tablename = any($1)`,
    [EXPECTED_TABLES]
  );
  const tableMap = new Map(tables.rows.map((r) => [r.tablename, r.rowsecurity]));
  for (const t of EXPECTED_TABLES) {
    check(`table ${t} exists`, tableMap.has(t));
    check(`table ${t} has RLS enabled (backend-private)`, tableMap.get(t) === true);
  }

  const fns = await client.query(
    `select proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
     where n.nspname='public' and proname = any($1)`,
    [EXPECTED_FUNCTIONS]
  );
  const fnSet = new Set(fns.rows.map((r) => r.proname));
  for (const f of EXPECTED_FUNCTIONS) check(`function ${f} exists`, fnSet.has(f));

  const idx = await client.query(
    `select indexname from pg_indexes where schemaname='public'
     and indexname in ('self_verse_target_features_embedding_hnsw','self_verse_media_clusters_centroid_hnsw')`
  );
  check("HNSW vector indexes exist", idx.rows.length === 2, `found ${idx.rows.length}/2`);

  console.log("Smoke checks (transaction, rolled back — zero residue) …");
  const SMOKE_VERSE = 999999901;
  try {
    await client.query("BEGIN");

    await client.query(
      `insert into self_verse_signal_events
         (verse_id, recipe_key, target_type, target_id, viewer_user_id, viewer_subaccount_id, event_type, weight)
       values ($1, 'discovery_loop', 'post', '1', 1, 1, 'view', 0.1)`,
      [SMOKE_VERSE]
    );
    check("self_verse_signal_events insert ok", true);

    await client.query(
      `insert into self_verse_target_features
         (verse_id, recipe_key, target_type, target_id, feature_kind, embedding, embedding_model, embedding_dim, status)
       values
         ($1, 'discovery_loop', 'post', '1', 'clip_image', $2::vector(512), 'smoke-model', 512, 'ready'),
         ($1, 'discovery_loop', 'post', '2', 'clip_image', $3::vector(512), 'smoke-model', 512, 'ready'),
         ($4, 'discovery_loop', 'post', '3', 'clip_image', $2::vector(512), 'smoke-model', 512, 'ready')`,
      [SMOKE_VERSE, vecLiteral(1), vecLiteral(0.5), SMOKE_VERSE + 1]
    );
    check("self_verse_target_features insert ok", true);

    const sim = await client.query(
      `select * from self_verse_similar_targets($1, 'discovery_loop', 'clip_image', $2, 'smoke-model', 10, 'post', '1')`,
      [SMOKE_VERSE, vecLiteral(1)]
    );
    check(
      "self_verse_similar_targets stays inside verse scope + excludes self",
      sim.rows.length === 1 && sim.rows[0].target_id === "2",
      JSON.stringify(sim.rows.map((r) => r.target_id))
    );

    const rel = await client.query(
      `select * from self_verse_related_targets($1, 'discovery_loop', 'post', '1', 'clip_image', 10)`,
      [SMOKE_VERSE]
    );
    check(
      "self_verse_related_targets excludes self + cross-verse rows",
      rel.rows.length === 1 && rel.rows[0].target_id === "2",
      JSON.stringify(rel.rows.map((r) => r.target_id))
    );

    const wrongRecipe = await client.query(
      `select * from self_verse_similar_targets($1, 'some_other_recipe', 'clip_image', $2, 'smoke-model', 10, null, null)`,
      [SMOKE_VERSE, vecLiteral(1)]
    );
    check("similarity cannot cross recipes", wrongRecipe.rows.length === 0);

    await client.query(
      `insert into self_verse_media_clusters
         (verse_id, recipe_key, cluster_id, centroid, embedding_model, embedding_dim, size)
       values ($1, 'discovery_loop', 'cluster_smoke01', $2::vector(512), 'smoke-model', 512, 2)`,
      [SMOKE_VERSE, vecLiteral(1)]
    );
    check("self_verse_media_clusters insert ok", true);

    await client.query(
      `insert into self_verse_target_feature_jobs
         (verse_id, recipe_key, target_type, target_id, feature_kind, payload)
       values ($1, 'discovery_loop', 'post', '1', 'clip_image', '{}'::jsonb)
       on conflict (verse_id, recipe_key, target_type, target_id, feature_kind) do nothing`,
      [SMOKE_VERSE]
    );
    check("self_verse_target_feature_jobs insert ok", true);

    await client.query("ROLLBACK");
    console.log("  ✓ smoke transaction rolled back");
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    check("smoke checks", false, err.message);
  }

  const residue = await client.query(
    `select (select count(*) from self_verse_signal_events where verse_id >= $1)
          + (select count(*) from self_verse_target_features where verse_id >= $1)
          + (select count(*) from self_verse_media_clusters where verse_id >= $1)
          + (select count(*) from self_verse_target_feature_jobs where verse_id >= $1) as n`,
    [999999900]
  );
  check("zero smoke residue", Number(residue.rows[0].n) === 0, `residue rows: ${residue.rows[0].n}`);

  await client.query("NOTIFY pgrst, 'reload schema'");
  console.log("  ✓ NOTIFY pgrst, 'reload schema' sent");

  if (failures > 0) {
    console.error(`\n✗ ${failures} check(s) failed`);
    process.exit(1);
  }
  console.log("\n✓ All artifacts applied and verified");
} finally {
  await client.end();
}
