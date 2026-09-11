// =====================================================================
// Command Panel V2 — Phase 5b — content events + sequence migration driver
// =====================================================================
//
// Applies and verifies
//   backend-logic/scripts/sql/2026-08-19_command_panel_content_events.sql
// using the repository's established node+pg mechanism
// (`applyVerseServiceBindingOutlet.mjs` is the immediate pattern).
//
// MODES — explicit, so a bare run never writes:
//   node scripts/applyCommandPanelContentEvents.mjs preflight
//   node scripts/applyCommandPanelContentEvents.mjs apply
//   node scripts/applyCommandPanelContentEvents.mjs verify
//
// `preflight` records the row counts BEFORE anything runs, because the whole
// safety argument for this migration is "both tables are empty, so there is no
// backfill question and no cursor to disturb". That claim has to be measured,
// not assumed, and measured again afterwards.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { Client } = require("pg");

const MIGRATION_PATH = resolve(__dirname, "sql/2026-08-19_command_panel_content_events.sql");

// Every table whose row count must be unchanged by this migration. The three
// ranker tables are here because §3 forbids touching them and an absence is
// only evidence if it was measured.
const WITNESS_TABLES = [
  "verse_operational_events",
  "verse_operational_rollups",
  "verse_service_bindings",
  "verse_service_taps",
  "verse_service_results",
  "verse_moderation_reports",
  "verse_moderation_actions",
  "self_verse_signal_events",
  "self_verse_target_signal_stats",
  "self_verse_interest_profiles",
  "verse_recipe_instances",
  "verse_owner_audit_events",
];

function readEnvValue(key) {
  if (process.env[key] && process.env[key].trim()) return process.env[key].trim();
  try {
    const env = readFileSync(resolve(__dirname, "../.env"), "utf8");
    const m = env.match(new RegExp("^" + key + "=(.+)$", "m"));
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  } catch {
    /* fall through */
  }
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

async function main() {
  const mode = process.argv[2];
  if (!["preflight", "apply", "verify"].includes(mode)) {
    console.error("Usage: node scripts/applyCommandPanelContentEvents.mjs preflight|apply|verify");
    process.exit(2);
  }

  const sql = readFileSync(MIGRATION_PATH, "utf8");
  console.log(`artifact sha256: ${createHash("sha256").update(sql).digest("hex")}`);

  const dbUrl = readEnvValue("DATABASE_URL");
  if (!dbUrl) {
    console.error("✗ DATABASE_URL not found (env or backend-logic/.env). Nothing done.");
    process.exit(1);
  }
  const client = new Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
  await client.connect();

  try {
    const who = (await client.query("select current_database() db, current_user usr")).rows[0];
    console.log(`connected: db=${who.db} user=${who.usr}`);

    if (mode === "preflight") {
      const family = (await client.query(`
        select pg_get_constraintdef(oid) def from pg_constraint
        where conrelid = 'public.verse_operational_events'::regclass
          and conname = 'verse_operational_events_family'`)).rows[0]?.def || "(absent)";
      console.log(`event_family CHECK now: ${family}`);
      check("'content' is NOT yet admitted", !family.includes("'content'"));
      for (const [table, column] of [
        ["verse_operational_events", "event_seq"],
        ["verse_service_taps", "cursor_seq"],
        ["verse_service_taps", "served_through_seq"],
      ]) {
        const present = (await client.query(
          `select 1 from information_schema.columns
           where table_schema='public' and table_name=$1 and column_name=$2`,
          [table, column])).rowCount > 0;
        check(`${table}.${column} absent`, !present);
      }
      console.log("\nrow counts BEFORE (the empty-table claim, measured):");
      console.log(JSON.stringify(await counts(client), null, 2));
    }

    if (mode === "apply") {
      const before = await counts(client);
      console.log("row counts BEFORE apply:");
      console.log(JSON.stringify(before, null, 2));
      await client.query(sql);
      console.log("✓ artifact executed");
      const after = await counts(client);
      console.log("row counts AFTER apply:");
      console.log(JSON.stringify(after, null, 2));
      for (const table of WITNESS_TABLES) {
        check(`${table} row count unchanged`, before[table] === after[table],
          `${before[table]} → ${after[table]}`);
      }
    }

    if (mode === "verify") {
      // ── The widened CHECK, read back from the catalog ──────────────────────
      const family = (await client.query(`
        select pg_get_constraintdef(oid) def from pg_constraint
        where conrelid = 'public.verse_operational_events'::regclass
          and conname = 'verse_operational_events_family'`)).rows[0]?.def || "";
      check("event_family CHECK admits 'content'", family.includes("'content'"), family);
      for (const legacy of ["activity", "entity", "health", "command"]) {
        check(`event_family CHECK still admits '${legacy}'`, family.includes(`'${legacy}'`));
      }

      // ── The sequence column, and that it is GENERATED ALWAYS ───────────────
      const seq = (await client.query(`
        select data_type, is_nullable, is_identity, identity_generation
        from information_schema.columns
        where table_schema='public' and table_name='verse_operational_events'
          and column_name='event_seq'`)).rows[0];
      check("event_seq exists", !!seq);
      check("event_seq is bigint", seq?.data_type === "bigint", seq?.data_type);
      check("event_seq is an identity column", seq?.is_identity === "YES");
      check("event_seq is GENERATED ALWAYS — the application cannot write a position",
        seq?.identity_generation === "ALWAYS", seq?.identity_generation);

      const seqUnique = (await client.query(`
        select indexdef from pg_indexes
        where schemaname='public' and indexname='verse_operational_events_seq_uidx'`)).rows[0];
      check("event_seq carries a UNIQUE index", /unique/i.test(seqUnique?.indexdef || ""));

      const outletIdx = (await client.query(`
        select indexdef from pg_indexes
        where schemaname='public' and indexname='verse_operational_events_outlet_seq_idx'`)).rows[0];
      check("the outlet producer read has an index",
        /verse_id, event_family, event_seq/.test(outletIdx?.indexdef || ""), outletIdx?.indexdef);

      // Phase 3's own three indexes must all still be there.
      for (const name of [
        "verse_operational_events_scope_time_idx",
        "verse_operational_events_fold_idx",
        "verse_operational_events_retention_idx",
        "verse_operational_events_correlation_uidx",
      ]) {
        const present = (await client.query(
          `select 1 from pg_indexes where schemaname='public' and indexname=$1`, [name])).rowCount > 0;
        check(`Phase 3 index ${name} intact`, present);
      }

      // ── The tap's integer position ────────────────────────────────────────
      for (const column of ["cursor_seq", "served_through_seq"]) {
        const row = (await client.query(`
          select data_type, is_nullable from information_schema.columns
          where table_schema='public' and table_name='verse_service_taps' and column_name=$1`,
          [column])).rows[0];
        check(`verse_service_taps.${column} exists as bigint`, row?.data_type === "bigint");
        check(`verse_service_taps.${column} is NULLABLE — "never pulled" must stay expressible`,
          row?.is_nullable === "YES");
      }
      const seqShape = (await client.query(`
        select pg_get_constraintdef(oid) def from pg_constraint
        where conrelid='public.verse_service_taps'::regclass
          and conname='verse_service_taps_seq_shape'`)).rows[0]?.def;
      check("the tap seq shape CHECK is present", !!seqShape, seqShape);

      // 5a's own cursor columns must be untouched.
      for (const column of ["cursor_at", "cursor_id", "served_through_at", "served_through_id"]) {
        const row = (await client.query(`
          select is_nullable from information_schema.columns
          where table_schema='public' and table_name='verse_service_taps' and column_name=$1`,
          [column])).rows[0];
        check(`5a's ${column} still present and nullable`, row?.is_nullable === "YES");
      }

      // ── Grants: nothing may have been widened ─────────────────────────────
      const grants = (await client.query(`
        select grantee, privilege_type from information_schema.role_table_grants
        where table_schema='public' and table_name in ('verse_operational_events','verse_service_taps')
          and grantee in ('anon','authenticated')`)).rows;
      check("anon/authenticated hold no grant on either table", grants.length === 0,
        JSON.stringify(grants));

      const rls = (await client.query(`
        select relname, relrowsecurity from pg_class
        where oid in ('public.verse_operational_events'::regclass, 'public.verse_service_taps'::regclass)`)).rows;
      for (const row of rls) check(`RLS still enabled on ${row.relname}`, row.relrowsecurity === true);

      console.log("\nrow counts AFTER (nothing backfilled, nothing synthesized):");
      const after = await counts(client);
      console.log(JSON.stringify(after, null, 2));
      check("verse_operational_events still holds zero rows", after.verse_operational_events === 0);
      check("verse_service_taps still holds zero rows", after.verse_service_taps === 0);

      // ── The one thing a catalog read cannot prove: that it WORKS ──────────
      // A rolled-back transaction, because Phase 3's record is that a
      // structurally perfect migration can still be functionally unusable.
      await client.query("begin");
      try {
        const instance = (await client.query(
          "select id, recipe_key, verse_id from public.verse_recipe_instances limit 1")).rows[0];
        if (!instance) {
          check("live smoke skipped — no recipe instance to scope a probe row to", false);
        } else {
          const inserted = await client.query(`
            insert into public.verse_operational_events
              (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
               target_type, target_key, outcome_class, outcome, metadata)
            values ($1, $2, $3, 'content', 'content.created', 'verse', 'post', 'neutral', 'observed', '{}'::jsonb)
            returning id, event_seq`, [instance.verse_id, instance.recipe_key, instance.id]);
          check("a 'content' family row now inserts", inserted.rowCount === 1);
          check("event_seq is assigned by the database", Number(inserted.rows[0].event_seq) > 0,
            `seq=${inserted.rows[0].event_seq}`);

          const second = await client.query(`
            insert into public.verse_operational_events
              (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
               target_type, target_key, outcome_class, outcome, metadata)
            values ($1, $2, $3, 'content', 'content.updated', 'verse', 'post', 'neutral', 'observed', '{}'::jsonb)
            returning event_seq`, [instance.verse_id, instance.recipe_key, instance.id]);
          check("the sequence is monotonic across inserts",
            Number(second.rows[0].event_seq) > Number(inserted.rows[0].event_seq));

          let refused = false;
          try {
            await client.query("savepoint s1");
            await client.query(`
              insert into public.verse_operational_events
                (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
                 target_type, target_key, outcome_class, outcome)
              values ($1, $2, $3, 'not_a_family', 'content.created', 'verse', 'post', 'neutral', 'observed')`,
              [instance.verse_id, instance.recipe_key, instance.id]);
          } catch (error) {
            refused = String(error.code) === "23514";
            await client.query("rollback to savepoint s1");
          }
          check("an undeclared family is still refused by the CHECK (23514)", refused);

          let seqWriteRefused = false;
          try {
            await client.query("savepoint s2");
            await client.query(`
              insert into public.verse_operational_events
                (verse_id, recipe_key, recipe_instance_id, event_family, event_name,
                 target_type, target_key, outcome_class, outcome, event_seq)
              values ($1, $2, $3, 'content', 'content.created', 'verse', 'post', 'neutral', 'observed', 1)`,
              [instance.verse_id, instance.recipe_key, instance.id]);
          } catch (error) {
            // 428C9 — cannot insert into a GENERATED ALWAYS identity column.
            seqWriteRefused = String(error.code) === "428C9";
            await client.query("rollback to savepoint s2");
          }
          check("the application cannot write its own position (428C9)", seqWriteRefused);
        }
      } finally {
        await client.query("rollback");
      }
      const post = await counts(client);
      check("the smoke left nothing behind", post.verse_operational_events === 0,
        String(post.verse_operational_events));
    }
  } finally {
    await client.end();
  }

  console.log(ok ? "\nAll checks passed." : "\nSome checks FAILED.");
  process.exit(ok ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
