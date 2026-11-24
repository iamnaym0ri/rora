-- Release 2.2.19z.5 owner step L20 rollback: point the notice record back at the r12 terms + r19 privacy pair (generated; do not edit by hand).
-- The events and the 2026-12-02 date stay. The r13 and r20 rows in legal_documents stay: that table is append-only by trigger.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s';
SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0));
DO $rora_legal_r20$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton FOR UPDATE;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-24.r13:83469c3a9122a890' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-24.r20:11fe6c6431bf82a6' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_not_r20'; END IF;
 END $rora_legal_r20$;
UPDATE public.legal_upcoming_notice SET terms_id='terms:2026-11-24.r12:bcec3e71092667af',privacy_id='privacy:2026-11-24.r19:4dc0b774ac8195d3',updated_at=clock_timestamp() WHERE singleton;
DO $rora_legal_r20$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-24.r12:bcec3e71092667af' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-24.r19:4dc0b774ac8195d3' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_unexpected'; END IF;
 END $rora_legal_r20$;
COMMIT;
