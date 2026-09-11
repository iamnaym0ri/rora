-- Variant Layer Phase 4A-R4A2 — private Channel Hub attachment lifecycle.
--
-- Durable, service-role-only state for one staged attachment per reliable-send
-- action. Object bytes remain in a required private Supabase bucket; no URL or
-- object key is stored on verse_chat_messages or exposed by message reads.

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.channel_hub_attachment_stages (
  id uuid PRIMARY KEY,
  actor_user_id bigint NOT NULL,
  verse_id bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  room_id bigint NOT NULL REFERENCES public.verse_chat_rooms(id) ON DELETE RESTRICT,
  channel_id bigint NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE RESTRICT,
  sender_subaccount_id bigint NOT NULL REFERENCES public.verse_sub_accounts(id) ON DELETE RESTRICT,
  action_id uuid NOT NULL,
  ordinal smallint NOT NULL DEFAULT 0 CHECK (ordinal = 0),
  storage_provider text NOT NULL DEFAULT 'supabase' CHECK (storage_provider = 'supabase'),
  storage_bucket text NOT NULL CHECK (length(storage_bucket) BETWEEN 1 AND 128),
  storage_object_key text NOT NULL UNIQUE CHECK (
    storage_object_key ~ '^channel-hub/stages/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{32}$'
  ),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 255),
  media_class text NOT NULL CHECK (media_class IN ('image','document')),
  mime_type text NOT NULL CHECK (mime_type IN (
    'image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain'
  )),
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  status text NOT NULL DEFAULT 'initiated' CHECK (status IN (
    'initiated','uploaded','verified','committed','cleanup_pending','cleaned','failed'
  )),
  expires_at timestamptz NOT NULL,
  committed_message_id uuid NULL REFERENCES public.verse_chat_messages(id) ON DELETE RESTRICT,
  failure_category text NULL CHECK (failure_category IS NULL OR length(failure_category) <= 64),
  cleanup_lease_token uuid NULL,
  cleanup_lease_until timestamptz NULL,
  cleanup_attempts integer NOT NULL DEFAULT 0 CHECK (cleanup_attempts >= 0),
  cleanup_next_attempt_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (actor_user_id, verse_id, action_id, ordinal),
  CHECK ((status = 'committed') = (committed_message_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS channel_hub_attachment_cleanup_idx
  ON public.channel_hub_attachment_stages (expires_at, cleanup_next_attempt_at, created_at)
  WHERE status IN ('initiated','uploaded','verified','failed','cleanup_pending');

CREATE TABLE IF NOT EXISTS public.channel_hub_message_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES public.verse_chat_messages(id) ON DELETE RESTRICT,
  stage_id uuid NOT NULL UNIQUE REFERENCES public.channel_hub_attachment_stages(id) ON DELETE RESTRICT,
  ordinal smallint NOT NULL CHECK (ordinal = 0),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 1 AND 255),
  media_class text NOT NULL CHECK (media_class IN ('image','document')),
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (message_id, ordinal)
);

ALTER TABLE public.channel_hub_send_receipts
  ADD COLUMN IF NOT EXISTS attachment_stage_id uuid NULL;

DO $constraint$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conrelid = 'public.channel_hub_send_receipts'::regclass
       AND conname = 'channel_hub_send_receipts_attachment_stage_fkey'
  ) THEN
    ALTER TABLE public.channel_hub_send_receipts
      ADD CONSTRAINT channel_hub_send_receipts_attachment_stage_fkey
      FOREIGN KEY (attachment_stage_id)
      REFERENCES public.channel_hub_attachment_stages(id)
      ON DELETE RESTRICT;
  END IF;
END
$constraint$;

CREATE UNIQUE INDEX IF NOT EXISTS channel_hub_send_receipts_attachment_stage_uidx
  ON public.channel_hub_send_receipts (attachment_stage_id)
  WHERE attachment_stage_id IS NOT NULL;

COMMENT ON TABLE public.channel_hub_attachment_stages IS
  'R4A2 service-role-only private object lifecycle; actor/Verse/target/action bound with 24-hour staging expiry.';
COMMENT ON TABLE public.channel_hub_message_attachments IS
  'R4A2 immutable committed attachment metadata snapshots; storage coordinates stay on the private stage row.';

ALTER TABLE public.channel_hub_attachment_stages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_hub_attachment_stages FORCE ROW LEVEL SECURITY;
ALTER TABLE public.channel_hub_message_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_hub_message_attachments FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.channel_hub_attachment_stages FROM PUBLIC;
REVOKE ALL ON TABLE public.channel_hub_message_attachments FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.channel_hub_attachment_stages FROM anon;
    REVOKE ALL ON TABLE public.channel_hub_message_attachments FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE public.channel_hub_attachment_stages FROM authenticated;
    REVOKE ALL ON TABLE public.channel_hub_message_attachments FROM authenticated;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    REVOKE ALL ON TABLE public.channel_hub_attachment_stages FROM service_role;
    REVOKE ALL ON TABLE public.channel_hub_message_attachments FROM service_role;
  END IF;
END
$roles$;

-- Internal relational write-authority fence. It deliberately has no API-role
-- grant and is called by the SECURITY DEFINER stage/send wrappers below.
CREATE OR REPLACE FUNCTION public.assert_channel_hub_attachment_write_authority(
  p_actor_user_id bigint,
  p_verse_id bigint,
  p_room_id bigint,
  p_channel_id bigint,
  p_sender_subaccount_id bigint
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_owner_user_id bigint;
  v_room_private boolean;
  v_write_policy text;
  v_posting_mode text;
  v_membership_role text;
  v_membership_subaccount_id bigint;
  v_role text;
  v_recipe_instance_id uuid;
  v_channel_recipe_instance_id uuid;
BEGIN
  SELECT v.owner_user_id INTO v_owner_user_id
    FROM public.verses v
   WHERE v.verse_id = p_verse_id
     AND v.status = 'active'
     AND COALESCE(v.is_predefined, false) = false;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  SELECT r.is_private INTO v_room_private
    FROM public.verse_chat_rooms r
   WHERE r.id = p_room_id AND r.verse_id = p_verse_id AND r.status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  SELECT c.write_policy, c.posting_mode, c.recipe_instance_id
    INTO v_write_policy, v_posting_mode, v_channel_recipe_instance_id
    FROM public.verse_chat_channels c
   WHERE c.id = p_channel_id AND c.room_id = p_room_id
     AND c.verse_id = p_verse_id AND c.status = 'active';
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  SELECT ri.id INTO v_recipe_instance_id
    FROM public.verse_recipe_instances ri
   WHERE ri.verse_id = p_verse_id AND ri.recipe_key = 'channel_hub' AND ri.status = 'active';
  IF NOT FOUND OR (v_channel_recipe_instance_id IS NOT NULL AND v_channel_recipe_instance_id <> v_recipe_instance_id) THEN
    RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied';
  END IF;

  SELECT m.role, m.subaccount_id INTO v_membership_role, v_membership_subaccount_id
    FROM public.verse_memberships m
   WHERE m.verse_id = p_verse_id AND m.user_id = p_actor_user_id AND m.status = 'active';
  IF NOT FOUND OR v_membership_subaccount_id IS NULL OR v_membership_subaccount_id <> p_sender_subaccount_id THEN
    RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied';
  END IF;

  IF v_owner_user_id = p_actor_user_id THEN v_role := 'owner';
  ELSIF lower(btrim(COALESCE(v_membership_role,''))) IN ('mod','moderator') THEN v_role := 'mod';
  ELSIF lower(btrim(COALESCE(v_membership_role,''))) = 'member' THEN v_role := 'member';
  ELSE RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.verse_sub_accounts s
     WHERE s.id = p_sender_subaccount_id AND s.user_id = p_actor_user_id AND s.verse_id = p_verse_id
  ) THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  IF v_room_private = true AND v_role <> 'owner' AND NOT EXISTS (
    SELECT 1 FROM public.verse_chat_room_members rm
     WHERE rm.room_id = p_room_id AND rm.user_id = p_actor_user_id AND rm.status = 'active'
  ) THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  IF v_role <> 'owner' AND (
    lower(btrim(COALESCE(v_posting_mode,''))) = 'announcements'
    OR CASE lower(btrim(COALESCE(v_write_policy,'')))
         WHEN 'members' THEN v_role NOT IN ('member','mod')
         WHEN 'mod' THEN v_role <> 'mod'
         WHEN 'owner' THEN true
         ELSE true
       END
  ) THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_attachment_authority_denied'; END IF;

  RETURN v_recipe_instance_id;
END
$function$;

REVOKE ALL ON FUNCTION public.assert_channel_hub_attachment_write_authority(bigint,bigint,bigint,bigint,bigint) FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.allocate_channel_hub_attachment_stage(
  p_stage_id uuid,
  p_actor_user_id bigint,
  p_verse_id bigint,
  p_room_id bigint,
  p_channel_id bigint,
  p_sender_subaccount_id bigint,
  p_action_id uuid,
  p_ordinal smallint,
  p_storage_bucket text,
  p_storage_object_key text,
  p_display_name text,
  p_media_class text,
  p_mime_type text,
  p_size_bytes bigint,
  p_sha256 text
)
RETURNS TABLE (
  stage_id uuid, actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
  action_id uuid, ordinal smallint, storage_bucket text, storage_object_key text,
  display_name text, media_class text, mime_type text, size_bytes bigint, sha256 text,
  stage_status text, expires_at timestamptz, committed_message_id uuid, replayed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE v_existing public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  IF p_stage_id IS NULL OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_verse_id IS NULL OR p_verse_id <= 0 OR p_room_id IS NULL OR p_room_id <= 0
     OR p_channel_id IS NULL OR p_channel_id <= 0 OR p_sender_subaccount_id IS NULL OR p_sender_subaccount_id <= 0
     OR p_action_id IS NULL OR p_ordinal <> 0 OR p_storage_bucket IS NULL OR length(p_storage_bucket) NOT BETWEEN 1 AND 128
     OR p_storage_object_key IS NULL OR p_display_name IS NULL OR length(p_display_name) NOT BETWEEN 1 AND 255
     OR p_media_class NOT IN ('image','document')
     OR p_mime_type NOT IN ('image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain')
     OR p_size_bytes NOT BETWEEN 1 AND 10485760 OR p_sha256 !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;

  PERFORM public.assert_channel_hub_attachment_write_authority(
    p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id
  );
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_actor_user_id::text || ':' || p_verse_id::text || ':' || p_action_id::text, 0
  ));

  SELECT s.* INTO v_existing FROM public.channel_hub_attachment_stages s
   WHERE s.actor_user_id=p_actor_user_id AND s.verse_id=p_verse_id
     AND s.action_id=p_action_id AND s.ordinal=p_ordinal FOR UPDATE;
  IF FOUND THEN
    IF v_existing.room_id <> p_room_id OR v_existing.channel_id <> p_channel_id
       OR v_existing.sender_subaccount_id <> p_sender_subaccount_id
       OR v_existing.display_name <> p_display_name OR v_existing.media_class <> p_media_class
       OR v_existing.mime_type <> p_mime_type OR v_existing.size_bytes <> p_size_bytes
       OR v_existing.sha256 <> p_sha256 OR v_existing.storage_bucket <> p_storage_bucket THEN
      RAISE EXCEPTION USING ERRCODE='R4B01', MESSAGE='channel_hub_attachment_action_conflict';
    END IF;
    IF v_existing.status IN ('failed','cleanup_pending','cleaned') OR (
      v_existing.status <> 'committed' AND v_existing.expires_at <= clock_timestamp()
    ) THEN RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable'; END IF;
    RETURN QUERY SELECT v_existing.id,v_existing.actor_user_id,v_existing.verse_id,v_existing.room_id,
      v_existing.channel_id,v_existing.action_id,v_existing.ordinal,v_existing.storage_bucket,
      v_existing.storage_object_key,v_existing.display_name,v_existing.media_class,v_existing.mime_type,
      v_existing.size_bytes,v_existing.sha256,v_existing.status,v_existing.expires_at,
      v_existing.committed_message_id,true;
    RETURN;
  END IF;

  INSERT INTO public.channel_hub_attachment_stages (
    id,actor_user_id,verse_id,room_id,channel_id,sender_subaccount_id,action_id,ordinal,
    storage_bucket,storage_object_key,display_name,media_class,mime_type,size_bytes,sha256,status,expires_at
  ) VALUES (
    p_stage_id,p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id,p_action_id,p_ordinal,
    p_storage_bucket,p_storage_object_key,p_display_name,p_media_class,p_mime_type,p_size_bytes,p_sha256,
    'initiated',clock_timestamp()+interval '24 hours'
  ) RETURNING * INTO v_existing;
  RETURN QUERY SELECT v_existing.id,v_existing.actor_user_id,v_existing.verse_id,v_existing.room_id,
    v_existing.channel_id,v_existing.action_id,v_existing.ordinal,v_existing.storage_bucket,
    v_existing.storage_object_key,v_existing.display_name,v_existing.media_class,v_existing.mime_type,
    v_existing.size_bytes,v_existing.sha256,v_existing.status,v_existing.expires_at,
    v_existing.committed_message_id,false;
END
$function$;

CREATE OR REPLACE FUNCTION public.mark_channel_hub_attachment_uploaded(
  p_stage_id uuid, p_actor_user_id bigint, p_action_id uuid
)
RETURNS TABLE (
  stage_id uuid, actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
  action_id uuid, ordinal smallint, storage_bucket text, storage_object_key text,
  display_name text, media_class text, mime_type text, size_bytes bigint, sha256 text,
  stage_status text, expires_at timestamptz, committed_message_id uuid, replayed boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE v_stage public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s
   WHERE s.id=p_stage_id AND s.actor_user_id=p_actor_user_id AND s.action_id=p_action_id FOR UPDATE;
  IF NOT FOUND OR v_stage.status NOT IN ('initiated','uploaded') OR v_stage.expires_at <= clock_timestamp() THEN
    RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable';
  END IF;
  UPDATE public.channel_hub_attachment_stages SET status='uploaded',updated_at=clock_timestamp(),failure_category=NULL
   WHERE id=v_stage.id RETURNING * INTO v_stage;
  RETURN QUERY SELECT v_stage.id,v_stage.actor_user_id,v_stage.verse_id,v_stage.room_id,v_stage.channel_id,
    v_stage.action_id,v_stage.ordinal,v_stage.storage_bucket,v_stage.storage_object_key,v_stage.display_name,
    v_stage.media_class,v_stage.mime_type,v_stage.size_bytes,v_stage.sha256,v_stage.status,v_stage.expires_at,
    v_stage.committed_message_id,false;
END $function$;

CREATE OR REPLACE FUNCTION public.mark_channel_hub_attachment_verified(
  p_stage_id uuid, p_actor_user_id bigint, p_action_id uuid,
  p_sha256 text, p_size_bytes bigint, p_mime_type text
)
RETURNS TABLE (
  stage_id uuid, actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
  action_id uuid, ordinal smallint, storage_bucket text, storage_object_key text,
  display_name text, media_class text, mime_type text, size_bytes bigint, sha256 text,
  stage_status text, expires_at timestamptz, committed_message_id uuid, replayed boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE v_stage public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s
   WHERE s.id=p_stage_id AND s.actor_user_id=p_actor_user_id AND s.action_id=p_action_id FOR UPDATE;
  IF NOT FOUND OR v_stage.status NOT IN ('uploaded','verified') OR v_stage.expires_at <= clock_timestamp()
     OR v_stage.sha256 <> p_sha256 OR v_stage.size_bytes <> p_size_bytes OR v_stage.mime_type <> p_mime_type THEN
    RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable';
  END IF;
  UPDATE public.channel_hub_attachment_stages SET status='verified',updated_at=clock_timestamp(),failure_category=NULL
   WHERE id=v_stage.id RETURNING * INTO v_stage;
  RETURN QUERY SELECT v_stage.id,v_stage.actor_user_id,v_stage.verse_id,v_stage.room_id,v_stage.channel_id,
    v_stage.action_id,v_stage.ordinal,v_stage.storage_bucket,v_stage.storage_object_key,v_stage.display_name,
    v_stage.media_class,v_stage.mime_type,v_stage.size_bytes,v_stage.sha256,v_stage.status,v_stage.expires_at,
    v_stage.committed_message_id,false;
END $function$;

CREATE OR REPLACE FUNCTION public.record_channel_hub_attachment_failure(
  p_stage_id uuid, p_actor_user_id bigint, p_action_id uuid,
  p_failure_category text, p_terminal boolean
)
RETURNS TABLE (
  stage_id uuid, actor_user_id bigint, verse_id bigint, room_id bigint, channel_id bigint,
  action_id uuid, ordinal smallint, storage_bucket text, storage_object_key text,
  display_name text, media_class text, mime_type text, size_bytes bigint, sha256 text,
  stage_status text, expires_at timestamptz, committed_message_id uuid, replayed boolean
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE v_stage public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  IF p_failure_category IS NULL OR length(p_failure_category) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;
  SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s
   WHERE s.id=p_stage_id AND s.actor_user_id=p_actor_user_id AND s.action_id=p_action_id FOR UPDATE;
  IF NOT FOUND OR v_stage.status IN ('committed','cleaned') THEN
    RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable';
  END IF;
  UPDATE public.channel_hub_attachment_stages SET
    status=CASE WHEN p_terminal THEN 'failed' ELSE status END,
    expires_at=CASE WHEN p_terminal THEN clock_timestamp() ELSE expires_at END,
    failure_category=p_failure_category,updated_at=clock_timestamp()
   WHERE id=v_stage.id RETURNING * INTO v_stage;
  RETURN QUERY SELECT v_stage.id,v_stage.actor_user_id,v_stage.verse_id,v_stage.room_id,v_stage.channel_id,
    v_stage.action_id,v_stage.ordinal,v_stage.storage_bucket,v_stage.storage_object_key,v_stage.display_name,
    v_stage.media_class,v_stage.mime_type,v_stage.size_bytes,v_stage.sha256,v_stage.status,v_stage.expires_at,
    v_stage.committed_message_id,false;
END $function$;

-- Replace the R4A 9-argument wrapper. The new final argument has a default so
-- existing text-only PostgREST callers keep their request/response contract.
DROP FUNCTION IF EXISTS public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid);

CREATE OR REPLACE FUNCTION public.apply_channel_hub_message_send(
  p_actor_user_id bigint,
  p_verse_id bigint,
  p_room_id bigint,
  p_channel_id bigint,
  p_sender_subaccount_id bigint,
  p_action_id uuid,
  p_request_fingerprint text,
  p_content text,
  p_reply_to_message_id uuid DEFAULT NULL,
  p_attachment_stage_id uuid DEFAULT NULL
)
RETURNS TABLE (
  message_id uuid, message_created_at timestamptz, replayed boolean,
  receipt_room_id bigint, receipt_channel_id bigint,
  attachment_id uuid, attachment_stage_id uuid, attachment_ordinal smallint,
  attachment_display_name text, attachment_media_class text,
  attachment_mime_type text, attachment_size_bytes bigint
)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE
  v_verse_type text; v_room_name text; v_channel_slug text; v_recipe_instance_id uuid;
  v_channel_key text; v_message_id uuid; v_message_created_at timestamptz;
  v_existing public.channel_hub_send_receipts%ROWTYPE;
  v_stage public.channel_hub_attachment_stages%ROWTYPE;
  v_binding public.channel_hub_message_attachments%ROWTYPE;
BEGIN
  IF p_actor_user_id IS NULL OR p_actor_user_id <= 0 OR p_verse_id IS NULL OR p_verse_id <= 0
     OR p_room_id IS NULL OR p_room_id <= 0 OR p_channel_id IS NULL OR p_channel_id <= 0
     OR p_sender_subaccount_id IS NULL OR p_sender_subaccount_id <= 0 OR p_action_id IS NULL
     OR p_request_fingerprint IS NULL OR p_request_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_content IS NULL OR length(p_content) > 2000
     OR (length(p_content)=0 AND p_attachment_stage_id IS NULL) THEN
    RAISE EXCEPTION USING ERRCODE='R4A03', MESSAGE='channel_hub_send_invalid';
  END IF;

  v_recipe_instance_id := public.assert_channel_hub_attachment_write_authority(
    p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id
  );
  IF p_reply_to_message_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.verse_chat_messages reply
     WHERE reply.id=p_reply_to_message_id AND reply.room_id=p_room_id AND reply.channel_id=p_channel_id
  ) THEN RAISE EXCEPTION USING ERRCODE='R4A02', MESSAGE='channel_hub_send_authority_denied'; END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    p_actor_user_id::text || ':' || p_verse_id::text || ':' || p_action_id::text,0
  ));
  SELECT r.* INTO v_existing FROM public.channel_hub_send_receipts r
   WHERE r.actor_user_id=p_actor_user_id AND r.verse_id=p_verse_id AND r.action_id=p_action_id FOR UPDATE;
  IF FOUND THEN
    IF v_existing.request_fingerprint <> p_request_fingerprint
       OR v_existing.attachment_stage_id IS DISTINCT FROM p_attachment_stage_id THEN
      RAISE EXCEPTION USING ERRCODE='R4A01', MESSAGE='channel_hub_idempotency_conflict';
    END IF;
    SELECT a.* INTO v_binding FROM public.channel_hub_message_attachments a
     WHERE a.message_id=v_existing.message_id;
    RETURN QUERY SELECT v_existing.message_id,v_existing.created_at,true,v_existing.room_id,v_existing.channel_id,
      v_binding.id,v_binding.stage_id,v_binding.ordinal,v_binding.display_name,v_binding.media_class,
      v_binding.mime_type,v_binding.size_bytes;
    RETURN;
  END IF;

  IF p_attachment_stage_id IS NOT NULL THEN
    SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s
     WHERE s.id=p_attachment_stage_id AND s.actor_user_id=p_actor_user_id AND s.verse_id=p_verse_id
       AND s.room_id=p_room_id AND s.channel_id=p_channel_id AND s.sender_subaccount_id=p_sender_subaccount_id
       AND s.action_id=p_action_id AND s.ordinal=0 FOR UPDATE;
    IF NOT FOUND OR v_stage.status <> 'verified' OR v_stage.expires_at <= clock_timestamp()
       OR v_stage.committed_message_id IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE='R4B04', MESSAGE='channel_hub_attachment_stage_unavailable';
    END IF;
  END IF;

  SELECT v.template_key INTO v_verse_type FROM public.verses v WHERE v.verse_id=p_verse_id;
  SELECT r.name INTO v_room_name FROM public.verse_chat_rooms r WHERE r.id=p_room_id;
  SELECT c.slug INTO v_channel_slug FROM public.verse_chat_channels c WHERE c.id=p_channel_id;
  v_channel_key := p_verse_id::text || ':' || lower(btrim(v_room_name)) || ':' || lower(btrim(v_channel_slug));

  INSERT INTO public.verse_chat_messages (
    verse_type,channel_key,room_id,channel_id,recipe_instance_id,sender_subaccount_id,
    content,reply_to_message_id,media_url,media_type
  ) VALUES (
    v_verse_type,v_channel_key,p_room_id,p_channel_id,v_recipe_instance_id,p_sender_subaccount_id,
    p_content,p_reply_to_message_id,NULL,NULL
  ) RETURNING id,created_at INTO v_message_id,v_message_created_at;

  INSERT INTO public.channel_hub_send_receipts (
    actor_user_id,verse_id,action_id,request_fingerprint,room_id,channel_id,
    sender_subaccount_id,message_id,created_at,attachment_stage_id
  ) VALUES (
    p_actor_user_id,p_verse_id,p_action_id,p_request_fingerprint,p_room_id,p_channel_id,
    p_sender_subaccount_id,v_message_id,v_message_created_at,p_attachment_stage_id
  );

  IF p_attachment_stage_id IS NOT NULL THEN
    INSERT INTO public.channel_hub_message_attachments (
      message_id,stage_id,ordinal,display_name,media_class,mime_type,size_bytes,sha256
    ) VALUES (
      v_message_id,v_stage.id,v_stage.ordinal,v_stage.display_name,v_stage.media_class,
      v_stage.mime_type,v_stage.size_bytes,v_stage.sha256
    ) RETURNING * INTO v_binding;
    UPDATE public.channel_hub_attachment_stages SET
      status='committed',committed_message_id=v_message_id,updated_at=clock_timestamp(),
      cleanup_lease_token=NULL,cleanup_lease_until=NULL,cleanup_next_attempt_at=NULL
     WHERE id=v_stage.id;
  END IF;

  RETURN QUERY SELECT v_message_id,v_message_created_at,false,p_room_id,p_channel_id,
    v_binding.id,v_binding.stage_id,v_binding.ordinal,v_binding.display_name,v_binding.media_class,
    v_binding.mime_type,v_binding.size_bytes;
END
$function$;

CREATE OR REPLACE FUNCTION public.list_channel_hub_message_attachments(p_message_ids uuid[])
RETURNS TABLE (
  message_id uuid, attachment_id uuid, ordinal smallint, display_name text,
  media_class text, mime_type text, size_bytes bigint
)
LANGUAGE plpgsql SECURITY DEFINER STABLE SET search_path=pg_catalog,public AS $function$
BEGIN
  IF p_message_ids IS NULL OR cardinality(p_message_ids) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;
  RETURN QUERY SELECT a.message_id,a.id,a.ordinal,a.display_name,a.media_class,a.mime_type,a.size_bytes
    FROM public.channel_hub_message_attachments a
   WHERE a.message_id=ANY(p_message_ids) ORDER BY a.message_id,a.ordinal;
END $function$;

CREATE OR REPLACE FUNCTION public.get_channel_hub_attachment_access_target(
  p_message_id uuid, p_attachment_id uuid
)
RETURNS TABLE (
  message_id uuid, attachment_id uuid, verse_id bigint, room_id bigint, channel_id bigint,
  actor_user_id bigint, sender_subaccount_id bigint, content text, message_created_at timestamptz,
  storage_bucket text, storage_object_key text
)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path=pg_catalog,public AS $function$
  SELECT m.id,a.id,r.verse_id,m.room_id,m.channel_id,r.actor_user_id,m.sender_subaccount_id,
         m.content,m.created_at,s.storage_bucket,s.storage_object_key
    FROM public.channel_hub_message_attachments a
    JOIN public.channel_hub_attachment_stages s ON s.id=a.stage_id
    JOIN public.verse_chat_messages m ON m.id=a.message_id
    JOIN public.channel_hub_send_receipts r ON r.message_id=m.id
   WHERE m.id=p_message_id AND a.id=p_attachment_id AND s.status='committed'
     AND s.committed_message_id=m.id AND r.attachment_stage_id=s.id
$function$;

CREATE OR REPLACE FUNCTION public.claim_channel_hub_attachment_cleanup(
  p_limit integer DEFAULT 100, p_lease_seconds integer DEFAULT 120
)
RETURNS TABLE (stage_id uuid, lease_token uuid, storage_bucket text, storage_object_key text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE v_token uuid := gen_random_uuid();
BEGIN
  IF p_limit NOT BETWEEN 1 AND 100 OR p_lease_seconds NOT BETWEEN 30 AND 600 THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;
  RETURN QUERY
  WITH candidates AS (
    SELECT s.id FROM public.channel_hub_attachment_stages s
     WHERE s.committed_message_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.channel_hub_message_attachments a WHERE a.stage_id=s.id)
       AND (
         (s.status IN ('initiated','uploaded','verified','failed') AND s.expires_at <= clock_timestamp())
         OR (s.status='cleanup_pending'
             AND COALESCE(s.cleanup_next_attempt_at,'-infinity'::timestamptz) <= clock_timestamp()
             AND COALESCE(s.cleanup_lease_until,'-infinity'::timestamptz) <= clock_timestamp())
       )
     ORDER BY s.expires_at,s.created_at FOR UPDATE SKIP LOCKED LIMIT p_limit
  ), updated AS (
    UPDATE public.channel_hub_attachment_stages s SET
      status='cleanup_pending',cleanup_lease_token=v_token,
      cleanup_lease_until=clock_timestamp()+make_interval(secs=>p_lease_seconds),
      cleanup_attempts=s.cleanup_attempts+1,updated_at=clock_timestamp()
     FROM candidates c WHERE s.id=c.id
     RETURNING s.id,s.storage_bucket,s.storage_object_key
  ) SELECT u.id,v_token,u.storage_bucket,u.storage_object_key FROM updated u;
END $function$;

CREATE OR REPLACE FUNCTION public.authorize_channel_hub_attachment_cleanup(
  p_stage_id uuid, p_lease_token uuid
)
RETURNS TABLE (delete_allowed boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
DECLARE v_stage public.channel_hub_attachment_stages%ROWTYPE;
BEGIN
  SELECT s.* INTO v_stage FROM public.channel_hub_attachment_stages s WHERE s.id=p_stage_id FOR UPDATE;
  RETURN QUERY SELECT FOUND
    AND v_stage.status='cleanup_pending'
    AND v_stage.cleanup_lease_token=p_lease_token
    AND v_stage.cleanup_lease_until >= clock_timestamp()
    AND v_stage.committed_message_id IS NULL
    AND NOT EXISTS (SELECT 1 FROM public.channel_hub_message_attachments a WHERE a.stage_id=p_stage_id);
END $function$;

CREATE OR REPLACE FUNCTION public.complete_channel_hub_attachment_cleanup(
  p_stage_id uuid, p_lease_token uuid
)
RETURNS TABLE (completed boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
BEGIN
  UPDATE public.channel_hub_attachment_stages s SET
    status='cleaned',cleanup_lease_token=NULL,cleanup_lease_until=NULL,
    cleanup_next_attempt_at=NULL,failure_category=NULL,updated_at=clock_timestamp()
   WHERE s.id=p_stage_id AND s.status='cleanup_pending' AND s.cleanup_lease_token=p_lease_token
     AND s.committed_message_id IS NULL
     AND NOT EXISTS (SELECT 1 FROM public.channel_hub_message_attachments a WHERE a.stage_id=s.id);
  RETURN QUERY SELECT FOUND;
END $function$;

CREATE OR REPLACE FUNCTION public.retry_channel_hub_attachment_cleanup(
  p_stage_id uuid, p_lease_token uuid, p_failure_category text
)
RETURNS TABLE (scheduled boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $function$
BEGIN
  IF p_failure_category IS NULL OR length(p_failure_category) NOT BETWEEN 1 AND 64 THEN
    RAISE EXCEPTION USING ERRCODE='R4B03', MESSAGE='channel_hub_attachment_invalid';
  END IF;
  UPDATE public.channel_hub_attachment_stages s SET
    cleanup_lease_token=NULL,cleanup_lease_until=NULL,
    cleanup_next_attempt_at=clock_timestamp()+LEAST(interval '1 hour',make_interval(secs=>30*GREATEST(1,s.cleanup_attempts))),
    failure_category=p_failure_category,updated_at=clock_timestamp()
   WHERE s.id=p_stage_id AND s.status='cleanup_pending' AND s.cleanup_lease_token=p_lease_token
     AND s.committed_message_id IS NULL;
  RETURN QUERY SELECT FOUND;
END $function$;

-- Exact function privilege surface: every lifecycle wrapper is service-role
-- only, while the internal authority helper remains inaccessible directly.
REVOKE ALL ON FUNCTION public.allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_channel_hub_attachment_uploaded(uuid,bigint,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.mark_channel_hub_attachment_verified(uuid,bigint,uuid,text,bigint,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.record_channel_hub_attachment_failure(uuid,bigint,uuid,text,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_channel_hub_message_attachments(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_channel_hub_attachment_access_target(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.claim_channel_hub_attachment_cleanup(integer,integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.authorize_channel_hub_attachment_cleanup(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_channel_hub_attachment_cleanup(uuid,uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.retry_channel_hub_attachment_cleanup(uuid,uuid,text) FROM PUBLIC;

DO $roles$
DECLARE role_name text; signature text;
BEGIN
  FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
      FOREACH signature IN ARRAY ARRAY[
        'allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text)',
        'mark_channel_hub_attachment_uploaded(uuid,bigint,uuid)',
        'mark_channel_hub_attachment_verified(uuid,bigint,uuid,text,bigint,text)',
        'record_channel_hub_attachment_failure(uuid,bigint,uuid,text,boolean)',
        'apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid)',
        'list_channel_hub_message_attachments(uuid[])',
        'get_channel_hub_attachment_access_target(uuid,uuid)',
        'claim_channel_hub_attachment_cleanup(integer,integer)',
        'authorize_channel_hub_attachment_cleanup(uuid,uuid)',
        'complete_channel_hub_attachment_cleanup(uuid,uuid)',
        'retry_channel_hub_attachment_cleanup(uuid,uuid,text)'
      ] LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION public.%s FROM %I',signature,role_name);
        IF role_name='service_role' THEN
          EXECUTE format('GRANT EXECUTE ON FUNCTION public.%s TO service_role',signature);
        END IF;
      END LOOP;
    END IF;
  END LOOP;
END
$roles$;

COMMIT;
