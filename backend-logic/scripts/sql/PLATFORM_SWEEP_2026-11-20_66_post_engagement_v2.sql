-- Release 2.2.19n (owner brief S6 and S7, N2 and N3), migration 66: the engagement read, version 2 (forward).
-- Pre-approved by the owner ("I pre approve everything", brief 2.2.19n).
--
-- post_engagement_v2 is migration 60's post_engagement_v1 with two changes; v1 stays for the 2.2.19m API (rollback):
--   comment_count  every visible comment, replies included (owner: "they reflect the actual posts stats in its own
--                  verse truthfully not two different values"; the Reader runtime counted replies, the feed did not).
--                  A comment counts when the reader may see it (the v1 rules: contact_allowed_v1, not
--                  account_content_hidden_v1, not held or pending review); a reply also needs the comment it answers
--                  to pass the same rules.
--   viewed_by_me   the reader's own rora_post_views row (record_post_view: once per person per post), so the client
--                  adds +1 at once only for a first view (owner: "make it increase instantanously like how likes
--                  function").
-- The other columns are v1's exactly. Up to 50 ids per call. No table, column, index, trigger or data change.
-- Execute: service_role only. Verify: …_66_post_engagement_v2.verify.sql. Rollback: …_66_post_engagement_v2.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m66$ BEGIN
  IF to_regprocedure('public.post_engagement_v2(bigint,bigint[])') IS NOT NULL THEN RAISE EXCEPTION 'm66_precondition: post_engagement_v2 exists'; END IF;
  IF to_regprocedure('public.post_engagement_v1(bigint,bigint[])') IS NULL THEN RAISE EXCEPTION 'm66_precondition: migration 60 is missing'; END IF;
  IF to_regclass('public.rora_post_views') IS NULL THEN RAISE EXCEPTION 'm66_precondition: rora_post_views is missing'; END IF;
END $m66$;

CREATE FUNCTION public.post_engagement_v2(p_viewer bigint, p_ids bigint[])
RETURNS TABLE(post_id bigint, like_count bigint, liked_by_me boolean, comment_count bigint, share_count bigint,
              view_count bigint, save_count bigint, saved_by_me boolean, viewed_by_me boolean)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public
SET statement_timeout = '3s'
AS $function$
BEGIN
 IF (p_viewer IS NOT NULL AND (p_viewer<=0 OR p_viewer>9007199254740991))
 OR coalesce(cardinality(p_ids),0) NOT BETWEEN 1 AND 50
 OR array_ndims(p_ids) IS DISTINCT FROM 1
 OR EXISTS(SELECT 1 FROM unnest(p_ids) i WHERE i IS NULL OR i<=0 OR i>9007199254740991)
 OR (SELECT count(DISTINCT i) FROM unnest(p_ids) i)<>cardinality(p_ids) THEN
  RAISE EXCEPTION 'invalid_post_engagement_request' USING ERRCODE='22023';
 END IF;
 IF p_viewer IS NOT NULL AND public.account_content_hidden_v1(p_viewer) THEN RETURN; END IF;
 RETURN QUERY
 SELECT p.id,
   (SELECT count(*) FROM public.rora_post_likes l WHERE l.post_id=p.id
     AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,l.user_id))
     AND NOT public.account_content_hidden_v1(l.user_id)),
   (p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM public.rora_post_likes l WHERE l.post_id=p.id AND l.user_id=p_viewer)),
   (SELECT count(*) FROM public.rora_comments c
     LEFT JOIN public.rora_comments pc ON pc.id=c.parent_comment_id
     WHERE c.post_id=p.id
     AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,c.user_id))
     AND NOT public.account_content_hidden_v1(c.user_id)
     AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state cm
       WHERE cm.subject_type='comment' AND cm.subject_id=c.id::text
         AND (cm.visibility_state IS DISTINCT FROM 'visible' OR cm.decision_state='pending_review'))
     -- 2.2.19n S7.2: replies count too, while the comment they answer is itself shown.
     AND (c.parent_comment_id IS NULL OR (pc.id IS NOT NULL
       AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,pc.user_id))
       AND NOT public.account_content_hidden_v1(pc.user_id)
       AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state pcm
         WHERE pcm.subject_type='comment' AND pcm.subject_id=pc.id::text
           AND (pcm.visibility_state IS DISTINCT FROM 'visible' OR pcm.decision_state='pending_review'))))),
   greatest(coalesce(p.share_count,0),0)::bigint,
   greatest(coalesce(p.view_count,0),0)::bigint,
   (SELECT count(*) FROM public.saved_content s WHERE s.content_type='reader_work' AND s.content_id=p.id::text
     AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,s.user_id))
     AND NOT public.account_content_hidden_v1(s.user_id)),
   (p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM public.saved_content s
     WHERE s.user_id=p_viewer AND s.content_type='reader_work' AND s.content_id=p.id::text)),
   -- 2.2.19n S6: the reader's own view (record_post_view keeps one row per person per post).
   (p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM public.rora_post_views v WHERE v.post_id=p.id AND v.user_id=p_viewer))
 FROM public.rora_posts p
 WHERE p.id=ANY(p_ids)
   AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,p.user_id))
   AND NOT EXISTS(SELECT 1 FROM public.lifecycle_hidden_subjects('post',
     ARRAY(SELECT i::text FROM unnest(p_ids) i)) h WHERE h.subject_id=p.id::text)
   AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state pm
     WHERE pm.subject_type='post' AND pm.subject_id=p.id::text
       AND (pm.visibility_state IS DISTINCT FROM 'visible' OR pm.decision_state='pending_review'));
END $function$;
COMMENT ON FUNCTION public.post_engagement_v2(bigint,bigint[]) IS
 'Release 2.2.19n migration 66: the engagement read v2 (comments include visible replies; viewed_by_me)';
REVOKE ALL ON FUNCTION public.post_engagement_v2(bigint,bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_engagement_v2(bigint,bigint[]) TO service_role;
COMMIT;
