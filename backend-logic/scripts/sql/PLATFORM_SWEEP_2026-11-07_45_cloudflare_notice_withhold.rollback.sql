-- Rollback of migration 45: drop the notice functions. DATA-PRESERVING: every withhold the intake made stays in force
-- (the byte paths keep refusing those objects) and every event stays; only the operator releases a withhold
-- (release_media_withhold_v1). The intake table is dropped only when it is EMPTY (locked first, so no concurrent
-- intake can slip in between the check and the drop); a table holding intakes is kept, inert without its functions.
-- Without the functions the portal action answers unavailable; nothing is unwithheld.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.begin_cloudflare_notice_v1(text,text,text,integer);
DROP FUNCTION IF EXISTS public.advance_cloudflare_notice_v1(uuid,uuid,text,uuid,text,text,text,integer);
DROP FUNCTION IF EXISTS public.known_content_attempt_recorded_v1(uuid);
DROP FUNCTION IF EXISTS public.withhold_media_object_v1(text,text,text,text);
DO $$ BEGIN
  IF to_regclass('public.cloudflare_notice_intakes') IS NOT NULL THEN
    LOCK TABLE public.cloudflare_notice_intakes IN ACCESS EXCLUSIVE MODE;
    IF EXISTS (SELECT 1 FROM public.cloudflare_notice_intakes) THEN
      RAISE NOTICE 'cloudflare_notice_intakes kept: it holds intakes';
    ELSE
      DROP TABLE public.cloudflare_notice_intakes;
    END IF;
  END IF;
END $$;
COMMIT;
