---
source: repo-derived
type: system
status: partial
related:
  - [[Shared Verse Core]]
  - [[Template Compiler And Manifest]]
  - [[Moderation Architecture]]
  - [[Share Architecture]]
  - [[Rora Platform Overview]]
---

# Backend Services Map

## Definition

The backend is centered in `backend-logic`: `roraArch` for Main V2, `verseArch` for Verse runtime/compiler/control plane, `moderationArch` for safety and privilege, `shareArch` for sharing, `waitlistRoute.js` for waitlist operations, and scripts for jobs/backfills.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/server.js` — Express entry point.
- `backend-logic/routes.js` — Route mounting.
- `backend-logic/roraArch/README.md` — Main V2 backend domain map.
- `backend-logic/verseArch/index.js` — Verse backend entry.
- `backend-logic/shareArch/shareController.js` — Share architecture controller.

## Connection Map

### Parent
- [[Rora Platform Overview]]

### Children
- [[Shared Verse Core]]
- [[Template Compiler And Manifest]]
- [[Moderation Architecture]]
- [[Share Architecture]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/server.js`
- `backend-logic/routes.js`
- `backend-logic/roraArch/README.md`
- `backend-logic/verseArch/index.js`
- `backend-logic/shareArch/shareController.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
