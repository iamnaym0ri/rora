---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Overview]]
  - [[Activity Overview]]
  - [[Permission Model]]
  - [[Visibility Model]]
  - [[Action Sheets]]
---

# Role Aware Empty States

## Definition

Contextual blank/empty UI states based on role and permissions.

## Examples

- Owner sees: "Create your first room"
- Room steward sees: "Create a channel for this room"
- Member sees: "No messages yet, start the conversation"
- Visitor sees: "Request access"
- Unauthorized user sees: "This room is private"

## Why It Matters

Generated Verses will often begin empty. Empty states are not decorative; they are onboarding and control surfaces.

## Channel Hub Dependency

Critical because rooms/channels/messages may all be empty at creation.

## Future Reuse

Every recipe.

## Product-Complete Checks

- each empty state matches user role
- actionable users get actions
- non-actionable users get explanation
- empty states do not show impossible actions
- empty states vary by mode/variant

## Connection Map

### Parent
- Global Primitives

### Used By
- (every mode and variant)
- [[Channel Hub Overview]]
- [[Activity Overview]]

### Depends On
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Profile Schema]]

### Grounded By
- [[component-map]]
