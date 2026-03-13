CODEX COMMANDER SCRIPT — iPad/Tablet Layout Pass V1 (Feed Blueprint + Global Declutter)
Authoritative intent: THIS PASS IS ABOUT LAYOUT AND SCALE ONLY.
DO NOT TOUCH VISUAL STYLE.

MISSION
Implement an iPad/tablet layout pass for Rora Main using the provided screenshots + feed blueprint as the source of truth.
This pass is focused on:
- structure
- spatial arrangement
- scrolling behavior
- overlays
- responsive sizing
- breakpoint behavior
It is NOT a style pass.

NON-NEGOTIABLE RULES
1) STYLE IS SACRED.
   DO NOT change, edit, normalize, tokenize, replace, tweak, or “improve” ANY of the following:
   - colors
   - gradients
   - backgrounds
   - blur / backdrop-filter
   - opacity
   - shadows
   - borders / border colors
   - glow
   - visual polish values
   - transparency values
   - existing animations, unless explicitly required to preserve/reposition them in the new layout
2) DESKTOP/LAPTOP BASELINE MUST REMAIN UNTOUCHED.
   - Do not alter laptop and larger behavior.
   - This pass applies ONLY to iPad/tablet widths.
3) MOBILE PHONE LAYOUT IS OUT OF SCOPE.
   - Do not create the final phone layout system in this pass.
   - It is acceptable to prevent catastrophic overflow on very small widths, but do not redesign phone.
4) THIS IS A LAYOUT / SCALE / RESPONSIVE PASS ONLY.
   - Think: grid, flex, minmax, widths, heights, spacing, positioning, overflow, stacking, sticky/fixed/absolute rules.
   - Do NOT think: recolor, re-theme, simplify blur, reduce translucency, token cleanup.
5) ALL EXISTING COMPONENT FUNCTIONALITY MUST REMAIN.
   - Existing click behavior
   - Existing open/close behavior
   - Existing quick access expansion behavior
   - Existing friends corner behavior
   - Existing settings behavior
   - Existing create button behavior
   - Existing section navbar behavior
   Only their PLACEMENT/CONTAINER STRUCTURE may change under tablet breakpoints.

PRIMARY BREAKPOINT SCOPE
This pass is for iPads and tablets only.

Use tablet-only media ranges, for example:
- Tablet portrait + general tablet: 768px to 1023px
- Tablet landscape / larger tablet: 1024px to 1365px ONLY IF needed and ONLY when it is clearly still tablet behavior
IMPORTANT:
- Desktop/laptop baseline already exists and must not be changed.
- Prefer to keep all tablet-specific rules isolated in dedicated media queries.
- Do not let tablet rules leak into desktop.

==================================================
PHASE 0 — ANALYSIS FIRST (MANDATORY, BEFORE CHANGING CODE)
==================================================

Before editing anything, inspect the actual codebase and produce an implementation map in a report:
Create/update:
- docs/ipad-tablet-layout-analysis.md

In that analysis report, identify:
A) Main shell/page structure for:
   - Feed
   - Messages
   - Verses
   - Overview
   - Profile
B) The actual components/containers/selectors responsible for:
   - top navbar / top chrome
   - right-side island / quick access island
   - main section body
   - friends corner
   - bottom section navbar / dock
   - content panels/cards
C) Existing animation/function hooks related to:
   - quick access expansion
   - friends corner behavior
   - any section dock animation
D) Existing scroll containers on each page
E) Existing z-index relationships
F) Which containers already use grid/flex and which need restructuring

The analysis must map actual selectors/classes/files before implementation.
Do not guess. Read the code first.

==================================================
PHASE 1 — TABLET FEED PAGE IMPLEMENTATION (PRIMARY TASK)
==================================================

SOURCE OF TRUTH
Use the user-provided feed blueprint as authoritative behavior for the tablet feed page.

DESIRED TABLET FEED LAYOUT
The tablet feed page must behave as follows:

----------------------------------------
1. TOP NAVBAR STRUCTURE
----------------------------------------
On tablet, the feed page top navbar becomes ONE continuous full-width bar.
There is NO separate right-side visual island outside the navbar.

Inside the navbar:
- Left/main group:
  - section title/name (e.g. Rora.Feed)
  - search bar
  - inbox button
These three must live in their own internal div/group inside the navbar.

- Far right of navbar:
  - quick access button
This quick access button must still expand/collapse exactly as it already does today.
Its function and animation must remain intact.
Only placement changes.

Tablet navbar requirements:
- stretches from left to right
- preserves current visual style and height as much as possible
- uses responsive width distribution
- must not visually collide with other content
- must not create the clutter seen in current tablet screenshots

----------------------------------------
2. FEED BODY STRUCTURE
----------------------------------------
Below the navbar is the main feed region.
This region should:
- start directly beneath the navbar
- stretch down toward the bottom of the screen
- contain the joined-verse feed
- preserve a 2-column post grid on tablet, matching the blueprint intent
- use responsive sizing (not brittle hardcoded widths)
- use space efficiently on iPad/tablet
- remain scrollable as the primary content surface

IMPORTANT:
- The post feed remains the main content focus.
- Two-column feed should be preserved for tablet feed page, unless code constraints force a fallback on the narrowest tablet width.
- Prefer CSS grid/flex that grows/shrinks cleanly across tablet widths.

----------------------------------------
3. SECTION NAVBAR / SECTION DOCK
----------------------------------------
The section navbar at the bottom remains an overlay.
This behavior should persist across sections in tablet layout.

Requirements:
- it is overlaid above the feed content
- feed content scrolls underneath it
- it remains visually locked in place
- it preserves current blur/styling exactly
- it should stay in the same conceptual location as the blueprint
- it must not become part of the normal document flow

This dock is second-highest z-index on the page.
Only the side panel overlay should sit above it.

----------------------------------------
4. FLOATING LEFT FEED BUTTON (NEW TABLET LAYOUT ELEMENT)
----------------------------------------
On the left side of the feed page, there is a floating overlay button.
This is the button shown in the feed blueprint.

Requirements:
- it sits in its own invisible overlay container
- it has blurred background exactly in the same visual language as the bottom section navbar
- it slowly “dances” / drifts / subtly animates within its overlay area
- animation should be slow, smooth, and not distracting
- when clicked:
  - it opens the left sidebar overlay
  - then the floating button disappears smoothly
- when the sidebar overlay closes:
  - the floating button returns smoothly
  - its slow idle animation resumes

This is a new layout element for tablet feed only.
Its visual styling must borrow existing blur/glass language, not invent new style.

----------------------------------------
5. LEFT SIDEBAR OVERLAY / FRIENDS CORNER
----------------------------------------
When the floating left button is clicked, a left overlay panel opens.

This overlay panel is where Friends Corner now lives on tablet.
Friends Corner is no longer permanently placed to the right like desktop feed.

Overlay panel requirements:
- highest z-index on tablet feed page
- sits above feed content and above the bottom section navbar
- opens smoothly
- closes smoothly
- preserves the existing Friends Corner functionality exactly
- only placement/container context changes

Inside the overlay panel:
Top row:
- title: FriendsCorner
- on the opposite side:
  - Create button
  - Verse Settings button
  - Main Settings button
These are the buttons relocated from the previous top-right island behavior.

Below:
- Friends Corner content exactly as it already functions
- no functional redesign
- only container/layout adaptation

Overlay close control:
- on the middle-right edge of the overlay, place a close arrow/button pointing left
- clicking it closes the overlay smoothly
- then the floating feed-side button reappears

----------------------------------------
6. Z-INDEX / LAYERING RULES
----------------------------------------
Tablet feed layering order must be:

Highest:
1) Left sidebar overlay / Friends Corner overlay
2) Bottom section navbar (dock overlay)
3) Floating left feed button overlay
4) Main feed content/posts

The navbar remains top chrome and should remain stable, but this layering relationship must be respected within the page composition.

----------------------------------------
7. SCROLL BEHAVIOR
----------------------------------------
Tablet feed must have coherent scroll behavior.
Do not allow multiple chaotic competing scroll containers.

Preferred behavior:
- main feed content scrolls
- bottom dock stays fixed/overlaid
- navbar stays stable
- friends corner overlay handles its own internal scroll if needed
- floating left button remains positioned in overlay space, not part of the content scroll

Use:
- min-height: 0
- min-width: 0
- overflow discipline
- fixed/sticky/absolute/flex rules carefully

==================================================
PHASE 2 — TABLET DECLUTTER PASS FOR OTHER MAIN SECTIONS
==================================================

Even though detailed blueprints were not provided for every page, use the feed redesign intent as the structural guide and declutter the following tablet pages:

- Messages
- Verses
- Overview
- Profile

IMPORTANT:
This is a DECLUTTER / COHERENCE pass, not a full redesign.
Do not invent new visual design.
Do not overreach.

GLOBAL TABLET DECLUTTER RULES FOR THESE PAGES
1) Top navbar should follow the NEW tablet feed navbar pattern:
   - one continuous top bar
   - internal left group for:
     - section title/name
     - search bar
     - inbox
   - quick access button on far right inside that same bar
   - preserve quick access functionality and animation
2) Bottom section navbar should remain an overlay in the same conceptual spot as feed
   - fixed/overlaid
   - content scrolls under it
   - same style, no style edits
3) Existing “right island clutter” should be collapsed or repositioned into coherent tablet-safe layout areas
4) Existing sections should be rearranged so they are readable and not piled on top of each other
5) Preserve existing functionality, only improve spatial arrangement

SECTION-SPECIFIC DECLUTTER INTENT

----------------------------------------
A. MESSAGES (TABLET DECLUTTER ONLY)
----------------------------------------
Current state is cluttered.
Tablet declutter goals:
- maintain top navbar pattern
- ensure DM/LookInto tab controls are coherent and readable
- ensure conversation/thread area is clearly separated from metadata blocks
- ensure composer stays usable and not crushed
- ensure buttons like start/join/plus/refresh don’t overlap unpredictably
- use sane vertical stacking where needed
- preserve all current logic and VC controls
- no color/style edits

Do NOT do a final mobile redesign.
Just make the tablet version readable, structured, and non-overlapping.

----------------------------------------
B. VERSES (TABLET DECLUTTER ONLY)
----------------------------------------
Current state is visually nice but structurally cluttered.
Tablet declutter goals:
- maintain top navbar pattern
- preserve verse card visual style exactly
- make hero/card area readable and not cramped under top chrome
- keep recommendation panel coherent and properly placed
- avoid awkward squeezing between large hero card and side panel
- restructure into a readable tablet composition
- preserve current interactions

----------------------------------------
C. OVERVIEW (TABLET DECLUTTER ONLY)
----------------------------------------
Current state is clearly too dense for tablet.
Tablet declutter goals:
- maintain top navbar pattern
- stop cards from visually colliding with the central profile orb/network layout
- preserve the core concept of the overview graph/relationship layout
- make the page legible on tablet, even if this means more vertical breathing room
- do not redesign the concept, just declutter and space it coherently
- keep edit slots / controls accessible and readable

----------------------------------------
D. PROFILE (TABLET DECLUTTER ONLY)
----------------------------------------
Tablet declutter goals:
- maintain top navbar pattern
- keep profile header readable
- keep stats row readable
- keep activity cards readable and non-squished
- prevent the lower FL panel / side feature area from becoming a giant awkward block in document flow
- reposition/contain it more coherently for tablet if possible
- preserve all profile interactions and current styling

==================================================
PHASE 3 — RESPONSIVE IMPLEMENTATION RULES
==================================================

These rules are mandatory.

1) USE RESPONSIVE STRUCTURE, NOT FRAGILE HARDCODED PIXELS
- Prefer:
  - width: 100%
  - max-width
  - minmax()
  - clamp()
  - flex-basis
  - grid-template-columns with responsive fractions
  - gap/padding values that scale within tablet range
- Avoid brittle hardcoded widths/heights unless absolutely necessary for one small control.

2) TABLET RANGE ONLY
- Put all major structural changes behind tablet media queries.
- Do not modify desktop/laptop baseline structure.
- Do not accidentally leak tablet overrides into desktop.

3) DO NOT TOUCH STYLING VALUES
- no changes to:
  - colors
  - background values
  - blur
  - opacity
  - borders
  - shadows
- Layout only.

4) KEEP EXISTING ANIMATIONS/FUNCTIONS
- If a component already expands/collapses or animates, preserve it.
- Reposition the component, do not remove its behavior.

5) IF YOU MUST ADD NEW TABLET-ONLY STRUCTURAL WRAPPERS
- Keep them minimal
- Keep naming clear
- Document them
- Do not use them to re-theme the app

==================================================
PHASE 4 — IMPLEMENTATION APPROACH
==================================================

A) First do analysis and selector mapping from real code.
B) Then implement tablet feed as the primary structured redesign.
C) Then do lighter declutter pass for messages, verses, overview, and profile.
D) Keep all desktop snapshots/baseline safe.
E) Add new tablet Playwright coverage if possible.

==================================================
PHASE 5 — TESTING / VERIFICATION
==================================================

Before finalizing, run:
- npm run build
- existing desktop visual tests if present
- targeted tablet visual tests if you add them

Create/update screenshots/tests for tablet-sized viewports where practical.
At minimum, verify manually in code-driven viewport emulation for:
- feed
- messages
- verses
- overview
- profile

Use tablet viewport targets such as:
- 768x1024
- 820x1180
- 834x1194
- 1024x768
as appropriate

Desktop baseline requirement:
- existing desktop/laptop layout must remain unchanged

==================================================
PHASE 6 — REQUIRED REPORT
==================================================

Write/update:
- docs/ipad-tablet-layout-pass-v1.md

Include:
1) The actual selectors/components identified in analysis
2) What structural wrappers/positioning changes were introduced
3) How tablet feed now maps to the blueprint
4) What declutter adjustments were made for:
   - Messages
   - Verses
   - Overview
   - Profile
5) Confirmation that NO style values were changed
6) Any limitations / places where a full dedicated blueprint is still needed later

FINAL REMINDER
You are NOT redesigning the visual identity.
You are NOT fixing colors.
You are NOT changing blur.
You are NOT changing opacity.
You are NOT touching desktop baseline.
You ARE reorganizing tablet structure so the current design language survives coherently on iPads/tablets.

Execute carefully.