-- MAIN-B5 round 2, D9 (C5-2.11.3; owner answer D4; OWNER-APPROVED 19 Oct as a
-- round-2 migration implementing the recorded answers): the media of a Verse
-- post shared to someone in a Main DM reaches that person, even when they never
-- joined the Verse. Without it a non-member sees the post's text in the DM but
-- every image and video 404s.
--
-- WHAT THIS CHANGES:
--   1. A partial expression index on main_messages for shared-content lookups
--      (live: 245 rows, 17 shared, 10 Verse posts; built in milliseconds).
--   2. A new helper, media_post_shared_with_v1(post, viewer): true only when the
--      viewer holds an OPEN seat in a thread containing a VISIBLE (released,
--      not moderated, not pending review) shared-Verse-post message for exactly
--      that post, and no block stands between the viewer and the message's
--      sender. (iMac review #423 R3: a message pending review grants nothing,
--      as the moderation read filter withholds it.)
--   3. ONE block inserted into the LIVE authorize_owned_media_v4, at the end of
--      its rora_posts loop body, after the existing audience grant:
--        IF NOT allowed AND <a signed-in viewer> AND <a Verse post> AND <the
--           tier a member could read: self-Verse public/verse_only/followers,
--           predefined public> AND media_post_shared_with_v1(post, viewer)
--        THEN allowed := true;
--      Everything checked before it still applies first: copyright, moderation
--      and pending review, Verse availability and containment, the Reader
--      archive rule, author privacy, account availability and blocks with the
--      owner. Everything else in the function is unchanged; the definition is
--      read from the catalog (pg_get_functiondef), so owner, SECURITY DEFINER,
--      search_path and grants are kept.
--
-- SAFETY: refuses (changes nothing) unless the anchor occurs exactly once; a
-- second run finds the helper call and does nothing.
-- SENSITIVITY: HIGH by kind (media authorization, AGENTS.md), bounded in
-- scope: it only ever ADDS access, only to the post's own media, only for a
-- participant of a DM the post was shared into. Owner-approved 19 Oct.
-- Rollback: MAIN_B5R2_2026-10-19_dm_shared_post_media.rollback.sql (removes the
-- block exactly, drops the helper and the index).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS main_messages_shared_content_idx
  ON public.main_messages ((meta->'sharedContent'->>'contentId'))
  WHERE meta->>'type' = 'shared_content';

CREATE OR REPLACE FUNCTION public.media_post_shared_with_v1(p_post_id bigint, p_viewer bigint)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT p_viewer IS NOT NULL AND EXISTS(
  SELECT 1 FROM main_messages mm
  JOIN main_message_participants pp ON pp.thread_id=mm.thread_id AND pp.user_id=p_viewer AND pp.closed_at IS NULL
  WHERE mm.meta->>'type'='shared_content'
    AND mm.meta->'sharedContent'->>'contentId'=p_post_id::text
    AND mm.meta->'sharedContent'->>'source'='verse'
    AND mm.visible_at IS NOT NULL
    AND NOT EXISTS(SELECT 1 FROM moderation_subject_state st WHERE st.subject_type='main_dm_message' AND st.subject_id=mm.id::text
      AND (st.visibility_state<>'visible' OR st.decision_state='pending_review'))
    AND NOT EXISTS(SELECT 1 FROM user_blocks b WHERE b.kind='block'
      AND ((b.user_id=mm.sender_id AND b.blocked_user_id=p_viewer) OR (b.user_id=p_viewer AND b.blocked_user_id=mm.sender_id))))
$function$;
REVOKE ALL ON FUNCTION public.media_post_shared_with_v1(bigint, bigint) FROM PUBLIC, anon, authenticated;

DO $migration$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  anchor constant text := '\(r\.verse_id IS NULL AND r\.visibility=''followers'' AND friend\);\s*END IF;';
  grant_block constant text := E'(r.verse_id IS NULL AND r.visibility=''followers'' AND friend);\n  END IF;\n'
    || E'  -- MAIN-B5 C5-2.11.3 (D9): a post shared to this viewer in a Main DM reads as a member would read it.\n'
    || E'  IF NOT allowed AND p_viewer IS NOT NULL AND r.verse_id IS NOT NULL AND r.verse_status=''active''\n'
    || E'     AND ((r.resolved_predefined AND r.visibility=''public'') OR (NOT r.resolved_predefined AND r.visibility IN (''public'',''verse_only'',''followers'')))\n'
    || E'     AND media_post_shared_with_v1(r.id, p_viewer) THEN\n'
    || E'   allowed:=true;\n'
    || E'  END IF;';
  hits int;
BEGIN
  IF position('media_post_shared_with_v1' IN def) > 0 THEN
    RAISE NOTICE 'D9 already applied; nothing changed';
    RETURN;
  END IF;
  SELECT count(*) INTO hits FROM regexp_matches(def, anchor, 'g');
  IF hits <> 1 THEN
    RAISE EXCEPTION 'D9 refused: the anchor occurs % times in authorize_owned_media_v4 (expected 1); the live function drifted', hits;
  END IF;
  EXECUTE regexp_replace(def, anchor, replace(grant_block, '\', '\\'));
END
$migration$;

COMMIT;
