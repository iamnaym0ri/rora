# Channel Hub Recipe — DB Contract

**Migration:** `supabase/migrations/20260508000063_verse_chat_channels.sql`
**Applied to:** Supabase project `tsghhaohnxlbdsrawsbc` on 2026-05-09
**Owner:** PHASE 11UX (channel_hub recipe + any future recipe with named sub-channels)

---

## 1. New table — `public.verse_chat_channels`

| Column        | Type                       | Constraints                                                                          | Notes |
|---------------|----------------------------|--------------------------------------------------------------------------------------|-------|
| `id`          | `bigserial`                | PRIMARY KEY                                                                          |       |
| `room_id`     | `bigint`                   | NOT NULL, FK → `public.verse_chat_rooms(id)` ON DELETE CASCADE                       | Channel dies with its room |
| `verse_id`    | `integer`                  | NOT NULL, FK → `public.verses(verse_id)` ON DELETE CASCADE                           | Denormalized for cheap per-verse listing |
| `slug`        | `text`                     | NOT NULL, UNIQUE within `room_id`                                                    | Lowercase, machine-friendly |
| `name`        | `text`                     | NOT NULL                                                                             | Display name |
| `kind`        | `text`                     | NOT NULL, default `'text'`                                                           | `text | announcements | rules | media | voice` (no DB check — open vocabulary) |
| `topic`       | `text`                     | NULL                                                                                 | Per-channel topic line |
| `write_policy`| `text`                     | NOT NULL, default `'members'`, CHECK in `('members','mod','owner')`                  | Who can post |
| `read_policy` | `text`                     | NOT NULL, default `'members'`, CHECK in `('members','mod','owner')`                  | Who can read |
| `posting_mode`| `text`                     | NOT NULL, default `'free'`, CHECK in `('free','announcements')`                      | UI hint + folds to owner-only writes when `'announcements'` |
| `sort_index`  | `integer`                  | NOT NULL, default `0`                                                                | Stable display order |
| `status`      | `text`                     | NOT NULL, default `'active'`                                                         | Reserved for future archive/mute states |
| `created_by`  | `bigint`                   | NOT NULL                                                                             | `users.user_id` of the actor who seeded it |
| `created_at`  | `timestamptz`              | NOT NULL, default `now()`                                                            |       |
| `updated_at`  | `timestamptz`              | NOT NULL, default `now()`                                                            | Maintained by trigger |

### Constraints

- `verse_chat_channels_slug_room_uniq UNIQUE (room_id, slug)` — slugs must be unique per room (cross-room reuse is fine).
- `verse_chat_channels_write_policy_chk CHECK (write_policy IN ('members','mod','owner'))`
- `verse_chat_channels_read_policy_chk  CHECK (read_policy  IN ('members','mod','owner'))`
- `verse_chat_channels_posting_mode_chk CHECK (posting_mode IN ('free','announcements'))`

### Indexes

- `idx_verse_chat_channels_room (room_id, sort_index)` — drives the channel list inside a room.
- `idx_verse_chat_channels_verse (verse_id)` — drives `listVerseChannelsForVerse` (powers the FE embed).

### Trigger

- `verse_chat_channels_touch_updated_at` (`BEFORE UPDATE FOR EACH ROW`) bumps `updated_at` on every mutation.

---

## 2. Existing-table change — `public.verse_chat_messages`

Adds **one nullable column** and **one index**:

```sql
ALTER TABLE public.verse_chat_messages
  ADD COLUMN IF NOT EXISTS channel_id bigint
    REFERENCES public.verse_chat_channels(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_verse_chat_messages_channel
  ON public.verse_chat_messages (channel_id, created_at DESC);
```

### `ON DELETE SET NULL` rationale

A deleted channel must **not** delete its history. Setting `channel_id` to NULL on delete preserves messages while letting the room (and the legacy `(verse_type, channel_key)` index) keep displaying them. Owner-facing channel CRUD will rely on this when the settings surface ships.

### Backwards compat

- Legacy callers (predefined verses, room-only writes, manifest-snapshot reads) write rows with `channel_id = NULL`. No backfill, no data migration.
- The composite `verse_type` + `channel_key` index path remains the substrate's primary lookup. `channel_id` is an additive scoping key that the new code path uses; the old code path doesn't need to know it exists.

---

## 3. RLS policies

`ALTER TABLE public.verse_chat_channels ENABLE ROW LEVEL SECURITY;`

### Read — `verse_chat_channels_select_member`

```sql
USING (
  -- Owner of the parent verse sees everything in their channels.
  EXISTS (
    SELECT 1 FROM public.verses v
    WHERE v.verse_id = verse_chat_channels.verse_id
      AND v.owner_user_id = get_app_user_id()
  )
  OR
  -- Everyone else sees channels whose read_policy isn't owner-only.
  read_policy <> 'owner'
);
```

The application layer enforces fine-grained role-aware filtering (`isReadAllowedForChannel`); RLS is the last-fence backstop that prevents owner-only channels from leaking via direct table reads from a non-owner JWT.

### Write — `verse_chat_channels_owner_write`

```sql
USING / WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.verses v
    WHERE v.verse_id = verse_chat_channels.verse_id
      AND v.owner_user_id = get_app_user_id()
  )
);
```

Only the verse owner's JWT can mutate channel rows directly. Today this matters for the eventual settings surface; the create-time seed loop runs server-side under the service role and is unaffected.

### Why `get_app_user_id()` not `auth.uid()`

`verses.owner_user_id` is `bigint`. `auth.uid()` returns `uuid`. The project's `get_app_user_id()` helper translates the JWT subject into the bigint user id and is the convention used by the existing `verse_chat_rooms` RLS — see `supabase/migrations/20260406000050_chat_v2_rooms.sql`.

---

## 4. Comments (in-DB documentation)

```sql
COMMENT ON TABLE public.verse_chat_channels IS
  'PHASE 11UX: channels under verse_chat_rooms. Backs the Channel Hub recipe and any future recipe with named sub-channels.';

COMMENT ON COLUMN public.verse_chat_messages.channel_id IS
  'PHASE 11UX: optional FK to verse_chat_channels. Nullable for legacy/room-only writes.';
```

---

## 5. Verification snippets

```sql
-- Confirm table + RLS:
SELECT to_regclass('public.verse_chat_channels');                    -- expects: verse_chat_channels
SELECT policyname FROM pg_policies WHERE tablename='verse_chat_channels';
-- expects: verse_chat_channels_owner_write, verse_chat_channels_select_member

-- Confirm message FK:
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name='verse_chat_messages' AND column_name='channel_id';
-- expects: channel_id | bigint

-- Confirm ON DELETE SET NULL:
SELECT confdeltype FROM pg_constraint
WHERE conname LIKE 'verse_chat_messages_channel_id_fkey%';
-- expects: 'n'  (no action) -> 'n' encodes SET NULL in pg_constraint
```
