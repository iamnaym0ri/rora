-- Release 2 owner step L rollback: restore the previous notice record (generated; do not edit by hand).
-- The two v2 rows in legal_documents stay: that table is append-only by trigger, and nothing reads an unselected row.
BEGIN;
SET LOCAL lock_timeout='5s'; SET LOCAL statement_timeout='15s';
SELECT pg_advisory_xact_lock(hashtextextended('rora-legal-schema-release',0));
DO $rora_legal_v2$ DECLARE rec public.legal_upcoming_notice; BEGIN
 SELECT * INTO rec FROM public.legal_upcoming_notice WHERE singleton FOR UPDATE;
 IF NOT FOUND OR rec.terms_id IS DISTINCT FROM 'terms:2026-10-31.r9:55c1b023719c72cc' OR rec.privacy_id IS DISTINCT FROM 'privacy:2026-10-31.r9:9540fa379d3d13ba' THEN RAISE EXCEPTION 'notice_record_not_v2'; END IF;
 END $rora_legal_v2$;
UPDATE public.legal_upcoming_notice SET terms_id='terms:2026-09-08.r5:d8976c930f732319',privacy_id='privacy:2026-09-09.r6:6c07fc4c65bec7d8',notice_interval_days=30,published_at=NULL,notified_at=NULL,effective_date=NULL,updated_at=clock_timestamp() WHERE singleton;
COMMIT;
