-- W-10 Hub provider-only delivery. Sensitive: automated admission/release authority.
-- Requires 31-34; apply in the owner's combined release before the API. No rows
-- rewritten, tables added, scans fabricated or historical messages released.
-- The final send seam runs AFTER ALL bindings and stage commits. Never release
-- from the per-attachment trigger: a later attachment may be ordinary media.
-- Mixed Hub messages retain the ordinary assessment path in this checkpoint.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.main_messages, public.dm_messages, public.verse_chat_messages,
  public.channel_hub_send_receipts, public.channel_hub_message_attachments,
  public.channel_hub_attachment_stages, public.media_admissions IN ACCESS EXCLUSIVE MODE;

DO $guard$
BEGIN
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND (
    (t.tgrelid='public.channel_hub_message_attachments'::regclass AND t.tgname='a_media_admission_attachment'
      AND t.tgfoid='public.media_safety_hub_attachment_hold_v1()'::regprocedure)
    OR (t.tgrelid='public.verse_chat_messages'::regclass AND t.tgname='a_media_admission_record'
      AND t.tgfoid='public.media_safety_admission_record_v1()'::regprocedure)
    OR (t.tgrelid='public.media_admissions'::regclass AND t.tgname='media_safety_admission_job'
      AND t.tgfoid='public.media_safety_admission_job_v1()'::regprocedure)
    OR (t.tgrelid='public.media_admissions'::regclass AND t.tgname='media_safety_admission_supersede'
      AND t.tgfoid='public.media_safety_admission_supersede_v1()'::regprocedure))) <> 4 THEN
    RAISE EXCEPTION 'W10 Hub delivery triggers unavailable';
  END IF;
END $guard$;

CREATE OR REPLACE FUNCTION public.media_safety_hub_provider_only_v1(a public.media_admissions)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $provider$
  SELECT coalesce(
    a.subject_type='verse_chat_message' AND a.origin='db_default'
    AND a.state IN ('checking','released') AND a.owner_user_id IS NOT NULL
    AND a.pending_target IS NULL AND a.hold_reason IS NULL
    AND a.human_decision IS NULL AND a.assessment IS NULL
    AND a.required_capabilities <@ ARRAY['suitability.image','child_safety.known_image']::text[]
    AND jsonb_typeof(a.objects)='array' AND jsonb_array_length(a.objects) BETWEEN 1 AND 5
    AND EXISTS (
      SELECT 1 FROM public.verse_chat_messages m
      JOIN public.verse_sub_accounts persona ON persona.id=m.sender_subaccount_id
      JOIN public.channel_hub_send_receipts r ON r.message_id=m.id
      WHERE m.id::text=a.subject_id AND persona.user_id=a.owner_user_id
        AND m.media_admission ->> 'admissionId'=a.id::text
        AND a.revision=public.media_safety_revision_v1(a.objects,
          encode(sha256(convert_to(coalesce(m.content_enc,m.content,''),'UTF8')),'hex'))
        AND r.actor_user_id=a.owner_user_id AND r.sender_subaccount_id=m.sender_subaccount_id
        AND r.verse_id=persona.verse_id AND r.room_id=m.room_id AND r.channel_id=m.channel_id
        AND coalesce(r.attachment_stage_ids,ARRAY[r.attachment_stage_id]) =
          ARRAY(SELECT b.stage_id FROM public.channel_hub_message_attachments b WHERE b.message_id=m.id ORDER BY b.ordinal)
        AND (SELECT count(*) FROM public.channel_hub_message_attachments b WHERE b.message_id=m.id)=jsonb_array_length(a.objects)
        AND (SELECT count(DISTINCT (o->>'bucket',o->>'objectKey')) FROM jsonb_array_elements(a.objects) o)=jsonb_array_length(a.objects)
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(a.objects) o WHERE NOT EXISTS (
            SELECT 1 FROM public.channel_hub_message_attachments b
            JOIN public.channel_hub_attachment_stages s ON s.id=b.stage_id
            WHERE b.message_id=m.id AND s.committed_message_id=m.id AND s.status='committed'
              AND s.actor_user_id=a.owner_user_id AND s.sender_subaccount_id=m.sender_subaccount_id
              AND s.verse_id=r.verse_id AND s.room_id=r.room_id AND s.channel_id=r.channel_id AND s.action_id=r.action_id
              AND s.storage_bucket=o->>'bucket' AND s.storage_object_key=o->>'objectKey'
              AND o->>'objectId' IS NULL AND o->>'class'='image' AND b.media_class=s.media_class
              AND b.sha256=s.sha256 AND b.sha256=o->>'sha256'
              AND b.mime_type=s.mime_type AND b.mime_type=o->>'mime'
              AND b.size_bytes=s.size_bytes AND to_jsonb(b.size_bytes)=o->'bytes'
              AND NOT (o ?| ARRAY['partOf','coveredByParts','partBucket','partKey'])
              AND public.hub_provider_gif_stage_valid_v1(s)
          )
        )
    ), false)
$provider$;
REVOKE ALL ON FUNCTION public.media_safety_hub_provider_only_v1(public.media_admissions) FROM PUBLIC,anon,authenticated,service_role,rora_media_worker;

CREATE OR REPLACE FUNCTION public.media_safety_release_hub_provider_v1(p_message uuid,p_actor bigint)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public AS $release$
DECLARE a public.media_admissions;
BEGIN
  SELECT admission.* INTO a FROM public.verse_chat_messages m
  JOIN public.media_admissions admission ON admission.id::text=m.media_admission->>'admissionId'
  WHERE m.id=p_message AND admission.subject_type='verse_chat_message'
    AND admission.subject_id=m.id::text AND admission.owner_user_id=p_actor;
  IF a.state='checking' AND public.media_safety_hub_provider_only_v1(a) THEN
    PERFORM public.media_safety_release_v1(a.id,a.revision,
      jsonb_build_object('type','system','workerId','hub-provider-gif-l1',
        'automation',jsonb_build_object('mode','verified_provider_l1','provider','giphy')));
  END IF;
END $release$;
REVOKE ALL ON FUNCTION public.media_safety_release_hub_provider_v1(uuid,bigint) FROM PUBLIC,anon,authenticated,service_role,rora_media_worker;

-- BEGIN GENERATED PATCHES
DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_release_v1(uuid,text,jsonb)'::regprocedure);
BEGIN
  IF md5(d)='40e7aa30fffaad1f6756a379660ad6c5' THEN RETURN; END IF;
  IF md5(d)<>'cb9ae9f4d63b4ee902094ccbe3c92703' THEN RAISE EXCEPTION 'W10 Hub function drift: media_safety_release_v1(uuid,text,jsonb)'; END IF;
  d := replace(d,$old$       AND NOT public.media_safety_provider_gif_only_v1(a) THEN$old$,$new$       AND NOT public.media_safety_provider_gif_only_v1(a)
       AND NOT public.media_safety_hub_provider_only_v1(a) THEN$new$);
  IF md5(d)<>'40e7aa30fffaad1f6756a379660ad6c5' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)'::regprocedure);
BEGIN
  IF md5(d)='a6601cc545702c2aec199c9cdefdb6d6' THEN RETURN; END IF;
  IF md5(d)<>'88ce99fc3ccbbd42d1ea760b4dceb374' THEN RAISE EXCEPTION 'W10 Hub function drift: apply_channel_hub_message_send(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid,uuid,text)'; END IF;
  d := replace(d,$old$  RETURN QUERY SELECT v_message_id,$old$,$new$  PERFORM public.media_safety_release_hub_provider_v1(v_message_id,p_actor_user_id);

  RETURN QUERY SELECT v_message_id,$new$);
  IF md5(d)<>'a6601cc545702c2aec199c9cdefdb6d6' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'::regprocedure);
BEGIN
  IF md5(d)='ad4ab0d991d7605924fa57b5f6c2b31c' THEN RETURN; END IF;
  IF md5(d)<>'cd0b55f5314d0589a9e3e8455132d9c5' THEN RAISE EXCEPTION 'W10 Hub function drift: apply_channel_hub_message_send_v2(bigint,bigint,bigint,bigint,bigint,uuid,text,text,uuid,uuid[],uuid,text)'; END IF;
  d := replace(d,$old$  IF v_count = 0 THEN
    RETURN QUERY SELECT v_message_id,$old$,$new$  PERFORM public.media_safety_release_hub_provider_v1(v_message_id,p_actor_user_id);

  IF v_count = 0 THEN
    RETURN QUERY SELECT v_message_id,$new$);
  IF md5(d)<>'ad4ab0d991d7605924fa57b5f6c2b31c' THEN RAISE EXCEPTION 'W10 Hub patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

COMMIT;
