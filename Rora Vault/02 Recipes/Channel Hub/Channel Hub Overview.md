---
source: editorial
type: recipe
status: active
related:
  - [[Channel Hub v2 Current State]]
  - [[Channel Hub Not Product Complete Until]]
  - [[Channel Hub v3A Strategy]]
  - [[Channel Hub Operating Model]]
  - [[Channel Hub Connection Matrix]]
---

# Channel Hub Overview

## Core Promise

A Verse recipe for creating a room-based community where rooms are separate but connected under one Verse identity.

## Core Model

Verse → Room → Channel → Message

Plain-language product: a Channel Hub Verse creates a room-based social world where multiple conversation spaces can exist under one Verse identity.

Rooms are separate but connected. They are not independent Discord servers by default.

Metaphor:
- Verse = world / constitution / shared identity / support boundary
- Room = district / lounge / club / table inside the world
- Channel = conversation stream inside the room
- Message = activity

## Why This Recipe Matters

Channel Hub is the first serious self-Verse recipe. It is not only a chat/community feature. It is the proving ground for the reusable primitives that future recipes need.

Channel Hub exposes the hard questions: What is a Verse owner allowed to control? What is a room? Who owns a room? Can members create rooms? Can rooms be public, private, request-based, hidden, or archived? How does the Verse owner monitor all rooms? How does the room steward operate without becoming a separate server owner? How does support/moderation attach to a generated Verse? How does design customization work safely? How does profile identity vary by recipe? How do onboarding/setup tasks become reusable? How do suggested objects work? How do action sheets become reusable? How does the same recipe scale from tiny room to large network?

If Channel Hub solves these cleanly, Rora gets reusable primitives for future recipes. If Channel Hub remains a one-off, future recipes become harder and Rora turns into a pile of bespoke template hacks.

Channel Hub is both a recipe AND a primitive-extraction lab.

## Current State

See [[Channel Hub v2 Current State]] for what shipped.
See [[Channel Hub Not Product Complete Until]] for the gap list.
See [[Channel Hub v3A Strategy]] for the next milestone.
See [[Channel Hub Operating Model]] for roles and control matrix.
See [[Channel Hub Connection Matrix]] for full dependency map.

## Modes

- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]

## Variants

- [[Public Community Variant]]
- [[Private Club Variant]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]
- [[Study Project Group Variant]]

## Required Primitives

- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Role Aware Empty States]]
- [[Support State Visibility]]

## Connection Map

### Parent
- [[Rora Current State]]

### Children
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]
- [[Public Community Variant]]
- [[Private Club Variant]]
- [[Creator Fan Hub Variant]]
- [[Friend Group Variant]]
- [[Study Project Group Variant]]

### Depends On
- [[Rora Ontology]]
- [[Verse Design Profile]]
- [[Profile Schema]]
- [[Room Stewardship]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Action Sheets]]
- [[Setup Checklist]]
- [[Activity Overview]]
- [[Role Aware Empty States]]

### Grounded By
- [[recipe-state]]
- [[block-registry]]
- [[route-map]]
- [[database-schema]]
- [[component-map]]

### Unlocks
- first product-grade generated Verse
- reusable primitive extraction
- future recipe acceleration

### Risks Reduced
- [[Risk Rora Too Horizontal Too Early]]
- [[Risk Recipes Become One Offs]]
- [[Risk UX Lags Behind Architecture]]
