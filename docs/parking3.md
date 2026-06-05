AESTHETIC VERSE MOBILE UI - PHASE 8A
MASS UI/UX VISUAL POLISH + ICON COMPLETION + ALIGNMENT PASS
EXECUTOR: CLAUDE CODE

AUTHORITATIVE SOURCES TO INGEST FIRST:

1. Aesthetic Verse Mobile UI Blueprint
   - File: Aesthetic Verse Codex Blueprint.md
   - This is the engineering/product source of truth.

2. Aesthetic Verse Design Gallery
   - File: Aesthetic Verse Design Gallery (standalone).html
   - This is the visual/design source of truth from Claude Design.
   - Open it in a browser and compare the implementation against it visually.
   - Do not treat it as decorative context.

3. Phase 1-7 reports:
   - phase1 shell/nav report
   - phase2 feed/explore report
   - phase3 post focus report
   - phase4 composer report
   - phase5 messages report
   - phase6 profile/boards/activity/tracker/settings report
   - phase7 final QA report
   - phase7 blueprint compliance matrix
   - phase7 design compliance matrix
   - phase7 bugfix log

4. User-provided screenshots from manual local testing:
   - Feed screen
   - Explore screen
   - Messages inbox
   - Profile / You screen
   - Profile Boards tab
   - Room chat detail
   - DM chat detail
   - Post Focus with empty related strip
   - Post Focus with related strip

These screenshots are part of the QA input. Do not ignore them just because automated tests passed.

============================================================
PHASE PURPOSE
============================================================

This is a mass visual polish phase.

The Aesthetic mobile UI is already functionally built and Phase 7 GREEN.
This phase is about making it look and feel product-grade.

Primary goals:

1. Replace the current dark-brown / sepia base tone with a near-black neutral base.
2. Add missing icons to all icon buttons and ambiguous controls.
3. Fix alignment issues across all phone surfaces.
4. Fix awkward spacing, compressed cards, cramped rows, and weak hierarchy.
5. Make every screen feel visually coherent with the Design Gallery.
6. Improve UX clarity without changing product architecture.
7. Preserve all backend/API/Supabase/recipe/payload contracts.
8. Preserve all Phase 1-7 behavior and tests.
9. Make the UI feel intentionally designed, not merely technically rendered.

This phase is NOT:
- a redesign
- a new feature phase
- a backend phase
- a layout architecture rewrite
- a tablet/desktop rewrite
- a Main mobile rewrite
- a recipe/payload/compiler change

============================================================
CORE NON-NEGOTIABLES
============================================================

Expected backend changes: NONE.
Expected API changes: NONE.
Expected Supabase/schema changes: NONE.
Expected recipe changes: NONE.
Expected payload changes: NONE.

Do not change:
- backend routes
- services
- Supabase tables
- request/response shapes
- recipe manifests
- payload contracts
- desktop Aesthetic UI
- tablet Aesthetic UI
- Main mobile UI
- Channel Hub CSS
- MainContext ownership

Allowed files are primarily:

- rora-frontend/src/verses/aestheticPhone/*
- rora-frontend/src/verses/aestheticPhone/verse-aesthetic-phone.css
- existing Aesthetic phone-safe branches in verseNav.jsx only if needed
- Aesthetic phone visual tests/specs only

Do not make major structural rewrites unless absolutely necessary to fix a visual bug.

============================================================
MANDATORY PROCESS: AUDIT FIRST, PATCH SECOND
============================================================

Do not immediately start editing CSS randomly.

First, gather evidence.

Step 1 - Visual inventory:

Create:

docs/reports/aesthetic_mobile_phase8a_visual_polish_inventory_YYYY-MM-DD.md

For every screen, record:

- current visual problems
- missing icons
- alignment issues
- spacing issues
- color/token issues
- typography inconsistencies
- awkward UX
- screenshot reference
- affected files/classes
- severity
- proposed fix

Screens to inspect:

1. Shell / topbar / tabbar
2. Feed
3. Explore/Search
4. Post Focus
5. Comments sheet
6. Save-to-board sheet
7. Post actions sheet
8. Composer
9. Messages inbox
10. Room chat detail
11. DM chat detail
12. Attachment sheet
13. Group manage sheet
14. Profile / You
15. Other-user profile
16. Boards list
17. Board detail
18. Activity
19. Tracker
20. Settings
21. Empty states
22. Error states
23. Loading states

Step 2 - Reread the inventory:

After writing the inventory, reread it and group findings into:

- color/token fixes
- icon fixes
- alignment fixes
- spacing fixes
- typography fixes
- card/grid fixes
- chat/message fixes
- post focus fixes
- profile fixes
- explore fixes
- state/copy fixes

Step 3 - Patch in passes:

Patch one category at a time.

Recommended order:

1. Color token pass
2. Icon inventory pass
3. Global spacing/alignment pass
4. Feed/Explore card polish
5. Post Focus polish
6. Messages/chat polish
7. Profile/Boards polish
8. Activity/Tracker/Settings polish
9. Empty/error/loading polish
10. Regression/test pass

Do not do random edits across the whole file with no audit trail.

Step 4 - Create a bugfix/polish log:

Create:

docs/reports/aesthetic_mobile_phase8a_visual_polish_log_YYYY-MM-DD.md

For every fix, include:

- issue
- screenshot/surface
- file changed
- exact fix
- why it improves UX
- regression risk
- tests run

============================================================
COLOR SYSTEM REQUIREMENT
============================================================

The current UI appears too dark-brown / sepia in several surfaces.
The Aesthetic Verse should feel near-black, not pure black, and not brown.

Target:

- near-black neutral base
- very slight charcoal warmth allowed
- no muddy brown/sepia background dominance
- glass surfaces still visible
- borders subtle but readable
- peach-coral accent preserved
- gold tracker accent preserved
- bone primary actions preserved

Implement through CSS tokens, not scattered one-off colors.

Audit and adjust tokens such as:

- --av-bg
- --av-surface
- --av-surface-2
- --av-panel
- --av-card
- --av-border
- --av-border-soft
- --av-text
- --av-muted
- --av-accent
- --av-gold
- --av-bone

Recommended visual direction:

:root or scoped Aesthetic phone root should move toward:

--av-bg: #050506;
--av-bg-soft: #08080a;
--av-surface: rgba(255, 255, 255, 0.035);
--av-surface-2: rgba(255, 255, 255, 0.055);
--av-card: rgba(255, 255, 255, 0.04);
--av-border: rgba(255, 255, 255, 0.105);
--av-border-soft: rgba(255, 255, 255, 0.065);

Rules:

- do not use pure #000 as the dominant visible UI base unless needed behind media.
- do not allow brown panels to dominate.
- do not flatten everything into generic grey.
- preserve the Aesthetic identity.
- preserve contrast.
- verify text readability.
- verify icons remain visible.
- verify screenshots at 360 / 390 / 430.

============================================================
ICON COMPLETION PASS
============================================================

Several buttons appear as empty rounded squares/circles in the screenshots.
This is not acceptable for product-grade UI.

Audit every icon button in Aesthetic phone surfaces.

Every icon-only button must have:

1. visible icon
2. accessible label
3. clear hit target
4. visual hover/active/focus state where current design supports it
5. consistent size and alignment

Use the project’s existing icon system if present.
Prefer lucide-react icons if already used in the codebase.

Do not introduce a new icon library unless no existing one is available.

Specific visible issues from screenshots:

Feed:
- top-right action buttons appear empty.
- verify search/layout/filter/hide controls have icons.
- tabbar icons exist, but verify active/inactive clarity.

Explore:
- search icon is visible, but discovery cards look compressed.
- verify tabbar Explore icon and active state.
- verify content/users segmented icons if expected.

Messages:
- room rows have icons, but verify consistency.
- Private Messages row should have recognizable message icon.
- full chat composer buttons appear as blank squares.
- attach button needs paperclip/image icon.
- send button needs send/arrow icon.
- back/header controls need recognizable icons.

Profile:
- quick rail icons exist but should be visually consistent.
- Edit button has pencil; verify alignment and icon size.
- board/post item edit icons may be too visually noisy.

Post Focus:
- top floating circles appear empty.
- back button must show arrow.
- more button must show dots.
- action bar icons should be clear:
  - heart
  - comment
  - share
  - bookmark/save
- drag handle should not be confused for an action.
- viewer controls need visible arrows/close where applicable.

Boards:
- edit/more/share/delete/create icons must be clear.
- board cover actions should not clutter cards.

Activity:
- selection mode icons must be identifiable.
- read/unread/delete icons should be clear.

Tracker:
- refresh icon should be visible and clear.

Settings:
- row icons should be consistent or intentionally absent.
- toggles/selects should be understandable.

Deliverable:
Add an icon audit section to the inventory:

| Surface | Control | Current Issue | Icon Needed | File/Class | Fixed? |

============================================================
SPECIFIC SCREEN POLISH TARGETS FROM SCREENSHOTS
============================================================

Use these screenshot observations as explicit targets.

------------------------------------------------------------
1. Feed
------------------------------------------------------------

Observed:
- base color feels brown/sepia, not near-black.
- top-right controls appear as empty buttons.
- card grid mostly works but needs tighter visual polish.
- captions and overlays could use stronger alignment consistency.
- bottom tabbar is usable but should be visually crisper.

Fix targets:
- near-black background token.
- add icons to top-right controls.
- ensure Feed title/header spacing is intentional.
- align card gutters.
- align caption padding.
- make overlay stat pills consistent.
- ensure like/comment counts do not float awkwardly.
- verify no image/card overflow.
- verify skeleton/loading/empty states match visual style.

------------------------------------------------------------
2. Explore/Search
------------------------------------------------------------

Observed:
- discovery cards look compressed and awkward.
- card labels appear clipped to one or two letters.
- grid has too much dead space and strange sizing.
- search section feels structurally okay but visually under-polished.

Fix targets:
- redesign card dimensions within existing layout, not architecture.
- make discovery cards readable.
- prevent label clipping.
- use consistent card min-height / aspect ratio.
- fix grid spacing.
- make content/users segment look intentional.
- ensure search history and trending states look polished.
- verify long search queries do not break layout.

Do not rebuild Explore.
Polish the existing Explore.

------------------------------------------------------------
3. Messages Inbox
------------------------------------------------------------

Observed:
- header repeats “Aesthetic / Messages” feeling slightly redundant.
- room rows are functional but sparse.
- Private Messages row is okay but needs stronger visual polish.
- active segment pill is readable but should align with overall design.

Fix targets:
- standardize screen header pattern.
- avoid duplicate-looking header hierarchy.
- align room row icons, labels, descriptions, chevrons.
- make pinned main visually special but not bulky.
- ensure DM segment row design matches room segment quality.
- preserve functional behavior.

------------------------------------------------------------
4. Room Chat Detail
------------------------------------------------------------

Observed:
- message alignment looks awkward.
- left/right message groups have uneven spacing.
- names/timestamps cluster oddly.
- composer buttons appear as blank boxes.
- send/attach controls are not identifiable.
- input area feels unfinished.
- messages can look like raw text dumped on a black canvas.

Fix targets:
- add attach/send icons.
- improve message bubble/group rhythm without making it generic.
- align avatar/name/date/message content.
- make own vs other messages visually distinct but subtle.
- reduce awkward wide gaps.
- ensure long messages wrap cleanly.
- preserve “chat room” aesthetic.
- input composer should feel finished:
  - attach icon
  - input
  - send icon
  - disabled state
  - safe-area clearance

------------------------------------------------------------
5. DM Chat Detail
------------------------------------------------------------

Observed:
- same issues as room chat.
- header title is minimal but may be too bare.
- messages align awkwardly.
- composer controls blank.

Fix targets:
- align with room detail polish.
- DM header should clearly show participant/group context.
- attach/send icons visible.
- clean message rhythm.
- no tabbar leak.
- back/close control visible.

------------------------------------------------------------
6. Profile / You
------------------------------------------------------------

Observed:
- profile is close but still visually rigid.
- stats cards and quick rail spacing could be improved.
- grid is strong but item edit icons may clutter.
- banner/avatar overlap works but needs refined spacing.
- dark tone still too brown.

Fix targets:
- improve profile header spacing.
- refine banner/avatar/name/vibe alignment.
- make stats cards consistent height and text alignment.
- quick rail buttons should align perfectly and look tappable.
- Posts/Boards/Saved segmented control should feel polished.
- grid gutters should be clean.
- edit icons on grid items should not dominate.

------------------------------------------------------------
7. Profile Boards Tab / Boards
------------------------------------------------------------

Observed:
- board cards are decent but need polish.
- cover grids need consistent clipping/aspect ratio.
- card labels/counts should align.
- bottom tabbar overlap/clearance must be checked.

Fix targets:
- align board card title/count.
- make 4-up covers feel intentional.
- ensure private badge/icon is readable.
- improve board detail masonry spacing.
- ensure empty board state is beautiful, not placeholder-like.

------------------------------------------------------------
8. Post Focus
------------------------------------------------------------

Observed:
- top floating buttons appear as empty circles.
- image hero works but controls lack clarity.
- metadata drawer works but spacing can be refined.
- action bar is readable but should feel more premium.
- related strip sometimes looks good, sometimes empty state feels plain.

Fix targets:
- add visible back/more/expand icons.
- refine floating controls:
  - position
  - opacity
  - icon contrast
  - touch target
- improve metadata drawer spacing.
- align author chip/avatar/name.
- action bar icons and counts should align.
- “More like this” empty state should look intentional.
- related strip card sizing should not feel clipped.
- verify swipe/dots alignment.

============================================================
GLOBAL UI/UX CONSISTENCY TARGETS
============================================================

Audit and polish:

1. Header patterns:
   - topbar label
   - screen title
   - subtitle/kicker
   - avoid duplicate “Aesthetic” labels unless intentional

2. Buttons:
   - icon-only buttons must not be blank
   - consistent border radius
   - consistent padding
   - consistent active/disabled state
   - minimum touch target around 40px where practical

3. Cards:
   - consistent border color
   - consistent background
   - no muddy brown
   - consistent image clipping
   - consistent text padding

4. Segmented controls:
   - Feed/Explore/Profile/Messages tabs should share visual logic.
   - active state should be obvious but not oversized.

5. Sheets:
   - consistent handle
   - consistent title row
   - consistent close/back control
   - consistent max height
   - internal scroll

6. Full-screen routes:
   - consistent back control
   - consistent title hierarchy
   - consistent safe-area padding
   - no tabbar unless appropriate

7. Typography:
   - display font only where intended.
   - body text readable.
   - avoid tiny clipped labels.
   - long text wraps cleanly.
   - dates/counts aligned.

8. Empty/error/loading states:
   - no placeholder/dev language.
   - no Phase X references.
   - no generic ugly blocks.
   - match Aesthetic tone.

9. Accessibility:
   - aria-label for icon buttons.
   - focus states not broken.
   - buttons identifiable without relying only on color.
   - no hidden placeholder DOM beneath active full-screen routes.

============================================================
DESIGN GALLERY ALIGNMENT
============================================================

Open:

Aesthetic Verse Design Gallery (standalone).html

Compare implementation against it visually.

Do not claim “design matched” just because tokens match.

For each implemented surface, check:

- Does it look as premium as the gallery?
- Does it use similar hierarchy?
- Does it preserve the editorial-grunge mood?
- Does it avoid generic app-card layout?
- Are icons/states aligned with the visual language?
- Are surfaces clean enough for a user-facing product?

Create:

docs/reports/aesthetic_mobile_phase8a_design_polish_delta_YYYY-MM-DD.md

Columns:

| Surface | Gallery Target | Current Implementation Issue | Screenshot Evidence | Fix Applied | Remaining Delta |

============================================================
SCREENSHOT-DRIVEN QA
============================================================

Use the provided screenshots as manual evidence.

Create:

docs/reports/aesthetic_mobile_phase8a_screenshot_findings_YYYY-MM-DD.md

For each screenshot, record:

- screen
- issue observed
- severity
- likely CSS/component cause
- fix applied
- verification screenshot/test

At minimum include findings from:

- Feed screenshot
- Explore screenshot
- Messages inbox screenshot
- Profile screenshot
- Boards tab screenshot
- Room chat screenshot
- DM chat screenshot
- Post Focus empty-related screenshot
- Post Focus related-strip screenshot

============================================================
SEVERITY SYSTEM
============================================================

P0 - Blocker:
- UI unusable
- invisible controls
- missing critical action
- broken route/screen after polish
- Main chrome leak
- backend/API contract changed accidentally
- private data leak

P1 - Must fix:
- blank icon button
- unreadable label
- major misalignment
- cramped/compressed card
- keyboard collision
- horizontal overflow
- ugly or misleading placeholder copy
- action unclear to normal user
- obvious Design Gallery mismatch

P2 - Should fix:
- minor spacing inconsistency
- slightly weak hierarchy
- small icon sizing inconsistency
- minor card rhythm issue
- empty state copy could be better
- minor visual mismatch

P3 - Document:
- subjective polish preference
- real-device-only nuance
- future design refinement
- non-blocking animation/tactility improvement

============================================================
ALLOWED FIX TYPES
============================================================

Allowed:
- CSS token cleanup
- icon additions
- button alignment
- spacing/padding/margin fixes
- card grid sizing fixes
- typography hierarchy fixes
- sheet visual polish
- empty/error/loading copy polish
- safe-area/bottom clearance fixes
- aria-label additions
- small component markup adjustments if necessary

Not allowed:
- backend/API changes
- schema changes
- new product features
- desktop/tablet rewrite
- Main shell changes
- large architecture rewrites
- new design system outside Aesthetic phone scope
- broad global CSS
- unscoped body selectors
- changing route contracts
- changing payload contracts

============================================================
TEST REQUIREMENTS
============================================================

Add or update visual polish tests where practical.

Create:

rora-frontend/tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts

Test categories:

1. Color tokens:
   - root background is near-black, not brown.
   - surface tokens are neutral near-black/glass.
   - accent/gold/bone preserved.

2. Icon completion:
   - no icon-only button is empty.
   - key buttons have SVG/icon child.
   - key buttons have aria-label.

3. Feed:
   - top-right action buttons have icons.
   - card grid aligns at 360/390/430.
   - no horizontal overflow.

4. Explore:
   - discovery cards are not compressed below usable width/height.
   - labels are readable, not clipped to one letter.
   - grid spacing is sane.

5. Messages:
   - attach/send buttons have icons.
   - message rows wrap without overflow.
   - composer controls visible.

6. Profile:
   - stats cards align.
   - quick rail buttons align.
   - 3-column grid remains clean.
   - board cards align.

7. Post Focus:
   - floating controls have icons.
   - action bar icons align.
   - related strip/empty state presentable.

8. Global:
   - no Phase X text.
   - no visible placeholder/dev copy.
   - no Main chrome.
   - no tablet dock.
   - no horizontal overflow.
   - tabbar remains safe.

Required viewports:

- 360x740
- 390x844
- 430x932

Also rerun:

- Phase 1 spec
- Phase 2 spec
- Phase 3 spec
- Phase 4 spec
- Phase 5 spec
- Phase 6 spec
- Phase 7 specs
- runtime/mobile regressions

If any existing Phase 7 tests fail due to intentional visual-token changes, update only the assertions that reference old token values, and document why.

============================================================
VALIDATION COMMANDS
============================================================

Before editing:

git status --short
git diff --name-only
git diff --check

After edits:

npx eslint src/verses/aestheticPhone/*.jsx src/verses/aestheticPhone/*.js

npx playwright test tests/visual/aesthetic-phone-phase8a-visual-polish.spec.ts

npx playwright test tests/visual/aesthetic-phone-shell-phase1.spec.ts

npx playwright test tests/visual/aesthetic-phone-feed-explore-phase2.spec.ts

npx playwright test tests/visual/aesthetic-phone-post-focus-phase3.spec.ts

npx playwright test tests/visual/aesthetic-phone-composer-phase4.spec.ts

npx playwright test tests/visual/aesthetic-phone-messages-phase5.spec.ts

npx playwright test tests/visual/aesthetic-phone-you-phase6.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-blueprint-parity.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-route-backstack.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-keyboard-overflow.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-design-compliance.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-edge-states.spec.ts

npx playwright test tests/visual/aesthetic-phone-phase7-production-risk.spec.ts

npx playwright test tests/visual/mobile-verse-runtime-phase7.spec.ts tests/visual/mobile-final-qa-phase7.spec.ts tests/visual/mobile-logic-parity-verse-runtime.spec.ts

git diff --check
git status --short

Optional but strongly recommended:

npm run build

If build fails due to unrelated pre-existing issues, document exactly.

============================================================
REPORT REQUIRED
============================================================

Create:

docs/reports/aesthetic_mobile_phase8a_visual_polish_report_YYYY-MM-DD.md

Must include:

1. Summary
2. Screenshots reviewed
3. Design Gallery reviewed
4. Blueprint constraints preserved
5. Files changed
6. Color-token changes
7. Icon-completion changes
8. Alignment/spacing changes
9. Feed polish
10. Explore polish
11. Messages/chat polish
12. Profile/Boards polish
13. Post Focus polish
14. Activity/Tracker/Settings polish if touched
15. Empty/error/loading polish
16. Accessibility improvements
17. Tests added
18. Tests run/results
19. Tests not run/why
20. Backend/API/Supabase changes:
    - should say none
21. Desktop/tablet/Main regression result
22. Remaining visual deltas
23. Real-device checklist additions
24. Final verdict:
    - GREEN / YELLOW / RED

Also create:

- docs/reports/aesthetic_mobile_phase8a_visual_polish_inventory_YYYY-MM-DD.md
- docs/reports/aesthetic_mobile_phase8a_visual_polish_log_YYYY-MM-DD.md
- docs/reports/aesthetic_mobile_phase8a_design_polish_delta_YYYY-MM-DD.md
- docs/reports/aesthetic_mobile_phase8a_screenshot_findings_YYYY-MM-DD.md

============================================================
FINAL VERDICT RULES
============================================================

GREEN:
- near-black color system applied.
- no brown/sepia dominance remains.
- all obvious blank icon buttons fixed.
- major alignment issues fixed.
- Explore discovery cards readable.
- chat composers have visible attach/send icons.
- Post Focus controls visible.
- Profile/Boards alignment improved.
- no Phase 1-7 regression.
- no backend/API/schema changes.
- no Main/tablet/desktop leak.

YELLOW:
- major polish improved, but some P2 visual deltas remain.
- no functional regression.
- no contract changes.
- remaining issues documented.

RED:
- blank critical controls remain.
- UI still visibly broken/compressed.
- major route/surface regression.
- Main/tablet leak.
- backend/API/schema changed.
- critical tests failing.

============================================================
EXPECTED RESULT
============================================================

After Phase 8A, the Aesthetic Verse mobile UI should still be the same product from Phases 1-7, but visually cleaner and more usable:

- near-black premium base
- no muddy brown dominance
- visible icons on icon buttons
- aligned headers/cards/buttons
- readable Explore cards
- polished chat composers
- cleaner message rhythm
- cleaner Profile and Boards layout
- clearer Post Focus controls
- consistent Aesthetic design identity
- no broken functionality
- no backend changes

This is polish, not reconstruction.
Make it feel finished.