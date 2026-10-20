-- Rollback of D9 (MAIN_B5R2_2026-10-19_dm_shared_post_media.sql): removes the
-- inserted block from authorize_owned_media_v4 exactly (refusing if it is not
-- there exactly once), then drops the helper and the index. Afterwards a
-- non-member's DM card shows a shared post's text with its media unavailable,
-- as before D9. Roll the API back first if C5-2.11.3 must disappear entirely.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  pattern constant text := '\n  -- MAIN-B5 C5-2\.11\.3 \(D9\):[^\n]*\n  IF NOT allowed AND p_viewer IS NOT NULL[^\n]*\n[^\n]*\n     AND media_post_shared_with_v1\(r\.id, p_viewer\) THEN\n   allowed:=true;\n  END IF;';
  hits int;
BEGIN
  SELECT count(*) INTO hits FROM regexp_matches(def, pattern, 'g');
  IF hits = 0 AND position('media_post_shared_with_v1' IN def) = 0 THEN
    RAISE NOTICE 'D9 not present; nothing to remove';
  ELSIF hits <> 1 THEN
    RAISE EXCEPTION 'D9 rollback refused: the inserted block occurs % times', hits;
  ELSE
    EXECUTE regexp_replace(def, pattern, '');
  END IF;
END
$rollback$;
DROP FUNCTION IF EXISTS public.media_post_shared_with_v1(bigint, bigint);
DROP INDEX IF EXISTS public.main_messages_shared_content_idx;
COMMIT;
