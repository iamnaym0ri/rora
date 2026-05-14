---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Not Product Complete Until]]
  - [[Activity Overview]]
  - [[Large Room Network]]
  - [[Channel Hub Overview]]
  - [[Permission Model]]
---

# Support State Visibility

## Definition

The primitive that shows whether support/moderation systems are attached, active, degraded, or requiring owner/admin attention.

## Why It Matters

Rora's promise includes infrastructure and support. Owners need to see when support systems are attached and what they mean.

## Channel Hub Dependency

v2 had supportState direction, but real support-state plumbing is incomplete. See [[Channel Hub Not Product Complete Until]].

## Future Reuse

Every recipe with owner/admin controls.

## Product-Complete Checks

- owner sees support state
- admin/support can intervene
- support status is grounded in backend data
- UI does not fake operational status

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Activity Overview]]
- [[Large Room Network]]
- [[Channel Hub Overview]]

### Depends On
- [[Permission Model]]
