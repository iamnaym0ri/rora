-- Rollback of MAIN_B5_2026-10-18_dormant_subaccounts.sql. Run only after the
-- API is on a build that does not call set_self_verse_identity_dormant_v1 (R2
-- never does). Dormant personas keep their state: they have no purge timer, so
-- nothing purges them, and the existing restore path still reactivates a
-- non-first-generation persona. No row is changed here.
BEGIN;
SET LOCAL lock_timeout = '5s';
DROP FUNCTION IF EXISTS public.set_self_verse_identity_dormant_v1(bigint, bigint, text);
COMMIT;
