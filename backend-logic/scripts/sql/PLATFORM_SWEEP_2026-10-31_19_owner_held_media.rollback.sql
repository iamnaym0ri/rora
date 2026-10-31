-- Rollback of PLATFORM-SWEEP 19 (CS-6 G1, owner media while an admission is open).
-- Restores authorize_owned_media_v4 to the live definition read on 31 Oct (md5 d341e136…) by removing exactly
-- the five inserted guards, then drops get_channel_hub_attachment_access_target_v2 and media_owner_held_view_v1.
-- Refuses (changes nothing) when the patched function drifted. No data was written by 19, so nothing is lost;
-- the API falls back to get_channel_hub_attachment_access_target when v2 is absent (owner media while held is
-- then refused again, as before 19).
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  live_md5 constant text := 'd341e136f25e4cf7fc12a52b1e22e73d';
  anchors constant text[] := ARRAY[
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''post'' AND subject_id=r.id::text AND (visibility_state<>''visible'' OR decision_state=''pending_review''))',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''main_dm_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''verse_dm_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')',
    'EXISTS(SELECT 1 FROM moderation_subject_state WHERE subject_type=''verse_chat_message'' AND subject_id=r.id::text AND visibility_state<>''visible'')'];
  kinds constant text[] := ARRAY['post','main_dm_message','verse_dm_message','verse_chat_message'];
  restored text := def;
  inserted text;
BEGIN
  IF position('media_owner_held_view_v1' IN def) = 0 THEN
    RAISE NOTICE 'PS-SWEEP 19 is not applied to authorize_owned_media_v4; nothing to restore';
  ELSE
    FOR i IN 1 .. array_length(anchors, 1) LOOP
      inserted := '(' || anchors[i]
        || ' AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1(''' || kinds[i] || ''',r.id::text),false) /* PS-SWEEP 19 CS-6 G1 */)';
      restored := replace(restored, inserted, anchors[i]);
    END LOOP;
    IF md5(restored) IS DISTINCT FROM live_md5 THEN
      RAISE EXCEPTION 'PS-SWEEP 19 rollback refused: the restored definition md5 is % (expected %); the function drifted after 19', md5(restored), live_md5;
    END IF;
    EXECUTE restored;
  END IF;
END
$rollback$;

DROP FUNCTION IF EXISTS public.get_channel_hub_attachment_access_target_v2(uuid, uuid, bigint);
DROP FUNCTION IF EXISTS public.media_owner_held_view_v1(text, text);

COMMIT;
