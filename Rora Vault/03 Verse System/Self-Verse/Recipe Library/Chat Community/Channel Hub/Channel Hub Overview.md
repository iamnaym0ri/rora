---
source: hybrid
type: recipe
status: broken
related:
  - [[Chat Community Archetype]]
  - [[Channel Hub Runtime Gap Report]]
  - [[Design Primitive]]
---

# Channel Hub Overview

Channel Hub, user-facing as Room Network, is one active self-Verse recipe under [[Chat Community Archetype]]. It is not a platform root.

## Placement

Rora Platform → [[Verse System Overview]] → [[Self-Verse System]] → [[Recipe Library Overview]] → [[Chat Community Archetype]] → Channel Hub Recipe.

## Product Promise

A Discord-inspired but Rora-native chatroom Verse where a Verse contains chatrooms, chatrooms contain channels, and messages are scoped by Verse/chatroom/channel.

## Current Runtime Truth

Structural shell is mostly present, but live channel routing is broken. Live rooms do not currently deliver live `channels[]` to the frontend; UI falls back to manifest-baked starter channels without live IDs; `activeChannelId` becomes null; fetch/send collapses to room-level chat.

## Active P0

- Restore live room → channel payload contract.
- Restore channel-scoped message fetch/send.
- Wire invite/create/edit/suggested/action-sheet intents.
- Align client composer restrictions with backend policies.

## Required Global Primitives

- [[Design Primitive]]
- [[Action Sheet System]]
- [[Permission Model]]
- [[Visibility Model]]
- [[Profile Schema]]
- [[Setup Checklist]]
- [[Suggested Objects]]
- [[Activity Overview]]
- [[Role-Aware Empty States]]
- [[Invite Flow]]
- [[Read Unread State]]
- [[Pins And Rules]]
- [[Member Presence Surface]]
- [[Support State Visibility]]

## Modes

- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]

## Variants

- [[Public Community]]
- [[Private Club]]
- [[Creator Fan Hub]]
- [[Friend Group]]
- [[Study Project Group]]

## Repo Evidence

- `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs` — Defines `channel_hub` recipe and starter structures.
- `backend-logic/verseArch/verseService.js` — Seeds rooms/channels and implements channel handlers.
- `rora-frontend/src/blocks/features/channelListBlock.jsx` — Channel list UI and selection intent.
- `/home/iamnaym0ri/projects/rora-archives/docs-reports-older-than-one-week-2026-06-24/docs/reports/channel-hub-current-functionality-gap-analysis-2026-05-14.md` — Current runtime gap report.

## Connection Map

### Parent
- [[Chat Community Archetype]]

### Children
- [[Channel Hub Product Contract]]
- [[Channel Hub Current Runtime State]]
- [[Channel Hub Runtime Gap Report]]
- [[Channel Hub Implementation Handoff]]
- [[Large Room Network]]
- [[Medium Managed Club]]
- [[Small One Room World]]

### Depends On
- [[Design Primitive]]
- [[Action Sheet System]]
- [[Permission Model]]
- [[Visibility Model]]

### Used By
- [[Recipe Library Overview]]

### Grounded By
- [[recipe-state]]
- [[block-registry]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- First product-grade generated chat Verse if runtime contract is repaired.

### Risks / Gaps
- Runtime currently presents channel-shaped UI without live channel-scoped messages.
