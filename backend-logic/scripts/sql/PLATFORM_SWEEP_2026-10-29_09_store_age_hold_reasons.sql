-- PLATFORM-SWEEP 09 — store age signals can hold an account (PS-AGE-API-031;
-- owner 16-2, 16-3, 29 Oct). Pre-approved (A3). SENSITIVE (listed separately):
-- it widens the reasons the legal eligibility hold accepts.
--
-- WHAT: hold_account_eligibility_v1 accepts three more reasons, besides the
-- five birthday reasons:
--   store_signal_under_16    — a shared store age signal whose lowest possible
--                              age is under 16 (lowest-age rule, 16-2);
--   store_consent_revoked    — the store reports the parent's approval revoked
--                              (16-3; Play's revoked-app-approval list);
--   store_signal_unrecorded  — (amended before any application, the iMac's
--                              review of 65d3093d, C) sign-up created the
--                              account but could not store its protective
--                              store signal; the account stays held until it
--                              is stored.
-- Nothing else changes in that function: the same hold
-- (eligibility_review_required, reference, start time), the same sticky
-- confirmed_* rule, the same grants. Closure still requires an operator's
-- confirmed_* finding (close_confirmed_underage_account_v1); lifting is still
-- the operator's review (review_account_birthday_v1/v2).
--
-- NEW: release_store_signal_unrecorded_hold_v1(user) lifts ONLY a hold whose
-- reason is exactly store_signal_unrecorded (the backend calls it once the
-- store's answer is stored and the account is not restricted). Every other
-- hold, a confirmed_* finding included, is untouched by it. A client report
-- can otherwise only ever restrict.
--
-- HOW: the live definition is patched in place (pg_get_functiondef), and the
-- patch REFUSES unless the exact reason list occurs exactly once (drift guard;
-- live read 29 Oct: 1 occurrence, definition sha256 366d273f…). No row is
-- written. Grants survive CREATE OR REPLACE (re-asserted below anyway).
--
-- Rollback (data-preserving): PLATFORM_SWEEP_2026-10-29_09_store_age_hold_reasons.rollback.sql
-- refuses while any account is held for a store reason; otherwise it restores
-- the five-reason list.
BEGIN;
SET LOCAL lock_timeout = '5s';
DO $$
DECLARE
  def text;
  old_list constant text := $l$p_reason NOT IN ('self_declared_under_13','self_declared_under_16','confirmed_under_13','confirmed_under_16','invalid_stored_birthday')$l$;
  new_list constant text := $l$p_reason NOT IN ('self_declared_under_13','self_declared_under_16','confirmed_under_13','confirmed_under_16','invalid_stored_birthday','store_signal_under_16','store_consent_revoked','store_signal_unrecorded')$l$;
BEGIN
  SELECT pg_get_functiondef('public.hold_account_eligibility_v1(bigint,text)'::regprocedure) INTO def;
  -- Already applied (the eight-reason list exactly once): nothing to do.
  IF (length(def) - length(replace(def, new_list, ''))) / length(new_list) = 1 THEN
    RAISE NOTICE 'hold_account_eligibility_v1 already accepts the store reasons';
    RETURN;
  END IF;
  IF (length(def) - length(replace(def, old_list, ''))) / length(old_list) <> 1 THEN
    RAISE EXCEPTION 'hold_account_eligibility_v1 drifted: expected the five-reason list exactly once';
  END IF;
  EXECUTE replace(def, old_list, new_list);
END $$;
REVOKE ALL ON FUNCTION public.hold_account_eligibility_v1(bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hold_account_eligibility_v1(bigint, text) TO service_role;

CREATE OR REPLACE FUNCTION public.release_store_signal_unrecorded_hold_v1(p_user_id bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE rora SET eligibility_review_required = false, eligibility_review_reason = NULL,
    eligibility_review_started_at = NULL, eligibility_review_reference = NULL
   WHERE id = p_user_id AND eligibility_review_required AND eligibility_review_reason = 'store_signal_unrecorded';
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.release_store_signal_unrecorded_hold_v1(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_store_signal_unrecorded_hold_v1(bigint) TO service_role;
COMMIT;
