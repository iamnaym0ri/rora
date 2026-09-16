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
  { id: "2026-09-13:protected-conversations-v1", file: "2026-09-13_protected_conversations.sql", note: "additive sealed columns for message bodies and previews; owned-mutation functions carry envelopes; main message id allocation" },
  { id: "2026-09-13:protected-fields-copies-v1", file: "2026-09-13_protected_fields_copies.sql", note: "sealed/index columns for username reservations; nullable plaintext on the code table and reservations" },
  { id: "2026-09-14:url-rewrite-snapshots-retired-v1", file: "2026-09-14_retire_url_rewrite_snapshots.sql", note: "drops the migration_backup schema: pre-rewrite URL snapshots whose cleanup their own plan scheduled after cutover; inventoried by purpose first" },
  { id: "2026-09-14:purge-detachment-guards-v1", file: "2026-09-14_purge_detachment_guards.sql", note: "the contact and deletion-window guards let the purge remove links to a departing person's content; without it the purge raised blocked_contact whenever someone else had commented on their post" },
  { id: "2026-09-14:admin-erasure-subject-address-v1", file: "2026-09-14_admin_erasure_subject_address.sql", note: "the staff-record erasure review, the operator review and the purge take the subject's opened address, so notes naming someone only by email stay listed after readable addresses are retired; one signature each" },
  { id: "2026-09-14:main-message-block-guard-v1", file: "2026-09-14_main_message_block_guard.sql", note: "Main direct messages refuse a new message or new text in a two-seat thread with a block, in the database, as Verse direct messages already do" },
  // The sealed phase: applied only after the code that reads sealed values is the code that serves,
  // and after the backfills report zero unsealed rows. `apply` skips it unless --phase=sealed is passed.
  { id: "2026-09-13:protected-fields-sealed-v1", file: "2026-09-13_protected_fields_sealed.sql", phase: "sealed", note: "save_user_v2, validate_birth_date_v1, protective_age_v2, age-derivative guard; functions and triggers stop reading plaintext identifiers and birthdays" },
];

const VERIFY = [
  { label: "platform_growth_series_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'platform_growth_series_v1'" },
  { label: "session_user_id_idx exists", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'session_user_id_idx'" },
  { label: "rora_session_store role exists without superuser/bypassrls", query: "SELECT 1 FROM pg_roles WHERE rolname = 'rora_session_store' AND NOT rolsuper AND NOT rolbypassrls AND rolcanlogin" },
  { label: "session_store_rows policy exists", query: "SELECT 1 FROM pg_policies WHERE tablename = 'session' AND policyname = 'session_store_rows'" },
  { label: "bump_verification_attempt_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'bump_verification_attempt_v1'" },
  { label: "verse_invites.token_hash exists and is unique", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'verse_invites_token_hash_key'" },
  { label: "verse_invites.token is nullable", query: "SELECT 1 FROM information_schema.columns WHERE table_name = 'verse_invites' AND column_name = 'token' AND is_nullable = 'YES'" },
  // The two invite-token invariants are NOT here: the build that is serving
  // still mints a plaintext `token` with no hash, so one invite created before
  // the push would make them false and freeze every gated rollout step. They
  // hold once the candidate is the only writer and the backfill has hashed what
  // the old build minted, so they live in VERIFY_SEALED instead.
  { label: "platform_growth_series_v2 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'platform_growth_series_v2'" },
  { label: "growth ledger baseline recorded once with a non-negative opening total", query: "SELECT 1 FROM platform_account_ledger_baseline WHERE opening_total >= 0 AND (SELECT count(*) FROM platform_account_ledger_baseline) = 1" },
  { label: "growth ledger triggers armed on rora", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_trigger WHERE tgname IN ('platform_account_ledger_on_insert', 'platform_account_ledger_on_delete') AND NOT tgisinternal) = 2" },
  { label: "baseline opening total equals the account count at the same instant (no registrations since)", query: "SELECT 1 FROM platform_account_ledger_baseline b WHERE b.opening_total + coalesce((SELECT sum(registrations - deletions) FROM platform_account_ledger_daily), 0) = (SELECT count(*) FROM rora)" },
  { label: "rora carries email_enc/email_bidx/birth_date_enc/age_band/is_minor", query: "SELECT 1 WHERE (SELECT count(*) FROM information_schema.columns WHERE table_name = 'rora' AND column_name IN ('email_enc','email_bidx','birth_date_enc','age_band','is_minor')) = 5" },
  { label: "rora_email_bidx_uniq exists and rora_email_lower_uniq still exists (dual)", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_indexes WHERE indexname IN ('rora_email_bidx_uniq','rora_email_lower_uniq')) = 2" },
  { label: "protected_fields_progress_v1 exists", query: "SELECT 1 FROM pg_proc WHERE proname = 'protected_fields_progress_v1'" },
  { label: "waitlist_signups_email_bidx_uniq exists", query: "SELECT 1 FROM pg_indexes WHERE indexname = 'waitlist_signups_email_bidx_uniq'" },
  { label: "message tables carry their sealed columns", query: "SELECT 1 WHERE (SELECT count(*) FROM information_schema.columns WHERE (table_name, column_name) IN (('dm_messages','content_enc'),('verse_chat_messages','content_enc'),('main_messages','body_enc'),('dm_threads','last_message_text_enc'))) = 4" },
  { label: "main_messages.id accepts an application-chosen value", query: "SELECT 1 FROM information_schema.columns WHERE table_name = 'main_messages' AND column_name = 'id' AND identity_generation = 'BY DEFAULT'" },
  { label: "owned-mutation functions accept envelopes (one signature each)", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_proc p WHERE p.proname IN ('mutate_owned_dm_message_v1','mutate_owned_verse_chat_message_v1','mutate_owned_main_message_v1','apply_channel_hub_message_send') AND pg_get_function_identity_arguments(p.oid) LIKE '%_enc text') = 4 AND (SELECT count(*) FROM pg_proc WHERE proname IN ('mutate_owned_dm_message_v1','mutate_owned_verse_chat_message_v1','mutate_owned_main_message_v1','apply_channel_hub_message_send')) = 4" },
  { label: "allocate_main_message_id_v1 and protected_conversations_progress_v1 exist", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_proc WHERE proname IN ('allocate_main_message_id_v1','protected_conversations_progress_v1')) = 2" },
  { label: "username_reservations carries sealed/index columns and a nullable address", query: "SELECT 1 WHERE (SELECT count(*) FROM information_schema.columns WHERE table_name = 'username_reservations' AND ((column_name IN ('reserved_for_email_enc','reserved_for_email_bidx')) OR (column_name = 'reserved_for_email' AND is_nullable = 'YES'))) = 3" },
  { label: "age derivatives are guarded and consistent; sealed copies follow readable changes", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgrelid = 'public.rora'::regclass AND tgname IN ('age_derivatives_guard','aa_sealed_copies_follow_plaintext')) = 2 AND EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rora_age_derivatives_consistent' AND convalidated)" },
  { label: "message guards exempt only representation-only updates; envelopes follow readable changes", query: "SELECT 1 WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'protected_representation_only_v1') AND (SELECT count(*) FROM pg_trigger WHERE NOT tgisinternal AND tgname = 'aa_envelope_follows_plaintext') = 5 AND (SELECT count(*) FROM pg_proc WHERE proname IN ('guard_account_content_write','guard_blocked_contact_v1','media_authority_change_v2','finalize_media_upload_reference_v1') AND prosrc LIKE '%protected_representation_only_v1%') = 4" },
  { label: "contact and deletion-window guards admit content-free detachment", query: "SELECT 1 WHERE EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'content_free_detachment_v1') AND (SELECT count(*) FROM pg_proc WHERE proname IN ('guard_blocked_contact_v1','guard_account_content_write') AND prosrc LIKE '%content_free_detachment_v1%') = 2" },
  { label: "staff-record erasure review takes the subject address, one signature each", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_proc WHERE proname IN ('admin_privacy_candidates_internal_v1','admin_privacy_candidates_v1','apply_admin_record_review_v1','assert_admin_erasure_ready_v1','purge_account_database_v2')) = 5 AND (SELECT count(*) FROM pg_proc WHERE proname IN ('admin_privacy_candidates_internal_v1','admin_privacy_candidates_v1','apply_admin_record_review_v1','assert_admin_erasure_ready_v1','purge_account_database_v2') AND pg_get_function_identity_arguments(oid) ~ 'p_(subject_)?email text$') = 5" },
  { label: "main_messages carries the two-seat block guard", query: "SELECT 1 FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid WHERE t.tgrelid = 'public.main_messages'::regclass AND t.tgname = 'risk_block_contact' AND p.proname = 'guard_blocked_main_message_v1' AND NOT t.tgisinternal" },
  { label: "legacy pre-rewrite URL snapshots are retired (no migration_backup schema)", query: "SELECT 1 WHERE to_regnamespace('migration_backup') IS NULL" },
  { label: "readable address columns are nullable and each carries a present-representation check", query: "SELECT 1 WHERE (SELECT count(*) FROM information_schema.columns WHERE is_nullable = 'YES' AND (table_name, column_name) IN (('rora','email'),('pending_signups','email'),('waitlist_signups','email'),('email_verification_codes','email'),('username_reservations','reserved_for_email'),('username_reservation_requests','kickstarter_email'))) = 6 AND (SELECT count(*) FROM pg_constraint WHERE convalidated AND conname IN ('rora_email_present','pending_signups_email_present','waitlist_signups_email_present','email_verification_codes_email_present','username_reservations_email_present','username_reservation_requests_email_present')) = 6" },
];

/** Checks that hold only after the sealed phase. */
const VERIFY_SEALED = [
  { label: "save_user_v2 and validate_birth_date_v1 exist", query: "SELECT 1 WHERE (SELECT count(*) FROM pg_proc WHERE proname IN ('save_user_v2','validate_birth_date_v1')) = 2" },
  // Moved here from the compatible list: true only once the candidate is the
  // only build minting invites and the backfill has hashed the rest. The
  // migration's own one-off UPDATE is still covered — it is what makes these
  // pass at the sealed step, and `verse_invites_token_or_hash` enforces that a
  // row always carries one of the two in the meantime.
  { label: "no verse_invites row holds a plaintext token", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM verse_invites WHERE token IS NOT NULL)" },
  { label: "every verse_invites row has a token hash", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM verse_invites WHERE token_hash IS NULL)" },
  { label: "no account keeps a readable address beside its sealed one", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM rora WHERE email IS NOT NULL AND email_enc IS NOT NULL)" },
  { label: "no account keeps a readable birthday beside its sealed one", query: "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM rora WHERE birth_date IS NOT NULL AND birth_date_enc IS NOT NULL)" },
  { label: "no address copy stays readable (pending signups, codes, OAuth, waitlist, reservations, requests, settings snapshots)", query: "SELECT 1 WHERE (SELECT (p->'email_verification_codes'->>'plaintext')::int + (p->'oauth_identities'->>'plaintext')::int + (p->'username_reservations'->>'plaintext')::int + (p->'username_reservation_requests'->>'plaintext')::int + (p->'rora_main_settings'->>'snapshotEmailPresent')::int FROM protected_fields_copies_progress_v1() p) = 0 AND NOT EXISTS (SELECT 1 FROM pending_signups WHERE email IS NOT NULL) AND NOT EXISTS (SELECT 1 FROM waitlist_signups WHERE email IS NOT NULL)" },
  { label: "no message keeps a readable body beside its sealed one", query: "SELECT 1 WHERE (SELECT (p->'dm_messages'->>'readableText')::int + (p->'verse_chat_messages'->>'readableText')::int + (p->'main_messages'->>'readableText')::int + (p->'dm_threads'->>'readableText')::int + (p->'verse_activity_events'->>'readableText')::int FROM protected_conversations_progress_v1() p) = 0" },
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
  if (!["preflight", "apply", "verify"].includes(command)) { console.error("usage: protectedDataMigrations.mjs preflight|apply [--phase=compatible|sealed] [--only=<id>]|verify [--phase=sealed]"); process.exit(2); }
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
      const phase = opts.phase === "sealed" ? "sealed" : "compatible";
      for (const m of MIGRATIONS) {
        if (opts.only && opts.only !== m.id) continue;
        if ((m.phase || "compatible") !== phase && !opts.only) continue;
        if (m.phase === "sealed" && phase !== "sealed") throw new Error(`${m.id} is a sealed-phase migration: pass --phase=sealed (after the backfills report zero unsealed rows)`);
        const source = readFileSync(sql(m.file), "utf8");
        const result = await applyMigration(db, { id: m.id, source, expectedHash: sha(source) });
        results.push({ ...result, file: m.file });
        console.log(JSON.stringify(result));
      }
      console.log(JSON.stringify({ applied: results }, null, 2));
      return;
    }
    let failures = 0;
    const checks = opts.phase === "sealed" ? [...VERIFY, ...VERIFY_SEALED] : VERIFY;
    for (const check of checks) {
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
