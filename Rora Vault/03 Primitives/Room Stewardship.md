---
source: editorial
type: primitive
status: active
related:
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Channel Hub Overview]]
  - [[Public Community Variant]]
---

# Room Stewardship

## Definition

The primitive that lets a room have a delegated operator without making the room a separate Verse or separate server.

A room steward can manage a room inside Verse-approved boundaries.

## Steward Controls

- edit room name/topic/glyph/banner
- manage channels in room
- approve room requests
- invite users if allowed
- moderate messages in room
- set room-level pins/rules
- archive/request archive if allowed

## Why It Matters

Large/medium Channel Hub modes need distributed operation. A Verse owner cannot manually control every room in a large network.

## Important Distinction

- Verse owner controls the world.
- Room steward controls a district inside the world.
- Steward authority is delegated and bounded.

## Channel Hub Dependency

- Critical for [[Large Room Network]]
- Useful for [[Medium Managed Club]]
- Often optional/unnecessary for [[Small One Room World]]

## Future Reuse

Any recipe with subspaces: boards, clubs, collections, groups, project areas, events.

## Product-Complete Checks

- owner can assign/remove steward
- steward can perform allowed room actions
- steward cannot exceed Verse policy
- UI shows who the steward is
- activity overview shows steward-operated rooms
- permission failures are clear

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Public Community Variant]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Activity Overview]]
