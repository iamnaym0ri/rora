---
source: repo-derived
type: recipe-mode
status: partial
related:
  - [[Channel Hub Overview]]
---

# Small One Room World

## Definition

Small one-room-world mode is the simplest Channel Hub expression: a compact chatroom verse where one primary room can still have channels, owner settings, invites, and scoped message routing without becoming a large community network.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — Channel Hub recipe expectations.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Recipe and diversity catalog shape.
- `rora-frontend/src/blocks/features/chatBlock.jsx` — Current chat block runtime behavior.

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
- `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
