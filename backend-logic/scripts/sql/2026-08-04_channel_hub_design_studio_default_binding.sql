-- Channel Hub Design Studio default binding at canonical recipe-instance birth.
--
-- This replaces the existing creation RPC without changing its signature or
-- response contract. The backend remains the sole source of recipe identity
-- and initial runtime flags; this function only persists those server-derived
-- flags in the same transaction that creates the recipe instance. Existing
-- callers that omit runtime_flags continue to persist an empty object.

BEGIN;

CREATE OR REPLACE FUNCTION public.create_verse_with_recipe_instance(
  p_owner_user_id bigint,
  p_slug text,
  p_template_key text,
  p_visibility text,
  p_status text,
  p_is_predefined boolean,
  p_builder_config jsonb,
  p_compiled_payload jsonb,
  p_payload_version integer,
  p_governance jsonb,
  p_recipe_identity jsonb,
  p_room_seeds jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_verse_id           bigint;
  v_recipe_instance_id uuid;
  v_room               jsonb;
  v_channel            jsonb;
  v_room_id             bigint;
  v_channel_id          bigint;
  v_room_ids            bigint[] := array[]::bigint[];
  v_channel_ids         bigint[] := array[]::bigint[];
  v_room_idx            integer := 0;
  v_channel_idx         integer := 0;
  v_runtime_flags       jsonb;
BEGIN
  INSERT INTO public.verses (
    owner_user_id, slug, template_key, visibility, status,
    is_predefined, builder_config, compiled_payload,
    payload_version, governance
  ) VALUES (
    p_owner_user_id, p_slug, p_template_key, p_visibility, p_status,
    COALESCE(p_is_predefined, false), COALESCE(p_builder_config, '{}'::jsonb),
    COALESCE(p_compiled_payload, '{}'::jsonb),
    COALESCE(p_payload_version, 1),
    COALESCE(p_governance, '{}'::jsonb)
  )
  RETURNING verse_id INTO v_verse_id;

  IF p_recipe_identity IS NOT NULL
     AND (p_recipe_identity ? 'recipe_key')
     AND char_length(COALESCE(p_recipe_identity ->> 'recipe_key', '')) > 0 THEN
    v_runtime_flags := COALESCE(p_recipe_identity -> 'runtime_flags', '{}'::jsonb);
    IF jsonb_typeof(v_runtime_flags) <> 'object' THEN
      RAISE EXCEPTION USING
        ERRCODE = '22023',
        MESSAGE = 'recipe instance runtime_flags must be an object';
    END IF;

    INSERT INTO public.verse_recipe_instances (
      verse_id, archetype_key, recipe_key, variant_key, mode_key,
      starter_key, recipe_version, catalog_version, compiled_recipe_hash,
      status, created_by, source_builder_config, compiled_recipe_snapshot,
      design_profile, runtime_flags, drift_state
    ) VALUES (
      v_verse_id,
      p_recipe_identity ->> 'archetype_key',
      p_recipe_identity ->> 'recipe_key',
      p_recipe_identity ->> 'variant_key',
      p_recipe_identity ->> 'mode_key',
      p_recipe_identity ->> 'starter_key',
      COALESCE(p_recipe_identity ->> 'recipe_version', '1'),
      p_recipe_identity ->> 'catalog_version',
      p_recipe_identity ->> 'compiled_recipe_hash',
      'active', p_owner_user_id,
      COALESCE(p_builder_config, '{}'::jsonb),
      COALESCE(p_compiled_payload -> 'manifest' -> 'recipe', '{}'::jsonb),
      COALESCE(p_recipe_identity -> 'design_profile', '{}'::jsonb),
      v_runtime_flags,
      '{}'::jsonb
    )
    RETURNING id INTO v_recipe_instance_id;
  END IF;

  IF jsonb_typeof(p_room_seeds) = 'array' THEN
    FOR v_room IN
      SELECT * FROM jsonb_array_elements(COALESCE(p_room_seeds, '[]'::jsonb))
    LOOP
      INSERT INTO public.verse_chat_rooms (
        verse_id, name, topic, is_private, created_by, sort_index,
        recipe_instance_id, recipe_origin_key, recipe_origin_kind
      ) VALUES (
        v_verse_id,
        substr(COALESCE(v_room ->> 'name', 'main'), 1, 40),
        substr(COALESCE(v_room ->> 'topic', ''), 1, 200),
        COALESCE((v_room ->> 'is_private')::boolean, false),
        p_owner_user_id,
        v_room_idx,
        v_recipe_instance_id,
        v_room ->> 'recipe_origin_key',
        v_room ->> 'recipe_origin_kind'
      )
      RETURNING id INTO v_room_id;
      v_room_ids := array_append(v_room_ids, v_room_id);
      v_room_idx := v_room_idx + 1;
      v_channel_idx := 0;

      IF jsonb_typeof(v_room -> 'channels') = 'array' THEN
        FOR v_channel IN SELECT * FROM jsonb_array_elements(v_room -> 'channels')
        LOOP
          INSERT INTO public.verse_chat_channels (
            room_id, verse_id, slug, name, kind, topic,
            write_policy, read_policy, posting_mode, sort_index,
            created_by, recipe_instance_id, recipe_origin_key, recipe_origin_kind
          ) VALUES (
            v_room_id, v_verse_id,
            substr(COALESCE(v_channel ->> 'slug', ''), 1, 40),
            substr(COALESCE(v_channel ->> 'name', v_channel ->> 'slug', ''), 1, 40),
            substr(COALESCE(v_channel ->> 'kind', 'text'), 1, 24),
            v_channel ->> 'topic',
            COALESCE(v_channel ->> 'write_policy', 'members'),
            COALESCE(v_channel ->> 'read_policy', 'members'),
            COALESCE(v_channel ->> 'posting_mode', 'free'),
            v_channel_idx,
            p_owner_user_id,
            v_recipe_instance_id,
            COALESCE(v_channel ->> 'recipe_origin_key', v_channel ->> 'slug'),
            COALESCE(v_channel ->> 'recipe_origin_kind', 'starter_seed')
          )
          RETURNING id INTO v_channel_id;
          v_channel_ids := array_append(v_channel_ids, v_channel_id);
          v_channel_idx := v_channel_idx + 1;
        END LOOP;
      END IF;
    END LOOP;
  END IF;

  RETURN jsonb_build_object(
    'verse_id', v_verse_id,
    'recipe_instance_id', v_recipe_instance_id,
    'room_ids', v_room_ids,
    'channel_ids', v_channel_ids
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.create_verse_with_recipe_instance(
  bigint, text, text, text, text, boolean, jsonb, jsonb, integer, jsonb, jsonb, jsonb
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.create_verse_with_recipe_instance(
  bigint, text, text, text, text, boolean, jsonb, jsonb, integer, jsonb, jsonb, jsonb
) FROM anon;
REVOKE ALL ON FUNCTION public.create_verse_with_recipe_instance(
  bigint, text, text, text, text, boolean, jsonb, jsonb, integer, jsonb, jsonb, jsonb
) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.create_verse_with_recipe_instance(
  bigint, text, text, text, text, boolean, jsonb, jsonb, integer, jsonb, jsonb, jsonb
) TO service_role;

COMMENT ON FUNCTION public.create_verse_with_recipe_instance(
  bigint, text, text, text, text, boolean, jsonb, jsonb, integer, jsonb, jsonb, jsonb
) IS 'Atomic Verse/recipe-instance creation; persists server-derived initial runtime flags.';

COMMIT;
