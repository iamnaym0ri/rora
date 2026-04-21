-- Privileged Session Step-Up Token Columns
--
-- Moves step-up re-auth token storage off process-local memory and onto the
-- session row so verification works across instances. Tokens are short-lived
-- (5 min) and single-use; the columns are cleared on use or expiry.
--
-- step_up_token_hash: sha256 of the plaintext token (never stored raw).
-- step_up_expires_at: TTL boundary. A row with a past expires_at is treated
--   as having no valid step-up token.

ALTER TABLE public.privileged_sessions
  ADD COLUMN IF NOT EXISTS step_up_token_hash TEXT,
  ADD COLUMN IF NOT EXISTS step_up_expires_at TIMESTAMPTZ;

-- Lookups are always by session id + token hash; index on hash supports the
-- verification path and makes stale-cleanup queries cheap.
CREATE INDEX IF NOT EXISTS privileged_sessions_step_up_expires_at_idx
  ON public.privileged_sessions (step_up_expires_at)
  WHERE step_up_token_hash IS NOT NULL;

NOTIFY pgrst, 'reload schema';
