-- Release 2.2.19k (owner brief S1), migration 60: one engagement read for every surface (forward).
--
-- Owner, 19 Nov 2026: a work shows the same numbers in the Joined feed, inside its Verse (Showcase and Reader) and on
-- a DM shared-post card. Today those read different sources: the feed and DM cards read the cached columns on
-- rora_posts (like_count can drift: two like writers, one best-effort), while /content/counts counts rows for the
-- reader. post_engagement_v1 is the single read the API now uses everywhere:
--   like_count     rows in rora_post_likes (one per person), by accounts the reader may see (the same rule as
--                  post_counts_for_reader_v1: contact_allowed_v1 and not account_content_hidden_v1)
--   liked_by_me    the reader's own like row
--   comment_count  visible top-level comments, the same rule as post_counts_for_reader_v1
--   share_count    rora_posts.share_count (each DM share and each external link share adds one)
--   view_count     rora_posts.view_count (record_post_view: once per person per post)
--   save_count     people who saved the work as a Reader work (saved_content content_type 'reader_work')
--   saved_by_me    the reader's own Reader save
-- A NULL reader is the signed-out public wall: no contact rule, hidden accounts still excluded, no "by me".
-- A post the reader may not count (held, lifecycle-hidden, author not contactable) returns no row, exactly as
-- post_counts_for_reader_v1. Up to 50 ids per call. No table, column, index, trigger or data change.
-- Execute: service_role only. Verify: …_60_post_engagement.verify.sql. Rollback: …_60_post_engagement.rollback.sql.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $m60$ BEGIN
  IF to_regprocedure('public.post_engagement_v1(bigint,bigint[])') IS NOT NULL THEN RAISE EXCEPTION 'm60_precondition: post_engagement_v1 exists'; END IF;
  IF to_regprocedure('public.post_counts_for_reader_v1(bigint,bigint[])') IS NULL THEN RAISE EXCEPTION 'm60_precondition: migration 36 is missing'; END IF;
  IF to_regprocedure('public.contact_allowed_v1(bigint,bigint)') IS NULL OR to_regprocedure('public.account_content_hidden_v1(bigint)') IS NULL THEN
    RAISE EXCEPTION 'm60_precondition: the contact/hidden rules are missing';
  END IF;
END $m60$;

CREATE FUNCTION public.post_engagement_v1(p_viewer bigint, p_ids bigint[])
RETURNS TABLE(post_id bigint, like_count bigint, liked_by_me boolean, comment_count bigint, share_count bigint,
              view_count bigint, save_count bigint, saved_by_me boolean)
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
     WHERE c.post_id=p.id AND c.parent_comment_id IS NULL
     AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,c.user_id))
     AND NOT public.account_content_hidden_v1(c.user_id)
     AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state cm
       WHERE cm.subject_type='comment' AND cm.subject_id=c.id::text
         AND (cm.visibility_state IS DISTINCT FROM 'visible' OR cm.decision_state='pending_review'))),
   greatest(coalesce(p.share_count,0),0)::bigint,
   greatest(coalesce(p.view_count,0),0)::bigint,
   (SELECT count(*) FROM public.saved_content s WHERE s.content_type='reader_work' AND s.content_id=p.id::text
     AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,s.user_id))
     AND NOT public.account_content_hidden_v1(s.user_id)),
   (p_viewer IS NOT NULL AND EXISTS(SELECT 1 FROM public.saved_content s
     WHERE s.user_id=p_viewer AND s.content_type='reader_work' AND s.content_id=p.id::text))
 FROM public.rora_posts p
 WHERE p.id=ANY(p_ids)
   AND (p_viewer IS NULL OR public.contact_allowed_v1(p_viewer,p.user_id))
   AND NOT EXISTS(SELECT 1 FROM public.lifecycle_hidden_subjects('post',
     ARRAY(SELECT i::text FROM unnest(p_ids) i)) h WHERE h.subject_id=p.id::text)
   AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state pm
     WHERE pm.subject_type='post' AND pm.subject_id=p.id::text
       AND (pm.visibility_state IS DISTINCT FROM 'visible' OR pm.decision_state='pending_review'));
END $function$;
COMMENT ON FUNCTION public.post_engagement_v1(bigint,bigint[]) IS
 'Release 2.2.19k migration 60: one engagement read (stars/likes, comments, shares, views, Reader saves) for every surface';
REVOKE ALL ON FUNCTION public.post_engagement_v1(bigint,bigint[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.post_engagement_v1(bigint,bigint[]) TO service_role;
COMMIT;
