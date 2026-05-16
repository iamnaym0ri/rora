---
source: repo-derived
type: system
status: partial
related:
  - [[Shared Verse Core]]
  - [[Predefined Verse Architecture]]
  - [[Self-Verse System]]
  - [[Verse Engine Runtime]]
  - [[Template Compiler And Manifest]]
  - [[Verse System Overview]]
---

# Verse System Overview

## Definition

The Verse System is Rora's differentiator. It contains shared Verse core, predefined Verse architecture, and Self-Verse generation. Channel Hub is nested under Self-Verse → Recipe Library → Chat Community.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/verseController.js` — Verse API routes.
- `backend-logic/verseArch/verseService.js` — Verse runtime/service logic.
- `rora-frontend/src/Verse.jsx` — Payload-driven renderer.
- `rora-frontend/src/verseNav.jsx` — Verse route state and intents.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- [[Shared Verse Core]]
- [[Predefined Verse Architecture]]
- [[Self-Verse System]]
- [[Verse Engine Runtime]]
- [[Template Compiler And Manifest]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verseNav.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
