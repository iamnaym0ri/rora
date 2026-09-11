-- Rora Admin Panel — Phase 2, Control-Plane Core.
--
-- Two tables, both additive, no data loss, no constraint relaxed.
--
-- WHY THIS IS A MIGRATION FILE AND NOT A DIRECT EDIT (AGENTS.md).
-- It changes the shape of privileged AUDIT and RUN evidence. Every later phase,
-- every incident review, and Phase 3's anomaly rules read these two tables. A
-- durable repo record of exactly what was added, and how existing rows were
-- backfilled, is the difference between a reconstructable history and a schema
-- nobody can explain in six months.
--
-- ─── WHAT THIS DOES NOT DO ──────────────────────────────────────────────────
--
--   · It does NOT widen `privilege_audit_log_actor_kind_check`. Phase 1's three
--     actor kinds stand. The control plane's richer actor vocabulary projects
--     onto them and records the precise kind in `control_plane_actor`, because
--     adding an enum value nothing writes is adding a value a future bug can.
--
--   · It does NOT widen `privilege_audit_log_target_type_check`. The six target
--     types keep their meaning; the control-plane scope rides in its own
--     `scope_ref` column rather than becoming a second spelling of the same
--     concept inside a security constraint.
--
--   · It does NOT relax `privileged_ops_runs.actor_account_id NOT NULL`. That
--     constraint is now load-bearing in a way it was not before: it makes it
--     STRUCTURALLY IMPOSSIBLE for a non-human actor to start a privileged run,
--     which is the strongest available statement of "the Phase 3 observer is
--     read-only". A later phase that wants an automation runner must relax it
--     deliberately, in its own migration, with its own review.
--
--   · It does NOT drop or rewrite `status`. Phase 1 readers keep working and
--     keep seeing running/success/failed; `lifecycle_state` carries the
--     precision beside it.
--
-- Rollback:
--   ALTER TABLE public.privileged_ops_runs
--     DROP CONSTRAINT IF EXISTS privileged_ops_runs_lifecycle_state_check,
--     DROP CONSTRAINT IF EXISTS privileged_ops_runs_effect_state_check,
--     DROP CONSTRAINT IF EXISTS privileged_ops_runs_state_pairing_check,
--     DROP COLUMN IF EXISTS lifecycle_state,
--     DROP COLUMN IF EXISTS effect_state,
--     DROP COLUMN IF EXISTS verification,
--     DROP COLUMN IF EXISTS reconciliation,
--     DROP COLUMN IF EXISTS operation_id,
--     DROP COLUMN IF EXISTS scope_ref;
--   ALTER TABLE public.privilege_audit_log
--     DROP COLUMN IF EXISTS correlation_id,
--     DROP COLUMN IF EXISTS operation_id,
--     DROP COLUMN IF EXISTS scope_ref,
--     DROP COLUMN IF EXISTS control_plane_actor;

BEGIN;

-- ════════════════════════════════════════════════════════════════════════════
-- 1. privileged_ops_runs — the two-axis operation state machine (Core G)
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.privileged_ops_runs
  ADD COLUMN IF NOT EXISTS operation_id     text,
  ADD COLUMN IF NOT EXISTS scope_ref        text,
  ADD COLUMN IF NOT EXISTS lifecycle_state  text,
  ADD COLUMN IF NOT EXISTS effect_state     text,
  ADD COLUMN IF NOT EXISTS verification     jsonb,
  ADD COLUMN IF NOT EXISTS reconciliation   jsonb;

-- Backfill from the three-value `status` these rows already carry.
--
-- The `failed` mapping is the one that matters and it is DELIBERATELY
-- PESSIMISTIC. A historical `failed` row does not record whether its effect
-- landed — that is precisely the information Phase 1's schema could not hold —
-- so it is backfilled as `failed_after_effect` / `effect_possible`, the honest
-- "we do not know". Backfilling it as `failed_before_effect` would be inventing
-- a reassuring fact about four production rows nobody measured.
UPDATE public.privileged_ops_runs
SET lifecycle_state = CASE status
      WHEN 'success' THEN 'completed'
      WHEN 'failed'  THEN 'failed_after_effect'
      ELSE 'started'
    END,
    effect_state = CASE status
      WHEN 'success' THEN 'effect_applied'
      WHEN 'failed'  THEN 'effect_possible'
      ELSE 'no_effect'
    END
WHERE lifecycle_state IS NULL OR effect_state IS NULL;

ALTER TABLE public.privileged_ops_runs
  ALTER COLUMN lifecycle_state SET DEFAULT 'started',
  ALTER COLUMN lifecycle_state SET NOT NULL,
  ALTER COLUMN effect_state SET DEFAULT 'no_effect',
  ALTER COLUMN effect_state SET NOT NULL;

ALTER TABLE public.privileged_ops_runs
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_lifecycle_state_check,
  ADD CONSTRAINT privileged_ops_runs_lifecycle_state_check CHECK (
    lifecycle_state IN (
      'started', 'executed', 'completed',
      'failed_before_effect', 'failed_after_effect',
      'verification_failed', 'reconciliation_required', 'reconciled',
      'cancelled'
    )
  ),
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_effect_state_check,
  ADD CONSTRAINT privileged_ops_runs_effect_state_check CHECK (
    effect_state IN ('no_effect', 'effect_possible', 'effect_applied', 'effect_reverted')
  );

-- THE PAIRING INVARIANTS, enforced a second time.
--
-- `controlPlaneArch/runState.js:assertConsistent` enforces these in code, and
-- that is where a developer gets a clear message. This constraint catches the
-- write that gets past the code: a direct SQL repair, a partially-deployed
-- build, a future service that writes the table without the module. The one
-- sentence it makes unwritable is the one that matters:
--
--     "failed after the effect, and nothing happened."
ALTER TABLE public.privileged_ops_runs
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_state_pairing_check,
  ADD CONSTRAINT privileged_ops_runs_state_pairing_check CHECK (
    (lifecycle_state = 'completed' AND effect_state IN ('no_effect', 'effect_applied'))
    OR (lifecycle_state = 'failed_before_effect' AND effect_state = 'no_effect')
    OR (lifecycle_state = 'cancelled' AND effect_state = 'no_effect')
    OR (lifecycle_state IN ('failed_after_effect', 'verification_failed', 'reconciliation_required')
        AND effect_state <> 'no_effect')
    OR (lifecycle_state IN ('started', 'executed', 'reconciled'))
  );

CREATE INDEX IF NOT EXISTS privileged_ops_runs_open_idx
  ON public.privileged_ops_runs (lifecycle_state, started_at DESC)
  WHERE lifecycle_state IN ('failed_after_effect', 'verification_failed', 'reconciliation_required');

CREATE INDEX IF NOT EXISTS privileged_ops_runs_operation_idx
  ON public.privileged_ops_runs (operation_id, started_at DESC);

COMMENT ON COLUMN public.privileged_ops_runs.lifecycle_state IS
  'Where the run got to. Distinct from effect_state: a run can fail after its effect landed.';
COMMENT ON COLUMN public.privileged_ops_runs.effect_state IS
  'What is true of the world. effect_possible is the honest answer when an effect may or may not have occurred.';
COMMENT ON COLUMN public.privileged_ops_runs.operation_id IS
  'Canonical control-plane operation identity (controlPlaneArch/operationRegistry.js).';
COMMENT ON COLUMN public.privileged_ops_runs.scope_ref IS
  'Canonical control-plane scope string, e.g. platform, system:worker.embed, verse-envelope:12.';
COMMENT ON COLUMN public.privileged_ops_runs.verification IS
  'The verifier outcome: verified | failed | inconclusive, with its evidence.';
COMMENT ON COLUMN public.privileged_ops_runs.reconciliation IS
  'Why this run is open, and what a later pass found.';

-- ════════════════════════════════════════════════════════════════════════════
-- 2. privilege_audit_log — evidence correlation (Core J)
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.privilege_audit_log
  ADD COLUMN IF NOT EXISTS correlation_id       text,
  ADD COLUMN IF NOT EXISTS operation_id         text,
  ADD COLUMN IF NOT EXISTS scope_ref            text,
  ADD COLUMN IF NOT EXISTS control_plane_actor  jsonb;

-- Existing rows stay NULL. A null correlation id is the truthful record for an
-- event written before correlation existed; backfilling one would manufacture a
-- trail that was never followed.

CREATE INDEX IF NOT EXISTS privilege_audit_log_correlation_idx
  ON public.privilege_audit_log (correlation_id)
  WHERE correlation_id IS NOT NULL;

COMMENT ON COLUMN public.privilege_audit_log.correlation_id IS
  'Joins one control-plane operation across audit events and its ops-run row. Unique per invocation, unlike the run ledger''s idempotency hint.';
COMMENT ON COLUMN public.privilege_audit_log.operation_id IS
  'Canonical control-plane operation identity, when this event came from one.';
COMMENT ON COLUMN public.privilege_audit_log.scope_ref IS
  'Canonical control-plane scope string. target_type keeps its own six-value vocabulary and meaning.';
COMMENT ON COLUMN public.privilege_audit_log.control_plane_actor IS
  'The precise control-plane actor when it is richer than the three durable kinds: observer, automation, verse_owner_delegate.';

COMMIT;
