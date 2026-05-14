---
source: editorial
type: primitive
status: active
related:
  - [[Channel Hub Overview]]
  - [[Room Stewardship]]
  - [[Creator Fan Hub Variant]]
  - [[Friend Group Variant]]
  - [[Permission Model]]
---

# Profile Schema

## Definition

The recipe-defined identity model for how users appear inside a Verse.

Controls what profile fields exist, what fields are shown in member lists/cards, what fields are editable, profile density, how role badges/status appear, how identity differs by recipe.

## Default Channel Hub Profile

- username/display name
- profile picture
- status line
- role badge
- mini bio optional

## Variants

- username_only
- minimal_avatar
- social_card
- text_identity
- full_profile

## Why It Matters

Different Verses need different identity weight. A tiny friend group does not need the same profile model as a large public network.

## Channel Hub Dependency

- member list
- room steward display
- channel moderator display
- role-aware empty states
- invite/request review
- creator fan hub identity

## Data Strategy

Use existing subaccount/profiledata JSON first. Promote fields to tables later only if indexing/search/sorting requires it.

## Product-Complete Checks

- recipe declares profile schema
- default profile renders in member rail/cards
- role badges display correctly
- owner/steward/member roles are visually clear
- profile editing respects schema

## Connection Map

### Parent
- Global Primitives

### Used By
- [[Channel Hub Overview]]
- [[Room Stewardship]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]

### Depends On
- [[Permission Model]]

### Grounded By
- [[database-schema]]
- [[component-map]]
