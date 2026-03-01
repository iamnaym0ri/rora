# Claude Code Prompt

## Rora Main Redesign - Foundation / Contracts / Registry / Cross-System Prep Pass

Execute the first pass for a major Rora Main redesign.

This pass is not the final UI transformation.
This pass is the deep system-preparation layer required before the UI-heavy implementation pass.

Primary responsibility:

* backend/domain contracts
* registry systems
* data models
* cross-system boundaries
* privacy/state semantics
* Main ↔ Verse integration rails
* foundation for later UI execution

A later Codex pass will consume this work and execute the final redesign.

---

## Scope

Target:

* `roraArch`
* Main frontend-supporting domain/config/registry work
* Main ↔ Verse relationship

Do not do:

* final large UI rewrite
* broad Verse refactor
* Verse monolith cleanup
* direct Verse component reuse in Main
* destabilization of Aesthetic Verse

---

## Core redesign intent

Rora Main is becoming a richer shell around the platform.

New target surfaces:

* joined-verse feed with verse-native rendering via packet contract + renderer registry
* Main-only friends corner for friend content/activity
* Main messaging with “Look Into” verse unread summaries
* Verse Hub redesign with hero/background metadata, browse mode, recommendation widgets, public verse likes
* Overview redesign into subaccount cockpit / constellation
* Steam-like profile redesign with banner/background and blur surfaces
* root-level shell chrome overlay (top bar, bottom nav, dual settings entry points)

This pass must create the system foundation for those surfaces.

---

## Non-negotiable decisions

1. Cross-verse content in Main uses **packet contracts + renderer registry**

   * no direct Verse component rendering in Main
   * no architecture violations via shared UI reuse

2. Joined-verse feed includes **only joined-verse content packets**

   * no mixed announcement/activity cards there

3. Friends Corner includes **only Main-native friend content**

   * if no unseen content, show older Main content by date
   * if none exists, show `(username) hasn’t posted anything on their profile`

4. “Look Into” panel in Messages shows for each joined verse:

   * verse-native widget styling
   * verse name
   * unread count
   * preview of the last message only
   * prompt to enter verse on interaction
   * if accepted, navigate into verse and load its messaging surface directly
   * unread verses prioritized

5. VC is **foundation-only**

   * build backend/contracts/prep needed for later near-plug-and-play implementation
   * do not implement full VC now

6. Verse metadata uses a **real backend/frontend registry**
   Must support:

   * display name
   * verse font/class identity
   * hero image reference
   * hero background reference
   * description
   * traffic/public stats source
   * recommendation metadata
   * browse-mode metadata
   * defaults/fallbacks if assets missing

7. Verse “like” is:

   * public popularity signal
   * recommendation signal

8. Subaccount delete semantics:

   * implement/support **deactivate**
   * hard delete deferred or high-friction/admin-level only

9. Per-verse state panel registry is approved
   Must define:

   * icons
   * labels
   * keys
   * data source keys
   * render capability metadata
   * per-verse state availability

10. Profile privacy rules:

* saved content visible to user’s friends by default
* saved content can be made private/self-only via settings
* friends activity widget visible only to self
* joined verse count visible to outsiders
* subaccount count visible to outsiders
* content count visible to outsiders
* banner/background visible to outsiders

11. Connectors do not exist yet

* build foundation/contracts if full implementation is too large
* same for presence

12. Presence does not exist yet

* define model/foundation first
* if full live presence too large, build backend/data prep now

13. Final UI pass will be faithful to blueprint structure with polished execution
    This pass prepares that, not finalizes visuals.

---

## Absolute constraints

* preserve `roraArch` = Main, `verseArch` = Verse
* strengthen relationship without collapsing domains
* do not destabilize Aesthetic Verse
* do not broadly modify Verse runtime behavior
* touch Verse only where boundary-safe and necessary for Main integration
* Main must not render Verse components directly

---

## Primary objectives

### 1) Build joined-verse content packet contract

Create explicit contract for content packets sent from verses to Main.

Must support:

* verse identity
* content identity
* packet type / render variant
* media/text/stats/action payload shape as needed
* deep-link/navigation target back into verse if relevant
* enough metadata for future Main renderer registry to style faithfully by verse
* packet origin separation by verse

Requirements:

* do not over-normalize away verse uniqueness
* do not under-structure into renderer chaos
* future Main feed must be able to render verse-origin content faithfully from this contract

---

### 2) Build renderer registry foundation

Create the foundation layer for future Main rendering selection.

Must support:

* mapping verse types to render identity
* mapping packet/widget/state types to render metadata
* future frontend selection of verse-native cards/widgets
* registry/config structure usable by later UI pass

Do not implement final visual rendering. Build the registry/config foundation.

---

### 3) Build verse message summary / “Look Into” contract

Create backend/data contract for joined-verse unread summary widgets.

Must support:

* joined verse identity
* unread count
* preview of latest/last unread message summary
* priority ordering for unread verses
* navigation target for enter-verse-and-open-messaging flow

Main is not rendering full verse messaging here. This is a summary/bridge contract only.

---

### 4) Build verse metadata registry

Create or formalize a real verse metadata registry.

Must support:

* verse id/key
* display name
* font/class identity
* hero image reference
* hero background reference
* description
* public popularity metadata support
* recommendation/display metadata
* browse-mode metadata
* joined-mode metadata
* fallback behavior if assets missing

This registry must be usable later by:

* Verse Hub
* browse mode
* recommendation widgets
* joined-verse feed renderer selection
* Look Into widgets
* subaccount cockpit identity framing

---

### 5) Strengthen verse recommendation / public like foundations

Prepare backend/contracts for:

* public verse likes/favorites as visible stat
* like as recommendation signal
* browse-mode and hub-mode popularity usage
* recommendation-facing metadata and reasonability

Do not build new ML. Tighten architecture and state for later UI and recommendation consumption.

---

### 6) Deepen subaccount cockpit foundations

Strengthen backend/contracts for Overview redesign.

Must support:

* subaccount snapshot cards
* slot/display semantics
* default/current/pinned/deactivated state
* last-used / last-event / activity metadata
* overflow subaccounts beyond visible slots
* per-subaccount action semantics
* safe deactivate flow
* deferred/high-friction delete stance
* right-side subaccount detail render box data

Goal: make Overview redesign possible without future frontend inventing state relationships.

---

### 7) Build per-verse state panel registry

Create system for Overview right-side detail box to render per-verse mini-states.

Registry must define:

* panel icons
* panel labels
* panel keys
* data source keys
* render capability metadata
* per-verse panel availability

Example: Aesthetic Verse may expose messages/activity/tracker; other verses expose different states.

This must be systemized, not scattered conditional logic.

---

### 8) Build profile aggregation + privacy foundations

Strengthen backend/contracts for profile redesign.

Must support:

* banner/background visibility
* public counts
* saved-content visibility rules
* self vs outsider view semantics
* friend-list and presence exposure rules
* friends-activity widget privacy rules
* content vs saved toggle support
* activity widget models:

  * verse activity
  * connector activity
  * friends activity

Build data contracts and privacy rules, not final visuals.

---

### 9) Build connector activity foundations

Connectors are a new feature area.

If full implementation too large, create proper foundation:

* data/storage prep if needed
* account-linkage contract direction
* activity slot/summary contract
* placeholder strategy
* architecture for later integrations (Spotify, game presence, etc.)

Do not fake full integrations if not appropriate.

---

### 10) Build presence system foundations

Presence does not yet exist.

Create:

* presence model/status definitions
* storage/read/update approach
* friend-facing visibility rules
* semantics for:

  * active
  * idle
  * inactive
  * do-not-disturb
* future feed into profile friends list and other social surfaces

If full live presence is too large, still build the model/backend direction now.

---

### 11) Tighten Main ↔ Verse relationship around new systems

Strengthen:

* content packet delivery boundary
* unread summary boundary
* subaccount/value-sharing boundary
* verse metadata alignment
* Main as control plane / Verse as experience plane

Do not destabilize the operational verse.
Do not leak Verse internals into Main.

---

### 12) Prepare the later UI pass

Where final implementation is deferred, leave:

* explicit contract
* expected data shape
* capability definitions
* registry/config structures
* hooks/documentation for Codex execution pass

Goal: later pass should consume, not rediscover.

---

## Disallowed work

* final full UI transformation
* direct Verse component reuse in Main
* broad Verse refactor
* Aesthetic Verse destabilization
* monolith cleanup campaign
* heavy ML introduction
* full VC if foundation is the correct scope
* connector overreach if foundation is the correct scope

---

## Success criteria

This pass succeeds if, afterward:

* joined-verse feed packet contract exists
* renderer registry foundation exists
* Look Into unread-summary contract exists
* verse metadata registry exists
* verse like/public popularity + recommendation foundation exists
* subaccount cockpit contracts are stronger
* per-verse state panel registry exists
* profile/privacy foundations are ready
* presence/connector foundations exist
* Main ↔ Verse relationship is stronger without destabilizing active Verse
* later Codex pass can mostly execute rather than architect

---

## Required final report

Return a structured report with:

1. new contracts/systems introduced
2. joined-verse feed packet work
3. renderer registry foundation work
4. verse message summary / Look Into work
5. verse metadata registry work
6. subaccount cockpit/state panel work
7. profile/privacy foundation work
8. presence/connector foundation work
9. Main ↔ Verse relationship changes
10. what the next Codex UI pass should execute directly
11. intentionally deferred areas

Make it concrete and implementation-specific.

---

## Final directive

Lay the rails for the redesign.
Build the deep system layer the UI transformation depends on.
Keep Main and Verse separated.
Strengthen their relationship.
Make the next Codex pass primarily execution, not architecture.
