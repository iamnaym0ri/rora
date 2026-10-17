// REVIEW PROPOSAL ONLY. Existing grants/RLS, one-file ordinal, identity and
// expiry rules are unchanged. Narrowing this later requires a data inventory.
export const batch4HubLimitSql = String.raw`
ALTER TABLE public.channel_hub_attachment_stages DROP CONSTRAINT channel_hub_attachment_stages_size_bytes_check;
ALTER TABLE public.channel_hub_attachment_stages ADD CONSTRAINT channel_hub_attachment_stages_size_bytes_check CHECK(size_bytes BETWEEN 1 AND 50000000);
ALTER TABLE public.channel_hub_message_attachments DROP CONSTRAINT channel_hub_message_attachments_size_bytes_check;
ALTER TABLE public.channel_hub_message_attachments ADD CONSTRAINT channel_hub_message_attachments_size_bytes_check CHECK(size_bytes BETWEEN 1 AND 50000000);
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
     OR p_size_bytes NOT BETWEEN 1 AND 50000000 OR p_sha256 !~ '^[0-9a-f]{64}$' THEN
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
`;
