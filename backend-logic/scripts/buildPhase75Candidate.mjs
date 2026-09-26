#!/usr/bin/env node
// BUILD THE PHASE 7.5 COMBINED CANDIDATE — the database the operator will deploy.
//
//   node scripts/buildPhase75Candidate.mjs --point=/abs/point.dump --roles=/abs/roles.sql \
//     --grants=/abs/grants-fixture.sql --track-a=track-a/a4r-deletion-and-health \
//     [--state=/abs/private/state.json]
//
// Track A's migrations are read out of their git ref rather than copied into
// this branch. Copying them would fork another track's source into mine and
// make it look like Track B owns files it does not.
//
// Restores a decrypted recovery point into a disposable PostgreSQL and applies,
// IN ORDER, everything that has to be true before Track B's code can ship. The
// order is not cosmetic — see the push block below.
//
// Prints the connection string on stdout and writes it to the state file (0600).
// Tear down with `docker rm -f <name>`; the container publishes no ports and
// sits on its own internal network.
//
// WHY THIS IS A SCRIPT. The sequence was assembled by hand once and then needed
// repeating every time the proof database was rebuilt. A sequence that lives in
// somebody's shell history is a sequence that drifts from the one the operator
// will actually run.

import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startDisposablePostgres } from "../tests/helpers/disposablePostgres.mjs";
import { changes as RISK_CHANGES } from "./repairRiskContracts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.join(HERE, "sql");
const args = new Map(process.argv.slice(2).map((a) => {
  const [k, ...rest] = a.replace(/^--/, "").split("=");
  return [k, rest.join("=") || true];
}));

const point = args.get("point");
const roles = args.get("roles");
const grants = args.get("grants");
if (!point || !roles) {
  console.error("--point and --roles are required (a decrypted recovery point and its roles dump)");
  process.exit(1);
}

const docker = (a, o = {}) => execFileSync("docker", a, { encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 64 << 20, ...o });

const trackARef = String(args.get("track-a") || "track-a/a4r-deletion-and-health");
/** Track A's SQL, read from their ref; this branch's SQL, read from disk. */
function sqlFor(file) {
  if (!file.startsWith("TRACK_A_")) return readFileSync(path.join(SQL, file), "utf8");
  return execFileSync("git", ["show", `${trackARef}:backend-logic/scripts/sql/${file}`],
    { cwd: path.join(HERE, "..", ".."), encoding: "utf8", maxBuffer: 64 << 20 });
}

// Everything applied on top of the recovery point, in order.
//
// 1. The migrations already applied in production. Without these the candidate
//    is not production; it is the recovery point, which is months behind.
// 2. THE PUSH MIGRATIONS, BEFORE ANYTHING ELSE THAT MATTERS. Not a push
//    concern: `DELETION_MANIFEST` already names `push_installations`, so with
//    Track B's code deployed and these unapplied, `purge_account_database_v2`
//    raises `relation "public.push_installations" does not exist` and EVERY
//    account purge fails. Reproduced; see the Phase 7.5 report §8.2.
// 3. Track A's copy-review writer, which the purge cannot complete without.
// 4. Phase 7.5's own five, which are order-independent among themselves.
const PRODUCTION_APPLIED = [
  "2026-09-20_platform_growth_activity.sql",
];
const TRACK_A_APPLIED = [
  "TRACK_A_2026-09-21_verse_outreach_drafts.sql",
  "TRACK_A_2026-09-22_audience_service_tokens.sql",
  "TRACK_A_2026-09-22_feedback_verse_link.sql",
  "TRACK_A_2026-09-22_verse_health_signals.sql",
  "TRACK_A_2026-09-22_verses_founding_at.sql",
  "TRACK_A_2026-09-23_health_signal_grants.sql",
];
const PUSH_FIRST = [
  "TRACK_B_2026-09-23_push_delivery.sql",
  "TRACK_B_2026-09-23_dm_notification_recovery.sql",
  "TRACK_B_2026-09-23_push_fair_recovery.sql",
  "TRACK_B_2026-09-22_apple_revocation_token.sql",
];
const TRACK_A_PENDING = [
  "TRACK_A_2026-09-23_account_copy_review_record.sql",
];
const PHASE_75 = [
  "TRACK_B_2026-09-23_media_content_restrictions.sql",
  "TRACK_B_2026-09-23_publication_gate.sql",
  "TRACK_B_2026-09-23_seed_asset_reports.sql",
  "TRACK_B_2026-09-23_child_safety_cases.sql",
];

const pgs = await startDisposablePostgres("p75", { bootstrapUser: "supabase_admin", dataTmpfsMb: 1024, preload: ["pg_net"] });
const psql = (sql, database = "rora_p75") =>
  docker(["exec", "-i", pgs.name, "psql", "-X", "-U", "supabase_admin", "-d", database, "-v", "ON_ERROR_STOP=1", "-q"], { input: sql });

try {
  docker(["exec", "-i", pgs.name, "sh", "-c", "cat > /tmp/point.dump"], { input: readFileSync(point) });
  docker(["exec", "-i", pgs.name, "psql", "-X", "-U", "supabase_admin", "-d", "postgres"], { input: readFileSync(roles, "utf8") });
  docker(["exec", pgs.name, "createdb", "-U", "supabase_admin", "rora_p75"]);
  docker(["exec", pgs.name, "pg_restore", "-U", "supabase_admin", "-d", "rora_p75", "--no-owner", "--exit-on-error", "/tmp/point.dump"]);
  console.error("restored the recovery point");

  // ── The risk-remediation migrations, FIRST ──────────────────────────────
  //
  // Applied to production on 2026-09-12/13 and defined in `repairRiskContracts.mjs`
  // as template literals rather than as files under `scripts/sql/`. That is why
  // an earlier version of this build produced a schema missing
  // `safety_media_holds`, `essential_worker_state`, `protective_age_v1` and the
  // three functions over them — they are in the repository, in a place a search
  // of `scripts/sql/*.sql` does not reach.
  //
  // BEFORE the grants fixture, and the order matters. The fixture creates
  // `privacy_choices` and `learning_cleanup_state` with `IF NOT EXISTS` because
  // they post-date the recovery point; these migrations create them outright.
  // Fixture first and A04/A05 abort on "already exists", taking
  // `protective_age_v1` down with them — which is how the sealed phase came to
  // fail with `function public.protective_age_v1(date) does not exist`.
  for (const [key, sql] of Object.entries(RISK_CHANGES)) {
    psql(sql);
    console.error(`applied risk ${key}`);
  }

  // The recovery point carries no ACLs, so nothing has its production grant.
  if (grants) { psql(readFileSync(grants, "utf8")); console.error("applied the grants fixture"); }

  // The eleven protected-data migrations, through their own ledger — the same
  // runner production used, so `rora_legal_migrations` ends up saying the same
  // thing here as it does there. Leaving these out is what left the candidate
  // without `platform_account_ledger_baseline` and `platform_account_ledger_daily`.
  {
    const r = spawnSync(process.execPath, [path.join(HERE, "protectedDataMigrations.mjs"), "apply", "--allow-any-target"], {
      cwd: HERE, encoding: "utf8", timeout: 600_000,
      env: { PATH: process.env.PATH, HOME: process.env.HOME, DATABASE_URL: `postgres://supabase_admin@${pgs.host}:5432/rora_p75` },
    });
    if (r.status !== 0) throw new Error(`protectedDataMigrations failed: ${(r.stderr || r.stdout || "").slice(-600)}`);
    console.error(`applied ${(r.stdout.match(/"state":\s*"(committed|already_applied)"/g) || []).length} protected-data migrations`);
  }

  const applied = [];
  for (const group of [PRODUCTION_APPLIED, TRACK_A_APPLIED, PUSH_FIRST, TRACK_A_PENDING, PHASE_75]) {
    for (const file of group) {
      psql(sqlFor(file));
      applied.push(file);
      console.error(`applied ${file}`);
    }
  }

  const tables = psql("SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE';")
    .split("\n").map((l) => l.trim()).find((l) => /^\d+$/.test(l));

  const state = {
    name: pgs.name, host: pgs.host, database: "rora_p75",
    connectionString: `postgres://supabase_admin@${pgs.host}:5432/rora_p75`,
    baseTables: Number(tables), applied, builtAt: new Date().toISOString(),
  };
  if (args.get("state")) writeFileSync(String(args.get("state")), JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  console.log(JSON.stringify(state, null, 2));
} catch (error) {
  console.error("FAILED", String(error.stderr || error.message).slice(-3000));
  pgs.stop();
  process.exitCode = 1;
}
