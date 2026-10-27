// REVIEW: original D1-D4 assertions, PGlite 0.5.11 / PG18.6 WASM instead of Docker PG17. No live access.
// VERSE-B6S2 B6-2.11 — S2-DEL-01 and S2-DEL-02 on a disposable PostgreSQL 17
// (docker postgres:17). Never reads production config.
//
// The purge function is the repository's LIVE-latest definition,
// purge_account_database_v2(bigint, uuid, jsonb, text) from
// 2026-09-14_admin_erasure_subject_address.sql. Its unclassified-reference
// guard and its per-entry anonymise statement are taken FROM THAT TEXT and run
// on their own: the whole purge needs the full account schema, which this
// harness doesn't build (named limit).
//
//   D1  S2-DEL-02: with the D8 table (verse_engagement_settings.updated_by →
//       rora), the guard REFUSES the manifest as it was (unclassified_account_
//       reference) and accepts the fixed one; the manifest's anonymise then
//       sets updated_by NULL and keeps the Verse's setting.
//   D2  S2-DEL-01 migration: patches the function once (idempotent), leaves its
//       signature and grants; refuses on drift (no token).
//   D3  the inserted statement, as it sits in the patched function: rows ABOUT
//       the member (note, moderation; by user id or persona id) lose both ids
//       and the note text and are marked; rows about others, and the event
//       itself (type, actor, time), are untouched.
//   D4  rollback restores the original definition exactly.
//
// Run: node tests/verseB6S2AccountPurgePgProof.mjs
// Evidence: docs/reports/verse-batch6/stage2/evidence/s2-del-account-purge-pgproof.txt

import fs from "node:fs";
import pg from "./imac-pglite-adapter.mjs";
import { startDisposablePostgres } from "./imac-pglite-adapter.mjs";
import { flattenManifest } from "../roraArch/contracts/accountDeletion.js";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const LIVE = read("../scripts/sql/2026-09-14_admin_erasure_subject_address.sql");
const D8 = read("../scripts/sql/MAIN_B5R2_2026-10-19_verse_engagement_settings.sql");
const MIGRATION = read("../scripts/sql/B6S2_2026-10-26_account_purge_verse_member_records.sql");
const ROLLBACK = read("../scripts/sql/B6S2_2026-10-26_account_purge_verse_member_records.rollback.sql");

const fnStart = LIVE.indexOf("CREATE OR REPLACE FUNCTION public.purge_account_database_v2(");
const PURGE_FN = LIVE.slice(fnStart, LIVE.indexOf("$function$;", LIVE.indexOf("AS $function$", fnStart) + 13) + "$function$;".length);
// The guard, verbatim: from "FOR f IN SELECT c.relname" to its "END LOOP;".
const guardStart = PURGE_FN.indexOf(" FOR f IN SELECT c.relname");
const GUARD = PURGE_FN.slice(guardStart, PURGE_FN.indexOf("END LOOP;", guardStart) + "END LOOP;".length);
// The anonymise statement, verbatim.
const ANON = PURGE_FN.match(/EXECUTE format\('UPDATE public\.%I SET %I=NULL WHERE %I=\$1',e->>'table',e->>'column',e->>'column'\) USING uid;/)[0];

const results = [];
const check = (label, ok, detail = "") => results.push({ label, ok: Boolean(ok), detail });
const errorOf = async (fn) => { try { await fn(); return null; } catch (err) { return err; } };

const pgdb = await startDisposablePostgres("b6s2-del", { image: "postgres:17" });
const client = new pg.Client({ connectionString: pgdb.connectionString });
try {
  await client.connect();
  await client.query(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN;
    CREATE TABLE public.rora (id bigint PRIMARY KEY);
    -- Only its row type is needed: the function DECLAREs a variable of it.
    CREATE TABLE public.account_deletion_requests (id bigint PRIMARY KEY, status text, claim_token uuid, cleanup_user_id bigint);
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY, owner_user_id bigint REFERENCES public.rora(id));
    CREATE TABLE public.verse_audit_events (id bigserial PRIMARY KEY, verse_id bigint, actor_user_id bigint, event_type text,
      entity_type text, entity_id text, summary text, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz DEFAULT now());
  `);
  await client.query(D8);
  await client.query(PURGE_FN);
  await client.query("REVOKE ALL ON FUNCTION public.purge_account_database_v2(bigint, uuid, jsonb, text) FROM PUBLIC, anon, authenticated; GRANT EXECUTE ON FUNCTION public.purge_account_database_v2(bigint, uuid, jsonb, text) TO service_role;");

  // ── D1: S2-DEL-02 ────────────────────────────────────────────────────────
  const manifestNow = flattenManifest();
  const manifestBefore = manifestNow.filter((e) => !(e.table === "verse_engagement_settings" && e.column === "updated_by"));
  const runGuard = (manifest) => client.query(`DO $g$ DECLARE f record; p_manifest jsonb := $j$${JSON.stringify(manifest)}$j$::jsonb; BEGIN\n${GUARD}\nEND $g$;`);
  const refused = await errorOf(() => runGuard(manifestBefore));
  check("D1 the guard refuses the manifest without the entry: unclassified_account_reference: verse_engagement_settings.updated_by",
    refused && /unclassified_account_reference: verse_engagement_settings\.updated_by/.test(refused.message), refused?.message);
  const accepted = await errorOf(() => runGuard(manifestNow));
  check("D1 the guard accepts the fixed manifest", accepted === null, accepted?.message);
  const entry = manifestNow.find((e) => e.table === "verse_engagement_settings");
  check("D1 the entry is anonymise on updated_by", entry?.column === "updated_by" && entry?.disposition === "anonymise", JSON.stringify(entry));
  await client.query("INSERT INTO rora VALUES (28), (41); INSERT INTO verses VALUES (304, 41); INSERT INTO verse_engagement_settings (verse_id, comments_members_only, updated_by) VALUES (304, true, 28)");
  await client.query(`DO $a$ DECLARE e jsonb := $j$${JSON.stringify(entry)}$j$::jsonb; uid bigint := 28; BEGIN ${ANON} END $a$;`);
  const row = (await client.query("SELECT comments_members_only, updated_by FROM verse_engagement_settings WHERE verse_id = 304")).rows[0];
  check("D1 the purge's own anonymise statement: updated_by NULL, the Verse's setting kept", row?.updated_by === null && row?.comments_members_only === true, JSON.stringify(row));

  // ── D2: S2-DEL-01 migration ──────────────────────────────────────────────
  const original = (await client.query("SELECT pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure) d")).rows[0].d;
  await client.query(MIGRATION);
  const second = await errorOf(() => client.query(MIGRATION));
  const patched = (await client.query("SELECT pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure) d")).rows[0].d;
  const grants = (await client.query(`SELECT has_function_privilege('service_role','public.purge_account_database_v2(bigint,uuid,jsonb,text)','EXECUTE') svc,
    has_function_privilege('anon','public.purge_account_database_v2(bigint,uuid,jsonb,text)','EXECUTE') anon,
    has_function_privilege('authenticated','public.purge_account_database_v2(bigint,uuid,jsonb,text)','EXECUTE') auth`)).rows[0];
  check("D2 applied once (idempotent); the statement sits before finalize_deleted_owner_verses; grants unchanged",
    second === null && (patched.match(/target_erased/g) || []).length === 1
    && patched.indexOf("target_erased") < patched.indexOf("PERFORM finalize_deleted_owner_verses(uid);")
    && grants.svc && !grants.anon && !grants.auth, JSON.stringify({ second: second?.message, grants }));
  await client.query("CREATE DATABASE del_drift");
  const drift = new pg.Client({ connectionString: pgdb.connectionString.replace(/\/postgres$/, "/del_drift") });
  await drift.connect();
  try {
    await drift.query(`CREATE FUNCTION public.purge_account_database_v2(p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text DEFAULT NULL)
      RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RETURN '[]'::jsonb; END $$;`);
    const refusedDrift = await errorOf(() => drift.query(MIGRATION));
    check("D2 on a drifted definition (no token) it refuses and changes nothing", refusedDrift && /S2-DEL-01 drift/.test(refusedDrift.message), refusedDrift?.message);
  } finally { await drift.end().catch(() => {}); }

  // ── D3: the inserted statement, run as it sits in the patched function ────
  const sStart = patched.indexOf(" UPDATE verse_audit_events");
  const STATEMENT = patched.slice(sStart, patched.indexOf("AS s);", sStart) + "AS s);".length);
  await client.query(`INSERT INTO verse_audit_events (verse_id, actor_user_id, event_type, summary, metadata) VALUES
    (81, 7, 'member.note', 'Owner added a member note', '{"action":"note","target_user_id":21,"target_subaccount_id":721,"note":"talks too much"}'),
    (81, 7, 'channel_hub_member.moderated', 'Channel Hub member mute', '{"action":"mute","target_subaccount_id":721,"previous_status":"active"}'),
    (81, 7, 'member.note', 'Owner added a member note', '{"action":"note","target_user_id":22,"target_subaccount_id":722,"note":"helpful"}'),
    (81, 21, 'room.created', 'Room created', '{"room":"x"}')`);
  await client.query(`DO $s$ DECLARE uid bigint := 21; subs bigint[] := ARRAY[721]::bigint[]; BEGIN ${STATEMENT} END $s$;`);
  const rows = (await client.query("SELECT id, actor_user_id, event_type, metadata FROM verse_audit_events ORDER BY id")).rows;
  const [note, mod, other, own] = rows;
  check("D3 the note about the member: both ids and the text gone, marked target_erased; the event (type, actor) kept",
    note.metadata.target_user_id === undefined && note.metadata.target_subaccount_id === undefined && note.metadata.note === undefined
    && note.metadata.target_erased === true && note.metadata.action === "note" && note.event_type === "member.note" && Number(note.actor_user_id) === 7, JSON.stringify(note.metadata));
  check("D3 moderation found by persona id alone is scrubbed the same way", mod.metadata.target_subaccount_id === undefined
    && mod.metadata.target_erased === true && mod.metadata.previous_status === "active", JSON.stringify(mod.metadata));
  check("D3 a note about someone else, and the member's own event, are untouched", other.metadata.note === "helpful"
    && other.metadata.target_user_id === 22 && other.metadata.target_erased === undefined && own.metadata.room === "x" && own.metadata.target_erased === undefined);

  // ── D4: rollback ─────────────────────────────────────────────────────────
  await client.query(ROLLBACK);
  const restored = (await client.query("SELECT pg_get_functiondef('public.purge_account_database_v2(bigint,uuid,jsonb,text)'::regprocedure) d")).rows[0].d;
  check("D4 rollback restores the original definition exactly", restored === original, restored === original ? "" : "differs");
} catch (err) {
  check("proof ran to completion", false, err?.stack || String(err));
} finally {
  await client.end().catch(() => {});
  await pgdb.stop();
}

const failed = results.filter((r) => !r.ok);
for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.label}${r.detail && !r.ok ? `  [${r.detail}]` : ""}`);
console.log(`\nVERSE-B6S2 S2-DEL account purge pgproof: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
