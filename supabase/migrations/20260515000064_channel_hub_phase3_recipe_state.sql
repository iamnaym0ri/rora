-- PHASE 11UX Phase 3 — Channel Hub recipe state tables.
--
-- Closes the persistence gaps documented at the end of Phase 2 and
-- unlocks the v3A maturity surfaces (read/unread, pins, dismissed
-- suggestions, access requests) in a single migration so the recipe
-- system can mint customizable Verses without faking persistence.
--
-- LIVE-DB PREFLIGHT (2026-05-15):
--   * verse_chat_channel_reads and verse_setup_tasks ALREADY EXIST in
--     production with compatible schemas and RLS policies (p_vccr_*,
--     p_vst_*). This migration only adds them defensively via
--     CREATE TABLE IF NOT EXISTS for dev/staging environments that
--     don't have them yet; it does NOT redeclare RLS policies on those
--     two tables (the existing ones already enforce per-user scoping).
--   * verse_channel_pins.message_id is uuid (not bigint) because
--     verse_chat_messages.id is uuid on this database.
--   * Migration is NOT inserted into supabase_migrations.schema_migrations
--     because the team applies DDL out of band (the ledger is stale
--     against the actual schema).
--
-- New tables:
--   * verse_chat_channel_reads     — per-user/per-channel last-read marker
--     (already in prod; kept here for dev/staging parity)
--   * verse_setup_tasks            — per-user/per-verse setup completion
--     (already in prod; kept here for dev/staging parity)
--   * verse_channel_pins           — per-channel pinned messages
--   * verse_dismissed_suggestions  — per-user/per-verse hidden suggestions
--   * verse_channel_access_requests — per-user/per-channel access requests
--
-- Compatibility:
--   * Predefined verses never write these tables (they have no recipe).
--   * Read marker / dismissal / access request reads default to "nothing
--     yet" when a row is absent — no backfill is required.

-- ── 1. Per-user/per-channel read marker ───────────────────────────────────
--    Already in prod; idempotent guard for dev/staging.
CREATE TABLE IF NOT EXISTS public.verse_chat_channel_reads (
  channel_id   bigint  NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE,
  user_id      bigint  NOT NULL,
  verse_id     bigint  NOT NULL,
  last_read_at timestamptz NOT NULL DEFAULT now(),
  muted        boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_chat_channel_reads_pkey PRIMARY KEY (channel_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_verse_chat_channel_reads_user
  ON public.verse_chat_channel_reads (user_id);
CREATE INDEX IF NOT EXISTS idx_verse_chat_channel_reads_verse
  ON public.verse_chat_channel_reads (verse_id);
CREATE INDEX IF NOT EXISTS idx_verse_chat_channel_reads_read_at
  ON public.verse_chat_channel_reads (channel_id, last_read_at DESC);

ALTER TABLE public.verse_chat_channel_reads ENABLE ROW LEVEL SECURITY;

-- NOTE: Existing prod policies p_vccr_select_self / p_vccr_upsert_self
-- already enforce per-user scoping using a JWT-claim resolver. We do not
-- redeclare them here to avoid creating duplicate policies. For fresh
-- dev/staging environments where they do not yet exist, run the
-- get_app_user_id()-based variants out of band (see the verse_chat_channels
-- migration for the pattern).

-- ── 2. Per-user/per-verse setup task completion ───────────────────────────
--    Already in prod; idempotent guard for dev/staging.
CREATE TABLE IF NOT EXISTS public.verse_setup_tasks (
  verse_id     bigint NOT NULL,
  user_id      bigint NOT NULL,
  task_key     text   NOT NULL,
  completed_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_setup_tasks_pkey PRIMARY KEY (verse_id, user_id, task_key),
  CONSTRAINT verse_setup_tasks_task_key_check CHECK (char_length(task_key) BETWEEN 1 AND 64)
);

CREATE INDEX IF NOT EXISTS idx_verse_setup_tasks_verse
  ON public.verse_setup_tasks (verse_id);
CREATE INDEX IF NOT EXISTS idx_verse_setup_tasks_user
  ON public.verse_setup_tasks (user_id);

ALTER TABLE public.verse_setup_tasks ENABLE ROW LEVEL SECURITY;

-- NOTE: Existing prod policies p_vst_select_self / p_vst_write_self already
-- enforce per-user scoping. Not redeclared here for the same reason as above.

-- ── 3. Per-channel pinned messages ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.verse_channel_pins (
  id         bigserial PRIMARY KEY,
  channel_id bigint  NOT NULL REFERENCES public.verse_chat_channels(id)  ON DELETE CASCADE,
  verse_id   bigint  NOT NULL,
  -- verse_chat_messages.id is uuid in this database (preflight 2026-05-15).
  -- Pins of kind='message' point at a real message; kind='note'/'rule' may
  -- carry only title/body and leave message_id NULL.
  message_id uuid,
  kind       text    NOT NULL DEFAULT 'message',
  title      text,
  body       text,
  pinned_by  bigint  NOT NULL,
  pinned_at  timestamptz NOT NULL DEFAULT now(),
  sort_index integer NOT NULL DEFAULT 0,

  CONSTRAINT verse_channel_pins_kind_chk CHECK (kind IN ('message','note','rule')),
  CONSTRAINT verse_channel_pins_msg_uniq UNIQUE (channel_id, message_id)
);

CREATE INDEX IF NOT EXISTS idx_verse_channel_pins_channel
  ON public.verse_channel_pins (channel_id, sort_index, pinned_at DESC);

CREATE INDEX IF NOT EXISTS idx_verse_channel_pins_verse
  ON public.verse_channel_pins (verse_id);

ALTER TABLE public.verse_channel_pins ENABLE ROW LEVEL SECURITY;

-- Anyone who can read the verse can see the pins (channel-level read policy
-- on verse_chat_channels prevents leaking pins of restricted channels via
-- the application layer).
DROP POLICY IF EXISTS verse_channel_pins_select_member ON public.verse_channel_pins;
CREATE POLICY verse_channel_pins_select_member
  ON public.verse_channel_pins
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_pins.verse_id
        AND (
          v.owner_user_id = get_app_user_id()
          OR EXISTS (
            SELECT 1 FROM public.verse_memberships m
            WHERE m.verse_id = v.verse_id
              AND m.user_id  = get_app_user_id()
              AND m.status   = 'active'
          )
        )
    )
  );

-- Only the verse owner writes pins. Mods/moderators are deferred until the
-- per-channel moderator role table lands (gap report §12.A).
DROP POLICY IF EXISTS verse_channel_pins_owner_write ON public.verse_channel_pins;
CREATE POLICY verse_channel_pins_owner_write
  ON public.verse_channel_pins
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_pins.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_pins.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

COMMENT ON TABLE public.verse_channel_pins IS
  'PHASE 11UX Phase 3: real pinned messages/notes/rules per channel. Replaces the verse_chat_channels.pinned_message_ids array.';

-- ── 4. Per-user/per-verse dismissed suggestions ───────────────────────────
CREATE TABLE IF NOT EXISTS public.verse_dismissed_suggestions (
  verse_id        bigint NOT NULL,
  user_id         bigint NOT NULL,
  suggestion_slug text   NOT NULL,
  dismissed_at    timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT verse_dismissed_suggestions_pkey PRIMARY KEY (verse_id, user_id, suggestion_slug)
);

CREATE INDEX IF NOT EXISTS idx_verse_dismissed_suggestions_verse_user
  ON public.verse_dismissed_suggestions (verse_id, user_id);

ALTER TABLE public.verse_dismissed_suggestions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS verse_dismissed_suggestions_self ON public.verse_dismissed_suggestions;
CREATE POLICY verse_dismissed_suggestions_self
  ON public.verse_dismissed_suggestions
  FOR ALL
  USING (user_id = get_app_user_id())
  WITH CHECK (user_id = get_app_user_id());

COMMENT ON TABLE public.verse_dismissed_suggestions IS
  'PHASE 11UX Phase 3: per-user, per-verse dismissed suggested channels. Persists what the SuggestedChannelsBlock currently hides locally.';

-- ── 5. Per-user channel access requests ───────────────────────────────────
CREATE TABLE IF NOT EXISTS public.verse_channel_access_requests (
  id         bigserial PRIMARY KEY,
  verse_id   bigint NOT NULL,
  channel_id bigint NOT NULL REFERENCES public.verse_chat_channels(id) ON DELETE CASCADE,
  user_id    bigint NOT NULL,
  note       text,
  status     text   NOT NULL DEFAULT 'pending',
  requested_at timestamptz NOT NULL DEFAULT now(),
  resolved_at  timestamptz,
  resolved_by  bigint,

  CONSTRAINT verse_channel_access_requests_status_chk
    CHECK (status IN ('pending','approved','denied','cancelled')),
  CONSTRAINT verse_channel_access_requests_unique_open
    UNIQUE (channel_id, user_id, status)
);

CREATE INDEX IF NOT EXISTS idx_verse_channel_access_requests_verse_status
  ON public.verse_channel_access_requests (verse_id, status, requested_at DESC);

CREATE INDEX IF NOT EXISTS idx_verse_channel_access_requests_user
  ON public.verse_channel_access_requests (user_id, status);

ALTER TABLE public.verse_channel_access_requests ENABLE ROW LEVEL SECURITY;

-- The requesting user sees their own requests; the verse owner sees every
-- request for their verse. Mods are deferred until the per-channel mod role
-- table lands.
DROP POLICY IF EXISTS verse_channel_access_requests_select ON public.verse_channel_access_requests;
CREATE POLICY verse_channel_access_requests_select
  ON public.verse_channel_access_requests
  FOR SELECT
  USING (
    user_id = get_app_user_id()
    OR EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_access_requests.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

-- Users insert their own request rows (status=pending).
DROP POLICY IF EXISTS verse_channel_access_requests_insert_self ON public.verse_channel_access_requests;
CREATE POLICY verse_channel_access_requests_insert_self
  ON public.verse_channel_access_requests
  FOR INSERT
  WITH CHECK (user_id = get_app_user_id());

-- The verse owner updates them (status=approved|denied). The requester may
-- update their own row (to cancel).
DROP POLICY IF EXISTS verse_channel_access_requests_update_owner ON public.verse_channel_access_requests;
CREATE POLICY verse_channel_access_requests_update_owner
  ON public.verse_channel_access_requests
  FOR UPDATE
  USING (
    user_id = get_app_user_id()
    OR EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_access_requests.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  )
  WITH CHECK (
    user_id = get_app_user_id()
    OR EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_channel_access_requests.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

COMMENT ON TABLE public.verse_channel_access_requests IS
  'PHASE 11UX Phase 3: user-initiated access requests for restricted channels. Pending rows show in the owner approval queue.';
