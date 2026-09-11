-- Rora Admin Control Plane — Phase 5.
-- INCIDENTS · AUTOMATION POLICY · VERSE PLATFORM CONTAINMENT.
--
-- The final Admin migration. Eight new relations and one carefully evolved
-- existing one.
--
-- ═══════════════════════════════════════════════════════════════════════════
-- THE MOST IMPORTANT PART OF THIS FILE IS SECTION 1.
-- ═══════════════════════════════════════════════════════════════════════════
--
-- Phase 2 kept `privileged_ops_runs.actor_account_id NOT NULL` deliberately,
-- and Phase 4's report called it "a guarantee, not debt": it made a
-- non-human-started privileged run STRUCTURALLY IMPOSSIBLE. Phase 5 needs
-- automation to start runs, and §9 is explicit about how not to do it:
--
--     Do not simply `ALTER actor_account_id DROP NOT NULL;`
--     and trust application code.
--
-- So the NOT NULL is replaced by something stronger, not weaker: a mutually
-- exclusive CHECK over a closed `actor_kind` vocabulary. The old guarantee was
-- "only a human can start a run". The new guarantee is "only a human OR a
-- named automation policy can start a run, and the row must be exactly one of
-- those shapes, completely". A row with an account id AND a policy id is
-- refused. A row with neither is refused. A half-filled automation row is
-- refused.
--
-- And `observer` is simply ABSENT from the vocabulary. §10 asks for a
-- database-level proof that an observer cannot form a valid run actor shape;
-- this is it, and it is the strongest available form — not a rule the observer
-- must obey, but a value it cannot write.
--
-- Rollback: see the block at the end of this file.

BEGIN;

-- ════════════════════════════════════════════════════════════════════════════
-- 0. Automation policies — created FIRST because the run ledger references them
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.automation_policies (
  id                    bigserial PRIMARY KEY,
  policy_key            text NOT NULL UNIQUE,
  -- The operation this policy may cause. Validated at the service boundary
  -- against the CODE registry (§20/§25): the database cannot know which
  -- operations exist, so it enforces shape while the service enforces identity.
  operation_id          text NOT NULL,
  scope_ref             text NOT NULL,
  mode                  text NOT NULL
    CHECK (mode IN ('recommend_only', 'human_action_required', 'auto_execute')),
  -- §23. A policy is never armed by creating it.
  enabled               boolean NOT NULL DEFAULT false,
  -- §65. Clock-derived expiry, so there is no stale `active=true` truth and no
  -- sweeper that could fail to run.
  effective_from        timestamptz NOT NULL DEFAULT now(),
  effective_until       timestamptz,
  -- §37 / §71. Bounded attempts and cooldown, both durable.
  cooldown_seconds      integer NOT NULL DEFAULT 900
    CHECK (cooldown_seconds BETWEEN 60 AND 86400),
  max_attempts_per_incident integer NOT NULL DEFAULT 2
    CHECK (max_attempts_per_incident BETWEEN 1 AND 10),
  max_attempts_per_hour integer NOT NULL DEFAULT 3
    CHECK (max_attempts_per_hour BETWEEN 1 AND 20),
  max_consecutive_failures integer NOT NULL DEFAULT 2
    CHECK (max_consecutive_failures BETWEEN 1 AND 5),
  -- §38. The circuit breaker's durable state. Tripping is a fact, not a cache.
  breaker_state         text NOT NULL DEFAULT 'closed'
    CHECK (breaker_state IN ('closed', 'open')),
  breaker_tripped_at    timestamptz,
  breaker_reason        text,
  consecutive_failures  integer NOT NULL DEFAULT 0,
  last_evaluated_at     timestamptz,
  last_fired_at         timestamptz,
  -- Bumped on every mutation, so a decision record can name the exact policy
  -- text it evaluated rather than whatever the row says later (§73).
  version               integer NOT NULL DEFAULT 1,
  description           text NOT NULL CHECK (length(btrim(description)) >= 12),
  created_at            timestamptz NOT NULL DEFAULT now(),
  created_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  updated_at            timestamptz NOT NULL DEFAULT now(),
  enabled_at            timestamptz,
  enabled_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  disabled_at           timestamptz,
  disabled_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  correlation_id        text,
  CONSTRAINT automation_policies_window CHECK (
    effective_until IS NULL OR effective_until > effective_from
  ),
  CONSTRAINT automation_policies_enabled_shape CHECK (
    (enabled = false) OR (enabled = true AND enabled_at IS NOT NULL AND enabled_by_account_id IS NOT NULL)
  ),
  CONSTRAINT automation_policies_breaker_shape CHECK (
    (breaker_state = 'closed' AND breaker_tripped_at IS NULL)
    OR (breaker_state = 'open' AND breaker_tripped_at IS NOT NULL AND breaker_reason IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS automation_policies_enabled_idx
  ON public.automation_policies (enabled, mode) WHERE enabled = true;
CREATE INDEX IF NOT EXISTS automation_policies_operation_idx
  ON public.automation_policies (operation_id);

-- §21. Conditions are ROWS over a closed vocabulary, never expressions.
-- The CHECK below is the whole anti-"policy language" argument: a condition
-- kind the code does not implement cannot be stored, so a policy can never
-- describe behaviour the evaluator does not have.
CREATE TABLE IF NOT EXISTS public.automation_policy_conditions (
  id             bigserial PRIMARY KEY,
  policy_id      bigint NOT NULL REFERENCES public.automation_policies(id) ON DELETE CASCADE,
  condition_kind text NOT NULL CHECK (condition_kind IN (
    'anomaly_confirmed',
    'system_health_is',
    'system_health_for_duration',
    'dependency_health_is',
    'job_error_count_above',
    'operation_not_run_within',
    'incident_severity_at_least',
    'cooldown_elapsed',
    'no_open_run_for_scope',
    'evidence_fresh_within'
  )),
  -- Parameters, not code. Every value is read by a named evaluator that knows
  -- exactly which keys it uses; nothing is `eval`'d, interpolated or executed.
  params         jsonb NOT NULL DEFAULT '{}'::jsonb,
  position       integer NOT NULL DEFAULT 0,
  UNIQUE (policy_id, condition_kind, position)
);

CREATE INDEX IF NOT EXISTS automation_policy_conditions_policy_idx
  ON public.automation_policy_conditions (policy_id, position);

-- ════════════════════════════════════════════════════════════════════════════
-- 1. THE RUN LEDGER ACTOR SHAPE (§9, §10)
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.privileged_ops_runs
  ADD COLUMN IF NOT EXISTS actor_kind           text,
  ADD COLUMN IF NOT EXISTS automation_policy_id bigint REFERENCES public.automation_policies(id) ON DELETE RESTRICT,
  ADD COLUMN IF NOT EXISTS automation_identity  text,
  ADD COLUMN IF NOT EXISTS automation_policy_version integer,
  ADD COLUMN IF NOT EXISTS incident_id          uuid;

-- Every existing row is a human run. There has never been another kind.
UPDATE public.privileged_ops_runs SET actor_kind = 'privileged_account' WHERE actor_kind IS NULL;

ALTER TABLE public.privileged_ops_runs
  ALTER COLUMN actor_kind SET DEFAULT 'privileged_account',
  ALTER COLUMN actor_kind SET NOT NULL,
  -- The two NOT NULLs are relaxed ONLY so the CHECK below can re-impose them
  -- conditionally. Net effect: strictly more constrained than before.
  ALTER COLUMN actor_account_id DROP NOT NULL,
  ALTER COLUMN actor_tier DROP NOT NULL;

ALTER TABLE public.privileged_ops_runs
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_actor_kind_check,
  ADD CONSTRAINT privileged_ops_runs_actor_kind_check
    -- `observer` is ABSENT. That absence is the §10 proof.
    CHECK (actor_kind IN ('privileged_account', 'automation')),
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_actor_shape_check,
  ADD CONSTRAINT privileged_ops_runs_actor_shape_check CHECK (
    (
      actor_kind = 'privileged_account'
      AND actor_account_id IS NOT NULL
      AND actor_tier IN ('mod', 'admin', 'root')
      AND automation_policy_id IS NULL
      AND automation_identity IS NULL
    )
    OR
    (
      actor_kind = 'automation'
      AND actor_account_id IS NULL
      AND actor_tier IS NULL
      AND automation_policy_id IS NOT NULL
      AND automation_identity IS NOT NULL
      -- §31: no machine execution intents. An automation run may not carry one.
      AND intent_id IS NULL
    )
  );

CREATE INDEX IF NOT EXISTS privileged_ops_runs_automation_idx
  ON public.privileged_ops_runs (automation_policy_id, started_at DESC)
  WHERE actor_kind = 'automation';
CREATE INDEX IF NOT EXISTS privileged_ops_runs_incident_idx
  ON public.privileged_ops_runs (incident_id) WHERE incident_id IS NOT NULL;

COMMENT ON COLUMN public.privileged_ops_runs.actor_kind IS
  'privileged_account | automation. `observer` is deliberately absent: an observer cannot form a valid run actor shape.';

-- ════════════════════════════════════════════════════════════════════════════
-- 2. Incidents (§11–§16)
-- ════════════════════════════════════════════════════════════════════════════
--
-- An anomaly is "something unusual was observed". An incident is "Rora has
-- entered an operational response process". §11 forbids renaming one into the
-- other, so this table LINKS anomalies rather than copying them: `anomaly_ids`
-- is a reference list, and the anomaly rows remain the evidence of record.

CREATE TABLE IF NOT EXISTS public.platform_incidents (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Deterministic identity (§18). AI prose is never incident identity.
  correlation_key    text NOT NULL,
  title              text NOT NULL,
  summary            text,
  state              text NOT NULL DEFAULT 'declared' CHECK (state IN (
    'declared', 'investigating', 'contained', 'recovering', 'monitoring', 'resolved', 'closed'
  )),
  severity           text NOT NULL CHECK (severity IN ('low', 'moderate', 'high', 'critical')),
  -- How severity was reached. §14: intelligence may refine, never originate,
  -- severity for objectively measurable failure.
  severity_basis     text NOT NULL DEFAULT 'deterministic'
    CHECK (severity_basis IN ('deterministic', 'human_override')),
  origin             text NOT NULL CHECK (origin IN (
    'anomaly_promotion', 'manual_declaration', 'security_signal', 'correlated_anomalies'
  )),
  primary_system_id  text NOT NULL,
  affected_systems   jsonb NOT NULL DEFAULT '[]'::jsonb,
  anomaly_ids        jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- §60. Tier-level routing; Rora's operator model has no named individuals.
  assigned_tier      text CHECK (assigned_tier IN ('mod', 'admin', 'root')),
  declared_at        timestamptz NOT NULL DEFAULT now(),
  detected_at        timestamptz NOT NULL,
  contained_at       timestamptz,
  recovering_since   timestamptz,
  -- §42. A verified action does not close an incident; it starts a window.
  monitoring_until   timestamptz,
  resolved_at        timestamptz,
  closed_at          timestamptz,
  closed_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  closure_note       text,
  -- §84. An incident with an open run is not operationally resolved unless a
  -- human explicitly accepted the uncertainty.
  open_run_acceptance jsonb,
  declared_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  correlation_id     text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_incidents_resolution_shape CHECK (
    (state <> 'resolved' AND state <> 'closed') OR resolved_at IS NOT NULL
  ),
  CONSTRAINT platform_incidents_closure_shape CHECK (
    (state <> 'closed') OR (closed_at IS NOT NULL)
  ),
  CONSTRAINT platform_incidents_manual_shape CHECK (
    origin <> 'manual_declaration' OR declared_by_account_id IS NOT NULL
  )
);

-- §18. One OPEN incident per correlation key. A later incident with the same
-- key is allowed once the first is closed, so a recurring failure produces a
-- history rather than one immortal row.
CREATE UNIQUE INDEX IF NOT EXISTS platform_incidents_open_correlation_idx
  ON public.platform_incidents (correlation_key)
  WHERE state NOT IN ('resolved', 'closed');

CREATE INDEX IF NOT EXISTS platform_incidents_open_idx
  ON public.platform_incidents (state, severity, declared_at DESC)
  WHERE state NOT IN ('resolved', 'closed');
CREATE INDEX IF NOT EXISTS platform_incidents_system_idx
  ON public.platform_incidents (primary_system_id, declared_at DESC);

ALTER TABLE public.privileged_ops_runs
  DROP CONSTRAINT IF EXISTS privileged_ops_runs_incident_fkey,
  ADD CONSTRAINT privileged_ops_runs_incident_fkey
    FOREIGN KEY (incident_id) REFERENCES public.platform_incidents(id) ON DELETE SET NULL;

-- §16. The timeline is APPEND-ONLY. History is never rewritten when state
-- changes; a state change is itself an event.
CREATE TABLE IF NOT EXISTS public.platform_incident_events (
  id             bigserial PRIMARY KEY,
  incident_id    uuid NOT NULL REFERENCES public.platform_incidents(id) ON DELETE CASCADE,
  event_type     text NOT NULL CHECK (event_type IN (
    'incident_declared', 'severity_changed', 'state_changed', 'assigned',
    'anomaly_linked', 'analysis_completed', 'recommendation_created',
    'human_acknowledged', 'policy_evaluated', 'automation_blocked',
    'operation_attempted', 'operation_verified', 'operation_failed',
    'containment_applied', 'containment_lifted', 'recovery_started',
    'system_recovered', 'reconciliation_recorded', 'uncertainty_accepted',
    'incident_resolved', 'incident_closed', 'postmortem_recorded'
  )),
  -- §74. The four actors stay distinct. `flattened into "Admin did things"` is
  -- exactly what this column exists to prevent.
  actor_kind     text NOT NULL CHECK (actor_kind IN (
    'privileged_account', 'observer', 'automation', 'system'
  )),
  actor_ref      text,
  actor_tier     text CHECK (actor_tier IN ('mod', 'admin', 'root')),
  summary        text NOT NULL,
  detail         jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_refs  jsonb NOT NULL DEFAULT '[]'::jsonb,
  correlation_id text,
  occurred_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT platform_incident_events_tier_shape CHECK (
    actor_tier IS NULL OR actor_kind = 'privileged_account'
  )
);

CREATE INDEX IF NOT EXISTS platform_incident_events_incident_idx
  ON public.platform_incident_events (incident_id, occurred_at ASC, id ASC);

-- ════════════════════════════════════════════════════════════════════════════
-- 3. Policy decisions (§32) — durable evidence for every evaluation that
--    could have caused an action, whether or not it did.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.automation_policy_decisions (
  id                bigserial PRIMARY KEY,
  policy_id         bigint REFERENCES public.automation_policies(id) ON DELETE SET NULL,
  policy_key        text NOT NULL,
  policy_version    integer,
  incident_id       uuid REFERENCES public.platform_incidents(id) ON DELETE SET NULL,
  operation_id      text NOT NULL,
  scope_ref         text NOT NULL,
  mode              text NOT NULL,
  decision          text NOT NULL CHECK (decision IN (
    'allowed', 'denied', 'cooldown', 'attempt_limit', 'policy_disabled',
    'policy_expired', 'condition_not_met', 'dependency_unavailable',
    'operation_unavailable', 'human_required', 'breaker_open',
    'automation_paused', 'evidence_stale', 'conflicting_run', 'not_eligible'
  )),
  reason            text NOT NULL,
  -- §70. A stable fingerprint over policy + operation + scope + evidence, used
  -- to prevent repeated execution for unchanged evidence.
  fingerprint       text NOT NULL,
  conditions        jsonb NOT NULL DEFAULT '[]'::jsonb,
  evidence_refs     jsonb NOT NULL DEFAULT '[]'::jsonb,
  preview           jsonb,
  run_id            bigint REFERENCES public.privileged_ops_runs(id) ON DELETE SET NULL,
  simulated         boolean NOT NULL DEFAULT false,
  correlation_id    text,
  evaluated_at      timestamptz NOT NULL DEFAULT now(),
  retain_until      timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
  CONSTRAINT automation_policy_decisions_run_shape CHECK (
    run_id IS NULL OR (decision = 'allowed' AND simulated = false)
  )
);

CREATE INDEX IF NOT EXISTS automation_policy_decisions_policy_idx
  ON public.automation_policy_decisions (policy_id, evaluated_at DESC);
CREATE INDEX IF NOT EXISTS automation_policy_decisions_incident_idx
  ON public.automation_policy_decisions (incident_id, evaluated_at DESC);
-- §70 / §69. One non-simulated ALLOWED decision per fingerprint: the same
-- evidence cannot authorize a second execution, and a restart mid-flight
-- cannot double-execute.
CREATE UNIQUE INDEX IF NOT EXISTS automation_policy_decisions_fired_idx
  ON public.automation_policy_decisions (fingerprint)
  WHERE decision = 'allowed' AND simulated = false;

-- ════════════════════════════════════════════════════════════════════════════
-- 4. Automation runtime state (§62–§64) — the global pause, durable.
-- ════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS public.automation_runtime_state (
  id                 integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  -- §64. The DEFAULT is `paused`. A row that has never been touched, or a
  -- deployment where this table was created and forgotten, yields NO AUTOMATED
  -- MUTATION — the fail-closed posture, expressed as a column default rather
  -- than as application logic that could be skipped.
  posture            text NOT NULL DEFAULT 'paused'
    CHECK (posture IN ('enabled', 'paused')),
  paused_reason      text,
  changed_at         timestamptz NOT NULL DEFAULT now(),
  changed_by_account_id uuid REFERENCES public.privileged_accounts(id) ON DELETE SET NULL,
  correlation_id     text,
  CONSTRAINT automation_runtime_state_pause_shape CHECK (
    posture = 'enabled' OR paused_reason IS NOT NULL
  )
);

INSERT INTO public.automation_runtime_state (id, posture, paused_reason)
VALUES (1, 'paused', 'phase_5_initial_state_never_armed')
ON CONFLICT (id) DO NOTHING;

-- ════════════════════════════════════════════════════════════════════════════
-- 5. Verse platform containment (§48–§54)
-- ════════════════════════════════════════════════════════════════════════════
--
-- §49: containment affects RORA'S RELATIONSHIP to the Verse, not the owner's
-- internal state. So this is a SEPARATE platform-owned table and not a column
-- on `verses` — `verses.visibility` and `verses.status` are owner-governed, and
-- writing them to implement containment would be the moat collapsing from the
-- platform side, which is precisely why Phase 4 refused to build this.
--
-- Absence of a row means `normal`. Only non-normal states are stored, so the
-- default posture cannot drift.

CREATE TABLE IF NOT EXISTS public.verse_platform_containment (
  verse_id        bigint PRIMARY KEY REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  state           text NOT NULL CHECK (state IN ('restricted', 'quarantined')),
  reason          text NOT NULL CHECK (length(btrim(reason)) >= 12),
  incident_id     uuid REFERENCES public.platform_incidents(id) ON DELETE SET NULL,
  applied_at      timestamptz NOT NULL DEFAULT now(),
  applied_by_account_id uuid NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  applied_by_tier text NOT NULL CHECK (applied_by_tier IN ('admin', 'root')),
  correlation_id  text,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS verse_platform_containment_state_idx
  ON public.verse_platform_containment (state, applied_at DESC);

-- Every containment change is a durable event, so lifting one leaves a history
-- rather than an absence (§54: quarantine without restore is forbidden, and a
-- restore that erases the record is nearly as bad).
CREATE TABLE IF NOT EXISTS public.verse_platform_containment_events (
  id              bigserial PRIMARY KEY,
  verse_id        bigint NOT NULL REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  action          text NOT NULL CHECK (action IN ('applied', 'changed', 'lifted')),
  from_state      text NOT NULL CHECK (from_state IN ('normal', 'restricted', 'quarantined')),
  to_state        text NOT NULL CHECK (to_state IN ('normal', 'restricted', 'quarantined')),
  reason          text NOT NULL,
  incident_id     uuid REFERENCES public.platform_incidents(id) ON DELETE SET NULL,
  actor_account_id uuid NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  actor_tier      text NOT NULL CHECK (actor_tier IN ('admin', 'root')),
  correlation_id  text,
  occurred_at     timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS verse_platform_containment_events_verse_idx
  ON public.verse_platform_containment_events (verse_id, occurred_at DESC);

-- ════════════════════════════════════════════════════════════════════════════
-- 6. Closure — service-only, exactly as every privileged plane before it (§94)
-- ════════════════════════════════════════════════════════════════════════════

ALTER TABLE public.platform_incidents                    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_incident_events              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_policies                   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_policy_conditions          ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_policy_decisions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.automation_runtime_state              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_platform_containment            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_platform_containment_events     ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.platform_incidents                  FROM anon, authenticated;
REVOKE ALL ON public.platform_incident_events            FROM anon, authenticated;
REVOKE ALL ON public.automation_policies                 FROM anon, authenticated;
REVOKE ALL ON public.automation_policy_conditions        FROM anon, authenticated;
REVOKE ALL ON public.automation_policy_decisions         FROM anon, authenticated;
REVOKE ALL ON public.automation_runtime_state            FROM anon, authenticated;
REVOKE ALL ON public.verse_platform_containment          FROM anon, authenticated;
REVOKE ALL ON public.verse_platform_containment_events   FROM anon, authenticated;

REVOKE ALL ON SEQUENCE public.platform_incident_events_id_seq          FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.automation_policies_id_seq               FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.automation_policy_conditions_id_seq      FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.automation_policy_decisions_id_seq       FROM anon, authenticated;
REVOKE ALL ON SEQUENCE public.verse_platform_containment_events_id_seq FROM anon, authenticated;

-- Least privilege. The two APPEND-ONLY evidence tables receive no UPDATE and no
-- DELETE: an incident timeline entry and a containment event cannot be
-- rewritten by the code that wrote them (§16, §93).
GRANT SELECT, INSERT, UPDATE ON public.platform_incidents                TO service_role;
GRANT SELECT, INSERT         ON public.platform_incident_events          TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.automation_policies               TO service_role;
GRANT SELECT, INSERT, DELETE ON public.automation_policy_conditions      TO service_role;
GRANT SELECT, INSERT, DELETE ON public.automation_policy_decisions       TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.automation_runtime_state          TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.verse_platform_containment TO service_role;
GRANT SELECT, INSERT         ON public.verse_platform_containment_events TO service_role;

GRANT USAGE ON SEQUENCE public.platform_incident_events_id_seq          TO service_role;
GRANT USAGE ON SEQUENCE public.automation_policies_id_seq               TO service_role;
GRANT USAGE ON SEQUENCE public.automation_policy_conditions_id_seq      TO service_role;
GRANT USAGE ON SEQUENCE public.automation_policy_decisions_id_seq       TO service_role;
GRANT USAGE ON SEQUENCE public.verse_platform_containment_events_id_seq TO service_role;

COMMENT ON TABLE public.platform_incidents IS
  'An operational response process. Distinct from platform_anomalies, which record that something unusual was observed.';
COMMENT ON TABLE public.automation_policies IS
  'The source of operational permission for non-human action. Disabled by default; auto_execute requires Root activation through a control-plane operation.';
COMMENT ON TABLE public.automation_runtime_state IS
  'The global automation pause. Defaults to paused so an un-established state can never mean enabled.';
COMMENT ON TABLE public.verse_platform_containment IS
  'Platform-owned exposure state for a Verse. Never written by, and never writes to, owner-governed verses.visibility/status.';

COMMIT;

-- ───────────────────────────────────────────────────────────────────────────
-- Rollback (only while no automation run exists):
--   DELETE FROM privileged_ops_runs WHERE actor_kind = 'automation';
--   ALTER TABLE privileged_ops_runs
--     DROP CONSTRAINT privileged_ops_runs_actor_shape_check,
--     DROP CONSTRAINT privileged_ops_runs_actor_kind_check,
--     ALTER COLUMN actor_account_id SET NOT NULL,
--     ALTER COLUMN actor_tier SET NOT NULL,
--     DROP COLUMN actor_kind, DROP COLUMN automation_policy_id,
--     DROP COLUMN automation_identity, DROP COLUMN automation_policy_version,
--     DROP COLUMN incident_id;
--   DROP TABLE verse_platform_containment_events, verse_platform_containment,
--     automation_policy_decisions, automation_runtime_state,
--     automation_policy_conditions, automation_policies,
--     platform_incident_events, platform_incidents;
-- ───────────────────────────────────────────────────────────────────────────
