---
source: repo-derived
type: recipe
status: partial
related:
  - [[Permission Model]]
  - [[Visibility Model]]
  - [[Action Sheet System]]
  - [[Channel Hub Overview]]
---

# Channel Hub Product Contract

## Definition

The contract is Verse → chatrooms → channels → messages, with one active channel, honest restrictions, member/invite visibility, mobile drawer, independent scroll, service state visibility, and no cross-recipe data leakage.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — Authoritative core contract.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Recipe starter/model.
- `rora-frontend/src/verse-channel-hub.css` — Five-region responsive shell.

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- none

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheet System]]

### Used By
- none

### Grounded By
- `/home/iamnaym0ri/projects/rora-archives/evolved-architecture-docs-2026-09-01/payload/docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `rora-frontend/src/verse-channel-hub.css`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
