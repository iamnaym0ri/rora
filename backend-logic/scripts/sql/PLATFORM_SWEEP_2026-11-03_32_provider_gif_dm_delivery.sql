-- W-10: provider-only Main/Look Into DM media uses verified L1 provenance.
-- Sensitive: changes automated media admission/release authority. No row rewrite,
-- table, backfill or fabricated suitability assessment. Requires migration 31.
-- Apply only with the owner-granted combined release, before its API. Mixed
-- uploads, native rooms, posts/comments and slots retain their existing path.
-- Rollback is lock-first and data-preserving; already delivered rows stay intact.
BEGIN;
SET LOCAL lock_timeout = '5s';
LOCK TABLE public.main_messages, public.dm_messages, public.media_admissions,
  public.media_upload_stages, public.provider_gif_clearances IN ACCESS EXCLUSIVE MODE;

-- Fast delivery requires both real message admission triggers and its normal job recovery.
DO $triggers$
BEGIN
  IF (SELECT count(*) FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgenabled IN ('O','A') AND (
    (t.tgrelid IN ('public.main_messages'::regclass,'public.dm_messages'::regclass)
      AND t.tgname='a_media_admission' AND t.tgfoid='public.media_safety_admission_hold_v1()'::regprocedure)
    OR (t.tgrelid IN ('public.main_messages'::regclass,'public.dm_messages'::regclass)
      AND t.tgname='a_media_admission_record' AND t.tgfoid='public.media_safety_admission_record_v1()'::regprocedure)
    OR (t.tgrelid='public.media_admissions'::regclass AND t.tgname='media_safety_admission_job'
      AND t.tgfoid='public.media_safety_admission_job_v1()'::regprocedure))) <> 5 THEN
    RAISE EXCEPTION 'W10 admission triggers unavailable';
  END IF;
END $triggers$;

CREATE OR REPLACE FUNCTION public.media_safety_provider_gif_only_v1(a public.media_admissions)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = pg_catalog, public AS $provider$
  SELECT coalesce(
    a.subject_type IN ('main_dm_message','verse_dm_message')
    AND a.origin = 'api' AND a.state IN ('checking','released')
    AND a.owner_user_id IS NOT NULL AND a.pending_target IS NULL
    AND a.hold_reason IS NULL AND a.human_decision IS NULL AND a.assessment IS NULL
    AND a.required_capabilities <@ ARRAY['suitability.image','child_safety.known_image']::text[]
    AND jsonb_typeof(a.objects) = 'array' AND jsonb_array_length(a.objects) BETWEEN 1 AND 6
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(a.objects) o WHERE NOT EXISTS (
        SELECT 1 FROM public.provider_gif_clearances c
        JOIN public.media_upload_stages s ON s.id = c.stage_id
        JOIN public.owned_media_objects m ON m.id = s.object_id
        WHERE c.owner_user_id = a.owner_user_id AND s.owner_user_id = a.owner_user_id
          AND m.owner_user_id = a.owner_user_id AND m.deleted_at IS NULL
          AND s.object_id::text = o ->> 'objectId'
          AND s.bucket = o ->> 'bucket' AND s.object_key = o ->> 'objectKey'
          AND m.bucket = s.bucket AND m.object_key = s.object_key
          AND c.sha256 = o ->> 'sha256' AND c.mime_type = o ->> 'mime'
          AND to_jsonb(c.size_bytes) = o -> 'bytes' AND o ->> 'class' = 'image'
          AND NOT (o ?| ARRAY['partOf','coveredByParts','partBucket','partKey'])
          -- The immutable record binds the exact provider-stage matcher set.
          -- A different/absent cache set cannot mint that record (migration31).
          AND public.provider_gif_clearance_v1(s.id, a.owner_user_id, c.sha256, c.matchers)
      )
    ), false)
$provider$;
REVOKE ALL ON FUNCTION public.media_safety_provider_gif_only_v1(public.media_admissions) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_provider_gif_only_v1(public.media_admissions) TO service_role, rora_media_worker;

-- Catalog-bound patches below preserve existing ownership, ACL and every other
-- guard. Unknown function bytes abort the entire transaction, including helper.
-- BEGIN GENERATED PATCHES
DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_release_v1(uuid,text,jsonb)'::regprocedure);
BEGIN
  IF md5(d) = 'cb9ae9f4d63b4ee902094ccbe3c92703' THEN RETURN; END IF;
  IF md5(d) <> '0d0b3347e46a7ed32af459abf49874a3' THEN RAISE EXCEPTION 'W10 function drift: media_safety_release_v1(uuid,text,jsonb)'; END IF;
  d := replace(d, $old$    IF NOT public.media_safety_assessment_releasable_v1(a) THEN$old$, $new$    IF NOT public.media_safety_assessment_releasable_v1(a)
       AND NOT public.media_safety_provider_gif_only_v1(a) THEN$new$);
  IF md5(d) <> 'cb9ae9f4d63b4ee902094ccbe3c92703' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.media_safety_admission_record_v1()'::regprocedure);
BEGIN
  IF md5(d) = 'c29721285b4d3b6e379dd1bd2d989742' THEN RETURN; END IF;
  IF md5(d) <> 'c474aaca98b24442e98c9225cabf936d' THEN RAISE EXCEPTION 'W10 function drift: media_safety_admission_record_v1()'; END IF;
  d := replace(d, $old$DECLARE env jsonb; old_env jsonb; verse_type text; sub bigint;$old$, $new$DECLARE env jsonb; old_env jsonb; verse_type text; sub bigint; a public.media_admissions;$new$);
  d := replace(d, $old$    CASE WHEN TG_TABLE_NAME = 'main_messages' THEN 'main' ELSE 'verse' END, verse_type, sub);
  RETURN NULL;$old$, $new$    CASE WHEN TG_TABLE_NAME = 'main_messages' THEN 'main' ELSE 'verse' END, verse_type, sub);
  -- W-10: still inside the message insert transaction. The existing writer
  -- retains human/restricted/account precedence and writes one durable outbox.
  SELECT * INTO a FROM public.media_admissions WHERE id = (env ->> 'admissionId')::uuid;
  IF a.state = 'checking' AND public.media_safety_provider_gif_only_v1(a) THEN
    PERFORM public.media_safety_release_v1(a.id, a.revision,
      jsonb_build_object('type','system','workerId','provider-gif-l1',
        'automation',jsonb_build_object('mode','verified_provider_l1','provider','giphy')));
  END IF;
  RETURN NULL;$new$);
  IF md5(d) <> 'c29721285b4d3b6e379dd1bd2d989742' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

DO $patch$
DECLARE d text := pg_get_functiondef('public.commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'::regprocedure);
BEGIN
  IF md5(d) = '5e2dae9e8bed0092c9276946fd226c67' THEN RETURN; END IF;
  IF md5(d) <> 'b003537c309b596d2ecc85527abf76b0' THEN RAISE EXCEPTION 'W10 function drift: commit_staged_verse_dm_v1(bigint,uuid,text,jsonb,jsonb,jsonb)'; END IF;
  d := replace(d, $old$   AND subject_type='verse_dm_message' AND subject_id=msg.id::text AND owner_user_id=p_user AND state IN ('checking','awaiting_review'))$old$, $new$   AND subject_type='verse_dm_message' AND subject_id=msg.id::text AND owner_user_id=p_user
   AND (state IN ('checking','awaiting_review') OR (state='released'
     AND public.media_safety_provider_gif_only_v1(media_admissions)
     AND EXISTS(SELECT 1 FROM public.dm_messages delivered WHERE delivered.id=msg.id AND delivered.visible_at IS NOT NULL))))$new$);
  IF md5(d) <> '5e2dae9e8bed0092c9276946fd226c67' THEN RAISE EXCEPTION 'W10 patch mismatch'; END IF;
  EXECUTE d;
END $patch$;

COMMIT;
