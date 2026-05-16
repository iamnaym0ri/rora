---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Template Compiler And Manifest]]
  - [[Verse Engine Runtime]]
  - [[Self-Verse System]]
---

# Self-Verse Pipeline

## Definition

User intent and builder inputs become `builder_config`, which is validated and compiled into a manifest/compiled_payload. The Verse runtime consumes that payload to render layouts, regions, blocks, intents, design tokens, and live state.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/pages/VerseCreatorFlow.jsx` — Builder UI flow.
- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Compiles builder config into payload.
- `backend-logic/verseArch/templateCompiler/validator.cjs` — Structural validation.
- `backend-logic/verseArch/verseService.js` — Persists and hydrates Verse payloads.
- `rora-frontend/src/Verse.jsx` — Renders compiled payload.

## Connection Map

### Parent
- [[Self-Verse System]]

### Children
- none

### Depends On
- [[Template Compiler And Manifest]]
- [[Verse Engine Runtime]]

### Used By
- none

### Grounded By
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/Verse.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
