-- Disable/restore the reviewed API first. Preserve every stage, proof and receipt.
-- Lock before disabling the new paths; no DROP, row deletion or column removal.
BEGIN;
SET LOCAL lock_timeout='5s';
LOCK TABLE public.channel_hub_attachment_stages IN ACCESS EXCLUSIVE MODE;
CREATE OR REPLACE FUNCTION public.hub_provider_gif_proof_valid_v1(p_owner bigint,p jsonb)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.hub_provider_gif_stage_valid_v1(s public.channel_hub_attachment_stages)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$ SELECT false $$;
CREATE OR REPLACE FUNCTION public.read_hub_provider_gif_stage_v1(
 p_actor_user_id bigint,p_verse_id bigint,p_room_id bigint,p_channel_id bigint,p_sender_subaccount_id bigint,
 p_action_id uuid,p_ordinal smallint,p_request_hash text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$ BEGIN
 RAISE EXCEPTION 'hub_provider_stage_disabled' USING ERRCODE='R4B04'; END $$;
-- Allocator now refuses through the disabled proof predicate. Keep signatures,
-- grants and nullable column for data-preserving reapply; ordinary staging intact.
COMMIT;
