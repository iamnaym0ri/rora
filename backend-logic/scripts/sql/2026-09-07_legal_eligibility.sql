-- Consequential auth/visibility release dependency. Apply only with the staged
-- legal lifecycle release; exercise in isolated PostgreSQL before deployment.
BEGIN;
CREATE TABLE IF NOT EXISTS public.signup_eligibility_decisions (
 session_key text PRIMARY KEY CHECK(session_key ~ '^[a-f0-9]{64}$'),
 state text NOT NULL CHECK(state IN ('eligible','rejected')),
 birth_hash text CHECK(birth_hash ~ '^[a-f0-9]{64}$'),
 pending_token uuid,
 expires_at timestamptz NOT NULL,
 CHECK ((state='rejected' AND birth_hash IS NULL) OR (state='eligible' AND birth_hash IS NOT NULL))
);
ALTER TABLE public.signup_eligibility_decisions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.signup_eligibility_decisions FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.signup_eligibility_decisions TO service_role;

CREATE OR REPLACE FUNCTION public.record_signup_eligibility_v1(p_key text,p_birth_hash text,p_rejected boolean)
RETURNS SETOF public.signup_eligibility_decisions LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r signup_eligibility_decisions%ROWTYPE;
BEGIN
 IF p_rejected IS NULL OR (NOT p_rejected AND p_birth_hash IS NULL) THEN RAISE EXCEPTION 'invalid_eligibility_decision'; END IF;
 INSERT INTO signup_eligibility_decisions AS old(session_key,state,birth_hash,expires_at)
 VALUES(p_key,CASE WHEN p_rejected THEN 'rejected' ELSE 'eligible' END,
  CASE WHEN p_rejected THEN NULL ELSE p_birth_hash END,
  clock_timestamp()+CASE WHEN p_rejected THEN interval '24 hours' ELSE interval '30 minutes' END)
 ON CONFLICT(session_key) DO UPDATE SET
  state=CASE WHEN p_rejected OR (old.state='rejected' AND old.expires_at>clock_timestamp()) THEN 'rejected' ELSE 'eligible' END,
  birth_hash=CASE WHEN p_rejected OR (old.state='rejected' AND old.expires_at>clock_timestamp()) THEN NULL
    WHEN old.expires_at>clock_timestamp() THEN old.birth_hash ELSE p_birth_hash END,
  expires_at=CASE WHEN old.state='rejected' AND old.expires_at>clock_timestamp() THEN old.expires_at
    WHEN p_rejected THEN clock_timestamp()+interval '24 hours'
    WHEN old.expires_at>clock_timestamp() THEN old.expires_at ELSE clock_timestamp()+interval '30 minutes' END
 RETURNING * INTO r;
 IF r.state='rejected' AND r.pending_token IS NOT NULL THEN
  DELETE FROM email_verification_codes WHERE purpose='signup' AND email IN
   (SELECT email FROM pending_signups WHERE token=r.pending_token);
  DELETE FROM pending_signups WHERE token=r.pending_token;
  UPDATE signup_eligibility_decisions SET pending_token=NULL WHERE session_key=p_key RETURNING * INTO r;
 END IF;
 RETURN NEXT r;
END $$;
CREATE OR REPLACE FUNCTION public.read_signup_eligibility_v1(p_key text)
RETURNS SETOF public.signup_eligibility_decisions LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT * FROM signup_eligibility_decisions WHERE session_key=p_key AND expires_at>statement_timestamp();
$$;
CREATE OR REPLACE FUNCTION public.bind_signup_eligibility_v1(p_key text,p_token uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r signup_eligibility_decisions%ROWTYPE;
BEGIN
 SELECT * INTO r FROM signup_eligibility_decisions WHERE session_key=p_key FOR UPDATE;
 IF NOT FOUND OR r.state<>'eligible' OR r.expires_at<=clock_timestamp() THEN RETURN false; END IF;
 -- A resend replaces its own earlier credentials, not a growing trail of rows.
 IF r.pending_token IS NOT NULL AND r.pending_token<>p_token THEN
  DELETE FROM pending_signups WHERE token=r.pending_token;
 END IF;
 UPDATE signup_eligibility_decisions SET pending_token=p_token WHERE session_key=p_key;
 RETURN true;
END $$;
CREATE OR REPLACE FUNCTION public.prune_signup_eligibility_v1()
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n bigint;
BEGIN
 DELETE FROM signup_eligibility_decisions WHERE expires_at<=clock_timestamp();
 GET DIAGNOSTICS n=ROW_COUNT;
 RETURN n;
END $$;

ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS eligibility_review_required boolean NOT NULL DEFAULT false;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS eligibility_review_reason text;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS eligibility_review_started_at timestamptz;
ALTER TABLE public.rora ADD COLUMN IF NOT EXISTS eligibility_review_reference uuid;
-- Last boundary for both RPC and direct-insert account creation. Existing
-- missing birthdays remain eligible for collection, never automatically for use.
CREATE OR REPLACE FUNCTION public.require_registration_birthday_v1()
RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
DECLARE today date := (clock_timestamp() AT TIME ZONE 'UTC')::date; years integer;
BEGIN
 IF NEW.birth_date IS NULL OR NEW.birth_date<date '1900-01-01' OR NEW.birth_date>today THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
 years=extract(year FROM today)-extract(year FROM NEW.birth_date)
   -CASE WHEN to_char(today,'MM-DD')<to_char(NEW.birth_date,'MM-DD') THEN 1 ELSE 0 END;
 IF years<16 THEN RAISE EXCEPTION 'age_requirement_not_met'; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS registration_birthday_required ON public.rora;
CREATE TRIGGER registration_birthday_required BEFORE INSERT ON public.rora FOR EACH ROW EXECUTE FUNCTION public.require_registration_birthday_v1();
REVOKE ALL ON FUNCTION public.require_registration_birthday_v1() FROM PUBLIC,anon,authenticated;

CREATE OR REPLACE FUNCTION public.hold_account_eligibility_v1(p_user_id bigint,p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE ref uuid;
BEGIN
 IF p_reason NOT IN ('self_declared_under_13','self_declared_under_16','confirmed_under_13','confirmed_under_16','invalid_stored_birthday') THEN RAISE EXCEPTION 'invalid_eligibility_reason'; END IF;
 UPDATE rora SET eligibility_review_required=true,eligibility_review_reason=CASE WHEN p_reason='confirmed_under_13' THEN p_reason WHEN eligibility_review_required AND eligibility_review_reason IN ('confirmed_under_13','confirmed_under_16') THEN eligibility_review_reason ELSE p_reason END,
  eligibility_review_started_at=COALESCE(eligibility_review_started_at,clock_timestamp()),
  eligibility_review_reference=COALESCE(eligibility_review_reference,gen_random_uuid())
 WHERE id=p_user_id RETURNING eligibility_review_reference INTO ref;
 IF NOT FOUND THEN RAISE EXCEPTION 'account_missing'; END IF;
 RETURN ref;
END $$;
CREATE OR REPLACE FUNCTION public.review_account_birthday_v1(p_user_id bigint,p_birth_date date,p_reference uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE age_years integer; today date := (clock_timestamp() AT TIME ZONE 'UTC')::date;
BEGIN
 IF p_birth_date IS NULL OR p_reference IS NULL OR p_birth_date<date '1900-01-01' OR p_birth_date>today THEN RAISE EXCEPTION 'invalid_birth_date'; END IF;
 age_years=extract(year FROM today)-extract(year FROM p_birth_date)
  -CASE WHEN to_char(today,'MM-DD')<to_char(p_birth_date,'MM-DD') THEN 1 ELSE 0 END;
 IF age_years<16 THEN RAISE EXCEPTION 'age_requirement_not_met'; END IF;
 -- Trusted operator only, after proportionate verification recorded in the
 -- restricted case log. No public correction endpoint and no automatic ID ask.
 UPDATE rora SET birth_date=p_birth_date,eligibility_review_required=false,
  eligibility_review_reason=NULL,eligibility_review_started_at=NULL,eligibility_review_reference=NULL
 WHERE id=p_user_id AND eligibility_review_reference=p_reference AND eligibility_review_required
  AND NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'));
 RETURN FOUND;
END $$;
-- Correct a reviewed mistake after closure was queued, but BEFORE a worker
-- claims irreversible cleanup. The same row lock serializes correction/claim.
-- A normal user cannot invoke this or restore a confirmed-underage closure.
CREATE OR REPLACE FUNCTION public.correct_queued_eligibility_closure_v1(
 p_user_id bigint,p_birth_date date,p_reference uuid,p_case_ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r account_deletion_requests%ROWTYPE; a rora%ROWTYPE;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 SELECT * INTO a FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND OR NOT a.eligibility_review_required OR a.eligibility_review_reference IS DISTINCT FROM p_reference THEN RETURN false; END IF;
 SELECT * INTO r FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging') FOR UPDATE;
 IF NOT FOUND OR r.status<>'pending' OR NOT r.forced OR r.reason_code NOT IN ('confirmed_under_13','confirmed_under_16')
  OR p_case_ref IS NULL OR r.plan_snapshot->>'caseReference' IS DISTINCT FROM p_case_ref THEN RETURN false; END IF;
 -- Mark cancelled inside this transaction so the standard, date-validating
 -- correction can run. Any error below rolls the entire operation back.
 UPDATE account_deletion_requests SET status='cancelled',cancelled_at=clock_timestamp(),claim_token=NULL,lease_until=NULL WHERE id=r.id;
 IF NOT review_account_birthday_v1(p_user_id,p_birth_date,p_reference) THEN RAISE EXCEPTION 'correction_not_applied'; END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 WITH restored AS (
  UPDATE verses v SET status=d.prior_status FROM verse_dormancy_records d
  WHERE d.deletion_request_id=r.id AND d.resolved_at IS NULL AND NOT d.independently_changed
   AND v.verse_id=d.verse_id AND v.owner_user_id=p_user_id AND NOT v.is_predefined AND v.status='archived'
   AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='verse' AND s.subject_id=v.verse_id::text AND s.visibility_state<>'visible')
  RETURNING v.verse_id
 ) INSERT INTO account_lifecycle_notices(request_id,verse_id,recipient_id,event)
 SELECT DISTINCT r.id,v.verse_id,m.user_id,'reopened' FROM restored v JOIN verse_memberships m ON m.verse_id=v.verse_id
 WHERE m.user_id<>p_user_id AND m.status<>'inactive' ON CONFLICT DO NOTHING;
 UPDATE verse_dormancy_records SET resolved_at=clock_timestamp(),resolution='deletion_cancelled'
 WHERE deletion_request_id=r.id AND resolved_at IS NULL;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.correct_queued_eligibility_closure_v1(bigint,date,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.correct_queued_eligibility_closure_v1(bigint,date,uuid,text) TO service_role;
-- Reviewed closures reuse the verified purge engine but have NO ordinary
-- recovery delay. The restricted case file records jurisdiction, preservation,
-- correction opportunity and controlled-copy actions before this operator call.
CREATE OR REPLACE FUNCTION public.close_confirmed_underage_account_v1(p_user_id bigint,p_reference uuid,p_case_ref text)
RETURNS bigint LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a rora%ROWTYPE; r account_deletion_requests%ROWTYPE;
BEGIN
 IF p_case_ref IS NULL OR p_case_ref !~ '^RORA-[a-f0-9-]{36}$' THEN RAISE EXCEPTION 'case_reference_required'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 SELECT * INTO a FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND OR NOT a.eligibility_review_required OR a.eligibility_review_reference IS DISTINCT FROM p_reference
   OR a.eligibility_review_reason NOT IN ('confirmed_under_13','confirmed_under_16') THEN RAISE EXCEPTION 'reviewed_underage_finding_required'; END IF;
 SELECT * INTO r FROM request_account_deletion_v2(p_user_id,'eligibility_review',a.eligibility_review_reason,NULL);
 UPDATE account_deletion_requests SET purge_after=LEAST(purge_after,clock_timestamp()),forced=true,
  reason_code=a.eligibility_review_reason,plan_snapshot=plan_snapshot||jsonb_build_object('holdDays',0,'closureKind',a.eligibility_review_reason,'caseReference',p_case_ref)
 WHERE id=r.id;
 UPDATE verse_dormancy_records SET restore_after=clock_timestamp() WHERE deletion_request_id=r.id AND resolved_at IS NULL;
 RETURN r.id;
END $$;
REVOKE ALL ON FUNCTION public.close_confirmed_underage_account_v1(bigint,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.close_confirmed_underage_account_v1(bigint,uuid,text) TO service_role;

CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM rora WHERE id=p_user_id AND eligibility_review_required)
 OR EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
 OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id);
$$;
REVOKE ALL ON FUNCTION public.record_signup_eligibility_v1(text,text,boolean),public.read_signup_eligibility_v1(text),
 public.bind_signup_eligibility_v1(text,uuid),public.prune_signup_eligibility_v1(),
 public.hold_account_eligibility_v1(bigint,text),public.review_account_birthday_v1(bigint,date,uuid),public.account_is_hidden(bigint) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.record_signup_eligibility_v1(text,text,boolean),public.read_signup_eligibility_v1(text),
 public.bind_signup_eligibility_v1(text,uuid),public.prune_signup_eligibility_v1(),
 public.hold_account_eligibility_v1(bigint,text),public.review_account_birthday_v1(bigint,date,uuid),public.account_is_hidden(bigint) TO service_role;
COMMIT;
