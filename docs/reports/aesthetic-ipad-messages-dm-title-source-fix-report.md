# iPad Messages DM Title Source Fix Report

Date: 2026-03-21

## Scope

Fix the opened iPad Aesthetic DM header so it shows the other user’s display name instead of the fallback `Messages` label.

No message APIs, routing shape, unread behavior, or composer behavior changed in this pass.

## Fixed

### 1. Removed the fake `Messages` DM route fallback

Updated `rora-frontend/src/verseNav.jsx` so `OPEN_DM_THREAD` no longer seeds:

- `activeDmThreadLabel: "Messages"`

It now stores `null` when no explicit label was passed. This prevents the tablet route state from hardcoding `Messages` as the visible DM title.

### 2. Tablet messages wrapper no longer defaults DM title to `Messages`

Updated `rora-frontend/src/blocks/features/grunge/aestheticTabletMessagesBlock.jsx`:

- `activeTitle` now falls back to `null` instead of `Messages`

This allows the opened chat view to rely on the real DM thread metadata rather than a wrapper-level placeholder.

### 3. Direct-message header now resolves from thread metadata

Updated `rora-frontend/src/blocks/features/chatBlock.jsx` so the opened DM title resolves in this order:

- `thread.other.profiledata.name`
- `thread.other.profiledata.displayName`
- `thread.other.profiledata.username`
- equivalent fallback from `thread.others[0]` / `thread.members`
- `ui.title`
- `Messages`

For direct messages, this means the header now uses the actual other user’s display name as soon as the `/verses/dm/messages` thread payload is available.

Group DMs continue to use the thread title path.
Global chat continues to use the room title path.

## Partially Fixed

None in this pass.

## Deferred

None in this pass.

## Audit Mismatch

The visible `Messages` label in the screenshot was not primarily a typography or layout issue. The actual cause was the DM title source chain:

- `VerseNav` seeded `activeDmThreadLabel` with `"Messages"` when no label existed
- the iPad wrapper also defaulted `activeTitle` to `"Messages"`
- `ChatBlock` then used that placeholder as the DM header title when the backend thread title was empty for direct messages

This pass fixes that source chain directly.

## Verification

Concrete verification performed:

- ran `npm run build` in `rora-frontend`
- build completed successfully with no compile errors

Not performed in this pass:

- authenticated live iPad runtime QA
- Firefox runtime verification of the opened DM title after metadata resolution

## Files Changed

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/grunge/aestheticTabletMessagesBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
