-- PROPOSAL ONLY. NOT APPLIED. Requires separate exact-source production approval.
-- No new table, historical rewrite, index rebuild or change to existing RPCs.
-- Apply transactionally before the matching API; the API fails closed if absent.
BEGIN;
SET LOCAL lock_timeout TO '5s';
SET LOCAL statement_timeout TO '30s';

CREATE OR REPLACE FUNCTION public.feed_share_recipients_v1(
  p_user bigint, p_query text DEFAULT '', p_limit integer DEFAULT 21,
  p_as_of timestamptz DEFAULT now(), p_after_count bigint DEFAULT NULL,
  p_after_username text DEFAULT NULL, p_after_id bigint DEFAULT NULL
) RETURNS TABLE(user_id bigint, username text, share_count bigint, sort_count bigint, sort_username text)
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path TO pg_catalog, public
AS $function$
 WITH eligible AS (
   SELECT r.id::bigint AS user_id, r.username::text AS username
   FROM public.friends f JOIN public.rora r ON r.id=f.friend_id
   WHERE f.user_id=p_user AND f.friend_id<>p_user
     AND EXISTS(SELECT 1 FROM public.friends back WHERE back.user_id=f.friend_id AND back.friend_id=p_user)
     AND NOT public.account_content_hidden_v1(p_user)
     AND NOT public.account_content_hidden_v1(r.id)
     AND NOT EXISTS(SELECT 1 FROM public.user_blocks b WHERE b.kind='block'
       AND ((b.user_id=p_user AND b.blocked_user_id=r.id) OR (b.user_id=r.id AND b.blocked_user_id=p_user)))
     AND coalesce((SELECT s.settings#>>'{privacy,directMessagePolicy}' FROM public.rora_main_settings s WHERE s.user_id=r.id),'friends')
       NOT IN ('none','no_one')
     -- strpos treats % and _ literally. Matching is case-insensitive over the
     -- entire eligible set before ranking/limit, not a fetched friend page.
     AND strpos(lower(r.username),lower(coalesce(p_query,'')))>0
 ), counts AS (
   SELECT p.user_id, count(DISTINCT m.id)::bigint AS n
   FROM public.main_messages m
   JOIN public.main_message_threads t ON t.id=m.thread_id AND t.kind='dm'
   JOIN public.main_message_participants p ON p.thread_id=m.thread_id AND p.user_id<>p_user
   JOIN eligible e ON e.user_id=p.user_id
   WHERE m.sender_id=p_user AND m.meta->>'type'='shared_content'
     AND m.created_at<=p_as_of
     AND (m.visible_at<=p_as_of OR (m.visible_at IS NULL AND NOT EXISTS(
       SELECT 1 FROM public.media_admissions a WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text)))
     AND NOT EXISTS(SELECT 1 FROM public.moderation_subject_state s
       WHERE s.subject_type='main_dm_message' AND s.subject_id=m.id::text
         AND (s.visibility_state<>'visible' OR s.decision_state='pending_review'))
   GROUP BY p.user_id
 ), ranked AS (
   SELECT e.user_id,e.username,coalesce(c.n,0)::bigint AS share_count,
     CASE WHEN coalesce(p_query,'')='' THEN coalesce(c.n,0) ELSE 0 END::bigint AS sort_count,
     lower(e.username) COLLATE "C" AS sort_username
   FROM eligible e LEFT JOIN counts c USING(user_id)
 )
 SELECT r.user_id,r.username,r.share_count,r.sort_count,r.sort_username FROM ranked r
 WHERE p_after_id IS NULL OR r.sort_count<p_after_count
   OR (r.sort_count=p_after_count AND (r.sort_username COLLATE "C",r.user_id)>(p_after_username COLLATE "C",p_after_id))
 ORDER BY r.sort_count DESC,r.sort_username COLLATE "C",r.user_id
 LIMIT greatest(1,least(coalesce(p_limit,21),51))
$function$;
REVOKE ALL ON FUNCTION public.feed_share_recipients_v1(bigint,text,integer,timestamptz,bigint,text,bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.feed_share_recipients_v1(bigint,text,integer,timestamptz,bigint,text,bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.guard_feed_share_friend_v1()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO pg_catalog, public
AS $function$
DECLARE peer bigint; seats integer; edge record; edges integer:=0;
BEGIN
 IF NEW.meta->>'type' IS DISTINCT FROM 'shared_content' OR NOT(NEW.meta ? 'feedShare') THEN RETURN NEW; END IF;
 -- Existing group/forward/invite behavior remains separate. This guard only
 -- closes the friend-only authority of a direct shared-content delivery.
 IF NOT EXISTS(SELECT 1 FROM public.main_message_threads WHERE id=NEW.thread_id AND kind='dm') THEN
   RAISE EXCEPTION 'share_recipient_not_friend' USING ERRCODE='42501';
 END IF;
 SELECT count(*),min(user_id) FILTER(WHERE user_id<>NEW.sender_id) INTO seats,peer
   FROM public.main_message_participants WHERE thread_id=NEW.thread_id;
 IF seats<>2 OR peer IS NULL OR NEW.meta#>>'{feedShare,recipientUserId}' IS DISTINCT FROM peer::text
   OR NOT EXISTS(SELECT 1 FROM public.main_message_participants
   WHERE thread_id=NEW.thread_id AND user_id=NEW.sender_id) THEN
   RAISE EXCEPTION 'share_recipient_not_friend' USING ERRCODE='42501';
 END IF;
 -- DELETE takes a conflicting row lock. If removal wins, this sees fewer
 -- than two edges and refuses; if insertion wins, removal waits for commit.
 -- Existing remove_friend deletes both edges transactionally. Its opposite
 -- row order can cause a deadlock; PostgreSQL aborts one transaction (40P01),
 -- which is retryable with the SAME operation, never an authority bypass.
 FOR edge IN SELECT f.id FROM public.friends f
   WHERE (f.user_id=NEW.sender_id AND f.friend_id=peer) OR (f.user_id=peer AND f.friend_id=NEW.sender_id)
   ORDER BY f.user_id,f.friend_id FOR KEY SHARE LOOP edges:=edges+1; END LOOP;
 IF edges<>2 THEN RAISE EXCEPTION 'share_recipient_not_friend' USING ERRCODE='42501'; END IF;
 IF public.account_content_hidden_v1(peer) OR EXISTS(SELECT 1 FROM public.rora_main_settings s
   WHERE s.user_id=peer AND s.settings#>>'{privacy,directMessagePolicy}' IN ('none','no_one')) THEN
   RAISE EXCEPTION 'share_recipient_unavailable' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END
$function$;
REVOKE ALL ON FUNCTION public.guard_feed_share_friend_v1() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS guard_feed_share_friend ON public.main_messages;
CREATE TRIGGER guard_feed_share_friend BEFORE INSERT ON public.main_messages
 FOR EACH ROW EXECUTE FUNCTION public.guard_feed_share_friend_v1();

NOTIFY pgrst,'reload schema';
COMMIT;
