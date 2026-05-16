---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Verse Engine Runtime]]
  - [[Verse System Overview]]
---

# Renderer Layouts Regions Blocks

## Definition

Verses render through layout types, region policies, feature blocks, and block registry mappings.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/blocks/blockPayload.js` — Runtime block registry.
- `rora-frontend/src/blocks/blockShell.jsx` — Block shell/chrome.
- `backend-logic/verseArch/templateCompiler/validator.cjs` — Compiler layout validation.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- none

### Depends On
- [[Verse Engine Runtime]]

### Used By
- none

### Grounded By
- `rora-frontend/src/blocks/blockPayload.js`
- `rora-frontend/src/blocks/blockShell.jsx`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
