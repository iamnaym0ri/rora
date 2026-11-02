-- PLATFORM-SWEEP 30 (release 2.2.4; PS-FUNC-IOS-732, P1, second half): images in ROOM-ONLY Verse room messages are
-- served again, to exactly the viewers the API's room-only read admits.
--
-- THE DEFECT (live, R2.2.3; release-receipt-2-2-3.md §2.1; evidence/release-2-2-3-release-verify/).
-- Both phones' room sends on R2.2.3 logged `event="chat_routing" … resolvedRoomId=2 source="room_id"`: the API
-- resolved the room and NO channel, so verseModel.sendRoomMessageByRoomId stored room_id=2, channel_id NULL (a
-- room-only message; the send path allows it for every Verse that is not a Channel Hub, which includes the predefined
-- Verses). authorize_owned_media_v4's room/channel loop reaches the room and the Verse only through the channel:
--     LEFT JOIN verse_chat_channels c ON c.id=m.channel_id …
--     LEFT JOIN verse_chat_rooms room ON room.id=c.room_id AND room.verse_id=c.verse_id LEFT JOIN verses v ON v.verse_id=c.verse_id
-- With channel_id NULL, c, room and v are all NULL, so the status guard (channel_status IS DISTINCT FROM 'active')
-- RETURNs before any viewer is considered: the image is refused to everyone, the sender included, on every client.
-- Migration 28 fixed the other half (a seat persona's NULL verse_id in the channel join); its proof put every
-- predefined room image in a channel, so no fixture had the room-only shape the send path writes.
--
-- WHAT THIS CHANGES (four exact text anchors in the live definition, each must occur exactly once):
--   1. the loop's select list: carry the MESSAGE's own channel_id (msg_channel_id) and take room_id from the room row
--      (for a channel message the room row is the channel's room, so the value is unchanged);
--   2. the room and Verse joins: the room is the channel's room when there is one, else the message's own room_id,
--      and it must belong to the SENDER persona's Verse (the same persona binding as 28's channel join); the Verse is
--      the room's Verse. For a channel message both joins resolve to exactly the rows they resolved to before (the
--      channel join already requires c.room_id = m.room_id and c.verse_id = the persona's Verse);
--   3. the status guard: the channel must exist and be active whenever the message names one (a dangling or foreign
--      channel_id still refuses, as before); a room-only message has no channel to check. Verse and room must be active,
--      as before;
--   4. the audience: a room-only message has no channel read policy and no channel grant, so that clause is skipped for
--      it alone. Everything else still applies: an active verse_memberships row in the room's Verse with role
--      member/mod/moderator (or the Verse owner); a private room needs the owner or active room membership.
--   That is exactly the API's room-only read (channelHubChatAuthority.js resolveChannelHubChatAuthority, action read,
--   no channel: active Verse, active room of that Verse, fetchActiveMembership with role owner/mod/member, private room
--   owner or room member; no policy, no grant). THE VIEWER RULE IS NOT WIDENED for any message that names a channel,
--   and no guard before the audience changes (account availability, erasure ledger and storage fences, copyright,
--   blocks, Verse availability and containment, the moderation state with the migration 19 owner view).
--
-- GUARD. The definition is read from the catalog; its md5 must equal the live definition read on 2 Nov 2026 after 28
-- (24efe4ded642666129bc61c2e184ef2d), and each anchor must occur exactly once. Anything else refuses and changes
-- nothing. A definition that already carries the marker is left as it is (NOTICE). Owner, SECURITY DEFINER,
-- search_path and grants are kept (CREATE OR REPLACE).
--
-- LOCKS AND DATA. CREATE OR REPLACE FUNCTION only: no table is locked, rewritten or backfilled; no row changes;
-- nothing is retained or deleted. Compatible with R2.2.3 and later APIs (same signature, same result shape).
-- VERIFY (grant session, read-only): md5(pg_get_functiondef(v4)) = the patched md5 in the proof receipt; the marker
-- occurs 4 times; EXECUTE for service_role only; D-066: the API's own gateway serves one benign room image to its
-- sender and to the other phone's member account.
-- ROLLBACK: PLATFORM_SWEEP_2026-11-02_30_room_only_media_binding.rollback.sql restores 24efe4de exactly (refuses if
-- the function drifted after 30). Proof: tests/roomOnlyMediaBinding.pgproof.mjs.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $migration$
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
  patched text := def;
  hits int;
BEGIN
  IF position('/* PS-SWEEP 30 732 */' IN def) > 0 THEN
    RAISE NOTICE 'PS-SWEEP 30 (732 room-only) already applied to authorize_owned_media_v4; nothing changed';
    RETURN;
  END IF;
  IF md5(def) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 30 refused: authorize_owned_media_v4 md5 is % (expected %); the live function drifted', md5(def), live_md5;
  END IF;
  FOR i IN 1 .. array_length(anchors, 1) LOOP
    hits := (length(patched) - length(replace(patched, anchors[i], ''))) / length(anchors[i]);
    IF hits IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'PS-SWEEP 30 refused: anchor % occurs % times (expected 1)', i, hits;
    END IF;
    patched := replace(patched, anchors[i], replacements[i]);
  END LOOP;
  EXECUTE patched;
END
$migration$;

COMMIT;
