// Release 2.2.19 (owner, 14 Nov 2026): generates migration 56 (learning off keeps; co-occurrence for everyone) from the
// LIVE definition of queue_learning_cleanup_v1 saved read-only (live-definitions/). Run:
//   node docs/reports/release-2219-2026-11-14/sql/migration-56.gen.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const out = path.join(root, 'backend-logic/scripts/sql');
const BASE = 'PLATFORM_SWEEP_2026-11-14_56_learning_off_keeps_cooccurrence_on';
const live = (name) => { const s = fs.readFileSync(path.join(here, 'live-definitions', `${name}.sql`), 'utf8'); return s.endsWith('\n') ? s.slice(0, -1) : s; };
const md5 = (s) => crypto.createHash('md5').update(s).digest('hex');
const LIVE = live('queue_learning_cleanup_v1');
const MD5 = md5(LIVE);
const at = LIVE.indexOf('AS $function$\n'), end = LIVE.lastIndexOf('$function$');
if (at < 0 || end <= at) throw new Error('queue_learning_cleanup_v1: body not found');
const NEW_QUEUE = LIVE.slice(0, at) + `AS $function$
BEGIN
 -- Release 2.2.19 (migration 56, owner 14 Nov 2026): switching personalisation or learning off keeps what was learned.
 -- Nothing new is collected and nothing held is used (account_learning_allowed and the learning guards stop both);
 -- the data stays until the person's explicit reset or account deletion. A cleanup already queued still runs.
 RETURN NEW;
END ` + LIVE.slice(end);
const NEW_MD5 = md5(NEW_QUEUE);

// Co-occurrence for everyone whose learning and co-occurrence learning are on: per pair of Verses, how many of those
// people entered (or joined), joined, and currently like both, within the window. Counts only; nobody is named.
const PAIRS = `CREATE OR REPLACE FUNCTION public.verse_pair_stats_window_v1(p_days integer DEFAULT 30)
 RETURNS TABLE(verse_key_a text, verse_key_b text, co_enter integer, co_join integer, co_like integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  WITH win AS (
    SELECT e.user_id, e.verse_key, e.event_type, e.created_at
      FROM public.verse_hub_events e
     WHERE e.created_at >= now() - make_interval(days => greatest(1, least(coalesce(p_days, 30), 90)))
       AND e.verse_key IS NOT NULL AND btrim(e.verse_key) <> ''
  ), people AS (
    SELECT DISTINCT w.user_id FROM win w
     WHERE public.account_learning_allowed(w.user_id, NULL)
       AND NOT EXISTS (SELECT 1 FROM public.rora_main_settings s WHERE s.user_id = w.user_id
                        AND s.settings #>> '{verseSystem,data,allowCooccurrenceLearning}' = 'false')
  ), entered AS (
    SELECT DISTINCT w.user_id, w.verse_key FROM win w JOIN people p USING (user_id) WHERE w.event_type IN ('enter', 'join')
  ), joined AS (
    SELECT DISTINCT w.user_id, w.verse_key FROM win w JOIN people p USING (user_id) WHERE w.event_type = 'join'
  ), liked AS (
    SELECT l.user_id, l.verse_key FROM (
      SELECT DISTINCT ON (w.user_id, w.verse_key) w.user_id, w.verse_key, w.event_type
        FROM win w JOIN people p USING (user_id) WHERE w.event_type IN ('like', 'unlike')
       ORDER BY w.user_id, w.verse_key, w.created_at DESC
    ) l WHERE l.event_type = 'like'
  ), pairs AS (
    SELECT a.verse_key AS ka, b.verse_key AS kb, 'enter' AS kind, a.user_id FROM entered a JOIN entered b ON a.user_id = b.user_id AND a.verse_key < b.verse_key
    UNION ALL SELECT a.verse_key, b.verse_key, 'join', a.user_id FROM joined a JOIN joined b ON a.user_id = b.user_id AND a.verse_key < b.verse_key
    UNION ALL SELECT a.verse_key, b.verse_key, 'like', a.user_id FROM liked a JOIN liked b ON a.user_id = b.user_id AND a.verse_key < b.verse_key
  )
  SELECT ka, kb,
         (count(DISTINCT user_id) FILTER (WHERE kind = 'enter'))::integer,
         (count(DISTINCT user_id) FILTER (WHERE kind = 'join'))::integer,
         (count(DISTINCT user_id) FILTER (WHERE kind = 'like'))::integer
    FROM pairs GROUP BY ka, kb
$function$`;

const header = (kind) => `-- Release 2.2.19 (owner item 19), migration 56: learning off keeps what was learned; co-occurrence for everyone (${kind}).
--
-- Owner, 14 Nov 2026: "data is collected and used by default to improve the users experience and if they switch off it
-- simply stays there, no new data collected or used ... if its on it simply does what it does, both taste and co
-- occurence for everyone, we use the features we built and we make the policy match it".
--   queue_learning_cleanup_v1    a switch turned off no longer queues the Verse Hub cleanup (the data stays, unused;
--                                deletion is the reset "Start my taste over" or account deletion)
--   verse_pair_stats_window_v1   new: co-occurrence counts over the window, for people whose learning and co-occurrence
--                                learning are on (it replaces the paused pooled table, which stays unused)
-- Generated by docs/reports/release-2219-2026-11-14/sql/migration-56.gen.mjs (md5 precondition on the live trigger
-- function). Verify: ${BASE}.verify.sql. Rollback: ${BASE}.rollback.sql.
`;
const fp = `md5(pg_get_functiondef('public.queue_learning_cleanup_v1'::regproc))`;
const forward = `${header('forward')}BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m56$ BEGIN
  IF ${fp} <> '${MD5}' THEN RAISE EXCEPTION 'm56_precondition: queue_learning_cleanup_v1 is not the live definition this was generated from'; END IF;
  IF to_regprocedure('public.verse_pair_stats_window_v1(integer)') IS NOT NULL THEN RAISE EXCEPTION 'm56_precondition: verse_pair_stats_window_v1 exists'; END IF;
END $m56$;
${NEW_QUEUE};
${PAIRS};
REVOKE ALL ON FUNCTION public.verse_pair_stats_window_v1(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verse_pair_stats_window_v1(integer) TO service_role;
DO $m56$ BEGIN
  IF ${fp} <> '${NEW_MD5}' THEN RAISE EXCEPTION 'm56_postcondition: queue_learning_cleanup_v1 is not the generated one'; END IF;
  IF has_function_privilege('anon', 'public.verse_pair_stats_window_v1(integer)', 'EXECUTE') OR has_function_privilege('authenticated', 'public.verse_pair_stats_window_v1(integer)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.verse_pair_stats_window_v1(integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'm56_postcondition: verse_pair_stats_window_v1 grants';
  END IF;
  RAISE NOTICE 'm56_ok';
END $m56$;
COMMIT;
`;
const rollback = `${header('rollback')}--
-- Restores queue_learning_cleanup_v1 byte for byte (a switch turned off queues the Hub cleanup again) and removes the
-- co-occurrence function (the API then serves no co-occurrence, as before). Nothing is deleted by the rollback itself.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m56r$ BEGIN
  IF ${fp} <> '${NEW_MD5}' THEN RAISE EXCEPTION 'm56_rollback_precondition: migration 56 is not the installed definition'; END IF;
END $m56r$;
${LIVE};
DROP FUNCTION IF EXISTS public.verse_pair_stats_window_v1(integer);
DO $m56r$ BEGIN
  IF ${fp} <> '${MD5}' THEN RAISE EXCEPTION 'm56_rollback_postcondition'; END IF;
  RAISE NOTICE 'm56_rollback_ok';
END $m56r$;
COMMIT;
`;
const verify = `-- Release 2.2.19, migration 56 verify (in a transaction that is rolled back). Expect NOTICE migration_56_verify_ok.
BEGIN;
DO $m56v$ DECLARE u bigint; before_n int; after_n int; BEGIN
  IF ${fp} <> '${NEW_MD5}' THEN RAISE EXCEPTION 'migration_56_verify: queue_learning_cleanup_v1 is not migration 56''s'; END IF;
  IF to_regprocedure('public.verse_pair_stats_window_v1(integer)') IS NULL THEN RAISE EXCEPTION 'migration_56_verify: no co-occurrence function'; END IF;
  PERFORM count(*) FROM public.verse_pair_stats_window_v1(30);
  -- Switching learning off queues no cleanup (rolled back below).
  SELECT user_id INTO u FROM public.rora_main_settings ORDER BY user_id LIMIT 1;
  IF u IS NOT NULL THEN
    SELECT count(*) INTO before_n FROM public.learning_cleanup_state WHERE pending;
    UPDATE public.rora_main_settings SET settings = jsonb_set(coalesce(settings,'{}'), '{verseSystem}', coalesce(settings->'verseSystem','{}') || jsonb_build_object('data', coalesce(settings #> '{verseSystem,data}','{}') || '{"allowTasteLearning":false}'::jsonb)) WHERE user_id = u;
    SELECT count(*) INTO after_n FROM public.learning_cleanup_state WHERE pending;
    IF after_n <> before_n THEN RAISE EXCEPTION 'migration_56_verify: a switch-off queued a cleanup'; END IF;
  END IF;
END $m56v$;
ROLLBACK;
DO $m56v$ BEGIN RAISE NOTICE 'migration_56_verify_ok'; END $m56v$;
`;
fs.writeFileSync(path.join(out, `${BASE}.sql`), forward);
fs.writeFileSync(path.join(out, `${BASE}.rollback.sql`), rollback);
fs.writeFileSync(path.join(out, `${BASE}.verify.sql`), verify);
const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(path.join(out, f))).digest('hex').slice(0, 16);
console.log(JSON.stringify({ live: MD5, generated: NEW_MD5, sha256: { forward: sha(`${BASE}.sql`), rollback: sha(`${BASE}.rollback.sql`), verify: sha(`${BASE}.verify.sql`) } }));
