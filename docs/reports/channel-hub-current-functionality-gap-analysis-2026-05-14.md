# Channel Hub Current Functionality And Gap Analysis

Date: 2026-05-14  
Scope: Channel Hub / Room Network recipe only. This report reads the monorepo and live database. It does not modify Rora application code.

## Executive Verdict

The current Channel Hub is not functioning as the intended Discord-inspired chatroom Verse yet.

It has a serious amount of scaffolding: compiler recipe metadata, starter rooms/channels, a `verse_chat_channels` live table, channel CRUD endpoints, route-state channel selection, frontend rails, member rail, drawer, suggested-channel rows, owner setup rows, and backend policy checks when a real `channel_id` is supplied.

But the current runtime path breaks the main product contract: live room responses drop the embedded `channels[]`, so the frontend mostly renders manifest-baked starter channel rows without live channel IDs. Once that happens, message fetch/send collapses back to room-level chat, not channel-scoped chat. The UI can look like channels exist while the backend stores and reads messages as room-only.

Live database evidence confirms the break: there are 8 `verse_chat_channels` rows, but 0 messages with `channel_id IS NOT NULL`, while 25 messages are room-only with `room_id IS NOT NULL`. The read-marker and setup-task tables also exist but contain 0 rows.

So the implementation is best described as:

- **Structural shell:** mostly present.
- **Live channel routing:** broken in normal runtime.
- **Discord-like product logic:** incomplete.
- **Owner controls and chatroom management:** mostly generic or unhandled.
- **Tests:** heavily mocked, and they inject the channel data that the real API currently strips.

## Intended Product Model

Based on `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` and the recipe docs, the intended model is:

`Verse -> chatrooms -> channels -> messages`

The whole Verse should feel like a chatroom/chat Verse. Chatrooms are not separate mini-verses; they are containers inside the same Verse. Channels are streams inside those chatrooms. The user should land in a furnished chat environment, not in a generic Rora shell with chat widgets bolted on.

The core expectations are:

- A Verse can have one or many chatrooms.
- Each chatroom can have one or many channels.
- Messages are scoped by `(verseId, chatroomId, channelId)`.
- Active room and active channel are always unambiguous.
- Writable channels have a visible composer.
- Restricted channels show a reason and a useful next action.
- Owner controls are reachable and consistent.
- Invite/member surfaces are first-class.
- Mobile and tablet navigation keep rooms/channels reachable.
- Suggestions, starter structure, setup checklist, support state, unread/read state, and restrictions are not cosmetic; they should connect to live behavior.

The current code only partially satisfies this.

## What Currently Exists

### Recipe Compiler

The compiler defines Channel Hub as a recipe overlay under `chat_community`, not as a top-level Rora system. The recipe is labeled `Room Network (Channel Hub)` and has a default starter of `topic_network`.

Evidence:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:175` defines `channel_hub`.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:179` defines the `four_region_chat` shell.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:181` through `186` define topbar, room rail, channel list, conversation, and member list regions.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:226` through `259` define the default `topic_network` starter with Welcome, Community, Media, 7 starter channels, and 2 suggestions.

This part is directionally correct. The recipe is a configurable chat-community recipe, not a central Rora platform layer.

### Creation-Time Seeding

When a self-verse is created, `createVerseInstance` walks `manifest.recipe.starterStructure.chatrooms`, creates rooms, and inserts starter channels into `verse_chat_channels`.

Evidence:

- `backend-logic/verseArch/verseService.js:12640` through `12688` walks starter chatrooms and inserts `verse_chat_channels`.

Live database confirms this did happen for some verses:

- `verse_chat_channels`: 8 rows.
- Sample live rows include:
  - Verse 147, room Main, channel `general`.
  - Verse 148, room Welcome, channels `start-here`, `announcements`, `rules`.
  - Verse 148, room Community, channels `general`, `introductions`, `questions`.
  - Verse 148, room Media, channel `drops`.

### Backend Channel Tables And Endpoints

The live database has:

- `verse_chat_channels`
- `verse_chat_channel_reads`
- `verse_setup_tasks`
- `verse_chat_messages.channel_id`
- `verse_chat_channels.slow_mode_seconds`
- `verse_chat_channels.pinned_message_ids`

Backend routes exist for:

- `POST /verses/:id/rooms/:roomId/channels`
- `POST /verses/:id/rooms/:roomId/channels/accept-suggested`
- `PATCH /verses/:id/channels/:channelId`
- `POST /verses/:id/channels/:channelId/read`
- `POST /verses/:id/setupTasks/:taskKey/done`

Evidence:

- `backend-logic/verseArch/verseController.js:70` through `74`.
- Handler implementations live around `backend-logic/verseArch/verseService.js:13907` through `14134`.

### Backend Policy Enforcement When `channel_id` Is Present

There is real policy logic when the request includes a valid `channel_id`:

- Read policy is checked before fetching channel messages.
- Write policy is checked before sending.
- `posting_mode = announcements` folds to owner-only.

Evidence:

- `backend-logic/verseArch/verseService.js:7266` through `7272` implements role-policy checks.
- `backend-logic/verseArch/verseService.js:7281` through `7292` checks write access.
- `backend-logic/verseArch/verseService.js:7333` through `7366` checks read access and fetches by room/channel.
- `backend-logic/verseArch/verseService.js:7590` through `7622` checks write access on send.

This logic is useful, but it is only reached when the frontend has a real `channel_id`. In normal runtime, that is currently where things fall apart.

### Frontend Shell

The frontend has recipe-specific blocks:

- `verseStripBlock.jsx`
- `chatroomRailBlock.jsx`
- `channelListBlock.jsx`
- `channelStageBlock.jsx`
- `chatBlock.jsx`
- `memberListBlock.jsx`
- `restrictedComposerBlock.jsx`
- `suggestedChannelsBlock.jsx`
- `ownerSetupBlock.jsx`
- `verseDrawerBlock.jsx`

The shell can render a convincing five-region chat UI. It has visual affordances for rooms, channels, members, invites, owner access, restrictions, suggestions, empty states, and mobile drawer behavior.

The problem is that many of those affordances are either not wired to live data or emit intents with no handler.

## Major Runtime Break: Channels Are Dropped Before The Frontend Gets Them

The model layer correctly tries to embed channels under rooms.

Evidence:

- `backend-logic/verseArch/verseModel.js:3230` through `3244` fetches `verse_chat_channels` and assigns `room.channels`.

But two response paths strip those channels:

1. Verse entry maps rooms into a reduced shape and omits `channels`.

Evidence:

- `backend-logic/verseArch/verseService.js:5506` calls `verseModel.listVerseRooms`.
- `backend-logic/verseArch/verseService.js:5510` through `5518` maps each room to `{ id, verse_id, name, topic, is_private, sort_index, status }`, dropping `channels`.

2. `GET /verses/:id/rooms` uses `_serializeRoom`, which also omits `channels`.

Evidence:

- `backend-logic/verseArch/verseService.js:13514` through `13526` serializes a room without `channels`.
- `backend-logic/verseArch/verseService.js:13569` through `13570` returns `rooms.map(_serializeRoom)`.

Result:

- The frontend's `verseRooms` state receives live rooms without `channels[]`.
- `ChannelListBlock` sees the live active room has no channels, then falls back to compiler-baked starter channels from manifest props.
- Those fallback channels do not have live `id` values.
- Selecting a channel sets `activeChannelId` to `null`.
- `ChatBlock` sends/fetches with `channel_id` missing.

Evidence in frontend:

- `rora-frontend/src/blocks/features/channelListBlock.jsx:51` through `56` falls back to `data.channels` when live `activeRoom.channels` is unavailable.
- `rora-frontend/src/blocks/features/channelListBlock.jsx:71` through `73` emits `channelId: null` when the fallback channel has no `id`.
- `rora-frontend/src/blocks/features/channelStageBlock.jsx:26` through `28` passes `channel_id` from route state, which is null in this path.
- `rora-frontend/src/blocks/features/chatBlock.jsx:382` through `388` only includes `channel_id` when `channelId` is present.

This is the most important break in the current Channel Hub.

## Message Routing Currently Collapses To Room-Level Chat

When `channel_id` is missing and `room_id` is present, the backend uses the explicit room fast path and returns all messages for the room.

Evidence:

- `backend-logic/verseArch/verseService.js:7333` enters the room fast path.
- `backend-logic/verseArch/verseService.js:7361` through `7364` fetches with `channelId: null` if no valid `channel_id` was supplied.

The frontend also has a second issue: even when `channelKey` is supplied by the channel stage, `ChatBlock` prefers the room name over the requested channel key.

Evidence:

- `rora-frontend/src/blocks/features/chatBlock.jsx:154` reads `requestedChannelKey`.
- `rora-frontend/src/blocks/features/chatBlock.jsx:176` sets `channelKey = room?.name || requestedChannelKey || "global"`.

So if a room is resolved, the logical channel key such as `welcome:announcements` can be replaced by `Welcome`. That makes the legacy routing less channel-like too.

Live database evidence:

- `verse_chat_channels`: 8 rows.
- `verse_chat_messages where channel_id is not null`: 0 rows.
- `verse_chat_messages where channel_id is null and room_id is not null`: 25 rows.

This means the current live data is room-chat data, not channel-chat data.

## Why The Tests Did Not Catch This

The visual test explicitly states that API traffic is mocked.

Evidence:

- `rora-frontend/tests/visual/channel-hub.spec.ts:11` through `14`.

The mock `/verses/enter` response returns `VERSE_FIXTURE`, and that fixture contains `rooms[].channels[]` with IDs. The real `/verses/enter` response currently drops those channels.

Because the fixture injects the exact shape that production does not return, the tests can prove the UI works when ideal data exists, but they do not prove the real API path works.

This explains the mismatch between the QA reports that claim Channel Hub is green and the current runtime evidence.

## Missing Or Weak System Logic

### 1. Live Channels Are Not First-Class At Runtime

The database and model know about channels, but the serialized API payload does not expose them to the actual frontend runtime. This makes the channel rail partly decorative.

Impact:

- Active channel is not truly backed by live IDs.
- Channel switching may change the header but not the message scope.
- Announcement/rules/general streams are not separated.
- Backend channel read/write gates are bypassed unless the UI somehow has a `channel_id`.

Severity: P0.

### 2. Channel-Scoped Messaging Is Not Working In Live Data

The intended model is `(verseId, chatroomId, channelId)`. Live data shows messages are not using `channel_id`.

Impact:

- Channels in the same room leak into each other.
- Welcome `start-here`, `announcements`, and `rules` are not actually separate message streams.
- Read markers, unread counts, and pins cannot work correctly because they need channel scope.

Severity: P0.

### 3. The Invite Surface Is Visible But Not Wired

`VerseStripBlock` and `MemberListBlock` emit `OPEN_INVITE_SHEET`.

Evidence:

- `rora-frontend/src/blocks/features/verseStripBlock.jsx:55` through `60`.
- `rora-frontend/src/blocks/features/memberListBlock.jsx:148`.

But `verseNav.jsx` has no handler for `OPEN_INVITE_SHEET`.

Impact:

- The top-level "Invite" action appears to satisfy the spec visually but does not open an invite flow.
- The member rail invite tile is also not useful.

Severity: P0/P1 depending on launch bar. For the intended product, it is P0 because invite is part of the core chatroom Verse loop.

### 4. Owner Chatroom/Channel Controls Are Mostly Intent-Only

Frontend blocks emit:

- `OPEN_CHATROOM_CREATE_SHEET`
- `OPEN_CHANNEL_CREATE_SHEET`
- `OPEN_ROOM_EDIT_SHEET`
- `CREATE_CHANNEL_FROM_SUGGESTED`
- `DISMISS_SUGGESTED_CHANNEL`
- `REQUEST_CHANNEL_ACCESS`
- `COMPLETE_SETUP_TASK`
- `FOCUS_COMPOSER`
- `JUMP_TO_CHANNEL`

Search evidence shows these intents are emitted by blocks, but `verseNav.jsx` only handles `TOGGLE_VERSE_DRAWER`, `OPEN_VERSE_ADMIN`, `ENTER_CHAT_ROOM`, `SELECT_CHANNEL`, and settings-related intents for this area. The missing intent handlers mean many buttons are present but not productive.

Impact:

- `+ new chatroom` does not open a native Channel Hub room creation flow.
- `+ new channel` does not open a native Channel Hub channel creation flow.
- Suggested channels look actionable but do not create channels through the API.
- Restricted composer actions do not request access or jump reliably.
- Empty-state buttons do not focus composer or navigate channels.
- Owner setup task completion is mostly local UI intent unless explicitly handled elsewhere.

Severity: P0 for create/invite/suggested; P1 for focus/jump polish.

### 5. The Owner Menu Goes To Generic Settings, Not A Channel Hub Control Model

The topbar owner button emits `OPEN_VERSE_SETTINGS`, not a Channel Hub owner action sheet.

Evidence:

- `rora-frontend/src/blocks/features/verseStripBlock.jsx:63` through `69`.

There is a generic `verseOwnerPanelBlock.jsx` with room management, and that is valuable. But the Channel Hub product needs chat-native controls close to the room/channel context:

- create room
- rename/archive room
- create channel
- edit channel topic/kind/restrictions
- private room membership
- suggested channel accept/dismiss
- pinned/rules actions
- slow mode
- read-only/announcement toggles

Right now the shell gestures at those actions, but the actual control model is generic, incomplete, or absent.

Severity: P1, with some P0 pieces because the recipe cannot be shaped by the owner from the visible channel hub surface.

### 6. Permission Logic Is Too Narrow For The Spec

The spec says read/write policies should support at least:

- `everyone`
- `members`
- `mod`
- `owner`

and posting mode should support:

- `free`
- `announcements`
- `slow`

Live database constraints currently allow only:

- `read_policy`: `members`, `mod`, `owner`
- `write_policy`: `members`, `mod`, `owner`
- `posting_mode`: `free`, `announcements`

The live table has `slow_mode_seconds`, but `posting_mode = slow` is not allowed by the live constraint.

Impact:

- No true guest/everyone public channel semantics.
- No true slow mode posting semantics.
- Slow mode field exists but cannot be selected as `posting_mode`.
- Permissions are role-only and not channel-membership or room-steward aware.

Severity: P1, but P0 if guest-readable rooms/channels are required for the launch design.

### 7. Client-Side Restricted Composer Logic Does Not Match Backend Policies

The client decides whether the composer is available using only announcement mode:

Evidence:

- `rora-frontend/src/blocks/features/chatBlock.jsx:113` through `116` sets `canPost = !isAnnouncementMode || isOwner`.
- `rora-frontend/src/blocks/features/channelStageBlock.jsx:38` through `44` only turns the channel into announcement mode when `postingMode === announcements` or `writePolicy === owner`.

This means a `write_policy = mod` channel can still show a writable composer to a normal member. The backend may reject the send if a `channel_id` is supplied, but with the current channel ID break it may not even reach the channel policy check.

Impact:

- UI lies about writability.
- Restricted-state contract is only reliable for owner-only announcement channels.
- Mod-only and future slow-mode channels are not accurately represented.

Severity: P0/P1.

### 8. Suggested Channels Are Not Actually Per-Room

The starter structure has a top-level `suggestedChannels` list, not suggestions attached to specific chatrooms. The channel list receives the same `data.suggestedChannels` regardless of active room.

Evidence:

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs:256` through `259` defines suggestions at the starter level.
- `rora-frontend/src/blocks/features/channelListBlock.jsx:58` through `60` reads the list directly from props.

Impact:

- Suggestions are not context-aware.
- Suggested `planning` or `feedback` can appear under the wrong room.
- Accepting a suggestion, if wired, would need to infer the active live room. That inference currently depends on live room/channel state that is already broken.

Severity: P1.

### 9. Mobile Drawer Uses Static Manifest Items, Not Live Channel IDs

The drawer is visually wired and can show rooms/channels from compiler drawer items, but its channel selection payload contains slug/name/policy fields, not live channel IDs.

Evidence:

- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx:123` through `138` selects a channel from drawer payload without `channelId`.

Impact:

- Mobile can navigate visually but still cannot route to channel-scoped messages.
- The drawer may drift from live owner-created rooms/channels because it scans static route feature config rather than live `verseRooms`.

Severity: P0 for mobile channel routing; P1 for live drift.

### 10. Read Markers And Unread Counts Are Not Productized

Live database has `verse_chat_channel_reads`, and the backend has a `markVerseChannelReadHandler`, but live count is 0. There is no visible per-channel unread system in the Channel Hub rail.

Impact:

- The recipe metadata declares `chatUnread` with per-channel behavior, but the product does not show a mature unread model.
- No per-room unread rollup.
- No per-channel last-read cursor driving UI badges.
- No muted room/channel behavior in the frontend.

Severity: P1.

### 11. Setup Tasks Exist But Are Not A Real Server-Backed Flow Yet

Live `verse_setup_tasks` exists, but live count is 0. `OwnerSetupBlock` falls back to localStorage and emits `COMPLETE_SETUP_TASK`.

Impact:

- Setup state is not reliably cross-device.
- The checklist can disappear locally without representing real Verse configuration progress.
- The setup tasks are not tied to actual completion of invite/channel/rules operations.

Severity: P1.

### 12. Pinned Rules Are Mostly Design Language, Not System Logic

The live `verse_chat_channels` table has `pinned_message_ids`, but the model select columns omit it and the UI does not expose a real pinned/rules panel.

Evidence:

- `backend-logic/verseArch/verseModel.js:3305` selects `id, room_id, verse_id, slug, name, kind, topic, write_policy, read_policy, posting_mode, sort_index, status, created_by, created_at, updated_at`, omitting `pinned_message_ids` and `slow_mode_seconds`.

Impact:

- Rules channel copy says to pin rules, but no system supports it end to end.
- Empty-state actions such as "See pinned" and "Read the rules" are mostly placeholder intents.

Severity: P1.

### 13. Member Rail Is Not A True Live Member/Presence Model

`MemberListBlock` tries to read `rawPayload.verse.presenceMembers` or `rawPayload.verse.members`, then injects the current user. The inspected verse entry response does not appear to populate a full live member roster or presence roster for Channel Hub.

Impact:

- The member rail can show "You" or "Owner" but is not a complete Discord-style member list.
- Mods/online/offline groups are mostly aspirational unless another payload fills them.
- Invite is visible but unhandled.

Severity: P1.

### 14. The Whole-Verse Chatroom Experience Is Not Fully Enforced

The `chat_community` archetype defaults to `messages`, and Channel Hub suppresses the global navbar inside `four_region_chat`. That helps.

But the Verse still has generic Rora routes such as feed/profile/settings, and the owner menu goes to generic settings. That is not necessarily wrong, but if the product goal is "the whole Verse is a chatroom Verse," then the current experience still feels like a generic self-verse with a chat recipe on the Messages surface.

Needed decisions:

- Should `/feed` exist for Channel Hub at all?
- Should `/messages` be the canonical landing route and all other routes be secondary?
- Should Channel Hub settings be embedded into chat-native room/channel controls instead of generic Verse settings?
- Should a new visitor enter a room/channel immediately with no generic landing ambiguity?

Severity: product architecture decision, but likely P1.

## What Is Not Missing

These pieces do exist and should be preserved:

- Recipe identity and starter selection.
- Starter structures with rooms/channels.
- First-class `verse_chat_channels` live table.
- Live channel rows seeded for at least one topic-network verse.
- Backend channel read/write checks when `channel_id` is present.
- Backend channel create/patch/suggested/read/setup endpoints.
- Five-region shell.
- Route-state channel selection.
- Channel list, room rail, member rail, drawer, restricted composer, empty state, suggested channel, and owner setup components.
- Direct SQL live DB additions for read/setup/pinned/slow support fields.

The issue is not that nothing was built. The issue is that the live runtime contract between these pieces is broken or incomplete.

## Recommended Development Order

### P0. Make Live Channels Reach The Frontend

Fix the API serialization gap:

- Include `channels` in verse entry rooms.
- Include `channels` in `_serializeRoom`.
- Include live channel fields needed by UI and policy: `id`, `room_id`, `verse_id`, `slug`, `name`, `kind`, `topic`, `write_policy`, `read_policy`, `posting_mode`, `sort_index`, `status`, `slow_mode_seconds`, `pinned_message_ids`.

Acceptance:

- `/verses/enter/:id` returns `verse.rooms[].channels[]`.
- `GET /verses/:id/rooms` returns `rooms[].channels[]`.
- Frontend auto-bootstrap sets a non-null `activeChannelId`.
- First chat fetch includes `channel_id`.

### P0. Restore Channel-Scoped Message Routing

Fix frontend routing so the active channel always provides:

- `room_id`
- `channel_id`
- stable channel key only as fallback

Also fix `ChatBlock` so `requestedChannelKey` is not overwritten by `room.name`.

Acceptance:

- Sending in Welcome `announcements` creates a message with that channel ID.
- Sending in Community `general` creates a different channel ID.
- Fetching one channel does not return messages from sibling channels.
- Live DB begins accumulating non-null `verse_chat_messages.channel_id`.

### P0. Replace Mock-Only Confidence With Live API Contract Tests

Keep visual mocks, but add a live or integration test that uses the real handlers:

- create Channel Hub verse
- list rooms
- verify channels returned
- select channel
- send message
- verify `channel_id` persisted
- verify sibling channel fetch does not leak
- verify announcement write denied for non-owner

The current visual spec is still useful, but it does not test the broken real serialization path.

### P0. Wire Core User Actions

Implement handlers for:

- `OPEN_INVITE_SHEET`
- `OPEN_CHATROOM_CREATE_SHEET`
- `OPEN_CHANNEL_CREATE_SHEET`
- `OPEN_ROOM_EDIT_SHEET`
- `CREATE_CHANNEL_FROM_SUGGESTED`
- `REQUEST_CHANNEL_ACCESS`
- `JUMP_TO_CHANNEL`
- `FOCUS_COMPOSER`
- `COMPLETE_SETUP_TASK`

These do not all need full modal complexity immediately, but visible buttons must not be dead.

### P1. Align Permissions With The Spec

Decide whether the floor policy is truly:

- `everyone`, `members`, `mod`, `owner`
- `free`, `announcements`, `slow`

If yes:

- Update live DB constraints.
- Update backend policy checks.
- Update frontend composer gating.
- Update channel edit/create controls.

Do not expose `slow_mode_seconds` in the DB while `posting_mode = slow` is impossible.

### P1. Make Suggested Channels Room-Aware

Suggestions should either belong to a specific room or be explicitly global. A good shape:

```json
{
  "chatroomSlug": "community",
  "slug": "feedback",
  "kind": "text",
  "reason": "Give the owner signal."
}
```

Acceptance:

- Suggestions appear in the intended room only.
- Accept creates a live `verse_chat_channels` row under the active room.
- Dismiss persists or intentionally remains local with clear behavior.

### P1. Productize Members, Invite, Presence, And Read State

Channel Hub needs:

- real member roster
- owner/mod/member grouping
- invite sheet backed by existing invite routes
- per-channel read markers
- unread counts on channel rows
- room-level unread rollup on room rail
- mute state if the recipe declares it

### P1. Productize Pinned Rules

Use `pinned_message_ids` or a better pin table consistently:

- select pinned metadata in model
- expose pins in API payload
- show pinned/rules panel
- wire "Read rules" and "See pinned"
- allow owner/mod pin/unpin if intended

### P1. Decide The "Whole Verse Is Chat" Boundary

Channel Hub should not be inflated into a major Rora system in documentation or vault diagrams. It is one recipe under chat-community. But inside a Channel Hub Verse, the user experience should be chat-first.

Recommended stance:

- In global Rora architecture docs: treat Channel Hub as a recipe, not a major system.
- In Channel Hub runtime: make Messages/Room Network the first-class landing surface.
- Keep generic settings/admin surfaces available, but make room/channel controls native to the chat shell.

## Final Assessment

The current Channel Hub does not yet truly capture the intended Rora chatroom Verse.

It captures the shape of the product in the compiler and UI, but not the live behavior. The most damaging issue is the serializer gap that removes live channel IDs from rooms. That single break causes a cascade: channel rows become manifest placeholders, channel selection lacks IDs, message routing falls back to room-level chat, backend channel policies do not reliably apply, unread/read/pins cannot work, and tests pass only because they mock the missing shape.

The next development pass should not focus on more polish first. It should restore the core runtime contract:

`live rooms include live channels -> active channel has id -> fetch/send include channel_id -> messages are isolated per channel -> owner/member actions are wired`.

After that, the recipe can mature into the intended Discord-inspired chatroom Verse with real invites, creation controls, permissions, read state, pins, setup, and member presence.
