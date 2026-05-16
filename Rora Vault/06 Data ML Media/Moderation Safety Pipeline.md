---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Data ML Overview]]
---

# Moderation Safety Pipeline

## Definition

Media and content safety connect the embedding worker, Google Vision safety labels, moderation hooks, and admin review.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `embed-worker/rora_embed_worker.py` — Vision safety config.
- `backend-logic/moderationArch/moderation/asyncMediaReview.js` — Async media review.
- `backend-logic/moderationArch/moderationHooks.js` — Moderation hooks.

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
- `embed-worker/rora_embed_worker.py`
- `backend-logic/moderationArch/moderation/asyncMediaReview.js`
- `backend-logic/moderationArch/moderationHooks.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
