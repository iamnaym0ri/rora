-- Media safety 05: unread, read marks and the inbox follow DELIVERY order and
-- never count a held message (contract §3.2, §3.3).
--
-- One delivery predicate everywhere:
--   delivered(m)  := m.visible_at IS NOT NULL
--                    OR (no media_admissions row for m)          -- rows older than 02 (or 03 not applied)
--   delivery_at(m) := coalesce(m.visible_at, m.created_at)
-- A held row (visible_at NULL and an admission) is never delivered. Rows held
-- by ordinary moderation stay excluded by their moderation_subject_state
-- (visibility <> visible or pending_review), the predicate
-- inbox_conversation_snapshot_v2 already used; main_thread_unread_counts_v1 now
-- uses it too, so the badge and the inbox agree.
--
-- Changed (same signatures, same grants):
--   main_thread_unread_counts_v1     delivery_at > last_read_at; held and hidden excluded
--   mark_main_thread_read            read mark = newest delivery_at among delivered rows
--   mark_dm_thread_read              same for Verse DMs / Look Into
--   inbox_conversation_snapshot_v2   sender_ids by delivery_at; read_through_id is the newest DELIVERED message
--   mutate_inbox_presentation_v2     'read' through a message uses its delivery_at; a held message cannot be read through
-- New:
--   dm_thread_unread_counts_v1(p_subaccount_id bigint, p_thread_ids uuid[])
--     -> TABLE(thread_id uuid, unread_count bigint). The SQL form of Look Into's
--     and Verse DM's unread count (today computed in JS from created_at; see report).
--
-- Unread queries are written as (visible_at > mark OR (visible_at IS NULL AND
-- created_at > mark AND no admission)) so both message indexes serve them.
--
-- Rollback: MEDIA_SAFETY_2026-10-06_05_unread_visibility.rollback.sql (restores the five functions exactly; drops the new one).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_05_unread_visibility.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE OR REPLACE FUNCTION public.main_thread_unread_counts_v1(p_user_id bigint)
 RETURNS TABLE(thread_id bigint, unread_count bigint)
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT p.thread_id, count(m.id)
  FROM public.main_message_participants p
  LEFT JOIN public.main_messages m ON m.thread_id=p.thread_id
    AND m.sender_id<>p_user_id
    -- media safety: delivery order, and a held message is not delivered
    AND (m.visible_at>p.last_read_at
      OR (m.visible_at IS NULL AND m.created_at>p.last_read_at
        AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text)))
    AND NOT EXISTS (SELECT 1 FROM public.moderation_subject_state s WHERE s.subject_type='main_dm_message' AND s.subject_id=m.id::text
      AND (s.visibility_state<>'visible' OR s.decision_state='pending_review'))
  WHERE p.user_id=p_user_id AND p.closed_at IS NULL
  GROUP BY p.thread_id
$$;

CREATE OR REPLACE FUNCTION public.mark_main_thread_read(p_thread_id bigint, p_user_id bigint)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_read_at TIMESTAMPTZ;
BEGIN
  -- The newest DELIVERY time among delivered messages (media safety): a held
  -- message is not read until it is released, and a released one is ordered
  -- by its release.
  SELECT COALESCE(MAX(COALESCE(m.visible_at, m.created_at)), NOW())
  INTO v_read_at
  FROM public.main_messages m
  WHERE m.thread_id = p_thread_id
    AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
          WHERE a.subject_type = 'main_dm_message' AND a.subject_id = m.id::text));

  UPDATE public.main_message_participants
  SET last_read_at = v_read_at
  WHERE thread_id = p_thread_id
    AND user_id = p_user_id;

  RETURN v_read_at;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mark_dm_thread_read(p_thread_id uuid, p_subaccount_id bigint)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
DECLARE
  v_read_at TIMESTAMPTZ;
BEGIN
  -- The newest DELIVERY time among delivered messages (media safety).
  SELECT COALESCE(MAX(COALESCE(m.visible_at, m.created_at)), NOW())
  INTO v_read_at
  FROM public.dm_messages m
  WHERE m.thread_id = p_thread_id
    AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
          WHERE a.subject_type = 'verse_dm_message' AND a.subject_id = m.id::text));

  UPDATE public.dm_members
  SET last_read_at = v_read_at
  WHERE thread_id = p_thread_id
    AND subaccount_id = p_subaccount_id;

  RETURN v_read_at;
END;
$function$;

CREATE OR REPLACE FUNCTION public.inbox_conversation_snapshot_v2(p_user_id bigint, p_max_event_id bigint DEFAULT NULL::bigint, p_observed_event_ids bigint[] DEFAULT NULL::bigint[])
 RETURNS jsonb
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
WITH boundary AS (
  SELECT coalesce(p_max_event_id,max(e.id),0) AS event_max
  FROM public.inbox_events e WHERE e.user_id=p_user_id
), events AS MATERIALIZED (
  SELECT e.* FROM public.inbox_events e CROSS JOIN boundary b
  WHERE e.user_id=p_user_id AND e.id<=b.event_max
    AND (p_observed_event_ids IS NULL OR e.id=ANY(p_observed_event_ids))
    AND e.status NOT IN ('archived','dismissed')
    AND NOT public.account_content_hidden_v1(p_user_id)
    AND NOT EXISTS (SELECT 1 FROM public.user_blocks x WHERE x.kind='block'
      AND ((x.user_id=p_user_id AND x.blocked_user_id=e.actor_id)
        OR (x.blocked_user_id=p_user_id AND x.user_id=e.actor_id)))
), dm_events AS MATERIALIZED (
  SELECT e.*,m.thread_id FROM events e
  JOIN public.main_messages m ON e.target_id=m.id::text AND e.actor_id=m.sender_id
  JOIN public.main_message_threads t ON t.id=m.thread_id AND t.kind IN ('dm','group')
  JOIN public.main_message_participants p ON p.thread_id=m.thread_id AND p.user_id=p_user_id
  WHERE e.event_type='direct_message_received' AND e.nav_target->>'threadId'=m.thread_id::text
    AND m.sender_id<>p_user_id AND p.closed_at IS NULL AND m.created_at>=p.joined_at
    AND NOT EXISTS (SELECT 1 FROM public.moderation_subject_state s
      WHERE s.subject_type='main_dm_message' AND s.subject_id=m.id::text
        AND (s.visibility_state<>'visible' OR s.decision_state='pending_review'))
    -- media safety: a held message is not delivered
    AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
      WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text))
), grouped AS (
  SELECT thread_id,max(id) AS event_max,count(*) AS event_count,bool_and(read_at IS NOT NULL) AS acknowledged
  FROM dm_events GROUP BY thread_id
), latest AS (
  SELECT DISTINCT ON(thread_id) thread_id,id,created_at,actor_id
  FROM dm_events ORDER BY thread_id,created_at DESC NULLS LAST,id DESC
), counts AS (SELECT * FROM public.main_thread_unread_counts_v1(p_user_id)), conversations AS (
  SELECT g.thread_id::text AS thread_id,t.kind,t.title,t.meta->>'avatarUrl' AS avatar,
    l.id::text AS activity_id,l.created_at AS activity_at,l.actor_id AS latest_sender_id,
    g.event_count,g.acknowledged,coalesce(c.unread_count,0) AS unread_count,
    (SELECT coalesce(jsonb_agg(p.user_id ORDER BY p.user_id),'[]'::jsonb)
      FROM public.main_message_participants p WHERE p.thread_id=g.thread_id AND p.user_id<>p_user_id) AS member_ids,
    (SELECT coalesce(jsonb_agg(z.sender_id ORDER BY z.sender_id),'[]'::jsonb) FROM (
      SELECT DISTINCT m.sender_id FROM public.main_messages m
      JOIN public.main_message_participants p ON p.thread_id=m.thread_id AND p.user_id=p_user_id
      WHERE m.thread_id=g.thread_id AND m.sender_id<>p_user_id
        AND (m.visible_at>p.last_read_at
          OR (m.visible_at IS NULL AND m.created_at>p.last_read_at
            AND NOT EXISTS (SELECT 1 FROM public.media_admissions a WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text)))
        AND m.created_at>=p.joined_at AND NOT public.account_content_hidden_v1(m.sender_id)
        AND NOT EXISTS (SELECT 1 FROM public.user_blocks x WHERE x.kind='block'
          AND ((x.user_id=p_user_id AND x.blocked_user_id=m.sender_id)
            OR (x.blocked_user_id=p_user_id AND x.user_id=m.sender_id)))
        AND NOT EXISTS (SELECT 1 FROM public.moderation_subject_state s
          WHERE s.subject_type='main_dm_message' AND s.subject_id=m.id::text
            AND (s.visibility_state<>'visible' OR s.decision_state='pending_review'))
    ) z) AS sender_ids,
    (SELECT m.id::text FROM public.main_messages m WHERE m.thread_id=g.thread_id
      AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
        WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text))
      ORDER BY coalesce(m.visible_at,m.created_at) DESC,m.id DESC LIMIT 1) AS read_through_id
  FROM grouped g JOIN latest l USING(thread_id) JOIN public.main_message_threads t ON t.id=g.thread_id
  LEFT JOIN counts c USING(thread_id)
)
SELECT jsonb_build_object('maxEventId',(SELECT event_max::text FROM boundary),
  'observedEventIds',coalesce((SELECT jsonb_agg(e.id::text ORDER BY e.id) FROM events e),'[]'::jsonb),
  'events',coalesce((SELECT jsonb_agg(to_jsonb(e)) FROM events e WHERE event_type<>'direct_message_received'),'[]'::jsonb),
  'conversations',coalesce((SELECT jsonb_agg(to_jsonb(c)) FROM conversations c),'[]'::jsonb))
$$;

CREATE OR REPLACE FUNCTION public.mutate_inbox_presentation_v2(p_user_id bigint, p_action text, p_event_max bigint, p_items text[], p_threads jsonb, p_observed_event_ids bigint[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $_$
DECLARE t record; through_at timestamptz; through_id bigint; cutoff timestamptz;
  changed_threads jsonb:='[]'::jsonb; changed_count bigint:=0;
BEGIN
  IF p_user_id IS NULL OR p_user_id<=0 OR p_action NOT IN ('ack','read','dismiss')
    OR p_event_max IS NULL OR p_event_max<0 OR p_observed_event_ids IS NULL OR jsonb_typeof(p_threads)<>'object' THEN
    RAISE EXCEPTION 'invalid_inbox_action';
  END IF;
  IF public.account_content_hidden_v1(p_user_id) THEN RAISE EXCEPTION 'inbox_unavailable'; END IF;
  IF p_action='read' THEN
    FOR t IN SELECT th.id FROM public.main_message_threads th
      JOIN public.main_message_participants p ON p.thread_id=th.id AND p.user_id=p_user_id
      WHERE p.closed_at IS NULL AND ('dm:'||th.id::text)=ANY(p_items)
      ORDER BY th.id FOR UPDATE OF th
    LOOP
      IF coalesce(p_threads->>t.id::text,'') !~ '^[0-9]{1,18}$' THEN CONTINUE; END IF;
      through_id:=(p_threads->>t.id::text)::bigint;
      -- media safety: read through a message's DELIVERY time; a held message
      -- cannot be read through.
      SELECT coalesce(m.visible_at,m.created_at) INTO through_at FROM public.main_messages m
       WHERE m.id=through_id AND m.thread_id=t.id
         AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
           WHERE a.subject_type='main_dm_message' AND a.subject_id=m.id::text));
      IF through_at IS NULL THEN CONTINUE; END IF;
      cutoff:=through_at;
      IF EXISTS(SELECT 1 FROM public.main_messages m WHERE m.thread_id=t.id AND coalesce(m.visible_at,m.created_at)=through_at AND m.id>through_id) THEN
        cutoff:=through_at-interval '1 microsecond';
      END IF;
      UPDATE public.main_message_participants SET last_read_at=greatest(last_read_at,cutoff)
      WHERE thread_id=t.id AND user_id=p_user_id AND closed_at IS NULL AND last_read_at<cutoff;
      IF FOUND THEN changed_threads:=changed_threads||jsonb_build_array(t.id::text); END IF;
    END LOOP;
  END IF;
  UPDATE public.inbox_events e SET
    status=CASE WHEN p_action='dismiss' THEN 'dismissed'
      WHEN e.status='unread' AND e.event_type<>'direct_message_received' THEN 'read' ELSE e.status END,
    read_at=CASE WHEN p_action='dismiss' THEN e.read_at ELSE coalesce(e.read_at,clock_timestamp()) END
  WHERE e.user_id=p_user_id AND e.id<=p_event_max AND e.id=ANY(p_observed_event_ids) AND e.status NOT IN ('archived','dismissed')
    AND (('event:'||e.id::text)=ANY(p_items) OR (
      e.event_type='direct_message_received' AND ('dm:'||(e.nav_target->>'threadId'))=ANY(p_items)
      AND EXISTS(SELECT 1 FROM public.main_message_participants p
        WHERE p.user_id=p_user_id AND p.closed_at IS NULL AND p.thread_id::text=e.nav_target->>'threadId')));
  GET DIAGNOSTICS changed_count=ROW_COUNT;
  RETURN jsonb_build_object('updated',true,'eventCount',changed_count,'changedThreads',changed_threads);
END $_$;

CREATE OR REPLACE FUNCTION public.dm_thread_unread_counts_v1(p_subaccount_id bigint, p_thread_ids uuid[] DEFAULT NULL)
 RETURNS TABLE(thread_id uuid, unread_count bigint)
 LANGUAGE sql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT d.thread_id, count(m.id)
  FROM public.dm_members d
  LEFT JOIN public.dm_messages m ON m.thread_id=d.thread_id
    AND m.sender_subaccount_id<>p_subaccount_id
    AND (d.last_read_at IS NULL OR m.visible_at>d.last_read_at
      OR (m.visible_at IS NULL AND m.created_at>d.last_read_at))
    AND (m.visible_at IS NOT NULL OR NOT EXISTS (SELECT 1 FROM public.media_admissions a
      WHERE a.subject_type='verse_dm_message' AND a.subject_id=m.id::text))
    AND NOT EXISTS (SELECT 1 FROM public.moderation_subject_state s WHERE s.subject_type='verse_dm_message' AND s.subject_id=m.id::text
      AND (s.visibility_state<>'visible' OR s.decision_state='pending_review'))
  WHERE d.subaccount_id=p_subaccount_id AND (p_thread_ids IS NULL OR d.thread_id=ANY(p_thread_ids))
  GROUP BY d.thread_id
$$;

REVOKE ALL ON FUNCTION public.dm_thread_unread_counts_v1(bigint, uuid[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dm_thread_unread_counts_v1(bigint, uuid[]) TO service_role;

COMMIT;
