---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Launch Ops Overview]]
---

# Signup Controls

## Definition

Signup controls cover open/waitlist/invite modes and system settings that gate registration.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/pages/auth/signupAvailability.js` — Frontend signup availability.
- `backend-logic/migrations/053_system_settings.sql` — System settings table.
- `backend-logic/tests/systemSettingsRealtime.test.mjs` — Signup mode/system setting test coverage.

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
- `rora-frontend/src/pages/auth/signupAvailability.js`
- `backend-logic/migrations/053_system_settings.sql`
- `backend-logic/tests/systemSettingsRealtime.test.mjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
