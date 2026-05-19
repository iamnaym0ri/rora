---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Support Service Catalog]]
  - [[Verse System Overview]]
---

# Support Attachment

## Definition

Support attachment describes how Rora platform services are exposed to Verse owners, previews, and the admin portal.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js` — Authoritative support service catalog.
- `backend-logic/verseArch/controlPlane/controlOverviewService.js` — Owner control overview support projection.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- none

### Depends On
- [[Support Service Catalog]]

### Used By
- none

### Grounded By
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
