---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Data ML Overview]]
---

# Seed Asset Pipeline

## Definition

Seed asset ingestion/fetch/promotion backs Aesthetic Verse discovery and recommendations.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/seedAssets/openverseAdapter.js` — Openverse adapter.
- `backend-logic/verseArch/seedAssets/pexelsAdapter.js` — Pexels adapter.
- `backend-logic/verseArch/seedAssetPromotionService.js` — Promotion service.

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
- `backend-logic/verseArch/seedAssets/openverseAdapter.js`
- `backend-logic/verseArch/seedAssets/pexelsAdapter.js`
- `backend-logic/verseArch/seedAssetPromotionService.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
