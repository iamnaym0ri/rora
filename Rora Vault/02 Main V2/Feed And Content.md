---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Main V2 Architecture]]
---

# Feed And Content

## Definition

Main feed/content includes posts, interactions, likes, shares, comments and feed ranking. Verse feed logic exists separately under `verseArch`.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/feedService.js` — Main feed service.
- `backend-logic/roraArch/models/feedModel.js` — Feed model.
- `rora-frontend/src/blocks/features/feedBlock.jsx` — Verse/feed renderer block.
- `backend-logic/migrations/004_rora_posts_rls_policies.sql` — RLS for Rora posts.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/roraArch/services/feedService.js`
- `backend-logic/roraArch/models/feedModel.js`
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `backend-logic/migrations/004_rora_posts_rls_policies.sql`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
