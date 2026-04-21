-- Privileged Execution Intents + Ops Runs Ledger
--
-- Two tables that together form the "action-bound execution authorization"
-- and "persistent run-ledger" foundations. Neither replaces the session-level
-- step-up token on privileged_sessions — that continues to be the gate for
-- re-auth. These tables sit *above* step-up and bind authorization to the
-- exact action + target + scope + actor + session being executed, so a
-- step-up-verified session cannot be repurposed for a different dangerous
-- action after the fact.
--
-- ── privileged_execution_intents ────────────────────────────────────
--
-- A single-use ticket that authorizes exactly one privileged execution.
-- Issued after step-up (when applicable) and consumed by the execute route.
-- The plaintext token is returned once and never stored; the server holds
-- only a sha256 hash. The row binds every property of the intended run so
-- a stolen or replayed token fails unless action, target, scope, actor, and
-- session all match.
--
-- intent_token_hash:     sha256 of the plaintext token
-- action_key:            exact action being authorized (same key as ACTION_TIERS)
-- target_type/target_id: optional target binding (e.g., privileged_session:42)
-- scope_hash:            sha256 of canonical JSON of the scope object
-- preview_fingerprint:   optional sha256 of the preview snapshot the caller
--                        reviewed, so preview → execute cannot be swapped
-- issued_by_account_id:  actor at issue time (must match consumer)
-- issued_by_session_id:  session at issue time (must match consumer)
-- consumed_at/_run_id:   set on successful consume; second consume fails
--
-- Intents are short-lived (default 5 min TTL enforced at application layer)
-- and one-time use. Expired or consumed intents stay in the table as an
-- audit trail; they cannot be re-used regardless of row presence.

CREATE TABLE IF NOT EXISTS public.privileged_execution_intents (
  id BIGSERIAL PRIMARY KEY,
  intent_token_hash TEXT NOT NULL UNIQUE,
  action_key TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  scope_hash TEXT NOT NULL,
  preview_fingerprint TEXT,
  issued_by_account_id UUID NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE CASCADE,
  issued_by_session_id UUID NOT NULL REFERENCES public.privileged_sessions(id) ON DELETE CASCADE,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  consumed_by_run_id BIGINT
);

CREATE INDEX IF NOT EXISTS privileged_execution_intents_expires_at_idx
  ON public.privileged_execution_intents (expires_at)
  WHERE consumed_at IS NULL;

CREATE INDEX IF NOT EXISTS privileged_execution_intents_actor_idx
  ON public.privileged_execution_intents (issued_by_account_id, issued_at DESC);

CREATE INDEX IF NOT EXISTS privileged_execution_intents_action_idx
  ON public.privileged_execution_intents (action_key, issued_at DESC);

ALTER TABLE public.privileged_execution_intents ENABLE ROW LEVEL SECURITY;
-- No policies = deny-all. The service role bypasses RLS.

-- ── privileged_ops_runs ─────────────────────────────────────────────
--
-- Durable ledger for every privileged ops/command execution (dry-run or
-- live). Existing audit events capture "who did what when"; this captures
-- the full "started, completed, with this scope, with this outcome"
-- lifecycle. A run row is created at the start of an execute path and
-- updated with status + summary on completion. Failures are captured in
-- the error column.
--
-- Why a dedicated table when privilege_audit_log exists: audit is one-shot
-- per event; a run has start + end + summary, may outlive the request that
-- started it, and is the right surface for future history UI. Audit stays
-- authoritative for "an action happened"; runs is authoritative for "this
-- is how the action went".

CREATE TABLE IF NOT EXISTS public.privileged_ops_runs (
  id BIGSERIAL PRIMARY KEY,
  command_key TEXT NOT NULL,
  actor_account_id UUID NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  actor_tier TEXT NOT NULL,
  scope JSONB NOT NULL DEFAULT '{}'::jsonb,
  scope_hash TEXT NOT NULL,
  preview_fingerprint TEXT,
  intent_id BIGINT REFERENCES public.privileged_execution_intents(id) ON DELETE SET NULL,
  dry_run BOOLEAN NOT NULL DEFAULT FALSE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'running',
  summary JSONB,
  error JSONB,
  ip_address TEXT,
  session_id UUID,
  correlation_id TEXT
);

CREATE INDEX IF NOT EXISTS privileged_ops_runs_command_idx
  ON public.privileged_ops_runs (command_key, started_at DESC);

CREATE INDEX IF NOT EXISTS privileged_ops_runs_actor_idx
  ON public.privileged_ops_runs (actor_account_id, started_at DESC);

CREATE INDEX IF NOT EXISTS privileged_ops_runs_status_idx
  ON public.privileged_ops_runs (status, started_at DESC)
  WHERE status = 'running';

ALTER TABLE public.privileged_ops_runs ENABLE ROW LEVEL SECURITY;
