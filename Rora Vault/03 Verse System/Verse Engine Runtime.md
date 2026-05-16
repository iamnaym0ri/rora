---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Verse System Overview]]
---

# Verse Engine Runtime

## Definition

The runtime consumes compiled payloads/manifests, route state, blocks, regions, overlays, and live data to render a Verse.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/Verse.jsx` — Payload-driven Verse renderer.
- `rora-frontend/src/layout.jsx` — Layout and region rendering.
- `rora-frontend/src/verseContext.js` — Runtime context for blocks.
- `rora-frontend/src/verseNav.jsx` — Route state and intent handling.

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
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/layout.jsx`
- `rora-frontend/src/verseContext.js`
- `rora-frontend/src/verseNav.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
