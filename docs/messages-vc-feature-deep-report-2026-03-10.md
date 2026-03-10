# Messages VC Feature Deep Status Report (Frontend + Backend)

**Date:** 2026-03-10  
**Repository:** `C:\Users\Joshua\projects\rora`  
**Feature audited:** Voice call (VC) inside Main Messages and Look Into messaging threads

## Executive Summary

The VC feature in Messages is currently a **control-plane foundation**, not a complete voice product.

- **What works now:** creating call sessions, joining/leaving/ending sessions, thread-scoped active-call checks, basic UI controls (Start/Join/Cancel), and call event logging.
- **What does not exist yet:** real media connection (no WebRTC provider integration), real provider token minting, verified webhook handling, and in-call UX.
- **Current maturity estimate:** **~35% production-ready** for true voice calling.

## Scope and Evidence

This report is based on direct code inspection of these files:

- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/callService.js`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/messages/components/CallBanner.jsx`
- `rora-frontend/src/main/messages/components/MessageView.jsx` (appears unused)
- `rora-frontend/src/main/main.css`
- Supporting internal docs:
  - `docs/messagingV2FoundationReport.md`
  - `docs/messagingV2VerificationReport.md`
  - `docs/messagingPushGateReport.md`
  - `docs/messaging-current-state-report-2026-03-06.md`

Audit limitations:
- No live provider call was executed from this report pass.
- No direct production DB introspection query was run in this pass.
- SQL table definitions are corroborated from internal docs plus current service usage.

## Current Architecture

## 1) Frontend (Messages VC surface)

Primary active implementation is in:
- `rora-frontend/src/main/messages/MessagesSection.jsx`

VC-related state and control:
- `activeCall`, `callNotice`, `callBusy`
- Polling intervals:
  - active thread poll cadence: `LIST_POLL_MS = 15000`
  - hidden/background cadence: `BG_POLL_MS = 60000`

Frontend VC API usage:
- `GET /rora/main/calls/active` (active call polling)
- `POST /rora/main/calls/create` (create session)
- `POST /rora/main/calls/join` (join session)
- `POST /rora/main/calls/token` (request provider payload)
- `POST /rora/main/calls/end` (host/participant end path)
- `POST /rora/main/calls/leave` (fallback leave)

UI behavior:
- Inline call strip in message header: "Voice Call", participant count, Start/Join, optional Cancel.
- Call notice banner via `CallBanner`.
- Cancel button shown only if creator check matches current user.

Important frontend behavior detail:
- UI treats both `provider_not_configured` and `not an active participant` as the same notice path in some flows ("Call created. Provider not configured."), which can mask real permission/data bugs.

## 2) Backend (VC service)

Routes mounted in `mainController.js`:
- `POST /calls/create`
- `POST /calls/join`
- `POST /calls/token`
- `POST /calls/end`
- `POST /calls/leave`
- `GET /calls/active`
- `POST /calls/webhook`

Core service:
- `backend-logic/roraArch/services/callService.js`

Service role model:
- Uses Supabase server client directly (`supabase` import), with app session auth from `req.session.user`.

Tables referenced by service:
- `call_sessions`
- `call_participants`
- `call_events`
- `call_webhook_events`

## Backend Functional Logic (What It Can Do Now)

## A) Session lifecycle

### `createCall`
- Validates `scope in {main, verse}` and `mode in {vc, stage}`.
- For verse scope: requires active subaccount for given `verseKey`.
- Validates thread membership (`verifyThreadMembership`) when `threadId` exists.
- Reuses existing `waiting/active` call for same `thread_id` if present.
- Creates `call_sessions` row with `status = waiting`.
- Inserts host into `call_participants`.
- Logs `session_created` event.

### `joinCall`
- Loads session, blocks ended sessions.
- Uses `verifyCallAccess` to gate joins.
- Adds/rejoins participant row.
- Transitions session `waiting -> active`.
- Logs `participant_joined`.

### `getCallToken`
- Ensures requester is active participant.
- Returns provider payload envelope:
  - `provider`
  - `roomId`
  - `token` (currently null)
  - `joinUrl` (currently null)
  - `status` (`ready` if provider field exists, else `provider_not_configured`)

### `endCall`
- Ends session (`status = ended`, `ended_at` set).
- Marks all active participants as left.
- Logs `session_ended`.

### `leaveCall`
- Marks caller as left in participants table.
- Auto-ends session when active participant count reaches 0.
- Logs `participant_left` and `session_auto_ended`.

### `getActiveCall`
- Membership-guarded check by `threadId` (+ optional scope/verseKey in query).
- Returns latest `waiting/active` session + active participants list/count.

### `handleWebhook`
- Provider webhook ingestion with idempotency key `(provider, event_id)`.
- Stores payload in `call_webhook_events` and marks processed.
- No provider-specific session mutation pipeline yet.

## B) Access control behavior

Implemented:
- Auth required on all call endpoints except webhook.
- Membership checks for thread-scoped active call lookup and call creation/join access.

Not implemented fully:
- Webhook signature verification.
- Provider-authenticated event mapping into session/participant state.

## Current End-to-End User Flow Status

## Main thread flow

Status: **Partially works (control flow only)**

1. User clicks Start.
2. Frontend creates session -> joins -> asks token.
3. Backend returns `provider_not_configured` (expected at current stage).
4. UI shows notice; no actual media room opens.

## Look Into (verse) flow

Status: **Fragile / partially broken due identity and query mismatches**

The architecture intends verse support, but there are implementation mismatches (detailed below) that can block accurate participant checks and active-call rendering.

## High-Impact Gaps and Defects

## P0/P1 functional issues

1. **Verse participant identity mismatch in backend participant checks** (High)
- Verse participants are inserted with `user_id = null`, `subaccount_id = ...`.
- Several operations still query by `user_id` only.
- Affected methods: join existing-check path, token eligibility check, leave path, end authorization fallback.
- Likely effects:
  - duplicate participant rows for verse joins,
  - false `Not an active participant` during token requests,
  - leave failures for verse participants.

2. **Frontend active-call polling does not send verse scope params** (High)
- `MessagesSection.jsx` calls `/calls/active` with only `threadId`.
- Backend defaults scope to `main` when not provided.
- For verse threads, membership check can fail and active call data may not resolve.
- Result: stale/empty call UI in Look Into mode.

3. **Provider integration missing (expected but critical for readiness)** (High)
- `getCallToken` returns placeholder payload (`token: null`, `joinUrl: null`).
- No media client integration in frontend.
- VC cannot become an actual live call experience yet.

4. **Webhook endpoint is ingestion-only stub** (Medium/High)
- Stores event payload and marks processed.
- No signature verification and no event-to-session reconciliation.
- Operationally unsafe for real provider deployment.

5. **Authorization policy mismatch: participants can end calls via backend** (Medium)
- `endCall` permits creator OR any participant row (main scope path).
- UI implies creator-centric cancel control.
- Policy should be explicitly defined (host-only vs participant-end allowed).

## P2 maintainability/product gaps

6. **Duplicate/stale VC UI component** (Medium)
- `MessageView.jsx` includes VC controls and `CallBanner` but appears unused by current active messages render path.
- Increases drift risk.

7. **No realtime call signaling** (Medium)
- Call status is polling-based only.
- No instant signaling for join/leave transitions.

8. **No in-call UX layer** (Medium)
- Missing mute/deafen/device state, participant tiles/list, reconnect handling, call duration, permissions UI.

## Capability Matrix (Where It Stands Now)

| Capability | Status | Notes |
|---|---|---|
| Start call session | Partial | Session lifecycle works, no media room integration |
| Join existing call | Partial | Works for main; verse path has identity mismatch risk |
| Leave call | Partial | Works for main; verse leave likely impacted by user_id-only lookup |
| End call | Partial | Works; policy mismatch (participant end allowed) |
| Active call detection | Partial | Thread-scoped polling works; verse polling request params incomplete |
| Provider token generation | Not implemented | Placeholder payload only |
| Real media transport | Not implemented | No provider SDK/client wiring |
| Webhook security | Not implemented | No signature verification |
| Webhook event mapping | Not implemented | Ingestion-only, no state reconciliation |
| Event logging/audit | Implemented | `call_events` and webhook event table writes exist |
| Main/Verse dual-scope support | Partial | Design exists; verse correctness bugs remain |

## Readiness Assessment

- **Engineering foundation:** solid baseline for session metadata and thread-scoped lifecycle.
- **User-facing VC readiness:** low until provider + verse correctness issues are fixed.
- **Recommended current label:** **"VC foundation active, provider integration pending"**.

Estimated readiness by layer:
- Frontend control strip + lifecycle wiring: **65%**
- Backend call control-plane APIs: **70%**
- Verse-scope correctness: **35%**
- Media/provider implementation: **5%**
- Production hardening (security/observability): **25%**
- **Overall VC feature readiness:** **~35%**

## Recommended Fix Sequence

## Phase 1 (must-fix correctness)

1. Normalize participant identity handling per scope in `callService.js`:
- Main scope -> `user_id`
- Verse scope -> `subaccount_id`
- Update join/token/leave/end checks accordingly.

2. Update frontend `/calls/active` requests in Look Into mode to include:
- `scope=verse`
- `verseKey=<active verse key>`

3. Unmask error handling in frontend:
- Distinguish `provider_not_configured` from `not an active participant`.

## Phase 2 (media capability)

4. Implement provider token minting and room metadata in `/calls/token`.
5. Integrate provider client SDK in frontend (join/leave media room, participant state).
6. Add call presence/realtime event channel for instant status updates.

## Phase 3 (security + ops)

7. Add webhook signature verification and replay protection.
8. Map provider events to session/participant state transitions.
9. Add metrics and alerts for token failures, join failures, webhook rejects.

## Phase 4 (product UX completeness)

10. Build in-call UI (mute/deafen/device, participant state, reconnect).
11. Resolve duplicate VC UI surface (`MessageView.jsx` vs current active render path).

## Final Verdict

The Messages VC feature is currently a **well-started backend/session scaffold with frontend controls**, but it is **not yet a complete voice calling feature**. The main blocker is not just missing provider integration; there are also **scope-specific correctness issues (especially verse identity + active-call query params)** that should be fixed before provider work is layered on top.
