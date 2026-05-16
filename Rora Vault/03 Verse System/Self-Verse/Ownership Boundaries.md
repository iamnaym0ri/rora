---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Shared Verse Core]]
  - [[Self-Verse System]]
---

# Ownership Boundaries

## Definition

Rora separates predefined, self-verse, and shared core ownership. This prevents Aesthetic Verse defaults from leaking into generated Verses and tells future agents where code changes belong.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/selfVerse/OWNERSHIP.md` — Self-verse-only policy.
- `backend-logic/verseArch/shared/OWNERSHIP.md` — Shared core policy.

## Connection Map

### Parent
- [[Self-Verse System]]

### Children
- none

### Depends On
- [[Shared Verse Core]]

### Used By
- none

### Grounded By
- `backend-logic/verseArch/selfVerse/OWNERSHIP.md`
- `backend-logic/verseArch/shared/OWNERSHIP.md`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
