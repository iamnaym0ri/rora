-- Migration 062: Phase 11A — Verse Owner Audit Events
--
-- Replaces the controlOverviewService.js audit placeholder with a durable
-- per-verse history of owner-side actions (config patches, governance
-- changes, behavior policy changes, support-related toggles). The owner
-- control room reads from this table to surface real history.
--
-- This is the OWNER-side counterpart to `privilege_audit_log` (admin/staff
-- audit). The two audits are deliberately separate:
--   - privilege_audit_log: privileged staff actions, actor_account_id is a
--     UUID into privileged_accounts.
--   - verse_owner_audit_events: verse-owner actions, actor_user_id is a
--     BIGINT into the rora users table (matches verses.owner_user_id).
--
-- Reference: docs/parkingLot.md §TASK 2 — OWNER AUDIT HISTORY BACKBONE.

BEGIN;

CREATE TABLE IF NOT EXISTS public.verse_owner_audit_events (
  id                   BIGSERIAL PRIMARY KEY,
  verse_id             BIGINT NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  actor_user_id        BIGINT,
  actor_subaccount_id  BIGINT,
  action_type          TEXT NOT NULL,
  target_type          TEXT,
  target_id            TEXT,
  summary              TEXT,
  before_state         JSONB,
  after_state          JSONB,
  impact               JSONB,
  metadata             JSONB NOT NULL DEFAULT '{}'::jsonb,
  trace_id             TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.verse_owner_audit_events
  IS 'Phase 11A — durable owner-side audit log per verse. Read by the owner control room overview. One row per applied owner action (config patch, governance change, behavior policy change). Not written for dry-runs.';

COMMENT ON COLUMN public.verse_owner_audit_events.actor_user_id
  IS 'Rora user id of the acting owner (BIGINT, matches verses.owner_user_id).';

COMMENT ON COLUMN public.verse_owner_audit_events.actor_subaccount_id
  IS 'Per-verse subaccount id of the actor when applicable (BIGINT into verse_sub_accounts.id). Nullable.';

COMMENT ON COLUMN public.verse_owner_audit_events.action_type
  IS 'Stable action token (e.g. owner.config.patched, owner.governance.changed, owner.behavior.changed).';

COMMENT ON COLUMN public.verse_owner_audit_events.before_state
  IS 'Sanitized snapshot of the relevant fields before the action. May be NULL for actions where before-state is not meaningful.';

COMMENT ON COLUMN public.verse_owner_audit_events.after_state
  IS 'Sanitized snapshot of the relevant fields after the action. May be NULL for actions where after-state is not meaningful.';

COMMENT ON COLUMN public.verse_owner_audit_events.impact
  IS 'Optional impact summary from the control taxonomy classifier.';

COMMENT ON COLUMN public.verse_owner_audit_events.trace_id
  IS 'Request trace id (from getTraceId) so audit rows can be correlated with logs.';

-- Primary lookup: the owner control room lists the most recent N events
-- for a given verse.
CREATE INDEX IF NOT EXISTS idx_verse_owner_audit_events_verse_created
  ON public.verse_owner_audit_events (verse_id, created_at DESC);

-- Secondary lookup: filter all owner audit by actor user (for owner-wide
-- "what have I done" surfaces in the future).
CREATE INDEX IF NOT EXISTS idx_verse_owner_audit_events_actor_created
  ON public.verse_owner_audit_events (actor_user_id, created_at DESC)
  WHERE actor_user_id IS NOT NULL;

ALTER TABLE public.verse_owner_audit_events ENABLE ROW LEVEL SECURITY;
-- No policies: only service_role can access. The owner control room reads
-- through the backend (service-role client) after enforcing owner-of-verse
-- via requireVerseOwner(). Direct client reads are intentionally blocked.

COMMIT;
