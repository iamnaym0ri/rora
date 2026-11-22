-- Release 2.2.19u step L18 verify (run after legal-r18-notice.sql; read-only, rolled back): the served notice record is
-- r11 terms + r18 privacy with the same events, interval, path and date, and the r18 document is stored verbatim.
BEGIN;
DO $rora_legal_r18_verify$ DECLARE rec public.legal_upcoming_notice; d record; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-14.r11:b2559880b4ee2b0c'
  OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-22.r18:16df9baed99b52cd' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz
  OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02'
 THEN RAISE EXCEPTION 'l18_verify_failed_record'; END IF;
 SELECT kind, version, sha256, encode(sha256(convert_to(content_text, 'UTF8')), 'hex') AS actual INTO d
   FROM public.legal_documents WHERE id = 'privacy:2026-11-22.r18:16df9baed99b52cd';
 IF NOT FOUND OR d.kind <> 'privacy' OR d.version <> '2026-11-22.r18'
  OR d.sha256 <> '16df9baed99b52cd367af9c0c74b448855b4a2ddb1d3ec58c728f9db0cebb607' OR d.actual <> d.sha256
 THEN RAISE EXCEPTION 'l18_verify_failed_document'; END IF;
 RAISE NOTICE 'l18_verify_ok';
END $rora_legal_r18_verify$;
ROLLBACK;
