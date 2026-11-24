-- Release 2.2.19z (#2704, owner, 23 Nov 2026), migration 70 (forward): the APNs host each installation's token belongs to.
--
-- The app reports no environment with its registration, and the server stamps every row with its own partition
-- (`environment`, from RORA_PUSH_ENVIRONMENT; part of the live-token unique index; unchanged here). A devicectl build's
-- token is a sandbox token, an App Store or TestFlight build's a production one, and each answers BadDeviceToken on the
-- other host. So the dispatcher learns the host per installation (pushDispatchService.sendApnsLearningEnvironment):
-- production first, ONE retry on the other host after BadDeviceToken, and the host that accepted is remembered HERE.
--   apns_environment  NULL      nothing has accepted this token yet (every new install, every token change, every
--                               row that exists today): the next send starts at production.
--                     'production' / 'development'  the host that last accepted this token.
-- Written only by the dispatcher (service_role, conditional on the token hash it sent); reset to NULL by the
-- registration when the token changes. Nothing else reads it. No personal data.
-- A nullable column with no default: no row is rewritten, no existing value changes. service_role's table-level
-- SELECT/INSERT/UPDATE cover the new column; RLS and grants are unchanged.
-- Verify: PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.verify.sql.
-- Rollback: PLATFORM_SWEEP_2026-11-23_70_push_apns_environment.rollback.sql (the code reads the column as optional).
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.push_installations ADD COLUMN IF NOT EXISTS apns_environment text;
DO $m70$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = 'public.push_installations'::regclass
                  AND conname = 'push_installations_apns_environment_check') THEN
    ALTER TABLE public.push_installations ADD CONSTRAINT push_installations_apns_environment_check
      CHECK (apns_environment IS NULL OR apns_environment IN ('development', 'production'));
  END IF;
END $m70$;
COMMENT ON COLUMN public.push_installations.apns_environment IS
  'APNs host that last accepted this token (production|development); NULL until one has. Learned by the dispatcher (production first, one retry on BadDeviceToken); reset on token change. 2.2.19z #2704, migration 70.';
COMMIT;
