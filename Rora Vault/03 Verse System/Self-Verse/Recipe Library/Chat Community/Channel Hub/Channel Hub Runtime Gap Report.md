---
source: audit-derived
type: recipe
status: broken
related:
  - [[Channel Hub Overview]]
  - [[Channel Hub Current Runtime State]]
---

# Channel Hub Runtime Gap Report

## Current Truth

Structural shell: mostly present.
Live channel routing: broken.
Discord-like product logic: incomplete.
Owner controls / chatroom management: generic or unhandled.
Tests: too mocked to catch the live runtime break.

## Root Runtime Failure

```text
live rooms do not deliver live channels to frontend
→ frontend falls back to manifest-baked starter channel rows
→ fallback channels lack live IDs
→ activeChannelId becomes null
→ message fetch/send collapses to room-level chat
→ backend channel policies/read markers/pins cannot work correctly
```

## Live Evidence

- 8 `verse_chat_channels` rows exist.
- 0 messages have `channel_id IS NOT NULL`.
- 25 messages are room-only with `room_id IS NOT NULL`.
- read-marker and setup-task tables exist but contain 0 rows.

## Imported Current Analysis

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

Based on `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` and the recipe docs, the intended model is:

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

- The top-level "Invite" action appears to satisfy the 

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- none

### Depends On
- [[Channel Hub Current Runtime State]]

### Used By
- none

### Grounded By
- `/home/iamnaym0ri/projects/rora-archives/docs-reports-older-than-one-week-2026-06-24/docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md`
- [[database-schema]]

### Unlocks
- Prioritized P0 runtime repair.

### Risks / Gaps
- Channel-shaped UI can mislead agents into thinking channel routing works.
