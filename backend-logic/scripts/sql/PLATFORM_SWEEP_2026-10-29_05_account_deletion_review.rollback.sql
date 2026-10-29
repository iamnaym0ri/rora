-- Rollback for PLATFORM_SWEEP_2026-10-29_05_account_deletion_review.sql.
-- Data-preserving: drops only the three functions 05 added. Tasks, staff-record
-- controls and copy reviews recorded through them stay (they are the legal
-- record of reviews already made, and the purge gate reads them unchanged).
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.apply_account_deletion_reviews_v1(uuid, uuid, bigint, text, jsonb);
DROP FUNCTION IF EXISTS public.account_deletion_review_status_v1(uuid, uuid, bigint, text);
DROP FUNCTION IF EXISTS public.open_account_deletion_review_v1(uuid, bigint);
COMMIT;
