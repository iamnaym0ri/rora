-- PLATFORM-SWEEP 30 rollback (release 2.2.4; PS-FUNC-IOS-732 room-only): restore authorize_owned_media_v4 to the live
-- definition read on 2 Nov 2026 after migration 28 (md5 24efe4ded642666129bc61c2e184ef2d). Function only: no table,
-- row or grant changes, nothing is deleted. It refuses (and changes nothing) if the restored text does not hash to the
-- live md5, i.e. the function drifted after 30. Running it when 30 is not applied changes nothing. Order at a release
-- rollback: independent of the API (the R2.2.3 API reads the same function shape); after it, images in room-only
-- room messages are refused again (28's channel fix stays).
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  live_md5 constant text := '24efe4ded642666129bc61c2e184ef2d';
  anchors constant text[] := ARRAY[
    'FOR r IN SELECT m.id,c.id channel_id,c.room_id,c.read_policy,c.status channel_status,',
    'LEFT JOIN verse_chat_rooms room ON room.id=c.room_id AND room.verse_id=c.verse_id LEFT JOIN verses v ON v.verse_id=c.verse_id',
    'IF r.verse_status IS DISTINCT FROM ''active'' OR r.channel_status IS DISTINCT FROM ''active'' OR r.room_status IS DISTINCT FROM ''active''',
    'AND (p_viewer=r.owner_user_id OR r.read_policy=''members'''];
  replacements constant text[] := ARRAY[
    'FOR r IN SELECT m.id,m.channel_id msg_channel_id /* PS-SWEEP 30 732 */,c.id channel_id,room.id room_id,c.read_policy,c.status channel_status,',
    'LEFT JOIN verse_chat_rooms room ON room.id=coalesce(c.room_id,m.room_id) AND room.verse_id=coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id)) /* PS-SWEEP 30 732 */ LEFT JOIN verses v ON v.verse_id=room.verse_id',
    'IF r.verse_status IS DISTINCT FROM ''active'' OR (r.msg_channel_id IS NOT NULL AND (r.channel_id IS NULL OR r.channel_status IS DISTINCT FROM ''active'')) /* PS-SWEEP 30 732 */ OR r.room_status IS DISTINCT FROM ''active''',
    'AND (r.msg_channel_id IS NULL /* PS-SWEEP 30 732 */ OR p_viewer=r.owner_user_id OR r.read_policy=''members'''];
  restored text := def;
BEGIN
  IF position('/* PS-SWEEP 30 732 */' IN def) = 0 THEN
    RAISE NOTICE 'PS-SWEEP 30 is not applied to authorize_owned_media_v4; nothing to restore';
    RETURN;
  END IF;
  FOR i IN 1 .. array_length(anchors, 1) LOOP
    restored := replace(restored, replacements[i], anchors[i]);
  END LOOP;
  IF md5(restored) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 30 rollback refused: the restored definition md5 is % (expected %); the function drifted after 30', md5(restored), live_md5;
  END IF;
  EXECUTE restored;
END
$rollback$;

COMMIT;
