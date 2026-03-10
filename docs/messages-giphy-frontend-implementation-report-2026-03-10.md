# Messages GIF Frontend Swap Report (GIPHY Proxy)

Date: 2026-03-10

## What Changed

- Removed Tenor usage from messages frontend (no `VITE_TENOR_KEY`, no `tenor.googleapis.com` calls).
- Added new proxy client:
  - `rora-frontend/src/main/messages/lib/gifProviderClient.js`
  - Calls only:
    - `GET /rora/main/gifs/trending`
    - `GET /rora/main/gifs/search`
  - Includes response normalization and backend error-code mapping.
- Updated GIF picker modal to Discord-like flow:
  - Debounced search (200ms)
  - `AbortController` cancelation for in-flight requests
  - Stale-response guard (requestId)
  - Inline error messaging
  - Load-more pagination via `nextPos`
  - Tiny footer label: “Powered by GIPHY”
- Unified GIF support across both message modes:
  - Main DM now supports GIF picker + GIF-only send
  - Look Into keeps GIF support with updated payload schema
- Updated send payload shape to backend validator contract:
  - `{ type:"gif", provider:"giphy", providerId, url, previewUrl, width, height }`
- Hardened attachment rendering:
  - GIF renders inline when `attachment.type === "gif"` even if MIME/URL heuristics change.
- Updated compatibility paths:
  - `useLookIntoThread.js` default provider moved from `tenor` to `giphy`
  - `messageNormalize.js` no longer emits `provider:"tenor"` for picker mappings

## Main DM + Look Into Confirmation

- Main DM picker enabled path: implemented.
- Main DM GIF-only send: implemented.
- Look Into picker/send path: implemented with new payload contract.
- One-GIF-per-message UX: enforced (selecting a new GIF replaces previous selection).

## UI Tweaks

- GIF modal now opens near the composer area (bottom-aligned overlay).
- Thumbnails use rounded cards with thin hover border and subtle lift.
- Composer shows selected GIF preview pill with remove button.
- Unavailable/cooldown states show inline non-toast messaging.

## QA Checklist (A-D)

### A) Main DM flow

- Code implementation: PASS
- Runtime verification on configured backend target: FAIL (proxy routes return 404)
- Notes:
  - `GET {VITE_BACKEND_URL}/rora/main/gifs/trending?limit=6` -> 404
  - `GET {VITE_BACKEND_URL}/rora/main/gifs/search?q=test&limit=6` -> 404

### B) Look Into flow

- Code implementation: PASS
- Runtime verification: FAIL (same proxy-route 404 blocker on configured backend target)

### C) Limits / disable behavior

- Code implementation: PASS
  - Handles `rate_limited` with 10s cooldown
  - Handles `provider_not_configured` / `provider_disabled` with graceful disable
- Runtime verification: FAIL (blocked by proxy route availability)

### D) Rendering

- Code implementation: PASS
  - Inline rendering now treats `type:"gif"` as image-like
  - Remove selected GIF before send remains functional
- Runtime verification: PARTIAL
  - Frontend build passes; live end-to-end rendering not executed in this environment

## Build Verification

- `npm --prefix rora-frontend run build` -> PASS

## Blocker

Configured frontend backend target currently does not expose `/rora/main/gifs/*` (404).  
Backend proxy must be reachable in the active environment before runtime QA can pass.
