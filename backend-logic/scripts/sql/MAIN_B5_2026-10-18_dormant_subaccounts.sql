-- MAIN-B5 C5-14.2 (B5-14.2), owner decision 2026-10-18 ~01:15Z: P1-P4, P3 = no
-- duration. Deactivate makes the caller's own Verse persona DORMANT, reversibly.
--
-- WHY. Overview "Deactivate" called deactivate_self_verse_identity_v1, which is
-- the LEAVE function: it sets purge_after = now + 30 days, and
-- scripts/purgeVerseSubaccounts.js later scrubs the persona irreversibly
-- (docs/reports/main-batch5/server/deactivate-investigation.md).
--
-- WHAT (P1). A new function, set_self_verse_identity_dormant_v1, does what the
-- leave function does for presence (the same coordinate advisory lock,
-- membership 'inactive', deactivated_at) but:
--   * sets NO purge_after (and clears leave_reason), so the purge never selects
--     it (the purge requires purge_after < now);
--   * records acc_settings.deactivation = { mode: 'dormant', reason,
--     deactivatedAt }, atomically with the state change, and clears
--     is_default / is_pinned (the API used to do this in a second write);
--   * refuses the Verse's owner, a banned membership (making it 'inactive'
--     would quietly lift the ban) and a persona that has LEFT (purge_after set:
--     P4 leaves those, including the 2 overdue live rows, untouched);
--   * is idempotent: an already dormant persona is returned unchanged.
-- Leave (deactivate_self_verse_identity_v1) is NOT changed and keeps its purge.
-- Reactivation uses the existing ensure_self_verse_identity_v1.
--
-- SENSITIVITY: persona lifecycle (AGENTS.md); owner-approved. A NEW function
-- only: no existing row is rewritten, and no table, RLS or existing grant
-- changes. EXECUTE is service_role only, like the other lifecycle functions.
-- Rollback: MAIN_B5_2026-10-18_dormant_subaccounts.rollback.sql (after the API
-- is back on a build that does not call it).
BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE OR REPLACE FUNCTION public.set_self_verse_identity_dormant_v1(
  p_user_id bigint,
  p_verse_id bigint,
  p_reason text DEFAULT NULL
)
RETURNS public.verse_sub_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_verse public.verses%ROWTYPE;
  v_membership public.verse_memberships%ROWTYPE;
  v_subaccount public.verse_sub_accounts%ROWTYPE;
  v_settings jsonb;
  v_now timestamptz := clock_timestamp();
  v_reason text := NULLIF(left(btrim(COALESCE(p_reason, '')), 500), '');
BEGIN
  IF p_user_id IS NULL OR p_user_id <= 0 OR p_verse_id IS NULL OR p_verse_id <= 0 THEN
    RAISE EXCEPTION USING ERRCODE = '22023', MESSAGE = 'invalid self verse dormancy request';
  END IF;

  -- The same coordinate lock as ensure_ and deactivate_self_verse_identity_v1,
  -- so dormancy, leave and restore on one persona serialize.
  PERFORM pg_advisory_xact_lock(hashtextextended(p_verse_id::text || ':' || p_user_id::text, 0));

  SELECT * INTO v_verse FROM public.verses WHERE verse_id = p_verse_id FOR SHARE;
  IF NOT FOUND OR COALESCE(v_verse.is_predefined, false) THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse not found';
  END IF;
  IF v_verse.owner_user_id IS NOT DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'verse owner cannot deactivate',
      HINT = 'verse_owner_cannot_deactivate';
  END IF;

  SELECT * INTO v_membership
    FROM public.verse_memberships
   WHERE verse_id = p_verse_id AND user_id = p_user_id
   FOR UPDATE;
  IF NOT FOUND OR v_membership.subaccount_id IS NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse membership not found';
  END IF;
  IF lower(COALESCE(v_membership.status, '')) = 'banned' THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'self verse membership is banned',
      HINT = 'verse_membership_banned';
  END IF;

  SELECT * INTO v_subaccount
    FROM public.verse_sub_accounts
   WHERE id = v_membership.subaccount_id
     AND user_id = p_user_id
     AND verse_id = p_verse_id
     AND purged_at IS NULL
   FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION USING ERRCODE = 'P0002', MESSAGE = 'self verse subaccount not found';
  END IF;
  IF v_subaccount.purge_after IS NOT NULL THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'self verse identity has left',
      HINT = 'subaccount_left';
  END IF;

  v_settings := CASE WHEN jsonb_typeof(v_subaccount.acc_settings) = 'object'
                     THEN v_subaccount.acc_settings ELSE '{}'::jsonb END;
  IF v_subaccount.deactivated_at IS NOT NULL AND v_settings -> 'deactivation' ->> 'mode' = 'dormant' THEN
    UPDATE public.verse_memberships SET status = 'inactive'
     WHERE id = v_membership.id AND status IS DISTINCT FROM 'inactive';
    RETURN v_subaccount;
  END IF;

  UPDATE public.verse_sub_accounts
     SET deactivated_at = COALESCE(deactivated_at, v_now),
         purge_after = NULL,
         leave_reason = NULL,
         is_default = false,
         is_pinned = false,
         acc_settings = v_settings || jsonb_build_object('deactivation', jsonb_build_object(
           'mode', 'dormant',
           'reason', v_reason,
           'deactivatedAt', to_jsonb(COALESCE(v_subaccount.deactivated_at, v_now))))
   WHERE id = v_subaccount.id
  RETURNING * INTO v_subaccount;

  UPDATE public.verse_memberships SET status = 'inactive' WHERE id = v_membership.id;
  RETURN v_subaccount;
END;
$function$;

COMMENT ON FUNCTION public.set_self_verse_identity_dormant_v1(bigint, bigint, text) IS
  'MAIN-B5 C5-14.2: Deactivate = dormant, reversible (no purge_after). Leave stays deactivate_self_verse_identity_v1.';

REVOKE ALL ON FUNCTION public.set_self_verse_identity_dormant_v1(bigint, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_self_verse_identity_dormant_v1(bigint, bigint, text) TO service_role;

COMMIT;
