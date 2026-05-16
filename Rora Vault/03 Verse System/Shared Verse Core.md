---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Verse System Overview]]
---

# Shared Verse Core

## Definition

Shared Verse Core is code legitimately consumed by both predefined and self-verses. It must stay boundary-aware and avoid silently inheriting Aesthetic defaults.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/shared/OWNERSHIP.md` — Shared core ownership policy.
- `backend-logic/verseArch/shared/verseSharedCore.js` — Shared façade.
- `backend-logic/moderationArch/moderationHooks.js` — Boundary-aware moderation hooks.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/shared/OWNERSHIP.md`
- `backend-logic/verseArch/shared/verseSharedCore.js`
- `backend-logic/moderationArch/moderationHooks.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
