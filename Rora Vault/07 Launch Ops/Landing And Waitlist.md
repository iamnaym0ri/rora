---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Launch Ops Overview]]
---

# Landing And Waitlist

## Definition

Landing and waitlist are separate Vite apps plus backend waitlist route and admin settings.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-landing/src/App.jsx` — Landing app root.
- `rora-waitlist/src/App.jsx` — Waitlist app root.
- `backend-logic/waitlistRoute.js` — Waitlist backend route.

## Connection Map

### Parent
- [[Launch Ops Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `rora-landing/src/App.jsx`
- `rora-waitlist/src/App.jsx`
- `backend-logic/waitlistRoute.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
