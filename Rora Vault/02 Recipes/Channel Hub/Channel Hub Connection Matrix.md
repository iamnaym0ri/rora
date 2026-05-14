---
source: editorial
type: recipe
status: active
related:
  - [[Large Room Network]]
  - [[Medium Managed Club]]
  - [[Small One Room World]]
  - [[Public Community Variant]]
  - [[Private Club Variant]]
---

# Channel Hub Connection Matrix

This note maps every Channel Hub concept to its parents, children, dependencies, used-by, grounding, and unlocks. Treat this as the navigation index for Channel Hub work.

## Channel Hub Overview

- Parent: [[Rora Ontology#Recipe|Recipe System]]
- Children: [[Large Room Network]], [[Medium Managed Club]], [[Small One Room World]], [[Public Community Variant]], [[Private Club Variant]], [[Creator Fan Hub Variant]], [[Friend Group Variant]], [[Study Project Group Variant]]
- Depends On: [[Rora Ontology#Verse Engine|Verse Engine]], [[Permission Model]], [[Visibility Model]], [[Action Sheets]], [[Room Stewardship]], [[Profile Schema]], [[Verse Design Profile]], [[Setup Checklist]], [[Activity Overview]], [[Role Aware Empty States]]
- Grounded By: [[recipe-state]], [[block-registry]], [[route-map]], [[database-schema]], [[component-map]]
- Unlocks: first product-grade generated Verse, primitive extraction, future recipe acceleration

## Large Room Network

- Parent: [[Channel Hub Overview]]
- Children: [[Public Community Variant]], [[Creator Fan Hub Variant]]
- Depends On: [[Room Stewardship]], [[Permission Model]], [[Visibility Model]], [[Activity Overview]], [[Action Sheets]], [[Suggested Objects]], [[Setup Checklist]], [[Support State Visibility]]
- Risk Reduced: [[Risk Recipes Become One Offs]]

## Medium Managed Club

- Parent: [[Channel Hub Overview]]
- Children: [[Private Club Variant]], [[Creator Fan Hub Variant]], [[Study Project Group Variant]]
- Depends On: [[Permission Model]], [[Visibility Model]], [[Action Sheets]], [[Setup Checklist]], [[Profile Schema]], [[Role Aware Empty States]]

## Small One Room World

- Parent: [[Channel Hub Overview]]
- Children: [[Friend Group Variant]]
- Depends On: [[Verse Design Profile]], [[Profile Schema]], [[Visibility Model]], [[Action Sheets]], [[Role Aware Empty States]], [[Setup Checklist]]

## Verse Design Profile

- Parent: Global Primitives
- Used By: [[Channel Hub Overview]], [[Creator Fan Hub Variant]], [[Friend Group Variant]], future recipes
- Depends On: [[Recipe Blueprint]], [[Mode System]]
- Grounded By: [[component-map]], [[recipe-state]]
- Unlocks: safe design personalization, stronger product differentiation

## Permission Model

- Parent: Global Primitives
- Used By: all Channel Hub modes and variants
- Depends On: role model, backend enforcement, owner controls
- Grounded By: [[route-map]], [[database-schema]]
- Unlocks: room stewardship, visibility enforcement, action sheet gating

## Visibility Model

- Parent: Global Primitives
- Used By: all rooms/channels/future objects
- Depends On: [[Permission Model]], backend access rules
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: public/private/request/invite rooms, archived rooms, hidden rooms

## Action Sheets

- Parent: Global Primitives
- Used By: [[Channel Hub v3A Strategy]], [[Setup Checklist]], [[Suggested Objects]]
- Depends On: [[Permission Model]], [[Visibility Model]], backend routes
- Grounded By: [[component-map]], [[route-map]]
- Unlocks: room create/edit, channel create/edit, invite flow, settings flow

## Setup Checklist

- Parent: Global Primitives
- Used By: [[Rora Ontology#Self-Verse|Self-Verse]] (via [[Rora Ontology]]), [[Channel Hub Overview]], future recipes
- Depends On: [[Suggested Objects]], [[Action Sheets]], backend state
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: owner activation, non-empty generated Verse

## Activity Overview

- Parent: Global Primitives
- Used By: [[Large Room Network]], [[Medium Managed Club]], Verse owner controls
- Depends On: message/read/activity tables, [[Permission Model]], [[Room Stewardship]]
- Grounded By: [[database-schema]], [[route-map]]
- Unlocks: owner monitoring, steward oversight, large-mode viability

## Profile Schema

- Parent: Global Primitives
- Used By: [[Channel Hub Overview]], member list, [[Room Stewardship]], [[Creator Fan Hub Variant]], [[Friend Group Variant]]
- Depends On: subaccount/profiledata model, recipe schema config
- Grounded By: [[database-schema]], [[component-map]]
- Unlocks: role badges, member identity, profile cards

## Role Aware Empty States

- Parent: Global Primitives
- Used By: every mode and variant
- Depends On: [[Permission Model]], [[Visibility Model]], [[Action Sheets]]
- Grounded By: [[component-map]]
- Unlocks: usable empty rooms/channels, clear onboarding, fewer dead screens

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Used By
- (every Channel Hub note links here for navigation)
