-- PLATFORM-SWEEP 19 (CS-6 item 2 gap G1, PS-SAFE-API-912, P2; contract cs6-send-2026-10-31.2): the sender or
-- author opens their OWN media while its automated check is still open, as they would any of their own media
-- (owner decision 31 Oct: "the sender's media behaves like text"; "posts: the author sees it at once").
--
-- THE GAP. An open admission hides its subject (moderation_subject_state soft_hidden, or quarantined once the
-- worker holds it for a person; decision pending_review), and the byte authorities then refuse EVERY viewer,
-- the owner included:
--   * authorize_owned_media_v4: the post branch (visibility <> visible OR pending_review), and the Main DM,
--     Verse DM and both Verse chat branches (visibility <> visible) RETURN nothing;
--   * get_channel_hub_attachment_access_target: no row while the message's admission is checking,
--     awaiting_review or refused.
-- So a sender's own held attachment answered 404 to its sender.
--
-- WHAT THIS CHANGES (only ever for p_viewer = the object's owner; every other viewer is exactly as before):
--   1. media_owner_held_view_v1(subject_type, subject_id): true only when the subject's ONLY hiding reason is an
--      open automated check (or a person's hold of it), proven from the database's own rows:
--        - messages (main_dm_message, verse_dm_message, verse_chat_message): the state is soft_hidden or
--          quarantined with pending_review; its current admission (metadata.admission.admissionId) is
--          checking or awaiting_review; no admission of the subject is refused; the admission is not
--          restricted (media_safety_admission_restricted_v1: no child-safety code on the subject or the
--          admission, no open child-safety case, no specialist match or suspicion); and every reason code on
--          the state is one the admission itself produced (its hold reason, its assessment's suitability
--          codes, a person's hold codes, or the operational hold codes). A state another writer changed (a
--          text decision, a report action) therefore fails it.
--        - posts: the publication gate's machine hold (soft_hidden + pending_review, no person's action, not
--          cleared), held for an automated media reason (metadata.publicationGate.holdReason uncertain_result,
--          provider_unavailable or unsupported_format), not restricted, and reason codes only operational.
--          A post the worker or a person holds for review (quarantined) keeps today's author view (the
--          under-review notice; media not served).
--        - anything else, removed, refused, actioned, or a missing row: false. Every comparison is
--          NULL-safe: the function answers coalesce(..., false).
--   2. authorize_owned_media_v4, patched in place: each of the five moderation RETURN guards becomes
--        (<the live guard> AND NOT coalesce(p_viewer = o.owner_user_id AND media_owner_held_view_v1(...), false))
--      so the owner continues to the branch's existing audience rule (the sender is a participant or member,
--      the author is the post's owner). Everything checked before it still applies: account availability,
--      erasure and fences, copyright, blocks, Verse availability and containment. The definition is read
--      from the catalog, its md5 must equal the live definition read on 31 Oct (d341e136…), and each anchor
--      must occur exactly as expected (post 1, Main DM 1, Verse DM 1, Verse chat 2); anything else refuses and
--      changes nothing. Owner, SECURITY DEFINER, search_path and grants are kept (CREATE OR REPLACE).
--   3. get_channel_hub_attachment_access_target_v2(message, attachment, viewer): the live v1 body, plus an
--      owner_held column, returning the row to the message's sender (the send receipt's actor) while the
--      admission is open and media_owner_held_view_v1 holds ('failed', from migration 20, is never served). v1 is
--      unchanged; the API calls v2 and falls back
--      to v1 when v2 is absent (verseArch/channelHub/attachments/attachmentModel.js), so the backend tolerates
--      this migration being absent (owner media then stays refused, as today).
--   Owner bytes while held are served PRIVATE (resolveMediaDelivery: the anonymous check refuses first, so the
--   answer is never public or shared-cacheable).
--
-- AFFECTED RECORDS: none (functions only). Live 31 Oct (counts, read-only): 3 open admissions (awaiting_review,
-- verse_resource: slot subjects, which have no state row and are not served by these branches), 1 post at
-- soft_hidden + pending_review with a gate marker, 13 posts and 1 Main DM message quarantined + pending_review
-- without an admission or gate marker (unchanged by this: they fail the helper).
-- LOCKS: CREATE OR REPLACE FUNCTION on three functions (brief catalog locks); no table lock, no backfill.
-- SENSITIVITY: SENSITIVE by kind (media byte authorization, AGENTS.md), bounded: it only ever ADDS access, only
-- for the object's owner, only to bytes they uploaded, only while an automated check (or a person's hold) is
-- open. Pre-approved (owner A3). Child-safety-restricted subjects stay refused to the owner too.
-- COMPATIBILITY: the API contract is unchanged (the bytes route answers 200 instead of 404 to the owner).
-- VERIFY (live, after apply): md5 of authorize_owned_media_v4 equals the patched md5 the proof prints; the
-- helper and v2 exist, SECURITY DEFINER, EXECUTE for service_role only; D-066: service_role calls v2 and the
-- helper (backend-logic/tests/cs6OwnerHeldMedia.pgproof.mjs does both on a disposable database).
-- ROLLBACK: PLATFORM_SWEEP_2026-10-31_19_owner_held_media.rollback.sql (restores the live md5 exactly, then
-- drops v2 and the helper). No data is written, so nothing is lost.
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.media_owner_held_view_v1(p_subject_type text, p_subject_id text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT coalesce((
    SELECT CASE
      WHEN st.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
            st.visibility_state IN ('soft_hidden','quarantined')
        AND st.decision_state = 'pending_review'
        AND a.state IN ('checking','awaiting_review')
        AND NOT public.media_safety_admission_restricted_v1(a.id)
        AND NOT EXISTS (SELECT 1 FROM public.media_admissions x
                         WHERE x.subject_type = st.subject_type AND x.subject_id = st.subject_id AND x.state = 'refused')
        AND jsonb_typeof(coalesce(st.reason_codes, '[]'::jsonb)) = 'array'
        AND coalesce(st.reason_codes, '[]'::jsonb) <@ (
              '["awaiting_human_review","screening_unavailable","required_capability_unavailable","coverage_incomplete",
                "unsupported_media_class","external_media_unverified","held_by_reviewer"]'::jsonb
              || CASE WHEN a.hold_reason IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(a.hold_reason) END
              || CASE WHEN jsonb_typeof(a.assessment -> 'suitability' -> 'reasonCodes') = 'array'
                      THEN a.assessment -> 'suitability' -> 'reasonCodes' ELSE '[]'::jsonb END
              || CASE WHEN jsonb_typeof(a.human_decision -> 'reasonCodes') = 'array'
                       AND a.human_decision ->> 'decision' = 'hold' AND a.human_decision ->> 'revision' = a.revision
                      THEN a.human_decision -> 'reasonCodes' ELSE '[]'::jsonb END)
      WHEN st.subject_type = 'post' THEN
            st.visibility_state = 'soft_hidden'
        AND st.decision_state = 'pending_review'
        AND st.actioned_by IS NULL
        AND NOT (coalesce(st.metadata, '{}'::jsonb) ? 'humanClearedAt')
        AND st.metadata -> 'publicationGate' ->> 'holdReason' IN ('uncertain_result','provider_unavailable','unsupported_format')
        AND NOT public.media_safety_restricted_subject_v1('post', st.subject_id)
        AND jsonb_typeof(coalesce(st.reason_codes, '[]'::jsonb)) = 'array'
        AND coalesce(st.reason_codes, '[]'::jsonb) <@ '["screening_unavailable","required_capability_unavailable",
              "coverage_incomplete","unsupported_media_class","external_media_unverified"]'::jsonb
      ELSE false END
    FROM public.moderation_subject_state st
    LEFT JOIN public.media_admissions a
      ON a.subject_type = st.subject_type AND a.subject_id = st.subject_id
     AND a.id::text = st.metadata -> 'admission' ->> 'admissionId'
    WHERE st.subject_type = p_subject_type AND st.subject_id = p_subject_id), false)
$function$;
REVOKE ALL ON FUNCTION public.media_owner_held_view_v1(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_owner_held_view_v1(text, text) TO service_role;

DO $migration$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  live_md5 constant text := 'd341e136f25e4cf7fc12a52b1e22e73d';
  anchors constant text[] := ARRAY[
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''post'' AND subject_id=r.id::text AND (visibility_state<>''visible'' OR decision_state=''pending_review''))',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''main_dm_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''verse_dm_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''verse_chat_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')'];
  kinds constant text[] := ARRAY['post','main_dm_message','verse_dm_message','verse_chat_message'];
  expected constant int[] := ARRAY[1,1,1,2];
  patched text := def;
  hits int;
BEGIN
  IF position('media_owner_held_view_v1' IN def) > 0 THEN
    RAISE NOTICE 'PS-SWEEP 19 (CS-6 G1) already applied to authorize_owned_media_v4; nothing changed';
    RETURN;
  END IF;
  IF md5(def) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 19 refused: authorize_owned_media_v4 md5 is % (expected %); the live function drifted', md5(def), live_md5;
  END IF;
  FOR i IN 1 .. array_length(anchors, 1) LOOP
    hits := (length(patched) - length(replace(patched, anchors[i], ''))) / length(anchors[i]);
    IF hits IS DISTINCT FROM expected[i] THEN
      RAISE EXCEPTION 'PS-SWEEP 19 refused: the % anchor occurs % times (expected %)', kinds[i], hits, expected[i];
    END IF;
    patched := replace(patched, anchors[i], '(' || anchors[i]
      || ' AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1(''' || kinds[i] || ''',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */)');
  END LOOP;
  EXECUTE patched;
END
$migration$;

CREATE OR REPLACE FUNCTION public.get_channel_hub_attachment_access_target_v2(p_message_id uuid, p_attachment_id uuid, p_viewer bigint)
 RETURNS TABLE(message_id uuid, attachment_id uuid, verse_id bigint, room_id bigint, channel_id bigint, actor_user_id bigint, sender_subaccount_id bigint, content text, message_created_at timestamp with time zone, storage_bucket text, storage_object_key text, content_enc text, owner_held boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $function$
  SELECT m.id,a.id,r.verse_id,m.room_id,m.channel_id,r.actor_user_id,m.sender_subaccount_id,
         m.content,m.created_at,s.storage_bucket,s.storage_object_key,m.content_enc,
         EXISTS (SELECT 1 FROM public.media_admissions ma WHERE ma.subject_type='verse_chat_message'
           AND ma.subject_id=m.id::text AND ma.state IN ('checking','awaiting_review'))
    FROM public.channel_hub_message_attachments a
    JOIN public.channel_hub_attachment_stages s ON s.id=a.stage_id
    JOIN public.verse_chat_messages m ON m.id=a.message_id
    JOIN public.channel_hub_send_receipts r ON r.message_id=m.id
   WHERE m.id=p_message_id AND a.id=p_attachment_id AND s.status='committed'
     AND s.committed_message_id=m.id AND (r.attachment_stage_id=s.id OR s.id = ANY(coalesce(r.attachment_stage_ids, '{}'::uuid[])))
     -- media safety: no bytes for a message whose admission is not released, except to its sender while
     -- the only hiding reason is the open check (PS-SWEEP 19, CS-6 G1)
     AND NOT EXISTS (SELECT 1 FROM public.media_admissions ma WHERE ma.subject_type='verse_chat_message'
       AND ma.subject_id=m.id::text AND ma.state IN ('checking','awaiting_review','refused','failed')
       AND NOT coalesce(ma.state IN ('checking','awaiting_review') AND p_viewer = r.actor_user_id
                        AND public.media_owner_held_view_v1('verse_chat_message', m.id::text), false))
$function$;
REVOKE ALL ON FUNCTION public.get_channel_hub_attachment_access_target_v2(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_channel_hub_attachment_access_target_v2(uuid, uuid, bigint) TO service_role;

COMMIT;
