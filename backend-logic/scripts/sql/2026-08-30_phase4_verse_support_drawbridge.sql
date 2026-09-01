-- Rora Admin Control Plane — Phase 4. THE VERSE SUPPORT DRAWBRIDGE.
--
-- The only legitimate crossing of the Verse ownership moat, made durable.
--
-- Phase 2 declared the shape and minted nothing: `verse.internal.support_read`
-- exists as a capability whose only `grantSource` is `verse_owner_grant`, and
-- `authority.js` denies it at every human tier because no grant can be
-- presented. These five tables are what a grant IS.
--
-- ─── WHY FIVE TABLES AND NOT ONE JSONB COLUMN (§20) ─────────────────────────
--
-- §20: "Avoid storing authorization as arbitrary JSON if typed columns/closed
-- vocabularies are more appropriate." Authorization stored as JSON is
-- authorization no constraint can check. Here:
--
--   · the CAPABILITY vocabulary is a CHECK on a child table, so a grant cannot
--     name a capability the control plane does not implement;
--   · the POSTURE column has exactly one legal value, so a write grant is
--     UNREPRESENTABLE rather than merely absent (§25);
--   · the DURATION bound is a CHECK, so an indefinite grant cannot be inserted
--     even by service-role code with a bug (§53);
--   · REVOCATION is a durable event with an actor and a reason, not a deletion.
--
-- ─── WHAT `status` MEANS, AND WHAT IT DELIBERATELY DOES NOT ─────────────────
--
-- `status` holds only `granted` or `revoked` — the two DURABLE FACTS. It does
-- NOT hold `expired`, because expiry is a function of the clock, not an event
-- anybody recorded. A stored `active` would be a claim that goes stale the
-- moment it is written and would then have to be swept by a job that could
-- fail. Authority resolution derives `active | expired | revoked` from
-- `expires_at`, `revoked_at` and `now()` on every check (§26).
--
-- ─── SERVICE-ONLY, LIKE EVERY OTHER PRIVILEGED RELATION ─────────────────────
--
-- §67/§68: no browser role touches these tables. Owner-facing reads go through
-- a narrow backend route that projects a scoped view. RLS is enabled with zero
-- policies and anon/authenticated are revoked, matching the Phase 3 observer
-- plane exactly.
--
-- Rollback:
--   DROP TABLE IF EXISTS public.verse_support_access_events;
--   DROP TABLE IF EXISTS public.verse_support_grant_capabilities;
--   DROP TABLE IF EXISTS public.verse_support_grants;
--   DROP TABLE IF EXISTS public.verse_support_request_capabilities;
--   DROP TABLE IF EXISTS public.verse_support_requests;

BEGIN;

-- ════════════════════════════════════════════════════════════════════════════
-- 1. Requests — an operator ASKS. A request is not authority (§52).
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.verse_support_requests (
  id                     bigserial PRIMARY KEY,
  verse_id               bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  requested_by_account_id uuid NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  requested_by_tier      text NOT NULL CHECK (requested_by_tier IN ('mod', 'admin', 'root')),
  -- Purpose is not a decorative textbox (§62). A request with no purpose is a
  -- request an owner cannot evaluate, so the minimum length is a constraint.
  purpose                text NOT NULL CHECK (length(btrim(purpose)) >= 12),
  requested_duration_seconds integer NOT NULL
    CHECK (requested_duration_seconds BETWEEN 3600 AND 604800),
  status                 text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'denied', 'withdrawn', 'expired')),
  created_at             timestamptz NOT NULL DEFAULT now(),
  -- A request nobody answers must not sit forever looking actionable.
  request_expires_at     timestamptz NOT NULL,
  resolved_at            timestamptz,
  resolved_by_user_id    bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  resolution_reason      text,
  granted_grant_id       bigint,
  correlation_id         text,
  CONSTRAINT verse_support_requests_resolution_shape CHECK (
    (status = 'pending' AND resolved_at IS NULL AND resolved_by_user_id IS NULL)
    OR (status <> 'pending' AND resolved_at IS NOT NULL)
  )
);

CREATE TABLE IF NOT EXISTS public.verse_support_request_capabilities (
  request_id    bigint NOT NULL REFERENCES public.verse_support_requests(id) ON DELETE CASCADE,
  capability_id text NOT NULL,
  PRIMARY KEY (request_id, capability_id),
  -- THE CLOSED VOCABULARY. A request cannot ask for a capability the control
  -- plane does not implement, so an owner is never shown a permission that
  -- means nothing. Every entry is a READ.
  CONSTRAINT verse_support_request_capability_known CHECK (
    capability_id IN (
      'verse.internal.support_read',
      'verse.internal.config_read',
      'verse.internal.resource_read',
      'verse.internal.binding_read'
    )
  )
);

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Grants — the owner AUTHORIZES. This row is the drawbridge.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.verse_support_grants (
  id                    bigserial PRIMARY KEY,
  verse_id              bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  -- The owner AS AT GRANT TIME. Kept even if ownership later transfers, so the
  -- history answers "who authorised this?" truthfully rather than naming
  -- whoever happens to own the Verse when the row is read.
  granted_by_user_id    bigint NOT NULL REFERENCES public.rora(id) ON DELETE RESTRICT,
  -- The ONE operator this grant admits. Not a tier, not a role, not "any
  -- admin" — §21 is explicit that eligibility must be designed rather than
  -- inherited from the privilege hierarchy.
  delegate_account_id   uuid NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  request_id            bigint REFERENCES public.verse_support_requests(id) ON DELETE SET NULL,
  purpose               text NOT NULL CHECK (length(btrim(purpose)) >= 12),
  -- POSITIVE CAPABILITY GRANTS ONLY (§25). One legal value today, so a
  -- write-capable grant cannot be inserted — not by a bug, not by a future
  -- service, not by direct SQL. Widening this is a deliberate migration with
  -- its own review, which is exactly the friction a write grant deserves.
  posture               text NOT NULL DEFAULT 'read_only' CHECK (posture = 'read_only'),
  status                text NOT NULL DEFAULT 'granted' CHECK (status IN ('granted', 'revoked')),
  created_at            timestamptz NOT NULL DEFAULT now(),
  effective_at          timestamptz NOT NULL DEFAULT now(),
  expires_at            timestamptz NOT NULL,
  revoked_at            timestamptz,
  revoked_by_user_id    bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  revocation_reason     text,
  correlation_id        text,
  -- §53: bounded durations. One hour minimum (shorter is not operable), seven
  -- days maximum (longer should be a new, visible decision).
  CONSTRAINT verse_support_grants_window CHECK (
    expires_at > effective_at
    AND expires_at <= effective_at + interval '7 days'
    AND expires_at >= effective_at + interval '1 hour'
  ),
  CONSTRAINT verse_support_grants_revocation_shape CHECK (
    (status = 'granted' AND revoked_at IS NULL AND revoked_by_user_id IS NULL)
    OR (status = 'revoked' AND revoked_at IS NOT NULL)
  )
);

ALTER TABLE public.verse_support_requests
  DROP CONSTRAINT IF EXISTS verse_support_requests_grant_fk,
  ADD CONSTRAINT verse_support_requests_grant_fk
    FOREIGN KEY (granted_grant_id) REFERENCES public.verse_support_grants(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.verse_support_grant_capabilities (
  grant_id      bigint NOT NULL REFERENCES public.verse_support_grants(id) ON DELETE CASCADE,
  capability_id text NOT NULL,
  PRIMARY KEY (grant_id, capability_id),
  CONSTRAINT verse_support_grant_capability_known CHECK (
    capability_id IN (
      'verse.internal.support_read',
      'verse.internal.config_read',
      'verse.internal.resource_read',
      'verse.internal.binding_read'
    )
  )
);

-- ONE live grant per (Verse, operator). A second concurrent grant would make
-- "which grant authorised this read?" ambiguous, and an owner revoking "the"
-- grant would leave another standing. A new grant after revocation/expiry is
-- allowed; two open ones are not.
CREATE UNIQUE INDEX IF NOT EXISTS verse_support_grants_one_live_idx
  ON public.verse_support_grants (verse_id, delegate_account_id)
  WHERE status = 'granted';

CREATE INDEX IF NOT EXISTS verse_support_grants_verse_idx
  ON public.verse_support_grants (verse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_support_grants_delegate_idx
  ON public.verse_support_grants (delegate_account_id, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_support_requests_verse_idx
  ON public.verse_support_requests (verse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS verse_support_requests_pending_idx
  ON public.verse_support_requests (verse_id) WHERE status = 'pending';

-- ════════════════════════════════════════════════════════════════════════════
-- 3. Access events — what the delegate actually DID (§28, §29).
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.verse_support_access_events (
  id                bigserial PRIMARY KEY,
  grant_id          bigint NOT NULL REFERENCES public.verse_support_grants(id) ON DELETE CASCADE,
  verse_id          bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  -- The HUMAN. §66: never collapse the identities. `grant_id` is the authority
  -- source; this column is the person, and both are always present.
  actor_account_id  uuid NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  actor_tier        text NOT NULL CHECK (actor_tier IN ('mod', 'admin', 'root')),
  capability_id     text NOT NULL,
  operation_id      text NOT NULL,
  purpose           text NOT NULL,
  correlation_id    text NOT NULL,
  outcome           text NOT NULL CHECK (outcome IN ('allowed', 'denied')),
  denial_reason     text,
  occurred_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_support_access_events_denial_shape CHECK (
    (outcome = 'allowed' AND denial_reason IS NULL)
    OR (outcome = 'denied' AND denial_reason IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS verse_support_access_events_verse_idx
  ON public.verse_support_access_events (verse_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS verse_support_access_events_grant_idx
  ON public.verse_support_access_events (grant_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS verse_support_access_events_correlation_idx
  ON public.verse_support_access_events (correlation_id);

-- ════════════════════════════════════════════════════════════════════════════
-- 4. Closure — service-only, exactly like the Phase 3 observer plane.
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.verse_support_requests             ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_support_request_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_support_grants               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_support_grant_capabilities   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_support_access_events        ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.verse_support_requests             FROM anon, authenticated;
REVOKE ALL ON public.verse_support_request_capabilities FROM anon, authenticated;
REVOKE ALL ON public.verse_support_grants               FROM anon, authenticated;
REVOKE ALL ON public.verse_support_grant_capabilities   FROM anon, authenticated;
REVOKE ALL ON public.verse_support_access_events        FROM anon, authenticated;

REVOKE ALL ON SEQUENCE public.verse_support_requests_id_seq      FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.verse_support_grants_id_seq        FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.verse_support_access_events_id_seq FROM anon, authenticated;

-- Least privilege per relation. Access events are APPEND-ONLY evidence: no
-- UPDATE, no DELETE, so a support read cannot be un-recorded by the operator
-- who performed it or by anything else short of a migration.
GRANT SELECT, INSERT, UPDATE ON public.verse_support_requests             TO service_role;
GRANT SELECT, INSERT, DELETE ON public.verse_support_request_capabilities TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.verse_support_grants               TO service_role;
GRANT SELECT, INSERT         ON public.verse_support_grant_capabilities   TO service_role;
GRANT SELECT, INSERT         ON public.verse_support_access_events        TO service_role;
GRANT USAGE ON SEQUENCE public.verse_support_requests_id_seq      TO service_role;
GRANT USAGE ON SEQUENCE public.verse_support_grants_id_seq        TO service_role;
GRANT USAGE ON SEQUENCE public.verse_support_access_events_id_seq TO service_role;

COMMENT ON TABLE public.verse_support_grants IS
  'The Verse ownership drawbridge. An owner-created, purpose-bound, capability-scoped, expiring, revocable authorization for ONE privileged operator to perform ONE set of read capabilities on ONE Verse. No platform tier substitutes for it.';
COMMENT ON COLUMN public.verse_support_grants.posture IS
  'read_only is the only legal value. A write grant is unrepresentable, not merely absent.';
COMMENT ON COLUMN public.verse_support_grants.status IS
  'granted | revoked — the durable facts only. active/expired is derived from expires_at at every authority check.';
COMMENT ON TABLE public.verse_support_access_events IS
  'Append-only record of every delegated read attempt, allowed or denied. Backs the owner-visible access history.';

COMMIT;
