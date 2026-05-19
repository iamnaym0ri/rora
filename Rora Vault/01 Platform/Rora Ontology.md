---
source: hybrid
type: ontology
status: partial
related:
  - [[Rora System Hierarchy]]
  - [[Recipe Library Overview]]
  - [[Self-Verse Pipeline]]
---

# Rora Ontology

## Purpose

This note defines the vocabulary future agents should use when reading or expanding the vault. It prevents Channel Hub, recipes, primitives, modes, variants, and platform systems from being collapsed into one layer.

## v3 Additions

### Archetype

A broad social product family such as Chat Community or Aesthetic/Discovery Community.

### Scale Mode

Operating scale/capacity. Mode affects navigation, permissions, moderation needs, owner controls, onboarding depth and performance expectations. It is not a theme.

### Recipe

A full product package inside an archetype/mode relationship: object model, layout, blocks, primitives, starter structure, roles, permissions, setup, support systems, data contracts, QA gates and allowed owner settings.

### Variant / Preset

Recipe-safe variation layer. It may adjust visual style, starter copy, default visibility, setup checklist, suggested objects or design profile, but must not violate the recipe contract.

### Self-Verse Pipeline

User intent → `builder_config` → compiler → manifest / compiled_payload → Verse Engine runtime → live Verse.

### Predefined Verse

A Rora-owned Verse product surface. [[Aesthetic Verse]] is the flagship predefined Verse.

## Connection Map

### Parent
- [[Rora Command Center]]

### Children
- [[Rora System Hierarchy]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`

### Unlocks
- Shared vocabulary for future agents.

### Risks / Gaps
- Ontology must stay synced with compiler reality.
