-- Release 2.2.19z.5 step L20 verify (run after legal-r20-notice.sql; read-only, rolled back): the served notice record is
-- r13 terms + r20 privacy with the same events, interval, path and date, and both documents are stored verbatim (generated).
BEGIN;
DO $rora_legal_r20_verify$ DECLARE rec public.legal_upcoming_notice; d record; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-24.r13:83469c3a9122a890' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-24.r20:11fe6c6431bf82a6' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'l20_verify_failed_record'; END IF;
 SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d FROM public.legal_documents WHERE id = 'terms:2026-11-24.r13:83469c3a9122a890';
 IF NOT FOUND OR d.kind <> 'terms' OR d.version <> '2026-11-24.r13' OR d.sha256 <> '83469c3a9122a8902c65425eeb5ba28ae8135b7b3e777e88400a40488983cce3' OR d.actual <> d.sha256 THEN RAISE EXCEPTION 'l20_verify_failed_terms'; END IF;
 SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d FROM public.legal_documents WHERE id = 'privacy:2026-11-24.r20:11fe6c6431bf82a6';
 IF NOT FOUND OR d.kind <> 'privacy' OR d.version <> '2026-11-24.r20' OR d.sha256 <> '11fe6c6431bf82a69203467a494b215c83f29c137421ef77ed96a739faf648bd' OR d.actual <> d.sha256 THEN RAISE EXCEPTION 'l20_verify_failed_privacy'; END IF;
 RAISE NOTICE 'l20_verify_ok';
END $rora_legal_r20_verify$;
ROLLBACK;
