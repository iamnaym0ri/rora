# Channel Hub Chat Message Persistence Fix

Date: 2026-05-22

## User-Visible Bug

The reported behavior was:

- user writes a message in a Channel Hub channel
- the message appears locally
- user leaves and returns to the channel
- the message is gone

## Root Cause

The Channel Hub chat recipe uses first-class live channel rows in `verse_chat_channels`.

Correct persisted message identity should include:

- `room_id`
- `channel_id`
- `channel_key`
- `verse_type`

The frontend normally sends `channel_id`, but there are realistic windows where `activeChannelId` can be missing:

- live rooms/channels have not hydrated yet
- the UI is temporarily rendering manifest starter fallback rows
- route state has room/channel slug but not the numeric channel id

When `channel_id` was missing, `sendChatMessage` still wrote a message because `room_id` was present. That row was persisted as a room-level chat message with `channel_id = null`.

Immediately after send, the UI could still show the optimistic message or a room-level fetch. After leaving and returning, Channel Hub reloads by the real `channel_id`, so the room-level row no longer appears. This creates the exact "message disappears" symptom.

## Fix

Updated `backend-logic/verseArch/verseService.js`.

Added `channelSlugFromChannelKey()` and changed both chat send/fetch paths:

- `sendChatMessage`
  - if `channel_id` is missing but `room_id + channelKey` are present, derive the channel slug from `channelKey`
  - resolve the live channel through `verseModel.getVerseChannelByRoomAndSlug`
  - persist the message with the resolved `channel_id`
  - enforce channel write policy against the resolved channel

- `getChatMessages`
  - if `channel_id` is missing but `room_id + channelKey` are present, resolve the live channel id
  - fetch by the resolved channel id instead of falling back to broad room-level routing

This keeps Channel Hub routing stable even when the frontend has a slug before it has the live numeric channel id.

## Verification

Commands run:

```txt
node --check backend-logic/verseArch/verseService.js
node backend-logic/tests/channelHubRuntimeContract.mjs
node backend-logic/tests/channelHubPhase3Contracts.mjs
node backend-logic/tests/builderCompilePreviewContract.mjs
```

Results:

```txt
Channel Hub runtime contract — 7/7 passed
Channel Hub Phase 3 design/mode/variant contract — 51/51 passed
Builder Compile Preview contract — 56/56 passed
```

Read-only production probe also found existing room-level messages with `channel_id = null`, confirming this failure class exists in the database. The sampled rows were old predefined Aesthetic chat rows, not recent Channel Hub rows, but the same null-channel write pattern is exactly what would make Channel Hub messages vanish after reload.

## Remaining Architecture Work

This is a localized routing fix. It does not replace the broader recipe persistence work described in:

- `docs/reports/verse-recipe-instance-persistence-architecture-brief-2026-05-22.md`

The longer-term backend pass should still add durable recipe instance tracking and, ideally, stamp messages with `recipe_instance_id` once that model exists.
