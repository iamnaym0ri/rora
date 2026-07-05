# Claude Code Task: Collection Atlas Phase 6 — Fresh-User UX Acceptance + Visual Polish

# Collection Atlas Phase 6 — Self-Contained Context Packet

## What This Recipe Is

Collection Atlas is the first true `boards_collections` recipe.

Recipe identity:

- Archetype: `boards_collections`
- Recipe key: `collection_atlas`
- Product name: Collection Atlas
- Default surface: `/board`
- Runtime block: `collectionAtlas`
- Metadata path: `metadata.collectionAtlas`
- Projection key: `collectionAtlas`
- Resource scope: `verse.library`
- Storage model: post-backed entries in `rora_posts`
- Resource model: Resource Core resources referenced by ID only
- Share model: existing `verse-post` share + `focusPostId`
- New tables: none
- New Resource Core scopes: none
- New routes: none
- New share types: none

Collection Atlas is a curated, sectioned, source-aware atlas of collected entries: notes, links, files, images, references, and source material.

The product loop is:

collect → group → annotate → source → revisit → share meaning

The key product promise:

A user can build a meaningful source-aware atlas of references and notes, even if every image is removed.

This must not become:

- a Pinterest clone
- a Showcase Wall clone
- a Reader clone
- a grungeBoard reskin
- a generic feed
- a basic file library

---

## Visual Identity

The design spec’s world is:

- cartographer’s field table
- dark felted plane
- faint graticule
- cream index plates
- section map / legend
- grid references
- source stamps
- card-catalogue source drawer
- entry ledger / dossier
- viridian and amber provenance accents

Required class/system identity:

- root `.ca`
- atlas bar / legend
- section map
- subfilters
- worktable
- atlas plates
- keystone
- pinned lane
- entry ledger
- source cabinet
- composer
- setup strip
- mobile tab bar / FAB

Do not use Showcase `.sw-*` language.

Do not use Reader archive layout language.

Do not use grungeBoard.

Do not make image masonry the core product identity.

---

## Completed Phase Summary

### Phase 1 — Backend / Data Contract

Status: GREEN.

Implemented:

- `backend-logic/verseArch/recipes/collectionAtlasMetadata.js`
- `metadata.collectionAtlas`
- create path support
- update merge-preservation
- feed list projection
- feed item projection
- same-verse resource validation
- shareService enrichment

Final metadata shape:

metadata.collectionAtlas = {
  kind,
  title,
  note,
  sectionKey,
  sectionLabel,
  tags,
  sourceType,
  sourceLabel,
  sourceUrl,
  credit,
  capturedAt,
  featured,
  pinned,
  sortIndex,
  resourceIds,
  coverResourceId
}

Feed V2:

{
  contentFamily: "text_image",
  layoutFamily: "masonry",
  focusMode: "contextual"
}

Resource rule:

Store resource IDs only. Never signed URLs, storage keys, bucket names, private file URLs, or private resource bodies.

---

### Phase 2 — Catalog / Compiler Foundation

Status: GREEN.

Implemented:

- `boards_collections.recipes.collection_atlas`
- `/board` emits `collectionAtlas`
- `/board` does not emit `grungeBoard` for Collection Atlas
- base recipe-less `boards_collections` still emits `grungeBoard`
- recipe variants:
  - `moodboard_studio`
  - `reference_library`
  - `research_collection`
- setup task metadata
- command panel capabilities
- frontend scaffold registration
- full-bleed allowlist

Important compiler contract:

`manifest.recipe.key` must be exactly:

collection_atlas

That activates the Phase 1 backend guard.

---

### Phase 3 — Frontend Product Surface

Status: GREEN.

Implemented:

- real `CollectionAtlasBlock`
- pure adapter `collectionAtlasEntry.js`
- atlas home
- section map
- worktable
- entry plates
- keystone / featured area
- pinned lane
- Entry Ledger
- composer
- source cabinet
- setup strip
- empty/loading/error states
- owner/member/visitor role states
- mobile layout
- `focusPostId` guard/capture
- Resource Core-safe opening

The block listens for:

rora:collection-atlas-action

Handled actions:

- `new-entry`
- `open-atlas`
- `open-sections`
- `open-sources`
- `add-source`
- `manage-sections`
- `share-atlas`
- `view-setup`

---

### Phase 4 — Commands / Setup / Resource Pack

Status: GREEN.

Implemented:

- `collectionAtlasCommands.js`
- `collection_atlas` provider registration
- recipe label registration
- `COLLECTION_ATLAS_RUNTIME_ACTION`
- runtime bridge to `rora:collection-atlas-action`
- setup completion hardening
- `collection-atlas-starter-kit`
- Resource Pack registry entry
- Resource commands reused, not duplicated

Commands:

- `collection-atlas:new-entry`
- `collection-atlas:open-atlas`
- `collection-atlas:open-sections`
- `collection-atlas:open-sources`
- `collection-atlas:add-source`
- `collection-atlas:manage-sections`
- `collection-atlas:share-atlas`
- `collection-atlas:view-setup`

Setup tasks:

- `add-atlas-description`
- `add-first-entry`
- `create-first-section`
- `add-first-source`
- `pin-or-feature-entry`
- `import-starter-kit`
- `share-atlas`

Starter pack:

- key: `collection-atlas-starter-kit`
- placement: `verse.library`
- visibility: `owner_only`
- item types: text only
- item count: 7
- provenance: `metadata.provenance.source_pack_slug === "collection-atlas-starter-kit"`

---

### Phase 5 — Live E2E QA + Hardening

Status: GREEN.

Phase 5 ran a real live E2E probe against Supabase and passed 78/78 checks with zero residue.

It proved:

- real Collection Atlas verse creation
- real compiled manifest
- `/board` renders `collectionAtlas`
- `grungeBoard` suppressed for Atlas
- base `boards_collections` still keeps `grungeBoard`
- note-only entry creation
- link/source entry creation
- member/private/resource-attached entries
- metadata round trip
- update merge-preservation
- Feed V2 forcing
- feed list/item projection
- Resource Core `verse.library`
- resource privacy through real evaluator
- starter pack import
- setup completion
- commands
- share/focus route
- owner/member/visitor privacy
- zero DB residue

No product-source bugs were found.

One probe-only bug was fixed: the probe read `caption` instead of `text_content`.

Phase 5 deliberately deferred final screenshot/device visual QA to Phase 6.

---

## Known Remaining Phase 6 Work

Phase 6 must now prove:

- fresh-user clarity
- final visual polish
- device matrix
- screenshot/viewport pass
- composer usability
- source cabinet usability
- setup UX
- command UX
- owner/member/visitor UX
- long-content stress
- accessibility sanity
- final MVP verdict

Phase 6 should polish, not rediscover foundational backend failures.

---

## Known Deferrals Beyond MVP

Do not implement these in Phase 6:

- saved import
- legacy board import
- section-level share
- drag/drop ordering
- Variant Layer
- full Command Panel evolution
- user-authored resource packs / marketplace

These are not Phase 6 blockers unless the blueprint has changed.

---

## Critical Phase 6 Watch Items

1. Device screenshots were not completed in Phase 5.
2. `text` / `pdf` sourceType are backend-allowed but not exposed by MVP frontend UI.
   - They degrade safely to Note plate.
   - Optional Phase 6 polish: add exact text/pdf source stamps.
3. `add-atlas-description` and `share-atlas` are acknowledgement-backed.
   - This is accepted by the blueprint because no analytics table exists.
4. One cosmetic dead-code item exists in EntryLedger:
   - redundant ternary
   - unused prop
   - fix only if already touching that file for polish.
5. Do not weaken resource privacy to improve visuals.
6. Do not hide private resource titles/bodies/filenames from unauthorized users.
7. Do not bring back `grungeBoard` on Collection Atlas `/board`.
8. Do not use `?board=` for Collection Atlas.

## Operating Rule

This is Phase 6 for:

boards_collections.collection_atlas

This is the final fresh-user UX acceptance, visual polish, device-matrix, and MVP verdict phase.

Phase 5 already proved the backend/runtime path live:
- real Collection Atlas verse
- real compiled manifest
- create/edit entries
- metadata round trip
- feed projection
- Resource Core gating
- starter pack import
- command provider
- setup completion
- share/focus
- owner/member/visitor privacy
- zero residue

Phase 6 should polish, validate, and harden the actual user experience.

Do not re-architect.

Do not rewrite the recipe.

Do not change backend metadata contract unless a true blocking UX bug exposes a real implementation defect.

Do not change catalog/compiler unless Phase 6 finds a real route/manifest blocker.

Do not add SQL.

Do not add migrations.

Do not add new tables.

Do not add new Resource Core scopes.

Do not add new backend routes.

Do not add new share types.

Do not implement saved import.

Do not implement legacy board import.

Do not implement section-level share.

Do not implement drag/drop ordering.

Do not implement Variant Layer.

Do not implement full Command Panel evolution.

Phase 6 is about:
- fresh-user clarity
- visual fidelity
- device responsiveness
- layout polish
- copy polish
- interaction polish
- final acceptance

If a bug is found, fix it surgically, test it, document it.

If a visual issue is found, fix it without damaging the Field Table identity.

The final result should be a Collection Atlas verse that a fresh user can create, understand, populate, navigate, and share without confusion or visual embarrassment. Apparently that is a lot to ask of pixels, but here we are.

---

## Phase Identity

Recipe:

boards_collections.collection_atlas

Product name:

Collection Atlas

Archetype:

boards_collections

Current phase:

Phase 6 — Fresh-User UX Acceptance + Visual Polish

Executor:

Claude Code

Previous phase:

Phase 5 — Full Blueprint Compliance, Live E2E Stress Test + Hardening

Previous executor:

Claude Code

Expected result after this phase:

Collection Atlas MVP verdict

---

## Required Inputs To Read First

Read these before touching source:

docs/blueprint.md
docs/designSpecs.html
docs/parking3.md

Read all Collection Atlas reports:

docs/recipes/boards-collections/reports/phase0_preflight_audit.md
docs/recipes/boards-collections/reports/phase1_backend_data_contract_report.md
docs/recipes/boards-collections/reports/phase2_catalog_compiler_foundation_report.md
docs/recipes/boards-collections/reports/phase3_frontend_product_surface_report.md
docs/recipes/boards-collections/reports/phase4_commands_setup_resource_pack_report.md
docs/recipes/boards-collections/reports/phase5_live_e2e_qa_hardening_report.md
docs/recipes/boards-collections/reports/phase_minus1a_archetype_systems_recon.md
docs/recipes/boards-collections/reports/phase_minus1b_collection_atlas_deep_fit_audit.md

Read precedent reports:

docs/recipes/showcase-wall/reports/phase6_fresh_user_ux_acceptance_report.md
docs/recipes/showcase-wall/reports/phase5_live_e2e_qa_hardening_report.md

docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md
docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md

If paths differ, search:

Collection Atlas Phase 5
Showcase Phase 6 fresh user
Reader Phase 5 fresh user
fresh-user UX
device matrix
visual polish
overflow
screenshot
CollectionAtlasBlock
verse-collection-atlas.css
AtlasComposer
AtlasSourceCabinet
AtlasEntryLedger
AtlasSetupStrip

---

## Authority Order

Use this authority order:

1. Current repo source and live UI behavior.
2. Collection Atlas design spec.
3. Collection Atlas blueprint.
4. Phase 5 report.
5. Phase 4 report.
6. Phase 3 report.
7. Phase 2 report.
8. Phase 1 report.
9. Phase 0 report.
10. Showcase/Reader fresh-user precedent.
11. Older planning notes.

Important:

- The design spec wins on visual fidelity.
- The blueprint wins on behavior.
- Current source/live UI wins on what is actually happening.
- Phase 5 is the runtime proof baseline.
- Phase 6 should not reopen already-green backend architecture unless the UI proves a real bug.

---

## Current Proven State From Phase 5

Phase 5 proved:

- Live Collection Atlas verse creation works.
- `manifest.recipe.key === "collection_atlas"` activates backend guard.
- `/board` renders Collection Atlas, not `grungeBoard`.
- Base `boards_collections` still keeps `grungeBoard`.
- Note-only, link, member, private, and resource-attached entries create.
- Metadata merge-preserves on update.
- Feed list/item projection recovers `collectionAtlas`, `metadata`, and `visibility`.
- Resource Core `verse.library` is used safely.
- Owner/member/visitor privacy gates work.
- Starter pack imports 7 owner-only text resources with provenance.
- Commands are wired.
- Setup tasks complete honestly.
- Public share + `focusPostId` opens Entry Ledger.
- Cleanup had zero residue.
- No product-source bugs were found.
- Device screenshots and final visual polish were intentionally deferred to Phase 6.

Treat this as the baseline.

---

## Phase 6 Goal

Produce the final MVP verdict for Collection Atlas.

Phase 6 must prove:

1. A fresh user can create a Collection Atlas verse.
2. A fresh owner understands what to do next.
3. Empty state is clear.
4. First entry flow is clear.
5. Section flow is clear.
6. Source flow is clear.
7. Setup strip is helpful, not noisy.
8. Composer is usable.
9. Entry Ledger is readable.
10. Source Cabinet is understandable.
11. Command Panel actions are discoverable and functional.
12. Owner/member/visitor UX is clean.
13. Mobile UX is usable.
14. The design spec identity holds across devices.
15. No clipping, overflow, collapsed buttons, broken icons, or hostile layouts.
16. The MVP can be declared complete, or blockers are named honestly.

---

## Test Data / Cleanup Rules

Use fresh test data with a unique prefix:

ca_phase6_

If using live DB or browser probes, track every created object:

- verse id
- verse slug
- recipe instance
- subaccounts
- memberships
- posts
- resources
- resource links
- import runs
- setup rows
- share tokens
- storage uploads

Cleanup must remove test objects.

If Phase 6 uses only local/browser UI over an existing throwaway verse, document the verse and cleanup decision.

Do not touch unrelated user data.

Do not run broad destructive SQL.

Expected final state:

zero residue

If residue remains, document why.

---

# A. Fresh Builder Creation Acceptance

Create a new Collection Atlas verse from the actual user-facing creator/builder flow.

Minimum:

- create one fresh verse with `research_collection`
- verify `moodboard_studio` and `reference_library` appear as selectable variants
- if feasible, create or preview all three variants

Prove:

- Collection Atlas appears under `boards_collections`
- recipe copy is understandable to a normal user
- variant labels are clear
- variant summaries are useful
- section presets make sense
- starter metadata is visible/understandable where expected
- default surface routes to `/board`
- created verse opens cleanly
- no old roadmap placeholder appears
- no Showcase/Reader copy leaks
- no internal metadata jargon appears to users

Fix copy/UX issues if found.

---

# B. First-Load Fresh Owner UX

Open a fresh empty Collection Atlas as owner.

Verify:

- the owner immediately understands what this verse is for
- empty state is not dead/blank
- setup strip appears
- setup tasks are ordered sensibly
- primary action is obvious
- source cabinet empty state is understandable
- section map/legend does not feel broken when empty
- no scary internal error/copy appears
- no generic feed language appears
- no "Phase 3 pending" or scaffold text remains
- no grungeBoard elements appear
- Command Panel access is discoverable

Fresh-owner first-use success path:

1. Read empty state.
2. Add first entry.
3. Choose/create section.
4. Add or import first source.
5. Pin or feature entry.
6. Share/open atlas.

This flow must feel intentional.

---

# C. First Entry / Composer UX

Test composer from empty state, FAB, Command Panel, and edit flow.

Verify fields:

- title
- note
- section
- tags
- source type
- source label
- source URL
- credit
- visibility
- pinned
- featured
- resource attachments
- media/cover if available
- capturedAt/sortIndex if advanced UI exposes them

Check usability:

- required title clearly indicated
- invalid URL shows friendly error
- long title wraps/behaves
- long note does not break layout
- many tags do not overflow
- section selection is clear
- source type labels are understandable
- resource attachment picker is understandable
- save/cancel states are clear
- loading/saving state is clear
- create success visibly updates the atlas
- edit success visibly updates the card/ledger
- failed create/update shows useful error copy
- keyboard/tab order is not terrible
- mobile composer is usable

Do not create fake upload behavior.

If media upload is present, verify it does not dominate or break text-first entries.

---

# D. Atlas Home Visual / UX Polish

Using a populated atlas, verify:

- `.ca` field-table identity holds
- dark felt plane + graticule visible
- cream index plates readable
- section map feels like a map/legend, not random chips
- keystone area is visually distinct
- pinned lane is readable
- worktable masonry/grid is balanced
- text-only cards look intentional
- link cards look intentional
- file/reference cards look intentional
- image cards do not make text cards feel broken
- grid references are visible but not noisy
- source stamps are visible but not obnoxious
- tags wrap/clamp gracefully
- visibility tags are understandable for owner
- no icons collapse
- no clipped source stamps
- no overlapping pins/ribbons
- no horizontal scroll
- no generic feed / Pinterest / Showcase feel

Distinctiveness test:

Temporarily use mostly text-only entries or mentally ignore images.

The atlas must still read as a navigable collection through:

- title
- note
- section
- tags
- source
- credit
- grid reference
- ledger

If it collapses into "just cards," fix the visual hierarchy.

---

# E. Sections / Filtering UX

Verify:

- all section presets display correctly
- custom/non-preset sections behave well
- uncategorized section behaves well
- section counts are correct
- selected section is obvious
- All/Pinned/Featured filters are obvious
- tag filters are usable
- long section labels do not break layout
- many sections do not overflow
- empty section state is helpful
- mobile section band works
- switching sections does not reset unrelated state badly
- pinned/featured count updates after edits

Fix confusing or broken behavior.

---

# F. Entry Ledger UX

Open multiple entries.

Verify:

- ledger feels like a dossier/detail view
- title/note/source/credit/captured date are readable
- long source URL wraps or truncates safely
- attached source list is understandable
- neutral hidden-source count is clear and not creepy
- related entries are useful or harmless
- edit/pin/feature/share controls are clear for owner
- member/visitor do not see owner controls
- close/back behavior is obvious
- direct focus link opens ledger
- invalid focus link falls back with friendly copy
- ledger does not trap scroll on mobile
- ledger is readable on small screens

Fix any blocking issue.

---

# G. Source Cabinet UX

Verify source cabinet across states:

- empty
- after manual resource creation
- after starter pack import
- many sources
- mixed visibility
- text resource
- link resource
- file/image/pdf if available
- access denied
- resource open error

Check:

- it feels like a card-catalogue drawer, not a generic file manager
- type labels are clear
- visibility labels are clear
- owner-only resources are clear to owner
- unauthorized viewers do not see private titles/bodies
- add source routes to existing Resource Core flow
- import starter pack is discoverable
- source list does not overflow badly
- mobile source view/sheet works
- opening resources is explicit, not automatic
- errors are helpful

Do not duplicate Resource Core management.

---

# H. Setup UX

Verify all seven tasks:

add-atlas-description
add-first-entry
create-first-section
add-first-source
pin-or-feature-entry
import-starter-kit
share-atlas

Check:

- labels are user-friendly
- task order makes sense
- task descriptions are helpful if present
- completed state is visually clear
- incomplete state is not noisy
- setup strip does not dominate the atlas
- setup panel/view is useful
- actions route to the right place
- setup completion survives refresh
- repeated actions do not create confusing duplicates
- member/visitor never see owner setup
- import-starter-kit completes only after real import
- share-atlas completion does not lie

Fix confusing copy or broken routing.

---

# I. Command Panel UX

Test all commands from actual Command Panel:

collection-atlas:new-entry
collection-atlas:open-atlas
collection-atlas:open-sections
collection-atlas:open-sources
collection-atlas:add-source
collection-atlas:manage-sections
collection-atlas:share-atlas
collection-atlas:view-setup

For each:

- command appears in right context
- command label is clear
- command group is sensible
- icon is present/sensible if command system supports icons
- role gate is correct
- command does what label says
- command works from atlas route
- command handles wrong route/unmounted state safely
- add-source opens global Resource Core create flow
- view-setup opens setup view/panel
- share-atlas copies/opens correct route
- no duplicate resource commands created
- no fake success

Check owner/member/visitor command lists.

Fix any confusing label/action mismatch.

---

# J. Share / Focus UX

Test public entry share and whole-atlas share.

Entry share:

- public entry share opens:
  /verse/<slug>/board?focusPostId=<postId>
- Entry Ledger opens directly
- title/note/source in share preview are sane
- private/member entries cannot be publicly shared
- invalid focusPostId fallback is friendly
- inaccessible focusPostId fallback is friendly
- URL param cleanup does not break refresh/back

Whole atlas:

- share/copy opens:
  /verse/<slug>/board
- opens atlas home

Verify no accidental use of `?board=` for Collection Atlas.

---

# K. Owner / Member / Visitor UX

Test at least owner and visitor.

Test member if harness supports it.

Owner:

- sees setup
- sees add/edit/pin/feature
- sees source management
- sees owner-only resource labels
- can import starter kit
- can use commands

Member:

- sees public/member entries
- sees allowed resources
- no owner controls
- no setup strip
- commands gated correctly

Visitor:

- sees public entries only
- sees public resources only
- no owner/member private hints
- no setup/edit controls
- commands gated correctly
- empty visitor copy is clear

Fix any privacy wording or chrome leak.

---

# L. Device Matrix / Screenshot Pass

Test these viewports:

1. 1440x900
2. 1280x800
3. 1024x768
4. 820x1180
5. 430x932
6. 390x844
7. 360x740

For each viewport, check at minimum:

- empty owner state
- populated atlas home
- sections view
- entry ledger
- composer
- source cabinet
- setup panel/strip
- command-triggered view if feasible

Check:

- no horizontal overflow
- no clipped cards
- no clipped buttons
- no clipped bottom tab bar
- no unusable FAB
- no section-map overflow trap
- no source cabinet offscreen trap
- no ledger scroll trap
- no composer scroll trap
- no overlapping pins/stamps/ribbons
- no collapsed icons
- no tag overflow
- no long URL overflow
- tap targets usable
- important text readable
- spacing feels deliberate

If screenshot tooling exists, save screenshots under an appropriate reports/artifacts folder and reference paths in the report.

If screenshots are not stored, document the viewport checks manually.

Do not skip the small screens. Humans keep buying phones, so apparently we must care.

---

# M. Long Content / Edge Case Visual Stress

Create or simulate entries with:

- very long title
- very long note
- many tags
- long tag
- long section label
- long source label
- long source URL
- no note
- no source
- no tags
- no media
- pinned + featured
- many resources
- hidden resources
- many entries
- one entry
- zero entries

Verify:

- clamps/wraps work
- cards remain readable
- ledger remains usable
- composer remains usable
- mobile remains usable
- no layout explosions

Fix obvious issues.

---

# N. Accessibility / Usability Sanity Pass

This is not a full accessibility audit, but do a sane pass:

- buttons have accessible labels or clear text
- icon-only buttons have labels/titles/aria where project style supports
- focus states are not invisible
- color contrast is not obviously awful
- keyboard tab order is not catastrophic
- modal/sheet close controls are obvious
- loading/error messages are readable
- actions are not color-only
- tap targets are reasonable on mobile

Fix low-risk obvious issues.

---

# O. Regression Tests

After fixes, run:

Collection Atlas:

node backend-logic/tests/collectionAtlasMetadataContract.mjs
node backend-logic/tests/collectionAtlasBackendWiringContract.mjs
node backend-logic/tests/collectionAtlasCatalogCompilerContract.mjs
node backend-logic/tests/collectionAtlasFrontendSourceContract.mjs
node backend-logic/tests/collectionAtlasCommandsContract.mjs
node backend-logic/tests/collectionAtlasResourcePackContract.mjs

Live probe:

node backend-logic/scripts/collectionAtlasPhase5RuntimeLiveProof.mjs

Resource packs:

node backend-logic/tests/resourcePacksContract.mjs

Reader/Showcase:

node backend-logic/tests/readerMetadataContract.mjs
node backend-logic/tests/showcaseMetadataContract.mjs
node backend-logic/tests/showcaseBackendWiringContract.mjs
node backend-logic/tests/readerCatalogCompilerContract.mjs
node backend-logic/tests/showcaseCatalogCompilerContract.mjs
node backend-logic/tests/showcaseCommandsContract.mjs

Builder/compiler:

node backend-logic/tests/builderCatalogContract.mjs
node backend-logic/tests/builderCatalogCompilerConsistency.mjs
node backend-logic/tests/builderCompilePreviewContract.mjs

Frontend build:

cd rora-frontend
npm run build

Also run:

git diff --check

Run syntax checks on changed JS/MJS/CJS files.

If screenshots/playwright tests are added, run them and document commands.

---

## Bug / Polish Fix Rules

Every fix must be documented.

For each issue fixed:

- Area:
- Requirement:
- Symptom:
- Repro:
- Root cause:
- Files changed:
- Fix:
- Test/verification:
- Residual risk:

Do not do broad refactors.

Do not weaken the design identity.

Do not use generic UI because it is easier.

Do not hide serious UX problems as "polish" if they block a fresh user.

---

## Phase 6 Acceptance Gates

Mark each passed / failed / partial:

1. Required docs/reports read.
2. Current source/live UI inspected before edits.
3. Fresh Collection Atlas verse created from user-facing flow.
4. All three variants visible/selectable or previewed.
5. Created verse opens `/board`.
6. No scaffold/pending text remains.
7. No grungeBoard appears.
8. Fresh owner empty state is clear.
9. Setup strip is useful and not overpowering.
10. First-entry flow works.
11. First-section flow works.
12. First-source flow works.
13. Pin/feature flow works.
14. Starter-kit import flow is discoverable.
15. Share flow works.
16. Composer create UX is usable.
17. Composer edit UX is usable.
18. Composer validation copy is helpful.
19. Atlas home visual identity matches design spec.
20. Section map/legend is usable.
21. Cards/plates are readable.
22. Text-only cards look intentional.
23. Keystone/pinned treatment is clear.
24. Entry Ledger is readable/useful.
25. Source Cabinet is understandable.
26. Setup panel/tasks are understandable.
27. Command Panel actions work and labels are clear.
28. Owner/member/visitor UX is clean.
29. No private-resource chrome/title/body leak.
30. Share/focus UX is clean.
31. Device matrix checked:
    - 1440x900
    - 1280x800
    - 1024x768
    - 820x1180
    - 430x932
    - 390x844
    - 360x740
32. No blocking horizontal overflow.
33. No blocking clipping/overlap.
34. Mobile bottom tab/FAB usable.
35. Mobile composer usable.
36. Mobile ledger usable.
37. Mobile source view/sheet usable.
38. Long content stress checked.
39. Accessibility sanity pass completed.
40. Visual distinctiveness test passed.
41. Collection Atlas contracts pass.
42. Live probe passes.
43. Resource pack contracts pass.
44. Reader/Showcase regressions pass.
45. Builder/compiler regressions pass.
46. Frontend build passes.
47. git diff --check passes.
48. Cleanup/residue documented.
49. No SQL/migration/new table/new scope/new route/new share type added.
50. Phase 6 report written.
51. Final MVP verdict given.

---

## Required Report

Create:

docs/recipes/boards-collections/reports/phase6_fresh_user_ux_acceptance_report.md

Use this structure:

# Collection Atlas Recipe Phase 6 Fresh-User UX Acceptance + Visual Polish Report

## 0. Phase Context
- Recipe:
- Phase:
- Date:
- Executor:
- Branch / commit:
- Source docs read:
- Files changed:
- Tests run:
- Fresh test verse:
- Screenshot/device artifacts:
- Cleanup status:

## 1. Executive Verdict
- Overall status:
- Fresh-user UX:
- Visual fidelity:
- Device matrix:
- Composer UX:
- Source cabinet UX:
- Setup UX:
- Command Panel UX:
- Role/privacy UX:
- Accessibility sanity:
- Regressions:
- Cleanup/residue:
- New tables/scopes:
- Biggest blocker:
- Final MVP verdict:

## 2. Fresh Builder Creation Proof
Document builder flow, variant visibility, created verse, first route.

## 3. First-Use Owner UX
Document empty state, setup strip, first action clarity.

## 4. Composer UX
Document create/edit validation, media/text/resource flows.

## 5. Atlas Home / Sections / Cards
Document visual identity, section map, cards/plates, keystone/pinned.

## 6. Entry Ledger UX
Document detail view, share/focus, long content, mobile behavior.

## 7. Source Cabinet UX
Document empty/imported/manual resource states and safe access.

## 8. Setup UX
Document all seven tasks and user clarity.

## 9. Command Panel UX
Document command labels/actions/role gates.

## 10. Role / Privacy UX
Document owner/member/visitor behavior.

## 11. Device Matrix / Screenshot Pass
Table:
- viewport
- views checked
- status
- issues found
- fix/deferral

## 12. Long Content / Edge Case Stress
Document stress cases and outcomes.

## 13. Accessibility / Usability Sanity
Document labels, focus, tap targets, contrast, close controls.

## 14. Bugs / Polish Fixes
For each:
- Area:
- Requirement:
- Symptom:
- Root cause:
- Files changed:
- Fix:
- Verification:

## 15. Regression Tests
List all commands/results.

## 16. Cleanup / Residue
Document cleanup and residue status.

## 17. Acceptance Gates
Mark all Phase 6 gates passed/failed/partial.

## 18. Known Deferrals
Saved import, legacy board import, section-level share, drag/drop ordering, Variant Layer, full Command Panel evolution, user-authored packs.

## 19. Final MVP Verdict
Choose one:

GREEN — Collection Atlas MVP complete.
YELLOW — Collection Atlas usable but has named blockers before MVP.
RED — Collection Atlas not MVP-ready.

Include rationale.

---

## Completion Message

When done, reply with:

- Phase 6 status:
- Report path:
- Fresh UX:
- Visual fidelity:
- Device matrix:
- Composer:
- Source cabinet:
- Setup:
- Commands:
- Role/privacy:
- Bugs fixed:
- Tests:
- Cleanup/residue:
- New tables/scopes:
- Final MVP verdict: