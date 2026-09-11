-- Self Verse membership/identity lifecycle authority.
--
-- Critical invariant migration: an active membership and its Verse-scoped
-- subaccount are one lifecycle unit. The application previously wrote these
-- rows sequentially, which allowed either half to commit alone. These narrow
-- service-role functions make create/reactivate, leave, and moderation status
-- changes transactional without changing public request/response contracts.
--
-- Author and test in this workstream. Do not apply to a shared database here.

BEGIN;

-- The moderation service has treated membership metadata as canonical for a
-- long time, but production schema audit found the column absent. Add the
-- expected document before installing the atomic moderation authority.
ALTER TABLE public.verse_memberships
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

CREATE OR REPLACE FUNCTION public.ensure_self_verse_identity_v1(
  p_user_id bigint,
  p_verse_id bigint,
  p_verse_type text,
  p_profiledata jsonb,
  p_acc_settings jsonb,
  p_role text DEFAULT 'member'
)
RETURNS public.verse_sub_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_verse public.verses%ROWTYPE;
  v_membership public.verse_memberships%ROWTYPE;
  v_subaccount public.verse_sub_accounts%ROWTYPE;
  v_role text := lower(btrim(COALESCE(p_role, 'member')));
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0
     OR p_verse_id IS NULL OR p_verse_id <= 0
     OR COALESCE(btrim(p_verse_type), '') = ''
     OR jsonb_typeof(COALESCE(p_profiledata, '{}'::jsonb)) <> 'object'
     OR jsonb_typeof(COALESCE(p_acc_settings, '{}'::jsonb)) <> 'object'
     OR v_role !~ '^[a-z][a-z0-9_]{0,31}$'
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid self verse identity request';
  END IF;

  SELECT * INTO v_verse
    FROM public.verses
   WHERE verse_id = p_verse_id
   FOR SHARE;
  IF NOT FOUND OR COALESCE(v_verse.is_predefined, false) = true
     OR lower(v_verse.template_key) IS DISTINCT FROM lower(btrim(p_verse_type))
  THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse not found';
  END IF;

  -- Serialize all lifecycle work for this exact user/Verse coordinate even
  -- when neither row exists yet.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_verse_id::text || ':' || p_user_id::text, 0));

  SELECT * INTO v_membership
    FROM public.verse_memberships
   WHERE verse_id = p_verse_id AND user_id = p_user_id
   FOR UPDATE;
  IF FOUND AND lower(COALESCE(v_membership.status, '')) = 'banned' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'self verse membership is banned';
  END IF;

  INSERT INTO public.verse_sub_accounts(
    user_id, versetype, verse_id, profiledata, acc_settings,
    deactivated_at, purge_after, purged_at, leave_reason, last_active_at
  ) VALUES (
    p_user_id, lower(btrim(p_verse_type)), p_verse_id,
    COALESCE(p_profiledata, '{}'::jsonb), COALESCE(p_acc_settings, '{}'::jsonb),
    NULL, NULL, NULL, NULL, clock_timestamp()
  )
  ON CONFLICT (user_id, verse_id) WHERE verse_id IS NOT NULL
  DO UPDATE SET
    versetype = EXCLUDED.versetype,
    profiledata = CASE
      WHEN verse_sub_accounts.purged_at IS NOT NULL THEN EXCLUDED.profiledata
      ELSE verse_sub_accounts.profiledata
    END,
    acc_settings = CASE
      WHEN verse_sub_accounts.purged_at IS NOT NULL THEN EXCLUDED.acc_settings
      ELSE verse_sub_accounts.acc_settings
    END,
    deactivated_at = NULL,
    purge_after = NULL,
    purged_at = NULL,
    leave_reason = NULL,
    last_active_at = clock_timestamp()
  RETURNING * INTO v_subaccount;

  INSERT INTO public.verse_memberships(
    verse_id, user_id, role, subaccount_id, status, joined_at
  ) VALUES (
    p_verse_id, p_user_id, v_role, v_subaccount.id, 'active', clock_timestamp()
  )
  ON CONFLICT (verse_id, user_id)
  DO UPDATE SET
    role = EXCLUDED.role,
    subaccount_id = EXCLUDED.subaccount_id,
    status = 'active',
    joined_at = CASE
      WHEN lower(COALESCE(verse_memberships.status, '')) = 'active'
        THEN verse_memberships.joined_at
      ELSE clock_timestamp()
    END;

  RETURN v_subaccount;
END;
$function$;

CREATE OR REPLACE FUNCTION public.deactivate_self_verse_identity_v1(
  p_user_id bigint,
  p_verse_id bigint,
  p_reason text DEFAULT NULL
)
RETURNS public.verse_sub_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_membership public.verse_memberships%ROWTYPE;
  v_subaccount public.verse_sub_accounts%ROWTYPE;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR p_verse_id IS NULL OR p_verse_id <= 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid self verse leave request';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_verse_id::text || ':' || p_user_id::text, 0));
  SELECT * INTO v_membership
    FROM public.verse_memberships
   WHERE verse_id = p_verse_id AND user_id = p_user_id
   FOR UPDATE;
  IF NOT FOUND OR v_membership.subaccount_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse membership not found';
  END IF;
  UPDATE public.verse_sub_accounts
     SET deactivated_at = v_now,
         purge_after = v_now + interval '30 days',
         leave_reason = NULLIF(left(btrim(COALESCE(p_reason, '')), 500), '')
   WHERE id = v_membership.subaccount_id
     AND user_id = p_user_id
     AND verse_id = p_verse_id
     AND purged_at IS NULL
  RETURNING * INTO v_subaccount;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse subaccount not found';
  END IF;
  UPDATE public.verse_memberships
     SET status = 'inactive'
   WHERE id = v_membership.id;
  RETURN v_subaccount;
END;
$function$;

CREATE OR REPLACE FUNCTION public.mutate_self_verse_membership_v1(
  p_membership_id bigint,
  p_role text,
  p_status text,
  p_metadata jsonb
)
RETURNS public.verse_memberships
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_membership public.verse_memberships%ROWTYPE;
  v_verse public.verses%ROWTYPE;
  v_next_role text := lower(btrim(COALESCE(p_role, '')));
  v_next_status text := lower(btrim(COALESCE(p_status, '')));
  v_now timestamptz := clock_timestamp();
BEGIN
  IF p_membership_id IS NULL OR p_membership_id <= 0
     OR v_next_role !~ '^[a-z][a-z0-9_]{0,31}$'
     OR v_next_status NOT IN ('active', 'inactive', 'left', 'banned')
     OR jsonb_typeof(COALESCE(p_metadata, '{}'::jsonb)) <> 'object'
  THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid membership mutation';
  END IF;
  SELECT * INTO v_membership FROM public.verse_memberships
   WHERE id = p_membership_id FOR UPDATE;
  IF NOT FOUND OR v_membership.subaccount_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'membership not found';
  END IF;
  SELECT * INTO v_verse FROM public.verses WHERE verse_id = v_membership.verse_id;
  IF NOT FOUND OR COALESCE(v_verse.is_predefined, false) = true THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse not found';
  END IF;
  IF v_next_status = 'active' THEN
    UPDATE public.verse_sub_accounts
       SET deactivated_at = NULL, purge_after = NULL, purged_at = NULL,
           leave_reason = NULL, last_active_at = v_now
     WHERE id = v_membership.subaccount_id
       AND user_id = v_membership.user_id
       AND verse_id = v_membership.verse_id;
  ELSE
    UPDATE public.verse_sub_accounts
       SET deactivated_at = COALESCE(deactivated_at, v_now),
           purge_after = COALESCE(purge_after, v_now + interval '30 days'),
           leave_reason = CASE
             WHEN v_next_status = 'banned' THEN 'moderation:ban'
             WHEN v_next_status = 'left' THEN 'moderation:kick'
             ELSE leave_reason
           END
     WHERE id = v_membership.subaccount_id
       AND user_id = v_membership.user_id
       AND verse_id = v_membership.verse_id;
  END IF;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'linked subaccount not found';
  END IF;
  UPDATE public.verse_memberships
     SET role = v_next_role, status = v_next_status,
         metadata = COALESCE(p_metadata, '{}'::jsonb)
   WHERE id = p_membership_id
  RETURNING * INTO v_membership;
  RETURN v_membership;
END;
$function$;

REVOKE ALL ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.deactivate_self_verse_identity_v1(bigint,bigint,text)
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.mutate_self_verse_membership_v1(bigint,text,text,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.deactivate_self_verse_identity_v1(bigint,bigint,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.mutate_self_verse_membership_v1(bigint,text,text,jsonb) TO service_role;

COMMENT ON FUNCTION public.ensure_self_verse_identity_v1(bigint,bigint,text,jsonb,jsonb,text)
  IS 'Atomically creates/reactivates one Self Verse subaccount and its active membership.';
COMMENT ON FUNCTION public.deactivate_self_verse_identity_v1(bigint,bigint,text)
  IS 'Atomically deactivates a Self Verse membership and its linked subaccount.';
COMMENT ON FUNCTION public.mutate_self_verse_membership_v1(bigint,text,text,jsonb)
  IS 'Atomically changes Self Verse membership role/status/metadata and mirrors subaccount activity.';

NOTIFY pgrst, 'reload schema';
COMMIT;
