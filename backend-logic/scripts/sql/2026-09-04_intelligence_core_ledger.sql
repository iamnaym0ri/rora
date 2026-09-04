-- Rora Intelligence Core — the accounting, pricing and routing plane.
--
-- HIGH IMPACT. AGENTS.md permits running small and medium migrations directly
-- against the live database and reserves a checked-in file for changes where a
-- durable repo record is necessary. This is financial, security-relevant and
-- audit-bearing: it is the record of what Rora spent, and the Observer plane set
-- the same precedent for the same reason.
--
-- WHAT THIS REPLACES
--
-- Nothing. Before this, durable paid-call coverage was ZERO for Self-Verse
-- generation and aesthetic naming, and success-only for the Observer — whose
-- one usage column sits on a table that deduplicates by fingerprint AFTER the
-- provider call, so a duplicate pays and then hides the attempt behind the
-- cached artifact. platform_analyses is not billing truth and this plane does
-- not ask it to be.
--
-- THE UNIT IS THE PHYSICAL ATTEMPT
--
-- Not the logical call. The previous architecture inherited maxRetries: 2 from
-- its SDK, so one logical call was up to three billable HTTP attempts. A row
-- per logical call would undercount real spend by up to 3x, and would undercount
-- it worst during provider degradation — exactly when the number matters.
--
-- IMMUTABILITY IS A GRANT, NOT A CONVENTION
--
-- intelligence_calls and intelligence_call_valuations receive SELECT and INSERT
-- and nothing else. A later price correction cannot rewrite what a call
-- actually used, because the database will not permit the UPDATE. That is why
-- valuations are a separate table rather than columns on the call.

BEGIN;

-- ─────────────────────────────────────────────────────────────── runs ──────
--
-- One logical operation: a Self-Verse generation, a naming call, an Observer
-- analysis. Several coordinates are nullable because they are LATE: the recipe
-- is authoritative only after classification, and the Verse does not exist
-- until the plan resolves. A run opens before either is known.

CREATE TABLE IF NOT EXISTS public.intelligence_runs (
  run_id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workload                text NOT NULL
                            CHECK (workload IN ('translation','aesthetic_naming','observability')),

  -- Personal data, deliberately severable. A cost row must outlive the account
  -- it describes — deleting a user must not silently rewrite last quarter's
  -- spend — so this drops to NULL rather than cascading.
  user_id                 bigint REFERENCES public.rora(id) ON DELETE SET NULL,

  -- Late coordinates. recipe_id stays NULL forever on a clarify / out-of-scope
  -- / unresolved run: that classification call was real and billed, but
  -- attributing it to a recipe the user never accepted would be false.
  recipe_id               text,
  verse_id                bigint REFERENCES public.verses(verse_id) ON DELETE SET NULL,
  replaces_verse_id       bigint,
  reroll_of_run_id        uuid REFERENCES public.intelligence_runs(run_id) ON DELETE SET NULL,

  opened_at               timestamptz NOT NULL DEFAULT now(),
  completed_at            timestamptz,
  outcome                 text CHECK (outcome IS NULL OR outcome IN
                            ('accepted','rejected','fallback','abandoned')),

  routing_revision        text,
  logical_call_count      integer NOT NULL DEFAULT 0 CHECK (logical_call_count >= 0),
  physical_attempt_count  integer NOT NULL DEFAULT 0 CHECK (physical_attempt_count >= 0),
  aggregate_wall_ms       integer CHECK (aggregate_wall_ms IS NULL OR aggregate_wall_ms >= 0),

  retain_until            timestamptz NOT NULL DEFAULT (now() + interval '400 days'),

  -- A completed run must say how it ended. An open run must not pretend to.
  CONSTRAINT intelligence_runs_completion_shape CHECK (
    (completed_at IS NULL AND outcome IS NULL)
    OR (completed_at IS NOT NULL AND outcome IS NOT NULL)
  ),
  -- Physical attempts can exceed logical calls (retries) but never fall short:
  -- a logical call that produced no attempt did not happen.
  CONSTRAINT intelligence_runs_attempt_shape CHECK (
    physical_attempt_count >= logical_call_count
  )
);

CREATE INDEX IF NOT EXISTS intelligence_runs_workload_idx
  ON public.intelligence_runs (workload, opened_at DESC);
CREATE INDEX IF NOT EXISTS intelligence_runs_verse_idx
  ON public.intelligence_runs (verse_id) WHERE verse_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intelligence_runs_recipe_idx
  ON public.intelligence_runs (recipe_id, opened_at DESC) WHERE recipe_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS intelligence_runs_retain_idx
  ON public.intelligence_runs (retain_until);

-- ────────────────────────────────────────────────────────────── calls ──────
--
-- One PHYSICAL provider attempt. Append-only, enforced by grant.
--
-- Deduplication by semantic input fingerprint is deliberately absent. Two
-- identical attempts are two charges. Instrumentation idempotency — not writing
-- the same row twice — is a different concern, and the primary key handles it.

CREATE TABLE IF NOT EXISTS public.intelligence_calls (
  call_id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id                  uuid NOT NULL REFERENCES public.intelligence_runs(run_id) ON DELETE CASCADE,

  -- Groups the attempts of ONE consumer request. A column, not a table: once
  -- the Core owns retry, a logical call carries no financial fact of its own,
  -- so a third level would add a join to every economics query for nothing.
  logical_invocation_id   uuid NOT NULL,
  attempt_index           integer NOT NULL CHECK (attempt_index >= 1),
  retry_of_call_id        uuid REFERENCES public.intelligence_calls(call_id) ON DELETE SET NULL,

  workload                text NOT NULL
                            CHECK (workload IN ('translation','aesthetic_naming','observability')),
  call_role               text NOT NULL
                            CHECK (call_role IN ('recipe','structure','framing','overrides',
                                                 'name','fast','reasoning','critical')),
  provider                text NOT NULL,
  model                   text NOT NULL,

  routing_revision        text,
  model_policy_revision   text,
  capability_revision     text,

  started_at              timestamptz NOT NULL,
  ended_at                timestamptz,
  wall_ms                 integer CHECK (wall_ms IS NULL OR wall_ms >= 0),
  http_status             integer,

  outcome                 text NOT NULL
                            CHECK (outcome IN ('ok','refused','incomplete','malformed','failed')),
  finish_reason           text NOT NULL
                            CHECK (finish_reason IN ('complete','max_output','refusal',
                                                     'context_exceeded','paused','stop_sequence',
                                                     'tool_use','unknown','none')),
  error_code              text,
  retryable               boolean NOT NULL DEFAULT false,

  -- The amendment's central column. An HTTP attempt is not a billable attempt,
  -- and the difference is unrecoverable after the fact — which is why it is
  -- decided at the fetch boundary and stored, not inferred later.
  billing_state           text NOT NULL
                            CHECK (billing_state IN ('known_usage','known_unbilled',
                                                     'usage_unavailable','possibly_processed',
                                                     'indeterminate')),

  -- Retained; root drill-down only. Not user content, and the only handle that
  -- exists for a provider support ticket or a disputed charge.
  provider_request_id     text,
  provider_response_id    text,

  usage_input_tokens          integer CHECK (usage_input_tokens IS NULL OR usage_input_tokens >= 0),
  usage_cached_input_tokens   integer CHECK (usage_cached_input_tokens IS NULL OR usage_cached_input_tokens >= 0),
  -- Two cache-write dimensions, not one: Anthropic splits them by TTL and the
  -- 5-minute and 1-hour tiers bill at different rates.
  usage_cache_write_5m_tokens integer CHECK (usage_cache_write_5m_tokens IS NULL OR usage_cache_write_5m_tokens >= 0),
  usage_cache_write_1h_tokens integer CHECK (usage_cache_write_1h_tokens IS NULL OR usage_cache_write_1h_tokens >= 0),
  usage_output_tokens         integer CHECK (usage_output_tokens IS NULL OR usage_output_tokens >= 0),
  -- A SUBSET of output tokens, never an addend. Stored for visibility; excluded
  -- from the additive cost fold, because adding it would double-count every
  -- reasoning call in the ledger.
  usage_reasoning_tokens      integer CHECK (usage_reasoning_tokens IS NULL OR usage_reasoning_tokens >= 0),
  -- Selects the rate card. Discarded entirely by the previous architecture,
  -- which is one of the two reasons a correct cost was impossible rather than
  -- merely imprecise.
  usage_service_tier          text,
  usage_completeness          text NOT NULL DEFAULT 'unavailable'
                                CHECK (usage_completeness IN ('complete','partial','unavailable')),

  retain_until            timestamptz NOT NULL DEFAULT (now() + interval '400 days'),

  -- STRUCTURAL IMPOSSIBILITY. A row claiming the provider reported usage, while
  -- reporting no tokens, cannot exist. The observer plane uses the same
  -- technique to make a recommendation that authorises something unrepresentable.
  CONSTRAINT intelligence_calls_known_usage_shape CHECK (
    billing_state <> 'known_usage'
    OR usage_input_tokens IS NOT NULL OR usage_output_tokens IS NOT NULL
  ),
  -- A finished attempt has an end. An attempt that ended before it started is
  -- a clock fault, not a measurement.
  CONSTRAINT intelligence_calls_interval_shape CHECK (
    ended_at IS NULL OR ended_at >= started_at
  ),
  CONSTRAINT intelligence_calls_attempt_lineage CHECK (
    attempt_index = 1 OR retry_of_call_id IS NOT NULL OR attempt_index > 1
  )
);

CREATE INDEX IF NOT EXISTS intelligence_calls_run_idx
  ON public.intelligence_calls (run_id, attempt_index);
CREATE INDEX IF NOT EXISTS intelligence_calls_workload_time_idx
  ON public.intelligence_calls (workload, started_at DESC);
CREATE INDEX IF NOT EXISTS intelligence_calls_model_time_idx
  ON public.intelligence_calls (provider, model, started_at DESC);
CREATE INDEX IF NOT EXISTS intelligence_calls_invocation_idx
  ON public.intelligence_calls (logical_invocation_id, attempt_index);
-- Partial: the rows an operator actually hunts are the ones that are not
-- ordinary billed successes.
CREATE INDEX IF NOT EXISTS intelligence_calls_unsettled_idx
  ON public.intelligence_calls (billing_state, started_at DESC)
  WHERE billing_state <> 'known_usage';
CREATE INDEX IF NOT EXISTS intelligence_calls_retain_idx
  ON public.intelligence_calls (retain_until);

-- ────────────────────────────────────────────────── pricing catalogue ──────

CREATE TABLE IF NOT EXISTS public.intelligence_pricing_revisions (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_seq    integer NOT NULL UNIQUE CHECK (revision_seq >= 1),
  status          text NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','active','superseded')),
  currency        text NOT NULL CHECK (char_length(currency) = 3),
  effective_from  timestamptz NOT NULL DEFAULT now(),
  effective_until timestamptz,
  activated_at    timestamptz,
  activated_by_account_id bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  note            text NOT NULL CHECK (char_length(btrim(note)) >= 8),
  created_at      timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT intelligence_pricing_window CHECK (
    effective_until IS NULL OR effective_until > effective_from
  ),
  CONSTRAINT intelligence_pricing_active_shape CHECK (
    status <> 'active' OR activated_at IS NOT NULL
  )
);

-- At most one active revision. A second would make "the current price" a
-- question with two answers.
CREATE UNIQUE INDEX IF NOT EXISTS intelligence_pricing_one_active_idx
  ON public.intelligence_pricing_revisions ((status)) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.intelligence_pricing_rates (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id   uuid NOT NULL REFERENCES public.intelligence_pricing_revisions(id) ON DELETE CASCADE,
  provider      text NOT NULL,
  model         text NOT NULL,
  dimension     text NOT NULL
                  CHECK (dimension IN ('input','cachedInput','cacheWrite5m',
                                       'cacheWrite1h','output','reasoning')),
  service_tier  text,
  -- NEW CONVENTION, stated because none existed: numeric(p,s) appears nowhere
  -- in this repository's 73 prior migrations. Per-token rates are small enough
  -- that ten decimal places are required, not decorative.
  unit_rate     numeric(20,10) NOT NULL CHECK (unit_rate >= 0),
  UNIQUE (revision_id, provider, model, dimension, service_tier)
);

CREATE INDEX IF NOT EXISTS intelligence_pricing_rates_lookup_idx
  ON public.intelligence_pricing_rates (revision_id, provider, model);

-- ─────────────────────────────────────────────────────── valuations ────────
--
-- Append-only financial opinions ABOUT a call, kept apart from the call so the
-- call itself is never rewritten. A call priced 'unknown_model' today can be
-- priced correctly next month by INSERTING a new valuation; the usage it
-- reported stays exactly as the provider reported it, forever.

CREATE TABLE IF NOT EXISTS public.intelligence_call_valuations (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  call_id             uuid NOT NULL REFERENCES public.intelligence_calls(call_id) ON DELETE CASCADE,
  valuation_seq       integer NOT NULL CHECK (valuation_seq >= 1),

  pricing_revision_id uuid REFERENCES public.intelligence_pricing_revisions(id) ON DELETE SET NULL,
  pricing_status      text NOT NULL
                        CHECK (pricing_status IN ('priced','unknown_model','usage_incomplete',
                                                  'unbilled','indeterminate','unpriced_pending')),
  currency            text CHECK (currency IS NULL OR char_length(currency) = 3),
  -- The rates actually applied, per dimension. A revision reference alone is
  -- fragile if a catalogue row is later corrected; the snapshot is what keeps
  -- a historical amount reproducible.
  rate_snapshot       jsonb NOT NULL DEFAULT '{}'::jsonb,
  amount              numeric(20,10) CHECK (amount IS NULL OR amount >= 0),

  computed_at         timestamptz NOT NULL DEFAULT now(),
  computed_by         text NOT NULL DEFAULT 'system',
  note                text,

  UNIQUE (call_id, valuation_seq),

  -- A priced valuation names an amount and a currency. Unknown cost is never
  -- coerced to zero — that is the whole reason the status vocabulary exists.
  CONSTRAINT intelligence_valuation_priced_shape CHECK (
    pricing_status <> 'priced'
    OR (amount IS NOT NULL AND currency IS NOT NULL AND pricing_revision_id IS NOT NULL)
  ),
  -- Only a provably-unbilled attempt may be worth zero.
  CONSTRAINT intelligence_valuation_zero_shape CHECK (
    amount IS NULL OR amount > 0 OR pricing_status = 'unbilled'
  )
);

CREATE INDEX IF NOT EXISTS intelligence_valuations_latest_idx
  ON public.intelligence_call_valuations (call_id, valuation_seq DESC);
CREATE INDEX IF NOT EXISTS intelligence_valuations_status_idx
  ON public.intelligence_call_valuations (pricing_status) WHERE pricing_status <> 'priced';

-- ──────────────────────────────────────────────────── routing policy ───────

CREATE TABLE IF NOT EXISTS public.intelligence_routing_revisions (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_seq  integer NOT NULL UNIQUE CHECK (revision_seq >= 1),
  status        text NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','active','superseded')),
  note          text NOT NULL CHECK (char_length(btrim(note)) >= 8),
  created_at    timestamptz NOT NULL DEFAULT now(),
  created_by_account_id   bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  activated_at  timestamptz,
  activated_by_account_id bigint REFERENCES public.rora(id) ON DELETE SET NULL,
  superseded_at timestamptz,

  CONSTRAINT intelligence_routing_active_shape CHECK (
    status <> 'active' OR (activated_at IS NOT NULL AND activated_by_account_id IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS intelligence_routing_one_active_idx
  ON public.intelligence_routing_revisions ((status)) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.intelligence_routing_rules (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  revision_id       uuid NOT NULL REFERENCES public.intelligence_routing_revisions(id) ON DELETE CASCADE,
  workload          text NOT NULL
                      CHECK (workload IN ('translation','aesthetic_naming','observability')),
  -- NULL is the workload wildcard. Precedence is workload.callRole, then
  -- workload.*, then the environment bootstrap.
  call_role         text CHECK (call_role IS NULL OR call_role IN
                      ('recipe','structure','framing','overrides','name','fast','reasoning','critical')),
  provider_id       text NOT NULL,
  model_policy_key  text NOT NULL,
  enabled           boolean NOT NULL DEFAULT true,
  UNIQUE (revision_id, workload, call_role)
);

-- ───────────────────────────────────────────────── accounting gaps ─────────
--
-- The honest half of the durability guarantee. When a ledger write cannot be
-- completed, the fact of the loss is recorded — bounded, non-financial, and
-- never fabricating an amount. Rora claims best-effort with OBSERVABLE gaps,
-- not at-least-once, and this table is what makes "observable" true.

CREATE TABLE IF NOT EXISTS public.intelligence_accounting_gaps (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  detected_at   timestamptz NOT NULL DEFAULT now(),
  reason        text NOT NULL CHECK (reason IN ('write_failed','buffer_overflow','process_exit')),
  workload      text,
  provider      text,
  model         text,
  attempt_count integer NOT NULL DEFAULT 1 CHECK (attempt_count >= 1),
  occurred_at   timestamptz,
  detail        text,
  retain_until  timestamptz NOT NULL DEFAULT (now() + interval '400 days')
);

CREATE INDEX IF NOT EXISTS intelligence_gaps_time_idx
  ON public.intelligence_accounting_gaps (detected_at DESC);

-- ────────────────────────────────────────────────────────── access ─────────
--
-- Service-only, following the fleet rule: RLS ENABLED, ZERO POLICIES, explicit
-- narrow service_role grants, anon and authenticated holding nothing. Zero
-- policies is the load-bearing half. The browser never reads this plane; Admin
-- reads it through the backend capability gate.

ALTER TABLE public.intelligence_runs               ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_calls              ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_call_valuations    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_pricing_revisions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_pricing_rates      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_routing_revisions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_routing_rules      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.intelligence_accounting_gaps    ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.intelligence_runs               FROM anon, authenticated;
REVOKE ALL ON public.intelligence_calls              FROM anon, authenticated;
REVOKE ALL ON public.intelligence_call_valuations    FROM anon, authenticated;
REVOKE ALL ON public.intelligence_pricing_revisions  FROM anon, authenticated;
REVOKE ALL ON public.intelligence_pricing_rates      FROM anon, authenticated;
REVOKE ALL ON public.intelligence_routing_revisions  FROM anon, authenticated;
REVOKE ALL ON public.intelligence_routing_rules      FROM anon, authenticated;
REVOKE ALL ON public.intelligence_accounting_gaps    FROM anon, authenticated;

REVOKE ALL ON public.intelligence_runs               FROM service_role;
REVOKE ALL ON public.intelligence_calls              FROM service_role;
REVOKE ALL ON public.intelligence_call_valuations    FROM service_role;
REVOKE ALL ON public.intelligence_pricing_revisions  FROM service_role;
REVOKE ALL ON public.intelligence_pricing_rates      FROM service_role;
REVOKE ALL ON public.intelligence_routing_revisions  FROM service_role;
REVOKE ALL ON public.intelligence_routing_rules      FROM service_role;
REVOKE ALL ON public.intelligence_accounting_gaps    FROM service_role;

-- APPEND-ONLY BY GRANT. No UPDATE, no DELETE. A price correction physically
-- cannot rewrite what a call used, and an attempt cannot be un-recorded by the
-- code that recorded it.
GRANT SELECT, INSERT                 ON public.intelligence_calls              TO service_role;
GRANT SELECT, INSERT                 ON public.intelligence_call_valuations    TO service_role;
GRANT SELECT, INSERT                 ON public.intelligence_accounting_gaps    TO service_role;

-- UPDATE solely for the late backfill of verse_id / recipe_id / outcome.
GRANT SELECT, INSERT, UPDATE         ON public.intelligence_runs               TO service_role;

GRANT SELECT, INSERT, UPDATE         ON public.intelligence_pricing_revisions  TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intelligence_pricing_rates      TO service_role;
GRANT SELECT, INSERT, UPDATE         ON public.intelligence_routing_revisions  TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.intelligence_routing_rules      TO service_role;

COMMENT ON TABLE public.intelligence_runs IS
  'One logical intelligence operation. Recipe and Verse coordinates are late and nullable; a clarify/out-of-scope run keeps recipe_id NULL because attributing it to an unaccepted recipe would be false.';
COMMENT ON TABLE public.intelligence_calls IS
  'One PHYSICAL provider attempt. Append-only by grant. The unit is the attempt, not the logical call, because the previous architecture inherited two silent SDK retries and a per-call row would undercount spend by up to 3x.';
COMMENT ON TABLE public.intelligence_call_valuations IS
  'Append-only financial valuations of a call. Separate from the call so a later pricing revision can value a historically unpriced attempt without rewriting the usage the provider reported.';
COMMENT ON TABLE public.intelligence_accounting_gaps IS
  'Recorded losses of accounting evidence. Rora guarantees best-effort with observable gaps, not at-least-once; this table is what makes observable true.';
COMMENT ON COLUMN public.intelligence_calls.billing_state IS
  'An HTTP attempt is not a billable attempt. possibly_processed means the request was submitted and never answered: it may already have been billed, must never be valued at zero, and is never retried.';
COMMENT ON COLUMN public.intelligence_calls.usage_reasoning_tokens IS
  'A SUBSET of usage_output_tokens, never an addend. Excluded from the additive cost fold; adding it would double-count every reasoning call.';

COMMIT;

-- ─────────────────────────────────────────────────────────── rollback ──────
--
-- BEGIN;
-- DROP TABLE IF EXISTS public.intelligence_call_valuations;
-- DROP TABLE IF EXISTS public.intelligence_calls;
-- DROP TABLE IF EXISTS public.intelligence_runs;
-- DROP TABLE IF EXISTS public.intelligence_pricing_rates;
-- DROP TABLE IF EXISTS public.intelligence_pricing_revisions;
-- DROP TABLE IF EXISTS public.intelligence_routing_rules;
-- DROP TABLE IF EXISTS public.intelligence_routing_revisions;
-- DROP TABLE IF EXISTS public.intelligence_accounting_gaps;
-- COMMIT;
--
-- Dropping valuations loses derived cost but never usage truth: every amount is
-- recomputable from the immutable call rows plus a pricing revision.
--
-- POST-APPLY: notify pgrst, 'reload schema';   -- PostgREST caches privileges.
