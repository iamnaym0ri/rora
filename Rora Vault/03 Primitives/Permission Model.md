---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Overview]]
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Room Stewardship]]
---

# Permission Model

## Definition

The primitive that maps roles to allowed actions.

## Core Roles

- Rora admin / platform support
- Verse owner
- room steward
- channel moderator
- member
- visitor/requester

## Actions

- create room
- edit room
- archive room
- delete room
- feature room
- create channel
- edit channel
- archive channel
- pin messages
- moderate messages
- configure design
- invite users
- approve requests
- assign steward
- view activity
- intervene/escalate support

## Why It Matters

Without explicit permission modeling, every recipe becomes a maze of ad-hoc if statements.

## Channel Hub Dependency

Every mode needs different permission defaults:
- Large: more delegated permissions
- Medium: more owner/mod approval
- Small: simpler owner-controlled permissions

## Future Reuse

Every recipe.

## Product-Complete Checks

- permission matrix exists
- backend enforces permissions
- frontend hides/disables invalid controls
- errors are clear
- permissions vary by mode/variant
- owner can configure allowed policy where recipe permits

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- (every variant)
- [[Room Stewardship]]
- [[Action Sheets]]
- [[Visibility Model]]
- [[Activity Overview]]
- [[Role Aware Empty States]]

### Grounded By
- [[route-map]]
- [[database-schema]]
