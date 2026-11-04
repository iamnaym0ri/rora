-- W-04: bounded aggregate read after the API's existing Main/Verse reader gate.
-- Additive, no data rewrite, table/grant/RLS change or backfill. Service role only.
-- The API rechecks audience/recipe/persona/age authority after this read as well.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $guard$
BEGIN
 IF to_regprocedure('public.post_counts_for_reader_v1(bigint,bigint[])') IS NOT NULL
 AND obj_description(to_regprocedure('public.post_counts_for_reader_v1(bigint,bigint[])'),'pg_proc')
     IS DISTINCT FROM 'PLATFORM-SWEEP migration36: API-authorized post count aggregate' THEN
  RAISE EXCEPTION 'unexpected_post_counts_function';
 END IF;
END $guard$;

CREATE OR REPLACE FUNCTION public.post_counts_for_reader_v1(p_viewer bigint, p_ids bigint[])
RETURNS TABLE(post_id bigint, like_count bigint, comment_count bigint, share_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
SET statement_timeout = '3s'
AS $function$
BEGIN
 IF p_viewer IS NULL OR p_viewer<=0 OR p_viewer>9007199254740991
 OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 50
 OR array_ndims(p_ids) IS DISTINCT FROM 1
 OR EXISTS(SELECT 1 FROM unnest(p_ids) i WHERE i IS NULL OR i<=0 OR i>9007199254740991)
 OR (SELECT count(DISTINCT i) FROM unnest(p_ids) i)<>cardinality(p_ids) THEN
  RAISE EXCEPTION 'invalid_post_counts_request' USING ERRCODE='22023';
 END IF;
 IF public.account_content_hidden_v1(p_viewer) THEN RETURN; END IF;
 RETURN QUERY
 SELECT p.id,
   (SELECT count(*) FROM public.rora_post_likes l WHERE l.post_id=p.id
     AND public.contact_allowed_v1(p_viewer,l.user_id)
     AND NOT public.account_content_hidden_v1(l.user_id)),
   (SELECT count(*) FROM public.rora_comments c
     WHERE c.post_id=p.id AND c.parent_comment_id IS NULL
     AND public.contact_allowed_v1(p_viewer,c.user_id)
     AND NOT public.account_content_hidden_v1(c.user_id)
     AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state cm
       WHERE cm.subject_type='comment' AND cm.subject_id=c.id::text
         AND (cm.visibility_state IS DISTINCT FROM 'visible' OR cm.decision_state='pending_review'))),
   greatest(coalesce(p.share_count,0),0)::bigint
 FROM public.rora_posts p
 WHERE p.id=ANY(p_ids)
   AND public.contact_allowed_v1(p_viewer,p.user_id)
   AND NOT EXISTS(SELECT 1 FROM public.lifecycle_hidden_subjects('post',
     ARRAY(SELECT i::text FROM unnest(p_ids) i)) h WHERE h.subject_id=p.id::text)
   AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state pm
     WHERE pm.subject_type='post' AND pm.subject_id=p.id::text
       AND (pm.visibility_state IS DISTINCT FROM 'visible' OR pm.decision_state='pending_review'));
END $function$;
COMMENT ON FUNCTION public.post_counts_for_reader_v1(bigint,bigint[]) IS
 'PLATFORM-SWEEP migration36: API-authorized post count aggregate';
REVOKE ALL ON FUNCTION public.post_counts_for_reader_v1(bigint,bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_counts_for_reader_v1(bigint,bigint[]) TO service_role;
COMMIT;
