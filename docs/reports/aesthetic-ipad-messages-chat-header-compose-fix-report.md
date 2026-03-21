# iPad Messages Chat Header + Compose Fix Report

Date: 2026-03-21

## Scope

Targeted fix for the opened iPad Aesthetic Messages chat view:

- move the thread back button from the left side of the header to the right-side action cluster for all opened chats
- ensure the header action icons render visibly
- replace the `Send` text button with a paper-airplane send icon
- tighten the opened-chat layout so the composer sits flush to the bottom instead of leaving the extra footer gap

No message send API behavior, thread routing logic, unread behavior, or thread-list ordering changed in this pass.

## Fixed

### 1. Back button moved to the right side for all opened chats

Updated `rora-frontend/src/blocks/features/chatBlock.jsx` so the opened-chat header no longer renders the back button in the left title cluster.

The back control now renders in the right-side action cluster for every opened thread:

- direct messages
- group messages
- Global chat

This removes the empty left circular control that was being mistaken for a stray avatar shell.

### 2. Header icon rendering hardened

Updated `rora-frontend/src/blocks/features/chatBlock.jsx` and `rora-frontend/src/verse.css` to wrap the header buttons in explicit icon spans:

- back button icon
- group menu vertical-ellipsis icon

Added explicit size/display rules in CSS so those icons render clearly inside the circular controls.

### 3. Send text replaced with paper-airplane icon

Updated `rora-frontend/src/blocks/features/chatBlock.jsx` to replace the `Send` text label with the existing `SendI` icon from `rora-frontend/src/assets/svg.jsx`.

Updated `rora-frontend/src/verse.css` to center the icon-only send button and size the glyph cleanly.

### 4. Opened-chat bottom gap reduced at the real detail-view layer

Updated `rora-frontend/src/verse.css` in the tablet messages detail path:

- `body.is-aesthetic-tablet-ui .aest-tablet-section--messages.is-detailOpen`
- `body.is-aesthetic-tablet-ui .aest-tablet-messages.is-detailOpen`
- `body.is-aesthetic-tablet-ui .aest-tablet-section--messages .v-chat`
- `body.is-aesthetic-tablet-ui .aest-tablet-section--messages .v-chat-list`
- `.v-chat-compose`

These changes make the opened chat view fill the available height through flex sizing instead of keeping the earlier fixed-height gap behavior, and keep the composer as a fixed bottom row inside that filled surface.

## Partially Fixed

None in this pass.

## Deferred

None in this pass.

## Audit Mismatch

The earlier “remove Global chat avatar” request did not address the real source of the left circular element in the screenshot. The visible circle in the opened chat header came from the left-positioned back-button shell, not from the pinned thread row. This pass fixes the actual rendered source.

## Verification

Concrete verification performed:

- ran `npm run build` in `rora-frontend`
- build completed successfully with no compile errors

Not performed in this pass:

- authenticated live iPad runtime QA
- Firefox runtime confirmation of the opened-chat header and footer alignment

## Files Changed

- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/src/verse.css`
