---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Subject State

## Definition

Subject state normalizes user/content/account subjects under moderation and admin action.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/moderationArch/moderation/subjectNormalizer.js` — Subject normalization.
- `backend-logic/moderationArch/moderation/repository.js` — Moderation repository.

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
- `backend-logic/moderationArch/moderation/subjectNormalizer.js`
- `backend-logic/moderationArch/moderation/repository.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
