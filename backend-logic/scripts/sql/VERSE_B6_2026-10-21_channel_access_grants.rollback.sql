-- Rollback of VERSE_B6_2026-10-21_channel_access_grants.sql (C6-CH-GRANT).
--
-- Removes both authority patches exactly (each must occur once, else this
-- refuses and changes nothing), so channel policy alone decides again; drops
-- the approve function; restores UNIQUE (channel_id, user_id, status) on
-- verse_channel_access_requests when the request history still fits it (if a
-- member now has two denied or two approved rows, the partial "one pending"
-- index is kept and a NOTICE says so; no row is deleted).
--
-- The grants table and its rows are KEPT (no data loss): nothing reads them
-- once the API and these functions are rolled back. Dropping them is a
-- separate, explicit owner decision:
--   DROP TABLE public.verse_chat_channel_grants;
-- Roll the API back FIRST if C6-CH-GRANT must disappear entirely: the B6 API
-- reads grants and lists the table in the account-deletion manifest.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure);
  pattern constant text := 'NOT EXISTS \(SELECT 1 FROM public\.verse_chat_channel_grants g WHERE g\.channel_id = p_channel_id AND g\.user_id = p_actor_user_id AND g\.status = ''active''\) /\* VERSE-B6 C6-CH-GRANT \*/ AND ';
  hits int;
BEGIN
  SELECT count(*) INTO hits FROM regexp_matches(def, pattern, 'g');
  IF hits = 0 AND position('verse_chat_channel_grants' IN def) = 0 THEN
    RAISE NOTICE 'attachment patch not present; nothing to remove';
  ELSIF hits <> 1 THEN
    RAISE EXCEPTION 'C6-CH-GRANT rollback refused: the attachment insertion occurs % times', hits;
  ELSE
    EXECUTE regexp_replace(def, pattern, '');
  END IF;
END
$rollback$;

DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  pattern constant text := ' OR EXISTS\(SELECT 1 FROM verse_chat_channel_grants g WHERE g\.channel_id=r\.channel_id AND g\.user_id=p_viewer AND g\.status=''active''\) /\* VERSE-B6 C6-CH-GRANT \*/';
  hits int;
BEGIN
  SELECT count(*) INTO hits FROM regexp_matches(def, pattern, 'g');
  IF hits = 0 AND position('verse_chat_channel_grants' IN def) = 0 THEN
    RAISE NOTICE 'media patch not present; nothing to remove';
  ELSIF hits <> 1 THEN
    RAISE EXCEPTION 'C6-CH-GRANT rollback refused: the media insertion occurs % times', hits;
  ELSE
    EXECUTE regexp_replace(def, pattern, '');
  END IF;
END
$rollback$;

DROP FUNCTION IF EXISTS public.approve_channel_access_request_v1(integer, bigint, bigint);

DO $rollback$
BEGIN
  IF EXISTS (SELECT 1 FROM public.verse_channel_access_requests GROUP BY channel_id, user_id, status HAVING count(*) > 1) THEN
    RAISE NOTICE 'request history no longer fits UNIQUE (channel_id, user_id, status); the one-pending index is kept';
  ELSE
    DROP INDEX IF EXISTS public.verse_channel_access_requests_one_pending;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'verse_channel_access_requests_unique_open') THEN
      ALTER TABLE public.verse_channel_access_requests
        ADD CONSTRAINT verse_channel_access_requests_unique_open UNIQUE (channel_id, user_id, status);
    END IF;
  END IF;
END
$rollback$;

COMMIT;
