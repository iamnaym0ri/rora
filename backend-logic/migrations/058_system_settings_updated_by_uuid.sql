-- Migration 058: Fix system_settings.updated_by column type.
-- Original migration 053 declared updated_by as bigint, but all writers pass
-- req.privilegedActor.id which is a UUID (privileged_accounts.id is UUID).
-- Result: every admin-portal signup/waitlist/backer/email-sender mode toggle
-- fails with "invalid input syntax for type bigint".
-- Convert the column to UUID and wire it to privileged_accounts so the audit
-- link is enforced at the schema level.

ALTER TABLE system_settings
  ALTER COLUMN updated_by DROP DEFAULT;

ALTER TABLE system_settings
  ALTER COLUMN updated_by TYPE uuid USING NULL;

ALTER TABLE system_settings
  ADD CONSTRAINT system_settings_updated_by_fkey
  FOREIGN KEY (updated_by)
  REFERENCES privileged_accounts(id)
  ON DELETE SET NULL;
