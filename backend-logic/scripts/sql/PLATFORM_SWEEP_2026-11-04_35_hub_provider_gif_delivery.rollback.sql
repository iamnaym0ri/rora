-- Owner release rollback: revert API first, then 35 (before rolling back 34).
-- No deletion, no row rewrite; released messages, receipts, proofs and outbox
-- records survive. Lock before catalog guards; fail closed on unknown bytes.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.main_messages, public.dm_messages, public.verse_chat_messages,
  public.channel_hub_send_receipts, public.channel_hub_message_attachments,
  public.channel_hub_attachment_stages, public.media_admissions IN ACCESS EXCLUSIVE MODE;
DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_release_v1(uuid,text,jsonb)'::regprocedure);
BEGIN
  IF md5(d)='cb9ae9f4d63b4ee902094ccbe3c92703' THEN RETURN; END IF;
  IF md5(d)<>'40e7aa30fffaad1f6756a379660ad6c5' THEN RAISE EXCEPTION 'W10 Hub function drift: media_safety_release_v1(uuid,text,jsonb)'; END IF;
  d := replace(d,$old$       AND NOT public.media_safety_provider_gif_only_v1(a)
       AND NOT public.media_safety_hub_provider_only_v1(a) THEN$old$,$new$       AND NOT public.media_safety_provider_gif_only_v1(a) THEN$new$);
  IF md5(d)<>'cb9ae9f4d63b4ee902094ccbe3c92703' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)'::regprocedure);
BEGIN
  IF md5(d)='88ce99fc3ccbbd42d1ea760b4dceb374' THEN RETURN; END IF;
  IF md5(d)<>'a6601cc545702c2aec199c9cdefdb6d6' THEN RAISE EXCEPTION 'W10 Hub function drift: apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)'; END IF;
  d := replace(d,$old$  PERFORM public.media_safety_release_hub_provider_v1(v_message_id,p_actor_user_id);

  RETURN QUERY SELECT v_message_id,$old$,$new$  RETURN QUERY SELECT v_message_id,$new$);
  IF md5(d)<>'88ce99fc3ccbbd42d1ea760b4dceb374' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'::regprocedure);
BEGIN
  IF md5(d)='cd0b55f5314d0589a9e3e8455132d9c5' THEN RETURN; END IF;
  IF md5(d)<>'ad4ab0d991d7605924fa57b5f6c2b31c' THEN RAISE EXCEPTION 'W10 Hub function drift: apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'; END IF;
  d := replace(d,$old$  PERFORM public.media_safety_release_hub_provider_v1(v_message_id,p_actor_user_id);

  IF v_count = 0 THEN
    RETURN QUERY SELECT v_message_id,$old$,$new$  IF v_count = 0 THEN
    RETURN QUERY SELECT v_message_id,$new$);
  IF md5(d)<>'cd0b55f5314d0589a9e3e8455132d9c5' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

CREATE OR REPLACE FUNCTION public.media_safety_hub_provider_only_v1(a public.media_admissions)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $provider$ SELECT false $provider$;
CREATE OR REPLACE FUNCTION public.media_safety_release_hub_provider_v1(p_message uuid,p_actor bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $release$ BEGIN RETURN; END $release$;
COMMIT;
