# Messages VC Feature — Second Deep Analysis & Beta Readiness

**Date:** 2026-03-10  
**Repo:** `C:\Users\Joshua\projects\rora`  
**Scope:** Main Messages + Look Into VC frontend, backend VC contract alignment, beta-readiness determination

## Executive Verdict

**Beta readiness: NOT READY (No-Go)**

The VC feature has moved from scaffold to functional room architecture, but one major functional gap still blocks safe beta:

1. **Remote audio playback is not wired in the frontend room UI** (participants can connect, but no explicit remote audio track attachment path is implemented).

Secondary gaps also remain:

2. Manual multi-user runtime checklist has not been verified in this pass.
3. Endpoint error-code handling is improved but still depends on backend returning canonical `code/status` fields on every branch.

If remote audio wiring and two-session QA are completed, this can likely move to **limited beta** quickly.

---

## What Changed Since Prior Report

Compared to the previous VC report (foundation-only), the system now includes:

- LiveKit-backed token contract in backend (`wsUrl`, `token`, `roomName`, `status`).
- Host-only end-call policy (`not_host`).
- Verse identity correctness in participant handling (`user_id` vs `subaccount_id`).
- Frontend in-call overlay with participants, controls, and ephemeral data-channel chat.
- Explicit scope parameter handling (`main` vs `verse + verseKey`) for VC endpoints in Messages.

This is a substantial maturity increase from control-plane-only to near-end-user call UX.

---

## Evidence Base

Primary files audited:

- Backend
  - `backend-logic/roraArch/services/callService.js`
  - `backend-logic/server.js`
- Frontend
  - `rora-frontend/src/main/messages/MessagesSection.jsx`
  - `rora-frontend/src/main/messages/vc/hooks/useLiveKitRoom.js`
  - `rora-frontend/src/main/messages/vc/VcRoomOverlay.jsx`
  - `rora-frontend/src/main/messages/vc/components/VcTopBar.jsx`
  - `rora-frontend/src/main/messages/vc/components/VcParticipants.jsx`
  - `rora-frontend/src/main/messages/vc/components/VcControls.jsx`
  - `rora-frontend/src/main/messages/vc/components/VcChatPanel.jsx`
  - `rora-frontend/src/main/messages/vc/lib/vcFormat.js`
  - `rora-frontend/src/main/main.css`
  - `rora-frontend/package.json`
- Instruction baseline
  - `docs/parkingLot.md`

Validation commands run:

- `npm run build` (frontend): **PASS**
- `npm run lint` (frontend): **FAIL** due existing unrelated repo lint debt (not specific to VC files)

---

## Contract Alignment (Frontend <-> Backend)

## Backend VC contract status (verified)

`callService.js` now provides:

- `POST /calls/token` returns LiveKit payload including `status`, `roomName`, `wsUrl`, and `token` when ready.
- `POST /calls/end` enforces host-only and returns `code: "not_host"` on unauthorized end.
- `GET /calls/active` supports scope-aware membership checks and returns `code: "membership_failed"` on guard failure.
- Verse participant identity uses `subaccount_id`, main uses `user_id`.

## Frontend usage status (verified)

`MessagesSection.jsx` now:

- Builds scope params via `buildCallScopeParams()` and applies them across call endpoints.
- Calls `/calls/create -> /calls/join -> /calls/token` then connects room.
- Handles `provider_not_configured`, `not_participant`, `membership_failed`, `not_host`, `internal_error` via `vcFormat.js` mapping.
- Opens overlay and manages leave/end/retry flows.

Conclusion: **No critical payload-key mismatch found** (`wsUrl/token/roomName` usage matches backend).

---

## Requirement Coverage (ParkingLot Phases)

## Phase 0 Preflight

- **PASS**: Required files traced.
- **PASS**: VC endpoint usage confirmed.
- **PASS**: Token key usage aligned (`wsUrl`, `token`, `roomName`).
- **PASS**: `livekit-client` installed.

## Phase 1 State Plumbing

- **PASS**: Added call session and LK session state in Messages.
- **PASS**: Added room state (`idle/connecting/connected/disconnected/error`), media state, participant list, and chat array (in hook state exposed to Messages).
- **PASS**: Scope params builder used for VC requests.

## Phase 2 LiveKit Core

- **PASS (partial)**: Connect/disconnect logic implemented; mic/cam toggles and participant tracking present.
- **PASS**: Retry path exists (re-token + reconnect).
- **FAIL (critical)**: Remote audio attachment path is missing in UI/hook.

## Phase 3 Overlay UI

- **PASS**: Overlay module created with top bar, participants, controls, chat panel.
- **PASS**: Speaking and mic/cam indicators shown.
- **PASS**: Data-channel chat implemented in-memory.
- **PASS (partial)**: Video tile rendering present.

## Phase 4 Integration

- **PASS**: Existing header control strip retained.
- **PASS**: Look Into scope/verseKey param passing implemented for call APIs.
- **PASS**: Error notices are distinguished better than prior implementation.

## Phase 5 UX & Styling

- **PASS**: Near-black thin-border style implemented for VC overlay.
- **PASS**: Mobile stack behavior present in CSS media query.
- **PASS**: Esc prompt behavior implemented (`Leave call?`).
- **PASS**: VC danger gradient removed from header strip buttons.

## Phase 6 Local Runtime Verification

- **NOT VERIFIED** in this audit pass:
  - two-browser account call join, audio/video behavior, host/non-host lifecycle in live runtime.

---

## High-Severity Findings

## 1) Remote audio rendering path appears missing (Blocker)

**Impact:** Users may connect to rooms but not hear remote participants.

Evidence:

- `useLiveKitRoom` tracks audio publications and mute state, but does not attach remote audio tracks to audio elements.
- `VcParticipants` attaches only `participant.videoTrack` to `<video>` elements.
- No dedicated audio renderer component/hook path exists.

Why this blocks beta:

- Voice calling without reliable remote audio playback fails core feature promise.

Recommended fix:

- Add remote audio track attach/detach handling (either with explicit hidden audio elements or a centralized audio renderer component).
- Validate with two real participants before beta.

---

## Medium Findings

## 2) Runtime QA checklist remains unexecuted

The implementation compiles, but required user-flow verification (two users, host/non-host policy, Look Into verse case) was not executed in this pass.

Risk:

- Unverified behavior around permissions, reconnect edge cases, and media device failures.

## 3) Error normalization is strong but not fully canonical across all backend branches

`normalizeCallFailure` depends on `code/status` first, then falls back to raw `error/message`. Several backend branches still return only `error` strings.

Risk:

- Slight inconsistency in user-facing notices across endpoints.

---

## Low Findings

## 4) Maintainability drift risk from old VC surface duplication

A legacy/unwired VC presentation path still exists in older message component surfaces (`MessageView.jsx` and older page remnants).

Risk:

- Future changes may diverge if teams edit stale paths accidentally.

---

## Beta Readiness Scoring

Scored dimensions (0-100):

- Backend control-plane correctness: **84**
- Frontend room UX completeness: **74**
- Core media reliability (audio/video): **48**
- Error-handling robustness: **72**
- QA confidence (executed runtime scenarios): **35**
- Operational hardening (webhook/signature/reconciliation): **70**

**Composite readiness:** **64/100**

Interpretation:

- Good momentum and architecture.
- **Not ready for open/normal beta until audio playback and live QA are confirmed.**

---

## Go/No-Go Decision

## Decision: **NO-GO for beta today**

Must-fix before beta:

1. Implement and verify remote audio track rendering/attachment.
2. Execute full two-account runtime checklist (DM + Look Into verse path).
3. Confirm non-host end, leave behavior, and reconnect behavior under real network/device conditions.

After those are completed and re-verified, this can likely shift to:

- **Limited beta Go** (feature-flagged cohort), then broader rollout.

---

## Suggested Next Pass (Fastest Path to Beta)

1. Add an audio renderer layer in VC overlay/hook and test with two real users.
2. Run checklist from `docs/parkingLot.md` Phase 6 and capture PASS/FAIL evidence.
3. Add one small diagnostics panel in overlay for current tracks/participant identities during beta.
4. Remove or annotate stale VC UI surfaces to reduce maintenance drift.

---

## Final State Summary

The VC feature is now **substantially more complete** than before and has an integrated room overlay with LiveKit connection flow. However, because core voice reliability is not yet proven (and remote audio path appears missing), the current state should be treated as **pre-beta stabilization**, not beta-ready.
