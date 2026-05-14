---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Overview]]
  - [[Action Sheets]]
  - [[Suggested Objects]]
  - [[Room Stewardship]]
  - [[Permission Model]]
---

# Visibility Model

## Definition

The primitive that controls who can see, join, access, or discover a social object.

## States

- public
- members-only
- invite-only
- request-to-join
- hidden
- archived

## Applied To

- Verse
- room
- channel
- future boards/collections/posts/events

## Why It Matters

Visibility is foundational for community structure. It affects discovery, access, invites, moderation, onboarding, and member expectations.

## Channel Hub Dependency

- public rooms
- invite-only rooms
- request-based rooms
- hidden/mod-only rooms
- archived rooms
- channel-level visibility

## Future Reuse

Every recipe with social objects.

## Product-Complete Checks

- visibility state stored in DB/config
- backend enforces access
- UI labels visibility clearly
- invite/request flows respect visibility
- archived objects are not active but remain referenceable
- hidden objects do not leak to unauthorized users

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- (every mode and variant)
- [[Action Sheets]]
- [[Suggested Objects]]
- [[Room Stewardship]]

### Depends On
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[route-map]]
