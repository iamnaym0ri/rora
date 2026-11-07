-- Round 2.2.6 owner step L10 rollback: point the notice record back at the noticed r9 pair (generated; do not edit by hand).
-- The events and the 2026-12-02 date stay. The two r10 rows in legal_documents stay: that table is append-only by trigger.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s';
SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0));
DO $rora_legal_r10$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton FOR UPDATE;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-11-07.r10:061447ce159b0e4f' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-11-07.r10:d9d31006a4682a3d' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_not_r10'; END IF;
 END $rora_legal_r10$;
UPDATE public.legal_upcoming_notice SET terms_id='terms:2026-10-31.r9:55c1b023719c72cc',privacy_id='privacy:2026-10-31.r9:9540fa379d3d13ba',updated_at=clock_timestamp() WHERE singleton;
DO $rora_legal_r10$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-10-31.r9:55c1b023719c72cc' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-10-31.r9:9540fa379d3d13ba' OR rec.notice_path IS DISTINCT FROM '/legal/upcoming'
  OR rec.notice_interval_days IS DISTINCT FROM 31 OR rec.published_at IS DISTINCT FROM '2026-10-31T15:47:40Z'::timestamptz OR rec.notified_at IS DISTINCT FROM '2026-10-31T15:49:18Z'::timestamptz
  OR rec.effective_date IS DISTINCT FROM DATE '2026-12-02' THEN RAISE EXCEPTION 'notice_record_unexpected'; END IF;
 END $rora_legal_r10$;
COMMIT;
