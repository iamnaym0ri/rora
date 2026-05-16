---
source: repo-derived
type: system
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Control Plane

## Definition

The control plane projects governance, support service attachment, owner controls, and admin-visible service state.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/controlPlane/controlOverviewService.js` — Owner control overview.
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js` — Support catalog used by control plane.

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
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
