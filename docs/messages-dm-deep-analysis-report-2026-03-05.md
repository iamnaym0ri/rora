# Rora Main Messages/DM + Look Into + VC Deep Analysis Report (2026-03-05)

## Executive Summary

Current state is mixed:

- Main DM core (Main-to-Main) is mostly implemented and usable.
- The **Look Into cross-verse flow is the main bottleneck** and is currently broken for direct messaging entry behavior.
- Cross-verse reply/preview from Main has backend endpoints but is not wired in frontend.
- VC/voice-call is still placeholder-level in active codepaths.
- Webhook support is only conceptual (connector comment) and not implemented as an ingestion pipeline.

## Status Matrix

| Area | Status | Notes |
|---|---|---|
| Main DM threads/messages/send/read | Mostly complete | Thread list, thread detail, send, read-marking, attachments exist |
| Look Into summaries | Partial | Summaries render, but unread is heuristic and stale |
| Look Into enter-to-verse messaging | Blocked | Current deep-link flow does not route into verse messaging thread |
| Main cross-verse preview/reply | Backend only | Endpoints exist, frontend does not call them |
| Cross-verse support across all verses | Limited | Capability gate allows preview/reply only for aesthetics |
| Verse DM unread accuracy | Not accurate | No `last_read_at` on `dm_members`; unread approximated |
| Realtime update model | Missing | No websocket; no periodic thread/message polling in Main Messages |
| VC/voice calls | Placeholder | UI buttons only, no signaling/session/service routes |
| Webhook ingestion | Missing | No signed webhook endpoint or processing pipeline |

## Scope and Evidence

Primary files inspected:

- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/messagingService.js`
- `backend-logic/roraArch/models/messagingModel.js`
- `backend-logic/roraArch/services/lookIntoService.js`
- `backend-logic/roraArch/contracts/lookIntoContract.js`
- `backend-logic/roraArch/services/verseBridgeService.js`
- `backend-logic/roraArch/contracts/verseCapabilityGate.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `rora-frontend/src/main/sections/MessagesSection.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/dmThreadBlock.jsx`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `backend-logic/roraArch/contracts/connectorContract.js`
- `backend-logic/roraArch/contracts/overviewPollingContract.js`

## Current Architecture

### Main DM domain

Main routes are present:

- `GET /rora/main/messages/contacts`
- `GET /rora/main/messages/threads`
- `GET /rora/main/messages/threads/:threadId`
- `POST /rora/main/messages/thread`
- `POST /rora/main/messages/send`
- `POST /rora/main/messages/threads/:threadId/read`
- `GET /rora/main/messages/look-into`
- `POST /rora/main/messages/verse-reply`
- `GET /rora/main/messages/verse-thread/:threadId`

Main DM storage uses:

- `main_message_threads`
- `main_message_participants`
- `main_messages`

Fallback exists:

- Optional file runtime fallback under `.runtime` when `RORA_ALLOW_MAIN_RUNTIME_FALLBACK=1`.

### Verse DM domain

Verse DM endpoints are separate and table-backed:

- `GET /verses/dm/threads`
- `POST /verses/dm/thread`
- `GET /verses/dm/messages`
- `POST /verses/dm/message`

Verse DM storage uses:

- `dm_threads`
- `dm_members`
- `dm_messages`

## Deep Dive: Look Into Bottleneck

### 1) Summary generation works, but unread is approximate

`lookIntoService` builds summaries by verse subaccount and checks `dm_threads.last_sender_subaccount_id` to approximate unread.

It explicitly notes there is no `last_read_at` on `dm_members` and approximates unread from sender identity, so counts are not true unread.

### 2) Main frontend renders Look Into but does not bridge replies inline

`MessagesSection` loads `/rora/main/messages/look-into` and renders widgets.

On click, it runs `window.confirm(...)` and navigates to:

- `/verse/${verseKey}?surface=messaging&threadId=...`

### 3) Deep-link contract mismatch causes flow break

`verseNav` currently parses only `focusPostId` from query string and does not parse `surface`/`threadId`.

Also, verse root path (`/verse/:verseName`) redirects to `feed`, so current Look Into navigation does not reliably open verse messaging/thread context.

This is the top functional bottleneck.

### 4) Main bridge endpoints exist but are not used by UI

Backend supports:

- `/rora/main/messages/verse-thread/:threadId` (preview)
- `/rora/main/messages/verse-reply` (reply)

But `MessagesSection` does not call either endpoint yet.

### 5) Capability gate blocks non-aesthetics for bridge

`verseCapabilityGate` sets:

- aesthetics: preview/reply `full`
- anime/tech/car: preview/reply `unavailable`

So cross-verse reply from Main is effectively aesthetics-only even if other verse DM data exists.

### 6) Additional cross-verse bug in verse UI path

In `verseNav`, `OPEN_DM_THREAD` injects `behavior.verseType: "aesthetics"` hardcoded.

That can force wrong verseType for DM fetch/send in non-aesthetics verse messaging surfaces.

## Main DM Feature Readiness (Beyond Look Into)

### What is solid

- Contacts search from friends.
- Direct and group thread creation.
- Thread fetch with pagination (`before`, `limit`).
- Send text + attachments (multipart) with optimistic UI.
- Thread read-mark endpoint.

### Gaps / risks

- No realtime transport and no periodic message polling in Main messages UI.
- No explicit main-DM inbox event emitters (unlike other social actions).
- Thread list aggregation in DB mode reads up to 3000 recent messages across all threads; can drift on larger histories.
- Optional runtime file fallback can cause multi-instance consistency issues if enabled in production.

## Bridge/Verse Parity Gaps

`verseBridgeService.replyToVerseDm` has weaker checks than native verse DM send path:

- No re-check of recipient `privacy.allowDMs` (native verse send does this).
- No upload path for media files (only `mediaUrl`/`mediaType`).
- Forces `replyToMessageId: null` (no threaded reply linkage).
- Activity payload parity is thinner than native verse path (intent payload not attached).

## VC / Voice Call Foundation Status

Current VC state is UI-prep only:

- Main Messages shows Start/Join buttons with no handlers.
- No active backend VC routes/services/contracts found for call session lifecycle.
- No websocket or WebRTC signaling infrastructure found in active backend.
- Backend dependency set does not include signaling/RTC frameworks in active use.

Related existing foundations that can be reused later:

- Presence heartbeat/status contract exists.
- Polling contracts exist in overview.

## Webhook Analysis

### Current state

- `connectorContract` mentions sync workers/webhooks in comments.
- No webhook receiver routes found.
- No signature verification flow found.
- No raw-body middleware path for signed providers.
- No idempotent webhook event store found.

### Should webhooks be added?

Yes, for VC provider integration and external connector state updates.

No, they are not required just to make internal DM UX work.

For VC specifically, webhooks are important once using a provider (Twilio/LiveKit/Daily/Agora/etc.) for:

- call status transitions
- recording/transcription completion events
- participant join/leave reliability

## Priority Implementation Plan

### Phase 0 (Immediate blocker fix: Look Into)

1. Fix Look Into navigation to route directly to verse messages:
   - Navigate to `/verse/:verseKey/messages` (not verse root query only).
2. Pass thread context via location state (or explicit query parser support) and open selected DM thread in verse.
3. Wire Main UI to use bridge preview/reply endpoints for inline reply from Look Into card (without forcing verse-switch).
4. Remove `window.confirm` gate; replace with direct action or custom modal.
5. Fix hardcoded `behavior.verseType: "aesthetics"` in `OPEN_DM_THREAD`.

### Phase 1 (Unread/read correctness)

1. Add real read tracking for verse DMs:
   - add `last_read_at` to `dm_members` or create `dm_member_reads` table.
2. Add verse DM mark-read endpoint.
3. Update Look Into and Overview badge logic to true unread counts.

### Phase 2 (Message freshness)

1. Add short-interval polling in Main Messages (`threads` + selected thread).
2. Optionally migrate to websocket/Supabase Realtime for low-latency updates.
3. Add lightweight delivery/read receipts if needed.

### Phase 3 (VC foundation that is actually executable)

1. Add call session model (`call_sessions`, `call_participants`, `call_events`).
2. Add signaling/token endpoints for chosen provider.
3. Add webhook ingestion endpoint with signature verification + idempotency.
4. Wire Start/Join buttons to actual call lifecycle.

### Phase 4 (Hardening)

1. Integration tests:
   - Look Into enter flow
   - Main bridge preview/reply
   - verse privacy parity
   - unread correctness
2. Observability:
   - structured logs for DM/call flows
   - error budget dashboard for messaging routes

## Key Findings (Direct Code Pointers)

- Main message routes: `backend-logic/roraArch/mainController.js` (lines 135-140, 181, 606-607)
- Look Into unread approximation note: `backend-logic/roraArch/services/lookIntoService.js` (lines 86-90)
- Look Into click flow to root verse query: `rora-frontend/src/main/sections/MessagesSection.jsx` (lines 538-550)
- Voice buttons placeholder: `rora-frontend/src/main/sections/MessagesSection.jsx` (lines 675-680)
- Verse query parser only handles `focusPostId`: `rora-frontend/src/verseNav.jsx` (lines 43-46)
- Verse root route redirects to feed: `rora-frontend/src/verseNav.jsx` (line 1638)
- Bridge capability gate (non-aesthetics unavailable): `backend-logic/roraArch/contracts/verseCapabilityGate.js` (lines 21-22, 31-32, 41-42, 51-52)
- Bridge endpoint checks: `backend-logic/roraArch/services/verseBridgeService.js` (lines 48, 152)
- Hardcoded aesthetics in DM thread open flow: `rora-frontend/src/verseNav.jsx` (line 1034)
- Polling contract explicitly non-websocket: `backend-logic/roraArch/contracts/overviewPollingContract.js` (line 8)
- Webhook mention only (connector comment): `backend-logic/roraArch/contracts/connectorContract.js` (line 122)

## Final Assessment

If your next work cycle is messaging/DM, the highest leverage order is:

1. fix Look Into routing + thread-open behavior,
2. wire bridge preview/reply in Main,
3. correct verse unread tracking,
4. then build VC foundation with proper signaling + webhook ingestion.

That sequence removes the current user-visible bottleneck first, then stabilizes data correctness, then enables calls on a reliable base.
