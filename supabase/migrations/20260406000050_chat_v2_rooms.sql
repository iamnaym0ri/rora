-- Verse System V2 — Phase B1-C
-- Introduces the multi-room chat data model:
--   * verse_chat_rooms        — one row per chat room owned by a verse
--   * verse_chat_room_members — explicit membership for private rooms
-- Adds verse_chat_messages.room_id and backfills it from the legacy
-- (verse_type, channel_key) keying:
--
--   • Predefined verses (verse_type matches verses.slug):
--       - <slug>-global → seeded 'main' room
--       - any other channel_key → its own room (so existing aesthetics
--         sub-channels like 'softgirl' / 'y2k' survive as discrete rooms)
--
--   • User-created verses (verse_type='aesthetic_club',
--     channel_key='<verse_id>:aesthetic_club-global'):
--       - parsed verse_id prefix → seeded 'main' room for that verse
--
-- All existing message rows get a room_id; the column stays nullable
-- so any in-flight inserts that pre-date the rebuilt service layer will
-- still succeed and can be reconciled later.

-- ──────────────────────────────────────────────────────────────────────────
-- 1. verse_chat_rooms
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.verse_chat_rooms (
  id          bigserial PRIMARY KEY,
  verse_id    integer NOT NULL
              REFERENCES public.verses(verse_id) ON DELETE CASCADE,
  name        text NOT NULL,
  topic       text,
  is_private  boolean NOT NULL DEFAULT false,
  created_by  bigint NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  status      text NOT NULL DEFAULT 'active',
  sort_index  integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS verse_chat_rooms_verse_id_idx
  ON public.verse_chat_rooms (verse_id);
CREATE INDEX IF NOT EXISTS verse_chat_rooms_verse_id_status_idx
  ON public.verse_chat_rooms (verse_id, status);

-- Two rooms in the same verse cannot share a name (active rooms only).
-- This makes lookup by (verse_id, name) deterministic, including for the
-- backwards-compat "fall back to main" path in the service layer.
CREATE UNIQUE INDEX IF NOT EXISTS verse_chat_rooms_verse_id_name_active_uniq
  ON public.verse_chat_rooms (verse_id, name)
  WHERE status = 'active';

-- ──────────────────────────────────────────────────────────────────────────
-- 2. verse_chat_room_members  (private rooms only)
-- ──────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.verse_chat_room_members (
  id          bigserial PRIMARY KEY,
  room_id     bigint NOT NULL
              REFERENCES public.verse_chat_rooms(id) ON DELETE CASCADE,
  user_id     bigint NOT NULL,
  invited_by  bigint NOT NULL,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  status      text NOT NULL DEFAULT 'active',
  UNIQUE (room_id, user_id)
);

CREATE INDEX IF NOT EXISTS verse_chat_room_members_room_id_idx
  ON public.verse_chat_room_members (room_id);
CREATE INDEX IF NOT EXISTS verse_chat_room_members_user_id_idx
  ON public.verse_chat_room_members (user_id);

-- ──────────────────────────────────────────────────────────────────────────
-- 3. Seed default rooms
-- ──────────────────────────────────────────────────────────────────────────

-- 3a. One 'main' room per predefined verse (verse_id 1..4 today)
INSERT INTO public.verse_chat_rooms (verse_id, name, topic, is_private, created_by, sort_index)
SELECT v.verse_id, 'main', 'General discussion', false, 0, 0
FROM public.verses v
WHERE v.is_predefined = true
ON CONFLICT DO NOTHING;

-- 3b. One 'main' room per user-created verse, so the room model is
--     uniform across the platform from this migration onward.
INSERT INTO public.verse_chat_rooms (verse_id, name, topic, is_private, created_by, sort_index)
SELECT v.verse_id, 'main', '', false, COALESCE(v.owner_user_id, 0), 0
FROM public.verses v
WHERE v.is_predefined = false
ON CONFLICT DO NOTHING;

-- 3c. Preserve historical predefined sub-channels (e.g. softgirl, y2k under
--     the aesthetics verse) by seeding a room for any existing channel_key
--     that is not the canonical '<slug>-global' channel.
INSERT INTO public.verse_chat_rooms (verse_id, name, topic, is_private, created_by, sort_index)
SELECT DISTINCT v.verse_id, m.channel_key, '', false, 0, 1
FROM public.verse_chat_messages m
JOIN public.verses v
  ON v.slug = m.verse_type AND v.is_predefined = true
WHERE m.channel_key <> (v.slug || '-global')
ON CONFLICT DO NOTHING;

-- ──────────────────────────────────────────────────────────────────────────
-- 4. verse_chat_messages.room_id  +  backfill
-- ──────────────────────────────────────────────────────────────────────────

ALTER TABLE public.verse_chat_messages
  ADD COLUMN IF NOT EXISTS room_id bigint
  REFERENCES public.verse_chat_rooms(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS verse_chat_messages_room_id_idx
  ON public.verse_chat_messages (room_id);

-- Backfill #1 — predefined "<slug>-global" messages → 'main' room
UPDATE public.verse_chat_messages msg
SET room_id = r.id
FROM public.verse_chat_rooms r
JOIN public.verses v
  ON v.verse_id = r.verse_id
WHERE v.is_predefined = true
  AND msg.verse_type = v.slug
  AND msg.channel_key = (v.slug || '-global')
  AND r.name = 'main'
  AND r.is_private = false
  AND msg.room_id IS NULL;

-- Backfill #2 — predefined sub-channel messages match by name
UPDATE public.verse_chat_messages msg
SET room_id = r.id
FROM public.verse_chat_rooms r
JOIN public.verses v
  ON v.verse_id = r.verse_id
WHERE v.is_predefined = true
  AND msg.verse_type = v.slug
  AND msg.channel_key = r.name
  AND r.is_private = false
  AND msg.room_id IS NULL;

-- Backfill #3 — user-created messages: extract '<verse_id>:' prefix and
-- route to the seeded 'main' room of that verse.
UPDATE public.verse_chat_messages msg
SET room_id = r.id
FROM public.verse_chat_rooms r
WHERE r.name = 'main'
  AND r.is_private = false
  AND msg.verse_type = 'aesthetic_club'
  AND msg.channel_key LIKE '%:%'
  AND split_part(msg.channel_key, ':', 1) ~ '^[0-9]+$'
  AND r.verse_id = split_part(msg.channel_key, ':', 1)::integer
  AND msg.room_id IS NULL;

-- ──────────────────────────────────────────────────────────────────────────
-- 5. RLS policies
-- ──────────────────────────────────────────────────────────────────────────
-- Notes:
--   * verse_memberships.user_id is bigint; get_app_user_id() returns
--     the same numeric type, so the comparison is direct.
--   * Predefined verses have NULL owner_user_id; the owner-manage policy
--     intentionally excludes them. They are managed by service-role
--     backend code, never by user JWTs.

ALTER TABLE public.verse_chat_rooms        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verse_chat_room_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "verse_members_read_public_rooms" ON public.verse_chat_rooms;
CREATE POLICY "verse_members_read_public_rooms"
ON public.verse_chat_rooms FOR SELECT
USING (
  is_private = false
  AND EXISTS (
    SELECT 1
    FROM public.verse_memberships vm
    WHERE vm.verse_id = verse_chat_rooms.verse_id
      AND vm.user_id  = get_app_user_id()
      AND vm.status   = 'active'
  )
);

DROP POLICY IF EXISTS "verse_room_members_read_private" ON public.verse_chat_rooms;
CREATE POLICY "verse_room_members_read_private"
ON public.verse_chat_rooms FOR SELECT
USING (
  is_private = true
  AND EXISTS (
    SELECT 1
    FROM public.verse_chat_room_members m
    WHERE m.room_id = verse_chat_rooms.id
      AND m.user_id = get_app_user_id()
      AND m.status  = 'active'
  )
);

DROP POLICY IF EXISTS "owner_manage_rooms" ON public.verse_chat_rooms;
CREATE POLICY "owner_manage_rooms"
ON public.verse_chat_rooms FOR ALL
USING (
  EXISTS (
    SELECT 1
    FROM public.verses v
    WHERE v.verse_id = verse_chat_rooms.verse_id
      AND v.owner_user_id = get_app_user_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.verses v
    WHERE v.verse_id = verse_chat_rooms.verse_id
      AND v.owner_user_id = get_app_user_id()
  )
);

DROP POLICY IF EXISTS "room_member_select" ON public.verse_chat_room_members;
CREATE POLICY "room_member_select"
ON public.verse_chat_room_members FOR SELECT
USING (
  user_id = get_app_user_id()
  OR EXISTS (
    SELECT 1
    FROM public.verse_chat_rooms r
    JOIN public.verses v ON v.verse_id = r.verse_id
    WHERE r.id = verse_chat_room_members.room_id
      AND v.owner_user_id = get_app_user_id()
  )
);

DROP POLICY IF EXISTS "room_member_owner_manage" ON public.verse_chat_room_members;
CREATE POLICY "room_member_owner_manage"
ON public.verse_chat_room_members FOR ALL
USING (
  EXISTS (
    SELECT 1
    FROM public.verse_chat_rooms r
    JOIN public.verses v ON v.verse_id = r.verse_id
    WHERE r.id = verse_chat_room_members.room_id
      AND v.owner_user_id = get_app_user_id()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1
    FROM public.verse_chat_rooms r
    JOIN public.verses v ON v.verse_id = r.verse_id
    WHERE r.id = verse_chat_room_members.room_id
      AND v.owner_user_id = get_app_user_id()
  )
);
