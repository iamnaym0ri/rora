-- Intelligence Core — activation is performed by a PRIVILEGED ACCOUNT.
--
-- The ledger migration gave both revision tables
-- `activated_by_account_id bigint REFERENCES public.rora(id)` and required it
-- whenever a revision is active. That is the wrong authority.
--
-- Activating a routing or pricing revision is a root-gated privileged action.
-- The actor is a row in `privileged_accounts`, not a Rora user — and the live
-- root account has `linked_user_id = NULL`, so under the original shape the
-- only account permitted to activate a revision was structurally incapable of
-- satisfying the constraint that records who activated it.
--
-- Found by building the root-gated route rather than by reading the schema: the
-- SQL activation used earlier had quietly attributed the change to a user id,
-- which is why the mismatch stayed invisible.

BEGIN;

ALTER TABLE public.intelligence_routing_revisions
  ADD COLUMN IF NOT EXISTS activated_by_privileged_account_id uuid
    REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS created_by_privileged_account_id uuid
    REFERENCES public.privileged_accounts(id) ON DELETE SET NULL;

ALTER TABLE public.intelligence_pricing_revisions
  ADD COLUMN IF NOT EXISTS activated_by_privileged_account_id uuid
    REFERENCES public.privileged_accounts(id) ON DELETE SET NULL;

-- The activation shape now names the privileged actor. The old user column is
-- kept, nullable and unconstrained, so the SQL-era rows stay readable rather
-- than being rewritten — this plane does not edit its own history.
ALTER TABLE public.intelligence_routing_revisions
  DROP CONSTRAINT IF EXISTS intelligence_routing_active_shape;
ALTER TABLE public.intelligence_routing_revisions
  ADD CONSTRAINT intelligence_routing_active_shape CHECK (
    status <> 'active'
    OR (activated_at IS NOT NULL AND activated_by_privileged_account_id IS NOT NULL)
  ) NOT VALID;

ALTER TABLE public.intelligence_pricing_revisions
  DROP CONSTRAINT IF EXISTS intelligence_pricing_active_shape;
ALTER TABLE public.intelligence_pricing_revisions
  ADD CONSTRAINT intelligence_pricing_active_shape CHECK (
    status <> 'active'
    OR (activated_at IS NOT NULL AND activated_by_privileged_account_id IS NOT NULL)
  ) NOT VALID;

-- NOT VALID deliberately: the rows activated by direct SQL during the
-- development rollout predate this column and cannot satisfy it. The constraint
-- binds every future activation and leaves the historical rows legible, which is
-- the honest outcome for an append-oriented plane. VALIDATE once those rows are
-- reset.

COMMENT ON COLUMN public.intelligence_routing_revisions.activated_by_privileged_account_id IS
  'The privileged account that activated this revision. Activation is a root-gated action; the actor is a privileged_accounts row, not a Rora user.';

COMMIT;

-- ── rollback ────────────────────────────────────────────────────────────────
-- BEGIN;
-- ALTER TABLE public.intelligence_routing_revisions DROP CONSTRAINT IF EXISTS intelligence_routing_active_shape;
-- ALTER TABLE public.intelligence_routing_revisions
--   ADD CONSTRAINT intelligence_routing_active_shape CHECK (
--     status <> 'active' OR (activated_at IS NOT NULL AND activated_by_account_id IS NOT NULL));
-- ALTER TABLE public.intelligence_routing_revisions
--   DROP COLUMN IF EXISTS activated_by_privileged_account_id,
--   DROP COLUMN IF EXISTS created_by_privileged_account_id;
-- ALTER TABLE public.intelligence_pricing_revisions DROP CONSTRAINT IF EXISTS intelligence_pricing_active_shape;
-- ALTER TABLE public.intelligence_pricing_revisions
--   ADD CONSTRAINT intelligence_pricing_active_shape CHECK (
--     status <> 'active' OR activated_at IS NOT NULL);
-- ALTER TABLE public.intelligence_pricing_revisions DROP COLUMN IF EXISTS activated_by_privileged_account_id;
-- COMMIT;
