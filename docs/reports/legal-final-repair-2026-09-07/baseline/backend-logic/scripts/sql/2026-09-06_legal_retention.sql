BEGIN;
CREATE TABLE IF NOT EXISTS public.legal_maintenance_runs (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 started_at timestamptz NOT NULL DEFAULT clock_timestamp(),finished_at timestamptz,
 outcome text NOT NULL DEFAULT 'running',counts jsonb NOT NULL DEFAULT '{}',error_code text
);
ALTER TABLE public.legal_maintenance_runs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.legal_maintenance_runs FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.legal_maintenance_runs TO service_role;
CREATE OR REPLACE FUNCTION public.prune_legal_expired_records_v1()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE report jsonb:='{}'; n integer; run_id bigint;
BEGIN
 IF NOT pg_try_advisory_xact_lock(hashtextextended('legal-retention-v1',0)) THEN RETURN '{"skipped":true}'; END IF;
 INSERT INTO legal_maintenance_runs DEFAULT VALUES RETURNING id INTO run_id;
 BEGIN
  DELETE FROM pending_signups WHERE expires_at<=clock_timestamp();GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredSignups',n);
  DELETE FROM email_verification_codes WHERE expires_at<=clock_timestamp() OR consumed_at IS NOT NULL;GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredOrConsumedCodes',n);
  DELETE FROM session WHERE expire<=clock_timestamp();GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredSessions',n);
  DELETE FROM intelligence_calls WHERE retain_until<=clock_timestamp();GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredIntelligenceCalls',n);
  DELETE FROM intelligence_accounting_gaps WHERE retain_until<=clock_timestamp();GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredAccountingGaps',n);
  DELETE FROM intelligence_runs WHERE retain_until<=clock_timestamp()
    AND NOT EXISTS(SELECT 1 FROM intelligence_calls c WHERE c.run_id=intelligence_runs.run_id);GET DIAGNOSTICS n=ROW_COUNT;
  report:=report||jsonb_build_object('expiredIntelligenceRuns',n);
  DELETE FROM legal_maintenance_runs WHERE started_at<clock_timestamp()-interval '30 days';
  UPDATE legal_maintenance_runs SET finished_at=clock_timestamp(),outcome='succeeded',counts=report WHERE id=run_id;
 EXCEPTION WHEN OTHERS THEN
  UPDATE legal_maintenance_runs SET finished_at=clock_timestamp(),outcome='failed',error_code=SQLSTATE WHERE id=run_id;
  RETURN jsonb_build_object('failed',true,'errorCode',SQLSTATE);
 END;
 RETURN report;
END;
$$;
CREATE OR REPLACE FUNCTION public.guard_post_derivative_write()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM rora_posts p LEFT JOIN verses v ON v.verse_id::text=p.verse_id::text
 WHERE p.id=NEW.post_id AND p.visibility='public' AND NOT account_is_hidden(p.user_id)
 AND (v.verse_id IS NULL OR (v.status='active' AND v.visibility='public'))
 AND NOT EXISTS(SELECT 1 FROM verse_user_settings st WHERE st.user_id=p.user_id AND st.settings #>> '{privacy,accountPrivate}'='true')
 AND NOT EXISTS(SELECT 1 FROM moderation_subject_state m WHERE m.subject_type='post' AND m.subject_id=p.id::text AND m.visibility_state<>'visible'))
 THEN RAISE EXCEPTION 'source_not_eligible'; END IF;
 RETURN NEW;
END;
$$;
CREATE TRIGGER guard_post_derivative_write BEFORE INSERT OR UPDATE ON verse_feed_post_features
 FOR EACH ROW EXECUTE FUNCTION guard_post_derivative_write();
REVOKE ALL ON FUNCTION public.prune_legal_expired_records_v1(),public.guard_post_derivative_write() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.prune_legal_expired_records_v1() TO service_role;
COMMIT;
