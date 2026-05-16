---
source: repo-derived
type: recipe-variant
status: planned
related:
  - [[Channel Hub Overview]]
---

# Channel Hub Full Spec

## Definition

Full Spec is the complete Discord-inspired chatroom verse target: owner/steward/member roles, room and channel settings, invites, read/unread, pins/rules, suggested objects, setup checklist, presence, permissions, and recipe-safe visual controls.

## Current Implementation State

Status: **planned**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — Core spec.
- `docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md` — Current implementation gap analysis.
- `rora-frontend/tests/visual/channel-hub.spec.ts` — Mocked visual regression coverage.

## Verification Status

status: planned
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
- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md`
- `docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md`
- `rora-frontend/tests/visual/channel-hub.spec.ts`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
