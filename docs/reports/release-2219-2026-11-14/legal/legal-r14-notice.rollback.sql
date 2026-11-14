-- Release 2.2.19 owner step L14 rollback: point the notice record back at the r10 terms + r13 privacy pair (generated; do not edit by hand).
-- The events and the 2026-12-02 date stay. The r11 and r14 rows in legal_documents stay: that table is append-only by trigger.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s';
SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0));
DO $rora_legal_r14$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton FOR UPDATE;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-14.r11:b2559880b4ee2b0c' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-14.r14:6ce9a23332a3b49e' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_not_r14'; END IF;
 END $rora_legal_r14$;
UPDATE public.legal_upcoming_notice SET terms_id='terms:2026-11-07.r10:061447ce159b0e4f',privacy_id='privacy:2026-11-13.r13:8ab24fac9a24518a',updated_at=clock_timestamp() WHERE singleton;
DO $rora_legal_r14$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-07.r10:061447ce159b0e4f' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-13.r13:8ab24fac9a24518a' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_unexpected'; END IF;
 END $rora_legal_r14$;
COMMIT;
