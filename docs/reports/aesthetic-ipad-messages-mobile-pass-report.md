# Aesthetic iPad Messages Mobile-Flow Pass

Date: 2026-03-20

## Scope

This pass was limited to the iPad Aesthetic Verse Messages flow and its required DM/global-chat backend support. Desktop and laptop messaging layout behavior was left intact.

## Fixed

### iPad messages now uses a mobile-style two-state flow

- `rora-frontend/src/blocks/features/grunge/aestheticTabletMessagesBlock.jsx`
  - Replaced the previous split-view tablet messages surface with a single full-page state machine:
    - thread list when no DM or global room is open
    - DM conversation when `activeDmThreadId` is set
    - Global chat conversation when the resolved room key is active

- `rora-frontend/src/verseNav.jsx`
  - Reused existing intents for iPad routing:
    - `OPEN_PRIVATE_MESSAGES`
    - `OPEN_DM_THREAD`
    - `OPEN_CHAT_ROOM`
    - `LEAVE_DM_THREAD`
    - `LEAVE_CHAT_ROOM`
  - Returning from a DM/global chat now returns to the thread list instead of leaving the Messages section.

### Full-chat mode now hides tablet overlay controls

- `rora-frontend/src/verseNav.jsx`
  - When a full DM or full Global chat is open on iPad, the bottom section dock is hidden.
  - The floating tracker rail is also hidden during full-chat mode so the conversation view is clean.

### Thread list rebuilt for iPad without changing row structure

- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
  - Added iPad-only full-page thread list header:
    - left title `Messages`
    - right circular vertical-ellipsis button
    - search bar below the header
  - Search is local-only and filters only the viewer’s already-loaded active threads.
  - `Global chat` is injected as a permanent pinned first row.
  - Remaining rows sort by unread first, then latest activity descending.
  - Added selection mode flow for:
    - `Create group`
    - `Delete`
  - `Create group` selection only accepts 1:1 DM rows.
  - `Delete` selection accepts direct DMs and group rows.
  - Added group-title prompt modal before group creation.
  - Added unread preview dot and unread badge logic.
  - Thread-row timestamps now use `formatShortDate`.

### DM and global chat detail screens updated for iPad

- `rora-frontend/src/blocks/features/chatBlock.jsx`
  - Added back-button support for full-screen tablet DM/global chat views.
  - Direct DMs keep the simple title-only header plus back button.
  - Group chats add a header action menu.
  - Global chat uses the `Global chat` title with the same back behavior.
  - Message timestamps now use `formatShortDate` instead of raw second-level time strings.

### Group management added for group DMs

- `rora-frontend/src/blocks/features/chatBlock.jsx`
  - Group author actions:
    - add members
    - remove members
    - delete group
  - Participant action:
    - leave group
  - Add-members uses existing verse user search and excludes current members/self.
  - Remove-members uses current thread membership metadata.

- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/schemas/deleteDmThreadSchema.js`
- `backend-logic/verseArch/schemas/dmGroupMembersSchema.js`
- `backend-logic/verseArch/schemas/dmGroupLeaveSchema.js`
  - Added backend support for:
    - `POST /verses/dm/thread/delete`
    - `POST /verses/dm/group/members/add`
    - `POST /verses/dm/group/members/remove`
    - `POST /verses/dm/group/leave`

### Unread counts added for DM threads and Global chat summary

- `backend-logic/verseArch/verseModel.js`
  - Extended DM thread reads to include:
    - `unreadCount`
    - `createdBySubaccountId`
    - member metadata
    - normalized `other` / `others` / `members`

- `backend-logic/verseArch/verseService.js`
  - `GET /verses/dm/threads` now returns normalized thread metadata with unread counts.
  - `GET /verses/dm/messages` now includes `thread` metadata for the active conversation.
  - Added `GET /verses/chat/summary` for pinned Global chat row summary data.

- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
  - Global chat row now shows:
    - unread badge
    - unread preview indicator
    - latest message preview
    - latest activity timestamp

- `rora-frontend/src/blocks/features/chatBlock.jsx`
  - Opening an iPad DM marks it read using the existing DM read endpoint.
  - Opening Global chat sends presence heartbeat so the room read watermark advances.

### iPad messages-specific CSS was updated

- `rora-frontend/src/verse.css`
  - Removed the inherited split-view tablet grid behavior for the iPad Messages surface.
  - Added single-column/full-height tablet layout styling for:
    - thread list screen
    - full conversation screen
    - selection mode controls
    - unread badges/dots
    - create-group modal

## Partially Fixed

- Runtime/manual iPad interaction testing was not executed in-browser during this pass.
- The frontend build confirms the updated components compile, but gesture-level validation still needs a live tablet check.

## Deferred

- No desktop/laptop messages redesign work was included.
- No global-contact search was added to the thread-list search, by design.
- No unrelated verse/feed/profile/tablet redesign changes were included in this pass.

## Audit Mismatch

- None identified relative to the requested iPad Messages scope.

## Verification

Executed:

- `npm run build` in `rora-frontend`

Result:

- Build passed successfully on 2026-03-20.

Not executed:

- Manual authenticated iPad/tablet QA
- Backend integration tests
