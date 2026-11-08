// Reviewer fixture for exact 3bbac40d migration 46; copy under the scratch export's tests/.
// Loopback disposable database only. Minimal catalog shape, not the live schema.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import pg from 'pg';
import { startDisposablePostgres } from './helpers/disposablePostgres.mjs';
const sql = suffix => readFileSync(new URL(`../scripts/sql/PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once${suffix}.sql`, import.meta.url), 'utf8');
const box = await startDisposablePostgres('m46-verifier-negative-controls');
const db = new pg.Client({ connectionString: box.connectionString });
let checks = 0;
async function verifyPass(label) {
  const notices = [];
  const listener = n => notices.push(n.message);
  db.on('notice', listener);
  try { await db.query(sql('.verify')); } finally { db.off('notice', listener); }
  assert.ok(notices.includes('migration_46_verify_passed'));
  process.stdout.write(`${label}: verifier PASSED\n`); checks++;
}
async function verifyReject(label, pattern) {
  await assert.rejects(db.query(sql('.verify')), pattern);
  await db.query('ROLLBACK');
  process.stdout.write(`${label}: verifier REJECTED\n`); checks++;
}
try {
  await db.connect();
  await db.query(`
    CREATE TABLE public.verses (verse_id integer PRIMARY KEY);
    CREATE TABLE public.rora_posts (id bigint PRIMARY KEY, verse_id text, user_id integer, verse_subaccount_id integer, metadata jsonb);
    CREATE TABLE public.moderation_subject_state (subject_type text, subject_id text, visibility_state text);
    CREATE TABLE public.verse_owner_audit_events (verse_id bigint, actor_user_id bigint, actor_subaccount_id bigint,
      action_type text, target_type text, target_id text, summary text, metadata jsonb);
  `);
  await db.query(sql(''));
  await verifyPass('Valid forward migration');
  await db.query('ALTER FUNCTION public.verse_post_outcome_note_removed_v1() SECURITY INVOKER');
  await verifyReject('Invoker function control', /migration_46_verify_function/);
  await db.query('ALTER FUNCTION public.verse_post_outcome_note_removed_v1() SECURITY DEFINER');
  await db.query('GRANT EXECUTE ON FUNCTION public.verse_post_outcome_note_removed_v1() TO PUBLIC');
  await verifyReject('Public execute control', /migration_46_verify_function/);
  await db.query('REVOKE ALL ON FUNCTION public.verse_post_outcome_note_removed_v1() FROM PUBLIC');
  await db.query('ALTER FUNCTION public.verse_post_outcome_note_removed_v1() RESET search_path');
  assert.equal((await db.query("SELECT proconfig FROM pg_proc WHERE oid='public.verse_post_outcome_note_removed_v1()'::regprocedure")).rows[0].proconfig, null);
  await verifyReject('Corrected: NULL proconfig / no fixed search_path', /migration_46_verify_function/);
  await db.query("ALTER FUNCTION public.verse_post_outcome_note_removed_v1() SET search_path TO 'pg_catalog', 'public'");
  await db.query(`
    DROP INDEX public.verse_owner_audit_post_operation_once;
    CREATE TABLE public.review_decoy_audit (LIKE public.verse_owner_audit_events);
    CREATE UNIQUE INDEX verse_owner_audit_post_operation_once ON public.review_decoy_audit
      (verse_id, action_type, (metadata->>'operation'))
      WHERE action_type IN ('verse.post.refused','verse.post.failed') AND metadata ? 'operation';
    INSERT INTO public.verse_owner_audit_events (verse_id, action_type, metadata)
      VALUES (701, 'verse.post.refused', '{"operation":"fixture-one"}'), (701, 'verse.post.refused', '{"operation":"fixture-one"}');
  `);
  assert.equal((await db.query('SELECT count(*)::int n FROM public.verse_owner_audit_events')).rows[0].n, 2);
  await verifyReject('Corrected: wrong-table operation index', /migration_46_verify_operation_index/);
  // Restore the earlier damaged invariant before testing the later trigger gate.
  await db.query(`
    DELETE FROM public.verse_owner_audit_events;
    DROP TABLE public.review_decoy_audit;
    CREATE UNIQUE INDEX verse_owner_audit_post_operation_once ON public.verse_owner_audit_events
      (verse_id, action_type, (metadata->>'operation'))
      WHERE action_type IN ('verse.post.refused','verse.post.failed') AND metadata ? 'operation';
  `);
  await verifyPass('Restored index positive control');
  await db.query('ALTER TABLE public.moderation_subject_state DISABLE TRIGGER verse_post_outcome_removed');
  await verifyReject('Disabled trigger control', /migration_46_verify_trigger/);
  process.stdout.write(`PASS ${checks}/7 reviewer checks (both old defects now rejected)\n`);
} finally { await db.end(); await box.stop(); }
