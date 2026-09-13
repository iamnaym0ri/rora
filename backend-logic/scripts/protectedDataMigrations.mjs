#!/usr/bin/env node
// PROTECTED DATA MIGRATIONS — applied through the one migration ledger.
//
//   node scripts/protectedDataMigrations.mjs preflight
//   node scripts/protectedDataMigrations.mjs apply [--only=<id>]
//   node scripts/protectedDataMigrations.mjs verify
//
// Every file below is ADDITIVE and compatible with the code that is running:
// old code keeps working after the migration, new code needs the migration.
// The runner is `applyMigration` from applyLegalMigration.mjs — the same
// advisory lock, hash check, ledger row and single COMMIT the legal release
// used — so `public.rora_legal_migrations` stays the only ledger and a restore
// can tell which schema a point was taken under.
//
// The connection string is read in-process from the environment (`--env-file`)
// and is never printed. The target must be the production database identity
// the legal runner pins; a rehearsal database needs `--allow-any-target`.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import pg from "pg";
import { applyMigration } from "./applyLegalMigration.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const sql = (file) => path.join(here, "sql", file);
const sha = (text) => createHash("sha256").update(text).digest("hex");

/** Ordered. The id is the ledger identity; the file hash is pinned at apply time. */
export const MIGRATIONS = [
  { id: "2026-09-12:platform-growth-v1", file: "2026-09-12_platform_growth.sql", note: "applied 2026-09-12 by applyPlatformGrowth.mjs before the ledger convention; recorded here (idempotent re-run)" },
  { id: "2026-09-13:protected-sessions-v1", file: "2026-09-13_protected_sessions.sql", note: "session table indexes and the narrow store role" },
  { id: "2026-09-13:protected-tokens-v1", file: "2026-09-13_protected_tokens.sql", note: "atomic verification attempts; hashed invite tokens" },
  { id: "2026-09-13:platform-growth-ledger-v1", file: "2026-09-13_platform_growth_ledger.sql", note: "transactional daily registration/deletion ledger with a dated baseline; series v2" },
  { id: "2026-09-13:protected-fields-v1", file: "2026-09-13_protected_fields.sql", note: "additive sealed/index columns for emails and birthdays; progress function" },
];

const VERIFY = [
  { label: "platform_growth_series_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'platform_growth_series_v1'" },
  { label: "session_user_id_idx exists", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'session_user_id_idx'" },
  { label: "rora_session_store role exists without superuser/bypassrls", query: "SELECT 1 FROM pg_roles WHERE rolname = 'rora_session_store' AND NOT rolsuper AND NOT rolbypassrls AND rolcanlogin" },
  { label: "session_store_rows policy exists", query: "SELECT 1 FROM pg_policies WHERE tablename = 'session' AND policyname = 'session_store_rows'" },
  { label: "bump_verification_attempt_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'bump_verification_attempt_v1'" },
  { label: "verse_invites.token_hash exists and is unique", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'verse_invites_token_hash_key'" },
  { label: "verse_invites.token is nullable", query: "SELECT 1 FROM information_schema.columns WHERE table_name = 'verse_invites' AND column_name = 'token' AND is_nullable = 'YES'" },
  { label: "no verse_invites row holds a plaintext token", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM verse_invites WHERE token IS NOT NULL)" },
  { label: "every verse_invites row has a token hash", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM verse_invites WHERE token_hash IS NULL)" },
  { label: "platform_growth_series_v2 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'platform_growth_series_v2'" },
  { label: "growth ledger baseline recorded once with a non-negative opening total", query: "SELECT 1 FROM platform_account_ledger_baseline WHERE opening_total >= 0 AND (SELECT count(*) FROM platform_account_ledger_baseline) = 1" },
  { label: "growth ledger triggers armed on rora", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_trigger WHERE tgname IN ('platform_account_ledger_on_insert', 'platform_account_ledger_on_delete') AND NOT tgisinternal) = 2" },
  { label: "baseline opening total equals the account count at the same instant (no registrations since)", query: "SELECT 1 FROM platform_account_ledger_baseline b WHERE b.opening_total + coalesce((SELECT sum(registrations - deletions) FROM platform_account_ledger_daily), 0) = (SELECT count(*) FROM rora)" },
  { label: "rora carries email_enc/email_bidx/birth_date_enc/age_band/is_minor", query: "SELECT 1 WHERE (SELECT count(*) FROM information_schema.columns WHERE table_name = 'rora' AND column_name IN ('email_enc','email_bidx','birth_date_enc','age_band','is_minor')) = 5" },
  { label: "rora_email_bidx_uniq exists and rora_email_lower_uniq still exists (dual)", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_indexes WHERE indexname IN ('rora_email_bidx_uniq','rora_email_lower_uniq')) = 2" },
  { label: "protected_fields_progress_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'protected_fields_progress_v1'" },
  { label: "waitlist_signups_email_bidx_uniq exists", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'waitlist_signups_email_bidx_uniq'" },
];

function parse(argv) {
  const [command, ...rest] = argv;
  return { command, opts: Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, "").split("="); return [k, v.join("=") || true]; })) };
}

async function connect(opts) {
  const url = String(process.env.DATABASE_URL || "").trim();
  if (!url) throw new Error("DATABASE_URL is not set (use --env-file)");
  const parsed = new URL(url);
  if (opts["allow-any-target"] !== true && (parsed.hostname !== "rora-data-vps.tail3e8e6b.ts.net" || parsed.pathname !== "/postgres")) {
    throw new Error("unexpected_target: this runner applies to the production identity only (pass --allow-any-target for a rehearsal database)");
  }
  const db = new pg.Client({ connectionString: url, application_name: "rora_protected_data_migrations", connectionTimeoutMillis: 10_000 });
  await db.connect();
  return db;
}

async function ledger(db) {
  const { rows } = await db.query("SELECT id, sha256, applied_at FROM public.rora_legal_migrations WHERE id LIKE '2026-09-1%' ORDER BY applied_at");
  return rows;
}

async function main() {
  const { command, opts } = parse(process.argv.slice(2));
  if (!["preflight", "apply", "verify"].includes(command)) { console.error("usage: protectedDataMigrations.mjs preflight|apply|verify"); process.exit(2); }
  const db = await connect(opts);
  try {
    if (command === "preflight") {
      const rows = await ledger(db);
      const report = MIGRATIONS.map((m) => {
        const source = readFileSync(sql(m.file), "utf8");
        const row = rows.find((r) => r.id === m.id);
        return { id: m.id, file: m.file, sha256: sha(source), ledger: row ? (row.sha256 === sha(source) ? "applied" : "applied_with_DIFFERENT_hash") : "absent" };
      });
      console.log(JSON.stringify({ target: "production", migrations: report }, null, 2));
      return;
    }
    if (command === "apply") {
      const results = [];
      for (const m of MIGRATIONS) {
        if (opts.only && opts.only !== m.id) continue;
        const source = readFileSync(sql(m.file), "utf8");
        const result = await applyMigration(db, { id: m.id, source, expectedHash: sha(source) });
        results.push({ ...result, file: m.file });
        console.log(JSON.stringify(result));
      }
      console.log(JSON.stringify({ applied: results }, null, 2));
      return;
    }
    let failures = 0;
    for (const check of VERIFY) {
      const { rows } = await db.query(check.query);
      const ok = rows.length > 0;
      if (!ok) failures += 1;
      console.log(`${ok ? "✓" : "✗"} ${check.label}`);
    }
    console.log(JSON.stringify({ ledger: await ledger(db) }, null, 2));
    if (failures) process.exit(1);
  } finally {
    await db.end();
  }
}

main().catch((err) => { console.error(JSON.stringify({ error: err.code || err.message })); process.exit(1); });
