-- PLATFORM-SWEEP 15 (CS-1 chunk 2a, PS-SAFE-API-906, P0): pipeline L2 (the nudity check) sees the
-- part images pipeline L1 matched -- the pages and images of a PDF, the artwork of an audio file and the
-- cover pictures of a video -- so a PDF no longer waits for a person only because nothing automated
-- could read it, and a positive part blocks the whole upload.
--
-- What it adds:
--   * media_scan_part_sets / media_scan_parts: which stored part images belong to which uploaded file
--     (bucket, key and sha256 of the exact bytes). Rows only through register_media_scan_parts_v1
--     (service_role), which checks that the parent is this owner's registered upload with those bytes and
--     that every part is this owner's stored, private image/jpeg upload stage created for that parent
--     (intended_use 'scan_part:<parent sha256>', authority owned, audience owner).
--   * media_safety_expand_parts_v1: in the admission builder, a pdf/audio/video object with a registered
--     set whose parts are ALL still stored gets its parts appended as image objects (partBucket, partKey,
--     sha256, partOf, partKind, partOrdinal); a pdf/audio parent is marked coveredByParts and is no
--     longer an unsupported class. A missing, incomplete or expired set changes nothing for a pdf/audio
--     object: it is held for a person exactly as before. An incomplete video set lists its parts without
--     a location (partUnavailable), which the worker can never read, so that video is held for a person
--     too (fail closed; a video's covers are never silently skipped). Audio with no picture registers no set.
--   * media_safety_build_admission_v1 (SENSITIVE: the hold builder every media message goes through):
--     the reviewed text of MEDIA_SAFETY 04 with exactly two statements changed (the expansion call and
--     the class list that ignores covered parents). Replaced only when the live definition is exactly the
--     reviewed one (md5 aef433f5a9ec2b9f6ca58b450c27789e, read 30 Oct: evidence/catalog/cs1-parts-
--     prereq-results.json) or already this version; otherwise the migration stops.
--
-- Why the part fields are not objectId/objectKey: the stage cleaner keeps (15) and the slot release
-- publishes (07) the stages an admission names by objectId/objectKey. Part images are scan inputs only,
-- so they must stay transient: they are never published, never referenced by content, and the normal
-- cleaner removes them 24 hours after their reservation. As owned objects they are also removed by the
-- account purge (owned_media_objects). No reader serves them to anyone but the uploader's own owned-media
-- authority, and no content row ever names them.
--
-- Grants: both tables RLS on, nothing for PUBLIC/anon/authenticated, SELECT for service_role; the three
-- registration and expansion functions EXECUTE for service_role only; the builder for no API role. Deletion: media_scan_part_sets.owner_user_id -> rora ON DELETE
-- CASCADE (classified in roraArch/contracts/accountDeletion.js), parts cascade from their set and from
-- their stage.
-- Lock and backfill: two new tables, one replaced function; no rows rewritten, no backfill. Live has no
-- PDF or audio admission at all (30 Oct, count 0).
-- Rollback: PLATFORM_SWEEP_2026-10-30_15_scan_parts.rollback.sql restores the reviewed builder text and
-- drops the registry (transient scan metadata only; the part stages are then cleaned as usual).
-- Apply with: psql -v ON_ERROR_STOP=1 -f PLATFORM_SWEEP_2026-10-30_15_scan_parts.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

DO $$
DECLARE cur text;
BEGIN
  IF to_regprocedure('public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text)') IS NULL
     OR to_regclass('public.media_upload_stages') IS NULL OR to_regclass('public.channel_hub_attachment_stages') IS NULL THEN
    RAISE EXCEPTION 'scan_parts prerequisite missing: media_safety_build_admission_v1, media_upload_stages or channel_hub_attachment_stages';
  END IF;
  cur := pg_get_functiondef('public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text)'::regprocedure);
  IF md5(replace(cur, chr(13), '')) <> 'aef433f5a9ec2b9f6ca58b450c27789e' AND position('PLATFORM-SWEEP 15 (CS-1' IN cur) = 0 THEN
    RAISE EXCEPTION 'media_safety_build_admission_v1 differs from the reviewed definition: re-read it and re-prove before applying 15';
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.media_scan_part_sets (
  parent_bucket text NOT NULL CONSTRAINT media_scan_part_sets_bucket CHECK (length(parent_bucket) BETWEEN 1 AND 100),
  parent_object_key text NOT NULL CONSTRAINT media_scan_part_sets_key CHECK (length(parent_object_key) BETWEEN 1 AND 1024),
  parent_sha256 text NOT NULL CONSTRAINT media_scan_part_sets_sha CHECK (parent_sha256 ~ '^[a-f0-9]{64}$'),
  owner_user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  parent_class text NOT NULL CONSTRAINT media_scan_part_sets_class CHECK (parent_class IN ('pdf', 'audio', 'video')),
  part_count integer NOT NULL CONSTRAINT media_scan_part_sets_count CHECK (part_count BETWEEN 1 AND 120),
  scanner text NOT NULL CONSTRAINT media_scan_part_sets_scanner CHECK (length(scanner) BETWEEN 1 AND 80),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (parent_bucket, parent_object_key, parent_sha256)
);
CREATE INDEX IF NOT EXISTS media_scan_part_sets_owner ON public.media_scan_part_sets (owner_user_id);
CREATE INDEX IF NOT EXISTS media_scan_part_sets_created ON public.media_scan_part_sets (created_at);

CREATE TABLE IF NOT EXISTS public.media_scan_parts (
  parent_bucket text NOT NULL,
  parent_object_key text NOT NULL,
  parent_sha256 text NOT NULL,
  ordinal smallint NOT NULL CONSTRAINT media_scan_parts_ordinal CHECK (ordinal BETWEEN 0 AND 119),
  part_stage_id uuid NOT NULL REFERENCES public.media_upload_stages(id) ON DELETE CASCADE,
  part_sha256 text NOT NULL CONSTRAINT media_scan_parts_sha CHECK (part_sha256 ~ '^[a-f0-9]{64}$'),
  kind text NOT NULL CONSTRAINT media_scan_parts_kind CHECK (kind IN ('pdf_page', 'pdf_image', 'pdf_thumbnail', 'pdf_stream', 'audio_artwork', 'video_cover')),
  PRIMARY KEY (parent_bucket, parent_object_key, parent_sha256, ordinal),
  CONSTRAINT media_scan_parts_stage UNIQUE (part_stage_id),
  CONSTRAINT media_scan_parts_set FOREIGN KEY (parent_bucket, parent_object_key, parent_sha256)
    REFERENCES public.media_scan_part_sets (parent_bucket, parent_object_key, parent_sha256) ON DELETE CASCADE
);

ALTER TABLE public.media_scan_part_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.media_scan_parts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.media_scan_part_sets, public.media_scan_parts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.media_scan_part_sets, public.media_scan_parts TO service_role;

-- Register the part images of one uploaded file (replaces an earlier set of the same bytes).
-- p_parts: [{stageId, sha256, kind}, ...] in scan order; ordinal = position.
CREATE OR REPLACE FUNCTION public.register_media_scan_parts_v1(p_owner bigint, p_parent_bucket text, p_parent_key text,
  p_parent_sha256 text, p_parent_class text, p_scanner text, p_parts jsonb)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE n integer; valid integer;
BEGIN
  IF p_owner IS NULL OR p_owner <= 0 OR coalesce(length(p_parent_bucket), 0) NOT BETWEEN 1 AND 100
     OR coalesce(length(p_parent_key), 0) NOT BETWEEN 1 AND 1024 OR coalesce(p_parent_sha256, '') !~ '^[a-f0-9]{64}$'
     OR coalesce(p_parent_class, '') NOT IN ('pdf', 'audio', 'video') OR coalesce(length(p_scanner), 0) NOT BETWEEN 1 AND 80
     OR jsonb_typeof(p_parts) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_scan_parts_invalid';
  END IF;
  n := jsonb_array_length(p_parts);
  IF n < 1 OR n > 120 OR EXISTS (SELECT 1 FROM jsonb_array_elements(p_parts) e
      WHERE jsonb_typeof(e) IS DISTINCT FROM 'object'
         OR coalesce(e ->> 'stageId', '') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         OR coalesce(e ->> 'sha256', '') !~ '^[a-f0-9]{64}$'
         OR coalesce(e ->> 'kind', '') NOT IN ('pdf_page', 'pdf_image', 'pdf_thumbnail', 'pdf_stream', 'audio_artwork', 'video_cover')) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_scan_parts_invalid';
  END IF;
  -- The parent is this owner's registered upload of exactly these bytes.
  IF NOT EXISTS (SELECT 1 FROM public.media_upload_stages s WHERE s.bucket = p_parent_bucket AND s.object_key = p_parent_key
                   AND s.sha256 = p_parent_sha256 AND s.owner_user_id = p_owner AND s.status IN ('stored', 'published'))
     AND NOT EXISTS (SELECT 1 FROM public.channel_hub_attachment_stages h WHERE h.storage_bucket = p_parent_bucket
                   AND h.storage_object_key = p_parent_key AND h.sha256 = p_parent_sha256 AND h.actor_user_id = p_owner) THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_scan_parent_unknown';
  END IF;
  -- Every part: a distinct stored private image/jpeg stage of this owner, created for this parent, with that digest.
  SELECT count(DISTINCT st.id) INTO valid
    FROM jsonb_array_elements(p_parts) e
    JOIN public.media_upload_stages st ON st.id = (e ->> 'stageId')::uuid
   WHERE st.owner_user_id = p_owner AND st.status = 'stored' AND st.sha256 = e ->> 'sha256' AND st.mime_type = 'image/jpeg'
     AND st.authority = 'owned' AND st.intended_audience = 'owner' AND st.intended_use = 'scan_part:' || p_parent_sha256
     AND st.bucket = p_parent_bucket;
  IF valid <> n THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'media_scan_part_unknown';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('media-scan-parts:' || p_parent_bucket || ':' || p_parent_key || ':' || p_parent_sha256, 0));
  DELETE FROM public.media_scan_part_sets
   WHERE parent_bucket = p_parent_bucket AND parent_object_key = p_parent_key AND parent_sha256 = p_parent_sha256;
  INSERT INTO public.media_scan_part_sets (parent_bucket, parent_object_key, parent_sha256, owner_user_id, parent_class, part_count, scanner)
  VALUES (p_parent_bucket, p_parent_key, p_parent_sha256, p_owner, p_parent_class, n, p_scanner);
  INSERT INTO public.media_scan_parts (parent_bucket, parent_object_key, parent_sha256, ordinal, part_stage_id, part_sha256, kind)
  SELECT p_parent_bucket, p_parent_key, p_parent_sha256, (x.i - 1)::smallint, (x.e ->> 'stageId')::uuid, x.e ->> 'sha256', x.e ->> 'kind'
    FROM jsonb_array_elements(p_parts) WITH ORDINALITY x(e, i);
  -- Sets whose part stages are long gone (the cleaner deletes cleaned stages after 30 days) are removed.
  DELETE FROM public.media_scan_part_sets x WHERE x.ctid IN (
    SELECT y.ctid FROM public.media_scan_part_sets y
     WHERE y.created_at < clock_timestamp() - interval '31 days'
       AND NOT EXISTS (SELECT 1 FROM public.media_scan_parts p WHERE p.parent_bucket = y.parent_bucket
                         AND p.parent_object_key = y.parent_object_key AND p.parent_sha256 = y.parent_sha256)
     LIMIT 100);
  RETURN jsonb_build_object('registered', n);
END $$;

-- An admission's objects with every registered, complete and still-stored part set expanded.
CREATE OR REPLACE FUNCTION public.media_safety_expand_parts_v1(p_objects jsonb, p_owner bigint)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE o jsonb; kept jsonb := '[]'::jsonb; added jsonb := '[]'::jsonb; s public.media_scan_part_sets; parts jsonb; n integer;
BEGIN
  IF jsonb_typeof(p_objects) IS DISTINCT FROM 'array' THEN RETURN p_objects; END IF;
  FOR o IN SELECT e FROM jsonb_array_elements(p_objects) e LOOP
    s := NULL;
    IF p_owner IS NOT NULL AND jsonb_typeof(o) = 'object' AND o ->> 'class' IN ('pdf', 'audio', 'video')
       AND coalesce(o ->> 'sha256', '') ~ '^[a-f0-9]{64}$' AND nullif(o ->> 'bucket', '') IS NOT NULL AND nullif(o ->> 'objectKey', '') IS NOT NULL THEN
      SELECT * INTO s FROM public.media_scan_part_sets x
       WHERE x.parent_bucket = o ->> 'bucket' AND x.parent_object_key = o ->> 'objectKey' AND x.parent_sha256 = o ->> 'sha256'
         AND x.owner_user_id = p_owner AND x.parent_class = o ->> 'class';
    END IF;
    IF s.parent_sha256 IS NOT NULL THEN
      SELECT count(*)::integer,
             coalesce(jsonb_agg(jsonb_build_object('partBucket', st.bucket, 'partKey', st.object_key, 'sha256', st.sha256,
               'mime', 'image/jpeg', 'class', 'image', 'bytes', st.size_bytes, 'partOf', s.parent_sha256,
               'partKind', p.kind, 'partOrdinal', p.ordinal) ORDER BY p.ordinal), '[]'::jsonb)
        INTO n, parts
        FROM public.media_scan_parts p JOIN public.media_upload_stages st ON st.id = p.part_stage_id
       WHERE p.parent_bucket = s.parent_bucket AND p.parent_object_key = s.parent_object_key AND p.parent_sha256 = s.parent_sha256
         AND st.status = 'stored' AND st.owner_user_id = p_owner AND st.sha256 = p.part_sha256 AND st.mime_type = 'image/jpeg'
         AND st.intended_use = 'scan_part:' || s.parent_sha256 AND st.expires_at > clock_timestamp();
      -- Every registered part must still be there; otherwise nothing is claimed (the object is held for a person).
      IF n = s.part_count THEN
        o := o || CASE WHEN o ->> 'class' IN ('pdf', 'audio') THEN jsonb_build_object('coveredByParts', n) ELSE jsonb_build_object('parts', n) END;
        added := added || parts;
      ELSIF o ->> 'class' = 'video' THEN
        -- A video is screened on its frames either way, so "as before" would leave its covers unchecked.
        -- Fail closed instead: list every registered part WITHOUT a location (partUnavailable), which the
        -- worker can never fetch, so the admission is held for a person (chunk 2c).
        SELECT coalesce(jsonb_agg(jsonb_build_object('sha256', p.part_sha256, 'mime', 'image/jpeg', 'class', 'image',
                 'partOf', s.parent_sha256, 'partKind', p.kind, 'partOrdinal', p.ordinal, 'partUnavailable', true) ORDER BY p.ordinal), '[]'::jsonb)
          INTO parts
          FROM public.media_scan_parts p
         WHERE p.parent_bucket = s.parent_bucket AND p.parent_object_key = s.parent_object_key AND p.parent_sha256 = s.parent_sha256;
        IF jsonb_array_length(parts) = 0 THEN
          parts := jsonb_build_array(jsonb_build_object('sha256', NULL, 'mime', 'image/jpeg', 'class', 'image',
                     'partOf', s.parent_sha256, 'partKind', 'video_cover', 'partOrdinal', 0, 'partUnavailable', true));
        END IF;
        o := o || jsonb_build_object('parts', s.part_count, 'partsUnavailable', true);
        added := added || parts;
      END IF;
    END IF;
    kept := kept || jsonb_build_array(o);
  END LOOP;
  RETURN kept || added;
END $$;

-- The admission builder: MEDIA_SAFETY 04's reviewed text, two statements changed (marked).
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
  -- PLATFORM-SWEEP 15 (CS-1, PS-SAFE-API-906): a PDF, audio or video object whose scanned part images are
  -- registered and all still stored carries them as image objects (pipeline L2 screens exactly what L1
  -- matched); a PDF or audio object covered that way no longer counts as an unsupported class.
  objects := public.media_safety_expand_parts_v1(objects, p_owner);
  SELECT coalesce(array_agg(DISTINCT e ->> 'class'), '{}') INTO classes FROM jsonb_array_elements(objects) e WHERE NOT (e ? 'coveredByParts');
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

REVOKE ALL ON FUNCTION public.register_media_scan_parts_v1(bigint, text, text, text, text, text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_expand_parts_v1(jsonb, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_build_admission_v1(text, text, bigint, jsonb, integer, jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.register_media_scan_parts_v1(bigint, text, text, text, text, text, jsonb) TO service_role;
-- The expansion is read-only; service_role (the API) calls it for slot admissions, which the API writes itself
-- (Verse resources), so slots and messages use one expansion rule. The builder stays callable only by the hold
-- triggers (CREATE OR REPLACE keeps its existing ACL; MEDIA_SAFETY 04 restated the same revoke).
GRANT EXECUTE ON FUNCTION public.media_safety_expand_parts_v1(jsonb, bigint) TO service_role;

COMMIT;
