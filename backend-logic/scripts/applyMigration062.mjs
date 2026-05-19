// One-shot runner for migration 062 (channel-hub moderation/audit).
//
// Reads backend-logic/.env, opens a pg Client against DATABASE_URL,
// executes migrations/062_channel_hub_moderation_audit.sql, and prints
// the resulting table/index/trigger inventory so we can confirm the
// migration landed exactly as intended.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";
import pg from "pg";

const __filename = fileURLToPath(import.meta.url);
const __dirname  = path.dirname(__filename);

// backend-logic/.env (sibling of scripts/)
dotenv.config({ path: path.resolve(__dirname, "..", ".env") });

const DATABASE_URL = (process.env.DATABASE_URL || "").trim();
if (!DATABASE_URL) {
  console.error("Missing DATABASE_URL in backend-logic/.env");
  process.exit(1);
}

const sqlPath = path.resolve(__dirname, "..", "migrations", "062_channel_hub_moderation_audit.sql");
if (!fs.existsSync(sqlPath)) {
  console.error("Migration file not found:", sqlPath);
  process.exit(1);
}
const sql = fs.readFileSync(sqlPath, "utf8");

async function main() {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    console.log("Applying migration 062 …");
    await client.query("BEGIN");
    await client.query(sql);
    await client.query("COMMIT");
    console.log("Migration 062 applied (or already present).");

    const tables = await client.query(
      `select table_name
         from information_schema.tables
        where table_schema = 'public'
          and table_name in (
            'verse_moderation_reports',
            'verse_moderation_actions',
            'verse_audit_events'
          )
       order by table_name`,
    );
    console.log("Tables present:");
    for (const r of tables.rows) console.log("  - " + r.table_name);

    const indexes = await client.query(
      `select indexname
         from pg_indexes
        where schemaname = 'public'
          and tablename in (
            'verse_moderation_reports',
            'verse_moderation_actions',
            'verse_audit_events'
          )
       order by indexname`,
    );
    console.log("Indexes:");
    for (const r of indexes.rows) console.log("  - " + r.indexname);

    const trig = await client.query(
      `select tgname
         from pg_trigger
        where tgrelid = 'public.verse_moderation_reports'::regclass
          and not tgisinternal
       order by tgname`,
    );
    console.log("Triggers on verse_moderation_reports:");
    for (const r of trig.rows) console.log("  - " + r.tgname);

    if (tables.rowCount !== 3) {
      console.error("Expected 3 tables, found " + tables.rowCount);
      process.exit(2);
    }
  } catch (err) {
    try { await client.query("ROLLBACK"); } catch (_) {}
    console.error("Migration FAILED:", err.message);
    if (err.detail) console.error("Detail:", err.detail);
    process.exit(3);
  } finally {
    await client.end();
  }
}

main().then(() => process.exit(0));
