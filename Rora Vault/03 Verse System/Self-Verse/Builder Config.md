---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Self-Verse System]]
---

# Builder Config

## Definition

`builder_config` is the owner-authored configuration layer for self-verses: identity, archetype, layout, features, recipe, starter, design profile, and governance/settings.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Reads builderConfig.
- `backend-logic/verseArch/verseService.js` — Persists builder_config during create/update.
- `rora-frontend/src/pages/VerseCreatorFlow.jsx` — Collects builder inputs.

## Connection Map

### Parent
- [[Self-Verse System]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/verseService.js`
- `rora-frontend/src/pages/VerseCreatorFlow.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
