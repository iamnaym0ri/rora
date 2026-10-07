-- Media safety 01: the admission ledger (IMPLEMENTATION-CONTRACTS.md §3.1).
--
-- One row per (subject, revision): which exact objects a submission carries,
-- which capabilities the policy requires for them, what the checks found and
-- who decided. Recipients never see a held subject; this table is the single
-- record the worker, the release path and the human decision paths agree on.
--
--   * state: checking | awaiting_review | refused | released | cancelled | superseded
--   * origin: 'api' (the API sent mediaAdmission metadata) or 'db_default'
--     (the insert trigger derived it from attachment references because no
--     metadata came with the row, e.g. an older API build) -- lead addendum.
--   * human_decision: {actor, decision, revision, at}; binds only that revision.
--   * pending_target: slot surfaces (profile picture, banner, Verse picture,
--     board cover, Verse visual, Resource, Main group avatar) carry the value
--     to install at release.
--
-- Also: four small helpers the later migrations share (media class from MIME,
-- capabilities required by a set of classes, the restricted child-safety
-- code set, the revision digest).
--
-- Access: RLS on, no policy (service_role and the table owner bypass RLS);
-- anon/authenticated have nothing; service_role may SELECT. Writes go through
-- the SECURITY DEFINER functions of 03/06/07/08. The production default ACL
-- for tables created by `postgres` in public grants only to postgres itself,
-- so every grant here is explicit.
--
-- Data: new table only; no existing row is read or written.
-- Rollback: MEDIA_SAFETY_2026-10-06_01_media_admissions.rollback.sql
-- Apply with: psql -v ON_ERROR_STOP=1 -f MEDIA_SAFETY_2026-10-06_01_media_admissions.sql   (idempotent)

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';

CREATE TABLE IF NOT EXISTS public.media_admissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL CHECK (subject_type IN (
    'post','comment','seed_asset','main_dm_message','verse_dm_message','verse_chat_message',
    'user_profile','verse_profile','board_cover','verse_visual','verse_resource','main_group_avatar')),
  subject_id text NOT NULL CHECK (length(subject_id) BETWEEN 1 AND 200),
  revision text NOT NULL CHECK (revision ~ '^[0-9a-f]{64}$'),
  owner_user_id bigint,
  state text NOT NULL DEFAULT 'checking' CHECK (state IN ('checking','awaiting_review','refused','released','cancelled','superseded')),
  origin text NOT NULL DEFAULT 'api' CHECK (origin IN ('api','db_default')),
  required_capabilities text[] NOT NULL DEFAULT '{}'::text[],
  objects jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(objects) = 'array'),
  policy_version_id uuid,
  mapping_version text,
  assessment jsonb CHECK (assessment IS NULL OR jsonb_typeof(assessment) = 'object'),
  hold_reason text CHECK (hold_reason IS NULL OR length(hold_reason) <= 80),
  human_decision jsonb CHECK (human_decision IS NULL OR jsonb_typeof(human_decision) = 'object'),
  pending_target jsonb,
  admitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  decided_at timestamptz,
  released_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT media_admissions_subject_revision_key UNIQUE (subject_type, subject_id, revision),
  -- A released admission says when (a later supersede keeps the time it was released).
  CONSTRAINT media_admissions_released_has_time CHECK (state <> 'released' OR released_at IS NOT NULL),
  -- NULL-safe: cardinality() of an empty array is 0, never NULL.
  CONSTRAINT media_admissions_capabilities_known CHECK (required_capabilities <@ ARRAY[
    'suitability.image','suitability.video','child_safety.known_image','child_safety.known_video','child_safety.priority']::text[])
);

CREATE INDEX IF NOT EXISTS media_admissions_subject_idx ON public.media_admissions (subject_type, subject_id, admitted_at DESC);
CREATE INDEX IF NOT EXISTS media_admissions_open_idx ON public.media_admissions (state, admitted_at) WHERE state IN ('checking','awaiting_review');
CREATE INDEX IF NOT EXISTS media_admissions_owner_idx ON public.media_admissions (owner_user_id);

ALTER TABLE public.media_admissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.media_admissions FROM PUBLIC;
REVOKE ALL ON TABLE public.media_admissions FROM anon, authenticated;
GRANT SELECT ON TABLE public.media_admissions TO service_role;

COMMENT ON TABLE public.media_admissions IS
  'Media admission ledger (media safety contract 3.1). One row per subject revision. Held until media_safety_release_v1.';

-- Class from the authoritative stage MIME (contract §1). gif/webp may be
-- animated; the worker decides that from the decoder, so both are `image` here.
CREATE OR REPLACE FUNCTION public.media_safety_media_class_v1(p_mime text)
 RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $$
  SELECT CASE
    WHEN lower(btrim(coalesce(p_mime,''))) IN ('image/jpeg','image/jpg','image/png','image/webp','image/gif') THEN 'image'
    WHEN lower(btrim(coalesce(p_mime,''))) IN ('video/mp4','video/quicktime','video/webm') THEN 'video'
    WHEN lower(btrim(coalesce(p_mime,''))) LIKE 'audio/%' THEN 'audio'
    WHEN lower(btrim(coalesce(p_mime,''))) = 'application/pdf' THEN 'pdf'
    WHEN lower(btrim(coalesce(p_mime,''))) LIKE 'text/%' THEN 'text'
    ELSE 'unknown' END
$$;

-- Launch policy mediaSafety.v1: image -> suitability.image, video -> suitability.video.
-- Nothing is required for audio/pdf/text/unknown because nothing can screen
-- them; such an admission is held for a human (awaiting_review), never released automatically.
CREATE OR REPLACE FUNCTION public.media_safety_required_capabilities_v1(p_classes text[])
 RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $$
  SELECT coalesce(array_agg(DISTINCT c ORDER BY c), '{}'::text[]) FROM (
    SELECT CASE k WHEN 'image' THEN 'suitability.image' WHEN 'animated_image' THEN 'suitability.image'
                  WHEN 'video' THEN 'suitability.video' END c
      FROM unnest(coalesce(p_classes,'{}'::text[])) k) x
   WHERE c IS NOT NULL
$$;

-- Contract §2: the one restricted child-safety code set. Clear guards, queue
-- filters and byte withholding all use this list.
CREATE OR REPLACE FUNCTION public.media_safety_restricted_codes_v1()
 RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $$ SELECT ARRAY['csam','csam_match','csam_uncertain','csam_suspected_derived','child_safety_review_priority']::text[] $$;

-- Revision: sha256 over the sorted object digests (or, where a digest is not
-- known, the storage location) and the text revision. Same inputs, same value.
CREATE OR REPLACE FUNCTION public.media_safety_revision_v1(p_objects jsonb, p_text_digest text)
 RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE
 SET search_path TO 'pg_catalog'
AS $$
  SELECT encode(sha256(convert_to(jsonb_build_object(
    'objects', coalesce((SELECT jsonb_agg(k ORDER BY k) FROM (
        SELECT coalesce(o->>'sha256', 'loc:' || coalesce(o->>'bucket','') || '/' || coalesce(o->>'objectKey',''), 'ref:' || coalesce(o->>'ref','')) k
          FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_objects)='array' THEN p_objects ELSE '[]'::jsonb END) o) d), '[]'::jsonb),
    'text', coalesce(p_text_digest,''))::text, 'UTF8')), 'hex')
$$;

REVOKE ALL ON FUNCTION public.media_safety_media_class_v1(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_required_capabilities_v1(text[]) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_restricted_codes_v1() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.media_safety_revision_v1(jsonb, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.media_safety_media_class_v1(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_required_capabilities_v1(text[]) TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_restricted_codes_v1() TO service_role;
GRANT EXECUTE ON FUNCTION public.media_safety_revision_v1(jsonb, text) TO service_role;

COMMIT;
