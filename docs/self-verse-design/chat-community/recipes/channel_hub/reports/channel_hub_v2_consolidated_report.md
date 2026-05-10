# Channel Hub Recipe — V2 Consolidated Report

**Recipe:** `chat_community / channel_hub`
**Branch:** `phase11ux/chat-community`
**Date:** 2026-05-09
**Pass scope:** Promote channels to first-class data, wire end-to-end channel switching, enforce write/read policy at the API, expose the recipe in the create UI, verify minting against the live database.

This report consolidates everything shipped in the v2 pass. It supersedes the
`channel_hub_implementation_report.md` v1 report on the runtime data model,
the channel switching contract, and the create UI. v1 remains accurate for
the compiler/manifest scaffolding and CSS scoping it documented.

---

## 1. Status snapshot

| Layer                                  | v1 status            | v2 status                                          |
|----------------------------------------|----------------------|----------------------------------------------------|
| Compiler / manifest emission           | ✅ shipped           | ✅ unchanged (already correct)                     |
| Recipe regions + block scaffolds       | ✅ shipped           | ✅ unchanged                                       |
| CSS scoped to `four_region_chat`       | ✅ shipped           | ✅ unchanged                                       |
| Channel data model                     | composite-key bridge | ✅ first-class table `verse_chat_channels`         |
| `SELECT_CHANNEL` reducer + re-render   | ❌ unhandled         | ✅ wired through routeState                        |
| API enforcement of write/read policy   | ❌ presentational    | ✅ enforced at `/verses/chat/{messages,send}`      |
| Recipe picker in verse creator         | ❌ missing           | ✅ added to stage 4                                |
| End-to-end mint loop verification      | ❌ untested          | ✅ live-DB transcript captured                     |
| Playwright interactive QA + screenshots| ⏸ deferred           | ⏸ still deferred (env not wired this branch)      |

---

## 2. What changed by layer

### 2.1 Database (`supabase/migrations/20260508000063_verse_chat_channels.sql`)

New table `verse_chat_channels` and a nullable FK column on existing messages:

- 15 columns: `id, room_id, verse_id, slug, name, kind, topic, write_policy, read_policy, posting_mode, sort_index, status, created_by, created_at, updated_at`.
- `UNIQUE (room_id, slug)` keeps slugs unique per room.
- `CHECK` constraints lock `write_policy ∈ {members, mod, owner}`, `read_policy ∈ {members, mod, owner}`, `posting_mode ∈ {free, announcements}`.
- Two indexes: `(room_id, sort_index)` and `(verse_id)`.
- Updated_at trigger.
- `verse_chat_messages.channel_id bigint` FK with `ON DELETE SET NULL` so a deleted channel does not cascade-destroy history.
- Index `idx_verse_chat_messages_channel (channel_id, created_at DESC)` for per-channel pagination.
- RLS: owners of the parent verse can read/write everything in their channels; all other readers see channels whose `read_policy <> 'owner'`. Application code remains the source of truth for role-aware filtering — RLS is the last fence, not the gate.
- The original draft used `auth.uid()` (uuid) but `verses.owner_user_id` is bigint. Replaced with the project's `get_app_user_id()` (bigint) helper to match the existing `verse_chat_rooms` policies.

The migration was applied to the live Supabase project (`tsghhaohnxlbdsrawsbc`) on 2026-05-09. No backfill needed: `channel_id` is nullable so legacy room-only rows continue to work unchanged.

Schema reference: [`channel_hub_db_contract.md`](../references/channel_hub_db_contract.md).

### 2.2 Backend model (`backend-logic/verseArch/verseModel.js`)

Added four functions and extended two:

- `insertVerseChannel({ roomId, verseId, slug, name, kind, topic, writePolicy, readPolicy, postingMode, sortIndex, createdBy })`.
- `listVerseChannelsForVerse({ verseId })`.
- `getVerseChannelById(channelId)`.
- `getVerseChannelByRoomAndSlug({ roomId, slug })`.
- `listVerseRooms({ verseId, userId })` — embeds `room.channels = []` per room (best-effort try/catch so a partial failure cannot break the room list itself).
- `sendRoomMessageByRoomId(...)` and `getRoomMessagesByRoomId(...)` — accept and forward an optional `channelId`. When supplied, the insert stamps `channel_id`; the select adds `.eq('channel_id', channelId)` to scope reads to that channel.

### 2.3 Backend service (`backend-logic/verseArch/verseService.js`)

**Verse-create handler:** the existing seed loop now reads `compiled_payload.manifest.recipe.starterStructure.chatrooms`, builds a `slug→starter` map, and after each room is inserted walks `starter.channels[]` and calls `insertVerseChannel`. Failures are logged but never abort the create.

**Read/write enforcement:** added a `policyAllows(policy, role, isOwner)` helper plus two gates:

- `isReadAllowedForChannel({ channel, userId, verseId, verseType })`
- `checkChannelWriteAllowed({ channel, userId, verseId, verseType })` — folds `posting_mode === 'announcements'` to an effective `write_policy === 'owner'` so announcement channels are owner-only regardless of how `write_policy` is set.

Both gates are called from:

- `getChatMessages` — when the caller passes `channel_id` (or a `room_id` that resolves to a channel), the channel is loaded, room-membership is verified, then `read_policy` is enforced before the substrate query runs.
- `sendChatMessage` — same lookup, then `checkChannelWriteAllowed`. On denial the response is `403 { error, code }` where `code ∈ { CHANNEL_READ_DENIED, CHANNEL_WRITE_DENIED, CHANNEL_NOT_FOUND, CHANNEL_ROOM_MISMATCH }`.

API surface reference: [`channel_hub_api_contract.md`](../references/channel_hub_api_contract.md).

### 2.4 Backend schema (`backend-logic/verseArch/schemas/verseChatSendSchema.js`)

`channel_id` accepted as optional `union(positive int, decimal-string)`. All other fields unchanged so legacy callers stay green.

### 2.5 Frontend block evolution

- **`channelStageBlock.jsx`** — was a no-op forwarder. Now reads `routeState.{activeRoomId, activeChannelId, activeChannelKey, activeChannelSlug, activeChatroomSlug, activeChannel, activeRoom}` from `useVerse()` and merges them into `data` / `behavior` / `ui` before forwarding to `ChatBlock`. Atmosphere flips to `announcement` when the active channel's `posting_mode === 'announcements'` or `write_policy === 'owner'`.
- **`channelListBlock.jsx`** — prefers live channel data from `verseRooms[active].channels[]` over the manifest snapshot. Active state matches by id when available, channelKey otherwise. `SELECT_CHANNEL` payload now includes the first-class `channelId` alongside the legacy composite key.
- **`chatBlock.jsx`** — accepts `channel_id` from `data` or `behavior`. Includes it in `GET /verses/chat/messages`, `POST /verses/chat/send`, and the multipart form variant for attachments. Added to effect dependency arrays so swapping channels triggers refetch + state reset.
- **`chatroomRailBlock.jsx`** — unchanged interface (already passed full room object in `ENTER_CHAT_ROOM`).

### 2.6 Frontend reducer (`rora-frontend/src/verseNav.jsx`)

- Added a recipe-aware branch at the top of `ENTER_CHAT_ROOM`: when `verseManifest?.recipe?.key === 'channel_hub'`, the reducer **skips** the predefined `regionOverride` flow (which would clobber the chat_hub layout) and instead writes `activeRoom`, `activeChannel`, `activeChannelId`, `activeChannelKey`, `activeChannelSlug`, `activeChatroomSlug` based on the room's first channel.
- New `SELECT_CHANNEL` case writes the same set of `routeState` fields from the intent payload. This is what drives the channel-stage refetch.

### 2.7 Frontend create flow (`rora-frontend/src/pages/VerseCreatorFlow.jsx`)

Stage 4 now offers a **Room recipe** card grid when the chosen archetype declares recipes. For `chat_community` the cards are:

- **Manual rooms** — fall back to the legacy `name | topic | private` textarea.
- **Room Network (Channel Hub)** — selecting it opens a starter sub-grid:
  - **Cozy Crew** — single room, single channel.
  - **Topic Network** — Welcome / Community / Media (default).
  - **Staff & Stage** — adds a private staff room with mod-only channels.

`builder_config` now carries `recipe` and `recipeStarter`; the legacy `chatRooms` array is sent as `[]` when a recipe is selected so the manifest's `starterStructure` is the single source of truth.

---

## 3. End-to-end mint verification

A scratch script ran the full create path against the live Supabase database on
2026-05-09 with `archetype: 'chat_community'`, `recipe: 'channel_hub'`,
`recipeStarter: 'topic_network'`. Every stage passed:

```
==> step 1: compile
  manifest.recipe.key: channel_hub
  starterStructure.chatrooms: welcome(3ch), community(3ch), media(1ch)
  routes: feed, profile, settings, messages   (messages.layout.type: chat_hub)
==> step 2: insert verse row → verse_id 146
==> step 3: seed rooms + channels
  3 rooms inserted, 7 channels inserted
   - Welcome / start-here     | owner   | announcements
   - Welcome / announcements  | owner   | announcements
   - Welcome / rules          | owner   | announcements
   - Community / general      | members | free
   - Community / introductions| members | free
   - Community / questions    | members | free
   - Media / drops            | members | free
==> step 4: listVerseRooms returned rooms with embedded channels[]  ✓
==> step 5: insert message bound to channel_id (free + announcements) ✓
==> DONE: mint loop succeeded end-to-end
```

Full transcript: [`channel_hub_mint_acceptance.md`](../qa/channel_hub_mint_acceptance.md).

What this proves end-to-end:

1. The compiler emits `manifest.recipe.starterStructure` with the correct rooms, channels, and per-channel restrictions.
2. The verse-create seed loop persists every starter channel into `verse_chat_channels` with the correct `write_policy` and `posting_mode`.
3. `listVerseRooms` (the FE entry point used by `channelListBlock`, `channelStageBlock`, `chatroomRailBlock`) returns rooms with the embedded `channels[]` array.
4. Messages can be inserted with `channel_id` linked, and the `ON DELETE SET NULL` FK is honoured (verified separately).

---

## 4. Predefined safety (still intact)

- `manifest.recipe` is `null` whenever `builder_config.recipe` is not set. The reducer's `ENTER_CHAT_ROOM` branch guards on `verseManifest?.recipe?.key === 'channel_hub'`, so the legacy `regionOverride` flow is unchanged for every other verse.
- All channel CSS is scoped under `[data-region-policy="four_region_chat"]`. Predefined verses never match.
- The new `verse_chat_channels` table is only written by the recipe-aware seed loop. Predefined verses skip the entire path.
- `channel_id` on `verse_chat_messages` is nullable; legacy room-only and `(verse_type, channel_key)` writes continue to function with `channel_id = NULL`.
- API enforcement only activates when `channel_id` (or a `room_id` that resolves to a channel) is supplied. Legacy callers route through the unchanged code paths.

---

## 5. What is still missing / deferred

| Item                                                                  | Owner          | Notes |
|-----------------------------------------------------------------------|----------------|-------|
| Playwright interactive QA + before/after screenshots                  | next pass      | Env not wired on this branch. The before/after directories are empty. |
| Per-channel unread counts + read-state cursor                         | follow-up      | `chat.unread` policy is declared but not yet computed server-side. |
| Owner-facing channel CRUD in the verse settings surface               | follow-up      | RLS already restricts mutations to the verse owner; UI not built. |
| Mod-role enforcement for `write_policy = 'mod'`                       | partial        | Policy enforced when the requester is mod via `verse_sub_accounts.membership.role`. Owner setup of mods is in the existing flow. |
| Suggestion surface for `manifest.recipe.starterStructure.suggestedChannels` | follow-up | Compiler emits these; no FE block consumes them yet. |
| Tablet channel-tab surface (≤1024px)                                  | carried fwd    | Channel column collapses today; design calls for a tabbed substitute. |

---

## 6. Push / live-deploy posture

The migration is **already applied** to the live Supabase project. The
remaining work to see the recipe live in Rora is:

1. Commit the v2 changes on `phase11ux/chat-community`.
2. `git push origin phase11ux/chat-community`.
3. Open a PR to `main` (CI runs lint + frontend build + backend syntax check via `.github/workflows/rora-baseline.yml`).
4. Merge → whatever process auto-deploys main (Railway is referenced in `backend-logic/.env`).

Step-by-step deploy + verify procedure: [`channel_hub_deploy_runbook.md`](../runbooks/channel_hub_deploy_runbook.md).

---

## 7. File map for the v2 pass

**Backend / DB**

- `supabase/migrations/20260508000063_verse_chat_channels.sql`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/schemas/verseChatSendSchema.js`

**Frontend**

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `rora-frontend/src/blocks/features/channelStageBlock.jsx`
- `rora-frontend/src/blocks/features/channelListBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`

**Docs (this pass)**

- `docs/self-verse-design/chat-community/recipes/channel_hub/reports/channel_hub_v2_consolidated_report.md` (this file)
- `docs/self-verse-design/chat-community/recipes/channel_hub/implementation/channel_hub_implementation_report_v2.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/references/channel_hub_db_contract.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/references/channel_hub_api_contract.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/runbooks/channel_hub_deploy_runbook.md`
- `docs/self-verse-design/chat-community/recipes/channel_hub/qa/channel_hub_mint_acceptance.md`
