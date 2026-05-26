# Mobile Messages UI Tweaks - 2026-05-26

## Scope

Targeted frontend-only mobile Messages polish.

No backend, API, Supabase, recipe, payload, runtime, MainContext, desktop, or tablet behavior changes were intentionally made.

## Fixed

- Increased phone DM thread row radius and slightly softened the row surface.
- Hid the Main mobile bottom dock while a phone DM/Look Into thread is open, leaving the conversation and chat composer as the active bottom UI.
- Reduced active-thread composer bottom padding now that the dock is hidden.
- Polished phone active chat rows toward a Discord/Instagram blend:
  - tighter rows
  - smaller avatars in the chat stream
  - self messages align to the right
  - text messages get subtle rounded bubbles
  - media aligns with message ownership
- Improved DM thread previews:
  - image/attachment-only messages render as `sent a pic`
  - non-image attachments render as `sent a file`
  - unread counts render as `1 new message`, `N new messages`, or `5+ new messages`
- Preserved existing message send, GIF, image/file attachment, reply, details sheet, realtime, and call contracts.

## Partially Fixed

- None.

## Deferred

- Real-device iPhone Safari / Android Chrome chat composer and keyboard testing remains deferred.
- No desktop/tablet snapshot refresh was performed.

## Audit Mismatches / Existing Issues

- None found in the touched Messages files.

## Verification

- `git diff --check -- rora-frontend/src/main/messages/components/ThreadList.jsx rora-frontend/src/main/messages/MessagesSection.jsx rora-frontend/src/main/main.css rora-frontend/tests/visual/mobile-messages-phase3.spec.ts` - passed.
- `npx eslint src/main/messages/components/ThreadList.jsx src/main/messages/MessagesSection.jsx` - passed.
- `npx playwright test tests/visual/mobile-messages-phase3.spec.ts` - 7 passed.
- `npx playwright test tests/visual/mobile-logic-parity-main.spec.ts -g "shell topbar exposes"` - 1 passed.
