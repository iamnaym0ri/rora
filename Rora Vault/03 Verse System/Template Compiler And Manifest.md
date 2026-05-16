---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Builder Config]]
  - [[Self-Verse Pipeline]]
  - [[Verse System Overview]]
---

# Template Compiler And Manifest

## Definition

The template compiler converts builder configuration into a compiled payload/manifest with routes, regions, blocks, runtime tokens, recipe identity, and starter structures.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Compiler implementation.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Archetypes and Channel Hub recipe.
- `backend-logic/verseArch/templateCompiler/validator.cjs` — Compiled payload validation.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- [[Builder Config]]
- [[Self-Verse Pipeline]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/templateCompiler/compiler.cjs`
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`
- `backend-logic/verseArch/templateCompiler/validator.cjs`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
