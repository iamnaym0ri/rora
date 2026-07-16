// =====================================================================
// Config Core — ephemeral PostgreSQL test harness (Phase 2)
// =====================================================================
//
// Boots a REAL, ephemeral, NON-PRODUCTION PostgreSQL (embedded-postgres, no
// docker / no sudo) so the Phase 2 SQL — triggers, RLS, grants, SECURITY
// DEFINER RPCs, CAS, real MVCC concurrency — can be proven exactly. The
// production database is NEVER touched by these tests.
//
// The harness pre-creates the Supabase-shaped prerequisite roles
// (anon/authenticated/service_role) and a minimal `verses(verse_id)` stub so
// the migration's FKs and grants resolve, then applies the real migration file
// from backend-logic/scripts/sql/. It does not fabricate any Config Core
// object — those all come from the migration under test.

import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sql = (f) => path.resolve(__dirname, "../../scripts/sql/", f);

const MIGRATION_PATH = sql("2026-07-12_variant_layer_config_core.sql");
const MIGRATION_PATH_HELPER = sql("2026-07-13_variant_layer_config_core_helper_privileges.sql");
const MIGRATION_PATH_PHASE3 = sql("2026-07-13_variant_layer_phase3_resolver_cutover.sql");

// ── Full Phase 3 migration chain, in EXACT production apply order ────────
// base (config_core) is applied first by startConfigCorePg; PHASE3_CHAIN is
// everything layered on top of it. This is the single source of truth for the
// combined-chain proofs and the Gate O apply order. `prod` records the confirmed
// live-production install state (read-only introspection 2026-07-15):
//   installed = already in prod;  pending = applies at Gate O.
export const MIGRATION_MANIFEST = [
  { name: "base_config_core",              path: MIGRATION_PATH,                                                              prod: "installed" },
  { name: "helper_privileges",             path: MIGRATION_PATH_HELPER,                                                       prod: "installed" },
  { name: "phase3_resolver_cutover",       path: MIGRATION_PATH_PHASE3,                                                       prod: "installed" },
  { name: "phase3_d024_rollback",          path: sql("2026-07-14_variant_layer_phase3_d024_rollback.sql"),                    prod: "pending" },
  { name: "phase3_w1_relational_twin",     path: sql("2026-07-14_variant_layer_phase3_w1_relational_twin.sql"),               prod: "pending" },
  { name: "gate_h_prereq_recipe_instances", path: sql("2026-07-15_variant_layer_phase3_gate_h_prereq_verse_recipe_instances_schema_source.sql"), prod: "pending_noop" },
  { name: "phase3_gate_h_recipe_migration", path: sql("2026-07-15_variant_layer_phase3_gate_h_recipe_migration.sql"),         prod: "pending" },
  { name: "phase3_gate_l_authority_fallback", path: sql("2026-07-15_variant_layer_phase3_gate_l_authority_fallback.sql"),     prod: "pending" },
];

// The ordered chain applied on top of the base migration when applyPhase3=true.
export const PHASE3_CHAIN = MIGRATION_MANIFEST.slice(1); // drop base

// The migrations still PENDING for production (apply at Gate O, in this order).
// These are the "new/evolved" migrations whose repeat-idempotency Gate M
// requires. The already-installed base/helper/resolver_cutover are historical
// and never re-run in production (and the Phase-2C helper corrective is bound to
// the 15-arg core that resolver_cutover later evolves, so re-running it on top of
// a Phase-3 state is not a valid scenario).
export const PENDING_MIGRATIONS = MIGRATION_MANIFEST.filter((m) => m.prod !== "installed");

// Apply the full Phase 3 chain in order (clean install; base already applied).
export async function applyPhase3Chain(client) {
  for (const m of PHASE3_CHAIN) {
    await client.query(fs.readFileSync(m.path, "utf8"));
  }
}

// Re-apply ONLY the pending migrations in order (repeat-idempotency proof).
export async function reapplyPendingMigrations(client) {
  for (const m of PENDING_MIGRATIONS) {
    await client.query(fs.readFileSync(m.path, "utf8"));
  }
}

function pickPort() {
  // Deterministic-ish ephemeral port in a high range to avoid collisions.
  return 55000 + Math.floor(Math.random() * 8000);
}

export async function startConfigCorePg({ applyPhase3 = false } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vl-configcore-pg-"));
  const port = pickPort();
  const engine = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: "postgres",
    password: "postgres",
    port,
    persistent: false,
  });
  await engine.initialise();
  await engine.start();
  await engine.createDatabase("vl_configcore");

  const connConfig = {
    host: "localhost",
    port,
    user: "postgres",
    password: "postgres",
    database: "vl_configcore",
  };

  const admin = new pg.Client(connConfig);
  await admin.connect();

  // Confirm UTF8 so COLLATE "C" byte ordering matches Node's UTF-8 comparison.
  const enc = await admin.query("SHOW server_encoding");
  if (String(enc.rows[0].server_encoding).toUpperCase() !== "UTF8") {
    throw new Error(`ephemeral PG is not UTF8 (${enc.rows[0].server_encoding})`);
  }

  // Supabase-shaped roles.
  await admin.query("CREATE ROLE anon NOLOGIN");
  await admin.query("CREATE ROLE authenticated NOLOGIN");
  // service_role in Supabase has BYPASSRLS — model it so RLS-bypass truth matches prod.
  await admin.query("CREATE ROLE service_role NOLOGIN BYPASSRLS");
  // Minimal grants like Supabase gives its API roles on the public schema.
  await admin.query("GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role");
  // CRITICAL PARITY: Supabase configures ALTER DEFAULT PRIVILEGES so that EVERY
  // new object in `public` is auto-granted to the API roles (EXECUTE on funcs,
  // full DML on tables). Vanilla PG does NOT — so without this, the harness
  // silently under-tests grants (a real leak: the migration's REVOKE ... FROM
  // PUBLIC does not strip these explicit per-role default grants). Model it here
  // BEFORE the migration runs so the proof exercises production grant reality.
  await admin.query(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role"
  );
  await admin.query(
    "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLES TO anon, authenticated, service_role"
  );

  // Minimal `verses` stub so the migration FKs + init predefined-checks resolve.
  // Phase 3 also needs builder_config + compiled_payload + payload_version
  // (the write-guard trigger and co-transactional projection stamp touch them).
  // `visibility` mirrors production (the Gate E relational-twin wrapper mirrors
  // slug/visibility onto this table); `status` supports the ID-first hidden
  // provisioning lifecycle (Gate G). Neither column has a CHECK in production.
  await admin.query(`
    CREATE TABLE verses (
      id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      verse_id        integer NOT NULL UNIQUE,
      owner_user_id   bigint,
      slug            text NOT NULL DEFAULT 'stub',
      template_key    text NOT NULL DEFAULT 'aesthetic_club',
      status          text NOT NULL DEFAULT 'active',
      visibility      text NOT NULL DEFAULT 'invite_only',
      is_predefined   boolean NOT NULL DEFAULT false,
      builder_config  jsonb,
      compiled_payload jsonb,
      payload_version integer DEFAULT 1
    )
  `);

  // Apply the REAL base migration under test.
  const migrationSql = fs.readFileSync(MIGRATION_PATH, "utf8");
  await admin.query(migrationSql);

  // Phase 3 reproduces the FULL prod chain in exact production order:
  //   base -> helper -> resolver_cutover -> d024 -> w1_twin ->
  //   verse_recipe_instances schema source -> gate_h -> gate_l.
  // (The Phase 2 proof calls startConfigCorePg() WITHOUT applyPhase3, so the
  // base-only path stays byte-identical to what that proof expects.) Folding the
  // four pending migrations into the chain means every applyPhase3 proof runs
  // against the exact prod-after-Gate-O function set — final signatures:
  // mutation 20-arg, rollback 15-arg (D-024), recipe-migration + fallback/return
  // wrappers present. The schema source (IF NOT EXISTS) creates
  // verse_recipe_instances so the Gate H wrapper body validates on clean install.
  if (applyPhase3) {
    await applyPhase3Chain(admin);
  }

  const harness = {
    port,
    dataDir,
    connConfig,
    admin,
    migrationPath: MIGRATION_PATH,
    manifest: MIGRATION_MANIFEST,
    phase3Chain: PHASE3_CHAIN,
    pendingMigrations: PENDING_MIGRATIONS,
    // Re-apply ONLY the pending migrations in order (repeat-idempotency proofs).
    reapplyPendingMigrations: () => reapplyPendingMigrations(admin),

    async newClient() {
      const c = new pg.Client(connConfig);
      await c.connect();
      return c;
    },

    // Insert a verses stub row. Returns the verse_id.
    async seedVerse({ verseId, ownerUserId = 4242, isPredefined = false } = {}) {
      await admin.query(
        `INSERT INTO verses (verse_id, owner_user_id, is_predefined)
         VALUES ($1, $2, $3)
         ON CONFLICT (verse_id) DO UPDATE
           SET owner_user_id = EXCLUDED.owner_user_id,
               is_predefined = EXCLUDED.is_predefined`,
        [verseId, isPredefined ? null : ownerUserId, isPredefined]
      );
      return verseId;
    },

    // Run fn() with the given DB role active on `client`, always resetting.
    async asRole(client, role, fn) {
      await client.query(`SET ROLE ${role}`);
      try {
        return await fn();
      } finally {
        await client.query("RESET ROLE");
      }
    },

    async stop() {
      try { await admin.end(); } catch { /* noop */ }
      try { await engine.stop(); } catch { /* noop */ }
      try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch { /* noop */ }
    },
  };

  return harness;
}
