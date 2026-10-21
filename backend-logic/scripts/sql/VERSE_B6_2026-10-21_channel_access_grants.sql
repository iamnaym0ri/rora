-- VERSE-B6 owner Q6 (21 Oct), C6-CH-GRANT: per-member Channel Hub access grants,
-- so approving an access request admits that member (CH-L1).
--
-- PURPOSE. A member who can't read or post in a channel (its read/write policy,
-- or an announcements channel's owner-only posting) can ask the owner for
-- access. Until now an approval had nothing to write, so it was refused (409
-- ACCESS_APPROVAL_UNSUPPORTED). This adds the owner's per-member grant:
--   1. public.verse_chat_channel_grants: one row per (channel, member), active
--      or revoked, written only by the approve function below; revoke is an
--      update by the backend (the row is kept as history).
--   2. public.approve_channel_access_request_v1: ONE transaction marks the
--      pending request approved and writes (or re-activates) the grant, so an
--      approval can never report success without admitting the member. A retry
--      of an approval that committed answers `already_approved`.
--   3. verse_channel_access_requests: UNIQUE (channel_id, user_id, status)
--      becomes "one PENDING request per member and channel". The old key made a
--      second denial, or a re-approval after a revoke, fail with 23505.
--   4. The two database authorities that mirror channel policy honour an
--      active grant, exactly as the API does (channelPolicyAllows, granted):
--        - assert_channel_hub_attachment_write_authority (attachment writes)
--        - authorize_owned_media_v4 (channel attachment bytes)
--      Each is patched in place by one anchored insertion that must occur
--      exactly once (MAIN-B5 D9 pattern); anything else refuses and changes
--      nothing. The patch keeps active membership, role, private-room
--      admission, hierarchy and sender checks: a grant only stands in for the
--      channel's policy.
--
-- AFFECTED RECORDS. None rewritten. Live, read-only 2026-10-21 (PostgreSQL
-- 17.6): verse_channel_access_requests has 0 rows; channels: 145
-- members/members, 74 members/owner/announcements, 2 mod/mod.
--
-- SENSITIVITY: SENSITIVE (authorization AND account deletion). It adds an
-- admission path into channels (announcements posting included) and edits two
-- SECURITY DEFINER authorization functions; it changes a constraint on an
-- existing table; and it adds three account references, all classified in the
-- account-deletion manifest (roraArch/contracts/accountDeletion.js):
--   user_id                               purge (the grantee's grants go),
--   granted_by_user_id, revoked_by_user_id anonymise (set NULL: another
--     member's grant survives a former owner's deletion without their id;
--     the same pattern as verse_support_grants, iMac #624 SR6-07).
-- No account FK (the purge's FK census needs none); the purge reaches these
-- columns only through the manifest, which is why this must be applied BEFORE
-- an API carrying that manifest runs a purge. Owner intent: Q6, 21 Oct;
-- listed separately for the owner.
--
-- LOCKS. FKs take SHARE ROW EXCLUSIVE on verses, verse_chat_channels and
-- verse_channel_access_requests for the CREATE TABLE; the constraint swap takes
-- ACCESS EXCLUSIVE then SHARE on verse_channel_access_requests (0 rows);
-- CREATE OR REPLACE FUNCTION takes no table lock. lock_timeout bounds every
-- wait; the file is one transaction and fails atomically.
--
-- COMPATIBILITY. With no grant rows every patched rule answers exactly as
-- before, so this is safe under the deployed API (1805fe28), which neither
-- reads nor writes grants; the B6 API reads grants when present and treats a
-- missing table as "no grants". ORDER: apply before the B6 API deploy.
-- ROLLBACK: VERSE_B6_2026-10-21_channel_access_grants.rollback.sql (removes
-- both patches exactly, drops the approve function, restores the old request
-- key when history allows, and DROPS the grants table: an older API's
-- deletion manifest can't clean it, so no account identifier may outlive the
-- rollback. Run it right after the API rollback).
BEGIN;
SET LOCAL lock_timeout = '5s';

-- 1. Grants -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.verse_chat_channel_grants (
  id bigserial PRIMARY KEY,
  verse_id integer NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  channel_id bigint NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE,
  user_id bigint NOT NULL,
  -- Nullable: account deletion detaches a deleted granting owner (anonymise).
  granted_by_user_id bigint,
  access_request_id bigint REFERENCES public.verse_channel_access_requests(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz,
  revoked_by_user_id bigint,
  CONSTRAINT verse_chat_channel_grants_channel_user_key UNIQUE (channel_id, user_id),
  CONSTRAINT verse_chat_channel_grants_status_check CHECK (status IN ('active', 'revoked')),
  CONSTRAINT verse_chat_channel_grants_revoked_shape CHECK ((status = 'revoked') = (revoked_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS verse_chat_channel_grants_member_idx
  ON public.verse_chat_channel_grants (verse_id, user_id) WHERE status = 'active';
ALTER TABLE public.verse_chat_channel_grants ENABLE ROW LEVEL SECURITY;
-- Supabase's default privileges grant ALL on new tables and sequences to anon,
-- authenticated and service_role; start from nothing, then grant exactly what
-- the backend needs: it reads and revokes; only the approve function inserts.
REVOKE ALL ON public.verse_chat_channel_grants FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.verse_chat_channel_grants_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, UPDATE ON public.verse_chat_channel_grants TO service_role;

-- 2. One pending request per member and channel ------------------------------
ALTER TABLE public.verse_channel_access_requests
  DROP CONSTRAINT IF EXISTS verse_channel_access_requests_unique_open;
CREATE UNIQUE INDEX IF NOT EXISTS verse_channel_access_requests_one_pending
  ON public.verse_channel_access_requests (channel_id, user_id) WHERE status = 'pending';

-- 3. Approve, atomically ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.approve_channel_access_request_v1(
  p_verse_id integer, p_request_id bigint, p_owner_user_id bigint)
RETURNS TABLE(outcome text, grant_id bigint)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $function$
DECLARE
  r public.verse_channel_access_requests%ROWTYPE;
  v_owner bigint;
  v_grant bigint;
BEGIN
  SELECT * INTO r FROM public.verse_channel_access_requests
   WHERE id = p_request_id AND verse_id = p_verse_id
   FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable'; END IF;

  SELECT v.owner_user_id INTO v_owner FROM public.verses v
   WHERE v.verse_id = p_verse_id AND v.status = 'active' AND COALESCE(v.is_predefined, false) = false;
  IF NOT FOUND OR v_owner IS DISTINCT FROM p_owner_user_id THEN
    RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable';
  END IF;

  IF r.status = 'approved' THEN
    -- A retry of an approval that committed: answer it, change nothing.
    SELECT g.id INTO v_grant FROM public.verse_chat_channel_grants g
     WHERE g.channel_id = r.channel_id AND g.user_id = r.user_id
       AND g.status = 'active' AND g.access_request_id = r.id;
    IF FOUND THEN
      RETURN QUERY SELECT 'already_approved'::text, v_grant;
      RETURN;
    END IF;
    RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable';
  END IF;
  IF r.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable';
  END IF;

  PERFORM 1 FROM public.verse_chat_channels c
    JOIN public.verse_chat_rooms room ON room.id = c.room_id AND room.verse_id = c.verse_id
   WHERE c.id = r.channel_id AND c.verse_id = p_verse_id AND c.status = 'active' AND room.status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable'; END IF;

  PERFORM 1 FROM public.verse_memberships m
   WHERE m.verse_id = p_verse_id AND m.user_id = r.user_id AND m.status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = 'RCG01', MESSAGE = 'access_request_unavailable'; END IF;

  UPDATE public.verse_channel_access_requests
     SET status = 'approved', resolved_at = now(), resolved_by = p_owner_user_id
   WHERE id = r.id;

  INSERT INTO public.verse_chat_channel_grants (verse_id, channel_id, user_id, granted_by_user_id, access_request_id)
  VALUES (p_verse_id, r.channel_id, r.user_id, p_owner_user_id, r.id)
  ON CONFLICT (channel_id, user_id) DO UPDATE
     SET status = 'active', granted_by_user_id = EXCLUDED.granted_by_user_id, access_request_id = EXCLUDED.access_request_id,
         revoked_at = NULL, revoked_by_user_id = NULL, updated_at = now()
  RETURNING id INTO v_grant;

  RETURN QUERY SELECT 'approved'::text, v_grant;
END
$function$;
REVOKE ALL ON FUNCTION public.approve_channel_access_request_v1(integer, bigint, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.approve_channel_access_request_v1(integer, bigint, bigint) TO service_role;

-- 4a. Attachment write authority honours a grant -----------------------------
DO $migration$
DECLARE
  def text := pg_get_functiondef('public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint)'::regprocedure);
  anchor constant text := 'IF v_role <> ''owner'' AND \(';
  patched constant text := 'IF v_role <> ''owner'' AND NOT EXISTS (SELECT 1 FROM public.verse_chat_channel_grants g WHERE g.channel_id = p_channel_id AND g.user_id = p_actor_user_id AND g.status = ''active'') /* VERSE-B6 C6-CH-GRANT */ AND (';
  hits int;
BEGIN
  IF position('verse_chat_channel_grants' IN def) > 0 THEN
    RAISE NOTICE 'C6-CH-GRANT attachment patch already applied; nothing changed';
    RETURN;
  END IF;
  SELECT count(*) INTO hits FROM regexp_matches(def, anchor, 'g');
  IF hits <> 1 THEN
    RAISE EXCEPTION 'C6-CH-GRANT refused: the attachment anchor occurs % times (expected 1); the live function drifted', hits;
  END IF;
  EXECUTE regexp_replace(def, anchor, patched);
END
$migration$;

-- 4b. Channel attachment bytes honour a grant --------------------------------
DO $migration$
DECLARE
  def text := pg_get_functiondef('public.authorize_owned_media_v4(uuid,bigint)'::regprocedure);
  anchor constant text := 'AND \(p_viewer=r\.owner_user_id OR r\.read_policy=''members'' OR \(r\.read_policy=''mod'' AND m\.role IN \(''mod'',''moderator''\)\)\)\);';
  patched constant text := 'AND (p_viewer=r.owner_user_id OR r.read_policy=''members'' OR (r.read_policy=''mod'' AND m.role IN (''mod'',''moderator'')) OR EXISTS(SELECT 1 FROM verse_chat_channel_grants g WHERE g.channel_id=r.channel_id AND g.user_id=p_viewer AND g.status=''active'') /* VERSE-B6 C6-CH-GRANT */));';
  hits int;
BEGIN
  IF position('verse_chat_channel_grants' IN def) > 0 THEN
    RAISE NOTICE 'C6-CH-GRANT media patch already applied; nothing changed';
    RETURN;
  END IF;
  SELECT count(*) INTO hits FROM regexp_matches(def, anchor, 'g');
  IF hits <> 1 THEN
    RAISE EXCEPTION 'C6-CH-GRANT refused: the media anchor occurs % times (expected 1); the live function drifted', hits;
  END IF;
  EXECUTE regexp_replace(def, anchor, patched);
END
$migration$;

COMMIT;
