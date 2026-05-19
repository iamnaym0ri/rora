---
source: repo-derived
type: archetype
status: partial
related:
  - [[Channel Hub Overview]]
  - [[Recipe Library Overview]]
---

# Chat Community Archetype

## Definition

Chat Community is an archetype for conversation-first communities. Channel Hub is one active recipe under it.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Defines `chat_community`, default surface, features, and `channel_hub` recipe.

## Connection Map

### Parent
- [[Recipe Library Overview]]

### Children
- [[Channel Hub Overview]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
