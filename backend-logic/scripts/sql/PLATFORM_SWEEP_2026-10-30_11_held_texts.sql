-- PLATFORM-SWEEP 11 — held text (PS-SAFE-API-011 hold tier; owner Part 4:
-- borderline text is held; coordinator decision 29 Oct: build the hold path).
-- Pre-approved (A3). SENSITIVE (listed separately): a new table holding
-- users' undelivered message text for moderator review.
--
-- WHAT: public.held_texts, one row per held write. The submitted text lives
-- in `request` ONLY while the row is 'held' (CHECK): a decision or expiry
-- clears it, and the decision record (surface, term ids, list versions,
-- decision, times, moderator) is kept until `retain_until` (1 year).
--   - user_id → rora ON DELETE CASCADE, and classified PURGE in the deletion
--     manifest (roraArch/contracts/accountDeletion.js), so a purge removes it;
--   - receipt-first: one row per (user, surface, operation key), so a retry
--     with the same operation id finds the same held item;
--   - RLS on, no policy; only service_role (the backend) reads or writes.
-- No existing row is read or written.
--
-- Rollback (data-preserving): ..._11_held_texts.rollback.sql refuses while any
-- row exists (held text or a decision record), otherwise drops the table.
BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE TABLE IF NOT EXISTS public.held_texts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id bigint NOT NULL REFERENCES public.rora(id) ON DELETE CASCADE,
  surface text NOT NULL CONSTRAINT held_texts_surface_shape CHECK (surface ~ '^[a-z_]{1,40}$'),
  route_method text NOT NULL CONSTRAINT held_texts_method CHECK (route_method IN ('POST', 'PATCH', 'PUT')),
  route_path text NOT NULL CONSTRAINT held_texts_route_path CHECK (char_length(route_path) BETWEEN 1 AND 200),
  kind text NOT NULL CONSTRAINT held_texts_kind CHECK (kind IN ('create', 'edit')),
  target_type text CONSTRAINT held_texts_target_type CHECK (target_type IS NULL OR target_type ~ '^[a-z_]{1,40}$'),
  target_id text CONSTRAINT held_texts_target_id CHECK (target_id IS NULL OR char_length(target_id) BETWEEN 1 AND 120),
  operation_key text CONSTRAINT held_texts_operation_key CHECK (operation_key IS NULL OR char_length(operation_key) BETWEEN 1 AND 120),
  request jsonb CONSTRAINT held_texts_request_size CHECK (request IS NULL OR pg_column_size(request) <= 65536),
  text_digest text NOT NULL CONSTRAINT held_texts_digest CHECK (text_digest ~ '^[0-9a-f]{64}$'),
  term_ids text[] NOT NULL,
  list_versions text[] NOT NULL,
  state text NOT NULL DEFAULT 'held' CONSTRAINT held_texts_state CHECK (state IN ('held', 'released', 'refused', 'release_failed', 'expired')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires_at timestamptz NOT NULL DEFAULT clock_timestamp() + interval '14 days',
  decided_at timestamptz,
  decided_by uuid,
  retain_until timestamptz,
  -- The text exists only while held; a decided row carries its decision time
  -- and its retention end. Both sides are never NULL, so the CHECK cannot pass
  -- on an unknown.
  CONSTRAINT held_texts_text_only_while_held CHECK ((state = 'held') = (request IS NOT NULL)),
  CONSTRAINT held_texts_decided_shape CHECK ((state = 'held') = (decided_at IS NULL AND retain_until IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS held_texts_operation ON public.held_texts (user_id, surface, operation_key) WHERE operation_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS held_texts_user_state ON public.held_texts (user_id, state, created_at DESC);
CREATE INDEX IF NOT EXISTS held_texts_queue ON public.held_texts (created_at) WHERE state = 'held';
CREATE INDEX IF NOT EXISTS held_texts_retention ON public.held_texts (retain_until) WHERE retain_until IS NOT NULL;
ALTER TABLE public.held_texts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.held_texts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.held_texts TO service_role;
COMMIT;
