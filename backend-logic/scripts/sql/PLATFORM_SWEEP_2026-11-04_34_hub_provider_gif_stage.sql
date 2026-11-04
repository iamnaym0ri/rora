-- W-10 Hub provider staging prerequisite. Sensitive provenance/authority binding.
-- Requires31. Additive, no backfill/row rewrite; owner combined grant only.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.channel_hub_attachment_stages IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF md5(pg_get_functiondef('public.allocate_channel_hub_attachment_stage(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text)'::regprocedure))<>'336032409f667f9033d2ce626d9cb4ca'
 THEN RAISE EXCEPTION 'W10 Hub allocator drift'; END IF;
 IF to_regprocedure('public.known_content_prior_match_v1(text)') IS NULL THEN RAISE EXCEPTION 'W10 migration31 prerequisite missing'; END IF;
END $$;
ALTER TABLE public.channel_hub_attachment_stages ADD COLUMN IF NOT EXISTS provider_gif jsonb;
DO $$ BEGIN
 IF (SELECT atttypid FROM pg_attribute WHERE attrelid='public.channel_hub_attachment_stages'::regclass AND attname='provider_gif')<>'jsonb'::regtype
 THEN RAISE EXCEPTION 'W10 Hub provider column drift'; END IF;
END $$;
COMMENT ON COLUMN public.channel_hub_attachment_stages.provider_gif IS 'W10 service-only immutable provider/request/original-L1/stored-byte binding. No admission exemption until the separate Hub consumer is installed.';

CREATE OR REPLACE FUNCTION public.hub_provider_gif_proof_valid_v1(p_owner bigint,p jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT CASE WHEN coalesce(p_owner>0 AND jsonb_typeof(p)='object' AND p->'v'='1'::jsonb
 AND p->>'provider'='giphy' AND p->>'providerId' ~ '^[A-Za-z0-9_-]{1,100}$'
 AND p->>'requestHash' ~ '^[a-f0-9]{64}$' AND p->>'sourceSha256' ~ '^[a-f0-9]{64}$'
 AND p->>'sha256' ~ '^[a-f0-9]{64}$' AND p->>'mimeType' IN ('image/gif','image/webp')
 AND p->>'matchers' ~ '^v1:[a-z0-9_.@-]+(,[a-z0-9_.@-]+)*$' AND length(p->>'matchers')<=200
 ,false) THEN coalesce(public.media_account_unavailable_v1(p_owner) IS FALSE
 AND public.known_content_prior_match_v1(p->>'sourceSha256') IS FALSE
 AND public.known_content_prior_match_v1(p->>'sha256') IS FALSE
 AND EXISTS(SELECT 1 FROM public.known_content_clearances k WHERE k.owner_user_id=p_owner
  AND k.sha256=p->>'sourceSha256' AND k.matchers=p->>'matchers'
  AND k.cleared_at>clock_timestamp()-interval '24 hours' AND k.cleared_at<=clock_timestamp()),false) ELSE false END
$$;

CREATE OR REPLACE FUNCTION public.hub_provider_gif_stage_valid_v1(s public.channel_hub_attachment_stages)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(s.status IN ('verified','committed') AND s.expires_at>clock_timestamp()
 AND s.media_class='image' AND s.sha256=s.provider_gif->>'sha256'
 AND s.mime_type=s.provider_gif->>'mimeType' AND to_jsonb(s.size_bytes)=s.provider_gif->'sizeBytes'
 AND s.size_bytes BETWEEN 1 AND 12582912
 AND public.hub_provider_gif_proof_valid_v1(s.actor_user_id,s.provider_gif),false)
$$;

CREATE OR REPLACE FUNCTION public.read_hub_provider_gif_stage_v1(
 p_actor_user_id bigint,p_verse_id bigint,p_room_id bigint,p_channel_id bigint,p_sender_subaccount_id bigint,
 p_action_id uuid,p_ordinal smallint,p_request_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE s public.channel_hub_attachment_stages;
BEGIN
 PERFORM public.assert_channel_hub_attachment_write_authority(p_actor_user_id,p_verse_id,p_room_id,p_channel_id,p_sender_subaccount_id);
 IF p_action_id IS NULL OR p_ordinal IS NULL OR p_ordinal NOT BETWEEN 0 AND 15 OR coalesce(p_request_hash,'') !~ '^[a-f0-9]{64}$'
 THEN RAISE EXCEPTION 'hub_provider_request_invalid' USING ERRCODE='R4B03'; END IF;
 SELECT * INTO s FROM public.channel_hub_attachment_stages WHERE actor_user_id=p_actor_user_id AND verse_id=p_verse_id
 AND action_id=p_action_id AND ordinal=p_ordinal;
 IF NOT FOUND THEN RETURN NULL; END IF;
 IF s.room_id IS DISTINCT FROM p_room_id OR s.channel_id IS DISTINCT FROM p_channel_id
 OR s.sender_subaccount_id IS DISTINCT FROM p_sender_subaccount_id
 OR s.provider_gif->>'requestHash' IS DISTINCT FROM p_request_hash
 THEN RAISE EXCEPTION 'hub_provider_action_conflict' USING ERRCODE='R4B01'; END IF;
 IF s.status IN ('failed','cleanup_pending','cleaned') OR (s.status<>'committed' AND s.expires_at<=clock_timestamp())
 OR (s.status='verified' AND NOT public.hub_provider_gif_stage_valid_v1(s))
 THEN RAISE EXCEPTION 'hub_provider_stage_unavailable' USING ERRCODE='R4B04'; END IF;
 -- A committed receipt is historical truth, not a new clearance or byte grant.
 RETURN to_jsonb(s)||jsonb_build_object('replayed',true);
END $$;

CREATE OR REPLACE FUNCTION public.allocate_hub_provider_gif_stage_v1(
 p_stage_id uuid,p_actor_user_id bigint,p_verse_id bigint,p_room_id bigint,p_channel_id bigint,p_sender_subaccount_id bigint,
 p_action_id uuid,p_ordinal smallint,p_storage_bucket text,p_storage_object_key text,p_display_name text,
 p_media_class text,p_mime_type text,p_size_bytes bigint,p_sha256 text,p_proof jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE r record; s public.channel_hub_attachment_stages;
BEGIN
 IF NOT public.hub_provider_gif_proof_valid_v1(p_actor_user_id,p_proof)
 OR p_media_class IS DISTINCT FROM 'image' OR p_mime_type IS DISTINCT FROM (p_proof->>'mimeType')
 OR p_sha256 IS DISTINCT FROM (p_proof->>'sha256') OR to_jsonb(p_size_bytes) IS DISTINCT FROM (p_proof->'sizeBytes')
 OR p_size_bytes IS NULL OR p_size_bytes NOT BETWEEN 1 AND 12582912
 THEN RAISE EXCEPTION 'hub_provider_proof_unavailable' USING ERRCODE='R4B04'; END IF;
 -- The existing allocator fences actor/Verse/action, locks the stage, enforces
 -- all current authority/bytes/target/expiry rules and returns the original key.
 SELECT * INTO r FROM public.allocate_channel_hub_attachment_stage(p_stage_id,p_actor_user_id,p_verse_id,p_room_id,
 p_channel_id,p_sender_subaccount_id,p_action_id,p_ordinal,p_storage_bucket,p_storage_object_key,p_display_name,
 p_media_class,p_mime_type,p_size_bytes,p_sha256);
 SELECT * INTO s FROM public.channel_hub_attachment_stages WHERE id=r.stage_id FOR UPDATE;
 IF r.replayed THEN
  IF s.provider_gif IS DISTINCT FROM p_proof THEN RAISE EXCEPTION 'hub_provider_action_conflict' USING ERRCODE='R4B01'; END IF;
 ELSE
  UPDATE public.channel_hub_attachment_stages SET provider_gif=p_proof WHERE id=s.id RETURNING * INTO s;
 END IF;
 RETURN to_jsonb(s)||jsonb_build_object('replayed',r.replayed);
END $$;
REVOKE ALL ON FUNCTION public.hub_provider_gif_proof_valid_v1(bigint,jsonb),
 public.hub_provider_gif_stage_valid_v1(public.channel_hub_attachment_stages),
 public.read_hub_provider_gif_stage_v1(bigint,bigint,bigint,bigint,bigint,uuid,smallint,text),
 public.allocate_hub_provider_gif_stage_v1(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text,jsonb)
 FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.read_hub_provider_gif_stage_v1(bigint,bigint,bigint,bigint,bigint,uuid,smallint,text),
 public.allocate_hub_provider_gif_stage_v1(uuid,bigint,bigint,bigint,bigint,bigint,uuid,smallint,text,text,text,text,text,bigint,text,jsonb)
 TO service_role;
COMMIT;
