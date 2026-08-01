-- Design Studio — operator-only recipe-instance binding lifecycle authority
--
-- Additive only: no table or public surface is introduced. The function locks
-- the exact active recipe instance, applies one closed lifecycle transition,
-- preserves every unrelated runtime_flags key, and inserts the existing owner
-- audit event in the same transaction. Registry/contract compatibility is
-- derived by the Node service before this persistence boundary is called.

BEGIN;

CREATE OR REPLACE FUNCTION public.apply_design_studio_binding_lifecycle(
  p_verse_id bigint,
  p_recipe_instance_id uuid,
  p_operator_id text,
  p_action text,
  p_expected_contract_hash text,
  p_next_binding jsonb,
  p_certification_ref text,
  p_release_ref text,
  p_reason text
)
RETURNS TABLE (
  recipe_instance_id uuid,
  lifecycle_state text,
  contract_hash text,
  replayed boolean
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $function$
DECLARE
  v_instance public.verse_recipe_instances%ROWTYPE;
  v_is_predefined boolean;
  v_owner_user_id bigint;
  v_verse_status text;
  v_active_count integer;
  v_runtime_flags jsonb;
  v_current_ds jsonb;
  v_current_binding jsonb;
  v_current_lifecycle jsonb;
  v_current_state text;
  v_next_lifecycle jsonb;
  v_next_ds jsonb;
  v_next_flags jsonb;
  v_now timestamptz := clock_timestamp();
  v_key_count integer;
  v_action_type text;
  v_before_state jsonb;
  v_after_state jsonb;
BEGIN
  IF p_verse_id IS NULL OR p_verse_id <= 0
     OR p_recipe_instance_id IS NULL
     OR p_action IS NULL
     OR p_action NOT IN ('bind', 'unbind', 'seal', 'suspend', 'resume', 'rotate')
     OR p_operator_id IS NULL
     OR char_length(btrim(p_operator_id)) NOT BETWEEN 1 AND 128 THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid binding request';
  END IF;

  SELECT v.is_predefined, v.owner_user_id, v.status
    INTO v_is_predefined, v_owner_user_id, v_verse_status
    FROM public.verses v
   WHERE v.verse_id = p_verse_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB02', MESSAGE = 'binding target not found';
  END IF;
  IF v_is_predefined IS TRUE OR v_owner_user_id IS NULL OR v_verse_status <> 'active' THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB02', MESSAGE = 'binding target is ineligible';
  END IF;
  IF NOT EXISTS (
    SELECT 1
      FROM public.verse_configs vc
     WHERE vc.verse_id = p_verse_id
       AND vc.config_authority = 'canonical'
  ) THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB02', MESSAGE = 'canonical binding target not found';
  END IF;

  SELECT ri.*
    INTO v_instance
    FROM public.verse_recipe_instances ri
   WHERE ri.id = p_recipe_instance_id
     AND ri.verse_id = p_verse_id
     AND ri.status = 'active'
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB03', MESSAGE = 'active recipe instance changed';
  END IF;
  SELECT count(*)::integer
    INTO v_active_count
    FROM public.verse_recipe_instances ri
   WHERE ri.verse_id = p_verse_id
     AND ri.status = 'active';
  IF v_active_count <> 1 THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB03', MESSAGE = 'active recipe instance is ambiguous';
  END IF;

  v_runtime_flags := COALESCE(v_instance.runtime_flags, '{}'::jsonb);
  IF jsonb_typeof(v_runtime_flags) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid runtime flag state';
  END IF;
  IF v_runtime_flags ? 'designStudio' THEN
    v_current_ds := v_runtime_flags -> 'designStudio';
    IF jsonb_typeof(v_current_ds) <> 'object'
       OR NOT (v_current_ds ?& ARRAY['schemaVersion', 'shapeContractBinding', 'bindingLifecycle'])
       OR (v_current_ds - ARRAY['schemaVersion', 'shapeContractBinding', 'bindingLifecycle']) <> '{}'::jsonb
       OR v_current_ds ->> 'schemaVersion' <> '1' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid binding descriptor';
    END IF;
    v_current_binding := v_current_ds -> 'shapeContractBinding';
    v_current_lifecycle := v_current_ds -> 'bindingLifecycle';
    IF jsonb_typeof(v_current_binding) <> 'object'
       OR NOT (v_current_binding ?& ARRAY['archetypeKey', 'recipeKey', 'recipeVersion', 'contractSchemaVersion', 'presentationCapabilityVersion', 'contractHash'])
       OR (v_current_binding - ARRAY['archetypeKey', 'recipeKey', 'recipeVersion', 'contractSchemaVersion', 'presentationCapabilityVersion', 'contractHash']) <> '{}'::jsonb
       OR jsonb_typeof(v_current_binding -> 'archetypeKey') <> 'string'
       OR jsonb_typeof(v_current_binding -> 'recipeKey') <> 'string'
       OR jsonb_typeof(v_current_binding -> 'recipeVersion') <> 'number'
       OR jsonb_typeof(v_current_binding -> 'contractSchemaVersion') <> 'string'
       OR jsonb_typeof(v_current_binding -> 'presentationCapabilityVersion') <> 'string'
       OR jsonb_typeof(v_current_binding -> 'contractHash') <> 'string'
       OR v_current_binding ->> 'archetypeKey' <> v_instance.archetype_key
       OR v_current_binding ->> 'recipeKey' <> v_instance.recipe_key
       OR v_current_binding ->> 'recipeVersion' <> v_instance.recipe_version THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid contract binding';
    END IF;
    IF jsonb_typeof(v_current_lifecycle) <> 'object'
       OR NOT (v_current_lifecycle ?& ARRAY['schemaVersion', 'state', 'sealedAt', 'sealedBy', 'certificationRef', 'releaseRef', 'suspendedAt', 'suspendedBy', 'suspensionReasonCategory'])
       OR (v_current_lifecycle - ARRAY['schemaVersion', 'state', 'sealedAt', 'sealedBy', 'certificationRef', 'releaseRef', 'suspendedAt', 'suspendedBy', 'suspensionReasonCategory']) <> '{}'::jsonb
       OR v_current_lifecycle ->> 'schemaVersion' <> '1' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid lifecycle descriptor';
    END IF;
    v_current_state := v_current_lifecycle ->> 'state';
    IF v_current_state = 'testing' THEN
      IF v_current_lifecycle -> 'sealedAt' <> 'null'::jsonb
         OR v_current_lifecycle -> 'sealedBy' <> 'null'::jsonb
         OR v_current_lifecycle -> 'certificationRef' <> 'null'::jsonb
         OR v_current_lifecycle -> 'releaseRef' <> 'null'::jsonb
         OR v_current_lifecycle -> 'suspendedAt' <> 'null'::jsonb
         OR v_current_lifecycle -> 'suspendedBy' <> 'null'::jsonb
         OR v_current_lifecycle -> 'suspensionReasonCategory' <> 'null'::jsonb THEN
        RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid testing lifecycle';
      END IF;
    ELSIF v_current_state = 'sealed' THEN
      IF jsonb_typeof(v_current_lifecycle -> 'sealedAt') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'sealedBy') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'certificationRef') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'releaseRef') <> 'string'
         OR v_current_lifecycle -> 'suspendedAt' <> 'null'::jsonb
         OR v_current_lifecycle -> 'suspendedBy' <> 'null'::jsonb
         OR v_current_lifecycle -> 'suspensionReasonCategory' <> 'null'::jsonb THEN
        RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid sealed lifecycle';
      END IF;
    ELSIF v_current_state = 'suspended' THEN
      IF jsonb_typeof(v_current_lifecycle -> 'sealedAt') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'sealedBy') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'certificationRef') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'releaseRef') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'suspendedAt') <> 'string'
         OR jsonb_typeof(v_current_lifecycle -> 'suspendedBy') <> 'string'
         OR v_current_lifecycle ->> 'suspensionReasonCategory' <> 'operator_emergency' THEN
        RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'invalid suspended lifecycle';
      END IF;
    ELSE
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'unknown lifecycle state';
    END IF;
  END IF;

  IF p_action IN ('bind', 'rotate') THEN
    IF jsonb_typeof(p_next_binding) <> 'object'
       OR NOT (p_next_binding ?& ARRAY['archetypeKey', 'recipeKey', 'recipeVersion', 'contractSchemaVersion', 'presentationCapabilityVersion', 'contractHash'])
       OR (p_next_binding - ARRAY['archetypeKey', 'recipeKey', 'recipeVersion', 'contractSchemaVersion', 'presentationCapabilityVersion', 'contractHash']) <> '{}'::jsonb
       OR jsonb_typeof(p_next_binding -> 'archetypeKey') <> 'string'
       OR jsonb_typeof(p_next_binding -> 'recipeKey') <> 'string'
       OR jsonb_typeof(p_next_binding -> 'recipeVersion') <> 'number'
       OR jsonb_typeof(p_next_binding -> 'contractSchemaVersion') <> 'string'
       OR jsonb_typeof(p_next_binding -> 'presentationCapabilityVersion') <> 'string'
       OR jsonb_typeof(p_next_binding -> 'contractHash') <> 'string'
       OR p_next_binding ->> 'archetypeKey' <> v_instance.archetype_key
       OR p_next_binding ->> 'recipeKey' <> v_instance.recipe_key
       OR p_next_binding ->> 'recipeVersion' <> v_instance.recipe_version
       OR p_next_binding ->> 'contractHash' !~ '^sha256:[0-9a-f]{64}$' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid next contract binding';
    END IF;
  ELSIF p_next_binding IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'unexpected next contract binding';
  END IF;

  IF p_action = 'bind' THEN
    IF p_expected_contract_hash IS NULL
       OR p_expected_contract_hash <> p_next_binding ->> 'contractHash' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB05', MESSAGE = 'target contract hash mismatch';
    END IF;
    IF v_current_ds IS NOT NULL THEN
      IF v_current_state = 'testing' AND v_current_binding = p_next_binding THEN
        RETURN QUERY SELECT v_instance.id, v_current_state, v_current_binding ->> 'contractHash', true;
        RETURN;
      END IF;
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'bind transition forbidden';
    END IF;
    v_next_lifecycle := jsonb_build_object(
      'schemaVersion', 1, 'state', 'testing',
      'sealedAt', NULL, 'sealedBy', NULL,
      'certificationRef', NULL, 'releaseRef', NULL,
      'suspendedAt', NULL, 'suspendedBy', NULL,
      'suspensionReasonCategory', NULL
    );
    v_next_ds := jsonb_build_object(
      'schemaVersion', 1,
      'shapeContractBinding', p_next_binding,
      'bindingLifecycle', v_next_lifecycle
    );
    v_action_type := 'owner.design_studio.binding.bound';
  ELSIF p_action = 'unbind' THEN
    IF v_current_ds IS NULL OR v_current_state <> 'testing' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'unbind transition forbidden';
    END IF;
    IF p_expected_contract_hash IS NULL
       OR p_expected_contract_hash <> v_current_binding ->> 'contractHash' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB05', MESSAGE = 'current contract hash mismatch';
    END IF;
    IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid unbind reason';
    END IF;
    v_next_ds := NULL;
    v_action_type := 'owner.design_studio.binding.unbound';
  ELSIF p_action = 'seal' THEN
    IF v_current_ds IS NULL THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'seal transition forbidden';
    END IF;
    IF p_expected_contract_hash IS NULL
       OR p_expected_contract_hash <> v_current_binding ->> 'contractHash' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB05', MESSAGE = 'current contract hash mismatch';
    END IF;
    IF p_certification_ref IS NULL OR char_length(btrim(p_certification_ref)) NOT BETWEEN 1 AND 200
       OR p_release_ref IS NULL OR char_length(btrim(p_release_ref)) NOT BETWEEN 1 AND 200 THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid seal references';
    END IF;
    IF v_current_state = 'sealed' THEN
      IF v_current_lifecycle ->> 'certificationRef' = btrim(p_certification_ref)
         AND v_current_lifecycle ->> 'releaseRef' = btrim(p_release_ref) THEN
        RETURN QUERY SELECT v_instance.id, v_current_state, v_current_binding ->> 'contractHash', true;
        RETURN;
      END IF;
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'seal metadata conflict';
    END IF;
    IF v_current_state <> 'testing' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'seal transition forbidden';
    END IF;
    v_next_lifecycle := jsonb_build_object(
      'schemaVersion', 1, 'state', 'sealed',
      'sealedAt', to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
      'sealedBy', btrim(p_operator_id),
      'certificationRef', btrim(p_certification_ref),
      'releaseRef', btrim(p_release_ref),
      'suspendedAt', NULL, 'suspendedBy', NULL,
      'suspensionReasonCategory', NULL
    );
    v_next_ds := jsonb_build_object(
      'schemaVersion', 1,
      'shapeContractBinding', v_current_binding,
      'bindingLifecycle', v_next_lifecycle
    );
    v_action_type := 'owner.design_studio.binding.sealed';
  ELSIF p_action = 'suspend' THEN
    IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid suspension reason';
    END IF;
    IF v_current_state = 'suspended' THEN
      RETURN QUERY SELECT v_instance.id, v_current_state, v_current_binding ->> 'contractHash', true;
      RETURN;
    END IF;
    IF v_current_ds IS NULL OR v_current_state <> 'sealed' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'suspend transition forbidden';
    END IF;
    v_next_lifecycle := jsonb_build_object(
      'schemaVersion', 1, 'state', 'suspended',
      'sealedAt', v_current_lifecycle -> 'sealedAt',
      'sealedBy', v_current_lifecycle -> 'sealedBy',
      'certificationRef', v_current_lifecycle -> 'certificationRef',
      'releaseRef', v_current_lifecycle -> 'releaseRef',
      'suspendedAt', to_jsonb(to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')),
      'suspendedBy', to_jsonb(btrim(p_operator_id)),
      'suspensionReasonCategory', 'operator_emergency'
    );
    v_next_ds := jsonb_build_object(
      'schemaVersion', 1,
      'shapeContractBinding', v_current_binding,
      'bindingLifecycle', v_next_lifecycle
    );
    v_action_type := 'owner.design_studio.binding.suspended';
  ELSIF p_action = 'resume' THEN
    IF v_current_ds IS NULL OR v_current_state <> 'suspended' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'resume transition forbidden';
    END IF;
    v_next_lifecycle := jsonb_build_object(
      'schemaVersion', 1, 'state', 'sealed',
      'sealedAt', v_current_lifecycle -> 'sealedAt',
      'sealedBy', v_current_lifecycle -> 'sealedBy',
      'certificationRef', v_current_lifecycle -> 'certificationRef',
      'releaseRef', v_current_lifecycle -> 'releaseRef',
      'suspendedAt', NULL, 'suspendedBy', NULL,
      'suspensionReasonCategory', NULL
    );
    v_next_ds := jsonb_build_object(
      'schemaVersion', 1,
      'shapeContractBinding', v_current_binding,
      'bindingLifecycle', v_next_lifecycle
    );
    v_action_type := 'owner.design_studio.binding.resumed';
  ELSE
    IF v_current_ds IS NULL OR v_current_state NOT IN ('sealed', 'suspended') THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB04', MESSAGE = 'rotate transition forbidden';
    END IF;
    IF p_expected_contract_hash IS NULL
       OR p_expected_contract_hash <> v_current_binding ->> 'contractHash' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB05', MESSAGE = 'current contract hash mismatch';
    END IF;
    IF p_next_binding ->> 'contractHash' = v_current_binding ->> 'contractHash' THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'rotation requires a different contract';
    END IF;
    IF p_reason IS NULL OR char_length(btrim(p_reason)) NOT BETWEEN 1 AND 500 THEN
      RAISE EXCEPTION USING ERRCODE = 'DSB01', MESSAGE = 'invalid rotation reason';
    END IF;
    v_next_lifecycle := jsonb_build_object(
      'schemaVersion', 1, 'state', 'testing',
      'sealedAt', NULL, 'sealedBy', NULL,
      'certificationRef', NULL, 'releaseRef', NULL,
      'suspendedAt', NULL, 'suspendedBy', NULL,
      'suspensionReasonCategory', NULL
    );
    v_next_ds := jsonb_build_object(
      'schemaVersion', 1,
      'shapeContractBinding', p_next_binding,
      'bindingLifecycle', v_next_lifecycle
    );
    v_action_type := 'owner.design_studio.binding.rotated';
  END IF;

  v_before_state := CASE WHEN v_current_ds IS NULL THEN
    jsonb_build_object('bound', false, 'lifecycleState', 'unbound', 'contractHash', NULL)
  ELSE
    jsonb_build_object(
      'bound', true,
      'lifecycleState', v_current_state,
      'contractHash', v_current_binding ->> 'contractHash',
      'certificationRef', v_current_lifecycle -> 'certificationRef',
      'releaseRef', v_current_lifecycle -> 'releaseRef',
      'suspensionReasonCategory', v_current_lifecycle -> 'suspensionReasonCategory'
    )
  END;

  IF p_action = 'unbind' THEN
    v_next_flags := v_runtime_flags - 'designStudio';
    v_after_state := jsonb_build_object('bound', false, 'lifecycleState', 'unbound', 'contractHash', NULL);
  ELSE
    v_next_flags := jsonb_set(v_runtime_flags, '{designStudio}', v_next_ds, true);
    v_after_state := jsonb_build_object(
      'bound', true,
      'lifecycleState', v_next_ds #>> '{bindingLifecycle,state}',
      'contractHash', v_next_ds #>> '{shapeContractBinding,contractHash}',
      'certificationRef', v_next_ds #> '{bindingLifecycle,certificationRef}',
      'releaseRef', v_next_ds #> '{bindingLifecycle,releaseRef}',
      'suspensionReasonCategory', v_next_ds #> '{bindingLifecycle,suspensionReasonCategory}'
    );
  END IF;

  UPDATE public.verse_recipe_instances
     SET runtime_flags = v_next_flags,
         updated_at = v_now
   WHERE id = v_instance.id
     AND verse_id = p_verse_id
     AND status = 'active';
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'DSB03', MESSAGE = 'active recipe instance changed';
  END IF;

  INSERT INTO public.verse_owner_audit_events (
    verse_id,
    actor_user_id,
    actor_subaccount_id,
    action_type,
    target_type,
    target_id,
    summary,
    before_state,
    after_state,
    impact,
    metadata,
    trace_id
  ) VALUES (
    p_verse_id,
    NULL,
    NULL,
    v_action_type,
    'verse_recipe_instance',
    v_instance.id::text,
    'Design Studio binding lifecycle transition',
    v_before_state,
    v_after_state,
    jsonb_build_object('presentationOverridesPreserved', true, 'profileDataPreserved', true),
    jsonb_strip_nulls(jsonb_build_object(
      'schemaVersion', 1,
      'operatorId', btrim(p_operator_id),
      'reason', CASE WHEN p_reason IS NULL THEN NULL ELSE btrim(p_reason) END
    )),
    NULL
  );

  RETURN QUERY SELECT
    v_instance.id,
    CASE WHEN p_action = 'unbind' THEN 'unbound' ELSE v_next_ds #>> '{bindingLifecycle,state}' END,
    CASE WHEN p_action = 'unbind' THEN NULL ELSE v_next_ds #>> '{shapeContractBinding,contractHash}' END,
    false;
END;
$function$;

REVOKE ALL ON FUNCTION public.apply_design_studio_binding_lifecycle(
  bigint, uuid, text, text, text, jsonb, text, text, text
) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.apply_design_studio_binding_lifecycle(
  bigint, uuid, text, text, text, jsonb, text, text, text
) FROM anon;
REVOKE ALL ON FUNCTION public.apply_design_studio_binding_lifecycle(
  bigint, uuid, text, text, text, jsonb, text, text, text
) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.apply_design_studio_binding_lifecycle(
  bigint, uuid, text, text, text, jsonb, text, text, text
) TO service_role;

COMMENT ON FUNCTION public.apply_design_studio_binding_lifecycle(
  bigint, uuid, text, text, text, jsonb, text, text, text
) IS 'Service-role-only atomic Design Studio binding lifecycle authority.';

COMMIT;
