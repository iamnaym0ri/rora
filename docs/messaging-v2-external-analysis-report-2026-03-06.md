# Messaging V2 External Analysis Report
Date: March 6, 2026  
Project: Rora Main Messaging (Look Into, Realtime, VC Foundation)

## 1) Executive Summary
This pass focused on the Messaging V2 bottleneck in Main, specifically the Look Into cross-verse DM flow, plus supporting foundations (Realtime, VC wiring, deep-link handling, and composer expressiveness).  

Outcome:
- Look Into now opens and works as an in-Main conversation flow.
- Realtime subscriptions are wired with robust polling fallback.
- VC lifecycle buttons are wired to real backend call endpoints with graceful provider-not-configured handling.
- Verse deep-link query contract for messaging thread opening is implemented in `verseNav`.
- Build passes after changes.

## 2) Preflight Analysis Findings
Preflight was done before implementation to confirm actual backend/frontend contracts in code.

### Verified
- Main Look Into endpoints exist:
  - `GET /rora/main/messages/look-into`
  - `GET /rora/main/messages/look-into/thread`
  - `POST /rora/main/messages/look-into/send` (multipart)
  - `POST /rora/main/messages/look-into/read`
- Main thread endpoint supports `since` polling:
  - `GET /rora/main/messages/threads/:threadId?since=...`
- Verse read endpoint exists:
  - `POST /verses/dm/read`
- Calls foundation endpoints exist:
  - `POST /rora/main/calls/create`
  - `POST /rora/main/calls/join`
  - `POST /rora/main/calls/token`
  - `POST /rora/main/calls/end`
  - `POST /rora/main/calls/leave`
  - `GET /rora/main/calls/active`
  - `POST /rora/main/calls/webhook`
- DB fields referenced in service/model logic include:
  - `dm_members.last_read_at`
  - `dm_messages.attachments`
  - `main_messages.attachments` (read path)

### Ambiguous
- Realtime publication state for `main_messages` and `dm_messages` cannot be guaranteed from repo code alone.
- Dashboard-side RLS enforcement state cannot be guaranteed from repo code alone.

### Safe Fallbacks Used
- If Supabase client/env are not configured, app falls back to polling mode.
- If realtime yields no events for 30s, UI banner indicates polling mode.
- GIF picker auto-disables if `VITE_TENOR_KEY` is missing.

### Blockers
- Final Supabase dashboard replication/policies verification requires manual dashboard access.

## 3) Implementation Completed

### A) Look Into bottleneck fixed (in-Main flow)
- Removed old confirm-and-navigate pattern.
- Implemented in-Main Look Into thread open:
  - Click thread in Look Into rail opens thread in center chat panel.
  - Loads messages via `GET /rora/main/messages/look-into/thread`.
- Added immediate read behavior:
  - On open/focus, calls `POST /rora/main/messages/look-into/read`.
- Added capability enforcement from summary/thread capabilities:
  - `canReply`: disables composer + explanatory notice.
  - `canSendMedia`: disables attachments/GIF controls.
  - `canEnterVerse`: controls Enter Verse affordance.

### B) Main + Look Into dual-mode chat rendering
- `MessagesSection` now supports two active modes:
  - `main` (main DMs)
  - `lookInto` (verse DM thread in Main shell)
- Chat header/content/composer update dynamically by mode.
- Look Into sender identity uses subaccount identity fields (`senderSubaccountId`, `senderDisplayName`, `senderPfp`) and does not leak Main identity.

### C) Realtime + polling reliability
- Added Supabase Realtime subscription wiring for active thread:
  - Main mode: `main_messages` inserts filtered by `thread_id`.
  - Look Into mode: `dm_messages` inserts filtered by `thread_id`.
- Added fallback indicator:
  - If no realtime event for 30s, show “Realtime not enabled; running in polling mode.”
- Preserved polling loops:
  - Active thread: ~4.5s
  - List refresh: 15s
  - Hidden/background: 60s
- Cursor handling:
  - `created_at|id` cursor path maintained for `since` polling.

### D) Attachments, GIF, emoji
- Look Into send now supports multipart payload with:
  - `verseKey`, `threadId`, `text`, optional `gif`, and `attachments[]`.
- Added composer GIF selection state and modal UI (Tenor-backed).
- Added emoji quick picker insertion.
- Added selected-GIF preview/chip in composer before send.

### E) VC foundation wiring
- Added thread-header VC controls:
  - Start Call
  - Join
- Wired to backend lifecycle:
  - active check via `/calls/active`
  - create via `/calls/create`
  - join via `/calls/join`
  - token via `/calls/token`
- Graceful provider placeholder behavior:
  - Shows: “Call created. VC provider not configured yet.”

### F) Verse deep-link contract fix
- `verseNav` now parses URL query params:
  - `surface`
  - `threadId`
- If `surface=messaging` and `threadId` exists:
  - Ensures routing to `/verse/:verse/messages?...`
  - Dispatches `OPEN_DM_THREAD` once per `(verseName, threadId)` guard.
- Removed hardcoded `aesthetics` fallback in `OPEN_DM_THREAD` setup path and switched to live verse context values.

### G) Frontend infra added
- Added Supabase frontend client helper:
  - `rora-frontend/src/main/lib/supabaseClient.js`
- Added dependency:
  - `@supabase/supabase-js`
- Added necessary `main.css` classes for:
  - Look Into row styling
  - chat banners
  - GIF modal/grid
  - emoji picker
  - author row for Look Into messages
  - composer GIF chip and disabled notices

## 4) Files Changed
- `rora-frontend/src/main/sections/MessagesSection.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/lib/supabaseClient.js` (new)
- `rora-frontend/package.json`
- `rora-frontend/package-lock.json`

## 5) Validation Performed
- Frontend production build:
  - Command: `npm run build`
  - Result: success

## 6) Manual External Steps Required
These are required to guarantee full realtime behavior in deployed environments.

1. Configure frontend env:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - Optional GIF:
   - `VITE_TENOR_KEY`
2. Supabase dashboard replication:
   - Ensure `main_messages` and `dm_messages` are enabled in publication/realtime settings.
3. Supabase policies:
   - Verify membership-scoped `SELECT` and required table access for:
     - `main_messages`
     - `dm_messages`
     - `main_message_participants`
     - `dm_members`

## 7) Current Known Limitations
- Typing indicators are not implemented.
- Message edit/delete workflows are not implemented.
- Mentions system is not implemented.
- VC provider integration is still placeholder-level (backend returns provider-not-configured until provider setup).
- Realtime confirmation still depends on external dashboard publication/policy state.

## 8) Database Access Status (for analysis context)
This implementation pass was done by code and build verification.  
No direct live database/dashboard inspection was performed in this pass.
