---
source: repo-derived
type: system
status: partial
related:
  - [[Data ML Overview]]
---

# Jobs And Workers

## Definition

Jobs/workers include backend scripts, cleanup jobs, backfills, seed asset promotion, embedding queue maintenance, and the Python worker.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/scripts/computeDailyStats.js` — Stats job.
- `backend-logic/scripts/reapStaleEmbedJobs.js` — Embedding queue cleanup.
- `backend-logic/scripts/backfillSeedAssetPromotions.js` — Seed asset backfill.
- `embed-worker/rora_embed_worker.py` — Worker service.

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
- `backend-logic/scripts/computeDailyStats.js`
- `backend-logic/scripts/reapStaleEmbedJobs.js`
- `backend-logic/scripts/backfillSeedAssetPromotions.js`
- `embed-worker/rora_embed_worker.py`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
