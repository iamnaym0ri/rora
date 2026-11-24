-- Release 2.2.19z.3 step L19 verify (run after legal-r19-notice.sql; read-only, rolled back): the served notice record is
-- r12 terms + r19 privacy with the same events, interval, path and date, and both documents are stored verbatim (generated).
BEGIN;
DO $rora_legal_r19_verify$ DECLARE rec public.legal_upcoming_notice; d record; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-24.r12:bcec3e71092667af' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-24.r19:4dc0b774ac8195d3' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'l19_verify_failed_record'; END IF;
 SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d FROM public.legal_documents WHERE id = 'terms:2026-11-24.r12:bcec3e71092667af';
 IF NOT FOUND OR d.kind <> 'terms' OR d.version <> '2026-11-24.r12' OR d.sha256 <> 'bcec3e71092667af2f1653d95b96f7f2c4f35ca3724f733ffd3242606a549375' OR d.actual <> d.sha256 THEN RAISE EXCEPTION 'l19_verify_failed_terms'; END IF;
 SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d FROM public.legal_documents WHERE id = 'privacy:2026-11-24.r19:4dc0b774ac8195d3';
 IF NOT FOUND OR d.kind <> 'privacy' OR d.version <> '2026-11-24.r19' OR d.sha256 <> '4dc0b774ac8195d3133c5aa42699a00be449c62895c88f74c9b6eaab84c0bdc6' OR d.actual <> d.sha256 THEN RAISE EXCEPTION 'l19_verify_failed_privacy'; END IF;
 RAISE NOTICE 'l19_verify_ok';
END $rora_legal_r19_verify$;
ROLLBACK;
