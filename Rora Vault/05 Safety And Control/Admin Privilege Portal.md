---
source: repo-derived
type: system
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Admin Privilege Portal

## Definition

The Admin / Privilege Portal is the operational control surface for privileged support, moderation, policy, accounts, emergency controls, system settings, reservations, backer codes, readiness, and support services.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-admin-portal/src/App.jsx` — Admin portal screen routing.
- `backend-logic/moderationArch/privilege/privilegeRouter.js` — Hidden privilege portal API.
- `backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js` — Privileged session model.
- `backend-logic/tests/privilegeRouteContracts.test.mjs` — Privilege route contract tests.

## Connection Map

### Parent
- [[Admin Privilege Portal]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `rora-admin-portal/src/App.jsx`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `backend-logic/moderationArch/privilege/privilegeSessionMiddleware.js`
- `backend-logic/tests/privilegeRouteContracts.test.mjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
