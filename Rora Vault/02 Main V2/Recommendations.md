---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Data ML Overview]]
  - [[Main V2 Architecture]]
---

# Recommendations

## Definition

Recommendation logic exists in Main V2 and Aesthetic/Verse data flows. The architecture is present but should be treated as partial until product acceptance is verified.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/recommendationService.js` — Main V2 recommendation engine.
- `backend-logic/roraArch/models/recommendationConfig.js` — Recommendation weights/config.
- `embed-worker/rora_embed_worker.py` — Embeddings that can power recommendations.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- none

### Depends On
- [[Data ML Overview]]

### Used By
- none

### Grounded By
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/models/recommendationConfig.js`
- `embed-worker/rora_embed_worker.py`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
