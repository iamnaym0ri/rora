---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Main V2 Architecture]]
---

# Auth And Sessions

## Definition

Session-based auth is shared by Main V2 and backend routes. Main V2 exposes register/login/logout/me flows while backend middleware gates authenticated routes.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/identityService.js` — Registration, login, profile and subaccount service.
- `backend-logic/middlewares/requireAuth.js` — Session auth guard.
- `backend-logic/middlewares/csrfDoubleSubmit.js` — CSRF middleware.
- `rora-frontend/src/pages/auth/AuthShell.jsx` — Frontend auth shell.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/roraArch/services/identityService.js`
- `backend-logic/middlewares/requireAuth.js`
- `backend-logic/middlewares/csrfDoubleSubmit.js`
- `rora-frontend/src/pages/auth/AuthShell.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
