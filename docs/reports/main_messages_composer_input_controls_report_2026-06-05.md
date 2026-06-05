# Main Messages Composer Input Controls Report - 2026-06-05

## Fixed

- Updated the Main messages composer input to keep long typed messages on one horizontal line by adding `wrap="off"` to the textarea and CSS rules for `overflow-x: auto`, `white-space: pre`, normal word breaking, and a non-wrapping composer row.
- Removed the in-app emoji button and emoji picker UI from the DM composer. Users can continue inserting emoji through their OS/mobile keyboard.
- Removed the now-unused emoji picker parent state, constant, reset path, callback, and props from `MessagesSection`.
- Replaced the GIF picker icon from the generic sticker icon to Lucide `ImagePlay`, while keeping the existing GIF picker behavior, button label, disabled logic, and modal flow unchanged.
- Removed stale `.main-emoji-picker` CSS because no renderer references it anymore.
- Follow-up: hid the composer textarea scrollbar chrome while preserving horizontal scrolling for long typed messages.
- Follow-up: removed the phone active-thread border layer from the voice/video call icon buttons and their inherited inline call container.

## Partially Fixed

- None.

## Deferred

- No backend or data-contract changes were needed for this UI-only request.
- The repository worktree contains many pre-existing unrelated local edits. This report only covers the composer-specific changes in:
  - `rora-frontend/src/main/messages/components/MessageComposer.jsx`
  - `rora-frontend/src/main/messages/MessagesSection.jsx`
  - `rora-frontend/src/main/main.css`

## Verification

- `rg -n "EMOJI_SET|emojiOpen|appendEmoji|setEmojiOpen|onToggleEmoji|onAppendEmoji|emojiSet|main-emoji-picker|Smile|Sticker" rora-frontend/src/main/messages rora-frontend/src/main/main.css`
  - No matches after cleanup.
- `npm --prefix rora-frontend run build`
  - Passed. Vite emitted the existing chunk-size warning only.
- `npm --prefix rora-frontend run test:visual -- mobile-messages-phase3.spec.ts`
  - Passed: 7/7 tests.
- Follow-up verification:
  - `git diff --check -- rora-frontend/src/main/main.css`
    - Passed.
  - `npm --prefix rora-frontend run build`
    - Passed. Vite emitted the existing chunk-size warning only.
  - `npm --prefix rora-frontend run test:visual -- mobile-messages-phase3.spec.ts`
    - Passed: 7/7 tests.
