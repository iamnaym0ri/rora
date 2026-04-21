-- Operator-only case notes attached to a user account.
-- Notes are private to privileged operators and are never shown to end users.
-- Supports moderation continuity across operators and incidents.

CREATE TABLE IF NOT EXISTS public.user_case_notes (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL,
  author_account_id UUID NOT NULL REFERENCES public.privileged_accounts(id) ON DELETE RESTRICT,
  author_username TEXT NOT NULL,
  author_tier TEXT NOT NULL,
  body TEXT NOT NULL,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  edited_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS user_case_notes_user_id_idx
  ON public.user_case_notes (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS user_case_notes_pinned_idx
  ON public.user_case_notes (user_id)
  WHERE pinned = TRUE;

-- RLS: locked down; privileged server paths use the service role key.
ALTER TABLE public.user_case_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY user_case_notes_no_client_access
  ON public.user_case_notes FOR ALL
  TO authenticated
  USING (FALSE)
  WITH CHECK (FALSE);
