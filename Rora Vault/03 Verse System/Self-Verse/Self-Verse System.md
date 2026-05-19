---
source: repo-derived
type: system
status: partial
related:
  - [[Self-Verse Pipeline]]
  - [[Builder Config]]
  - [[Recipe Library Overview]]
  - [[Ownership Boundaries]]
  - [[Verse System Overview]]
---

# Self-Verse System

## Definition

Self-Verse System covers user-created Verses: builder input, builder_config, compiler, manifest/compiled_payload, runtime, owner controls, memberships, and recipe library.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/selfVerse/OWNERSHIP.md` — Self-verse ownership policy.
- `backend-logic/verseArch/verseService.js` — Create/update/preview self-verse handlers.
- `rora-frontend/src/pages/VerseCreatorFlow.jsx` — Creator flow UI.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- [[Self-Verse Pipeline]]
- [[Builder Config]]
- [[Recipe Library Overview]]
- [[Ownership Boundaries]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/selfVerse/OWNERSHIP.md`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
