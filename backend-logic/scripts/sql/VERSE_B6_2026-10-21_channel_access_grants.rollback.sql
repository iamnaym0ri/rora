-- Rollback of VERSE_B6_2026-10-21_channel_access_grants.sql (C6-CH-GRANT).
--
-- Removes both authority patches exactly (each must occur once, else this
-- refuses and changes nothing), so channel policy alone decides again; drops
-- the approve function; restores UNIQUE (channel_id, user_id, status) on
-- verse_channel_access_requests when the request history still fits it (if a
-- member now has two denied or two approved rows, the partial "one pending"
-- index is kept and a NOTICE says so; no row is deleted).
--
-- The grants table is DROPPED (iMac #624 SR6-07). Its rows hold account
-- identifiers (grantee, granting and revoking owner) that only the B6 API's
-- deletion manifest reaches; after an API rollback an account purge could no
-- longer clean them. They are authorization state that only the B6 API uses,
-- so the rollback restores the pre-B6 database exactly. Data lost: who was
-- granted which channel (the approved requests remain as history).
-- ORDER: roll the API back FIRST, then run this at once (the B6 API's purge
-- would fail on a missing table; a purge in the gap leaves grant rows only
-- until this drop).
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
DROP TABLE IF EXISTS public.verse_chat_channel_grants;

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
