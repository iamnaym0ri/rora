---
source: repo-derived
type: recipe
status: broken
related:
  - [[Channel Hub Overview]]
---

# Channel Hub Current Runtime State

## Definition

Compiler, seeding, DB, route, and UI scaffolding exist. The normal runtime payload currently strips live `channels[]`, so channel selection lacks IDs and chat falls back to room-level messages.

## Current Implementation State

Status: **broken**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/verseModel.js` — Model embeds channels before serialization.
- `backend-logic/verseArch/verseService.js` — Serializers drop channels in current path.
- `rora-frontend/src/blocks/features/chatBlock.jsx` — Fetch/send only includes `channel_id` when available.
- `rora-frontend/tests/visual/channel-hub.spec.ts` — Mocked route-layer tests inject ideal channel data.

## Verification Status

status: broken
notes:
- Evidence is incomplete or the implementation is not product-complete.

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
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/blocks/features/chatBlock.jsx`
- `rora-frontend/tests/visual/channel-hub.spec.ts`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
