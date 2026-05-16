---
source: repo-derived
type: system
status: partial
related:
  - [[Data ML Overview]]
---

# Data ML Overview

## Definition

Data/ML/Media includes the embedding worker, seed asset ingestion, recommendation/search, media storage, jobs, and moderation safety processing.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `embed-worker/rora_embed_worker.py` — Embedding worker.
- `backend-logic/verseArch/seedAssetModel.js` — Seed asset model.
- `backend-logic/scripts/primeSeedEmb.js` — Embedding job script.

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
- `backend-logic/verseArch/seedAssetModel.js`
- `backend-logic/scripts/primeSeedEmb.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
