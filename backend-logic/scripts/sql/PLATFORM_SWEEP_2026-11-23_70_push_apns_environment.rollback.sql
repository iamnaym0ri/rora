-- Migration 70 rollback: drops the learned APNs host. Every installation then starts at production again (one extra
-- send after BadDeviceToken for a sandbox token). The 2.2.19z code reads and writes the column as optional.
BEGIN;
SET LOCAL lock_timeout = '5s';
ALTER TABLE public.push_installations DROP CONSTRAINT IF EXISTS push_installations_apns_environment_check;
ALTER TABLE public.push_installations DROP COLUMN IF EXISTS apns_environment;
COMMIT;
