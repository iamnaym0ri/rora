-- ACCOUNT COPY REVIEW — A SUPPORTED WAY TO RECORD THE ATTESTATION (Track A / A4R, R1 + R1b)
--
-- WRITTEN, NOT APPLIED. Per D-057 a migration may be applied before merge only
-- if it is harmless should the branch never merge. This one is not: the
-- deletion path depends on the code landing with it. The operator applies it.
--
-- THE DEFECT. `purge_account_database_v2` and `accountCleanupService`
-- both refuse a purge unless `account_copy_reviews` holds a current row for the
-- request. NOTHING WRITES THAT ROW. Not a product route, not an admin surface,
-- not a script — only test fixtures. So every real deletion schedules, locks
-- the person out of the product, and then fails at the database phase forever,
-- against a Terms promise of 30 days. Two real accounts are on the clock.
--
-- Note the shape of that failure, because it is worse than a pause: the claim
-- SUCCEEDS (`claim_account_purge_v2` has no copy-review check), so every sweep
-- claims the request, burns an attempt, records `retained_copies` as failed
-- with `copy_review_required`, and releases. A blocked deletion degrades on a
-- schedule rather than waiting quietly.
--
-- WHAT THE REVIEW WAS ALWAYS MEANT TO BE. From the 2026-09-06 release plan and
-- its `copy-review-template.csv`: the per-object work — every store, object,
-- ownership basis, action and narrowly justified exception — lives in an
-- access-restricted operational store, and `account_copy_reviews` is the
-- ATTESTATION a named person signs against it: a pointer to that evidence plus
-- a date it must be looked at again. "Do not populate these booleans
-- mechanically to unblock the scheduler." The template names a `reviewer`; the
-- table never got one, and no way to write it was ever built.
--
-- WHAT THIS ADDS. The decision fields the template already named, and one
-- function that is the only supported way to set them. The gate is NOT
-- weakened: `claim_account_purge_v2`, `purge_account_database_v2` and
-- `runCleanupPrerequisites` are untouched, and this migration changes no
-- existing column, constraint, grant or RLS posture.
--
-- ADDITIVE: five nullable columns and one new function. Re-runnable.

BEGIN;

-- ─────────────────────────────────────────────────────────────────────────────
-- The decision record.
--
-- Nullable because the migration is additive and the existing rows (test
-- fixtures only) predate them. The FUNCTION below requires every one of them,
-- so nothing written through the supported path can omit a field. A NOT NULL
-- constraint on an existing table is deliberately not attempted here.
--
-- THESE COLUMNS OUTLIVE THE ACCOUNT. `finish_account_purge_v2` clears the
-- request's identifying fields but the review row stays, as the accountability
-- record for an erasure that has already happened. `reason` and
-- `evidence_reference` must therefore name STORES, ACTIONS AND REFERENCES —
-- never the person. The function cannot enforce that; the policy file and the
-- script's documentation say it, and the operator holds it.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE public.account_copy_reviews
  -- Who. The privileged account that signed it, so an attestation is a person.
  ADD COLUMN IF NOT EXISTS reviewed_by_account_id uuid REFERENCES public.privileged_accounts(id),
  -- Under what authority. The open legal admin task the review was made under.
  ADD COLUMN IF NOT EXISTS review_task_id uuid REFERENCES public.legal_admin_tasks(id),
  -- The decision itself: 'copies_cleared' or 'copies_outstanding'.
  ADD COLUMN IF NOT EXISTS outcome text,
  -- Why, in the reviewer's own words. Never a rubber stamp.
  ADD COLUMN IF NOT EXISTS reason text,
  -- The sha256 of the standing policy text this signature was made against, so
  -- a later edit to that file cannot rewrite the meaning of a past attestation.
  ADD COLUMN IF NOT EXISTS policy_sha256 text;

COMMENT ON COLUMN public.account_copy_reviews.reviewed_by_account_id IS
  'The privileged account that signed this attestation (A4R).';
COMMENT ON COLUMN public.account_copy_reviews.review_task_id IS
  'The legal_admin_tasks row the attestation was recorded under (A4R).';
COMMENT ON COLUMN public.account_copy_reviews.outcome IS
  'copies_cleared (the purge may proceed) or copies_outstanding (recorded, still blocked) (A4R).';
COMMENT ON COLUMN public.account_copy_reviews.reason IS
  'The reviewer''s stated reason. Stores, actions and references only — never the person (A4R).';
COMMENT ON COLUMN public.account_copy_reviews.policy_sha256 IS
  'sha256 of the standing attestation policy text this signature was made against (A4R).';

-- ─────────────────────────────────────────────────────────────────────────────
-- The only supported writer.
--
-- AUTHORITY IS THE EXISTING PRIVILEGE MODEL, not a new principal:
-- `assert_legal_admin_task_v1` requires an ACTIVE, ROOT-tier privileged account
-- holding an OPEN, UNEXPIRED `privacy_request` task whose subject is this
-- request's own account. A deletion is a privacy request, and the staff-record
-- half of this very purge (`assert_admin_erasure_ready_v1`) already runs under
-- exactly such a task — one task covers both reviews.
--
-- IT CANNOT AUTO-APPROVE. `outcome` is read from the decision with no default;
-- a missing or unrecognised value raises. A missing reason, missing evidence
-- reference, missing policy hash or a review date that is not in the future
-- each raise. `copies_outstanding` writes the booleans FALSE — the review is
-- recorded and the purge stays blocked, which is what "I looked, and it is not
-- done" has to mean for the record to be honest.
--
-- RE-RECORDING IS DELIBERATE. `next_review_at` can lapse, and an outstanding
-- review can later clear. The row is upserted and every write leaves an audit
-- row, so the history lives in `privilege_audit_log`, not in lost rows.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.record_account_copy_review_v1(
  p_task uuid, p_actor uuid, p_request_id bigint, p_decision jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE
  r account_deletion_requests;
  v_outcome text := p_decision->>'outcome';
  v_reason text := btrim(coalesce(p_decision->>'reason',''));
  v_evidence text := btrim(coalesce(p_decision->>'evidenceReference',''));
  v_policy text := lower(btrim(coalesce(p_decision->>'policySha256','')));
  v_next timestamptz;
  v_exceptions jsonb := coalesce(p_decision->'exceptions','[]'::jsonb);
  v_cleared boolean;
  v_now timestamptz := clock_timestamp();
BEGIN
  -- The request first: the task's subject has to be THIS account, and a
  -- cancelled or already purged request has nothing to attest to.
  SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'deletion_request_not_found'; END IF;
  IF r.status NOT IN ('pending','purging') THEN RAISE EXCEPTION 'deletion_request_not_open'; END IF;
  IF r.cleanup_user_id IS NULL THEN RAISE EXCEPTION 'deletion_request_has_no_subject'; END IF;

  -- The existing authority check. Root tier, active, open unexpired task, and
  -- `subject_user_id IS NOT DISTINCT FROM` this request's account.
  PERFORM assert_legal_admin_task_v1(p_task, p_actor, r.cleanup_user_id, 'privacy_request');

  -- A decision, not a default.
  IF v_outcome IS NULL OR v_outcome NOT IN ('copies_cleared','copies_outstanding')
    THEN RAISE EXCEPTION 'copy_review_outcome_required'; END IF;
  IF length(v_reason) = 0 THEN RAISE EXCEPTION 'copy_review_reason_required'; END IF;
  IF length(v_evidence) = 0 THEN RAISE EXCEPTION 'copy_review_evidence_required'; END IF;
  IF v_policy !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'copy_review_policy_hash_required'; END IF;
  IF jsonb_typeof(v_exceptions) <> 'array' THEN RAISE EXCEPTION 'copy_review_exceptions_must_be_array'; END IF;

  -- A review date in the past is not a review date. The table's own CHECK says
  -- next_review_at > reviewed_at; this says it must still be ahead of NOW, so a
  -- backdated pair cannot satisfy the purge gate the moment it is written.
  -- Absent and unparseable are the same operator error and say so; a date that
  -- is merely in the past is a different one, and says that instead.
  IF btrim(coalesce(p_decision->>'nextReviewAt','')) = '' THEN RAISE EXCEPTION 'copy_review_next_review_at_required'; END IF;
  BEGIN v_next := (p_decision->>'nextReviewAt')::timestamptz;
  EXCEPTION WHEN others THEN RAISE EXCEPTION 'copy_review_next_review_at_required'; END;
  IF v_next <= v_now THEN RAISE EXCEPTION 'copy_review_next_review_at_must_be_future'; END IF;

  v_cleared := (v_outcome = 'copies_cleared');

  INSERT INTO account_copy_reviews(
    request_id, inventory_complete, copy_actions_complete, evidence_reference,
    reviewed_at, exceptions, next_review_at,
    reviewed_by_account_id, review_task_id, outcome, reason, policy_sha256)
  VALUES (p_request_id, v_cleared, v_cleared, v_evidence,
    v_now, v_exceptions, v_next,
    p_actor, p_task, v_outcome, v_reason, v_policy)
  ON CONFLICT (request_id) DO UPDATE SET
    inventory_complete = excluded.inventory_complete,
    copy_actions_complete = excluded.copy_actions_complete,
    evidence_reference = excluded.evidence_reference,
    reviewed_at = excluded.reviewed_at,
    exceptions = excluded.exceptions,
    next_review_at = excluded.next_review_at,
    reviewed_by_account_id = excluded.reviewed_by_account_id,
    review_task_id = excluded.review_task_id,
    outcome = excluded.outcome,
    reason = excluded.reason,
    policy_sha256 = excluded.policy_sha256;

  -- Evidence of the act, carrying NO identifier of the person. `target_type`
  -- is 'platform' and `target_id` is the task, exactly as
  -- `apply_admin_record_review_v1` records its own reviews — an audit row that
  -- named the account would itself become a staff-record erasure candidate and
  -- block the purge it was written to permit.
  INSERT INTO privilege_audit_log(actor_account_id, actor_tier, action_type, target_type, target_id, payload)
  SELECT p_actor, tier, 'account_copy_review', 'platform', p_task::text,
    jsonb_build_object('outcome', v_outcome, 'policySha256', v_policy,
      'exceptionCount', jsonb_array_length(v_exceptions))
  FROM privileged_accounts WHERE id = p_actor;

  RETURN jsonb_build_object('outcome', v_outcome, 'purgeUnblocked', v_cleared,
    'reviewedAt', v_now, 'nextReviewAt', v_next);
END;
$$;

REVOKE ALL ON FUNCTION public.record_account_copy_review_v1(uuid,uuid,bigint,jsonb)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_account_copy_review_v1(uuid,uuid,bigint,jsonb) TO service_role;

COMMIT;
