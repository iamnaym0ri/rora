---
source: repo-derived
type: system
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Support Service Catalog

## Definition

The support catalog is the authoritative list of Rora platform services attachable to Verses and visible in owner/admin surfaces.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js` — Authoritative support catalog.
- `backend-logic/verseArch/controlPlane/supportCountsService.js` — Support service counts.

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
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- `backend-logic/verseArch/controlPlane/supportCountsService.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
