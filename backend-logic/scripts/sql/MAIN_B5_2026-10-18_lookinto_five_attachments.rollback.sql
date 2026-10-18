-- Rollback of MAIN_B5_2026-10-18_lookinto_five_attachments.sql: Look Into
-- commits accept 1-4 stages again. Run only after the API no longer sends more
-- than 3 files (the R2 API never does). Messages already committed with 4 or 5
-- files are not touched: this changes only what a future commit accepts.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure);
  old_token constant text := 'jsonb_array_length(p_stages) NOT BETWEEN 1 AND 6';
  new_token constant text := 'jsonb_array_length(p_stages) NOT BETWEEN 1 AND 4';
  old_count int := (length(def) - length(replace(def, old_token, ''))) / length(old_token);
  new_count int := (length(def) - length(replace(def, new_token, ''))) / length(new_token);
BEGIN
  IF old_count = 0 AND new_count = 1 THEN RETURN; END IF;
  IF old_count <> 1 OR new_count <> 0 THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'commit_staged_verse_dm_v1 drifted; refusing';
  END IF;
  EXECUTE replace(def, old_token, new_token);
END
$rollback$;
COMMIT;
