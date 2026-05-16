---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Verse System Overview]]
---

# Intents Overlays And Region Overrides

## Definition

The runtime uses emitted intents to navigate, open overlays, mutate route state, and override regions. Some Channel Hub intents are currently unhandled.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/verseNav.jsx` — Central intent handler.
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx` — Owner panel overlay surface.
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx` — Drawer overlay block.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/blocks/features/verseOwnerPanelBlock.jsx`
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
