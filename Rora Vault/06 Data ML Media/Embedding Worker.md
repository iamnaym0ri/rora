---
source: repo-derived
type: service
status: partial
related:
  - [[Data ML Overview]]
---

# Embedding Worker

## Definition

The Python FastAPI worker computes image/text embeddings, optional safety labels, and seed asset job outcomes.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `embed-worker/rora_embed_worker.py` — HTTP-triggered embedding worker.
- `embed-worker/requirements.txt` — Python dependencies.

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
- `embed-worker/requirements.txt`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
