-- Media safety 04 ★ STOP-AND-ASK (moderation semantics; triggers on existing
-- moderation, inbox and message tables): DATABASE-ENFORCED admission holds
-- (contract §3.3 + lead addendum 2026-10-06).
--
-- The rule: any message insert that carries media is held -- whatever code
-- wrote it. An older, publish-first API build that knows nothing about
-- admission still cannot expose media, because the hold is decided here:
--
--   * "Carries media" (media_safety_message_items_v1, no lookups):
--       main_messages        attachments (non-empty), meta.attachments (non-empty)
--       dm_messages          attachments, media_url / media_storage_object_key
--       verse_chat_messages  attachments, media_url / media_storage_object_key
--       Channel Hub          a channel_hub_message_attachments row for the message
--     Any non-empty element counts (fail closed).
--   * Objects are resolved from the references (media_reference_keys_v1, the
--     resolver the media reference index already uses) to registered objects:
--     owned_media_objects / media_upload_stages / channel_hub_attachment_stages,
--     with digest, MIME and size from the stage. A reference that resolves to
--     no registered object (an external or GIF-provider URL) -> held for a
--     person: awaiting_review, external_media_unverified.
--   * Class from the stage MIME; image -> suitability.image, video ->
--     suitability.video; audio/pdf/text/unknown -> awaiting_review,
--     unsupported_media_class (contract §1).
--   * API metadata (main_messages.meta.mediaAdmission, or the new
--     media_admission column) only ENRICHES: revision, policy version, mapping
--     version, extra required capabilities, an explicit human hold (hold_all).
--     It can never skip the hold, lower the state or remove a capability.
--     Without it the admission's origin is 'db_default'.
--   * Same statement, same transaction: the media_admissions row, the
--     moderation_subject_state row (soft_hidden + pending_review,
--     metadata.admission), the worker job (moderation_media_jobs.admission_id,
--     media_url 'admission:<id>') and visible_at NULL.
--   * The envelope written back into the row (meta.mediaAdmission or
--     media_admission) is the API's object plus {admissionId, origin, heldAt,
--     state}. A text-only row keeps no envelope: an API object on a row with no
--     media is dropped, so it cannot hold text by mistake.
--
-- No recipient effect while held, enforced here too:
--   * enqueue_main_message_notification_v1 arms no push job for a held row;
--     claim_main_message_notifications_v1 never claims a held message
--     (defence in depth); release (07) arms the job exactly once.
--   * inbox_events: an insert whose target is a subject with an open
--     admission is dropped (the old API's DM producer, mention and reply
--     emitters all write here).
--   * get_channel_hub_attachment_access_target returns nothing for a held
--     message (Channel Hub byte authority). authorize_owned_media_v4 already
--     refuses a message whose moderation state is not visible.
--   * Row guard: only the database's own writers (release, hold) may change
--     visible_at or the envelope on an existing row. An UPDATE that changes
--     a row's media creates a new revision admission and holds the subject
--     again (no API path edits media; this closes the door anyway).
--   * moderation_subject_state guard: a subject with an open admission
--     (checking | awaiting_review | refused) cannot be made visible except by
--     media_safety_release_v1. Old human-clear or worker code gets
--     SQLSTATE RMS01 media_admission_release_required. Deleting the state row
--     is not guarded (purge paths delete it with the content).
--   * media_admissions direct writes: service_role gains INSERT (the API's slot
--     admissions via PostgREST), never UPDATE/DELETE. An insert outside the
--     database's writers may only create a checking/awaiting_review row with no
--     decision fields; message subjects are refused (the hold trigger creates
--     them); slot subjects must carry a pending_target in the allowlist
--     (media_safety_slot_target_check_v1) whose row the owner owns and whose key
--     equals subject_id; origin is forced to 'api'. Nothing may change state,
--     revision, objects, decisions or release fields afterwards.
--
-- The writer flag `rora.media_safety_writer` (transaction-local) marks the
-- database's own writers. It protects against code that does not know about
-- admission, not against a privileged session that sets it deliberately.
--
-- Data: two nullable columns, one nullable column on moderation_media_jobs, no
-- existing row read or written.
-- Rollback: MEDIA_SAFETY_2026-10-06_04_admission_holds.rollback.sql. Rolling this
-- back removes the database enforcement: do it only with the API in
-- refuse_new/hold_all mode. Held rows stay held (their state rows remain).
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_04_admission_holds.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

ALTER TABLE public.dm_messages ADD COLUMN IF NOT EXISTS media_admission jsonb;
ALTER TABLE public.verse_chat_messages ADD COLUMN IF NOT EXISTS media_admission jsonb;
ALTER TABLE public.moderation_media_jobs ADD COLUMN IF NOT EXISTS admission_id uuid;
CREATE INDEX IF NOT EXISTS moderation_media_jobs_admission_idx ON public.moderation_media_jobs (admission_id) WHERE admission_id IS NOT NULL;
COMMENT ON COLUMN public.dm_messages.media_admission IS 'Media admission envelope (contract 3.3). Written by the API, completed by the database.';
COMMENT ON COLUMN public.verse_chat_messages.media_admission IS 'Media admission envelope (contract 3.3). Written by the API, completed by the database.';
COMMENT ON COLUMN public.moderation_media_jobs.admission_id IS 'The media_admissions row this job screens (admission jobs only).';

-- ── What a message row carries (no lookups) ────────────────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_message_items_v1(p_table text, p_row jsonb)
 RETURNS jsonb LANGUAGE sql IMMUTABLE
 SET search_path TO 'pg_catalog'
AS $$
  WITH src AS (
    SELECT v FROM (
      SELECT p_row -> 'attachments' AS v
      UNION ALL
      SELECT CASE WHEN p_table = 'main_messages' THEN p_row #> '{meta,attachments}' END
      UNION ALL
      SELECT CASE WHEN p_table IN ('dm_messages','verse_chat_messages')
                   AND (coalesce(btrim(p_row ->> 'media_url'), '') <> '' OR coalesce(btrim(p_row ->> 'media_storage_object_key'), '') <> '')
             THEN jsonb_build_array(jsonb_strip_nulls(jsonb_build_object(
                    'url', p_row -> 'media_url', 'type', p_row -> 'media_type',
                    'storageBucket', p_row -> 'media_storage_bucket', 'storageObjectKey', p_row -> 'media_storage_object_key'))) END
    ) s
    WHERE v IS NOT NULL AND v <> 'null'::jsonb
  )
  SELECT coalesce(jsonb_agg(e), '[]'::jsonb)
    FROM src, LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(v) = 'array' THEN v ELSE jsonb_build_array(v) END) e
   WHERE e <> 'null'::jsonb
     AND NOT (jsonb_typeof(e) = 'string' AND btrim(e #>> '{}') = '')
     AND e NOT IN ('{}'::jsonb, '[]'::jsonb)
$$;

-- ── Resolve references to registered objects ───────────────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_resolve_items_v1(p_items jsonb)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE item jsonb; k record; found_any boolean; objects jsonb := '[]'::jsonb; unresolved integer := 0;
  seen text[] := '{}'; v_obj uuid; v_sha text; v_mime text; v_bytes bigint; loc text;
BEGIN
  FOR item IN SELECT e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_items) = 'array' THEN p_items ELSE '[]'::jsonb END) e LOOP
    found_any := false;
    FOR k IN SELECT DISTINCT r.bucket, r.object_key FROM public.media_reference_keys_v1(item) r
              WHERE coalesce(r.object_key, '') <> '' ORDER BY 1, 2 LOOP
      SELECT om.id INTO v_obj FROM public.owned_media_objects om
       WHERE om.bucket = k.bucket AND om.object_key = k.object_key AND om.deleted_at IS NULL;
      SELECT st.sha256, st.mime_type, st.size_bytes INTO v_sha, v_mime, v_bytes FROM public.media_upload_stages st
       WHERE st.bucket = k.bucket AND st.object_key = k.object_key AND st.status IN ('stored','published')
       ORDER BY st.created_at DESC LIMIT 1;
      IF v_sha IS NULL THEN
        SELECT cs.sha256, cs.mime_type, cs.size_bytes INTO v_sha, v_mime, v_bytes FROM public.channel_hub_attachment_stages cs
         WHERE cs.storage_bucket = k.bucket AND cs.storage_object_key = k.object_key;
      END IF;
      CONTINUE WHEN v_obj IS NULL AND v_sha IS NULL;  -- not a registered object
      found_any := true;
      IF v_mime IS NULL THEN
        SELECT so.metadata ->> 'mimetype', (so.metadata ->> 'size')::bigint INTO v_mime, v_bytes
          FROM storage.objects so WHERE so.bucket_id = k.bucket AND so.name = k.object_key;
      END IF;
      loc := k.bucket || '/' || k.object_key;
      CONTINUE WHEN loc = ANY (seen);
      seen := seen || loc;
      objects := objects || jsonb_build_array(jsonb_build_object(
        'objectId', v_obj, 'bucket', k.bucket, 'objectKey', k.object_key, 'sha256', v_sha,
        'mime', lower(v_mime), 'bytes', v_bytes, 'class', public.media_safety_media_class_v1(v_mime)));
    END LOOP;
    IF NOT found_any THEN unresolved := unresolved + 1; END IF;
  END LOOP;
  RETURN jsonb_build_object('objects', objects, 'unresolved', unresolved,
    'items', jsonb_array_length(CASE WHEN jsonb_typeof(p_items) = 'array' THEN p_items ELSE '[]'::jsonb END));
END $$;

-- ── Build an admission (not yet stored) ────────────────────────────────────
-- API metadata enriches; the database decides. Returns the media_admissions
-- row as jsonb (column names), with a fresh id.
CREATE OR REPLACE FUNCTION public.media_safety_build_admission_v1(p_subject_type text, p_subject_id text, p_owner bigint,
  p_objects jsonb, p_unresolved integer, p_api jsonb, p_text_digest text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE api jsonb := CASE WHEN jsonb_typeof(p_api) = 'object' THEN p_api END;
  objects jsonb := '[]'::jsonb; o jsonb; a jsonb; classes text[]; required text[]; api_required text[];
  state text := 'checking'; reason text; revision text; policy uuid; mapping text;
BEGIN
  -- Database values are authoritative; the API fills only what the database lacks.
  FOR o IN SELECT e FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_objects) = 'array' THEN p_objects ELSE '[]'::jsonb END) e LOOP
    SELECT x INTO a FROM jsonb_array_elements(CASE WHEN jsonb_typeof(api -> 'objects') = 'array' THEN api -> 'objects' ELSE '[]'::jsonb END) x
     WHERE (o ->> 'objectId' IS NOT NULL AND x ->> 'objectId' = o ->> 'objectId')
        OR (x ->> 'objectKey' IS NOT NULL AND x ->> 'objectKey' = o ->> 'objectKey')
     LIMIT 1;
    IF o ->> 'sha256' IS NULL AND a ->> 'sha256' ~ '^[0-9a-f]{64}$' THEN o := o || jsonb_build_object('sha256', a ->> 'sha256'); END IF;
    IF o ->> 'mime' IS NULL AND a ->> 'mime' IS NOT NULL THEN
      o := o || jsonb_build_object('mime', lower(a ->> 'mime'), 'class', public.media_safety_media_class_v1(a ->> 'mime'));
    END IF;
    IF o -> 'bytes' IS NULL OR o -> 'bytes' = 'null'::jsonb THEN
      IF jsonb_typeof(a -> 'bytes') = 'number' THEN o := o || jsonb_build_object('bytes', a -> 'bytes'); END IF;
    END IF;
    objects := objects || jsonb_build_array(o);
  END LOOP;
  SELECT coalesce(array_agg(DISTINCT e ->> 'class'), '{}') INTO classes FROM jsonb_array_elements(objects) e;
  required := public.media_safety_required_capabilities_v1(classes);
  SELECT coalesce(array_agg(DISTINCT c), '{}') INTO api_required
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(api -> 'requiredCapabilities') = 'array' THEN api -> 'requiredCapabilities' ELSE '[]'::jsonb END) c
   WHERE c IN ('suitability.image','suitability.video','child_safety.known_image','child_safety.known_video','child_safety.priority');
  SELECT coalesce(array_agg(DISTINCT c ORDER BY c), '{}') INTO required FROM unnest(required || api_required) c;

  IF coalesce(p_unresolved, 0) > 0 OR jsonb_array_length(objects) = 0 THEN
    state := 'awaiting_review'; reason := 'external_media_unverified';
  ELSIF EXISTS (SELECT 1 FROM unnest(classes) c WHERE c NOT IN ('image','video')) THEN
    state := 'awaiting_review'; reason := 'unsupported_media_class';
  ELSIF api ->> 'state' = 'awaiting_review' OR jsonb_typeof(api -> 'hold') = 'object' THEN
    state := 'awaiting_review';
    reason := left(coalesce(nullif(api ->> 'holdReason', ''), nullif(api -> 'hold' ->> 'reason', ''), 'awaiting_human_review'), 80);
  END IF;

  revision := CASE WHEN api ->> 'revision' ~ '^[0-9a-f]{64}$' THEN api ->> 'revision'
                   ELSE public.media_safety_revision_v1(objects, p_text_digest) END;
  IF api ->> 'policyVersionId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    SELECT p.id INTO policy FROM public.moderation_policy_versions p WHERE p.id = (api ->> 'policyVersionId')::uuid;
  END IF;
  mapping := left(coalesce(api ->> 'mappingVersion', api -> 'policy' ->> 'mappingVersion'), 80);

  RETURN jsonb_build_object('id', gen_random_uuid(), 'subject_type', p_subject_type, 'subject_id', p_subject_id,
    'revision', revision, 'owner_user_id', p_owner, 'state', state,
    'origin', CASE WHEN api IS NULL THEN 'db_default' ELSE 'api' END,
    'required_capabilities', to_jsonb(required), 'objects', objects, 'policy_version_id', policy,
    'mapping_version', mapping, 'hold_reason', reason);
END $$;

-- Store a built admission (as the database's writer). An identical revision of
-- the same subject is the same admission.
CREATE OR REPLACE FUNCTION public.media_safety_store_admission_v1(p_admission jsonb)
 RETURNS public.media_admissions LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE stored public.media_admissions; prior text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  PERFORM set_config('rora.media_safety_writer', 'hold', true);
  INSERT INTO public.media_admissions (id, subject_type, subject_id, revision, owner_user_id, state, origin,
    required_capabilities, objects, policy_version_id, mapping_version, hold_reason)
  VALUES ((p_admission ->> 'id')::uuid, p_admission ->> 'subject_type', p_admission ->> 'subject_id', p_admission ->> 'revision',
    (p_admission ->> 'owner_user_id')::bigint, p_admission ->> 'state', p_admission ->> 'origin',
    ARRAY(SELECT jsonb_array_elements_text(p_admission -> 'required_capabilities')), p_admission -> 'objects',
    (p_admission ->> 'policy_version_id')::uuid, p_admission ->> 'mapping_version', p_admission ->> 'hold_reason')
  ON CONFLICT (subject_type, subject_id, revision) DO NOTHING
  RETURNING * INTO stored;
  IF stored.id IS NULL THEN
    SELECT * INTO stored FROM public.media_admissions
     WHERE subject_type = p_admission ->> 'subject_type' AND subject_id = p_admission ->> 'subject_id' AND revision = p_admission ->> 'revision';
  END IF;
  PERFORM set_config('rora.media_safety_writer', prior, true);
  RETURN stored;
END $$;

-- Hold a subject's moderation state for an admission (never weakens a stricter state).
CREATE OR REPLACE FUNCTION public.media_safety_hold_subject_v1(p_admission_id uuid, p_origin_architecture text,
  p_verse_type text, p_owner_subaccount bigint)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE a public.media_admissions; marker jsonb;
BEGIN
  SELECT * INTO a FROM public.media_admissions WHERE id = p_admission_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'media_admission_missing'; END IF;
  IF a.subject_type NOT IN ('post','comment','seed_asset','main_dm_message','verse_dm_message','verse_chat_message','user_profile','verse_profile') THEN
    RETURN; -- slot-only subjects (board_cover, verse_visual, verse_resource) have no state row: their live field is unchanged until release
  END IF;
  marker := jsonb_build_object('admissionId', a.id, 'state', a.state, 'revision', a.revision, 'origin', a.origin, 'heldAt', clock_timestamp());
  INSERT INTO public.moderation_subject_state AS s (subject_type, subject_id, origin_architecture, verse_type,
    owner_user_id, owner_subaccount_id, visibility_state, decision_state, reason_codes, metadata)
  VALUES (a.subject_type, a.subject_id, p_origin_architecture, p_verse_type, a.owner_user_id, p_owner_subaccount,
    'soft_hidden', 'pending_review', CASE WHEN a.hold_reason IS NULL THEN '[]'::jsonb ELSE jsonb_build_array(a.hold_reason) END,
    jsonb_build_object('admission', marker))
  ON CONFLICT (subject_type, subject_id) DO UPDATE SET
    visibility_state = CASE WHEN s.visibility_state = 'visible' THEN 'soft_hidden' ELSE s.visibility_state END,
    decision_state = CASE WHEN s.decision_state IN ('clean','flagged') THEN 'pending_review' ELSE s.decision_state END,
    -- An approval of an earlier revision does not approve this one.
    actioned_by = CASE WHEN s.visibility_state = 'visible' THEN NULL ELSE s.actioned_by END,
    metadata = (coalesce(s.metadata, '{}'::jsonb) - CASE WHEN s.visibility_state = 'visible' THEN ARRAY['humanClearedAt','humanClearedBy'] ELSE ARRAY[]::text[] END)
      || jsonb_build_object('admission', marker)
      || CASE WHEN s.visibility_state = 'visible' AND (s.actioned_by IS NOT NULL OR coalesce(s.metadata, '{}'::jsonb) ? 'humanClearedAt')
           THEN jsonb_build_object('supersededApproval', jsonb_strip_nulls(jsonb_build_object('actionedBy', s.actioned_by,
             'humanClearedAt', s.metadata -> 'humanClearedAt', 'supersededAt', clock_timestamp())))
           ELSE '{}'::jsonb END,
    updated_at = clock_timestamp();
END $$;

-- ── The message trigger: BEFORE INSERT OR UPDATE ───────────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_admission_hold_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
  items jsonb; old_items jsonb; api jsonb; built jsonb; resolved jsonb; stored public.media_admissions;
  subject_type text; owner bigint; text_digest text; env jsonb; row_j jsonb := to_jsonb(NEW);
BEGIN
  subject_type := CASE TG_TABLE_NAME WHEN 'main_messages' THEN 'main_dm_message' WHEN 'dm_messages' THEN 'verse_dm_message'
                                     WHEN 'verse_chat_messages' THEN 'verse_chat_message' END;
  IF subject_type IS NULL THEN RAISE EXCEPTION 'media_safety_admission_hold_v1 does not hold %', TG_TABLE_NAME; END IF;
  items := public.media_safety_message_items_v1(TG_TABLE_NAME, row_j);

  IF TG_OP = 'UPDATE' THEN
    IF writer IN ('release','hold') THEN RETURN NEW; END IF;
    -- Delivery time and the envelope belong to the database.
    NEW.visible_at := OLD.visible_at;
    IF TG_TABLE_NAME = 'main_messages' THEN
      IF (NEW.meta -> 'mediaAdmission') IS DISTINCT FROM (OLD.meta -> 'mediaAdmission') THEN
        NEW.meta := CASE WHEN OLD.meta ? 'mediaAdmission'
                         THEN coalesce(NEW.meta, '{}'::jsonb) || jsonb_build_object('mediaAdmission', OLD.meta -> 'mediaAdmission')
                         ELSE coalesce(NEW.meta, '{}'::jsonb) - 'mediaAdmission' END;
      END IF;
    ELSE
      NEW.media_admission := OLD.media_admission;
    END IF;
    old_items := public.media_safety_message_items_v1(TG_TABLE_NAME, to_jsonb(OLD));
    IF items IS NOT DISTINCT FROM old_items OR jsonb_array_length(items) = 0 THEN RETURN NEW; END IF;
    -- Only an update that ADDS a reference is new media. Removing or nulling
    -- references (remove_owned_media_references, erasure, moderation removal)
    -- leaves a subset of what was already admitted and holds nothing.
    IF ARRAY(SELECT DISTINCT v #>> '{}' FROM jsonb_path_query(items, '$.**') v WHERE jsonb_typeof(v) = 'string')
       <@ ARRAY(SELECT DISTINCT v #>> '{}' FROM jsonb_path_query(old_items, '$.**') v WHERE jsonb_typeof(v) = 'string') THEN
      RETURN NEW;
    END IF;
    api := NULL;  -- no API path edits media; a media change is a new revision, decided here
  ELSE
    api := CASE WHEN TG_TABLE_NAME = 'main_messages' THEN row_j -> 'meta' -> 'mediaAdmission' ELSE row_j -> 'media_admission' END;
    IF jsonb_array_length(items) = 0 THEN
      -- Text only: nothing is held, and no envelope survives.
      IF TG_TABLE_NAME = 'main_messages' THEN
        IF NEW.meta ? 'mediaAdmission' THEN NEW.meta := NEW.meta - 'mediaAdmission'; END IF;
      ELSIF row_j -> 'media_admission' IS NOT NULL AND row_j -> 'media_admission' <> 'null'::jsonb THEN
        NEW.media_admission := NULL;
      END IF;
      RETURN NEW;
    END IF;
  END IF;

  IF TG_TABLE_NAME = 'main_messages' THEN
    owner := NEW.sender_id;
    text_digest := encode(sha256(convert_to(coalesce(NEW.body_enc, NEW.body, ''), 'UTF8')), 'hex');
  ELSE
    SELECT sa.user_id INTO owner FROM public.verse_sub_accounts sa WHERE sa.id = NEW.sender_subaccount_id;
    text_digest := encode(sha256(convert_to(coalesce(NEW.content_enc, NEW.content, ''), 'UTF8')), 'hex');
  END IF;
  resolved := public.media_safety_resolve_items_v1(items);
  built := public.media_safety_build_admission_v1(subject_type, row_j ->> 'id', owner, resolved -> 'objects',
    (resolved ->> 'unresolved')::integer, api, text_digest);
  stored := public.media_safety_store_admission_v1(built);

  env := CASE WHEN jsonb_typeof(api) = 'object' THEN api ELSE '{}'::jsonb END
    || jsonb_build_object('admissionId', stored.id, 'origin', stored.origin, 'state', stored.state,
         'heldAt', clock_timestamp(), 'kind', CASE WHEN TG_OP = 'UPDATE' THEN 'revision' ELSE 'first_delivery' END);
  IF TG_TABLE_NAME = 'main_messages' THEN
    NEW.meta := coalesce(NEW.meta, '{}'::jsonb) || jsonb_build_object('mediaAdmission', env);
  ELSE
    NEW.media_admission := env;
  END IF;
  -- First delivery waits for release; an edited row keeps its delivery time
  -- (its subject state hides it until the new revision is released).
  IF TG_OP = 'INSERT' THEN NEW.visible_at := NULL; END IF;
  RETURN NEW;
END $$;

-- ── The message trigger: AFTER INSERT OR UPDATE (state row; the job comes from the admission) ──
CREATE OR REPLACE FUNCTION public.media_safety_admission_record_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE env jsonb; old_env jsonb; verse_type text; sub bigint;
BEGIN
  IF TG_TABLE_NAME = 'main_messages' THEN
    env := NEW.meta -> 'mediaAdmission';
    IF TG_OP = 'UPDATE' THEN old_env := OLD.meta -> 'mediaAdmission'; END IF;
  ELSE
    env := NEW.media_admission;
    IF TG_OP = 'UPDATE' THEN old_env := OLD.media_admission; END IF;
    sub := NEW.sender_subaccount_id;
    IF TG_TABLE_NAME = 'dm_messages' THEN
      SELECT t.verse_type INTO verse_type FROM public.dm_threads t WHERE t.id = NEW.thread_id;
    ELSE
      verse_type := NEW.verse_type;
    END IF;
  END IF;
  IF coalesce(env ->> 'admissionId', '') = '' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND (old_env ->> 'admissionId') IS NOT DISTINCT FROM (env ->> 'admissionId') THEN RETURN NULL; END IF;
  PERFORM public.media_safety_hold_subject_v1((env ->> 'admissionId')::uuid,
    CASE WHEN TG_TABLE_NAME = 'main_messages' THEN 'main' ELSE 'verse' END, verse_type, sub);
  RETURN NULL;
END $$;

-- ── Channel Hub: an attachment row holds its message ───────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_hub_attachment_hold_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE m public.verse_chat_messages; st public.channel_hub_attachment_stages; prior public.media_admissions;
  objects jsonb; built jsonb; stored public.media_admissions; owner bigint; env jsonb; same_txn boolean;
  writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  SELECT * INTO m FROM public.verse_chat_messages WHERE id = NEW.message_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NULL; END IF;  -- the foreign key reports it
  SELECT * INTO st FROM public.channel_hub_attachment_stages WHERE id = NEW.stage_id;
  objects := jsonb_build_array(jsonb_build_object('objectId', NULL, 'bucket', st.storage_bucket, 'objectKey', st.storage_object_key,
    'sha256', NEW.sha256, 'mime', lower(NEW.mime_type), 'bytes', NEW.size_bytes, 'class', public.media_safety_media_class_v1(NEW.mime_type)));
  -- The message's own media (if any) stays part of the revision.
  IF coalesce(m.media_admission ->> 'admissionId', '') <> '' THEN
    SELECT * INTO prior FROM public.media_admissions WHERE id = (m.media_admission ->> 'admissionId')::uuid;
    IF FOUND THEN objects := prior.objects || objects; END IF;
  END IF;
  SELECT sa.user_id INTO owner FROM public.verse_sub_accounts sa WHERE sa.id = m.sender_subaccount_id;
  built := public.media_safety_build_admission_v1('verse_chat_message', m.id::text, owner, objects, 0, NULL,
    encode(sha256(convert_to(coalesce(m.content_enc, m.content, ''), 'UTF8')), 'hex'));
  stored := public.media_safety_store_admission_v1(built);
  -- Committed in this transaction -> nobody has seen it: first delivery waits
  -- for release. Committed earlier -> a revision hold (state row hides it).
  SELECT x.xmin::text = (pg_current_xact_id())::xid::text INTO same_txn FROM public.verse_chat_messages x WHERE x.id = m.id;
  env := jsonb_build_object('admissionId', stored.id, 'origin', stored.origin, 'state', stored.state, 'surface', 'channel_hub',
    'heldAt', clock_timestamp(), 'kind', CASE WHEN same_txn THEN 'first_delivery' ELSE 'revision' END);
  PERFORM set_config('rora.media_safety_writer', 'hold', true);
  UPDATE public.verse_chat_messages SET media_admission = env,
         visible_at = CASE WHEN same_txn THEN NULL ELSE visible_at END
   WHERE id = m.id;
  PERFORM set_config('rora.media_safety_writer', writer, true);
  -- The state row is written by a_media_admission_record (the envelope changed).
  RETURN NULL;
END $$;

-- ── Every checking admission has exactly one worker job ────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_admission_job_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE verse_type text; channel_key text; sub bigint;
BEGIN
  IF NEW.state <> 'checking' THEN RETURN NULL; END IF;
  IF TG_OP = 'UPDATE' AND OLD.state = 'checking' THEN RETURN NULL; END IF;
  IF NEW.subject_type = 'verse_chat_message' THEN
    SELECT m.verse_type, m.channel_key, m.sender_subaccount_id INTO verse_type, channel_key, sub
      FROM public.verse_chat_messages m WHERE m.id::text = NEW.subject_id;
  ELSIF NEW.subject_type = 'verse_dm_message' THEN
    SELECT t.verse_type, m.sender_subaccount_id INTO verse_type, sub
      FROM public.dm_messages m JOIN public.dm_threads t ON t.id = m.thread_id WHERE m.id::text = NEW.subject_id;
  END IF;
  INSERT INTO public.moderation_media_jobs (subject_type, subject_id, media_url, media_type, verse_type, channel_key,
    user_id, subaccount_id, status, available_at, admission_id)
  VALUES (NEW.subject_type, NEW.subject_id, 'admission:' || NEW.id::text, NULL, verse_type, channel_key,
    NEW.owner_user_id, sub, 'pending', now(), NEW.id)
  ON CONFLICT (subject_type, subject_id, media_url) DO UPDATE
    SET status = 'pending', attempts = 0, claimed_by = NULL, claimed_at = NULL, available_at = now(),
        last_error = NULL, updated_at = now()
    WHERE moderation_media_jobs.status IN ('done','failed','skipped');
  RETURN NULL;
END $$;

-- ── A newer admission supersedes the subject's older open ones ─────────────
-- (also for slot admissions the API inserts directly: an avatar uploaded twice
-- installs only the newer one).
CREATE OR REPLACE FUNCTION public.media_safety_admission_supersede_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  PERFORM set_config('rora.media_safety_writer', 'hold', true);
  UPDATE public.media_admissions SET state = 'superseded', decided_at = clock_timestamp()
   WHERE subject_type = NEW.subject_type AND subject_id = NEW.subject_id AND id <> NEW.id
     AND state IN ('checking','awaiting_review') AND admitted_at <= NEW.admitted_at;
  PERFORM set_config('rora.media_safety_writer', writer, true);
  RETURN NULL;
END $$;

-- ── Slot targets: which live field a slot admission may install, for whom ──
-- One allowlist for the ledger guard (at insert) and the release (at install).
-- Returns NULL when the target is acceptable, else the reason.
--   subject_type       table                 key           field
--   user_profile       user_profiles         user_id       column profile_picture | banner_picture | background_image
--   verse_profile      verse_sub_accounts    id            path under profiledata
--   board_cover        verse_boards          id            column cover_image_url | cover_media_url (+ objectKey)
--   verse_visual       verses                verse_id      path under builder_config
--   verse_resource     verse_resources       id            column moderation_status='clean' | status='active'
--   main_group_avatar  main_message_threads  id            path under meta (e.g. ["avatarUrl"])
-- subject_id is the key, or '<key>:<slot>' -- one subject per slot, so a banner
-- upload never supersedes a pending profile picture (supersede is per
-- subject) -- where <slot> must be the target's column, or the last element of
-- its path (e.g. '<userId>:profile_picture', '<subaccountId>:profilePicture',
-- '<verseId>:hero'): the suffix cannot name a different field than the target.
-- The owner must own the row (a group: an open owner/admin seat of a group thread).
CREATE OR REPLACE FUNCTION public.media_safety_slot_target_check_v1(p_subject_type text, p_subject_id text, p_target jsonb, p_owner bigint)
 RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE tbl text := p_target ->> 'table'; col text := p_target ->> 'column'; v jsonb := p_target -> 'value';
  k jsonb := p_target -> 'key'; path text[]; key_text text; slot text; ok boolean := false;
BEGIN
  IF jsonb_typeof(p_target) IS DISTINCT FROM 'object' OR v IS NULL OR jsonb_typeof(k) IS DISTINCT FROM 'object' OR p_owner IS NULL
     OR p_subject_type IS NULL OR p_subject_id IS NULL THEN
    RETURN 'slot_target_invalid';
  END IF;
  IF tbl IS NULL THEN RETURN 'slot_target_unsupported'; END IF;
  IF jsonb_typeof(p_target -> 'path') = 'array' THEN
    SELECT array_agg(x ORDER BY o) INTO path FROM jsonb_array_elements_text(p_target -> 'path') WITH ORDINALITY y(x, o);
    IF cardinality(path) NOT BETWEEN 1 AND 6 OR EXISTS (SELECT 1 FROM unnest(path) x WHERE x !~ '^[A-Za-z0-9_]{1,64}$') THEN
      RETURN 'slot_target_invalid';
    END IF;
  END IF;
  IF (p_subject_type, tbl) NOT IN (('user_profile','user_profiles'), ('verse_profile','verse_sub_accounts'), ('board_cover','verse_boards'),
       ('verse_visual','verses'), ('verse_resource','verse_resources'), ('main_group_avatar','main_message_threads')) THEN
    RETURN CASE WHEN tbl IN ('user_profiles','verse_sub_accounts','verse_boards','verses','verse_resources','main_message_threads')
                THEN 'slot_target_invalid' ELSE 'slot_target_unsupported' END;
  END IF;
  key_text := k ->> CASE tbl WHEN 'user_profiles' THEN 'user_id' WHEN 'verses' THEN 'verse_id' ELSE 'id' END;
  slot := coalesce(col, path[cardinality(path)]);
  IF key_text IS NULL OR NOT (p_subject_id = key_text OR (slot IS NOT NULL AND p_subject_id = key_text || ':' || slot)) THEN
    RETURN 'slot_target_invalid';
  END IF;
  BEGIN
    CASE tbl
    WHEN 'user_profiles' THEN
      ok := col IN ('profile_picture','banner_picture','background_image') AND jsonb_typeof(v) IN ('string','null')
            AND key_text::bigint = p_owner;
    WHEN 'verse_sub_accounts' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.verse_sub_accounts a WHERE a.id = key_text::bigint AND a.user_id = p_owner);
    WHEN 'verse_boards' THEN
      ok := col IN ('cover_image_url','cover_media_url') AND jsonb_typeof(v) IN ('string','null')
            AND EXISTS (SELECT 1 FROM public.verse_boards b JOIN public.verse_sub_accounts a ON a.id = b.subaccount_id
                         WHERE b.id = key_text::uuid AND a.user_id = p_owner);
    WHEN 'verses' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.verses x WHERE x.verse_id = key_text::integer AND x.owner_user_id = p_owner);
    WHEN 'verse_resources' THEN
      ok := ((col = 'moderation_status' AND v = '"clean"'::jsonb) OR (col = 'status' AND v = '"active"'::jsonb))
            AND EXISTS (SELECT 1 FROM public.verse_resources r WHERE r.id = key_text::uuid AND r.created_by_user_id = p_owner);
    WHEN 'main_message_threads' THEN
      ok := path IS NOT NULL AND EXISTS (SELECT 1 FROM public.main_message_threads t JOIN public.main_message_participants p ON p.thread_id = t.id
              WHERE t.id = key_text::bigint AND t.kind = 'group' AND p.user_id = p_owner AND p.closed_at IS NULL AND p.role IN ('owner','admin'));
    ELSE
      ok := false;
    END CASE;
  EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN
    RETURN 'slot_target_invalid';
  END;
  RETURN CASE WHEN ok THEN NULL ELSE 'slot_target_invalid' END;
END $$;

-- ── Direct writes to the ledger cannot decide or release ───────────────────
CREATE OR REPLACE FUNCTION public.media_safety_admission_write_guard_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE writer text := coalesce(current_setting('rora.media_safety_writer', true), '');
BEGIN
  IF writer IN ('release','hold','decision') THEN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.state NOT IN ('checking','awaiting_review') OR NEW.human_decision IS NOT NULL OR NEW.assessment IS NOT NULL
       OR NEW.released_at IS NOT NULL OR NEW.decided_at IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'A new admission starts checking or awaiting_review; decisions and release belong to the database functions.';
    END IF;
    -- Message admissions come only from the insert-hold trigger.
    IF NEW.subject_type IN ('main_dm_message','verse_dm_message','verse_chat_message') THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
        DETAIL = 'message admissions are created by the database when the message is inserted';
    END IF;
    -- Slot admissions name an allowlisted live field the owner owns; other subjects carry none.
    IF NEW.subject_type IN ('user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar') THEN
      IF NEW.pending_target IS NULL OR public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id) IS NOT NULL THEN
        RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden',
          DETAIL = coalesce(public.media_safety_slot_target_check_v1(NEW.subject_type, NEW.subject_id, NEW.pending_target, NEW.owner_user_id), 'slot_target_required');
      END IF;
    ELSIF NEW.pending_target IS NOT NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden', DETAIL = 'pending_target is for slot subjects only';
    END IF;
    NEW.origin := 'api';
    NEW.admitted_at := clock_timestamp();
    NEW.updated_at := NEW.admitted_at;
    RETURN NEW;
  END IF;
  IF NEW.state IS DISTINCT FROM OLD.state OR NEW.revision IS DISTINCT FROM OLD.revision OR NEW.objects IS DISTINCT FROM OLD.objects
     OR NEW.subject_type IS DISTINCT FROM OLD.subject_type OR NEW.subject_id IS DISTINCT FROM OLD.subject_id
     OR NEW.human_decision IS DISTINCT FROM OLD.human_decision OR NEW.assessment IS DISTINCT FROM OLD.assessment
     OR NEW.released_at IS DISTINCT FROM OLD.released_at OR NEW.decided_at IS DISTINCT FROM OLD.decided_at
     OR NEW.required_capabilities IS DISTINCT FROM OLD.required_capabilities OR NEW.pending_target IS DISTINCT FROM OLD.pending_target THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS02', MESSAGE = 'media_admission_write_forbidden';
  END IF;
  NEW.updated_at := clock_timestamp();
  RETURN NEW;
END $$;

-- ── Only release makes an admission-held subject visible ───────────────────
CREATE OR REPLACE FUNCTION public.media_safety_release_guard_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF coalesce(current_setting('rora.media_safety_writer', true), '') = 'release' THEN RETURN NEW; END IF;
  IF NEW.visibility_state = 'visible' AND OLD.visibility_state IS DISTINCT FROM 'visible'
     AND EXISTS (SELECT 1 FROM public.media_admissions a
                  WHERE a.subject_type = NEW.subject_type AND a.subject_id = NEW.subject_id
                    AND a.state IN ('checking','awaiting_review','refused')) THEN
    RAISE EXCEPTION USING ERRCODE = 'RMS01', MESSAGE = 'media_admission_release_required',
      DETAIL = format('%s %s has an open media admission', NEW.subject_type, NEW.subject_id),
      HINT = 'Clear it through media_safety_human_decision_v1 (people) or media_safety_apply_automated_decision_v1 (worker).';
  END IF;
  RETURN NEW;
END $$;

-- ── No inbox event for a held subject ──────────────────────────────────────
CREATE OR REPLACE FUNCTION public.media_safety_held_target_v1()
 RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE st text;
BEGIN
  st := CASE NEW.target_type WHEN 'main_message' THEN 'main_dm_message' WHEN 'verse_dm_message' THEN 'verse_dm_message'
          WHEN 'verse_chat_message' THEN 'verse_chat_message' WHEN 'post' THEN 'post' WHEN 'verse_post' THEN 'post'
          WHEN 'comment' THEN 'comment' END;
  IF st IS NOT NULL AND NEW.target_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM public.media_admissions a WHERE a.subject_type = st AND a.subject_id = NEW.target_id
          AND a.state IN ('checking','awaiting_review','refused')) THEN
    RETURN NULL;  -- the release outbox delivers it once, after release
  END IF;
  RETURN NEW;
END $$;

-- ── Push: no job for a held row; never claim a held message ────────────────
CREATE OR REPLACE FUNCTION public.enqueue_main_message_notification_v1()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$ begin
  -- Deliberately no historical backfill. The trigger is the rollout cutoff.
  -- A message held for media screening is armed by media_safety_release_v1.
  if new.visible_at is null and coalesce(new.meta->'mediaAdmission'->>'admissionId','')<>'' then return new; end if;
  insert into public.main_message_notification_jobs(message_id,user_id) values(new.id,new.sender_id);
  return new;
end $$;

CREATE OR REPLACE FUNCTION public.claim_main_message_notifications_v1(p_owner uuid, p_limit integer DEFAULT 25, p_message_id bigint DEFAULT NULL::bigint)
 RETURNS SETOF public.main_message_notification_jobs
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$ begin
  delete from public.main_message_notification_jobs where expires_at < now()-interval '20 hours';
  update public.main_message_notification_jobs set state='failed',lease_owner=null,lease_until=null,
    last_error_code='budget_expired' where state in ('pending','processing')
    and (expires_at<=now() or (attempts>=6 and coalesce(lease_until,now())<=now()));
  return query with due as (
    select message_id from public.main_message_notification_jobs
    where (p_message_id is null or message_id=p_message_id) and attempts<6 and expires_at>now()
      and ((state='pending' and next_attempt_at<=now()) or (state='processing' and lease_until<=now()))
      -- media safety: a message held for screening is never claimed
      and not exists (select 1 from public.main_messages m where m.id=main_message_notification_jobs.message_id
        and m.visible_at is null and exists (select 1 from public.media_admissions a
          where a.subject_type='main_dm_message' and a.subject_id=m.id::text))
    order by next_attempt_at,message_id for update skip locked limit least(greatest(p_limit,1),100)
  ) update public.main_message_notification_jobs j set state='processing', attempts=j.attempts+1,
    lease_owner=p_owner,lease_until=now()+interval '60 seconds'
    from due where j.message_id=due.message_id returning j.*;
end $$;

-- ── Channel Hub byte authority: nothing for a held message ─────────────────
CREATE OR REPLACE FUNCTION public.get_channel_hub_attachment_access_target(p_message_id uuid, p_attachment_id uuid)
 RETURNS TABLE(message_id uuid, attachment_id uuid, verse_id bigint, room_id bigint, channel_id bigint, actor_user_id bigint, sender_subaccount_id bigint, content text, message_created_at timestamp with time zone, storage_bucket text, storage_object_key text, content_enc text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
  SELECT m.id,a.id,r.verse_id,m.room_id,m.channel_id,r.actor_user_id,m.sender_subaccount_id,
         m.content,m.created_at,s.storage_bucket,s.storage_object_key,m.content_enc
    FROM public.channel_hub_message_attachments a
    JOIN public.channel_hub_attachment_stages s ON s.id=a.stage_id
    JOIN public.verse_chat_messages m ON m.id=a.message_id
    JOIN public.channel_hub_send_receipts r ON r.message_id=m.id
   WHERE m.id=p_message_id AND a.id=p_attachment_id AND s.status='committed'
     AND s.committed_message_id=m.id AND r.attachment_stage_id=s.id
     -- media safety: no bytes for a message whose admission is not released
     AND NOT EXISTS (SELECT 1 FROM public.media_admissions ma WHERE ma.subject_type='verse_chat_message'
       AND ma.subject_id=m.id::text AND ma.state IN ('checking','awaiting_review','refused'))
$$;

-- ── Grants: none of these is callable by API roles except where named ──────
DO $$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY[
    'public.media_safety_message_items_v1(text, jsonb)', 'public.media_safety_resolve_items_v1(jsonb)',
    'public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text)',
    'public.media_safety_store_admission_v1(jsonb)', 'public.media_safety_hold_subject_v1(uuid, text, text, bigint)',
    'public.media_safety_admission_hold_v1()', 'public.media_safety_admission_record_v1()',
    'public.media_safety_hub_attachment_hold_v1()', 'public.media_safety_admission_job_v1()',
    'public.media_safety_admission_write_guard_v1()', 'public.media_safety_release_guard_v1()',
    'public.media_safety_admission_supersede_v1()', 'public.media_safety_slot_target_check_v1(text, text, jsonb, bigint)',
    'public.media_safety_held_target_v1()'] LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC, anon, authenticated', f);
  END LOOP;
END $$;
-- The replaced functions keep production's grants (CREATE OR REPLACE keeps
-- the ACL); restate the intended ones.
REVOKE ALL ON FUNCTION public.enqueue_main_message_notification_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.claim_main_message_notifications_v1(uuid, integer, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_channel_hub_attachment_access_target(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- ── Triggers ───────────────────────────────────────────────────────────────
-- BEFORE: "a_media_admission" sorts first on dm_messages/verse_chat_messages
-- (before a_thread_commit_order, so commit order sees the envelope) and after
-- "a_client_operation_guard" (migration 10) on main_messages; it only reads
-- before it writes its own new admission row, so it takes no row lock ahead of
-- the conversation lock.
DROP TRIGGER IF EXISTS a_media_admission ON public.main_messages;
CREATE TRIGGER a_media_admission BEFORE INSERT OR UPDATE ON public.main_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_hold_v1();
DROP TRIGGER IF EXISTS a_media_admission ON public.dm_messages;
CREATE TRIGGER a_media_admission BEFORE INSERT OR UPDATE ON public.dm_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_hold_v1();
DROP TRIGGER IF EXISTS a_media_admission ON public.verse_chat_messages;
CREATE TRIGGER a_media_admission BEFORE INSERT OR UPDATE ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_hold_v1();
-- AFTER: first among AFTER triggers, so the state row exists before the
-- notification, invalidation and reference triggers run.
DROP TRIGGER IF EXISTS a_media_admission_record ON public.main_messages;
CREATE TRIGGER a_media_admission_record AFTER INSERT OR UPDATE ON public.main_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_record_v1();
DROP TRIGGER IF EXISTS a_media_admission_record ON public.dm_messages;
CREATE TRIGGER a_media_admission_record AFTER INSERT OR UPDATE ON public.dm_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_record_v1();
DROP TRIGGER IF EXISTS a_media_admission_record ON public.verse_chat_messages;
CREATE TRIGGER a_media_admission_record AFTER INSERT OR UPDATE ON public.verse_chat_messages
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_record_v1();
DROP TRIGGER IF EXISTS a_media_admission_attachment ON public.channel_hub_message_attachments;
CREATE TRIGGER a_media_admission_attachment AFTER INSERT ON public.channel_hub_message_attachments
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_hub_attachment_hold_v1();
DROP TRIGGER IF EXISTS media_safety_admission_job ON public.media_admissions;
CREATE TRIGGER media_safety_admission_job AFTER INSERT OR UPDATE OF state ON public.media_admissions
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_job_v1();
DROP TRIGGER IF EXISTS media_safety_admission_supersede ON public.media_admissions;
CREATE TRIGGER media_safety_admission_supersede AFTER INSERT ON public.media_admissions
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_supersede_v1();
DROP TRIGGER IF EXISTS media_safety_write_guard ON public.media_admissions;
CREATE TRIGGER media_safety_write_guard BEFORE INSERT OR UPDATE ON public.media_admissions
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_admission_write_guard_v1();
DROP TRIGGER IF EXISTS media_safety_release_guard ON public.moderation_subject_state;
CREATE TRIGGER media_safety_release_guard BEFORE UPDATE ON public.moderation_subject_state
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_release_guard_v1();
DROP TRIGGER IF EXISTS media_safety_held_target ON public.inbox_events;
CREATE TRIGGER media_safety_held_target BEFORE INSERT ON public.inbox_events
  FOR EACH ROW EXECUTE FUNCTION public.media_safety_held_target_v1();

-- The API (PostgREST, service_role) admits slot media itself; the guard above
-- decides what an insert may contain. No UPDATE or DELETE: decisions go through
-- the media_safety_* functions.
GRANT INSERT ON TABLE public.media_admissions TO service_role;

COMMIT;
