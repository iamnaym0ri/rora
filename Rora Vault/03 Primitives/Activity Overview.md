---
source: editorial
type: primitive
status: active
related:
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Channel Hub Overview]]
  - [[Channel Hub Operating Model]]
---

# Activity Overview

## Definition

The owner/steward monitoring primitive.

## Shows

- active rooms
- active channels
- new messages
- unread counts
- stale rooms
- invite/request activity
- moderation/support signals
- setup progress
- maybe growth/member activity later

## Why It Matters

The larger a Verse gets, the more the owner needs a control tower.

## Channel Hub Dependency

- Critical for [[Large Room Network]]
- Useful for [[Medium Managed Club]]
- Lightweight for [[Small One Room World]]

## Future Reuse

Any recipe with multiple spaces or objects.

## Product-Complete Checks

- owner sees cross-room activity
- room steward sees room-scoped activity
- member does not see admin-only activity
- unread/read state works
- support signals appear where appropriate
- stale/inactive rooms are identifiable

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Channel Hub Overview]]
- [[Channel Hub Operating Model]]

### Depends On
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Role Aware Empty States]]

### Grounded By
- [[route-map]]
- [[database-schema]]
