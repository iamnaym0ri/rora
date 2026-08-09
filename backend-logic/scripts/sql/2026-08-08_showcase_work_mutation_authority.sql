-- Showcase Wall canonical logic/authority closure.
--
-- Two narrow additive functions:
--
--   1. public.mutate_showcase_work_v1 — one SECURITY DEFINER serialization point
--      for typed Showcase edit/feature operations. It rederives Verse ownership,
--      active membership and the active gallery_showcase.showcase_wall recipe
--      instance, fences the target post to the exact Verse, applies timestamp
--      CAS, replays a lost response by idempotency key, revalidates every
--      referenced Resource, enforces the zero-or-one Featured invariant
--      atomically, and appends the existing verse_audit_events row.
--
--   2. public.showcase_wall_summary_v1 — a read-only aggregate so wall counts,
--      Series facets and the Featured identity are computed over the WHOLE
--      Verse instead of the first page. It performs no writes.
--
-- Nothing here adds a table, column, index, role vocabulary or visibility
-- vocabulary. Author and disposable-fixture test only in this workstream.
-- Do not apply to a shared/production database in this execution.

-- ── 1. Typed mutation authority ──────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.mutate_showcase_work_v1(
  p_verse_id bigint,
  p_work_id bigint,
  p_actor_user_id bigint,
  p_expected_updated_at timestamptz,
  p_idempotency_key text,
  p_fingerprint text,
  p_operation text,
  p_patch jsonb
)
RETURNS TABLE(
  outcome text,
  replayed boolean,
  current_updated_at timestamptz,
  work jsonb,
  demoted_ids bigint[],
  audit_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_verse public.verses%ROWTYPE;
  v_post public.rora_posts%ROWTYPE;
  v_membership public.verse_memberships%ROWTYPE;
  v_instance public.verse_recipe_instances%ROWTYPE;
  v_showcase jsonb;
  v_next_showcase jsonb;
  v_next_metadata jsonb;
  v_patch_showcase jsonb;
  v_next_visibility text;
  v_now timestamptz;
  v_audit_id bigint;
  v_prior_audit public.verse_audit_events%ROWTYPE;
  v_result jsonb;
  v_resource_text text;
  v_resource_id uuid;
  v_keys text[];
  v_demoted bigint[] := ARRAY[]::bigint[];
  v_uuid_re constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$';
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0
     OR p_work_id IS NULL OR p_work_id <= 0
     OR p_actor_user_id IS NULL OR p_actor_user_id <= 0
     OR p_expected_updated_at IS NULL
     OR p_idempotency_key !~ v_uuid_re
     OR p_fingerprint !~ '^[0-9a-f]{64}$'
     OR p_operation NOT IN ('edit', 'feature')
     OR jsonb_typeof(COALESCE(p_patch, '{}'::jsonb)) IS DISTINCT FROM 'object'
  THEN
    RETURN QUERY SELECT 'invalid_request', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  -- The Verse row is BOTH the authority record and the serialization point for
  -- the Featured singleton. Locking it here means two concurrent feature
  -- attempts in one Verse can never interleave their demote/promote pair.
  SELECT * INTO v_verse
    FROM public.verses
   WHERE verse_id = p_verse_id
     AND owner_user_id = p_actor_user_id
     AND COALESCE(is_predefined, false) = false
     FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_membership
    FROM public.verse_memberships
   WHERE verse_id = p_verse_id
     AND user_id = p_actor_user_id
     AND status = 'active';
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'forbidden', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  SELECT * INTO v_instance
    FROM public.verse_recipe_instances
   WHERE verse_id = p_verse_id
     AND status = 'active'
     AND archetype_key = 'gallery_showcase'
     AND recipe_key = 'showcase_wall';
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  -- Work and Verse predicates share one lookup, so a guessed cross-Verse post id
  -- is indistinguishable from a missing id.
  SELECT * INTO v_post
    FROM public.rora_posts
   WHERE id = p_work_id
     AND verse_id = p_verse_id::text
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  v_showcase := CASE
    WHEN jsonb_typeof(v_post.metadata) = 'object'
      AND jsonb_typeof(v_post.metadata->'showcase') = 'object'
    THEN v_post.metadata->'showcase'
    ELSE NULL
  END;
  -- A generic Verse post that merely lives in a Showcase Verse is NOT a Work and
  -- can never be mutated through this boundary.
  IF v_showcase IS NULL OR v_showcase->>'kind' IS DISTINCT FROM 'work' THEN
    RETURN QUERY SELECT 'not_found', false, NULL::timestamptz, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  -- Replay precedes CAS: the response may have been lost after commit.
  SELECT * INTO v_prior_audit
    FROM public.verse_audit_events
   WHERE verse_id = p_verse_id
     AND actor_user_id = p_actor_user_id
     AND entity_type = 'showcase_work'
     AND entity_id = p_work_id::text
     AND metadata->>'idempotencyKey' = p_idempotency_key
   ORDER BY id DESC
   LIMIT 1;
  IF FOUND THEN
    IF v_prior_audit.metadata->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN
      RETURN QUERY SELECT 'idempotency_mismatch', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT 'accepted', true,
      (v_prior_audit.metadata->'result'->>'updatedAt')::timestamptz,
      v_prior_audit.metadata->'result', v_demoted, v_prior_audit.id::bigint;
    RETURN;
  END IF;

  IF v_post.updated_at IS DISTINCT FROM p_expected_updated_at THEN
    RETURN QUERY SELECT 'stale_write', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  SELECT COALESCE(array_agg(key ORDER BY key), ARRAY[]::text[]) INTO v_keys
    FROM jsonb_object_keys(COALESCE(p_patch, '{}'::jsonb)) AS key;
  IF p_operation = 'feature' AND v_keys <> ARRAY['featured']::text[] THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  ELSIF p_operation = 'edit' AND v_keys <> ARRAY['showcase','visibility']::text[] THEN
    RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
    RETURN;
  END IF;

  v_next_showcase := v_showcase;
  v_next_visibility := v_post.visibility;

  IF p_operation = 'feature' THEN
    IF jsonb_typeof(p_patch->'featured') <> 'boolean' THEN
      RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
      RETURN;
    END IF;
    -- EXACTLY ONE semantic coordinate changes. `visibility` is not in the patch
    -- vocabulary for this operation at all, so featuring a Members/Private Work
    -- structurally cannot publish it (SW-R01).
    v_next_showcase := jsonb_set(v_showcase, '{featured}', p_patch->'featured', true);
  ELSE
    v_patch_showcase := p_patch->'showcase';
    IF jsonb_typeof(v_patch_showcase) <> 'object'
       OR jsonb_typeof(p_patch->'visibility') <> 'string'
       OR p_patch->>'visibility' NOT IN ('public', 'followers', 'members', 'private', 'owner_only')
       OR v_patch_showcase->>'kind' IS DISTINCT FROM 'work'
       OR COALESCE(length(btrim(v_patch_showcase->>'title')), 0) = 0
    THEN
      RETURN QUERY SELECT 'invalid_request', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
      RETURN;
    END IF;
    -- `featured` and `publishedAt` are server-owned lifecycle coordinates: an
    -- edit can never promote itself to lead or rewrite publication history.
    v_next_showcase := (v_patch_showcase - 'featured' - 'publishedAt')
      || jsonb_build_object(
           'featured', COALESCE(v_showcase->'featured', 'false'::jsonb),
           'publishedAt', v_showcase->'publishedAt'
         );
    v_next_visibility := p_patch->>'visibility';
  END IF;

  -- Every referenced Resource is revalidated against current same-Verse, active,
  -- moderation-clean truth INSIDE this transaction. `coverResourceId` is the
  -- canonical main-media identity, so a removed or moderated image fails the
  -- write rather than silently detaching the work's picture.
  IF p_operation = 'edit' THEN
    FOR v_resource_text IN
      SELECT value FROM jsonb_array_elements_text(COALESCE(v_next_showcase->'resourceIds', '[]'::jsonb))
    LOOP
      IF v_resource_text !~* v_uuid_re THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
        RETURN;
      END IF;
      v_resource_id := v_resource_text::uuid;
      PERFORM 1 FROM public.verse_resources
       WHERE id = v_resource_id AND verse_id = p_verse_id
         AND status = 'active' AND moderation_status = 'clean';
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
        RETURN;
      END IF;
    END LOOP;
    v_resource_text := NULLIF(v_next_showcase->>'coverResourceId', '');
    IF v_resource_text IS NOT NULL THEN
      IF v_resource_text !~* v_uuid_re THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
        RETURN;
      END IF;
      v_resource_id := v_resource_text::uuid;
      PERFORM 1 FROM public.verse_resources
       WHERE id = v_resource_id AND verse_id = p_verse_id
         AND status = 'active' AND moderation_status = 'clean'
         AND resource_type = 'image';
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'dependency_failure', false, v_post.updated_at, NULL::jsonb, v_demoted, NULL::bigint;
        RETURN;
      END IF;
    END IF;
  END IF;

  v_now := clock_timestamp();

  -- ── Featured singleton ────────────────────────────────────────────────────
  -- Zero-or-one lead Work per Verse. Promotion demotes every other featured Work
  -- in the same statement, under the Verse lock taken above, so two concurrent
  -- promotions serialize into one valid singleton and never leave two leads.
  IF (v_next_showcase->>'featured') = 'true' THEN
    WITH demoted AS (
      UPDATE public.rora_posts
         SET metadata = jsonb_set(metadata, '{showcase,featured}', 'false'::jsonb, true),
             updated_at = v_now
       WHERE verse_id = p_verse_id::text
         AND id <> p_work_id
         AND metadata->'showcase'->>'kind' = 'work'
         AND metadata->'showcase'->>'featured' = 'true'
      RETURNING id
    )
    SELECT COALESCE(array_agg(id ORDER BY id), ARRAY[]::bigint[]) INTO v_demoted FROM demoted;
  END IF;

  v_next_metadata := jsonb_set(v_post.metadata, '{showcase}', v_next_showcase, true);
  UPDATE public.rora_posts
     SET metadata = v_next_metadata,
         visibility = v_next_visibility,
         updated_at = v_now
   WHERE id = p_work_id AND verse_id = p_verse_id::text;
  IF NOT FOUND THEN RAISE EXCEPTION 'Showcase work coordinate disappeared'; END IF;

  v_result := jsonb_build_object(
    'id', p_work_id::text,
    'showcase', v_next_showcase,
    'visibility', v_next_visibility,
    'demotedIds', to_jsonb(v_demoted),
    'updatedAt', v_now
  );
  INSERT INTO public.verse_audit_events(
    verse_id, actor_user_id, event_type, entity_type, entity_id, summary, metadata
  ) VALUES (
    p_verse_id, p_actor_user_id, 'showcase.work.' || p_operation,
    'showcase_work', p_work_id::text, 'Showcase work ' || p_operation,
    jsonb_build_object(
      'operation', p_operation,
      'idempotencyKey', p_idempotency_key,
      'fingerprint', p_fingerprint,
      'result', v_result
    )
  ) RETURNING id::bigint INTO v_audit_id;

  RETURN QUERY SELECT 'accepted', false, v_now, v_result, v_demoted, v_audit_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.mutate_showcase_work_v1(
  bigint,bigint,bigint,timestamptz,text,text,text,jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_showcase_work_v1(
  bigint,bigint,bigint,timestamptz,text,text,text,jsonb
) TO service_role;

COMMENT ON FUNCTION public.mutate_showcase_work_v1(
  bigint,bigint,bigint,timestamptz,text,text,text,jsonb
) IS 'Canonical Showcase owner mutation boundary: CAS, idempotency, Resource revalidation, atomic zero-or-one Featured, visibility preservation, and atomic audit.';

-- ── 2. Whole-Verse read aggregate ────────────────────────────────────────────
--
-- The recipe read model pages Works, but wall counts, Series facets and the
-- Featured identity must describe the WHOLE Verse, not the loaded page. This
-- function is STABLE and writes nothing: a Wall GET has no side effects.

CREATE OR REPLACE FUNCTION public.showcase_wall_summary_v1(
  p_verse_id bigint,
  p_viewer_scope text
)
RETURNS TABLE(
  work_count integer,
  featured_work_id bigint,
  featured_overflow integer,
  series jsonb
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
  WITH scope AS (
    SELECT CASE lower(COALESCE(p_viewer_scope, 'public'))
             WHEN 'owner'  THEN ARRAY['public','followers','members','private','owner_only']
             WHEN 'member' THEN ARRAY['public','followers','members']
             ELSE ARRAY['public']
           END AS visibilities
  ),
  works AS (
    SELECT p.id,
           NULLIF(btrim(p.metadata->'showcase'->>'series'), '') AS series_label,
           (p.metadata->'showcase'->>'featured') = 'true' AS featured,
           COALESCE(NULLIF(p.metadata->'showcase'->>'displayOrder', '')::numeric, 'Infinity'::numeric) AS display_order,
           p.created_at
      FROM public.rora_posts p, scope s
     WHERE p.verse_id = p_verse_id::text
       AND p.metadata->'showcase'->>'kind' = 'work'
       AND p.visibility = ANY (s.visibilities)
  ),
  facets AS (
    SELECT jsonb_agg(
             jsonb_build_object('series', series_label, 'count', n)
             ORDER BY n DESC, series_label ASC
           ) AS value
      FROM (
        SELECT series_label, count(*)::integer AS n
          FROM works
         WHERE series_label IS NOT NULL
         GROUP BY series_label
      ) grouped
  )
  SELECT
    (SELECT count(*)::integer FROM works),
    (SELECT id FROM works WHERE featured ORDER BY display_order ASC, created_at DESC, id DESC LIMIT 1),
    (SELECT GREATEST(count(*)::integer - 1, 0) FROM works WHERE featured),
    COALESCE((SELECT value FROM facets), '[]'::jsonb);
$function$;

REVOKE ALL ON FUNCTION public.showcase_wall_summary_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.showcase_wall_summary_v1(bigint, text) TO service_role;

COMMENT ON FUNCTION public.showcase_wall_summary_v1(bigint, text)
  IS 'Read-only Showcase wall aggregate: viewer-scoped work count, Featured identity, residual featured overflow, and Series facets over the whole Verse.';

NOTIFY pgrst, 'reload schema';
