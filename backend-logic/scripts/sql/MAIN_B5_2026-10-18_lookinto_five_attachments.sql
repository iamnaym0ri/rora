-- MAIN-B5 C5-11.6 (B5-11.6, owner decision 2026-10-18): up to 5 attachments
-- per message. Main DMs have no count check in the database (the API schema is
-- the limit). Look Into DMs commit through commit_staged_verse_dm_v1, whose
-- stage count check allowed 1-4 stages: 3 files plus an optional provider GIF.
-- With 5 files plus the GIF that is 6.
--
-- WHAT THIS CHANGES: exactly one token of the LIVE function definition,
--   jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4
-- becomes
--   jsonb_array_length(p_stages) NOT BETWEEN 1 AND 6
-- The definition is read from the catalog (pg_get_functiondef), so everything
-- else, including SECURITY DEFINER, search_path, owner and grants, is kept as
-- it is live (CREATE OR REPLACE keeps the ACL). The per-file 50,000,000-byte
-- check is untouched.
--
-- SAFETY: refuses (changes nothing) unless the old token occurs exactly once;
-- a second run finds the new token and does nothing. No table, row, RLS or
-- grant changes. Sensitivity: low (one widened bound in an existing function).
-- Rollback: MAIN_B5_2026-10-18_lookinto_five_attachments.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $migration$
DECLARE
  def text := pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure);
  old_token constant text := 'jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4';
  new_token constant text := 'jsonb_array_length(p_stages) NOT BETWEEN 1 AND 6';
  old_count int := (length(def) - length(replace(def, old_token, ''))) / length(old_token);
  new_count int := (length(def) - length(replace(def, new_token, ''))) / length(new_token);
BEGIN
  IF old_count = 0 AND new_count = 1 THEN
    RAISE NOTICE 'commit_staged_verse_dm_v1 already accepts 6 stages; nothing to do';
    RETURN;
  END IF;
  IF old_count <> 1 OR new_count <> 0 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001',
      MESSAGE = format('commit_staged_verse_dm_v1 drifted (old token %s, new token %s); refusing', old_count, new_count);
  END IF;
  EXECUTE replace(def, old_token, new_token);
END
$migration$;
COMMIT;
