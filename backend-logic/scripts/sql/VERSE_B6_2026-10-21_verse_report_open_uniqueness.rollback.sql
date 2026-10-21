-- Rollback of VERSE_B6_2026-10-21_verse_report_open_uniqueness.sql.
-- Drops only the partial unique index; no row is touched. After rollback the
-- B6 API still deduplicates sequential repeats by its read, but two
-- overlapping filings can again both insert (the pre-SR6-04 behaviour).
-- If the API itself is rolled back to a pre-B6 deployment, run this too: a
-- pre-B6 API has no duplicate read and would answer a repeat report with 500.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP INDEX IF EXISTS public.verse_moderation_reports_open_member_target_uniq;
COMMIT;
