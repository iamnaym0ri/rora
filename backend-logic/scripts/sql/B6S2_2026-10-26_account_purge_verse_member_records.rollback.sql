-- Rollback of B6S2_2026-10-26_account_purge_verse_member_records.sql: removes
-- the S2-DEL-01 statement from purge_account_database_v2 by the same token.
-- Rows already scrubbed stay scrubbed (erasure is not reversible). Refuses on drift.

BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  fn regprocedure;
  def text;
  start_marker constant text := E'\n -- VERSE-B6S2 S2-DEL-01:';
  end_marker constant text := E'ANY(SELECT s::text FROM unnest(subs) AS s);';
  i int; j int;
BEGIN
  SELECT p.oid::regprocedure INTO fn FROM pg_proc p
   WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'purge_account_database_v2'
     AND pg_get_function_identity_arguments(p.oid) = 'p_request_id bigint, p_token uuid, p_manifest jsonb, p_subject_email text';
  IF fn IS NULL THEN RAISE EXCEPTION 'S2-DEL-01 rollback: function missing'; END IF;
  def := pg_get_functiondef(fn);
  i := position(start_marker IN def);
  IF i = 0 THEN RETURN; END IF; -- not applied
  j := position(end_marker IN substr(def, i));
  IF j = 0 THEN RAISE EXCEPTION 'S2-DEL-01 rollback drift: end marker not found'; END IF;
  EXECUTE substr(def, 1, i - 1) || substr(def, i + j - 1 + length(end_marker));
END
$rollback$;

COMMIT;
