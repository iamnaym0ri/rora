---
source: repo-derived
type: recipe-variant
status: partial
related:
  - [[Channel Hub Overview]]
---

# Public Community

## Definition

Public Community is the open discovery variant: it should expose clear room/channel structure, visible rules, public entry paths, moderation controls, and enough member/activity context to make the verse feel alive.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `docs/self-verse-design/chat-community/channel_hub_recipe_core_spec.md` — Core spec.
- `docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md` — Current implementation gap analysis.
- `rora-frontend/tests/visual/channel-hub.spec.ts` — Mocked visual regression coverage.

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
