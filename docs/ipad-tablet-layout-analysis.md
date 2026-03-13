# iPad/Tablet Layout Analysis

Date: 2026-03-13

## Scope

This pass is a tablet-only layout/scale pass for:

- Feed
- Messages
- Verses
- Overview
- Profile

Desktop/laptop baseline must remain unchanged. Style values are not to be modified.

## Shared Shell Map

Primary shell file:

- `rora-frontend/src/main/MainShell.jsx`

Primary shell selectors:

- `.main-top-chrome`
  - fixed top chrome wrapper
  - file: `rora-frontend/src/main/MainShell.jsx`
  - css: `rora-frontend/src/main/main.css`
- `.main-top-left`
  - section title, search, inbox/create group
- `.main-top-search-wrap`
  - search surface and dropdown anchor
- `.main-top-primary-actions`
  - inbox + create button group
- `.main-top-right`
  - profile back button, browse toggle, quick access, verse settings, main settings
- `.main-top-quick-access`
  - expanded hover/focus quick access shell
- `.main-top-quick-access-compact`
  - compact dropdown version used in verses browse context
- `.main-bottom-dock`
  - fixed bottom dock wrapper
- `.main-bottom-dock-inner`
  - actual glass dock surface
- `.main-shell-stage`
  - content stage under top chrome and above dock
- `.main-section`
  - section root frame used by all main sections

Main shell behaviors already present:

- Quick access hover expansion:
  - `.main-top-quick-access`
  - keyframes `main-quick-access-expand` and `main-quick-access-collapse`
- Quick access compact dropdown:
  - `.main-top-quick-access-dropdown`
- Fixed dock overlay:
  - `.main-bottom-dock`
- Existing inbox/composer/settings logic:
  - currently triggered from `MainShell.jsx`

## Feed Map

Component:

- `rora-frontend/src/main/sections/FeedSection.jsx`

Primary structure:

- `.main-section.main-feed-section`
- `.main-feed-grid`
  - desktop two-area layout
  - feed stream + friends corner
- `.main-feed-stream`
  - main feed panel
- `.main-feed-head`
  - feed title copy
- `.main-packet-list`
  - primary feed scroll container
- `.main-joined-grid`
  - packet grid wrapper
- `.main-joined-column`
  - current two-column masonry-like split
- `.main-friends-corner`
  - current right column friends corner
- `.main-friends-list`
  - friends corner scroll container
- `.main-friend-row`
  - expandable friend row
- `.main-friend-sticky-shell`
  - sticky row head when expanded
- `.main-friend-trapdoor`
  - animated expandable content shell
- `.main-friend-trapdoor-inner`
  - internal post-history scroll area

Existing feed behaviors:

- Friends Corner expand/collapse state lives in `FeedSection.jsx`
- trapdoor animation uses:
  - `.main-friend-trapdoor`
  - `.main-friend-trapdoor.is-visible`
  - `.main-friend-trapdoor.is-open`
- media/post overlay:
  - `.main-feed-post-overlay-backdrop`
  - `.main-feed-post-overlay-shell`
- share modal:
  - `.main-feed-share-overlay`
  - `.main-feed-share-card`

Feed restructuring need:

- `@media (max-width: 1180px)` currently collapses `.main-feed-grid` to one column and drops Friends Corner into normal flow
- tablet feed needs dedicated overlay behavior for `.main-friends-corner`
- tablet feed can preserve `.main-joined-grid` / `.main-joined-column` instead of the phone fallback

## Messages Map

Component:

- `rora-frontend/src/main/messages/MessagesSection.jsx`

Primary structure:

- `.main-section.main-messages-section`
- `.main-messages-layout`
  - outer content + metadata panel layout
- `.main-messaging-core`
  - left rail + chat center layout
- `.main-messages-left`
  - DM / Look Into rail
- `.main-message-rail-tabs`
  - DMs vs Look Into toggle
- `.main-thread-list`
  - DM rail scroll container
- `.main-look-into-list`
  - Look Into rail scroll container
- `.main-messages-center`
  - active chat column
- `.main-chat-head`
  - conversation header
- `.main-chat-head-right`
  - VC controls / enter verse actions
- `.main-chat-body`
  - primary message scroll container
- `.main-look-into.main-messages-side-panel`
  - metadata inspector panel
- `.main-thread-detail-card`
  - metadata cards
- `.main-thread-rail-switch`
  - duplicated rail mode switch in side panel

Existing messages behavior:

- VC controls remain in chat head
- composer stays at bottom through `MessageComposer`
- message list scrolling is already isolated to `.main-chat-body`

Messages restructuring need:

- `@media (max-width: 1180px)` collapses `.main-messaging-core` to one column, stacking rail above chat
- tablet should keep clearer separation between rail, active thread, and metadata instead of full vertical piling

## Verses Map

Component:

- `rora-frontend/src/main/sections/VersesSection.jsx`

Primary structure:

- `.main-section.main-verses-section`
- `.main-verse-hub-head`
  - title/subtitle block
- `.main-verse-hub-grid`
  - hero + recommendation area
- `.main-verse-hero-column`
- `.main-hero-shell`
- `.main-hero-box`
- `.main-hero-title-overlay`
- `.main-hero-description-overlay`
- `.main-verse-recommendation-column`
- `.main-rec-list`
  - recommendation scroll container
- `.main-browse-side-panels`
  - browse-mode side panels

Existing verse behaviors:

- browse mode transition animation:
  - `main-browse-mode-swap`
  - `.main-verses-section.is-browse-transitioning`
- hero interactions:
  - swipe, wheel, keyboard
- quick access compact mode in top chrome already depends on verses state

Verses restructuring need:

- `@media (max-width: 1180px)` collapses `.main-verse-hub-grid`
- tablet needs a dedicated composition so hero and recommendation area do not feel crushed under top chrome

## Overview Map

Component:

- `rora-frontend/src/main/sections/OverviewSection.jsx`

Primary structure:

- `.main-section.main-overview-section`
- `.main-overview-top-row`
  - top stat pill row + edit slots trigger
- `.main-slot-edit-trigger`
- `.main-cockpit-layout`
  - orbit + detail layout
- `.main-cockpit-orbit`
  - central graph/orbit stage
- `.main-account-core`
  - center orb
- `.main-orbit-slot`
  - positioned orbit cards
- `.main-overflow-btn`
  - overflow toggle inside orbit
- `.main-cockpit-detail`
  - right detail panel
- `.main-cockpit-viewer`
- `.main-cockpit-viewer-surface`
- `.main-overview-content-scroll`
  - detail-content scroll area
- `.main-state-strip.main-state-strip-island`
  - bottom internal state strip
- `.main-slot-edit-panel`
  - modal/panel for slot editing

Existing overview behaviors:

- orbit/slot concept is position-driven through `.main-orbit-slot.slot-*`
- overflow panel attaches to detail area
- state strip already behaves like an internal island

Overview restructuring need:

- `@media (max-width: 1180px)` already stacks orbit above detail, but the orbit remains too dense for tablet
- tablet needs spatial declutter of orbit slot positions and more breathing room between orbit and detail

## Profile Map

Component:

- `rora-frontend/src/main/sections/ProfileSection.jsx`

Primary structure:

- `.main-section.main-profile-section`
- `.main-profile-grid`
  - content panel + friends panel
- `.main-profile-content-panel`
  - main profile surface scroll container
- `.main-profile-header`
- `.main-profile-heading-top`
- `.main-profile-count-row`
- `.main-profile-activity-row`
  - activity cards strip
- `.main-profile-tabs`
- `.main-profile-stream-shell`
- `.main-profile-stream`
- `.main-profile-post-row`
- `.main-profile-friends-panel`
  - FL side panel / post-focus side area
- `.main-profile-friends-head`
- `.main-profile-friends-list`
- `.main-profile-friend-row`
- `.main-profile-post-focus-list`

Existing profile behaviors:

- friends panel can collapse:
  - `.main-profile-friends-panel.is-collapsed`
  - `.main-profile-friends-collapse-handle`
- friends panel can switch to posts mode:
  - `.main-profile-friends-panel.is-posts-mode`
- content surface scroll:
  - `.main-profile-content-panel`
- friends/panel scroll:
  - `.main-profile-friends-panel`

Profile restructuring need:

- `@media (max-width: 1180px)` collapses `.main-profile-grid` to one column
- this makes the friends/FL panel become a large full-width block in document flow on tablet
- tablet needs either a contained secondary column on larger tablets or a shorter, better-bounded secondary panel on narrower tablets

## Existing Scroll Containers

Shared / shell:

- `.main-shell-stage`
  - overall page frame, but sections usually own the scroll

Feed:

- `.main-packet-list`
- `.main-friends-list`
- `.main-friend-trapdoor-inner`
- `.main-feed-post-overlay-viewport`

Messages:

- `.main-thread-list`
- `.main-look-into-list`
- `.main-chat-body`
- `.main-look-into` when metadata overflows

Verses:

- `.main-rec-list`
- browse side panels inherit section overflow rules

Overview:

- `.main-cockpit-detail`
- `.main-overview-content-scroll`
- overflow/detail subpanels

Profile:

- `.main-profile-content-panel`
- `.main-profile-friends-panel`
- nested lists inside activity cards and focused posts

## Existing Z-Index Relationships

Known important layers from `main.css`:

- `.main-top-chrome`
  - `z-index: 120`
- `.main-bottom-dock`
  - `z-index: 120`
- `.main-shell-watermark`
  - `z-index: 180`
- `.main-composer-overlay`
  - modal layer above shell
- `.main-profile-edit-overlay`
  - `z-index: 220`
- `.main-feed-post-overlay-backdrop`
  - overlay layer above section content
- `.main-top-quick-access-dropdown`
  - `z-index: 140`

Implication:

- tablet feed overlay needs a dedicated z-index above dock/content
- it should not fight composer/profile-edit/full overlays
- the dock and floating feed button must be explicitly layered relative to the new tablet friends overlay

## Existing Broad Breakpoints Affecting Tablet

Current global responsive rules in `rora-frontend/src/main/main.css`:

- `@media (max-width: 1180px)`
  - collapses:
    - `.main-feed-grid`
    - `.main-messages-layout`
    - `.main-verse-hub-grid`
    - `.main-browse-layout`
    - `.main-cockpit-layout`
    - `.main-profile-grid`
  - also collapses messages core and profile side behavior
- `@media (max-width: 920px)`
  - starts wrapping top chrome
- `@media (max-width: 760px)`
  - switches top chrome to stacked phone-style column
  - collapses feed to one column

These broad breakpoints are the main reason tablet and small-laptop behavior are mixed today.

## Containers Already Using Grid/Flex Well

Reusable existing structure:

- `.main-joined-grid` and `.main-joined-column`
- `.main-messages-layout` / `.main-messaging-core`
- `.main-verse-hub-grid`
- `.main-cockpit-layout`
- `.main-profile-grid`
- `.main-profile-count-row`
- `.main-profile-activity-row`

These mostly need tablet-specific reallocation, not rewrites.

## Containers Most Likely To Need Tablet Restructuring

- `.main-top-chrome`
- `.main-top-left`
- `.main-top-right`
- `.main-feed-grid`
- `.main-friends-corner`
- `.main-messages-layout`
- `.main-messaging-core`
- `.main-look-into.main-messages-side-panel`
- `.main-verse-hub-grid`
- `.main-cockpit-orbit`
- `.main-orbit-slot`
- `.main-profile-grid`
- `.main-profile-friends-panel`

## Implementation Direction

1. Add tablet-only media queries that target tablet characteristics rather than broad laptop widths.
2. Recompose top chrome into a continuous tablet bar without altering desktop.
3. Feed:
   - convert Friends Corner into a tablet overlay
   - add tablet floating feed button
   - keep feed itself as the dominant scroll surface
4. Messages:
   - restore clear rail/chat separation
   - convert side metadata into a more coherent tablet-safe block
5. Verses:
   - use a less cramped hero/recommendation composition on tablet
6. Overview:
   - preserve orbit concept while increasing spacing and reducing collision
7. Profile:
   - prevent FL/friends side panel from turning into an oversized block on tablet

