---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Not Product Complete Until]]
  - [[Channel Hub Overview]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Suggested Objects]]
---

# Setup Checklist

## Definition

The first-run owner guidance primitive. Tells the owner what needs to be done to make a newly generated Verse usable.

## Examples

- configure design
- create first room
- create starter channels
- write rules
- invite first members
- choose visibility
- assign steward
- review support settings

## Why It Matters

A generated Verse must feel ready-to-use, but owners still need lightweight activation steps. Setup Checklist turns blankness into guided launch.

## Channel Hub Dependency

Channel Hub v2 has firstRunTasks/verse_setup_tasks direction but setup-task server wiring is incomplete. See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe.

## Product-Complete Checks

- checklist appears for owner
- tasks map to real actions
- tasks complete when backend state changes
- checklist does not show to users who cannot act
- mode/variant-specific tasks exist
- setup task state persists

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every mode)

### Depends On
- [[Suggested Objects]]
- [[Action Sheets]]
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[route-map]]
