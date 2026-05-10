-- PHASE 11UX (Channel Hub recipe) — first-class channels under chatrooms.
-- Promotes the v1 composite-channelKey bridge to a real table so:
--   * channel rename / add / archive can be persisted independently of the manifest
--   * write_policy / read_policy are enforced at the API write path against
--     a real row instead of being parsed from a manifest snapshot
--   * messages can be linked to a specific channel via channel_id while
--     the legacy (verse_type, channel_key) and room_id routes keep working
--
-- Compatibility:
--   * `verse_chat_messages.channel_id` is nullable. Existing room-only and
--     legacy (verse_type, channel_key) writes keep working unchanged.
--   * Predefined verses ignore this table entirely (they never select a
--     recipe and never request channel_id).

CREATE TABLE IF NOT EXISTS public.verse_chat_channels (
  id            bigserial PRIMARY KEY,
  room_id       bigint  NOT NULL REFERENCES public.verse_chat_rooms(id) ON DELETE CASCADE,
  verse_id      integer NOT NULL REFERENCES public.verses(verse_id)     ON DELETE CASCADE,
  slug          text    NOT NULL,
  name          text    NOT NULL,
  kind          text    NOT NULL DEFAULT 'text',
  topic         text,
  -- Restriction model. 'members' = anyone in the verse, 'mod' = mods + owner,
  -- 'owner' = owner only. The frontend reads these declaratively for UX hints
  -- (lock icons, disabled composer); the API write path enforces them.
  write_policy  text    NOT NULL DEFAULT 'members',
  read_policy   text    NOT NULL DEFAULT 'members',
  -- 'free' or 'announcements' — drives the channelStage atmosphere.
  posting_mode  text    NOT NULL DEFAULT 'free',
  sort_index    integer NOT NULL DEFAULT 0,
  status        text    NOT NULL DEFAULT 'active',
  created_by    bigint  NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT verse_chat_channels_slug_room_uniq UNIQUE (room_id, slug),
  CONSTRAINT verse_chat_channels_write_policy_chk CHECK (write_policy IN ('members','mod','owner')),
  CONSTRAINT verse_chat_channels_read_policy_chk  CHECK (read_policy  IN ('members','mod','owner')),
  CONSTRAINT verse_chat_channels_posting_mode_chk CHECK (posting_mode IN ('free','announcements'))
);

CREATE INDEX IF NOT EXISTS idx_verse_chat_channels_room
  ON public.verse_chat_channels (room_id, sort_index);

CREATE INDEX IF NOT EXISTS idx_verse_chat_channels_verse
  ON public.verse_chat_channels (verse_id);

-- Link messages to the channel they were posted in. Nullable so existing
-- writes (predefined verses, legacy callers) keep working without backfill.
ALTER TABLE public.verse_chat_messages
  ADD COLUMN IF NOT EXISTS channel_id bigint REFERENCES public.verse_chat_channels(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_verse_chat_messages_channel
  ON public.verse_chat_messages (channel_id, created_at DESC);

-- Touch updated_at on row mutation.
CREATE OR REPLACE FUNCTION public.verse_chat_channels_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS verse_chat_channels_touch_updated_at ON public.verse_chat_channels;
CREATE TRIGGER verse_chat_channels_touch_updated_at
  BEFORE UPDATE ON public.verse_chat_channels
  FOR EACH ROW EXECUTE FUNCTION public.verse_chat_channels_touch_updated_at();

-- RLS: everyone in the verse can read non-restricted channels; owners can
-- read everything. Inserts/updates are gated to the verse owner — the
-- frontend never writes channel rows directly today (channels are seeded by
-- the verse-create handler from manifest.recipe.starterStructure), but the
-- policy keeps the door closed in case a misconfigured client ever tries.
ALTER TABLE public.verse_chat_channels ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS verse_chat_channels_select_member ON public.verse_chat_channels;
CREATE POLICY verse_chat_channels_select_member
  ON public.verse_chat_channels
  FOR SELECT
  USING (
    -- Owners see everything in their verses.
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_chat_channels.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
    OR
    -- Members see channels whose read_policy allows it. The application
    -- layer is the source of truth for role-aware filtering; this policy
    -- only blocks owner-only channels from leaking via direct table reads.
    read_policy <> 'owner'
  );

DROP POLICY IF EXISTS verse_chat_channels_owner_write ON public.verse_chat_channels;
CREATE POLICY verse_chat_channels_owner_write
  ON public.verse_chat_channels
  FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_chat_channels.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.verses v
      WHERE v.verse_id = verse_chat_channels.verse_id
        AND v.owner_user_id = get_app_user_id()
    )
  );

COMMENT ON TABLE  public.verse_chat_channels IS
  'PHASE 11UX: channels under verse_chat_rooms. Backs the Channel Hub recipe and any future recipe with named sub-channels.';
COMMENT ON COLUMN public.verse_chat_messages.channel_id IS
  'PHASE 11UX: optional FK to verse_chat_channels. Nullable for legacy/room-only writes.';
