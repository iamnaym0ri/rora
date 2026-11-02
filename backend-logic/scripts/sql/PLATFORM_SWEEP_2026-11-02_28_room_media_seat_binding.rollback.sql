-- PLATFORM-SWEEP 28 rollback (release 2.2.3; PS-FUNC-IOS-732): restore authorize_owned_media_v4 to the live definition
-- read on 2 Nov 2026 (md5 1592aaed67aacbe012d5030725b3fbe1). Function only: no table, row or grant changes, nothing
-- is deleted. It refuses (and changes nothing) if the restored text does not hash to the live md5, i.e. the function
-- drifted after 28. Running it when 28 is not applied changes nothing. Order at a release rollback: independent of the
-- API (the R2.2.2 API reads the same function shape); after it, predefined-Verse room images are refused again.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $rollback$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  live_md5 constant text := '1592aaed67aacbe012d5030725b3fbe1';
  anchors constant text[] := ARRAY[
    'LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=a.verse_id',
    'JOIN verse_memberships m ON m.subaccount_id=a.id AND m.user_id=a.user_id AND m.verse_id=a.verse_id AND m.status=''active''',
    'AND a.user_id=p_viewer AND a.verse_id=r.verse_id AND a.deactivated_at IS NULL'];
  replacements constant text[] := ARRAY[
    'LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id)) /* PS-SWEEP 28 732 */',
    'JOIN verse_memberships m ON m.subaccount_id=a.id AND m.user_id=a.user_id AND m.verse_id=r.verse_id /* PS-SWEEP 28 732 */ AND m.status=''active''',
    'AND a.user_id=p_viewer AND coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id))=r.verse_id /* PS-SWEEP 28 732 */ AND a.deactivated_at IS NULL'];
  restored text := def;
BEGIN
  IF position('/* PS-SWEEP 28 732 */' IN def) = 0 THEN
    RAISE NOTICE 'PS-SWEEP 28 is not applied to authorize_owned_media_v4; nothing to restore';
    RETURN;
  END IF;
  FOR i IN 1 .. array_length(anchors, 1) LOOP
    restored := replace(restored, replacements[i], anchors[i]);
  END LOOP;
  IF md5(restored) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 28 rollback refused: the restored definition md5 is % (expected %); the function drifted after 28', md5(restored), live_md5;
  END IF;
  EXECUTE restored;
END
$rollback$;

COMMIT;
