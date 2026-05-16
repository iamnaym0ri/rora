---
source: repo-derived
type: connection-map
status: partial
related:
  - [[Channel Hub Overview]]
---

# Channel Hub Connection Matrix

## Definition

Connection matrix for Channel Hub: compiler recipe outputs configure the frontend chat shell, frontend selection drives backend channel/message APIs, backend state lives in verse_chat_* tables, global primitives govern permissions/design/media, and safety/admin systems govern moderation and escalation.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Self-Verse compiler.
- `rora-frontend/src/blocks/features/chatBlock.jsx` — Chat runtime block.
- `backend-logic/verseArch/verseService.js` — Verse chat endpoints.
- `Rora Vault/00 Generated/database-domain-map.md` — Database domain map.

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
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `backend-logic/verseArch/verseService.js`
- `Rora Vault/00 Generated/database-domain-map.md`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
