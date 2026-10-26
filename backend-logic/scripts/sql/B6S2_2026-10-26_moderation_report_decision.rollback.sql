-- Rollback of VERSE-B6S2 migration #4 (B6S2_2026-10-26_moderation_report_decision.sql).
-- Drops the function. Decisions already made stay as they are (data retention:
-- nothing is rewritten). Roll the API back with it: without the function the
-- API refuses report decisions (503, nothing written).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.decide_verse_moderation_report_v1(bigint, bigint, text, jsonb, jsonb);
COMMIT;
