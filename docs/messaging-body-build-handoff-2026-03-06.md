# Messaging Body Build Handoff Report (Frontend-First)

**Date:** 2026-03-06  
**Scope:** `rora-frontend` messaging body implementation for Main + Look Into + VC lifecycle UI wiring (polling-first, backend-tolerant).  
**Important:** This pass intentionally avoids deep backend/database/realtime security changes. It prepares seams for the deep agent.

## 1) Pre-Flight Findings (Mandatory Scan)

### Frontend files inspected

- `rora-frontend/src/main/sections/MessagesSection.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`

### Contract/route verification (read-only)

- Main controller includes:
  - `GET /rora/main/messages/threads`
  - `GET /rora/main/messages/threads/:threadId`
  - `POST /rora/main/messages/send`
  - `POST /rora/main/messages/threads/:threadId/read`
  - `GET /rora/main/messages/look-into`
  - `GET /rora/main/messages/look-into/thread`
  - `POST /rora/main/messages/look-into/send`
  - `POST /rora/main/messages/look-into/read`
  - `calls/create|join|token|end|leave|active`
- Verse controller includes:
  - `POST /verses/dm/read`
- `verseNav` already supports `surface=messaging&threadId=...` and `OPEN_DM_THREAD`.

### Noted contract risk

- Backend call service currently coercing thread IDs to `Number(...)` in several paths while verse threads can be UUID-like.  
Frontend now keeps thread IDs as strings for call APIs; deep agent must align backend behavior.

## 2) What Frontend Is Complete

## A) Architecture / body extraction

Created messaging module under:

- `rora-frontend/src/main/messages/`
  - `MessagesSection.jsx`
  - `components/`
    - `ThreadList.jsx`
    - `LookIntoRail.jsx`
    - `MessageView.jsx`
    - `MessageComposer.jsx`
    - `GifPickerModal.jsx`
    - `AttachmentPicker.jsx`
    - `CallBanner.jsx`
  - `hooks/`
    - `useMainDmThread.js`
    - `useLookIntoThread.js`
    - `usePollingLoop.js`
    - `useMessageScroll.js`
  - `lib/`
    - `messageNormalize.js`
    - `cursorUtils.js`
    - `realtimeAdapter.js`

Main section now points to module implementation:

- `rora-frontend/src/main/sections/MessagesSection.jsx` re-exports from `../messages/MessagesSection.jsx`

## B) UI/UX behavior delivered

- Left rail now includes tabs:
  - `DMs`
  - `Look Into`
- Center panel supports:
  - Main DM chat mode
  - Look Into chat mode
  - date separators
  - unread marker line
  - loader/empty/error states
- Composer supports:
  - text
  - emoji
  - GIF picker modal (Tenor)
  - attachments (image/video/file)
  - attachment upload progress UI
  - graceful attachment fallback notice
- Right panel converted to compact thread details:
  - conversation summary
  - call state
  - rail mode/context
- Theme alignment:
  - near-black surfaces
  - thin borders
  - minimal/no pastel bleed
  - no new gradient styling introduced in messaging additions

## C) Polling-first / realtime seam

- Polling baseline preserved/improved:
  - list refresh loop (visible/hidden cadence)
  - active-thread incremental poll loop
- New reusable polling hook:
  - `usePollingLoop.js`
- Realtime plug-in seam added:
  - `lib/realtimeAdapter.js`
  - `VITE_MAIN_MESSAGES_ENABLE_REALTIME=1` to enable
  - default behavior is polling-first
- Dev-time status banner:
  - shows realtime off/polling mode via `CallBanner`

## D) Look Into body behavior

- Left-rail Look Into list grouped by verse.
- Open thread in Main without entering verse.
- Read-mark on open/focus retained.
- Send message in Look Into still supports:
  - multipart attachments
  - GIF metadata
- Identity display remains subaccount-based in Look Into chat rendering.
- Enter Verse action retained and uses thread-aware navigation.

## E) Main DM behavior

- Thread list + thread open + pagination still wired.
- Send + optimistic updates retained.
- Read-marking retained.
- Group creation retained.
- Attachment fallback added:
  - if attachment send fails but text exists, retries text-only and surfaces warning.

## F) VC body wiring

- Start/Join call controls remain wired to lifecycle endpoints.
- Graceful provider banner normalized:
  - `Call created. Provider not configured.`
- Thread IDs are now sent as strings from frontend for call lifecycle requests.

## 3) Where Deep Agent Must Plug In “Life”

1. Realtime auth and safety
- Validate Supabase auth model for realtime.
- Confirm no data leakage under RLS policies.
- Confirm publication table setup (`main_messages`, `dm_messages`).
- If needed, replace frontend realtime adapter strategy with secure authenticated session strategy.

2. DB/RLS verification and fixes
- Execute full checklist in `docs/parkingLot.md`:
  - schema presence/type checks
  - RLS enablement and policy scope checks
  - member vs non-member runtime event leakage tests
  - unread/`last_read_at` correctness

3. Attachments parity backend
- Confirm backend persists main attachments in intended columns/shape.
- If not, migrate and normalize backend response contract.

4. VC provider integration
- Implement real token/provider lifecycle (LiveKit/Daily/etc.).
- Secure webhook signature verification + processing.
- Resolve thread ID type handling in backend call service for verse UUID threads.

5. Performance hardening
- Review Look Into summary query patterns for N+1 scaling.
- Validate pagination cursor consistency (`created_at|id` tie-break semantics).

## 4) Assumptions, Tolerance Handling, and Blockers

## Assumptions used in this pass

- Existing endpoint contracts are mostly stable enough for frontend wiring.
- Realtime may be unavailable or unsafe; UI must remain fully usable without it.
- DB correctness will be validated in deep phase, not this body phase.

## Tolerance handling added

- Main attachment send fallback to text-only with explicit user-facing note.
- Realtime toggled behind feature flag; no hard dependency for core chat usability.
- Call UI handles provider-not-configured without fake in-call media experience.

## Known blocker for deep phase

- Backend call service thread ID coercion risk for verse UUID threads requires backend correction/verification.

## 5) Files Changed (This Pass)

- `rora-frontend/src/main/sections/MessagesSection.jsx`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/messages/components/ThreadList.jsx`
- `rora-frontend/src/main/messages/components/LookIntoRail.jsx`
- `rora-frontend/src/main/messages/components/MessageView.jsx`
- `rora-frontend/src/main/messages/components/MessageComposer.jsx`
- `rora-frontend/src/main/messages/components/GifPickerModal.jsx`
- `rora-frontend/src/main/messages/components/AttachmentPicker.jsx`
- `rora-frontend/src/main/messages/components/CallBanner.jsx`
- `rora-frontend/src/main/messages/hooks/useMainDmThread.js`
- `rora-frontend/src/main/messages/hooks/useLookIntoThread.js`
- `rora-frontend/src/main/messages/hooks/usePollingLoop.js`
- `rora-frontend/src/main/messages/hooks/useMessageScroll.js`
- `rora-frontend/src/main/messages/lib/messageNormalize.js`
- `rora-frontend/src/main/messages/lib/cursorUtils.js`
- `rora-frontend/src/main/messages/lib/realtimeAdapter.js`
- `rora-frontend/src/main/main.css`

## 6) Validation Performed

- Targeted eslint on new messaging module:
  - `npx eslint src/main/messages src/main/sections/MessagesSection.jsx` -> pass
- Frontend production build:
  - `npm run build` -> pass
- Full repo lint still has pre-existing unrelated errors outside this module.

## 7) Manual QA Checklist

1. Open Main -> Messages.
2. Confirm left rail tab switch:
   - `DMs` list renders
   - `Look Into` grouped list renders
3. Open a DM thread:
   - message history renders
   - date separators show
   - unread marker appears on first open when unread exists
4. Send DM text message.
5. Send DM with attachment:
   - progress indicator updates
   - if backend rejects file, text-only fallback note appears
6. Open Look Into thread from left rail:
   - thread loads in center
   - sender display uses subaccount identity
7. Send Look Into message:
   - text only
   - text + file
   - GIF (if `VITE_TENOR_KEY` set)
8. Toggle GIF picker with no key:
   - disabled/empty fallback behavior
9. Use Enter Verse from Look Into thread and verify navigation includes `surface=messaging&threadId`.
10. Start/Join call from both DM mode and Look Into mode:
   - provider-not-configured banner appears cleanly
11. Keep thread open for polling:
   - new messages appear via polling even with realtime flag off.

