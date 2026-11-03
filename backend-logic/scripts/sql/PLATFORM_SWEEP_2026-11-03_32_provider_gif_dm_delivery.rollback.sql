-- Roll API back before this authority rollback. Keep every delivered message,
-- provenance row, admission, event and outbox. New admissions use normal L2.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.main_messages, public.dm_messages, public.media_admissions,
  public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;
DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_release_v1(uuid,text,jsonb)'::regprocedure);
BEGIN
  IF md5(d) = '0d0b3347e46a7ed32af459abf49874a3' THEN RETURN; END IF;
  IF md5(d) <> 'cb9ae9f4d63b4ee902094ccbe3c92703' THEN RAISE EXCEPTION 'W10 function drift: media_safety_release_v1(uuid,text,jsonb)'; END IF;
  d := replace(d, $old$    IF NOT public.media_safety_assessment_releasable_v1(a)
       AND NOT public.media_safety_provider_gif_only_v1(a) THEN$old$, $new$    IF NOT public.media_safety_assessment_releasable_v1(a) THEN$new$);
  IF md5(d) <> '0d0b3347e46a7ed32af459abf49874a3' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_admission_record_v1()'::regprocedure);
BEGIN
  IF md5(d) = 'c474aaca98b24442e98c9225cabf936d' THEN RETURN; END IF;
  IF md5(d) <> 'c29721285b4d3b6e379dd1bd2d989742' THEN RAISE EXCEPTION 'W10 function drift: media_safety_admission_record_v1()'; END IF;
  d := replace(d, $old$    CASE WHEN TG_TABLE_NAME = 'main_messages' THEN 'main' ELSE 'verse' END, verse_type, sub);
  -- W-10: still inside the message insert transaction. The existing writer
  -- retains human/restricted/account precedence and writes one durable outbox.
  SELECT * INTO a FROM public.media_admissions WHERE id = (env ->> 'admissionId')::uuid;
  IF a.state = 'checking' AND public.media_safety_provider_gif_only_v1(a) THEN
    PERFORM public.media_safety_release_v1(a.id, a.revision,
      jsonb_build_object('type','system','workerId','provider-gif-l1',
        'automation',jsonb_build_object('mode','verified_provider_l1','provider','giphy')));
  END IF;
  RETURN NULL;$old$, $new$    CASE WHEN TG_TABLE_NAME = 'main_messages' THEN 'main' ELSE 'verse' END, verse_type, sub);
  RETURN NULL;$new$);
  d := replace(d, $old$DECLARE env jsonb; old_env jsonb; verse_type text; sub bigint; a public.media_admissions;$old$, $new$DECLARE env jsonb; old_env jsonb; verse_type text; sub bigint;$new$);
  IF md5(d) <> 'c474aaca98b24442e98c9225cabf936d' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure);
BEGIN
  IF md5(d) = 'b003537c309b596d2ecc85527abf76b0' THEN RETURN; END IF;
  IF md5(d) <> '5e2dae9e8bed0092c9276946fd226c67' THEN RAISE EXCEPTION 'W10 function drift: commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'; END IF;
  d := replace(d, $old$   AND subject_type='verse_dm_message' AND subject_id=msg.id::text AND owner_user_id=p_user
   AND (state IN ('checking','awaiting_review') OR (state='released'
     AND public.media_safety_provider_gif_only_v1(media_admissions)
     AND EXISTS(SELECT 1 FROM public.dm_messages delivered WHERE delivered.id=msg.id AND delivered.visible_at IS NOT NULL))))$old$, $new$   AND subject_type='verse_dm_message' AND subject_id=msg.id::text AND owner_user_id=p_user AND state IN ('checking','awaiting_review'))$new$);
  IF md5(d) <> 'b003537c309b596d2ecc85527abf76b0' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

-- Retain the helper signature for safe old API calls, with eligibility disabled.
CREATE OR REPLACE FUNCTION public.media_safety_provider_gif_only_v1(a public.media_admissions)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $provider$ SELECT false $provider$;
COMMIT;
