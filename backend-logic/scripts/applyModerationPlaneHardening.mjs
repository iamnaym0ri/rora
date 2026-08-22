// =====================================================================
// Command Panel V2 — Phase 5b.1 — moderation plane hardening driver
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-20_moderation_plane_hardening.sql
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applyModerationPlaneHardening.mjs preflight
//   node scripts/applyModerationPlaneHardening.mjs apply
//   node scripts/applyModerationPlaneHardening.mjs verify
//
// `preflight` MEASURES THE ZERO-ROW CLAIM rather than assuming it. That claim is
// the entire reason this migration is cheap — dropping a NOT NULL and widening
// two CHECKs on a populated table is a validation scan and a much more careful
// conversation — and it will not be true next time.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-20_moderation_plane_hardening.sql");

const NEW_TARGET_TYPES = [
  "prompt", "prompt_response", "presence_trace",
  "hearth_drop", "cadence", "open_hours_featured_response",
];

const WITNESS_TABLES = [
  "verse_moderation_reports", "verse_moderation_actions",
  "verse_audit_events", "verse_owner_audit_events",
  "verse_operational_events", "verse_operational_rollups",
  "verse_service_bindings", "verse_service_taps", "verse_service_results",
  "self_verse_signal_events", "self_verse_target_signal_stats", "self_verse_interest_profiles",
  "verse_prompts", "verse_prompt_responses", "verse_presence_traces",
  "verse_hearth_drops", "verse_cadences", "verse_open_hours_featured_responses",
];

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch { /* fall through */ }
  return null;
}

let ok = true;
function check(label, condition, detail = "") {
  if (!condition) ok = false;
  console.log(`${condition ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

async function counts(client) {
  const out = {};
  for (const table of WITNESS_TABLES) {
    try {
      const r = await client.query(`select count(*)::bigint n from public.${table}`);
      out[table] = Number(r.rows[0].n);
    } catch (error) {
      out[table] = `ERROR: ${error.message}`;
    }
  }
  return out;
}

async function constraintDef(client, table, name) {
  const r = await client.query(`
    select pg_get_constraintdef(oid) def from pg_constraint
    where conrelid = $1::regclass and conname = $2`, [`public.${table}`, name]);
  return r.rows[0]?.def || null;
}

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyModerationPlaneHardening.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`artifact sha256: ${createHash("sha256").update(sql).digest("hex")}`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) { console.error("✗ DATABASE_URL not found."); process.exit(1); }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const who = (await client.query("select current_database() db, current_user usr")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}`);

    if (mode === "preflight") {
      const reporter = (await client.query(`
        select is_nullable from information_schema.columns
        where table_schema='public' and table_name='verse_moderation_reports'
          and column_name='reporter_user_id'`)).rows[0];
      check("reporter_user_id is currently NOT NULL — the defect", reporter?.is_nullable === "NO");
      const actor = (await client.query(`
        select is_nullable from information_schema.columns
        where table_schema='public' and table_name='verse_moderation_actions'
          and column_name='actor_user_id'`)).rows[0];
      check("actor_user_id is currently NOT NULL — the same defect", actor?.is_nullable === "NO");

      for (const [table, column] of [
        ["verse_moderation_reports", "reporter_type"],
        ["verse_moderation_reports", "reporter_ref"],
        ["verse_moderation_actions", "actor_type"],
        ["verse_moderation_actions", "actor_ref"],
      ]) {
        const present = (await client.query(`
          select 1 from information_schema.columns
          where table_schema='public' and table_name=$1 and column_name=$2`,
          [table, column])).rowCount > 0;
        check(`${table}.${column} absent`, !present);
      }

      const targets = await constraintDef(client, "verse_moderation_reports",
        "verse_moderation_reports_target_type_check");
      console.log(`target_type CHECK now: ${targets}`);
      for (const type of NEW_TARGET_TYPES) {
        check(`'${type}' is NOT yet admitted`, !String(targets).includes(`'${type}'`));
      }

      const idx = (await client.query(`
        select 1 from pg_indexes where schemaname='public'
          and indexname='verse_moderation_reports_dedupe_idx'`)).rowCount > 0;
      check("the dedupe index is absent", !idx);

      console.log("\nrow counts BEFORE — THE ZERO-ROW CLAIM, MEASURED:");
      const before = await counts(client);
      console.log(JSON.stringify(before, null, 2));
      check("verse_moderation_reports holds zero rows", before.verse_moderation_reports === 0,
        String(before.verse_moderation_reports));
      check("verse_moderation_actions holds zero rows", before.verse_moderation_actions === 0,
        String(before.verse_moderation_actions));
    }

    if (mode === "apply") {
      const before = await counts(client);
      console.log("row counts BEFORE apply:");
      console.log(JSON.stringify(before, null, 2));
      await client.query(sql);
      console.log("✓ artifact executed");
      const after = await counts(client);
      for (const table of WITNESS_TABLES) {
        check(`${table} row count unchanged`, before[table] === after[table],
          `${before[table]} → ${after[table]}`);
      }
    }

    if (mode === "verify") {
      // ── Nullability ───────────────────────────────────────────────────────
      for (const [table, column] of [
        ["verse_moderation_reports", "reporter_user_id"],
        ["verse_moderation_actions", "actor_user_id"],
      ]) {
        const row = (await client.query(`
          select is_nullable from information_schema.columns
          where table_schema='public' and table_name=$1 and column_name=$2`,
          [table, column])).rows[0];
        check(`${table}.${column} is now NULLABLE`, row?.is_nullable === "YES");
      }

      // ── The new columns, their types and their defaults ───────────────────
      for (const [table, column, type, dflt] of [
        ["verse_moderation_reports", "reporter_type", "text", "'user'::text"],
        ["verse_moderation_reports", "reporter_ref", "text", null],
        ["verse_moderation_actions", "actor_type", "text", "'user'::text"],
        ["verse_moderation_actions", "actor_ref", "text", null],
      ]) {
        const row = (await client.query(`
          select data_type, is_nullable, column_default from information_schema.columns
          where table_schema='public' and table_name=$1 and column_name=$2`,
          [table, column])).rows[0];
        check(`${table}.${column} exists as ${type}`, row?.data_type === type);
        if (dflt) {
          check(`${table}.${column} defaults to 'user' — every existing writer keeps working`,
            row?.column_default === dflt, String(row?.column_default));
        } else {
          check(`${table}.${column} is nullable`, row?.is_nullable === "YES");
        }
      }

      // ── The vocabulary and the shape rule ─────────────────────────────────
      for (const [table, name, needle] of [
        ["verse_moderation_reports", "verse_moderation_reports_reporter_type_check", "'operator'"],
        ["verse_moderation_reports", "verse_moderation_reports_reporter_shape_check", "reporter_ref"],
        ["verse_moderation_actions", "verse_moderation_actions_actor_type_check", "'operator'"],
        ["verse_moderation_actions", "verse_moderation_actions_actor_shape_check", "actor_ref"],
      ]) {
        const def = await constraintDef(client, table, name);
        check(`${name} present`, !!def && def.includes(needle));
      }

      // ── The widened target constraints ────────────────────────────────────
      const targets = await constraintDef(client, "verse_moderation_reports",
        "verse_moderation_reports_target_type_check");
      for (const type of ["message", "channel", "user", "verse", "post", "resource", ...NEW_TARGET_TYPES]) {
        check(`target_type admits '${type}'`, String(targets).includes(`'${type}'`));
      }
      const present = await constraintDef(client, "verse_moderation_reports",
        "verse_moderation_reports_target_present_check");
      for (const type of NEW_TARGET_TYPES) {
        check(`target_present covers '${type}'`, String(present).includes(`'${type}'`));
      }

      // ── The index ─────────────────────────────────────────────────────────
      const idx = (await client.query(`
        select indexdef from pg_indexes where schemaname='public'
          and indexname='verse_moderation_reports_dedupe_idx'`)).rows[0];
      check("the dedupe index exists", !!idx);
      check("it is on (verse_id, target_type, message_id)",
        /\(verse_id, target_type, message_id\)/.test(idx?.indexdef || ""), idx?.indexdef);
      check("and it is PARTIAL on the unresolved statuses only",
        /WHERE .*'open'.*'reviewing'.*'escalated'/s.test(idx?.indexdef || ""));

      // ── The pre-existing indexes must all still be there ──────────────────
      for (const name of [
        "verse_moderation_reports_verse_status_created_idx",
        "verse_moderation_reports_verse_channel_created_idx",
        "verse_moderation_reports_reported_user_idx",
        "verse_moderation_reports_reporter_user_idx",
        "verse_moderation_actions_report_created_idx",
        "verse_moderation_actions_verse_created_idx",
        "verse_moderation_actions_actor_created_idx",
      ]) {
        const exists = (await client.query(
          "select 1 from pg_indexes where schemaname='public' and indexname=$1", [name])).rowCount > 0;
        check(`pre-existing index ${name} intact`, exists);
      }

      console.log("\nrow counts AFTER — nothing backfilled, nothing synthesized:");
      const after = await counts(client);
      console.log(JSON.stringify(after, null, 2));
      check("verse_moderation_reports still holds zero rows", after.verse_moderation_reports === 0);
      check("verse_moderation_actions still holds zero rows", after.verse_moderation_actions === 0);

      // ── THE REAL-DATABASE ASSERTION §1.2 DEMANDS ─────────────────────────
      // An in-memory contract test did not catch the original defect and will
      // not catch a regression. This is the same rolled-back-transaction shape
      // Phase 3 used to prove its own CHECK.
      await client.query("begin");
      try {
        const verse = (await client.query("select verse_id from public.verses limit 1")).rows[0];
        if (!verse) {
          check("live proof skipped — no Verse to scope a probe row to", false);
        } else {
          for (const type of NEW_TARGET_TYPES) {
            const inserted = await client.query(`
              insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, target_type, reason, status, severity)
              values ($1, 'probe-object-id', 1, $2, 'spam', 'open', 'normal')
              returning id, reporter_type`, [verse.verse_id, type]);
            check(`a '${type}' report now INSERTS instead of raising 23514`, inserted.rowCount === 1);
            check(`  …and defaults reporter_type to 'user'`, inserted.rows[0].reporter_type === "user");
          }

          // A machine-filed report: no person named anywhere on the row.
          const machine = await client.query(`
            insert into public.verse_moderation_reports
              (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref,
               target_type, reason, status, severity)
            values ($1, 'probe-object-id', null, 'service', 'moderation_pipeline',
                    'hearth_drop', 'spam', 'open', 'low')
            returning id, reporter_user_id, reporter_type, reporter_ref`, [verse.verse_id]);
          check("a machine-filed report stores with NO person named",
            machine.rows[0].reporter_user_id === null
            && machine.rows[0].reporter_type === "service"
            && machine.rows[0].reporter_ref === "moderation_pipeline");

          const action = await client.query(`
            insert into public.verse_moderation_actions
              (report_id, verse_id, actor_user_id, actor_type, actor_ref, action, to_status)
            values ($1, $2, null, 'service', 'moderation_pipeline', 'created', 'open')
            returning id, actor_user_id, actor_type`, [machine.rows[0].id, verse.verse_id]);
          check("and so does its action row", action.rows[0].actor_user_id === null
            && action.rows[0].actor_type === "service");

          // The shape rule, both directions.
          for (const [label, sqlText, params] of [
            ["a 'service' report carrying a person's id is refused",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref,
                 target_type, reason, status, severity)
              values ($1, 'x', 42, 'service', 'moderation_pipeline', 'post', 'spam', 'open', 'low')`,
             [verse.verse_id]],
            ["a 'user' report with no user id is refused",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, reporter_type,
                 target_type, reason, status, severity)
              values ($1, 'x', null, 'user', 'post', 'spam', 'open', 'low')`,
             [verse.verse_id]],
            ["a 'service' report with no ref is refused",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, reporter_type,
                 target_type, reason, status, severity)
              values ($1, 'x', null, 'service', 'post', 'spam', 'open', 'low')`,
             [verse.verse_id]],
            ["an undeclared reporter_type is refused",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, reporter_type, reporter_ref,
                 target_type, reason, status, severity)
              values ($1, 'x', null, 'robot', 'r', 'post', 'spam', 'open', 'low')`,
             [verse.verse_id]],
            ["an undeclared target_type is still refused — the CHECK was widened, not removed",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, target_type, reason, status, severity)
              values ($1, 'x', 1, 'invented_kind', 'spam', 'open', 'low')`,
             [verse.verse_id]],
            ["a new target type with no object id is refused by target_present",
             `insert into public.verse_moderation_reports
                (verse_id, message_id, reporter_user_id, target_type, reason, status, severity)
              values ($1, null, 1, 'hearth_drop', 'spam', 'open', 'low')`,
             [verse.verse_id]],
          ]) {
            let refused = false;
            try {
              await client.query("savepoint s");
              await client.query(sqlText, params);
            } catch (error) {
              refused = String(error.code) === "23514";
              await client.query("rollback to savepoint s");
            }
            check(label, refused);
          }
        }
      } finally {
        await client.query("rollback");
      }

      const post = await counts(client);
      check("the live proof left nothing behind",
        post.verse_moderation_reports === 0 && post.verse_moderation_actions === 0,
        `${post.verse_moderation_reports}/${post.verse_moderation_actions}`);
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nAll checks passed." : "\nSome checks FAILED.");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => { console.error(error); process.exit(1); });
