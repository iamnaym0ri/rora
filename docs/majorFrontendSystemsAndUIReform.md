# Codex Prompt

## Rora Main Redesign - Final Execution Pass

Execute the full Rora Main redesign now.

Do not treat this as an architecture pass.
Do not re-audit older phases.
Do not reopen settled backend/domain design unless a small glue fix is required to complete the redesign.

Assume already complete and available:

* joined-verse content packet contract
* frontend/backend renderer registry foundations
* look-into message summary contract
* verse metadata registry
* state panel registry
* subaccount cockpit foundation
* profile/privacy foundation
* presence foundation
* connector foundation
* saved-content domain
* friends-corner backend contract
* browse-mode verse stats contract
* Main frontend already uses `/rora/main`
* Main/Verse boundary is established and must remain intact
* Verse components must not be reused inside Main

This pass is primarily:

* full frontend transformation
* interaction execution
* renderer implementation
* root-shell redesign
* section-by-section blueprint-faithful UI build
* backend glue only where required to finish the product correctly

---

## Global execution rules

### 1) Final target

Transform Rora Main so it becomes visually and structurally unrecognizable relative to its current state and faithful to the supplied blueprints.

### 2) Main/Verse boundary

* `roraArch` = Main
* `verseArch` = Verse
* no direct Verse component reuse in Main
* no broad Verse refactors
* no destabilization of Aesthetic Verse

### 3) Rendering model

All verse-origin rendering inside Main must use:

* packet contracts
* renderer registry
* verse metadata registry
* per-verse widget/state registry

Do not bypass these with ad hoc one-off rendering logic unless required as a local fallback.

### 4) Unfinished verse fallback rule

Only Aesthetic Verse is fully operational.
For non-operational or partially defined verses:

* use metadata-driven hero/background/font/theme
* use generic-but-verse-skinned widgets/cards where deep verse-native rendering is unavailable
* do not block redesign execution because unfinished verses are incomplete
* maintain structural faithfulness to blueprint even if some verse-specific internals are shallow

### 5) Root-shell invariants

The following must be root-owned overlay chrome across all sections:

* top-left nav/search/mail strip
* top-right verse-settings and Main-settings circles
* bottom-center section navigation
* blurred background for top and bottom shell chrome by default
* if section background is black, blur resolves visually against black
* if section background is image-based, blur remains visible and intentional
* section content must never own, reposition, push, or reflow these chrome elements

This is non-negotiable.

### 6) Section-switching behavior

* section switches remain inside Main shell
* browse mode is a Verse Hub override/state mode, not hard route replacement
* profile-open-from-friend is a content override with back behavior, not chaotic route churn
* look-into interaction can enter the verse after prompt and land directly in verse messaging surface

### 7) Visual fidelity rule

Follow blueprint structure faithfully.
Do not copy sketch awkwardness literally if polished execution improves usability while preserving layout intent.

---

## Renderer families to implement

Implement renderer families, not just one packet renderer.

At minimum support these renderer groups:

1. joined-verse content packet renderers
2. verse-native unread summary widgets for Look Into
3. verse-native recommendation widgets in Verse Hub
4. verse-native subaccount slot widgets in Overview
5. verse-native subaccount detail/state panels in Overview
6. verse-aware hero/browse presentation wrappers
7. generic verse-skinned fallback widgets/cards for unfinished verses

Populate frontend renderer registry/component mappings accordingly.

Aesthetic Verse should receive the strongest renderer fidelity.

---

# SECTION 1: FEED

## Layout

* large dominant left box = joined-verse feed
* right scrollable box = Friends Corner
* blueprint structure must be matched closely

## Joined-Verse Feed

Consume:

* `GET /rora/main/feed/joined-verses?limit=<n>&before=<cursor>`

Render:

* vertical sequence of verse-origin content cells
* each cell clearly separated as its own packet/cell
* each cell styled according to origin verse through Main’s renderer system
* do not flatten them into one Main card style
* Aesthetic-origin packets should visually reflect Aesthetic-style assumptions
* Tech-origin packets should feel longform/tech-native
* other verses use metadata-driven or verse-skinned fallback renderers

Must support:

* pagination using cursor / nextCursor
* save/unsave action using saved-content domain
* save state visible on packets
* share action if contract exposes it
* clear verse attribution
* friend tagging / origin identity if available
* black fallback if no background/image styling is relevant

Do not mix non-content events into this feed.

## Friends Corner

Consume:

* `GET /rora/main/friends-corner`
* `GET /rora/main/friends-corner/:friendId/posts?limit=<n>&before=<cursor>`
* `POST /rora/main/friends-corner/:friendId/seen`

Render:

* right-side widget-like friend rows
* row shows Main account identity
* row shows unseen/new Main-native activity count if present
* row has dropdown behavior
* box supports scrolling

Behavior:

* if unseen activity exists, expanding row shows newest unseen activity first and older content below
* if no unseen activity and user expands, show older Main-native posts separated/grouped by date
* if friend never posted on Main, show exact empty-state equivalent of:

  * `(username) hasn’t posted anything on their profile`
* if profile picture is clicked, render the friend’s profile in the main area with back-button restoration of previous state
* when relevant, mark seen through backend endpoint

If current backend response does not include comment/like summaries for expanded friend posts and you can add it with small backend glue, do so.
Do not bring verse-origin content into Friends Corner.

---

# SECTION 2: MESSAGES

## Layout

* left = DM/group rows
* center = conversation area
* right = Look Into block
* must visually align with blueprint
* target interaction language is Discord-like, with your blueprint’s framing

## Main Messaging UI

Use existing Main messaging backend and deepen UI execution.

Implement:

* left column of DM/group cells
* center single-message-stream chat layout
* media/images/gifs render above text when applicable
* chat should feel like a real message stream, not stacked generic cards
* better grouping/spacing behavior closer to Discord than to feed cards
* stronger loading/empty/error states
* group creation UI if backend supports it
* VC affordances/area should look actively prepared, not dead “coming soon” junk

## Look Into panel

Consume:

* `GET /rora/main/messages/look-into`

Render:

* verse-native styled unread summary widgets/rows
* show verse identity, unread count, last message preview only
* prioritize unread verses visually
* use verse-specific styling through registry/metadata, not generic rows

Interaction:

* click row -> prompt user whether to enter that verse
* if accepted, navigate into that verse and land directly in its messaging surface/DM area
* after real reading in verse, unread state should naturally resolve through existing logic

This panel is a bridge, not a full message renderer.

## VC

Do not build live VC transport.
Do:

* expose prepared UI affordances if backend/session foundation supports them
* keep room for future “start call / join call / pending” semantics
* make the area feel intentionally prepped

---

# SECTION 3: VERSE HUB

Two modes:

1. default hub mode
2. browse mode

## Default hub mode

Core structure:

* large joined-verses hero/carousel area
* recommendation widget column
* dynamic section background based on focused verse
* default background black if none

Consume:

* `/rora/main/verses/hub`
* `/rora/main/verses/metadata`
* recommendation endpoints/data already present
* `/rora/main/verses/likes`
* `/rora/main/verses/feedback`
* browse stats/metadata as needed

Implement:

* joined-verse hero carousel with hero image
* title indicating user joined verses
* overlay Enter button
* visible verse description box
* verse-specific display font/class from metadata
* focused verse changes section background when appropriate

Recommendation column:

* scrollable widget list
* each widget must feel like the verse it represents
* clicking widget updates large display/preview state
* recommendation reason/why visible where available
* supports click/join/enter/dismiss/undismiss feedback flows
* public like state integrated where relevant

Default mode should feel like recommendation theater + joined-verse command surface.

## Browse mode

Triggered by browse-library button.
This is a same-section override/state mode. Not a route replacement.

Consume:

* `GET /rora/main/verses/browse`
* `GET /rora/main/verses/browse-stats`
* `GET /rora/main/verses/browse-stats/:verseKey`
* metadata registry
* verse like endpoints

Layout:

* hero image box
* description box
* lower-right stats/details box
* title uses verse font/class
* whole section background uses verse hero background image
* join button visible
* public like heart visible
* carousel arrows move between verses
* same toggle button exits browse mode and restores previous Verse Hub state

Stats/details box should surface browse metrics like:

* public likes
* member counts
* recent activity/traffic-style metrics
* any V1 browse metrics from backend

If hero/background assets are missing:

* use registry fallback
* otherwise black/default fallback

---

# SECTION 4: OVERVIEW / COCKPIT

Transform Overview into the constellation/cockpit layout.

## Core structure

* center circle = Main account
* 5 visible orbit slots for subaccounts
* overflow `+N` behavior below/near center when subaccounts > visible slots
* right-side detail box
* bottom state-strip inside detail box
* edit/reorder mode for slot assignment

Consume:

* `GET /rora/main/cockpit`
* panel registry endpoints / local mirrors
* cockpit action endpoints
* overview aggregates if still useful

## Visible slots

Implement:

* exactly 5 visible orbit slots
* main account circle visually anchors constellation
* each visible slot shows verse-specific subaccount widget
* slot cards must adapt to verse-specific orientation/data shape
* label each widget with `{Verse Name} Sub Account`
* if fewer than 5 subaccounts, empty slots remain visibly empty
* if more than 5 subaccounts, show `+N` overflow button
* if no overflow, no more button

## Overflow

* clicking `+N` reveals remaining subaccounts as widget-style rows in the right-side area or equivalent overflow panel consistent with blueprint intent

## Right-side detail box

* clicking a subaccount widget renders that subaccount detail into the large right box
* render verse-aware detail, not generic metadata dump
* use verse-specific registry/capability metadata
* top-right ellipsis/more menu present
* standard exposed destructive/control action = deactivate
* hard delete must not be normal user action

Deactivate flow:

* confirmation overlay
* ask duration
* ask reason
* then execute deactivate
* deactivated subaccounts show red dot/indicator semantics
* if backend needs tiny glue for storing/reusing duration/reason and it is safe, add it

## State strip

* bottom mini-strip in detail box must be driven by per-verse state panel registry
* icons count and meaning vary by verse
* clicking icons swaps the rendered state in the detail area
* Aesthetic Verse should expose its actual available state set from registry
* unfinished verses can use generic verse-skinned placeholder panels driven by registry

## Edit/reorder mode

* provide an explicit mode/control for choosing which subaccounts occupy visible slots
* wire to cockpit slot-update semantics

This section must feel like a true subaccount command deck, not a stats page.

---

# SECTION 5: PROFILE

Transform profile into a Steam-like blurred-profile surface.

## Core visual target

* whole section background is banner/background image when available
* main profile content box blurred
* right-side friends list box blurred
* default background black when no image exists

Consume:

* `GET /rora/main/profile/:userId`
* saved content endpoints
* presence endpoints
* connector endpoints
* Main-native content retrieval
* privacy-aware profile aggregation

## Main profile content box

Must include:

* large pfp
* standout username hierarchy
* name
* bio
* one-row counts:

  * friends
  * subaccounts
  * joined verses
  * content

## Activity widget row

Self-view:

* verse activity
* connector activity
* friends activity

Outsider/friend view:

* only two widgets
* friends activity hidden
* remaining widgets use wider/more metadata-rich layout

Friends activity:

* self only
* if multiple friend-activity items exist, carousel auto-rotates every 5 seconds

Connector activity:

* consume foundation/contracts
* do not fake full integrations beyond what exists

## Content / Saved switch

Below widgets:

* tab/switch between `{username} content` and `Saved`

Content tab:

* show Main-native posts/tweets
* mixed stream separated/grouped by date

Saved tab:

* show saved content from both Main-native and joined-verse feed origins
* render verse-origin saved items through renderer system
* respect privacy:

  * visible to friends by default
  * self-only if settings changed

## Friends list box

Right side:

* friend rows with identity
* Discord-like status dots:

  * green active
  * orange idle
  * black inactive
  * red dnd

Also implement:

* collapsible mode into thin vertical strip showing pfp + status only

Presence must use actual presence data foundation.
If minor backend glue is required to make friend list presence consumption cleaner, do it.

## Self vs outsider handling

Respect profile privacy rules exactly:

* public counts visible
* banner/background visible
* friends activity hidden from non-self
* saved content visibility per privacy settings

---

# ROOT CHROME / SETTINGS SYSTEMS

## Top chrome

One combined root-level shell bar in code, visually separated:

* left: Main title/search/mail zone
* right: verse settings + Main settings icons

Verse settings:

* settings affecting subaccounts / verse-system-level behavior as a whole

Main settings:

* settings affecting Main/platform as a whole

Do not merge them into one muddy drawer.

## Bottom nav

* blurred background
* centered
* fixed/overlayed
* sections switch cleanly without layout ownership by content

---

# Background/image rules

Sections with image backgrounds:

* Verse Hub
* Profile
* any verse-focused state where metadata demands it

Rules:

* use metadata registry / asset registry first
* if named assets exist in assets folder and metadata/fallback supports them, use them
* if nothing available, fall back to black
* chrome blur must remain visible above backgrounds

---

# Backend glue allowed in this pass

Allowed if needed to complete faithful UI execution:

* small response-shape additions
* presence wiring into friend surfaces
* comment/like summary additions for Friends Corner expansion
* deactivate duration/reason storage if missing
* tiny connector/profile aggregation glue
* no broad backend rewrites
* no Verse architecture changes

Use existing Claude-built systems as source of truth. Extend only where necessary to faithfully execute the blueprint.

---

# Priority order

1. root shell chrome + section frame
2. renderer-family implementation
3. feed joined-verse packets + Friends Corner
4. messages + Look Into
5. Verse Hub default mode + browse mode
6. Overview / cockpit
7. Profile
8. final interaction polish / edge states / fallback behavior

If tradeoffs appear, preserve:

* blueprint structural fidelity
* root chrome invariants
* cross-verse rendering model
* overview cockpit concept
* profile privacy correctness
* Main/Verse boundary

---

# Success criteria

After this pass:

* Main looks completely transformed
* every section matches the blueprint structure faithfully
* joined-verse feed works through verse-native packet rendering in Main
* Friends Corner works as Main-only friend dropdown system
* Messages feel Discord-like and include Look Into verse bridge
* Verse Hub feels theatrical and metadata-rich
* Overview feels like a subaccount constellation cockpit
* Profile feels Steam-like and privacy-correct
* root shell chrome is overlayed and stable
* Main feels like a living shell around the platform, not a generic dashboard

---

# Required final report

Return a concrete implementation report with:

1. renderer families/components implemented
2. feed implementation details
3. friends-corner implementation details
4. messages/look-into implementation details
5. Verse Hub + browse mode implementation details
6. overview/cockpit implementation details
7. profile implementation details
8. root shell chrome implementation details
9. backend glue changes made
10. remaining gaps or deferred items

---

# Final directive

Use the built backend/contract rails.
Do not re-architect.
Execute the redesign faithfully and aggressively.
Make Rora Main match the blueprint-defined shell while preserving Main/Verse separation and respecting unfinished-verse fallback behavior.
