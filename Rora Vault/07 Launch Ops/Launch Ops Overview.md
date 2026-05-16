---
source: repo-derived
type: system
status: partial
related:
  - [[Launch Ops Overview]]
---

# Launch Ops Overview

## Definition

Launch Ops covers landing, waitlist, signup controls, username reservations, backer fulfillment, email sender mode, share architecture, and admin launch controls.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-landing/package.json` — Landing app.
- `rora-waitlist/package.json` — Waitlist app.
- `backend-logic/waitlistRoute.js` — Waitlist route.
- `backend-logic/shareArch/shareController.js` — Share controller.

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
- `rora-landing/package.json`
- `rora-waitlist/package.json`
- `backend-logic/waitlistRoute.js`
- `backend-logic/shareArch/shareController.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
