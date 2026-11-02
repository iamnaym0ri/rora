-- PLATFORM-SWEEP 28 (release 2.2.3; PS-FUNC-IOS-732, P1): room images in the predefined Verses are served again
-- to exactly the viewers the API's room read admits.
--
-- THE DEFECT (live, R2.2.2; release-receipt-2-2-2.md §3.1; proof evidence/release-2-2-2-final/room-media-732.pgproof.mjs).
-- authorize_owned_media_v4 binds a Verse room message's channel through the SENDER persona's raw verse_id:
--     LEFT JOIN verse_chat_channels c ON c.id=m.channel_id AND c.room_id=m.room_id AND c.verse_id=a.verse_id
-- A predefined-Verse persona (Verses 1-4, "seats") has verse_id NULL, so the channel is never found, the branch's
-- status guard (channel_status IS DISTINCT FROM 'active') RETURNs, and the image is refused to everyone: the sender,
-- every member, whatever the upload path (staged at pick or multipart at Send) and whatever the client. Every other
-- branch already resolves a persona's Verse with media_resolve_verse_v1 (posts, Verse DMs, the legacy chat key's
-- sender, boards, identity).
-- The sibling audit (evidence/release-2-2-3/sibling-audit.mjs, live catalog) found the same raw join in ONE more
-- place: the legacy channel-key branch's VIEWER clause (m.verse_id=a.verse_id ... a.verse_id=r.verse_id), which a
-- seat viewer never satisfies. authorize_owned_media_v2/v3 carry it too but have no caller (authorize_owned_media
-- calls v4 only); lifecycle_hidden_existing_subjects joins verses on the sender's verse_id only to hide content of an
-- archived Verse (a NULL join there means "not hidden by Verse status"; predefined Verses are never archived): not
-- a refusal, unchanged.
--
-- WHAT THIS CHANGES (three exact text anchors in the live definition, each must occur exactly once):
--   1. room/channel branch, the sender's binding:
--        c.verse_id=a.verse_id   ->   c.verse_id=coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id))
--      A persona that carries a verse_id is bound exactly as before. A seat (verse_id NULL) is bound to the ONE
--      active predefined Verse its versetype resolves to, and only when that is the channel's own Verse.
--   2./3. legacy channel-key branch, the viewer's persona:
--        m.verse_id=a.verse_id  ->  m.verse_id=r.verse_id      (the active membership is in the message's Verse)
--        a.verse_id=r.verse_id  ->  coalesce(a.verse_id,media_resolve_verse_v1(a.versetype,a.id,a.user_id))=r.verse_id
--      For a persona with a verse_id these are the same predicate as before (both reduce to a.verse_id = r.verse_id =
--      m.verse_id). A seat now qualifies when it resolves to the message's Verse and holds an active membership there.
--   THE VIEWER RULE IS NOT WIDENED. The room branch's audience is untouched: an active verse_memberships row in the
--   message's Verse with role member/mod/moderator (or the Verse owner); a private room needs active room
--   membership; the channel read policy (members / mod) and channel grants apply; every guard before it still
--   applies (account availability, erasure ledger and storage fences, copyright, blocks, Verse availability and
--   containment, the moderation state with the migration 19 owner view). That is the API's room read
--   (channelHubChatAuthority.js: fetchActiveMembership + channel policy + private room + grants). The legacy branch
--   still requires chat-key membership AND an active Verse membership, which is narrower than the API's legacy
--   predefined read (a seat alone).
--
-- GUARD. The definition is read from the catalog; its md5 must equal the live definition read on 2 Nov 2026
-- (1592aaed67aacbe012d5030725b3fbe1 = migration 19 applied to the 31 Oct capture), and each anchor must occur
-- exactly once. Anything else refuses and changes nothing. A definition that already carries the marker is left as
-- it is (NOTICE). Owner, SECURITY DEFINER, search_path and grants are kept (CREATE OR REPLACE).
--
-- LOCKS AND DATA. CREATE OR REPLACE FUNCTION only: no table is locked, rewritten or backfilled; no row changes;
-- nothing is retained or deleted. Compatible with R2.2.2 and later APIs (same signature, same result shape).
-- VERIFY (grant session, read-only): md5(pg_get_functiondef(v4)) = the patched md5 in the proof receipt; the marker
-- occurs 3 times; EXECUTE for service_role only; D-066: the API's own gateway serves one benign room image to its
-- sender on both phones.
-- ROLLBACK: PLATFORM_SWEEP_2026-11-02_28_room_media_seat_binding.rollback.sql restores the live md5 exactly
-- (refuses if the function drifted after 28). Proof: tests/roomMediaSeatBinding.pgproof.mjs.
BEGIN;
SET LOCAL lock_timeout = '5s';

DO $migration$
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
  patched text := def;
  hits int;
BEGIN
  IF position('/* PS-SWEEP 28 732 */' IN def) > 0 THEN
    RAISE NOTICE 'PS-SWEEP 28 (732) already applied to authorize_owned_media_v4; nothing changed';
    RETURN;
  END IF;
  IF md5(def) IS DISTINCT FROM live_md5 THEN
    RAISE EXCEPTION 'PS-SWEEP 28 refused: authorize_owned_media_v4 md5 is % (expected %); the live function drifted', md5(def), live_md5;
  END IF;
  FOR i IN 1 .. array_length(anchors, 1) LOOP
    hits := (length(patched) - length(replace(patched, anchors[i], ''))) / length(anchors[i]);
    IF hits IS DISTINCT FROM 1 THEN
      RAISE EXCEPTION 'PS-SWEEP 28 refused: anchor % occurs % times (expected 1)', i, hits;
    END IF;
    patched := replace(patched, anchors[i], replacements[i]);
  END LOOP;
  EXECUTE patched;
END
$migration$;

COMMIT;
