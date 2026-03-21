# iPad Messages Thread Polish Report

Date: 2026-03-21

## Scope

Targeted polish for the iPad Aesthetic Messages thread list only:

- restore the missing vertical ellipsis glyph inside the circular message-actions button
- remove the avatar/fallback circle from the pinned `Global chat` row
- apply `Playwrite IS, cursive` to thread display names, including `Global chat`

No thread routing, unread logic, search behavior, chat history behavior, or message APIs were changed in this pass.

## Fixed

### 1. Message-actions button glyph

Updated `rora-frontend/src/blocks/features/dmThreadBlock.jsx` to wrap the existing `EllipsisVertical` icon in an explicit icon span for the iPad message-actions button.

Updated `rora-frontend/src/verse.css` to add explicit icon sizing/display rules for that button so the vertical ellipsis renders visibly inside the circular control instead of appearing as an empty shell.

### 2. Global chat row avatar removal

Updated the iPad thread-row render path in `rora-frontend/src/blocks/features/dmThreadBlock.jsx` so the pinned `Global chat` row no longer renders the avatar/fallback circle. The row now starts with the text content only, as requested.

Added a lightweight no-avatar row class in `rora-frontend/src/verse.css` so spacing remains clean after removing the avatar slot from that row.

### 3. Thread-name typography

Updated `rora-frontend/src/verse.css` so `.v-dmThread-title` now uses `Playwrite IS, cursive`.

This applies to:

- direct message thread names
- group thread titles
- the pinned `Global chat` title

## Partially Fixed

None in this pass.

## Deferred

None in this pass.

## Audit Mismatch

None found for the requested scope.

## Verification

Concrete verification performed:

- ran `npm run build` in `rora-frontend`
- build completed successfully with no compile errors

Not performed in this pass:

- authenticated live iPad runtime QA
- visual runtime verification of the updated ellipsis button inside Firefox

## Files Changed

- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/verse.css`
