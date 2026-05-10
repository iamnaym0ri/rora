# Channel Hub Recipe — API Contract

**Scope:** Changes to `/verses/chat/messages` (GET) and `/verses/chat/send` (POST) introduced by the v2 pass. No new routes were added.
**Implemented in:** `backend-logic/verseArch/verseService.js` (`getChatMessages`, `sendChatMessage`); `backend-logic/verseArch/schemas/verseChatSendSchema.js`.

---

## 1. Routing principles

The chat backend has three valid lookup paths:

1. **Direct channel:** caller supplies `channel_id` → channel is loaded → its `room_id` becomes the canonical room.
2. **Room + channel slug:** caller supplies `room_id` (or resolves one via `(verse_type, channel_key)`) → if a `channel_id` is also supplied, the channel's `room_id` is verified against the supplied `room_id` (mismatch → 400 / `CHANNEL_ROOM_MISMATCH`).
3. **Legacy room-only / `(verse_type, channel_key)`:** caller supplies neither `channel_id` nor a channel-aware `room_id`. Code path identical to v1.

Path (3) is fully backwards compatible. Paths (1) and (2) are the channel_hub recipe's normal traffic.

---

## 2. `GET /verses/chat/messages`

### Request

| Param         | Type                | Notes                                                                               |
|---------------|---------------------|-------------------------------------------------------------------------------------|
| `verseType`   | string (required)   | `self_verse` for channel_hub verses                                                 |
| `verseId`     | int                 | Numeric verse id                                                                    |
| `channelKey`  | string (optional)   | Legacy composite `${roomSlug}:${channelSlug}`                                       |
| `room_id`     | int (optional)      | Numeric room id                                                                     |
| `channel_id`  | int (optional)      | **NEW.** First-class channel id from `verse_chat_channels.id`                       |
| `limit`       | int (optional)      | Default 50                                                                          |

### Behaviour

- If `channel_id` resolves: load the channel; verify the channel's `room_id` matches `room_id` (when both supplied); enforce `read_policy` against the requester's role; pass `channelId` to `getRoomMessagesByRoomId` so the `.select(*)` is scoped via `.eq('channel_id', channelId)`.
- If only `room_id` resolves: return the room's messages unfiltered by channel (same as v1).
- If only `(verseType, channelKey)` resolves: legacy substrate path (same as v1).

### New response shape additions

Each row in `messages[]` now carries `channel_id` (nullable). Existing fields unchanged.

### New failure modes

| Status | `code`                  | When                                                                          |
|--------|-------------------------|-------------------------------------------------------------------------------|
| 403    | `CHANNEL_READ_DENIED`   | `read_policy` rejects the requester's role                                    |
| 404    | `CHANNEL_NOT_FOUND`     | Supplied `channel_id` doesn't exist                                           |
| 400    | `CHANNEL_ROOM_MISMATCH` | `channel.room_id` doesn't match the supplied `room_id`                        |

---

## 3. `POST /verses/chat/send`

### Request body (JSON)

| Field         | Type                    | Notes                                                                                                       |
|---------------|-------------------------|-------------------------------------------------------------------------------------------------------------|
| `verseType`   | string (required)       | `self_verse` for channel_hub                                                                                |
| `verseId`     | int                     |                                                                                                             |
| `channelKey`  | string (required)       | Legacy substrate field — still required for backwards compatibility                                         |
| `room_id`     | int (optional)          |                                                                                                             |
| `channel_id`  | int \| numeric string (optional) | **NEW.** Validated by zod `union(positive int, regex /^\d+$/)`                                     |
| `content`     | string (required)       | Max 2000 chars                                                                                              |
| `replyToId`   | int \| string (optional)|                                                                                                             |
| `mediaUrl`    | string (optional)       |                                                                                                             |
| `mediaType`   | string (optional)       |                                                                                                             |

### Multipart variant (with attachments)

Same fields, sent as `multipart/form-data`. `channel_id` is appended as a form field when present.

### Behaviour

- After resolving the room, if `channel_id` is supplied (or is implied by the resolved room), the channel is loaded and `checkChannelWriteAllowed` runs. The check folds `posting_mode === 'announcements'` to an effective `write_policy === 'owner'` so announcement channels are owner-only regardless of the literal `write_policy`.
- On success, `sendRoomMessageByRoomId` writes the message with `channel_id = resolvedChannelId`. The legacy `verse_type` and `channel_key` columns are still populated by the same code path, keeping the substrate's primary index honest.

### New failure modes

| Status | `code`                  | When                                                                          |
|--------|-------------------------|-------------------------------------------------------------------------------|
| 403    | `CHANNEL_WRITE_DENIED`  | `write_policy` (or effective `posting_mode === 'announcements'`) rejects role |
| 404    | `CHANNEL_NOT_FOUND`     | Supplied `channel_id` doesn't exist                                           |
| 400    | `CHANNEL_ROOM_MISMATCH` | `channel.room_id` doesn't match the resolved `room_id`                        |

---

## 4. Role resolution

Implemented in `resolveVerseRoleForUser({ userId, verseId, verseType })`:

1. If the user is the verse's owner (`verses.owner_user_id`), role = `'owner'` and `isOwner = true`.
2. Otherwise look up `verse_sub_accounts.membership.role` for the (user, verse) pair. Recognised roles: `'mod'`, `'member'` (default).

`policyAllows(policy, role, isOwner)`:

| `policy`   | Allowed when                                  |
|------------|------------------------------------------------|
| `members`  | always (any role)                              |
| `mod`      | `isOwner === true` OR `role === 'mod'`         |
| `owner`    | `isOwner === true`                             |

`posting_mode === 'announcements'` is treated as `write_policy = 'owner'` regardless of the stored value, so an announcement channel cannot be silently downgraded by setting `write_policy = 'members'`.

---

## 5. Backwards-compat matrix

| Caller pattern                                       | v2 behaviour                                                                |
|------------------------------------------------------|-----------------------------------------------------------------------------|
| Predefined verse, `(verse_type, channel_key)` only   | Unchanged — channel-aware code path skipped; `channel_id` written as NULL   |
| Self-verse, room-only (`room_id`, no `channel_id`)   | Unchanged — channel-aware code path skipped                                 |
| Self-verse channel_hub, `room_id + channel_id`       | New code path: read/write policy enforced; `channel_id` stamped on message  |
| Self-verse channel_hub, `channel_id` only            | New code path; `room_id` derived from channel                               |
| Self-verse channel_hub, `room_id + channel_id` mismatch | `400 CHANNEL_ROOM_MISMATCH`                                              |

---

## 6. Frontend usage map

| Block                  | Calls                                              | Passes                                                       |
|------------------------|----------------------------------------------------|--------------------------------------------------------------|
| `chatBlock` (read)     | `GET /verses/chat/messages`                        | `verseType, verseId, channelKey, room_id, channel_id, limit` |
| `chatBlock` (write)    | `POST /verses/chat/send`                           | `verseType, verseId, channelKey, room_id, channel_id, content, replyToId` |
| `chatBlock` (multipart)| `POST /verses/chat/send` as `multipart/form-data`  | Same fields + `attachments` parts                            |

`channelStageBlock` injects `channel_id` into `chatBlock`'s `data` and `behavior` props by reading `routeState.activeChannelId`. `channelListBlock` originates the active channel via `SELECT_CHANNEL` intent payloads.
