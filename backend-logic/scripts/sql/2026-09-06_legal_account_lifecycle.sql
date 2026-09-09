-- Consequential lifecycle change. Apply with the matching application release,
-- after the disposable proof and media-origin/copy inventory release checks.
-- This file does not run a purge and must not be used as a production test.
BEGIN;
ALTER TABLE public.account_deletion_requests
  DROP CONSTRAINT IF EXISTS account_deletion_requests_status_check;
ALTER TABLE public.account_deletion_requests
  ADD CONSTRAINT account_deletion_requests_status_check
    CHECK (status IN ('pending','purging','cancelled','purged')),
  ADD COLUMN IF NOT EXISTS cleanup_user_id bigint,
  ADD COLUMN IF NOT EXISTS claim_token uuid,
  ADD COLUMN IF NOT EXISTS lease_until timestamptz,
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_error_code text;
UPDATE public.account_deletion_requests SET cleanup_user_id=user_id
WHERE status='pending' AND cleanup_user_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS account_deletion_one_active
  ON public.account_deletion_requests(cleanup_user_id) WHERE status IN ('pending','purging');
ALTER TABLE public.verse_dormancy_records
  ADD COLUMN IF NOT EXISTS deletion_request_id bigint REFERENCES public.account_deletion_requests(id),
  ADD COLUMN IF NOT EXISTS independently_changed boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.account_cleanup_steps (
  request_id bigint NOT NULL REFERENCES public.account_deletion_requests(id),
  step text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','succeeded','failed')),
  attempts integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  error_code text,
  PRIMARY KEY(request_id,step)
);
CREATE TABLE IF NOT EXISTS public.account_lifecycle_notices (
  request_id bigint NOT NULL REFERENCES public.account_deletion_requests(id),
  verse_id bigint NOT NULL, recipient_id bigint NOT NULL,
  event text NOT NULL CHECK(event IN ('closed','reopened')),
  delivered_at timestamptz,
  PRIMARY KEY(request_id,verse_id,recipient_id,event)
);
-- These identifiers are a restricted anti-resurrection ledger, not an anonymous
-- analytics record. Retain until every registered backup/copy has aged out.
CREATE TABLE IF NOT EXISTS public.account_erasure_ledger (
  user_id bigint PRIMARY KEY, request_id bigint NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  review_after timestamptz NOT NULL DEFAULT now()+interval '90 days'
);
ALTER TABLE public.account_cleanup_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_lifecycle_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.account_erasure_ledger ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.account_cleanup_steps,public.account_lifecycle_notices,public.account_erasure_ledger FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.account_cleanup_steps,public.account_lifecycle_notices,public.account_erasure_ledger TO service_role;

CREATE OR REPLACE FUNCTION public.account_is_hidden(p_user_id bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM account_deletion_requests
   WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging'))
 OR EXISTS(SELECT 1 FROM account_erasure_ledger WHERE user_id=p_user_id);
$$;

-- A transfer which already committed is respected. New transfers/ordinary
-- writes from a pending owner cannot re-open an archived Verse.
CREATE OR REPLACE FUNCTION public.guard_lifecycle_verse_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF current_setting('rora.lifecycle_transition',true)='yes' THEN RETURN NEW; END IF;
 IF OLD.owner_user_id IS DISTINCT FROM NEW.owner_user_id
    AND NEW.owner_user_id IS NOT NULL AND account_is_hidden(OLD.owner_user_id) THEN
   RAISE EXCEPTION 'account_pending_deletion' USING ERRCODE='P0001';
 END IF;
 UPDATE verse_dormancy_records SET independently_changed=true
 WHERE verse_id=OLD.verse_id AND deletion_request_id IS NOT NULL AND resolved_at IS NULL;
 RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS guard_lifecycle_verse_change ON public.verses;
CREATE TRIGGER guard_lifecycle_verse_change BEFORE UPDATE OF status,owner_user_id ON public.verses
FOR EACH ROW EXECUTE FUNCTION public.guard_lifecycle_verse_change();

CREATE OR REPLACE FUNCTION public.request_account_deletion_v2(
 p_user_id bigint,p_requested_from text DEFAULT NULL,p_reason text DEFAULT NULL,p_additional_info text DEFAULT NULL)
RETURNS SETOF public.account_deletion_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r account_deletion_requests; v_now timestamptz:=clock_timestamp();
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 PERFORM 1 FROM rora WHERE id=p_user_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'account_missing'; END IF;
 SELECT * INTO r FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging') FOR UPDATE;
 IF FOUND THEN RETURN NEXT r; RETURN; END IF;
 INSERT INTO account_deletion_requests(user_id,cleanup_user_id,status,requested_at,purge_after,
   plan_snapshot,requested_from,reason_code,additional_info,forced)
 VALUES(p_user_id,p_user_id,'pending',v_now,v_now+interval '720 hours','{}',p_requested_from,p_reason,p_additional_info,false)
 RETURNING * INTO r;
 PERFORM 1 FROM verses WHERE owner_user_id=p_user_id AND NOT is_predefined ORDER BY verse_id FOR UPDATE;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 INSERT INTO verse_dormancy_records(verse_id,owner_user_id,lifecycle_kind,prior_status,restore_after,deletion_request_id)
 SELECT verse_id,p_user_id,'deletion',status,r.purge_after,r.id FROM verses
 WHERE owner_user_id=p_user_id AND NOT is_predefined AND status NOT IN ('discarded','deleted','removed')
 ON CONFLICT(verse_id) WHERE resolved_at IS NULL DO UPDATE
 SET lifecycle_kind='deletion',deletion_request_id=r.id,restore_after=r.purge_after;
 UPDATE verses SET status='archived' WHERE verse_id IN
   (SELECT verse_id FROM verse_dormancy_records WHERE deletion_request_id=r.id AND resolved_at IS NULL)
   AND owner_user_id=p_user_id AND NOT is_predefined;
 INSERT INTO account_lifecycle_notices(request_id,verse_id,recipient_id,event)
 SELECT DISTINCT r.id,d.verse_id,m.user_id,'closed' FROM verse_dormancy_records d
 JOIN verse_memberships m ON m.verse_id=d.verse_id
 WHERE d.deletion_request_id=r.id AND m.user_id<>p_user_id AND m.status<>'inactive'
 ON CONFLICT DO NOTHING;
 INSERT INTO account_cleanup_steps(request_id,step)
 SELECT r.id,unnest(ARRAY['media','derived_data','database','sessions','retained_copies']);
 UPDATE account_deletion_requests SET plan_snapshot=jsonb_build_object('holdDays',30,'archivedVerseIds',
   coalesce((SELECT jsonb_agg(verse_id) FROM verse_dormancy_records WHERE deletion_request_id=r.id),'[]'::jsonb))
 WHERE id=r.id RETURNING * INTO r;
 RETURN NEXT r;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_account_deletion_v2(p_user_id bigint)
RETURNS SETOF public.account_deletion_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r account_deletion_requests;
BEGIN
 PERFORM pg_advisory_xact_lock(hashtextextended('verse-transfer-owner:'||p_user_id,0));
 SELECT * INTO r FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status IN ('pending','purging') FOR UPDATE;
 IF NOT FOUND THEN RETURN; END IF;
 -- Use wall time AFTER acquiring the lock. A transaction begun before expiry
 -- must not restore after waiting for a concurrent claim across the deadline.
 IF r.status<>'pending' OR r.purge_after<=clock_timestamp() THEN
   RAISE EXCEPTION 'recovery_window_closed' USING ERRCODE='P0001';
 END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 WITH restored AS (
   UPDATE verses v SET status=d.prior_status FROM verse_dormancy_records d
   WHERE d.deletion_request_id=r.id AND d.resolved_at IS NULL AND NOT d.independently_changed
     AND v.verse_id=d.verse_id AND v.owner_user_id=p_user_id AND NOT v.is_predefined AND v.status='archived'
     AND NOT EXISTS(SELECT 1 FROM moderation_subject_state s WHERE s.subject_type='verse'
       AND s.subject_id=v.verse_id::text AND s.visibility_state<>'visible')
   RETURNING v.verse_id
 ) INSERT INTO account_lifecycle_notices(request_id,verse_id,recipient_id,event)
 SELECT DISTINCT r.id,v.verse_id,m.user_id,'reopened' FROM restored v
 JOIN verse_memberships m ON m.verse_id=v.verse_id WHERE m.user_id<>p_user_id AND m.status<>'inactive'
 ON CONFLICT DO NOTHING;
 UPDATE verse_dormancy_records SET resolved_at=clock_timestamp(),resolution='deletion_cancelled'
 WHERE deletion_request_id=r.id AND resolved_at IS NULL;
 UPDATE account_deletion_requests SET status='cancelled',cancelled_at=clock_timestamp(),claim_token=NULL,lease_until=NULL
 WHERE id=r.id RETURNING * INTO r;
 RETURN NEXT r;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_account_purge_v2(p_request_id bigint)
RETURNS SETOF public.account_deletion_requests LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 RETURN QUERY UPDATE account_deletion_requests
 SET status='purging',claim_token=gen_random_uuid(),lease_until=clock_timestamp()+interval '30 minutes',attempts=attempts+1
 WHERE id=p_request_id AND cleanup_user_id IS NOT NULL AND purge_after<=clock_timestamp()
   AND (status='pending' OR (status='purging' AND lease_until<clock_timestamp())) RETURNING *;
END;
$$;
CREATE OR REPLACE FUNCTION public.record_account_cleanup_step_v2(p_request_id bigint,p_token uuid,p_step text,p_error_code text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 PERFORM 1 FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 UPDATE account_cleanup_steps SET status=CASE WHEN p_error_code IS NULL THEN 'succeeded' ELSE 'failed' END,
 attempts=attempts+1,updated_at=clock_timestamp(),error_code=left(p_error_code,80)
 WHERE request_id=p_request_id AND step=p_step;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown_cleanup_step'; END IF;
 UPDATE account_deletion_requests SET last_error_code=left(p_error_code,80),lease_until=clock_timestamp()+interval '30 minutes' WHERE id=p_request_id;
END;
$$;
CREATE OR REPLACE FUNCTION public.finish_account_purge_v2(p_request_id bigint,p_token uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r account_deletion_requests;
BEGIN
 SELECT * INTO r FROM account_deletion_requests WHERE id=p_request_id AND status='purging' AND claim_token=p_token FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'purge_claim_lost'; END IF;
 IF (SELECT count(*) FROM account_cleanup_steps WHERE request_id=r.id AND status='succeeded')<>5
 THEN RAISE EXCEPTION 'cleanup_incomplete'; END IF;
 IF EXISTS(SELECT 1 FROM rora WHERE id=r.cleanup_user_id) THEN RAISE EXCEPTION 'account_not_erased'; END IF;
 INSERT INTO account_erasure_ledger(user_id,request_id) VALUES(r.cleanup_user_id,r.id) ON CONFLICT DO NOTHING;
 UPDATE account_deletion_requests SET status='purged',purged_at=clock_timestamp(),user_id=NULL,
 cleanup_user_id=NULL,requested_from=NULL,reason_code=NULL,additional_info=NULL,plan_snapshot='{}',
 claim_token=NULL,lease_until=NULL,last_error_code=NULL WHERE id=r.id;
END;
$$;

-- Harden the old finalizer too: no transfer reversal, no system-environment
-- closure, no ownerless active environment. Called only by a claimed purge.
CREATE OR REPLACE FUNCTION public.finalize_deleted_owner_verses(p_user_id bigint)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n integer;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM account_deletion_requests WHERE cleanup_user_id=p_user_id AND status='purging') THEN
   RAISE EXCEPTION 'purge_not_claimed';
 END IF;
 PERFORM set_config('rora.lifecycle_transition','yes',true);
 DELETE FROM profile_verse_publications WHERE owner_user_id=p_user_id;
 UPDATE verses SET owner_user_id=NULL,status='archived',builder_config='{}',compiled_payload='{}',governance='{}' WHERE owner_user_id=p_user_id AND NOT is_predefined;
 GET DIAGNOSTICS n=ROW_COUNT;
 UPDATE verse_dormancy_records SET owner_user_id=NULL,resolved_at=clock_timestamp(),resolution='owner_deleted'
 WHERE owner_user_id=p_user_id AND lifecycle_kind='deletion' AND resolved_at IS NULL;
 RETURN n;
END;
$$;

-- Missing migration/functions must fail closed at application seams.
REVOKE ALL ON FUNCTION public.account_is_hidden(bigint),public.guard_lifecycle_verse_change(),
 public.request_account_deletion_v2(bigint,text,text,text),public.cancel_account_deletion_v2(bigint),
 public.claim_account_purge_v2(bigint),public.record_account_cleanup_step_v2(bigint,uuid,text,text),
 public.finish_account_purge_v2(bigint,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.account_is_hidden(bigint),public.request_account_deletion_v2(bigint,text,text,text),
 public.cancel_account_deletion_v2(bigint),public.claim_account_purge_v2(bigint),
 public.record_account_cleanup_step_v2(bigint,uuid,text,text),public.finish_account_purge_v2(bigint,uuid) TO service_role;
-- Stable event keys already pass through the existing inbox service. Enforce
-- uniqueness for this new namespace, including concurrent delivery attempts.
CREATE UNIQUE INDEX IF NOT EXISTS account_lifecycle_inbox_dedupe ON public.inbox_events(idempotency_key)
 WHERE idempotency_key LIKE 'lifecycle:%';
COMMIT;
