---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Not Product Complete Until]]
  - [[Channel Hub v3A Strategy]]
  - [[Setup Checklist]]
  - [[Suggested Objects]]
  - [[Permission Model]]
---

# Action Sheets

## Definition

Reusable create/edit/settings/invite modal/sheet surfaces triggered by intents.

## Examples

- create room sheet
- edit room sheet
- invite sheet
- create channel sheet
- edit channel sheet
- room settings sheet
- channel settings sheet
- design profile sheet
- request approval sheet

## Why It Matters

Recipes need many actions. If each action is implemented as a one-off modal, Rora becomes messy fast. Action Sheets become the standard UI/control primitive for mutating Verse objects.

## Channel Hub Dependency

Many missing Channel Hub v2 features are action sheet failures:
- invite sheet UI
- channel create/edit sheets
- chatroom/room create/edit sheets
- settings sheets
- suggested-channel accept wiring

See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe requiring object creation/editing.

## Product-Complete Checks

- sheets open from correct intents
- sheets validate input
- sheets call backend routes
- success updates local UI
- failure shows clear errors
- permissions are enforced
- sheets are reusable across objects

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub v3A Strategy]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- (every mode and variant)

### Depends On
- [[Permission Model]]
- [[Visibility Model]]

### Grounded By
- [[component-map]]
- [[route-map]]

### Unlocks
- working invite flows
- working channel create/edit
- working room create/edit
- setup checklist task completion
- suggested object acceptance

### Risks Reduced
- [[Risk UX Lags Behind Architecture]]
- [[Risk Recipes Become One Offs]]
