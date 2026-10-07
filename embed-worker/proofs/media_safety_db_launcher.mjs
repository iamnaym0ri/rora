// Starts the DB workstream's media-safety rehearsal database for the worker's
// integration proof (integration_real_migrations_pg.py), using THEIR helper
// unchanged: production's public + storage schema (schema only, no rows)
// restored into the Supabase Postgres image with its real roles, then all
// fourteen MEDIA_SAFETY_2026-10-06_* migrations, applied as `postgres` in the
// order their own proofs use (12 after the bucket row it updates exists).
//
//   RORA_MEDIA_SAFETY_SCHEMA_DUMP=/abs/schema.sql node embed-worker/proofs/media_safety_db_launcher.mjs
//
// Prints ONE JSON line {host, database, container} on stdout, then keeps the
// cluster until its stdin closes (the Python proof holds the pipe), and removes
// the container and network on exit. Internal Docker network, no published port.

import { startMediaSafetySchema } from "../../backend-logic/tests/helpers/mediaSafetySchema.mjs";
import * as F from "../../backend-logic/tests/helpers/mediaSafetySchemaFixtures.mjs";

const env = await startMediaSafetySchema({ label: "wk-integration" });
let stopped = false;
const stop = () => { if (!stopped) { stopped = true; env.stop(); } };
process.on("SIGTERM", () => { stop(); process.exit(0); });
process.on("SIGINT", () => { stop(); process.exit(0); });
try {
  const database = await env.clone("ms_worker");
  F.applyMigrations(env, database, F.MIGRATIONS.filter((m) => m !== "12_storage_quicktime"));
  const c = await env.client(database);
  await F.seedBucket(c);
  await c.end();
  env.psql(database, F.sqlFile("12_storage_quicktime"));
  process.stdout.write(JSON.stringify({ host: env.host, database, container: env.name, migrations: F.MIGRATIONS }) + "\n");
} catch (error) {
  process.stderr.write(`launcher failed: ${error.message}\n`);
  stop();
  process.exit(1);
}
process.stdin.resume();
process.stdin.on("end", () => { stop(); process.exit(0); });
process.stdin.on("close", () => { stop(); process.exit(0); });
