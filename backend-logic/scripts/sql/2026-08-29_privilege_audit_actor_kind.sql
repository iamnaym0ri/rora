-- Phase 1 authority/safety truth repair.
--
-- Failed login attempts happen before authentication and therefore do not have
-- a privileged actor account or tier. The old NOT NULL shape made those events
-- impossible to persist truthfully. Existing authenticated rows retain their
-- identity and are backfilled as privileged_account actors.
--
-- Rollback (only if no unauthenticated/system rows remain):
--   DELETE FROM public.privilege_audit_log WHERE actor_kind <> 'privileged_account';
--   ALTER TABLE public.privilege_audit_log ALTER COLUMN actor_account_id SET NOT NULL;
--   ALTER TABLE public.privilege_audit_log ALTER COLUMN actor_tier SET NOT NULL;
--   ALTER TABLE public.privilege_audit_log DROP CONSTRAINT privilege_audit_log_actor_shape_check;
--   ALTER TABLE public.privilege_audit_log DROP CONSTRAINT privilege_audit_log_actor_kind_check;
--   ALTER TABLE public.privilege_audit_log DROP COLUMN actor_kind;

BEGIN;

ALTER TABLE public.privilege_audit_log
  ADD COLUMN IF NOT EXISTS actor_kind text;

UPDATE public.privilege_audit_log
SET actor_kind = 'privileged_account'
WHERE actor_kind IS NULL;

ALTER TABLE public.privilege_audit_log
  ALTER COLUMN actor_kind SET DEFAULT 'privileged_account',
  ALTER COLUMN actor_kind SET NOT NULL,
  ALTER COLUMN actor_account_id DROP NOT NULL,
  ALTER COLUMN actor_tier DROP NOT NULL;

ALTER TABLE public.privilege_audit_log
  DROP CONSTRAINT IF EXISTS privilege_audit_log_actor_kind_check,
  ADD CONSTRAINT privilege_audit_log_actor_kind_check
    CHECK (actor_kind IN ('privileged_account', 'unauthenticated', 'system')),
  DROP CONSTRAINT IF EXISTS privilege_audit_log_actor_shape_check,
  ADD CONSTRAINT privilege_audit_log_actor_shape_check CHECK (
    (
      actor_kind = 'privileged_account'
      AND actor_account_id IS NOT NULL
      AND actor_tier IN ('mod', 'admin', 'root')
    )
    OR
    (
      actor_kind IN ('unauthenticated', 'system')
      AND actor_account_id IS NULL
      AND actor_tier IS NULL
    )
  );

COMMENT ON COLUMN public.privilege_audit_log.actor_kind IS
  'Truthful actor classification: authenticated privileged account, unauthenticated attempt, or system process.';

COMMIT;
