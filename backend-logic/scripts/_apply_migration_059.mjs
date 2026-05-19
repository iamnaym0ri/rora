// Apply migration 059_self_verse_feed_v2.sql to live Supabase Postgres.
// Idempotent: DROP FUNCTION IF EXISTS + CREATE OR REPLACE FUNCTION.
// Wrapped in BEGIN/COMMIT — if anything errors, the transaction rolls back.

import pg from "pg";
import dotenv from "dotenv";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const DATABASE_URL = process.env.DATABASE_URL;
if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL in backend-logic/.env");
  process.exit(1);
}

const migrationPath = path.resolve(__dirname, "../../supabase/migrations/20260425000059_self_verse_feed_v2.sql");
const sql = fs.readFileSync(migrationPath, "utf8");

console.log(`Migration file: ${migrationPath}`);
console.log(`SQL length: ${sql.length} chars`);
console.log("");

const client = new pg.Client({
  connectionString: DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

async function main() {
  console.log("Connecting...");
  await client.connect();
  console.log("Connected.\n");

  // Pre-check: does the function exist already?
  const preCheck = await client.query(
    `SELECT proname, pg_get_function_identity_arguments(oid) AS args
     FROM pg_proc
     WHERE proname IN ('all_verse_posts_with_users_and_likes', 'all_verse_posts_with_users_and_likes_v2')
       AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')`
  );
  console.log("Pre-apply state:");
  for (const r of preCheck.rows) console.log(`  ${r.proname}(${r.args})`);
  if (!preCheck.rows.some((r) => r.proname === "all_verse_posts_with_users_and_likes_v2")) {
    console.log("  → v2 function NOT present (expected).");
  }

  console.log("\nApplying migration in transaction...");
  try {
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log("COMMIT successful.\n");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Transaction ROLLED BACK due to error:", err.message);
    throw err;
  }

  const postCheck = await client.query(
    `SELECT proname, pg_get_function_identity_arguments(oid) AS args
     FROM pg_proc
     WHERE proname IN ('all_verse_posts_with_users_and_likes', 'all_verse_posts_with_users_and_likes_v2')
       AND pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public')`
  );
  console.log("Post-apply state:");
  for (const r of postCheck.rows) console.log(`  ${r.proname}(${r.args})`);
  if (!postCheck.rows.some((r) => r.proname === "all_verse_posts_with_users_and_likes_v2")) {
    console.error("\n❌ v2 function still missing after apply — something is very wrong.");
    process.exit(2);
  }

  // Smoke test: call the new function via SQL
  console.log("\nSmoke tests against the new function:\n");

  const tests = [
    { label: "filter='aesthetics', user=39, sub=8", args: [39, 8, "aesthetics"] },
    { label: "filter='1',          user=214, sub=213", args: [214, 213, "1"] },
    { label: "filter=NULL,         user=214, sub=213 (template-scoped)", args: [214, 213, null] },
  ];
  for (const t of tests) {
    const { rows } = await client.query(
      "SELECT COUNT(*)::int AS n FROM public.all_verse_posts_with_users_and_likes_v2($1, $2, $3)",
      t.args
    );
    console.log(`  ${t.label.padEnd(60)} → ${rows[0].n} rows`);
  }

  await client.end();
  console.log("\nDone. Connection closed.");
}

main().catch((err) => {
  console.error("\nFAILED:", err);
  client.end().catch(() => {});
  process.exit(1);
});
