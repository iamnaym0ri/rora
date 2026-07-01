# Claude Code Task: Showcase Wall Phase 6 Fresh-User UX Acceptance + Visual Polish

## Operating Rule

This phase is **self-contained**.

Do not rely on chat history, prior model memory, screenshots, assumptions, or “Phase 5 said it works.”

Before touching code, gather context directly from:

```txt id="713caj"
1. The current repo
2. docs/blueprint.md
3. docs/designSpecs.html
4. Showcase Wall Phase -1 recon report
5. Showcase Wall Phase 0 preflight report
6. Showcase Wall Phase 1 backend/data contract report
7. Showcase Wall Phase 2 catalog/compiler report
8. Showcase Wall Phase 3 frontend product surface report
9. Showcase Wall Phase 4 commands/setup/resource-pack report
10. Showcase Wall Phase 5 live E2E QA + hardening report
11. Reader fresh-user acceptance precedent
12. Current Showcase Wall frontend/runtime/command/resource code
```

This is a **fresh-user UX acceptance + visual polish phase**.

The goal is to prove that Showcase Wall is not only technically working, but understandable, polished, visually stable, and ready to declare MVP complete.

This phase must specifically test for:

```txt id="2vnbau"
clipping
button/icon misalignment
text overlap
layout overlap
bad spacing
wrong z-index stacking
bad responsive behavior
broken tap targets
unstyled or partially styled areas
generic feed regressions
missing empty/loading/error guidance
confusing first-use flow
```

across desktop, laptop, tablet, and phone surfaces.

Do not add new major product features.

Do not add new tables.

Do not add migrations.

Do not add new Resource Core scopes.

Do not rebuild the recipe.

Do not rewrite the wall.

Do not expand into marketplace, discovery, chat, drag/drop wall ordering, board-backed sets, or new resource entity models.

Every change must be either:

```txt id="4xjfe9"
1. a fresh-user clarity fix
2. a visual polish fix
3. a responsive/layout bug fix
4. a Command Panel click-through proof/fix
5. a small acceptance blocker fix
```

Anything larger must be documented and deferred.

---

## Phase Identity

Archetype:

```txt id="mxihd8"
gallery_showcase
```

Recipe key:

```txt id="s4euct"
showcase_wall
```

Full recipe key:

```txt id="6fg8jm"
gallery_showcase.showcase_wall
```

User-facing name:

```txt id="3vj2yv"
Showcase Wall
```

Current phase:

```txt id="p4e8ml"
Phase 6 — Fresh-User UX Acceptance + Visual Polish
```

Executor:

```txt id="ojjfpx"
Claude Code
```

Executor rationale:

```txt id="p9fql5"
Phase 6 requires precise UI inspection, responsive polish, tiny CSS/JS fixes, and careful browser evidence. This is surgical product work. Claude Code is preferred over Codex for this phase because the risk is not broad repo discovery; the risk is small visual and interaction regressions that need exact fixes without damaging the green runtime.
```

Phase purpose:

```txt id="wdxbvp"
Validate that a fresh user can create, understand, and operate Showcase Wall, and that the UI is visually polished across all major device surfaces.
```

Primary question:

```txt id="ecxbav"
Can a new user create a fresh Showcase Wall, understand what to do, publish a first work, use materials/setup/commands/share, and experience a polished wall with no clipping, overlaps, misaligned icons, or responsive breakage?
```

---

## Required Source Docs To Read First

Read these before testing or coding:

```txt id="kzfn14"
docs/blueprint.md
docs/designSpecs.html
docs/recipes/showcase_wall/reports/phase_minus1_recipe_definition_recon.md
docs/recipes/showcase-wall/reports/phase0_preflight_audit.md
docs/recipes/showcase-wall/reports/phase1_backend_data_contract_report.md
docs/recipes/showcase-wall/reports/phase3_frontend_product_surface_report.md
docs/recipes/showcase-wall/reports/phase4_commands_setup_resource_pack_report.md
docs/recipes/showcase-wall/reports/phase5_live_e2e_qa_hardening_report.md
```

Read the Phase 2 report from:

```txt id="r9a4xj"
docs/recipes/showcase-wall/reports/
```

It may be named:

```txt id="yrjjb0"
phase2_catalog_compiler_foundation_report.md
showcase-wall-phase2-catalog-compiler-foundation-report-2026-06-30.md
```

If unsure, search the reports folder for:

```txt id="2q95ik"
Showcase Wall Phase 2 Catalog/Compiler Foundation Report
manifest.recipe.key === "showcase_wall"
showcaseWall
```

Read Reader fresh-user precedent if present:

```txt id="wg2s89"
docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md
```

If Reader paths use `reader_archive`, search for:

```txt id="m08cst"
Reader Phase 5 Fresh
Fresh Verse UX Acceptance
fresh-user acceptance
```

Important authoritative product/design paths:

```txt id="ed6h84"
docs/blueprint.md
docs/designSpecs.html
```

Do not assume the blueprint/spec live under `docs/recipes/showcase-wall/`.

---

## Authority Order

Use this order when sources disagree:

```txt id="klwpun"
1. Current repo code for factual implementation state.
2. Live browser/fresh-user evidence from this phase.
3. docs/blueprint.md for intended product behavior.
4. docs/designSpecs.html for intended visual language.
5. Phase 5 report for runtime-complete proof and remaining partial evidence.
6. Phase 4 report for command/setup/resource-pack contract.
7. Phase 3 report for frontend contract.
8. Phase 2 report for catalog/compiler/manifest contract.
9. Phase 1 report for backend contract.
10. Reader fresh-user acceptance precedent.
```

If live UX evidence contradicts prior optimism, trust the UX evidence.

---

## Phase 5 Contract To Build On

Phase 5 declared Showcase Wall:

```txt id="dkh8hk"
runtime-complete
MVP-functionally complete
live-backend verified
browser-surface verified
zero-residue verified
ready for Phase 6 fresh-user acceptance
```

Phase 5 also left these specific partial evidence areas for Phase 6:

```txt id="m5pck0"
1. full Command Panel in-browser click-through
2. tablet screenshot evidence
3. phone Composer screenshot evidence
4. phone Materials screenshot evidence
5. fuller empty/loading/error state visual evidence
```

Phase 6 must close those gaps.

---

## What Showcase Wall Must Feel Like

Showcase Wall is a gallery surface, not a feed.

A fresh user should understand:

```txt id="7v92t1"
this is a wall for visual work
a work needs an image, title, and statement/details
featured work is owner-selected
series/sets group works
materials/press kit holds supporting resources
setup tasks are guidance, not random chores
commands help operate the wall
```

The UI should feel like:

```txt id="vw7uz8"
gallery wall
studio portfolio
private showing
exhibit room
visual archive with context
```

It must not feel like:

```txt id="639dni"
generic image feed
Instagram grid
Pinterest board
Reader with images
Reference Library copy
random builder template
```

---

## Phase 6 Mission

Validate fresh-user acceptance and polish the interface.

Required outcome:

```txt id="v7zmd6"
1. A fresh Showcase Wall can be created through the real builder.
2. The first-use empty state is clear.
3. The owner understands how to add the first work.
4. The owner can publish a first work without hidden knowledge.
5. The owner can edit, feature, add series, add/import materials, share, and use setup tasks.
6. The Command Panel works through real in-panel clicks.
7. The UI has no meaningful clipping, icon misalignment, text overlap, button overlap, or responsive breakage across target surfaces.
8. Tablet and phone evidence is captured.
9. Visitor/member experience is understandable and visually clean.
10. The recipe earns a final MVP verdict.
```

---

## Hard Non-Goals

Do not do these in Phase 6:

```txt id="0ere77"
- do not add new database tables
- do not add migrations
- do not add new Resource Core scopes
- do not build marketplace/commissions/inquiries
- do not implement drag/drop wall ordering
- do not build discovery/trending/social loops
- do not build chat/channel behavior
- do not add board-backed sets
- do not add a new resource entity system
- do not redesign the entire wall
- do not rewrite Feed V2
- do not rewrite Command Panel
- do not add commands without runtime handlers
- do not use fake success states
```

Allowed:

```txt id="81ezx1"
- small CSS fixes
- small layout fixes
- small copy fixes
- small icon alignment fixes
- small z-index/focus fixes
- small responsive fixes
- small empty/loading/error state improvements
- small Command Panel click-through fixes
- small first-use flow improvements
- tests/screenshots for acceptance evidence
```

If a larger issue appears, document it and recommend a future polish phase, but do not blow up this phase unless it blocks MVP acceptance.

---

## Files To Inspect Before Testing / Coding

Showcase frontend:

```txt id="a65bt1"
rora-frontend/src/blocks/features/showcaseWallBlock.jsx
rora-frontend/src/blocks/features/showcase/ShowcaseComposer.jsx
rora-frontend/src/blocks/features/showcase/ShowcaseWorkView.jsx
rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx
rora-frontend/src/blocks/features/showcase/showcaseWork.js
rora-frontend/src/blocks/features/showcase/showcaseMedia.js
rora-frontend/src/verse-showcase.css
rora-frontend/index.html
```

Command Panel:

```txt id="k2q9b8"
rora-frontend/src/commands/providers/showcaseCommands.js
rora-frontend/src/commands/providers/recipeProviderRegistry.js
rora-frontend/src/verseNav.jsx
rora-frontend/src/commands/commandRegistry.js
rora-frontend/src/commands/commandNormalize.js
rora-frontend/src/commands/providers/resourceCommands.js
```

Builder / catalog:

```txt id="9xhjtn"
backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs
backend-logic/verseArch/templateCompiler/builderCatalog.cjs
backend-logic/verseArch/templateCompiler/compiler.cjs
rora-frontend/src/verseBuilderCatalog.js
```

Resources:

```txt id="sw83vu"
backend-logic/verseArch/resourcePacks/resourcePackRegistry.js
rora-frontend/src/api/verseResourcesCore.js
rora-frontend/src/blocks/features/showcase/ShowcaseMaterialsShelf.jsx
```

Tests / visual proofs:

```txt id="gzo8y8"
backend-logic/scripts/showcasePhase5RuntimeLiveProof.mjs
rora-frontend/tests/visual/showcase-phase5.spec.ts
rora-frontend/tests/visual/helpers.ts
backend-logic/tests/showcaseMetadataContract.mjs
backend-logic/tests/showcaseBackendWiringContract.mjs
backend-logic/tests/showcaseCatalogCompilerContract.mjs
backend-logic/tests/showcaseWorkAdapterContract.mjs
backend-logic/tests/showcaseCommandsContract.mjs
backend-logic/tests/resourcePacksContract.mjs
```

---

## Required Implementation Area 1: Fresh Builder Creation Proof

Test the recipe from the real builder/catalog path.

Required checks:

```txt id="f4g72u"
1. Showcase Wall appears in Builder as an implemented recipe.
2. Card/name/copy clearly explain the recipe.
3. The recipe is not still marked planned.
4. Variants are visible and understandable:
   - Artist Portfolio
   - Studio Lookbook
   - Exhibition Wall
5. Starters are visible and understandable.
6. Creating a fresh Showcase Wall succeeds.
7. The fresh verse opens to the correct wall route.
8. The compiled manifest has recipe.key === showcase_wall.
9. The runtime feature is showcaseWall.
10. The first screen is not a generic feed.
```

Fresh-user UX judgment:

```txt id="9b7v8f"
Would a new creator know what they are creating?
Would they understand this is for visual works, not posts?
Would they know what to do next after creation?
```

If copy is confusing, make small copy fixes.

---

## Required Implementation Area 2: First-Use Empty State Acceptance

Test a brand-new empty Showcase Wall before any work exists.

Required checks:

```txt id="bd4ff5"
1. Empty wall is visually intentional, not broken.
2. Owner sees clear Add/New Work affordance.
3. Setup strip appears and makes sense.
4. Empty materials message is clear.
5. Empty series/sets message is clear.
6. Empty visitor wall does not expose owner setup.
7. Empty visitor wall does not look broken.
8. Empty states avoid implementation jargon.
```

Forbidden jargon in user-facing empty/setup copy:

```txt id="6eehgv"
metadata
manifest
runtime
Feed V2
resourceIds
scope_id
compiled
showcaseWall
self-verse kernel
```

Small copy improvements are allowed.

---

## Required Implementation Area 3: Fresh User First Work Flow

Walk a fresh owner through:

```txt id="e2mqg0"
empty wall
open composer
add image
add title
add statement
add medium/year
publish
see work on wall
open Work View
go back
feature work
see featured hero update
```

Acceptance checks:

```txt id="jqyfbq"
1. User can find Add/New Work without guessing.
2. Composer fields are understandable.
3. Required fields are obvious before error.
4. Validation errors are helpful.
5. Publish action is clear.
6. Created work appears without awkward delay or reload confusion.
7. Work card looks framed, not like a feed card.
8. Work View feels like an artwork detail view, not social post detail.
9. Feature action is understandable.
10. Featured hero update is visible.
```

Make small UX/copy fixes if the flow feels confusing.

---

## Required Implementation Area 4: Visual Clipping / Misalignment / Overlap Audit

This is mandatory.

Audit every major Showcase surface for:

```txt id="e0ww7x"
clipped text
clipped buttons
clipped icons
misaligned button icons
overlapping text
overlapping buttons
overlapping cards
bad z-index layering
hidden controls
awkward scroll traps
horizontal overflow
inconsistent padding
icon not centered in button
button label not vertically centered
floating controls covering content
caption bar covering content
tab bar covering content
composer footer covering fields
Work View controls covering image/text
materials rows overflowing
setup task rows wrapping badly
```

Use browser measurements where practical:

```txt id="d77jnr"
bounding boxes
computed styles
screenshot review
scrollWidth > clientWidth checks
element visibility checks
click target size checks
```

Do not only eyeball desktop.

This must be checked across all target surfaces.

---

## Required Implementation Area 5: Device Surface Matrix

Test at minimum these viewports:

```txt id="v127xt"
Desktop large: 1440x900
Desktop/laptop: 1280x800
Tablet landscape: 1024x768
Tablet portrait: 820x1180
Phone large: 430x932
Phone standard: 390x844
Phone small: 360x740
```

For each viewport, inspect:

```txt id="ptxhjy"
wall home
empty wall
work grid
featured hero
Work View
Composer
Materials shelf
Setup strip
Command Panel overlay
series/sets strip
share/focus state if relevant
```

For each viewport, record:

```txt id="98r4kx"
pass/fail
screenshots
clipping/overlap findings
fixes made
remaining risks
```

---

## Required Implementation Area 6: Style Rendering Proof

Verify `.sw-*` styles truly render.

Required DOM/style checks:

```txt id="r5nqbk"
.sw root exists
.sw-spine visible on desktop/tablet where intended
.sw-tabbar visible on phone
.sw-caption visible on desktop, hidden on phone
.sw-grid uses intended layout
.sw-frame looks framed
.sw-plaque text readable
.sw-feat hero renders with image/scrim/text
.sw-matcols renders without overflow
.sw-artist renders correctly
composer styles apply
Work View styles apply
Command Panel overlay does not break wall layout
```

Also verify:

```txt id="cfmvev"
Space Grotesk loads or falls back acceptably
Spectral/statement styling is readable
button/icon alignment is stable
no global CSS leak breaks Showcase
Showcase CSS does not break Reader or generic feed
```

---

## Required Implementation Area 7: Command Panel Real Click-Through

Phase 5 proved provider/bridge/source behavior, but did not drive every command through the real Command Panel UI.

Phase 6 must do this.

Open the actual Command Panel on a mounted Showcase Wall and click:

```txt id="x5cdde"
showcase:new-work
showcase:open-works
showcase:open-sets
showcase:open-materials
showcase:add-material
showcase:share-wall
showcase:view-setup
```

For each, verify:

```txt id="qjmqc8"
command is visible in correct section
label/icon alignment is correct
button row does not clip or overlap
enabled/disabled state is correct
click dispatches the action
wall visibly responds
no console error
no fake success
```

Role checks:

```txt id="d1wofi"
owner sees owner commands enabled
member sees owner commands disabled or hidden according to platform convention
visitor sees owner commands disabled or hidden according to platform convention
viewer-safe commands remain usable
```

If Command Panel has icon issues, fix or document.

---

## Required Implementation Area 8: Materials / Resource UX Acceptance

Test as a fresh owner:

```txt id="qet8dt"
open materials section
understand what Materials / Press Kit means
add material
import showcase-wall-starter-kit
see materials appear
open material safely
attach material to work if UI supports it
open Work View and see attached material if present
```

UX checks:

```txt id="g8wdxm"
1. Materials label matches variant.
2. Empty materials state is helpful.
3. Add material action is discoverable.
4. Starter pack import is understandable.
5. Material rows do not overflow.
6. Resource type icons align.
7. Visibility tags align.
8. Long resource titles/descriptions wrap gracefully.
9. Owner-only resources do not appear for visitor.
10. No signed URL appears pre-access.
```

Device checks:

```txt id="pfaw1z"
desktop materials
tablet materials
phone materials
Command Panel resources overlay from phone
```

---

## Required Implementation Area 9: Setup Strip UX Acceptance

Test setup strip as a fresh owner.

Tasks:

```txt id="hh0dfg"
add-wall-statement
publish-first-work
add-work-details
feature-first-work
add-first-material
create-first-series
share-showcase
```

UX checks:

```txt id="4iofrd"
1. Tasks are understandable.
2. Tasks are not too technical.
3. Task icons/checks align.
4. Task rows do not overlap or clip.
5. Completed states are clear.
6. Incomplete states are clear.
7. Clicking a task leads somewhere useful.
8. Data-backed tasks do not fake completion.
9. Setup strip can be dismissed or does not dominate forever.
10. Setup strip behaves on phone without covering content.
```

Test setup before and after:

```txt id="a7x2gs"
no works
first work
details added
featured work
material added
series created
share done
reload
```

---

## Required Implementation Area 10: Work View UX Acceptance

Test Work View deeply.

Required checks:

```txt id="7yemsf"
1. Opens from card click.
2. Opens from focusPostId.
3. Image is not clipped awkwardly.
4. Title does not overlap image.
5. Statement is readable.
6. Plaque/details align.
7. Materials list fits.
8. Back/close action is obvious.
9. Share action only appears when safe.
10. Edit/Feature controls only appear for owner.
11. Controls are not floating over unreadable content.
12. Works on phone.
13. Works on tablet.
14. Long title/statement do not destroy layout.
15. Missing optional fields do not leave ugly gaps.
```

Test long content:

```txt id="c8wmzs"
long title
long statement
long credits
long client/location/dimensions
long material title
```

Fix clipping/wrapping issues.

---

## Required Implementation Area 11: Composer UX Acceptance

Test Composer deeply.

Required checks:

```txt id="5yejq1"
1. Create mode is clear.
2. Edit mode is clear.
3. Image upload area is understandable.
4. Title field required state is clear.
5. Missing image error is clear.
6. Fields are grouped logically.
7. Advanced fields do not overwhelm.
8. Buttons/icons align.
9. Footer/actions do not cover fields.
10. Edit without new image clearly preserves image.
11. Visibility control is understandable.
12. Attached materials UI does not overflow.
13. Composer works on phone.
14. Composer works on tablet.
15. Keyboard/tab navigation does not trap user.
```

Test:

```txt id="aa5d08"
create
edit
metadata-only edit
feature toggle
long text
phone keyboard-sized viewport if practical
```

---

## Required Implementation Area 12: Visitor / Member UX Acceptance

Test lower-role experiences for clarity and polish.

Member:

```txt id="aakub8"
can view allowed works
can open Work View
can view allowed materials
does not see owner setup
does not see New Work
does not see Edit/Feature
commands role-gated cleanly
```

Visitor:

```txt id="0jx869"
public wall looks intentional
public empty wall looks intentional
public Work View works
private/member content hidden
no owner controls
share/open commands only where safe
```

UX checks:

```txt id="42nb22"
no confusing disabled owner controls visible unless platform convention requires them
no leaked private titles/material names
no broken empty slots where hidden content used to be
no "you do not have permission" spam on normal browsing
```

---

## Required Implementation Area 13: Loading / Error / Empty State Visuals

Phase 5 only partially screenshotted these. Phase 6 must capture them.

Test or mock:

```txt id="xk4yls"
loading wall
feed load error
empty owner wall
empty visitor wall
empty materials
materials load error
composer validation error
failed publish
failed edit
failed resource access
invalid focusPostId
```

For each, verify:

```txt id="9vje0w"
copy is understandable
layout is not broken
no clipping
retry/back action exists where useful
no implementation jargon
mobile layout works
```

---

## Required Implementation Area 14: Visual Regression Screenshots

Capture screenshots and save them in a stable test-results folder.

Required screenshots:

```txt id="82e04y"
desktop fresh empty wall
desktop first work wall
desktop Work View
desktop Composer
desktop Materials
desktop Command Panel Showcase commands
tablet landscape wall
tablet portrait Work View
tablet portrait Composer
phone wall
phone Work View
phone Composer
phone Materials
phone Command Panel
visitor wall
member wall
error or empty state
```

Suggested folder:

```txt id="2ey6wd"
rora-frontend/test-results/showcase-phase6/
```

Include screenshot paths in the report.

---

## Required Implementation Area 15: Tests / Proof Artifacts

Add or update browser acceptance proof.

Suggested file:

```txt id="ylrwqj"
rora-frontend/tests/visual/showcase-phase6.spec.ts
```

It should include:

```txt id="shfmxb"
fresh-user builder/create flow if harness supports it
visual clipping/overflow assertions
device matrix screenshots
Command Panel click-through
empty/loading/error screenshots
phone composer/materials screenshots
tablet screenshots
member/visitor clean UX checks
```

If true builder creation is hard in browser, use the closest existing builder/backend harness and document limitation.

Keep Phase 5 proof green:

```txt id="7g6r7m"
backend-logic/scripts/showcasePhase5RuntimeLiveProof.mjs
rora-frontend/tests/visual/showcase-phase5.spec.ts
```

Add targeted regression tests for any bugs fixed.

---

## Required Commands To Run

At minimum:

```bash id="9a14xt"
cd rora-frontend && npm run build
cd rora-frontend && npx playwright test showcase-phase5
cd rora-frontend && npx playwright test showcase-phase6
cd backend-logic && node scripts/showcasePhase5RuntimeLiveProof.mjs
cd backend-logic && node tests/showcaseMetadataContract.mjs
cd backend-logic && node tests/showcaseBackendWiringContract.mjs
cd backend-logic && node tests/showcaseCatalogCompilerContract.mjs
cd backend-logic && node tests/showcaseWorkAdapterContract.mjs
cd backend-logic && node tests/showcaseCommandsContract.mjs
cd backend-logic && node tests/resourcePacksContract.mjs
cd backend-logic && node tests/readerMetadataContract.mjs
cd backend-logic && node tests/readerCatalogCompilerContract.mjs
cd backend-logic && node tests/readerWorkAdapterContract.mjs
cd backend-logic && npm run check:syntax
git diff --check
```

If command names differ, run the repo-equivalent commands and document the substitution.

If Playwright must run by file path, use the actual file path.

Record every command, result, and limitation.

---

## Required Report

Create:

```txt id="i6y0kh"
docs/recipes/showcase-wall/reports/phase6_fresh_user_ux_acceptance_report.md
```

This report is mandatory.

It must explain whether Showcase Wall is final-MVP complete.

---

## Required Report Structure

Use this exact structure:

```md id="zr5kht"
# Showcase Wall Recipe Phase 6 Fresh-User UX Acceptance + Visual Polish Report

## 0. Phase Context Packet
- Recipe:
- Current phase:
- Previous reports read:
- Source docs read:
- Repo branch / commit:
- Date:
- Executor:
- Environment:
- Test users/roles:
- Implementation writes made:

## 1. Executive Verdict
- Overall result:
- Final MVP completion status:
- Fresh builder creation status:
- First-use clarity status:
- Visual polish status:
- Clipping/overlap status:
- Device coverage status:
- Command Panel click-through status:
- Materials UX status:
- Setup UX status:
- Work View UX status:
- Composer UX status:
- Member/visitor UX status:
- Runtime regression status:
- Cleanup status:
- Biggest blocker:
- Final recommendation:

## 2. What Showcase Wall Is
Summarize the recipe in 10-15 lines.

## 3. Phase 1-5 Contract Summary
Summarize backend, compiler, frontend, commands, live proof status.

## 4. Fresh-User Test Plan
Document:
- fresh verse strategy
- owner/member/visitor strategy
- device matrix
- screenshot plan
- cleanup strategy
- automated vs manual coverage

## 5. Fresh Builder Creation Proof
Document:
- builder card
- recipe copy
- variants/starters
- creation flow
- manifest
- first landing

## 6. First-Use / Empty State Acceptance
Document:
- owner empty wall
- visitor empty wall
- setup strip
- first action clarity
- jargon audit
- improvements made

## 7. First Work Flow Acceptance
Document:
- composer discovery
- create work
- validation
- wall render
- Work View
- feature
- series
- share

## 8. Visual Polish Audit
Document:
- clipping
- misaligned icons
- overlaps
- button alignment
- z-index
- scroll/overflow
- fixes made
- remaining risks

## 9. Device Surface Matrix
For each viewport:
- wall
- Work View
- Composer
- Materials
- Command Panel
- pass/fail
- screenshots

## 10. Command Panel Click-Through
Document:
- each command clicked
- result
- role gating
- icon/label alignment
- issues/fixes

## 11. Materials / Resource UX
Document:
- materials meaning
- add/import flow
- starter pack clarity
- visibility behavior
- device behavior
- long text behavior

## 12. Setup UX
Document:
- task clarity
- task action behavior
- task completion behavior
- phone/tablet behavior
- copy improvements

## 13. Work View UX
Document:
- card open
- focusPostId
- image/title/statement/details
- long content
- materials
- owner controls
- member/visitor controls
- device behavior

## 14. Composer UX
Document:
- create/edit clarity
- validation
- required fields
- media preservation communication
- advanced fields
- phone/tablet behavior

## 15. Member / Visitor UX
Document:
- public wall
- member wall
- hidden controls
- hidden private content
- commands
- empty states

## 16. Loading / Error / Empty States
Document:
- states tested/mocked
- screenshots
- copy
- layout
- fixes

## 17. Bugs / Polish Issues Found And Fixed
For each:
- symptom
- reproduction
- root cause
- files changed
- fix
- proof after fix

## 18. Deferred / Not Fixed
For each:
- severity
- why deferred
- impact
- recommended future phase

## 19. Tests / Commands Run
For each command:
- command
- result
- what it proves
- failures/limitations

## 20. Screenshots / Artifacts
List all screenshots, videos, logs, and visual evidence paths.

## 21. Exact Files Changed
List every file changed and why.

## 22. Cleanup / Residue Audit
Document cleanup status and residue if any.

## 23. Acceptance Gate Status
Mark every gate:
- passed
- failed
- partial
- not tested

## 24. Final MVP Verdict
State clearly:
- Is Showcase Wall complete?
- Is it ready to count as one finished recipe?
- What risks remain?
- What should the next Rora phase be?
```

---

## Phase 6 Acceptance Gates

Mark every gate in the report.

### Source / Planning Gates

```txt id="w98cxu"
1. Required docs/reports read.
2. Phase 5 report read.
3. Fresh-user plan written before testing.
4. Device matrix planned before testing.
5. Screenshot plan defined.
```

### Fresh Builder Gates

```txt id="xmz6xt"
6. Showcase Wall appears in Builder.
7. Recipe card/copy is understandable.
8. Recipe is not marked planned.
9. Variants are understandable.
10. Starters are understandable.
11. Fresh Showcase verse can be created.
12. Fresh verse opens correct wall route.
13. Fresh manifest has recipe.key === showcase_wall.
14. First landing is not generic feed.
```

### First-Use Gates

```txt id="za080e"
15. Owner empty wall looks intentional.
16. Owner sees clear first action.
17. Setup strip is understandable.
18. Empty materials state is clear.
19. Empty series state is clear.
20. Visitor empty wall is safe and intentional.
21. No implementation jargon leaks.
```

### First Work Gates

```txt id="50m6mp"
22. Add/New Work is discoverable.
23. Composer opens.
24. Required title/image are clear.
25. Validation messages are helpful.
26. First work can be published.
27. Work appears on wall.
28. Work card looks framed, not feed-like.
29. Work View opens.
30. Feature action works.
31. Series can be created.
32. Share action is understandable.
```

### Visual Polish Gates

```txt id="g3xtl8"
33. No meaningful text clipping.
34. No meaningful button clipping.
35. No meaningful icon clipping.
36. No misaligned button icons.
37. No overlapping text.
38. No overlapping buttons.
39. No work-card overlap.
40. No setup-row overlap.
41. No Command Panel row/icon overlap.
42. No composer footer covering fields.
43. No Work View controls covering content.
44. No materials row overflow.
45. No bad z-index layering.
46. No horizontal overflow.
47. Scroll behavior is sane.
```

### Device Gates

```txt id="1wv5wb"
48. 1440x900 desktop passes.
49. 1280x800 laptop passes.
50. 1024x768 tablet landscape passes.
51. 820x1180 tablet portrait passes.
52. 430x932 phone passes.
53. 390x844 phone passes.
54. 360x740 phone passes.
55. Phone bottom tab bar works.
56. Phone composer usable.
57. Phone materials usable.
58. Tablet composer usable.
59. Tablet Work View usable.
60. Tablet materials usable.
```

### Command Panel Gates

```txt id="eskhvp"
61. Real Command Panel opens.
62. Showcase Wall command group/provider visible.
63. Command labels/icons align.
64. new-work clicked through panel opens composer.
65. open-works clicked through panel focuses works.
66. open-sets clicked through panel focuses sets.
67. open-materials clicked through panel focuses materials.
68. add-material clicked through panel opens Resource flow.
69. share-wall clicked through panel performs safe share/copy.
70. view-setup clicked through panel reveals setup.
71. Member/visitor command gating visually clear.
72. No command silently no-ops.
```

### Materials / Setup / Work View / Composer Gates

```txt id="pqezzm"
73. Materials label makes sense for variant.
74. Materials empty state clear.
75. Starter pack import understandable.
76. Material rows align on all devices.
77. Visibility tags align.
78. Long material text wraps cleanly.
79. Setup tasks are understandable.
80. Setup task icons/checks align.
81. Setup task completed/incomplete states clear.
82. Data-backed tasks do not fake completion.
83. Work View handles long title/statement.
84. Work View details align.
85. Work View controls align.
86. Composer create/edit modes clear.
87. Composer advanced fields do not overwhelm.
88. Composer long inputs do not break layout.
89. Composer keyboard/tap behavior acceptable.
```

### Member / Visitor / State Gates

```txt id="172c7x"
90. Member view is clean.
91. Visitor view is clean.
92. Owner controls hidden/disabled for lower roles.
93. Private content does not leak.
94. Empty visitor wall looks intentional.
95. Loading state looks intentional.
96. Error state looks intentional.
97. Invalid focusPostId fails safely.
```

### Regression / Completion Gates

```txt id="efxkry"
98. Frontend build passes.
99. Phase 5 live proof still passes.
100. Phase 5 browser proof still passes.
101. Showcase metadata tests pass.
102. Showcase backend wiring tests pass.
103. Showcase catalog/compiler tests pass.
104. Showcase work adapter tests pass.
105. Showcase commands tests pass.
106. Resource pack tests pass.
107. Reader tests still pass.
108. No SQL/migration used.
109. No new table added.
110. No new Resource Core scope added.
111. Screenshots captured.
112. Cleanup/zero residue confirmed.
113. Phase 6 report written.
114. Final MVP verdict stated.
```

If any gate is failed, partial, or not tested, explain exactly why.

No vague “looks fine.”

No “probably okay.”

No “covered by previous phase” unless explicitly justified with a current rerun.

---

## Completion Message

When done, reply with:

```txt id="nmrdb4"
- Phase 6 status:
- Report path:
- Final MVP verdict:
- Fresh builder status:
- First-use UX status:
- Visual polish status:
- Clipping/overlap status:
- Device coverage:
- Command Panel click-through:
- Materials UX:
- Setup UX:
- Work View UX:
- Composer UX:
- Member/visitor UX:
- Bugs/polish issues fixed:
- Deferred issues:
- Tests run:
- Screenshots/artifacts:
- Cleanup status:
- Recommended next Rora phase:
```
