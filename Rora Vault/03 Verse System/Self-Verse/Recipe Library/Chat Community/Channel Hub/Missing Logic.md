---
source: repo-derived
type: recipe
status: broken
related:
  - [[Channel Hub Overview]]
---

# Missing Logic

## Definition

Live channel payloads, channel-scoped messaging, invite sheets, owner action sheets, read/unread, pins/rules, and real member/presence are the major missing logic clusters.

## Current Implementation State

Status: **broken**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `/home/iamnaym0ri/projects/rora-archives/docs-reports-older-than-one-week-2026-06-24/docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md` — Current gap analysis.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Recipe shape.
- `rora-frontend/src/blocks/features` — Channel Hub block surfaces.

## Verification Status

status: broken
notes:
- Evidence is incomplete or the implementation is not product-complete.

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
- `/home/iamnaym0ri/projects/rora-archives/docs-reports-older-than-one-week-2026-06-24/docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/blocks/features`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
