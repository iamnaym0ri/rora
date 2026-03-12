# Security Hardening Pass Report (2026-03-12)

## Executive Summary

This pass patched the repo-wide security and beta-hardening issues identified in the prior review, focusing on auth hardening, fail-closed behavior, upload abuse resistance, and debug/legacy surface reduction.

All implemented fixes compile and build successfully.

## Issues Found and Fixes Implemented

### 1) Internal route guard fail-open + sensitive header logging

- **Problem**
  - `INTERNAL_API_KEY` missing could weaken internal guard behavior.
  - Unauthorized attempts logged full request headers.
- **Fix**
  - Enforced fail-closed behavior when `INTERNAL_API_KEY` is missing (`503`).
  - Switched to timing-safe key comparison.
  - Removed raw header logging; replaced with minimal method/path warning.
- **Evidence**
  - `backend-logic/middlewares/checkHeaders.js:3`
  - `backend-logic/middlewares/checkHeaders.js:13`
  - `backend-logic/middlewares/checkHeaders.js:18`
  - `backend-logic/middlewares/checkHeaders.js:22`

### 2) Login brute-force exposure + fragile error path

- **Problem**
  - Login had no dedicated rate limit.
  - Identifier lookup could throw backend/storage-layer errors to top-level handler.
- **Fix**
  - Added keyed login limiter (`429` on abuse) using distributed limiter path.
  - Added explicit missing-field validation.
  - Normalized bad credentials to consistent `401 invalid_credentials`.
  - Added controlled login failure response (`login_unavailable`) on internal errors.
  - Disabled legacy `/createSubaccount` bootstrap endpoint in production.
- **Evidence**
  - `backend-logic/roraArch/services/identityService.js:13`
  - `backend-logic/roraArch/services/identityService.js:137`
  - `backend-logic/roraArch/services/identityService.js:144`
  - `backend-logic/roraArch/services/identityService.js:152`
  - `backend-logic/roraArch/services/identityService.js:173`
  - `backend-logic/roraArch/services/identityService.js:181`

### 3) Identifier lookup behavior causing auth instability

- **Problem**
  - `.single()` on identifier lookup can throw on no row, causing avoidable error bubbling.
- **Fix**
  - Switched to `.maybeSingle()` and kept throw-on-actual-error semantics.
- **Evidence**
  - `backend-logic/roraArch/models/identityModel.js:112`

### 4) Upload abuse risk (memory pressure + permissive limits)

- **Problem**
  - Chat upload cap was very high for memory-backed multer.
  - Unsupported MIME handling was inconsistent.
- **Fix**
  - Tightened limits:
    - standard uploads: `8MB`, bounded files/fields/parts.
    - chat uploads: `12MB`, `3 files`, bounded fields/parts.
  - Standardized unsupported MIME errors to `unsupported_media_type`.
- **Evidence**
  - `backend-logic/middlewares/multer.js:41`
  - `backend-logic/middlewares/multer.js:54`
  - `backend-logic/middlewares/multer.js:70`

### 5) Host-header trust in local upload fallback URL generation

- **Problem**
  - Fallback URL builder depended directly on request host/proto inputs.
- **Fix**
  - Added strict configured-origin preference (`BACKEND_PUBLIC_ORIGIN` / `BACKEND_PUBLIC_URL` / `INTERNAL_API_URL`).
  - Kept request-derived origin only in non-production.
  - Added deterministic localhost fallback for production misconfig.
- **Evidence**
  - `backend-logic/roraArch/services/messagingService.js:83`
  - `backend-logic/roraArch/services/messagingService.js:95`
  - `backend-logic/verseArch/verseService.js:109`
  - `backend-logic/verseArch/verseService.js:121`

### 6) Debug tripwire exposure risk

- **Problem**
  - OAuth tripwire endpoint could expose session-debug internals if debug flags were enabled.
- **Fix**
  - Forced endpoint disabled in production (`404`) regardless of debug flags.
- **Evidence**
  - `backend-logic/roraArch/mainController.js:235`
  - `backend-logic/roraArch/mainController.js:236`

### 7) Frontend handling for hardened login responses

- **Problem**
  - UI logic assumed old 404/401 split and had no explicit rate-limit UX handling.
- **Fix**
  - Added explicit 429 handling.
  - Unified 401/404 user-facing auth failure message.
- **Evidence**
  - `rora-frontend/src/pages/Components/form.jsx:88`
  - `rora-frontend/src/pages/Components/form.jsx:91`

## Verification Run

- `npm --prefix backend-logic run check:syntax` -> pass
- `npm --prefix backend-logic test` -> pass (`11 passed, 0 failed`)
- `npm --prefix rora-frontend run build` -> pass

## Required Production Environment Variables

### `REDIS_URL`

- **Why needed**
  - Login throttling now uses the distributed limiter path.
  - In production, the limiter is designed to rely on Redis so limits are shared across instances.
- **Where used**
  - `backend-logic/shared/rateLimit.js`
  - `backend-logic/roraArch/services/identityService.js`
- **If missing/misconfigured**
  - Production limiter cannot operate correctly and auth-rate-limit behavior will degrade/deny.

### `BACKEND_PUBLIC_ORIGIN` (preferred) or `BACKEND_PUBLIC_URL`

- **Why needed**
  - Attachment fallback URLs must resolve to a stable public backend origin.
  - This avoids host-header-derived or localhost-style URLs in production.
- **Where used**
  - `backend-logic/roraArch/services/messagingService.js`
  - `backend-logic/verseArch/verseService.js`
- **Expected format**
  - Full origin only, for example: `https://api.example.com`
  - No path suffix.
- **If missing**
  - Code falls back to safer defaults, but fallback media URLs may not match the externally reachable backend domain.

## Notes

- Existing repository had unrelated pre-existing local modifications; this pass only addressed the hardening targets above.
