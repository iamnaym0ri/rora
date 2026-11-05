-- Data-preserving disable, AFTER stopping/draining the new keyed-create API.
-- Never route keyed text requests into the old unkeyed create handler.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.verse_text_post_operations IN ACCESS EXCLUSIVE MODE;
REVOKE EXECUTE ON FUNCTION public.commit_verse_text_post_v1(bigint,uuid,bigint,text,text,text,jsonb) FROM service_role;
-- Retain every post, receipt, key fence, SELECT and account-erasure DELETE.
COMMIT;
