---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Launch Ops Overview]]
---

# Username Reservations

## Definition

Username reservations support prelaunch reservation, claim and communication flows.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/migrations/051_username_reservations.sql` — Reservation schema.
- `backend-logic/scripts/processUsernameReservations.js` — Reservation processing.
- `backend-logic/scripts/importUsernameReservationRequests.js` — Import script.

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
- `backend-logic/migrations/051_username_reservations.sql`
- `backend-logic/scripts/processUsernameReservations.js`
- `backend-logic/scripts/importUsernameReservationRequests.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
