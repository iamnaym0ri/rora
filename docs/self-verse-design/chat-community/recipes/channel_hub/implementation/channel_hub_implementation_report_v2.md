# Channel Hub Recipe — Implementation Report (v2)

**Date:** 2026-05-09
**Branch:** `phase11ux/chat-community`
**Pass scope:** Replaces v1's composite-channelKey bridge with a real `verse_chat_channels` table; wires SELECT_CHANNEL end-to-end; enforces `write_policy` / `read_policy` / `posting_mode` at the API; adds the recipe picker to the verse-create flow.

This report is incremental. v1 (commit `ad725530`) covers the compiler, manifest emission, region policy, block scaffolds, and CSS scoping — those layers remain accurate. Read v1 first if you need the manifest contract.

---

## 1. Architectural change vs v1

**v1 model:** channels existed only inside `manifest.recipe.starterStructure.chatrooms[].channels[]`. Messages were stored against `verse_chat_messages.channel_key` (composite `${roomSlug}:${channelSlug}` string). Restrictions were presentational only.

**v2 model:** channels are a first-class table. Messages link to a channel via a real FK while keeping the legacy column for backwards compatibility. The API rejects writes that violate the channel's restrictions.

```
┌────────────┐ 1   ┌──────────────────┐ 1   ┌──────────────────────┐ 1   ┌─────────────────────┐
│  verses    │─────│ verse_chat_rooms │─────│ verse_chat_channels  │─────│ verse_chat_messages │
└────────────┘  N  └──────────────────┘  N  └──────────────────────┘  N  └─────────────────────┘
                                              ↑                              channel_id (nullable FK)
                                              └── write_policy / read_policy / posting_mode
```

Legacy callers (predefined verses, room-only writes, manifest-snapshot reads) still work: `channel_id` is nullable, the FK is `ON DELETE SET NULL`, and every server-side gate short-circuits when `channel_id` is absent.

---

## 2. Code surface

| Layer       | File                                                          | What changed                                                                 |
|-------------|---------------------------------------------------------------|------------------------------------------------------------------------------|
| Migration   | `supabase/migrations/20260508000063_verse_chat_channels.sql`  | New table + FK column + RLS + indexes + trigger                              |
| Model       | `backend-logic/verseArch/verseModel.js`                       | `insertVerseChannel`, `listVerseChannelsForVerse`, `getVerseChannelById`, `getVerseChannelByRoomAndSlug`; `listVerseRooms` embeds `room.channels[]`; `sendRoomMessageByRoomId` / `getRoomMessagesByRoomId` accept `channelId` |
| Service     | `backend-logic/verseArch/verseService.js`                     | Verse-create seed loop calls `insertVerseChannel` per starter channel; `getChatMessages` / `sendChatMessage` resolve channel + enforce policy |
| Schema      | `backend-logic/verseArch/schemas/verseChatSendSchema.js`      | `channel_id` accepted as optional union(int, decimal-string)                 |
| Reducer     | `rora-frontend/src/verseNav.jsx`                              | `ENTER_CHAT_ROOM` recipe-aware branch (skips `regionOverride`); new `SELECT_CHANNEL` case |
| Block       | `rora-frontend/src/blocks/features/channelStageBlock.jsx`     | Reads `routeState`, overrides `data` / `behavior` / `ui` before forwarding to `ChatBlock` |
| Block       | `rora-frontend/src/blocks/features/channelListBlock.jsx`      | Live channels from `verseRooms[active].channels[]`; emits `channelId`        |
| Block       | `rora-frontend/src/blocks/features/chatBlock.jsx`             | Threads `channel_id` through GET/POST + multipart + effect deps              |
| Create UI   | `rora-frontend/src/pages/VerseCreatorFlow.jsx`                | `RECIPE_OPTIONS` registry + recipe / starter card grid in stage 4           |

---

## 3. Recipe contract — what changed

The recipe contract itself (declared in `diversityCatalog.cjs` under `chat_community.recipes.channel_hub`) is unchanged from v1. The compiler still emits:

- `manifest.recipe.key = 'channel_hub'`
- `manifest.recipe.starter = '<cozy_crew | topic_network | staff_and_stage>'`
- `manifest.recipe.starterStructure.chatrooms[]` (each with `channels[]` carrying `slug`, `name`, `kind`, `topic`, `writePolicy`, `readPolicy`, `postingMode`)
- `routes.messages.layout.type = 'chat_hub'` with `topbar | rail | left | center | right`

What v2 adds is **runtime usage** of that contract: the seed loop now persists the starter channels into a real table instead of relying on the manifest snapshot at read-time, and the FE blocks consume the persisted rows so a verse owner can rename / reorder / archive channels later without touching the manifest.

---

## 4. Blocks that evolved

### 4.1 `channelStageBlock`

Was a 4-line `<ChatBlock {...props} />` forwarder. Now subscribes to `routeState` and re-derives:

- `data.room`, `data.room_id`, `data.channel_id`, `data.channelKey`, `data.chatroomSlug`, `data.channelSlug`
- `behavior.room_id`, `behavior.channel_id`, `behavior.channelKey`
- `ui.title` (`#channel-name`), `ui.atmosphere` (`announcement` when posting_mode is announcements or write_policy is owner-only)

This is what gives "active channel changes re-render the stage" its observable behavior — `ChatBlock`'s `loadMessages` callback has these values in its deps array.

### 4.2 `channelListBlock`

Now reads channels from `verseRooms[matching active room].channels[]` first, falling back to the manifest snapshot (`data.channels`) only when live data isn't available. `SELECT_CHANNEL` payload upgraded:

```js
{ channelId, channelKey, chatroomSlug, channelSlug, channel }
```

Active selection matches by id when both sides have ids; otherwise by composite channelKey. This means the active state stays correct across rename/reorder operations.

### 4.3 `chatBlock`

Threaded `channel_id` through three call sites:

- `GET /verses/chat/messages` — adds `channel_id: undefined | number` query param.
- `POST /verses/chat/send` (JSON) — adds `channel_id` body field.
- `POST /verses/chat/send` (FormData with attachments) — adds `channel_id` form field.

Added `channelId` to:

- `loadMessages` `useCallback` deps
- The reset-on-channel-change `useEffect` deps

Effect: switching channels triggers a clean state reset + refetch through the existing render path, no new lifecycle code.

### 4.4 Reducer-level evolution (`verseNav.jsx`)

The pre-existing `ENTER_CHAT_ROOM` case unconditionally installed a `regionOverride` that swapped left/center/right with predefined chat blocks. For the channel_hub recipe that would clobber the chat_hub layout. The fix:

```js
if (verseManifest?.recipe?.key === "channel_hub") {
  // recipe path: no regionOverride, just write activeRoom + first channel
  setRouteState((s) => ({ ...s, activeRoom: ..., activeChannelId: ..., ... }));
  break;
}
// legacy path unchanged
```

The new `SELECT_CHANNEL` reducer is intentionally minimal — it only writes the active-channel fields. The stage block reads them and re-derives everything else.

---

## 5. Regions evolved

No region-policy changes in v2. The `four_region_chat` shape (5 regions: `topbar | rail | left | center | right`) declared by the recipe overlay in v1 remains the contract. What changed is that `left` (`channelList`) and `center` (`channelStage`) now consume live data from `verseRooms` rather than the manifest snapshot.

---

## 6. DB / API surface added

See [`channel_hub_db_contract.md`](../references/channel_hub_db_contract.md) for the table shape, RLS, and FK behaviour. See [`channel_hub_api_contract.md`](../references/channel_hub_api_contract.md) for the request/response shapes and the new `403` error codes.

Summary:

- **DB:** 1 new table (`verse_chat_channels`), 1 nullable FK column on `verse_chat_messages`, 2 RLS policies, 2 indexes, 1 trigger.
- **API:** no new routes; `GET /verses/chat/messages` and `POST /verses/chat/send` accept an optional `channel_id` and may now return `403` with `code ∈ { CHANNEL_READ_DENIED, CHANNEL_WRITE_DENIED, CHANNEL_NOT_FOUND, CHANNEL_ROOM_MISMATCH }`.
- **Validation:** `verseChatSendSchema` accepts `channel_id` as optional union(int, decimal-string).

---

## 7. Predefined safety — re-verified

Same gates as v1, with the new layers added:

- `manifest.recipe` is `null` for any verse that doesn't pass `recipe` in `builder_config`. The reducer's recipe branch is gated on the manifest field, so only channel_hub verses skip the `regionOverride` flow.
- `verse_chat_channels` rows are only created by the seed loop when `manifest.recipe.starterStructure` is present. Predefined verses go nowhere near the table.
- `verse_chat_messages.channel_id` is nullable. All legacy paths (predefined chat, room-only writes, `(verse_type, channel_key)` reads) continue with `channel_id = NULL` and bypass the channel-aware gates entirely.
- API gates short-circuit on missing `channel_id`; the legacy substrate path runs unchanged.
- All channel-list / channel-stage CSS remains scoped under `[data-region-policy="four_region_chat"]`.

---

## 8. Known-deferred items (still open)

1. **Playwright interactive QA + screenshots** — env not wired this branch; before/after directories remain empty.
2. **Per-channel unread counts** — `chat.unread` policy is declared at compile time, no server-side cursor or count surface yet.
3. **Owner-facing channel CRUD UI** — RLS already restricts mutations to the verse owner; no settings surface to drive it.
4. **`suggestedChannels` consumer** — compiler emits these per starter; no FE block reads them.
5. **Tablet channel-tab surface (≤1024px)** — channel column collapses today; the design calls for a tab strip.

---

## 9. Sign-off

- Frontend lint: clean for new files (two pre-existing warnings in `verseNav.jsx` unrelated to v2 work remain).
- Backend syntax: clean (`node --check` on every modified file).
- DB migration: applied to live Supabase project (`tsghhaohnxlbdsrawsbc`) on 2026-05-09.
- End-to-end mint loop: green — see [`channel_hub_mint_acceptance.md`](../qa/channel_hub_mint_acceptance.md).
