# iPad Messages Global Chat Row + Composer Gap Fix Report

Date: 2026-03-21

## Scope

Targeted cleanup for the iPad Aesthetic Messages surface:

- remove the remaining visible avatar/fallback circle from the pinned `Global chat` thread row
- eliminate the extra space below the chat input bar in the opened chat views

No message routing, unread handling, thread ordering, or send behavior changed in this pass.

## Fixed

### 1. Global chat thread avatar shell removed

Updated `rora-frontend/src/verse.css` to hard-hide any lingering avatar shell on the pinned global-chat row:

- `.v-dmThread--global .v-dmThread-avatar`
- `.v-dmThread--global .v-dmThread-avatarFallback`

Also forced the global row layout to collapse the old avatar spacing:

- `.v-dmThread--global .v-dmThread-row { gap: 0; }`

This complements the existing JSX logic in `dmThreadBlock.jsx`, so even if stale layout styling was preserving the slot visually, the global row now renders text-only.

### 2. Bottom gap under the chat composer removed

Updated the shared chat composer rule in `rora-frontend/src/verse.css`:

- changed `.v-chat-compose` padding from `9px` to `9px 9px 0`

This removes the empty strip under the composer controls while keeping the existing top/side inset.

Also updated the tablet open-chat shell:

- `body.is-aesthetic-tablet-ui .aest-tablet-section--messages.is-detailOpen { padding-bottom: 0; }`

That removes the remaining outer bottom spacer under the open chat surface on iPad.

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
- visual runtime confirmation in the messages surface after the CSS-only cleanup

## Files Changed

- `rora-frontend/src/verse.css`
