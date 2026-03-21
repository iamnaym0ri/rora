You are implementing the FIRST PASS of the iPad / tablet-only redesign for the Aesthetic Verse UI in the Rora codebase.

This is NOT a laptop redesign.
This is NOT a general responsive cleanup.
This is NOT the postFocus redesign pass yet.

Your job is to create a distinct iPad/tablet Aesthetic Verse UI variant that preserves all existing laptop behavior and styling unless a change is explicitly scoped below.

==================================================
PRIMARY GOAL
==================================================

Create a proper iPad / tablet Aesthetic Verse experience that is visually and behaviorally distinct from the laptop UI, without altering the laptop UI in the slightest.

The laptop Aesthetic Verse is already considered done.
Do not “improve” desktop.
Do not refactor desktop styling.
Do not reuse shared classes in a way that changes desktop rendering.
If needed, create separate tablet-only wrappers, tablet-only classnames, tablet-only variants, and tablet-only layout logic.

You must first inspect the repo and identify the current Aesthetic Verse structure, including:
- verse shell / navbar
- feed wrapper
- aesthetic discovery block
- aesthetic tracker block
- profile overlay / user display overlay
- explore section
- private messages section
- boards section
- any current tablet/iPad branching
- any current section navigation logic
- any current post viewer / post focus flows
- current search behavior

Then implement the first-pass redesign below.

==================================================
CRITICAL NON-NEGOTIABLE CONSTRAINT
==================================================

DO NOT TOUCH LAPTOP UI.

That means:
- no visual regressions on laptop
- no desktop class changes unless guarded behind tablet-only selectors/variants
- no “shared cleanup” that changes desktop layout
- if necessary, duplicate tablet layout wrappers instead of mutating desktop ones

Use a clear tablet-only strategy such as:
- separate tablet-specific classes
- separate variant props
- separate wrapper components
- breakpoint-gated rendering branches
- separate CSS blocks scoped only to iPad/tablet layout

Preserve existing logic wherever possible.
This is primarily a layout/navigation/UI restructure pass, not a business-logic rewrite.

==================================================
SCOPE OF THIS PASS
==================================================

This pass covers:
1. iPad/tablet Aesthetic Verse shell and navigation
2. top navbar functional redesign
3. feed page cleanup for tablet
4. left drawer redesign for aesthetic discovery
5. right-side draggable aesthetic tracker entry + mini widget + full tracker overlay
6. bottom section navbar for tablet
7. tablet section pages for:
   - feed
   - chats/private messages
   - explore
   - boards placeholder
   - profile
8. user/content unified search behavior in navbar
9. profile overlay behavior from user search results
10. board/post navigation from profile overlay/profile section

This pass does NOT cover:
- full feed postFocus redesign
- major backend logic rewrites
- changing laptop explore/profile/tracker design
- redesigning boards section beyond placeholder and navigation plumbing
- redesigning post breakdown logic
- changing existing follow/like/comment/save/hide logic
- changing profile layout design itself
- changing related-content layout in postFocus
- any laptop UI restyling

==================================================
DESIGN INTENT SUMMARY
==================================================

Tablet Aesthetic Verse should feel like a true middle-tier experience:
- not a compressed laptop UI
- not a stretched phone UI
- more spacious, touch-friendly, and sectioned
- overlays centered and intentional
- drawers feel designed for tablet
- bottom section nav anchors the whole verse experience
- feed remains the core section
- aesthetic discovery becomes a left drawer
- aesthetic tracker becomes a right-side draggable/floating affordance
- profile becomes either:
  - a centered overlay when opened from search result
  - a full section when opened from the tablet bottom nav

==================================================
PHASE 1 — ANALYZE CURRENT IMPLEMENTATION
==================================================

Before editing, inspect and map:
- which files render the Aesthetic Verse shell
- current tablet/iPad detection or breakpoints
- current top navbar component
- current AestheticDiscoveryBlock / discovery panel
- current aesthetic tracker block/overlay
- current explore rendering path
- current profile overlay/profile section rendering path
- current chat/DM rendering path
- current boards rendering path
- current search bar behavior
- current post hide flow
- current profile board click flow
- current profile post click flow

Produce an internal implementation plan grouped by:
- shell/layout changes
- navbar/search changes
- drawer/tracker changes
- bottom nav and section routing
- profile/search overlay changes
- best-effort private messages tablet pass
- deferred work

Then continue implementation without stopping.

==================================================
PHASE 2 — TABLET-SPECIFIC SHELL
==================================================

Create a tablet-only Aesthetic Verse shell/layout variant.

Requirements:
- use tablet/iPad-only rendering branch or variant
- preserve laptop shell untouched
- overall tablet shell should support:
  - top navbar
  - main section content area
  - left discovery drawer
  - right tracker drag region / widget
  - bottom section nav
  - centered overlays over darkened/blurred background

Feed remains default section.

Do not redesign feed postFocus in this pass.
If feed post click behavior currently exists, leave the core behavior intact unless needed for routing compatibility.
The dedicated postFocus redesign comes later.

==================================================
PHASE 3 — TOP NAVBAR (TABLET ONLY)
==================================================

Keep the navbar visually the same as the current laptop/top design concept, but scaled/refined for tablet sizing.

Layout order:
- far left: title
- next: search bar
- right: activity button
- right: settings button
- far right: verse exit button

IMPORTANT:
- remove the profile/pfp button from the top navbar in tablet mode only
- profile access will move to the bottom section nav

Do not restyle laptop navbar.
Tablet navbar only.

--------------------------------------------------
SEARCH BAR REDESIGN
--------------------------------------------------

In tablet Aesthetic Verse, the navbar search bar becomes a unified search entry for:
- users
- content

Rules:
- searching users requires the query to begin with `@`
- searching content does NOT begin with `@`
- example content searches:
  - goth dress
  - scene aesthetic
  - soft girl
- example user search:
  - @missMakim4

Behavior:
1. search bar click/focus reveals recent search history
2. show top 5 latest searches
3. history can contain:
   - users
   - content
4. user history items must keep the `@` prefix
5. when query begins with `@`, content history/results disappear and only user results/history remain
6. user search results/history should display like the provided reference:
   - pfp
   - display name
   - username below
7. content search results/history should have a clean tablet-styled list/card treatment
8. preserve existing search logic where possible, extend it rather than replacing blindly

You must inspect current search implementation and wire this cleanly.

--------------------------------------------------
USER SEARCH RESULT CLICK
--------------------------------------------------

When a user result is clicked:
- open the user profile in a centered overlay
- background should darken and/or blur
- profile design/layout itself remains unchanged from the existing design
- preserve existing follow/message/etc logic
- this is a layout/presentation change only

Overlay-specific adjustments:
- top title should say: `{displayName} Profile`
- remove the expand button (desktop/laptop-only behavior)
- keep the X close button
- preserve the rest of the profile content design

==================================================
PHASE 4 — PROFILE OVERLAY / PROFILE SECTION NAVIGATION RULES
==================================================

There are two profile contexts in tablet mode:

1. SEARCH RESULT PROFILE
- opened as a centered overlay
- uses the existing profile design
- title becomes `{displayName} Profile`
- no expand button
- keep close X

2. PROFILE SECTION FROM BOTTOM NAV
- opens as a full tablet section/page
- same design/layout as existing profile design
- do not redesign the profile itself
- only adapt sizing/responsiveness to tablet width/height
- maintain the same visual structure as the reference image

No logic changes to profile actions.
Only layout/presentation/routing changes.

--------------------------------------------------
PROFILE -> BOARD CLICK BEHAVIOR
--------------------------------------------------

When a board is clicked inside:
- profile overlay
- or profile section

Then:
- navigate to the Boards section/page
- render that specific board there
- the board page should show:
  - board title at top
  - board contents in a masonry layout below

When a post inside that board is clicked:
- render an Instagram-style one-column vertical viewer
- user scrolls downward through posts
- the clicked post must be first in the sequence
- the rest follow after in array order

--------------------------------------------------
PROFILE -> POST CLICK BEHAVIOR
--------------------------------------------------

When a post in the profile grid is clicked:
- render an Instagram-style one-column vertical viewer
- clicked post is first
- user scrolls downward through the rest

This is NOT the dedicated feed postFocus redesign.
This is a section/page viewer flow for profile/board-origin post browsing.

==================================================
PHASE 5 — FEED PAGE (TABLET ONLY)
==================================================

The Aesthetic Feed page remains the default tablet section.

Keep:
- overall feed identity
- masonry feed
- general feed concept

Refine for tablet:
- breathing room
- spacing
- touch comfort
- header simplification

In tablet feed header:
- keep only the centered title
- remove the old explore button on the left
- remove the old post and hide buttons on the right

Those actions move elsewhere:
- Explore becomes a bottom section nav destination
- Post moves into the left discovery drawer header
- Hide becomes a long-press contextual action on posts

--------------------------------------------------
LONG PRESS HIDE
--------------------------------------------------

In tablet feed:
- long-pressing a post should open a contextual action menu
- for now this menu only needs the existing Hide action
- preserve hide logic exactly
- this is only a new entry point for the existing action

==================================================
PHASE 6 — LEFT DISCOVERY DRAWER (TABLET ONLY)
==================================================

The old tablet/laptop-like left panel should become a proper tablet left drawer.

Open trigger:
- a left-side floating/drawer trigger on the feed shell as described in the schematic

Drawer behavior:
- animated open/close
- tablet-friendly width
- not raw/unformatted like current state

Content:
- this drawer contains Aesthetic Discovery content WITHOUT the old search bar
- the old discovery search bar is removed in tablet mode because search is now merged into the navbar
- preserve discovery/filter logic
- preserve aesthetic filter content
- style the filters to match the current laptop aesthetic filter styling as closely as possible, but tablet-fitted

Drawer header:
- far left: title
- far right: post button

Use the reference intent from the provided image:
- clean discovery list
- title + post action row
- filters below

Post button behavior:
- preserve existing post/open composer logic
- no business logic change
- only move its entry point here for tablet mode

==================================================
PHASE 7 — RIGHT-SIDE TRACKER DRAG REGION / MINI WIDGET / FULL OVERLAY
==================================================

Tablet mode should have a right-side invisible drag region:
- thin width
- extends from below navbar to bottom of screen
- acts as the home for the Aesthetic Tracker button/widget interaction
- should feel like a draggable/floating affordance region

The visible button/icon:
- star icon
- tablet-only
- sits within this right-side affordance system

Behavior rules:
1. single click on tracker button:
   - open mini tracker widget

2. single click on mini tracker widget:
   - collapse back to tracker button

3. double click on tracker button:
   - open full tracker overlay directly

4. double click on mini tracker widget:
   - open full tracker overlay

Mini widget:
- small rectangular widget
- should show:
  - lately pulse
  - current/lately aesthetic
  - small helpful metadata
- use best judgment for the internal mini layout
- keep it informative but light

Full tracker:
- open as a centered overlay
- background darkened/blurred
- tablet-optimized overlay layout
- preserve tracker logic
- this is still the Aesthetic Tracker, just not the raw laptop panel pasted into tablet
- improve spacing, readability, and overlay framing for tablet
- do not redesign its core logic or meaning

==================================================
PHASE 8 — BOTTOM SECTION NAV (TABLET ONLY)
==================================================

Add a tablet-only bottom section navbar.

Design intent:
- use the same design language as the provided bottom nav reference
- blurred / transparent background
- floating bar feel
- tablet-friendly touch targets

This bottom nav replaces scattered top/feed controls with section-based navigation.

Required section destinations:
- Boards
- Chats / Private Messages
- Feed / Home / Aesthetic Feed
- Explore
- Profile

Use a sensible icon mapping.
Preserve existing verse feel.

Behavior:
- clicking each icon navigates to that section/page
- feed/home returns to feed section
- profile opens profile section
- explore opens explore section
- chats opens private messages section
- boards opens boards section

Do not affect laptop UI navigation.

==================================================
PHASE 9 — PRIVATE MESSAGES SECTION (TABLET ONLY, BEST EFFORT)
==================================================

When the bottom nav Chats button is clicked:
- open the private messages section/page

Instruction:
- adapt the existing private messages UI to tablet to the best of your ability
- make it usable, polished, and tablet-appropriate
- do not do a huge redesign
- do not touch laptop UI
- preserve logic
- this is a best-effort first pass only
- make it good enough for refinement later

==================================================
PHASE 10 — EXPLORE SECTION (TABLET ONLY)
==================================================

When the bottom nav Explore button is clicked:
- open Explore as its own full section/page
- do NOT overlay or override the feed in the old way

Requirements:
- keep existing Explore layout concept
- polish it for tablet sizing and spacing
- preserve logic
- preserve existing laptop UI
- this is a tablet section page now, not a feed replacement hack

==================================================
PHASE 11 — BOARDS SECTION (TABLET ONLY)
==================================================

Boards has two modes in this pass:

1. DIRECT BOARDS SECTION NAV CLICK
- show a placeholder boards section/page
- do not invent final boards UX
- keep it clearly marked as placeholder / temporary

2. BOARD SELECTED FROM PROFILE
- navigate to boards section
- render the actual selected board
- show:
  - board title
  - masonry layout of board contents
- clicking a post in that board opens the vertical Instagram-style one-column scroll viewer described earlier

This is an iPad-only addition for now.
Do not change laptop boards behavior unless strictly required and safely scoped.

==================================================
PHASE 12 — TABLET-ONLY STYLING STRATEGY
==================================================

You must create tablet-only styling isolation.

Examples of acceptable approach:
- `.aesthetic-verse--tablet`
- `.aesthetic-feed--tablet`
- `.aesthetic-tablet-shell`
- tablet-only wrapper components
- breakpoint-gated CSS blocks
- tablet-only variants in components

Avoid:
- mutating shared desktop selectors
- broad global CSS edits that can leak into laptop
- removing existing laptop layout assumptions

Preserve existing design language:
- same vibe
- same aesthetic identity
- cleaner spacing
- cleaner hierarchy
- more touch-appropriate composition

==================================================
PHASE 13 — EXPLICITLY DEFERRED / DO NOT DO YET
==================================================

Do NOT implement the feed postFocus redesign yet.
That will be a separate pass.

Specifically:
- do not redesign the top half of feed post click/post focus view yet
- do not try to solve the whole clicked-post experience from the feed in this pass
- only do what is required for the new tablet shell, routing, section nav, profile overlay/section, board viewer, and tablet interaction model

Also do not:
- redesign laptop profile
- redesign laptop tracker
- redesign laptop discovery
- redesign laptop explore
- refactor the entire verse architecture unless absolutely required

==================================================
PHASE 14 — VERIFICATION
==================================================

After implementation:
1. verify laptop UI is unchanged
2. verify tablet/iPad layout activates only for intended breakpoints/conditions
3. verify all new tablet nav routes/section switches work
4. verify navbar search supports:
   - content search
   - @user search
   - mixed history model
   - user-only filtering when query starts with @
5. verify user result click opens centered profile overlay
6. verify profile section renders correctly from bottom nav
7. verify profile board click routes to boards section with board contents
8. verify profile/grid post click opens the vertical one-column viewer with clicked post first
9. verify discovery drawer works and no longer contains the old search bar
10. verify tracker button/widget/full overlay behavior
11. verify long-press hide entry works without changing hide logic
12. verify explore/chats/boards/profile sections are reachable from bottom nav
13. verify desktop/laptop UI has no regression

Run realistic repo commands:
- frontend build
- any relevant lint/typecheck/test commands
- targeted static verification if full test coverage is absent

Do not claim something works unless you verified it.

==================================================
PHASE 15 — REPORT
==================================================

Write a report to:
docs/reports/aesthetic-verse-ipad-pass1-report.md

Report must include:

# Aesthetic Verse iPad Pass 1 Report

## 1. Summary
- what was implemented
- what remains deferred
- whether laptop UI was kept untouched

## 2. Files Inspected
- list important files and their role

## 3. Changes Implemented
Group by:
- shell/layout
- navbar/search
- discovery drawer
- tracker interactions
- bottom section nav
- profile overlay/section
- boards/profile post viewer flow
- explore/chats tablet pass
- tablet-only styling isolation

## 4. Desktop Safety Check
- explain how laptop UI was protected
- exact files/selectors/branches used to isolate tablet changes

## 5. Verification
- commands run
- builds/tests run
- manual/static checks performed

## 6. Deferred Work
- explicitly note that feed postFocus redesign is not part of this pass
- note anything approximate/best-effort, especially chats and boards placeholder

## 7. Risks / Follow-up Notes
- anything likely to need polish in the next pass

==================================================
DONE WHEN
==================================================

This task is only done when:
- tablet-only Aesthetic Verse pass 1 is implemented
- laptop UI is not changed visually/behaviorally
- the new tablet shell/navigation/search/profile/tracker/drawer behavior exists
- boards placeholder exists for direct nav
- profile-origin board navigation exists
- profile-origin post viewer flow exists
- explore and chats are reachable as tablet sections
- report is written
- feed postFocus redesign is intentionally left for the next pass

Final instruction:
Think like a UI systems engineer doing a strict tablet-variant implementation.
Be conservative with shared code.
When in doubt, isolate tablet changes rather than “improving responsiveness” globally.
