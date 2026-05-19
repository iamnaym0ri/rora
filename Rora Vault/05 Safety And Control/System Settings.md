---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Admin Privilege Portal]]
---

# System Settings

## Definition

System settings store operational flags such as signup mode, email sender mode, waitlist URL and runtime controls.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/migrations/053_system_settings.sql` — System settings table.
- `backend-logic/tests/systemSettingsRealtime.test.mjs` — System settings tests.
- `backend-logic/tests/runtimeControlsRealtime.test.mjs` — Runtime control tests.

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
- `backend-logic/migrations/053_system_settings.sql`
- `backend-logic/tests/systemSettingsRealtime.test.mjs`
- `backend-logic/tests/runtimeControlsRealtime.test.mjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
