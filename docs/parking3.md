# Claude Code Task: Phase 4 Live E2E QA + Surgical Hardening for `editorial_journal.reader`

## Operating Rule For This Phase

This phase must be self-contained.

Do not rely on chat history, memory, assumptions, or prior agent knowledge.

Before testing or changing anything, gather context directly from:

```txt
1. The current repo
2. The Reader blueprint
3. The Reader design spec
4. The Phase 0 preflight audit report
5. The Phase 1 backend/data contract report
6. The Phase 2 catalog/compiler foundation report
7. The Phase 3 frontend Reader experience report
8. The current implementation files
9. Existing test scripts and app runtime instructions
```

Start with recon. Then perform live QA. Fix bugs as they are found.

This phase is not just a passive audit. It is a **test-and-harden phase**.

If a bug is found and the fix is within the Reader recipe scope, fix it in this phase.

If a bug requires large unrelated platform reconstruction, document it clearly, add the safest small mitigation if possible, and mark it as deferred.

This phase must leave behind a durable Phase 4 report so the project can determine whether Reader is MVP-complete and awaiting polish.

---

## Phase Identity

Recipe:

```txt
editorial_journal.reader
```

Display name:

```txt
Reader
```

Current phase:

```txt
Phase 4 Live E2E QA + Surgical Hardening
```

Recommended executor:

```txt
Claude Code
```

Reason:

```txt
Phase 4 requires live browser/runtime QA plus surgical fixes across frontend state, routing, resources, composer behavior, focusPostId, permissions, mobile layout, and visual edge cases.
```

Codex can be used afterward for a second broad audit if desired, but Claude Code should run this phase first because this phase must fix bugs as it catches them.

---

## Required Source Docs To Read First

Locate and read:

```txt
docs/blueprint.md
docs/designSpecs.html
docs/recipes/reader/reports/phase0_preflight_audit.md
docs/recipes/reader/reports/phase1_backend_data_contract_report.md
docs/recipes/reader/reports/phase2_catalog_compiler_foundation_report.md
docs/recipes/reader/reports/phase3_frontend_reader_experience_report.md
```

If paths differ, search for:

```txt
editorial_journal.reader
Reader Recipe Phase 0 Preflight Audit
Reader Recipe Phase 1 Backend/Data Contract Report
Reader Recipe Phase 2 Catalog/Compiler Foundation Report
Reader Recipe Phase 3 Frontend Reader Experience Report
Reader Recipe Design Spec
reader-recipe-blueprint
designSpecs.html
blueprint.md
```

Also inspect the implementation files from Phase 3:

```txt
rora-frontend/src/blocks/features/readerArchiveBlock.jsx
rora-frontend/src/blocks/features/reader/readerWork.js
rora-frontend/src/blocks/features/reader/ReaderView.jsx
rora-frontend/src/blocks/features/reader/ReaderComposer.jsx
rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx
rora-frontend/src/commands/providers/readerCommands.js
rora-frontend/src/verse-reader.css
rora-frontend/src/Verse.jsx
rora-frontend/src/verseNav.jsx
rora-frontend/src/blocks/features/verseReaderBlock.jsx
backend-logic/verseArch/templateCompiler/compiler.cjs
backend-logic/verseArch/recipes/readerMetadata.js
```

---

## Authority Order

When sources disagree, use this order:

```txt
1. Current repo code
2. Live runtime/browser behavior
3. Phase 3 report
4. Phase 2 report
5. Phase 1 report
6. Phase 0 report
7. Reader blueprint
8. Reader design spec
9. Older planning reports
```

The blueprint is the system/data/behavior contract.

The design spec is the visual/layout contract.

Live behavior wins over assumptions. If tests say green but the browser breaks, the browser is right. Tragic, but here we are.

---

## Correctness Reference Rule

When deciding whether a Reader feature, component, flow, or state is correct, use:

1. `docs/blueprint.md` as the source of truth for product behavior, data contracts, system scope, routing, resource handling, security, and feature intent.
2. `docs/designSpecs.html` as the source of truth for visual layout, hierarchy, spacing, styling, and component appearance.
3. Phase 1-3 reports as implementation history, completed-work records, and known-deferred-work records.
4. Current repo/live runtime as the factual state of what is currently implemented.

If Claude Code is unsure what a feature or component should do, it must check the blueprint first.

If a feature exists in the repo but does not match the blueprint, treat it as a bug unless a later phase report explicitly documents and justifies the deviation.

If the design spec differs from the blueprint:
- blueprint wins for behavior, data, resource access, routing, security, permissions, and scope.
- design spec wins for layout, visual hierarchy, spacing, styling, and component appearance.

If the live app differs from the blueprint or design spec:
- fix it if the fix is within Reader Phase 4 scope.
- document it as deferred only if fixing it requires major unrelated platform reconstruction.

Do not treat “currently implemented” as “correct” by default.

## Phase 4 Mission

Certify Reader as an MVP-complete recipe by running real live QA and fixing bugs found along the way.

Phase 4 must answer:

```txt
Can a real user create a Reader Verse, publish a work, attach references, read it, share it, and have permissions/mobile behavior work correctly?
```

By the end of Phase 4, Reader should be:

```txt
fully wired
resource-connected
usable end-to-end
live-E2E verified
permission-checked
mobile-checked
ready for final polish
```

This phase should not build a new product architecture. It should harden the recipe already built in Phases 1-3.

---

## Phase 1-3 Status You Can Rely On

## Phase 1 Backend Contract

Phase 1 made backend Reader metadata green.

Expected truths:

```txt
- Reader create preserves metadata.reader.
- Reader update preserves/merges metadata.reader.
- /verses/feed/item returns metadata and/or reader projection.
- /verses/feed enriches Reader metadata.
- resourceIds and coverResourceId are same-verse validated.
- private/member resources do not leak signed access through feed projection.
- verse-post share can use metadata.reader.title/excerpt.
- no new tables/scopes/routes were introduced.
```

Important module:

```txt
backend-logic/verseArch/recipes/readerMetadata.js
```

## Phase 2 Catalog/Compiler Contract

Phase 2 made Reader a real recipe.

Expected truths:

```txt
- editorial_journal.recipes.reader exists.
- Builder exposes Reader as a live recipe.
- manifest.recipe.key = "reader" compiles.
- readerArchive is emitted.
- one-region Reader runtime compiles.
- no chat/boards/discovery/gathering surfaces compile.
- readerArchive is registered.
```

## Phase 3 Frontend Contract

Phase 3 built the Reader frontend surface.

Expected truths:

```txt
- ReaderArchiveBlock is the full archive surface.
- Reader View exists with Ink/Paper mode.
- ReaderWorkComposer create/edit exists.
- Reference Shelf uses verse.library resources.
- Reader command provider exists.
- focusPostId opens Reader View inside Reader archive.
- resource access uses Resource Core getResourceAccess.
- mobile CSS exists.
```

But Phase 3 did **not** run full live browser + DB creator/runtime E2E. That is Phase 4’s main job.

---

## Hard Constraints

Do not create:

```txt
- new archetype
- new works table
- new author table
- new topic table
- new featured works table
- new resource scopes
- article/<postId> resource scope
- issue/<issueId> resource scope
- reader/main resource scope
- source/<sourceId> resource scope
- citation graph
- peer-review system
- issue lifecycle
- PDF annotation system
- advanced search
```

Do not convert Reader into:

```txt
- social feed
- chat room
- board system
- discovery/trending surface
- community dashboard
```

Do not bypass Resource Core access control.

Do not expose signed file URLs in feed/list/view metadata.

Do not fake features.

If something is not wired, either wire it properly or mark it deferred in the report.

---

## Migration / SQL / Backend Change Rule

Migrations, SQL, and backend changes are allowed if they are required to satisfy Phase 4 acceptance gates.

Do not avoid a necessary backend/schema/RPC change because of previous phase constraints.

However:

```txt
- keep changes minimal
- justify every backend/SQL change
- preserve non-Reader behavior
- do not introduce new Reader tables/scopes unless absolutely proven necessary
- add tests/probes for every backend change
```

Expected backend work should be small because Phase 1 was green.

---

## Phase 4 Recon Process

Before testing or fixing, inspect:

```txt
1. How to run the app locally.
2. How to run backend and frontend tests.
3. How to run or create Playwright/browser E2E.
4. How to create a test Reader Verse safely.
5. How to create users/roles or simulate owner/member/visitor states.
6. How to create public/member/private resources safely.
7. How to clean up all test data.
8. How share/focusPostId landing works.
9. How current Reader blocks mount in the runtime.
10. How mobile viewport testing is performed in the repo.
```

Summarize the recon in the Phase 4 report before listing changes.

---

## Required QA + Fix Areas

## 1. Full Creator → Runtime E2E

Run a real browser or API+browser proof.

Required flow:

```txt
1. Create a new Reader Verse through the builder/creator if possible.
2. Confirm the selected recipe is editorial_journal.reader.
3. Confirm verse_recipe_instances persists recipe_key = reader if the system uses that table.
4. Enter the verse through the normal /enter or runtime route.
5. Confirm compiled manifest.recipe.key = reader.
6. Confirm the runtime emits and mounts readerArchive.
7. Confirm the full-bleed archive renders without generic feed/chrome takeover.
8. Confirm the archive shows masthead, topics, setup strip, works area, reference area, author/about, and stats.
```

If a full creator flow is not possible in the environment, create the closest safe proof:

```txt
- API-created Reader verse
- seeded compiled manifest
- runtime load proof
- documented limitation
```

But do not stop at unit tests only.

---

## 2. Publish First Reader Work

From the live Reader archive, test the composer.

Required flow:

```txt
1. Open ReaderWorkComposer from New work / setup task / command provider.
2. Fill title, excerpt, body-lite, topic, visibility, sourceLabel.
3. Attach zero resources first.
4. Publish.
5. Confirm the work appears in Latest and Works Index.
6. Confirm metadata.reader fields are present in returned feed item/list.
7. Confirm topic chip count updates.
8. Confirm Reader View opens from the work.
9. Edit the work.
10. Confirm metadata.reader merges/preserves fields after update.
11. Toggle featured if implemented.
12. Confirm featured section updates.
```

Fix any break found.

---

## 3. Reference Shelf + verse.library

Test Resource Core integration.

Required flow:

```txt
1. Add a link resource through existing Command Panel Resources flow.
2. Add a text resource/note if supported.
3. Add/upload a PDF/file resource if environment supports upload.
4. Confirm resources appear in Reader Reference Shelf.
5. Confirm visual filters work:
   - All
   - PDFs & Files
   - Source Links
   - Notes
6. Confirm owner empty state disappears.
7. Open link resource.
8. Open text note.
9. Open file/PDF via getResourceAccess.
10. Confirm signed/public URL is fetched only at open time.
11. Confirm no signed URL is rendered in shelf/feed/Reader metadata.
```

Fix any break found.

---

## 4. Attach Resources To Work

Test per-work references.

Required flow:

```txt
1. Create or edit a Reader work.
2. Select existing verse.library resourceIds.
3. Save.
4. Confirm metadata.reader.resourceIds persists.
5. Open Reader View.
6. Confirm attached references appear.
7. Open attached reference.
8. Confirm Resource Core access path is used.
9. Confirm removing/editing resourceIds updates the view.
```

Also test invalid/stale/cross-verse ids if a safe probe exists.

---

## 5. Owner / Member / Anonymous Permissions

Run multi-role tests.

Minimum roles:

```txt
owner
member
anonymous/visitor
```

If possible, also test:

```txt
non-member logged-in user
```

Required checks:

```txt
Owner:
- sees setup strip
- sees New work
- sees Add reference
- sees edit/feature controls
- sees visibility tags
- can publish work
- can add/open resources

Member:
- does not see owner controls
- can see public/member-visible resources allowed by Resource Core
- cannot access owner-only/private resources

Anonymous/visitor:
- does not see owner controls
- sees public archive and public works
- does not see private/member-only resources
- cannot open private/member-only file URLs
- receives a safe denial/toast if trying to open restricted access
```

Fix any permission leak or false owner-control exposure.

This is critical. Do not handwave it. Tiny permission bugs grow up to become lawsuits wearing shoes.

---

## 6. Share + focusPostId Landing

Test both archive share and work share.

Required flow:

```txt
1. Share the Reader archive.
2. Confirm archive link opens the Reader archive surface.
3. Share a public Reader work.
4. Confirm share title uses metadata.reader.title.
5. Confirm share description uses metadata.reader.excerpt.
6. Open shared work link.
7. Confirm ?focusPostId= lands inside Reader archive and opens Reader View.
8. Confirm verseNav does not replace Reader with aesthetic post focus.
9. Confirm non-public/private work sharing is blocked or safely gated.
```

Fix any route/focus/share issue.

Do not create a new share type.

---

## 7. Reader View Modal Path

Phase 3 documented one gap:

```txt
OPEN_VERSE_READER modal path does not hydrate attached resources.
```

Fix this if feasible.

Required behavior:

```txt
- VerseReaderBlock should render metadata.reader through ReaderView.
- If metadata.reader.resourceIds exist, attached resources should hydrate when verseId is available.
- Do not expose inaccessible/private resources.
- Use Resource Core list/access helpers.
```

If hydration is too risky, document clearly and leave a minimal safe fallback.

But prefer fixing it in Phase 4.

---

## 8. Mobile + Responsive QA

Test at minimum:

```txt
desktop: 1440px
tablet: 1024px
mobile: 390px or 375px
small mobile: 320px if feasible
```

Required checks:

```txt
- no horizontal overflow
- masthead readable
- topic chips usable
- works cards not cramped
- reference shelf usable
- Reader View body readable
- metadata above body on mobile
- resources below body on mobile
- composer usable on mobile
- command actions usable
- no fixed-position toast/note trap caused by containment
```

Fix layout bugs.

If the design spec bottom tabbar is still missing and the current scrollable chrome is usable, decide whether to add the bottom tabbar now or document it as polish.

If mobile navigation feels awkward or broken, implement the bottom tabbar.

---

## 9. Visual QA Against Design Spec

Compare live Reader UI to the design spec.

Check:

```txt
- Ink Archive near-black canvas
- brass accent
- paper-like graphite panels
- editorial masthead
- topic chips
- latest work hero
- featured cards
- works index rows
- reference shelf
- stats
- author strip
- owner setup strip
- empty states
- Reader View Ink/Paper mode
- composer layout
```

Fix obvious visual bugs:

```txt
- bad spacing
- unreadable text
- broken contrast
- misaligned cards
- cramped mobile cards
- icons/actions unclear
- overflow
- incorrect z-index
- awkward empty states
```

Do not over-polish endlessly. Phase 4 is hardening, not a design festival where CSS goes to find itself.

---

## 10. Command Provider QA

Test Reader commands.

Commands expected:

```txt
reader:new-work
reader:open-references
reader:add-reference
reader:manage-topics
reader:feature-work
reader:edit-profile
reader:view-setup
reader:share-archive
reader:design
reader:stats
reader:report-archive
```

Required checks:

```txt
- commands appear only for Reader recipe
- owner-only commands are owner-only
- member/visitor do not see owner actions
- commands trigger the correct Reader in-surface action
- READER_RUNTIME_ACTION bridge works
- no chat/community commands appear as primary Reader actions
- Resource commands still work
```

Fix any command routing/capability issue.

---

## 11. Setup Task QA

Reader setup tasks:

```txt
add-archive-description
complete-author-bio
choose-topics
publish-first-work
add-first-reference
feature-work
share-reader
```

Required checks:

```txt
- setup strip appears for owner/admin
- setup strip does not appear for visitor/member
- completed tasks reflect recipeState.setup_tasks
- task click completes task only when expected by existing system behavior
- each task performs the honest action:
  - publish-first-work opens composer
  - add-first-reference opens references/resource flow
  - choose-topics scrolls/focuses topic area or equivalent
  - feature-work points to works/feature action
  - share-reader opens share/copy action
```

Fix any fake/no-op action unless intentionally documented.

---

## 12. Regression QA

Run existing tests and verify no unrelated recipe broke.

Required regression checks:

```txt
- channel_hub still compiles
- hearth still compiles
- open_hours still compiles
- recipe-less editorial_journal still behaves as before
- generic feed still works outside Reader
- non-Reader post create/update still works
- resource packs still pass
- Phase 1 metadata contract still passes
- Phase 2 catalog/compiler contract still passes
```

Run available tests:

```txt
cd backend-logic && node tests/readerMetadataContract.mjs
cd backend-logic && node tests/readerCatalogCompilerContract.mjs
cd backend-logic && node tests/readerWorkAdapterContract.mjs
cd backend-logic && node tests/resourcePacksContract.mjs
cd backend-logic && npm run check:syntax
cd rora-frontend && npm run build
```

Use actual repo commands if they differ.

---

## 13. Pagination / Load More

Phase 3 documented:

```txt
archive fetches one page, limit 48
```

Test behavior with more than 48 works if feasible.

If the UI silently hides additional works, add a simple Load More using the existing cursor/next page flow.

If not feasible in this phase, document it clearly.

Do not build advanced search.

---

## 14. Overlay / Portal Hardening

Phase 3 documented possible fixed-position containment issues for toast/text-note overlays.

Test:

```txt
- toast position on desktop
- toast position on mobile
- text-note viewer position
- composer overlay/modal position
- Reader View overlay position
```

If overlay position is trapped inside a contained block, portal it to the verse runtime root or nearest safe app overlay root.

Fix if visible.

---

## 15. Optional Small Polish Items

Only do these if core gates are already passing:

```txt
- add mobile bottom tabbar if current mobile nav is awkward
- add coverResourceId picker from existing image/file resources
- add Load More pagination
- improve empty-state copy
- improve command labels
- improve small spacing/contrast issues
```

Do not let optional polish block core QA.

---

## Explicit Non-Goals For Phase 4

Do not build:

```txt
- new tables
- new resource scopes
- citation graph
- peer review
- issue lifecycle
- PDF annotation
- advanced search
- full longform Mode A
- unrelated Rora-wide redesign
- unrelated recipe rewrites
```

Do not broaden Phase 4 into general platform refactoring.

Fix bugs that block Reader. Document unrelated platform issues separately.

---

## Bug Fix Policy

When a bug is found:

```txt
1. Reproduce it.
2. Identify whether it is Reader-specific or platform-wide.
3. If Reader-specific, fix it in this phase.
4. If platform-wide but blocking Reader, add the smallest safe fix.
5. If platform-wide and not blocking Reader, document it as deferred.
6. Add or update a test/probe when practical.
7. Record the bug and fix in the Phase 4 report.
```

Do not leave known Reader-blocking bugs unfixed unless the fix requires a major architecture change.

---

## Required Phase 4 Report

Create:

```txt
docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md
```

If the directory does not exist, create it.

Use this exact structure:

```md
# Reader Recipe Phase 4 Live E2E QA + Hardening Report

## 0. Phase Context Packet
- Recipe:
- Current phase:
- Previous reports read:
- Source docs read:
- Repo branch / commit:
- Date:
- Executor:
- Implementation writes made:

## 1. Executive Verdict
- Overall result:
- MVP-complete status:
- Live creator/runtime E2E status:
- Permission/security status:
- Resource integration status:
- Mobile/visual status:
- Biggest remaining blocker:
- Migration / SQL / backend changes used:
- Recommended next phase:
- Recommended next executor:

## 2. What Reader Is
Summarize the recipe in 10-15 lines so future agents understand it without chat context.

## 3. Phase 1-3 Contract Status
Summarize what this phase relied on.

## 4. Recon Summary
List files inspected and runtime setup discovered.

## 5. Live E2E Results
Document:
- creator flow
- recipe instance persistence
- runtime load
- manifest.recipe.key
- readerArchive mount
- publish work
- attach resource
- open Reader View
- share/focusPostId
- cleanup

## 6. Bugs Found And Fixed
For each bug:
- symptom
- reproduction
- root cause
- fix
- files changed
- test/proof

## 7. Bugs Found And Deferred
For each:
- symptom
- severity
- why deferred
- recommended future fix

## 8. Permission / Security QA
Document:
- owner behavior
- member behavior
- visitor/anonymous behavior
- private/member resource access
- signed URL behavior
- any leaks found/fixed

## 9. Resource QA
Document:
- link
- text
- file/PDF
- resource shelf
- attached resources
- access behavior
- empty states

## 10. Composer QA
Document:
- create
- edit
- featured toggle
- topic behavior
- visibility behavior
- metadata.reader proof

## 11. Reader View QA
Document:
- archive click
- focusPostId
- modal path
- attached resource hydration
- Ink/Paper mode

## 12. Command Provider / Setup QA
Document:
- commands tested
- setup tasks tested
- owner/member/visitor differences

## 13. Mobile / Visual QA
Document:
- desktop
- tablet
- mobile
- overflow
- readability
- spacing/contrast
- design-spec fidelity
- fixes made

## 14. Regression Tests Run
For each:
- command
- result
- what it proves
- failures/limitations

## 15. Exact Files Changed

## 16. Acceptance Gate Status
Mark each Phase 4 gate:
- passed
- failed
- partial
- not tested

## 17. Final Reader Status
State one of:
- MVP complete, awaiting polish
- MVP complete with minor known issues
- Not MVP complete, blockers remain

## 18. Handoff Packet / Final Summary
Write a standalone summary for future Reader maintenance.
```

---

## Phase 4 Acceptance Gates

Phase 4 is complete only if:

```txt
1. A real Reader verse can be created or safely simulated through the closest live path.
2. The recipe instance/compiled manifest has recipe.key = reader.
3. readerArchive mounts in runtime.
4. Archive Home renders correctly.
5. Owner can publish a Reader work.
6. Reader work appears in Latest and Works Index.
7. metadata.reader is correct after create.
8. Owner can edit a Reader work.
9. metadata.reader is correct after update.
10. Topic filtering works.
11. Featured work behavior works or is honestly deferred.
12. Reference Shelf uses verse.library.
13. Owner can add/open at least one reference type.
14. Work can attach resourceIds.
15. Reader View shows attached resources allowed to the viewer.
16. Private/member resources do not leak to unauthorized viewers.
17. Resource files open only through Resource Core access.
18. Archive share works.
19. Work share works.
20. focusPostId opens Reader View inside Reader archive.
21. Owner/member/visitor states are correct.
22. Setup tasks are visible/actionable for owner and hidden for non-owner.
23. Reader commands work and expose no chat/community primary actions.
24. Mobile archive has no horizontal overflow.
25. Mobile Reader View is readable.
26. Visual design is close enough to the design spec for MVP.
27. Existing Reader tests pass.
28. Existing catalog/compiler/resource tests pass.
29. Frontend build passes.
30. No new tables/scopes/routes are introduced unless fully justified.
31. Test data is cleaned up or clearly marked non-production/sandbox.
32. Phase 4 report is written.
```

If any gate cannot pass, do not call Reader complete. Mark it partial/failed and explain exactly what remains.

---

## Suggested Execution Order

Recommended order:

```txt
1. Recon docs/reports/code/runtime commands.
2. Run existing tests before changes.
3. Start local app/backend or closest available runtime.
4. Create/load a Reader verse.
5. Test archive render.
6. Test composer create/edit.
7. Test resources/reference shelf.
8. Test attached references.
9. Test share/focusPostId.
10. Test owner/member/visitor permissions.
11. Test commands/setup.
12. Test mobile/responsive.
13. Fix bugs as found.
14. Re-run tests/build.
15. Run final E2E pass.
16. Write Phase 4 report.
```

---

## Completion Message

At the end, report:

```txt
- Phase 4 status:
- MVP completeness verdict:
- Bugs found:
- Bugs fixed:
- Bugs deferred:
- Files changed:
- Tests/probes run:
- Gates passed:
- Gates partial/failed:
- Migration/SQL/backend changes used:
- Phase 4 report path:
- Final Reader status:
```
