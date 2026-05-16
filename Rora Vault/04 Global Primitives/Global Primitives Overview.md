---
source: hybrid
type: primitive
status: partial
related:
  - [[Design Primitive]]
  - [[Action Sheet System]]
  - [[Permission Model]]
  - [[Visibility Model]]
  - [[Profile Schema]]
  - [[Setup Checklist]]
  - [[Suggested Objects]]
  - [[Activity Overview]]
  - [[Support State Visibility]]
  - [[Role-Aware Empty States]]
  - [[Invite Flow]]
  - [[Read Unread State]]
  - [[Pins And Rules]]
  - [[Member Presence Surface]]
  - [[Audit Owner Activity Feed]]
  - [[Room Stewardship]]
  - [[Mode System]]
---

# Global Primitives Overview

Global primitives are reusable product/system capabilities shared across recipes. They are not components, routes, or tables by themselves; each has concept, data/config model, runtime behavior, UI/control surface, permissions, recipe binding, implementation surfaces, and acceptance criteria.

## Current Primitive Inventory

- [[Design Primitive]]
- [[Action Sheet System]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Profile Schema]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Support State Visibility]]
- [[Role-Aware Empty States]]
- [[Invite Flow]]
- [[Read Unread State]]
- [[Pins And Rules]]
- [[Member Presence Surface]]
- [[Audit Owner Activity Feed]]
- [[Room Stewardship]]
- [[Mode System]]

## Preserved v2 Content

> This note has moved to [[Global Primitives Overview]].

New path: `04 Global Primitives/Global Primitives Overview.md`.
## Repo Evidence

- `backend-logic/verseArch/templateCompiler/compiler.cjs` — Compiler/manifest binding layer.
- `rora-frontend/src/blocks/blockPayload.js` — Runtime block registry.

## Connection Map

### Parent
- [[Rora Platform Overview]]

### Children
- [[Design Primitive]]
- [[Action Sheet System]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Profile Schema]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Support State Visibility]]
- [[Role-Aware Empty States]]
- [[Invite Flow]]
- [[Read Unread State]]
- [[Pins And Rules]]
- [[Member Presence Surface]]
- [[Audit Owner Activity Feed]]
- [[Room Stewardship]]
- [[Mode System]]

### Depends On
- [[Verse System Overview]]

### Used By
- [[Recipe Library Overview]]

### Grounded By
- [[block-registry]]
- [[recipe-state]]

### Unlocks
- Shared capability model across recipes.

### Risks / Gaps
- Primitive boundaries still need enforcement in compiler contracts.
