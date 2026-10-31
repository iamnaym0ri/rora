-- Rollback of PLATFORM-SWEEP 09 (PS-AGE-API-031). Data-preserving: it refuses
-- while any account is held for a store reason (resolve those holds first),
-- then drops the release function and restores the five-reason list by the
-- same drift-guarded patch.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE
  def text;
  new_list constant text := $l$p_reason NOT IN ('self_declared_under_13','self_declared_under_16','confirmed_under_13','confirmed_under_16','invalid_stored_birthday','store_signal_under_16','store_consent_revoked','store_signal_unrecorded')$l$;
  old_list constant text := $l$p_reason NOT IN ('self_declared_under_13','self_declared_under_16','confirmed_under_13','confirmed_under_16','invalid_stored_birthday')$l$;
BEGIN
  IF EXISTS (SELECT 1 FROM public.rora WHERE eligibility_review_required AND eligibility_review_reason IN ('store_signal_under_16','store_consent_revoked','store_signal_unrecorded')) THEN
    RAISE EXCEPTION 'store_age_holds_present: resolve the store-reason holds before rolling back';
  END IF;
  SELECT pg_get_functiondef('public.hold_account_eligibility_v1(bigint,text)'::regprocedure) INTO def;
  IF (length(def) - length(replace(def, new_list, ''))) / length(new_list) <> 1 THEN
    RAISE EXCEPTION 'hold_account_eligibility_v1 drifted: expected the eight-reason list exactly once';
  END IF;
  EXECUTE replace(def, new_list, old_list);
END $$;
DROP FUNCTION IF EXISTS public.release_store_signal_unrecorded_hold_v1(bigint);
REVOKE ALL ON FUNCTION public.hold_account_eligibility_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hold_account_eligibility_v1(bigint, text) TO service_role;
COMMIT;
