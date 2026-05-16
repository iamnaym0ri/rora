---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Data ML Overview]]
---

# Recommendation And Search

## Definition

Recommendation and search are split between Main V2 recommendation services, Verse search history, and embedding-backed aesthetic pipelines.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/recommendationService.js` — Main recommendation service.
- `backend-logic/verseArch/schemas/verseSearchSubmitSchema.js` — Verse search schema.
- `backend-logic/migrations/025_verse_search_history_rls.sql` — Verse search history RLS.

## Connection Map

### Parent
- [[Data ML Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/verseArch/schemas/verseSearchSubmitSchema.js`
- `backend-logic/migrations/025_verse_search_history_rls.sql`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
