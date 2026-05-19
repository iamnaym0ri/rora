---
source: repo-derived
type: recipe-ops
status: partial
related:
  - [[Channel Hub Overview]]
---

# Channel Hub Operating Model

## Definition

The operating model is verse-first: a Channel Hub is a chatroom verse containing rooms and channels. Owners configure the verse, stewards moderate or maintain spaces where supported, members participate, and the runtime should route all messages and controls through the selected room/channel context.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/verseModel.js` — Verse model has Channel Hub channel fields.
- `backend-logic/verseArch/verseService.js` — Live serialization and message APIs.
- `rora-frontend/src/verseNav.jsx` — Frontend intent routing and control surfaces.

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/verseNav.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
