---
source: hybrid
type: platform
status: partial
related:
  - [[Rora Platform Overview]]
  - [[Channel Hub Runtime Gap Report]]
  - [[Aesthetic Verse]]
---

# Rora Current State

Rora has multiple systems at different maturity levels. [[Main V2 Architecture]], [[Verse System Overview]], [[Aesthetic Verse]], [[Admin Privilege Portal]], [[Moderation Architecture]], [[Support Service Catalog]], [[Data ML Overview]], and [[Launch Ops Overview]] all have real repo presence.

The current active implementation focus is [[Channel Hub Overview]], but broader platform context matters. Channel Hub has scaffolding and a deep recipe branch, yet current runtime truth is **broken** for live channel routing. See [[Channel Hub Runtime Gap Report]].

## Maturity Snapshot

- Main V2: partial but broad.
- Aesthetic Verse: partial/proven product surface.
- Self-Verse engine: partial.
- Recipe library: scaffolded, with Channel Hub as active recipe.
- Channel Hub runtime: broken for live channel contract.
- Admin/Privilege/Safety: partial and important.
- Data/ML/Embedding: partial but real.
- Launch/Ops: partial.

## Repo Evidence

- `backend-logic/roraArch/README.md` — Main V2 domain map.
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Recipe catalog.
- `/home/iamnaym0ri/projects/rora-archives/docs-reports-older-than-one-week-2026-06-24/docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md` — Channel Hub runtime truth.

## Connection Map

### Parent
- [[Rora Command Center]]

### Children
- [[Rora Platform Overview]]
- [[Channel Hub Runtime Gap Report]]

### Depends On
- none

### Used By
- [[Rora As Proof Of Ability]]

### Grounded By
- [[monorepo-map]]
- [[recipe-state]]
- [[database-schema]]

### Unlocks
- Honest platform state for planning.

### Risks / Gaps
- Maturity percentages should be refreshed after implementation milestones.
