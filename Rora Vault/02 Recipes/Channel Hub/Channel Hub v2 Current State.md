---
source: editorial
type: recipe
status: active
related:
  - [[Channel Hub Not Product Complete Until]]
  - [[Channel Hub v3A Strategy]]
  - [[Channel Hub Overview]]
  - [[block-registry]]
  - [[database-schema]]
---

# Channel Hub v2 Current State

## What v2 Added

Channel Hub v2 added real substrate:

- verse_chat_channels table
- channel_id message scoping
- verse_chat_channel_reads
- verse_setup_tasks
- first-class channel APIs
- read/write policy enforcement
- SELECT_CHANNEL intent
- dedicated blocks:
  - verseStrip
  - memberList
  - restrictedComposer
  - suggestedChannels
  - rewritten chatroom rail
  - channel list
  - empty/setup/drawer blocks
- tokenized verse-channel-hub.css
- themeTokens
- navigationModel
- supportState
- firstRunTasks
- Playwright tests

## v2 Status Claim vs Truth

The v2 report claimed: "COMPLETE / READY FOR USER MANUAL RETEST"

Manual testing showed that claim was too optimistic. The core layout and substrate improved, but many controls were still incomplete or only intent surfaces.

## Current Truth

Channel Hub v2 is not finished. It should be treated as "core layout/substrate improved enough to build on," not as a product-complete recipe.

See [[Channel Hub Not Product Complete Until]] for the gap list.
See [[Channel Hub v3A Strategy]] for the next milestone direction.

## Connection Map

### Parent
- [[Channel Hub Overview]]

### Children
- [[Channel Hub Not Product Complete Until]]
- [[Channel Hub v3A Strategy]]

### Grounded By
- [[block-registry]]
- [[database-schema]]
- [[migration-log]]
- [[route-map]]
- [[component-map]]
