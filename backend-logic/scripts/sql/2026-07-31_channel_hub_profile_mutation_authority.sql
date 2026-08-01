-- Channel Hub profile logical/resource closure.
--
-- Narrow migration: one SECURITY DEFINER wrapper serializes the existing
-- verse_sub_accounts.profiledata JSONB mutation, bounded idempotency receipts,
-- Resource Core binding lifecycle, and the existing verse_audit_events append.
-- It adds no table, column, index, policy vocabulary, or new permission system.
-- Author only in this workstream: do not apply to a shared database here.

CREATE OR REPLACE FUNCTION public.mutate_channel_hub_profile_v1(
  p_verse_id bigint,
  p_actor_user_id bigint,
  p_subaccount_id bigint,
  p_expected_revision bigint,
  p_idempotency_key text,
  p_fingerprint text,
  p_next_document jsonb,
  p_changed_fields text[],
  p_audit_event_type text
)
RETURNS TABLE(
  outcome text,
  replayed boolean,
  revision bigint,
  current_revision bigint,
  changed_fields text[],
  profiledata jsonb,
  audit_id bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_sub public.verse_sub_accounts%ROWTYPE;
  v_current jsonb;
  v_control jsonb;
  v_receipts jsonb;
  v_receipt jsonb;
  v_revision bigint;
  v_next jsonb;
  v_next_control jsonb;
  v_result_profile jsonb;
  v_new_receipt jsonb;
  v_audit_id bigint;
  v_media jsonb;
  v_resource_id_text text;
  v_resource_id uuid;
  v_expected_rendition text;
  v_field text;
  v_old_avatar uuid;
  v_old_banner uuid;
  v_new_avatar uuid;
  v_new_banner uuid;
BEGIN
  IF p_verse_id IS NULL OR p_actor_user_id IS NULL OR p_subaccount_id IS NULL
     OR p_expected_revision IS NULL OR p_expected_revision < 0
     OR p_idempotency_key !~ '^[A-Za-z0-9_-]{8,64}$'
     OR p_fingerprint !~ '^[0-9a-f]{64}$'
     OR jsonb_typeof(p_next_document) IS DISTINCT FROM 'object'
     OR COALESCE(array_length(p_changed_fields, 1), 0) = 0
  THEN
    RETURN QUERY SELECT 'invalid_request', false, NULL::bigint, NULL::bigint,
      ARRAY[]::text[], NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  -- Primary-key row lock is the single mutation coordinate. Verse and actor
  -- predicates are part of the same lookup, so guessed/foreign ids match none.
  SELECT * INTO v_sub
    FROM public.verse_sub_accounts
   WHERE id = p_subaccount_id
     AND verse_id = p_verse_id
     AND user_id = p_actor_user_id
   FOR UPDATE;
  IF NOT FOUND THEN
    RETURN QUERY SELECT 'not_found', false, NULL::bigint, NULL::bigint,
      ARRAY[]::text[], NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  v_current := CASE WHEN jsonb_typeof(v_sub.profiledata) = 'object'
    THEN v_sub.profiledata ELSE '{}'::jsonb END;
  v_control := CASE WHEN jsonb_typeof(v_current->'chProfile') = 'object'
    THEN v_current->'chProfile' ELSE '{}'::jsonb END;
  v_revision := CASE WHEN (v_control->>'revision') ~ '^[0-9]+$'
    THEN (v_control->>'revision')::bigint ELSE 0 END;
  v_receipts := CASE WHEN jsonb_typeof(v_control->'writeReceipts') = 'array'
    THEN v_control->'writeReceipts' ELSE '[]'::jsonb END;

  -- Replay lookup precedes staleness. A response may have been lost after a
  -- commit; retrying that exact key/payload must not look like a stale edit.
  SELECT value INTO v_receipt
    FROM jsonb_array_elements(v_receipts)
   WHERE value->>'key' = p_idempotency_key
   LIMIT 1;
  IF v_receipt IS NOT NULL THEN
    IF v_receipt->>'fingerprint' IS DISTINCT FROM p_fingerprint THEN
      RETURN QUERY SELECT 'idempotency_mismatch', false, NULL::bigint, v_revision,
        ARRAY[]::text[], NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
    RETURN QUERY SELECT
      'accepted', true, (v_receipt->>'revision')::bigint, v_revision,
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(v_receipt->'changedFields', '[]'::jsonb))),
      (v_current - 'chProfile') || COALESCE(v_receipt->'resultProfile', '{}'::jsonb),
      CASE WHEN (v_receipt->>'auditId') ~ '^[0-9]+$' THEN (v_receipt->>'auditId')::bigint ELSE NULL END;
    RETURN;
  END IF;

  IF v_revision <> p_expected_revision THEN
    RETURN QUERY SELECT 'revision_conflict', false, NULL::bigint, v_revision,
      ARRAY[]::text[], NULL::jsonb, NULL::bigint;
    RETURN;
  END IF;

  -- Preserve every unknown/legacy document key. The caller can replace known
  -- values with JSON null, but omission can never erase unrelated content.
  v_next := v_current || (p_next_document - 'chProfile');

  -- Stable Resource Core descriptors only. Historical strings are allowed to
  -- remain until replacement; every object-shaped new value must bind to an
  -- active, clean, same-Verse, member-visible image staged by this member.
  FOR v_field, v_expected_rendition IN
    SELECT * FROM (VALUES ('pfp', 'avatar.sq'), ('banner', 'banner.wide')) AS slots(field_name, rendition_name)
  LOOP
    v_media := v_next->v_field;
    IF jsonb_typeof(v_media) = 'object' THEN
      v_resource_id_text := v_media->>'resourceId';
      IF v_media->>'renditionKey' IS DISTINCT FROM v_expected_rendition
         OR v_resource_id_text IS NULL
         OR v_resource_id_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
      THEN
        RETURN QUERY SELECT 'resource_rejected', false, NULL::bigint, v_revision,
          ARRAY[]::text[], NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
      v_resource_id := v_resource_id_text::uuid;
      PERFORM 1 FROM public.verse_resources
       WHERE id = v_resource_id
         AND verse_id = p_verse_id
         AND resource_type = 'image'
         AND status = 'active'
         AND moderation_status = 'clean'
         AND visibility IN ('members', 'public')
         AND created_by_user_id = p_actor_user_id
         AND created_by_subaccount_id = p_subaccount_id
         AND metadata->>'authority' = 'channel_hub.profile';
      IF NOT FOUND THEN
        RETURN QUERY SELECT 'resource_rejected', false, NULL::bigint, v_revision,
          ARRAY[]::text[], NULL::jsonb, NULL::bigint;
        RETURN;
      END IF;
    ELSIF v_media IS NOT NULL AND jsonb_typeof(v_media) NOT IN ('string', 'null') THEN
      RETURN QUERY SELECT 'resource_rejected', false, NULL::bigint, v_revision,
        ARRAY[]::text[], NULL::jsonb, NULL::bigint;
      RETURN;
    END IF;
  END LOOP;

  IF jsonb_typeof(v_current->'pfp') = 'object'
     AND (v_current->'pfp'->>'resourceId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    v_old_avatar := (v_current->'pfp'->>'resourceId')::uuid;
  END IF;
  IF jsonb_typeof(v_current->'banner') = 'object'
     AND (v_current->'banner'->>'resourceId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' THEN
    v_old_banner := (v_current->'banner'->>'resourceId')::uuid;
  END IF;
  IF jsonb_typeof(v_next->'pfp') = 'object' THEN v_new_avatar := (v_next->'pfp'->>'resourceId')::uuid; END IF;
  IF jsonb_typeof(v_next->'banner') = 'object' THEN v_new_banner := (v_next->'banner'->>'resourceId')::uuid; END IF;

  INSERT INTO public.verse_audit_events(
    verse_id, actor_user_id, event_type, entity_type, entity_id, summary, metadata
  ) VALUES (
    p_verse_id, p_actor_user_id, p_audit_event_type,
    'channel_hub_subaccount', p_subaccount_id::text,
    'Channel Hub profile updated (' || array_to_string(p_changed_fields, ', ') || ')',
    jsonb_build_object(
      'subaccount_id', p_subaccount_id,
      'changedFields', to_jsonb(p_changed_fields),
      'revision', v_revision + 1,
      'idempotencyKey', p_idempotency_key
    )
  ) RETURNING id::bigint INTO v_audit_id;

  v_result_profile := jsonb_build_object(
    'displayName', v_next->'displayName', 'name', v_next->'name',
    'pfp', v_next->'pfp', 'pfpFocalPoint', v_next->'pfpFocalPoint',
    'banner', v_next->'banner', 'bannerFocalPoint', v_next->'bannerFocalPoint',
    'bio', v_next->'bio', 'chMusic', v_next->'chMusic', 'chCanvas', v_next->'chCanvas',
    'chProfile', jsonb_build_object('revision', v_revision + 1)
  );
  v_new_receipt := jsonb_build_object(
    'key', p_idempotency_key,
    'fingerprint', p_fingerprint,
    'revision', v_revision + 1,
    'changedFields', to_jsonb(p_changed_fields),
    'resultProfile', v_result_profile,
    'auditId', v_audit_id
  );
  -- Newest first, maximum sixteen. Bounded retention avoids an unbounded JSON
  -- history while protecting ordinary retry windows and older lost responses.
  v_receipts := jsonb_build_array(v_new_receipt) || COALESCE((
    SELECT jsonb_agg(value ORDER BY ord)
      FROM jsonb_array_elements(v_receipts) WITH ORDINALITY AS prior(value, ord)
     WHERE ord <= 15
  ), '[]'::jsonb);
  v_next_control := (v_control - 'lastWriteKey' - 'writeReceipts')
    || jsonb_build_object('revision', v_revision + 1, 'writeReceipts', v_receipts);
  v_next := (v_next - 'chProfile') || jsonb_build_object('chProfile', v_next_control);

  -- Profile Resource lifecycle shares the transaction: accepted staged rows
  -- become bound; replaced/removed profile-owned rows become archived. Bytes
  -- remain under Resource Core's existing soft-delete/cleanup policy.
  IF v_new_avatar IS NOT NULL OR v_new_banner IS NOT NULL THEN
    UPDATE public.verse_resources
       SET metadata = (metadata - 'boundSlot') || jsonb_build_object(
             'bindingStatus', 'bound',
             'boundSubaccountId', p_subaccount_id,
             'boundSlots', to_jsonb(array_remove(ARRAY[
               CASE WHEN id = v_new_avatar THEN 'avatar'::text END,
               CASE WHEN id = v_new_banner THEN 'banner'::text END
             ], NULL::text))),
           updated_at = clock_timestamp()
     WHERE id IN (v_new_avatar, v_new_banner) AND verse_id = p_verse_id;
  END IF;
  UPDATE public.verse_resources
     SET status = 'archived', archived_at = clock_timestamp(), updated_at = clock_timestamp(),
         metadata = metadata || jsonb_build_object('bindingStatus', 'replaced')
   WHERE id IN (v_old_avatar, v_old_banner)
     AND id IS DISTINCT FROM v_new_avatar
     AND id IS DISTINCT FROM v_new_banner
     AND verse_id = p_verse_id
     AND created_by_user_id = p_actor_user_id
     AND created_by_subaccount_id = p_subaccount_id
     AND metadata->>'authority' = 'channel_hub.profile';

  UPDATE public.verse_sub_accounts
     SET profiledata = v_next
   WHERE id = p_subaccount_id AND verse_id = p_verse_id AND user_id = p_actor_user_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'profile coordinate disappeared'; END IF;

  RETURN QUERY SELECT 'accepted', false, v_revision + 1, v_revision + 1,
    p_changed_fields, v_next, v_audit_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.mutate_channel_hub_profile_v1(
  bigint,bigint,bigint,bigint,text,text,jsonb,text[],text
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mutate_channel_hub_profile_v1(
  bigint,bigint,bigint,bigint,text,text,jsonb,text[],text
) TO service_role;

COMMENT ON FUNCTION public.mutate_channel_hub_profile_v1(
  bigint,bigint,bigint,bigint,text,text,jsonb,text[],text
) IS 'Canonical Channel Hub profile CAS/idempotency/audit/Resource binding mutation boundary.';

NOTIFY pgrst, 'reload schema';
