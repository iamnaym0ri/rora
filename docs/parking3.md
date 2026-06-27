# Codex Task: Phase 5 Fresh-Verse UX Acceptance + Patch Pass for `editorial_journal.reader`

## Operating Rule For This Phase

This phase must be self-contained.

Do not rely on chat history, memory, assumptions, or prior agent knowledge.

Before testing or changing anything, gather context directly from:

```txt
1. The current repo
2. The Reader blueprint
3. The Reader design spec
4. Phase 0 preflight report
5. Phase 1 backend/data contract report
6. Phase 2 catalog/compiler foundation report
7. Phase 3 frontend Reader experience report
8. Phase 4 live E2E QA + hardening report
9. Current Reader implementation files
10. Current creator/builder/runtime flow
```

This phase is not a backend contract phase.

This phase is a **fresh-user acceptance phase**.

The goal is to answer:

```txt
Can a normal user create a Reader Verse from scratch, enter it, understand what it is, publish/use it, and navigate it without confusion?
```

If bugs, broken flows, misleading copy, jargon, dead ends, or over-explained UI are found, fix them in this phase when the fix is within Reader/creator/runtime scope.

If a bug requires major unrelated platform reconstruction, document it clearly and apply the smallest safe mitigation if possible.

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
Phase 5 Fresh-Verse UX Acceptance + Patch Pass
```

Recommended executor:

```txt
Codex
```

Reason:

```txt
This phase is a broad QA/UX acceptance pass:
- create a Reader Verse from scratch
- enter it through normal runtime paths
- explore it as owner/member/visitor if possible
- judge whether a new user understands the recipe
- check copy, jargon, over-explanation, dead ends, and broken UI
- patch discovered issues as they appear
```

Claude Code can be used later only if this phase uncovers highly surgical runtime bugs.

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
docs/recipes/reader/reports/phase4_live_e2e_qa_hardening_report.md
```

If paths differ, search for:

```txt
editorial_journal.reader
Reader Recipe Phase 0
Reader Recipe Phase 1
Reader Recipe Phase 2
Reader Recipe Phase 3
Reader Recipe Phase 4
Reader Recipe Design Spec
reader-recipe-blueprint
designSpecs.html
blueprint.md
```

Also inspect:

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
backend-logic/verseArch/templateCompiler/diversityCatalog.cjs
backend-logic/verseArch/templateCompiler/builderPresentationCatalog.cjs
backend-logic/verseArch/templateCompiler/builderCatalog.cjs
backend-logic/verseArch/templateCompiler/compiler.cjs
```

---

## Correctness Reference Rule

When deciding whether a Reader feature, component, flow, or state is correct, use:

```txt
1. docs/blueprint.md as the source of truth for product behavior, data contracts, system scope, routing, resources, security, and feature intent.
2. docs/designSpecs.html as the source of truth for visual layout, hierarchy, spacing, styling, and component appearance.
3. Phase 1-4 reports as implementation history, completed-work records, and known-deferred-work records.
4. Current repo/live runtime as the factual state of what is currently implemented.
```

If unsure what a feature or component should do, check the blueprint first.

If implementation differs from the blueprint, treat it as a bug unless a later phase report explicitly documents and justifies the deviation.

If the design spec differs from the blueprint:

```txt
- blueprint wins for behavior, data, resource access, routing, security, permissions, and scope
- design spec wins for layout, visual hierarchy, spacing, styling, and component appearance
```

Do not treat “currently implemented” as “correct” by default.

---

## Phase 5 Mission

Run a fresh-verse UX acceptance test from the perspective of a real user.

This phase should test:

```txt
1. Does the creator showcase Reader as a clear option?
2. Can a user create a Reader Verse from scratch?
3. Can the user enter that new Reader Verse?
4. Does the first screen clearly explain what Reader is?
5. Does the owner understand what to do first?
6. Is the copy useful without being over-explained?
7. Is there too much internal jargon?
8. Can the owner publish a first work?
9. Can the owner add references/resources?
10. Can the owner attach resources to a work?
11. Can a visitor understand and read the archive?
12. Do member/visitor/owner states make sense?
13. Does everything work without errors?
14. Are there dead buttons, fake actions, or confusing commands?
15. Is the mobile experience understandable?
```

This phase is successful only if Reader feels usable by a real person, not merely technically wired.

---

## User-Friendliness Audit Lens

Evaluate Reader using these principles:

```txt
A new user should understand:
- what this Verse is for
- what Reader means
- what to do first as the owner
- where works live
- where references/resources live
- how to publish something
- how to add a PDF/link/file/text reference
- how to read/open a work
- how to share the archive or a work
```

The UI should avoid user-facing jargon like:

```txt
metadata
resourceIds
verse.library
scope_type
compiled manifest
Feed V2
reader projection
runtime feature
recipe instance
```

These terms may exist in code and reports, but normal users should not see them.

Preferred user-facing language:

```txt
Work
Archive
Reference
Source
PDF
File
Link
Note
Topic
Featured
Publish
Read
Share
Add reference
New work
Reading room
```

Copy should be:

```txt
clear
short
calm
specific
not childish
not overly technical
not marketing sludge
not too verbose
```

If descriptions are too long, shorten them.

If instructions are vague, make them actionable.

If empty states over-explain, simplify.

If empty states under-explain, add a simple next action.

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

Do not turn Reader into:

```txt
- generic social feed
- chat room
- board system
- discovery/trending surface
- community dashboard
```

Do not bypass Resource Core access control.

Do not expose signed file URLs in feed/list/view metadata.

Do not create fake UI actions.

If a button exists, it should either work or be removed/disabled with honest copy.

---

## Bug Fix Policy

When a problem is found:

```txt
1. Reproduce it.
2. Decide whether it is Reader-specific or platform-wide.
3. If Reader-specific, fix it in this phase.
4. If platform-wide but blocking Reader, apply the smallest safe fix.
5. If platform-wide and not blocking Reader, document it as deferred.
6. Add or update a test/probe when practical.
7. Record the issue and fix in the Phase 5 report.
```

Fix these kinds of issues immediately if found:

```txt
- broken creator option
- broken verse creation
- broken enter route
- readerArchive not mounting
- confusing first screen
- dead buttons
- unclear setup tasks
- jargon-heavy copy
- over-explained text
- composer errors
- reference shelf errors
- broken share/focusPostId
- owner controls visible to visitors
- private resources leaking
- mobile layout unusable
```

---

## Required Test Flow A: Creator Showcase

Start in the creator/builder flow.

Test:

```txt
1. Reader appears as an option under editorial_journal.
2. The name "Reader" is understandable.
3. The description clearly says what it is for.
4. The preview/presentation does not promise unbuilt features.
5. The user can distinguish Reader from generic Editorial.
6. Variants/starters are understandable:
   - Research Archive
   - Independent Journal
   - Project Archive
7. Topic presets are understandable.
8. No jargon appears in creator-facing copy.
9. There is no confusing roadmap/planned wording.
10. The user can select Reader and continue.
```

Patch copy if it is too technical, vague, too long, or misleading.

---

## Required Test Flow B: Create A Reader Verse From Scratch

Create a brand-new Reader Verse through the normal user-facing flow.

Test:

```txt
1. Select editorial_journal.reader.
2. Pick each starter if feasible, or at least one starter.
3. Complete creation.
4. Confirm recipe instance persists as reader.
5. Confirm compiled manifest.recipe.key = reader.
6. Confirm /enter or normal runtime route opens the created verse.
7. Confirm readerArchive mounts.
8. Confirm the route does not fall back to generic feed.
9. Confirm no chat/boards/discovery/gathering surfaces appear.
10. Confirm no console/runtime errors.
```

If the environment cannot run a full browser flow, run the closest available live proof and clearly document the limitation.

But do not stop at source-level checks if a live app can be run.

---

## Required Test Flow C: First Owner Experience

Enter the new Reader Verse as owner.

Within the first 60 seconds, judge:

```txt
1. Do I know what this space is?
2. Do I know what to do first?
3. Do I see useful setup tasks?
4. Is "New work" obvious?
5. Is "Add reference" obvious?
6. Do topics make sense?
7. Is the archive empty state calm and helpful?
8. Is there too much explanation?
9. Is there not enough explanation?
10. Are there any dead-end actions?
```

Patch copy and interaction issues.

Owner should not need to understand Rora internals to use Reader.

---

## Required Test Flow D: Publish First Work

As owner:

```txt
1. Open New Work from the primary UI.
2. Open New Work from setup task if available.
3. Open New Work from command provider if available.
4. Fill title, excerpt, body-lite/summary, topic, visibility, source label.
5. Publish.
6. Confirm success feedback.
7. Confirm work appears in Latest.
8. Confirm work appears in Works Index.
9. Confirm topic chip count updates.
10. Confirm work opens in Reader View.
11. Confirm edit works.
12. Confirm featured toggle works or is honestly deferred.
```

UX judgment:

```txt
- Does the composer clearly explain what a "work" is?
- Are field names understandable?
- Is there too much helper text?
- Is there enough guidance for first use?
- Does publish feel confident?
- Are errors readable?
```

Patch broken behavior or bad copy.

---

## Required Test Flow E: Add References

As owner:

```txt
1. Open Add Reference from primary UI.
2. Open Add Reference from setup task.
3. Open Add Reference from command provider.
4. Add a link reference.
5. Add a text/note reference if supported.
6. Add a PDF/file reference if upload is available.
7. Confirm references appear in Reference Shelf.
8. Confirm filters work:
   - All
   - PDFs & Files
   - Source Links
   - Notes
9. Confirm opening each resource type works.
10. Confirm Resource Core access path is used.
```

UX judgment:

```txt
- Does "Reference" make sense?
- Does the UI explain what belongs in the shelf?
- Is the shelf too technical?
- Is adding a resource discoverable?
- Does the owner understand files/PDFs/links live here?
```

Patch copy or flow if needed.

---

## Required Test Flow F: Attach References To Work

As owner:

```txt
1. Edit or create a work.
2. Select existing references/resources.
3. Save.
4. Confirm attached references appear in Reader View.
5. Open attached resource.
6. Confirm removing or changing attachments works if supported.
7. Confirm stale/missing resources do not break the view.
```

UX judgment:

```txt
- Does the composer make attachment behavior clear?
- Does Reader View make related references easy to understand?
- Is "attached reference" understandable without technical explanation?
```

Patch issues.

---

## Required Test Flow G: Visitor Experience

Open the Reader Verse as a visitor or anonymous user if possible.

Test:

```txt
1. Visitor understands what the archive is.
2. Visitor can see public works.
3. Visitor can open Reader View.
4. Visitor can see public references.
5. Visitor can share public works.
6. Visitor does not see owner setup.
7. Visitor does not see New Work/Add Reference owner controls.
8. Visitor does not see private/member-only resources.
9. Visitor receives safe denial if trying restricted access.
10. Empty visitor state is calm and clear.
```

UX judgment:

```txt
- Does the archive feel readable without logging in?
- Is the page too owner-centered for visitors?
- Does the visitor understand what is available?
```

Patch issues.

---

## Required Test Flow H: Member / Non-Member Behavior

If possible, test:

```txt
1. Owner
2. Member
3. Logged-in non-member
4. Anonymous visitor
```

Check:

```txt
- owner controls are owner-only
- members see member-allowed content/resources
- non-members do not see restricted content/resources
- private works/resources do not leak
- visibility labels are clear for owner
- share is available only where allowed
```

Patch permission or copy issues immediately.

---

## Required Test Flow I: Share / focusPostId

Test:

```txt
1. Share archive.
2. Open archive share link.
3. Share public work.
4. Confirm share title uses work title.
5. Confirm share description uses excerpt.
6. Open work share link.
7. Confirm focusPostId opens Reader View inside Reader archive.
8. Confirm private/members work does not offer dead-end share.
9. Confirm browser back behavior is sane.
```

Patch routing or copy issues.

---

## Required Test Flow J: Mobile First-Use

Test at:

```txt
desktop: 1440px
tablet: 1024px
mobile: 390px or 375px
small mobile: 320px if feasible
```

Check:

```txt
1. No horizontal overflow.
2. Creator option readable.
3. Archive masthead readable.
4. Topic chips usable.
5. Works list readable.
6. Reference Shelf usable.
7. Composer usable.
8. Reader View readable.
9. Buttons tappable.
10. No sticky/fixed overlay bugs.
11. No cramped cards.
12. Copy does not become walls of text.
```

Patch mobile usability bugs.

If current scrollable chrome is awkward, add the mobile bottom tabbar from the design spec.

If bottom tabbar is not needed for MVP, document why.

---

## Required Test Flow K: Copy / Jargon / Over-Explanation Pass

Audit all user-facing Reader copy in:

```txt
builder presentation
creator option
starter descriptions
archive masthead
empty states
setup tasks
composer labels/helper text
reference shelf
Reader View
command labels
toasts/errors
share copy
```

Flag and fix:

```txt
- jargon
- vague copy
- too much explanation
- not enough explanation
- misleading claims
- unimplemented promises
- awkward labels
- overly technical descriptions
- confusing names
```

Examples of bad user-facing terms:

```txt
metadata.reader
resourceIds
verse.library
scope
manifest
runtime
Feed V2
projection
recipe instance
compiled payload
```

Use simple product language:

```txt
work
archive
reference
source
file
PDF
link
note
topic
featured
publish
read
share
```

Final copy should make Reader feel polished, calm, and useful.

---

## Required Test Flow L: Error Handling

Force or simulate errors where practical:

```txt
1. publish with missing title
2. publish with network error
3. resource open denied
4. resource upload fails
5. share private work
6. stale focusPostId
7. missing/deleted attached resource
8. empty feed
9. empty reference shelf
```

Errors should be:

```txt
clear
non-technical
recoverable
not scary
not silent
```

Patch bad errors.

---

## Required Regression Checks

Run existing tests:

```txt
cd backend-logic && node tests/readerMetadataContract.mjs
cd backend-logic && node tests/readerCatalogCompilerContract.mjs
cd backend-logic && node tests/readerWorkAdapterContract.mjs
cd backend-logic && node tests/resourcePacksContract.mjs
cd backend-logic && node tests/builderCatalogCompilerConsistency.mjs
cd backend-logic && node tests/builderCompilePreviewContract.mjs
cd backend-logic && node scripts/readerPhase4RuntimeLiveProof.mjs
cd backend-logic && npm run check:syntax
cd rora-frontend && npm run build
```

Use actual repo scripts if commands differ.

Also run any available browser/Playwright tests if the repo has them.

---

## Optional Fixes If Time Allows

Only after core flows pass:

```txt
- Load More pagination for more than 48 works
- cover image picker using existing image/file resources
- mobile bottom tabbar
- better reference type icons
- refined empty-state microcopy
- small spacing/contrast fixes
```

Do not let optional polish delay core user-friendliness validation.

---

## Required Phase 5 Report

Create:

```txt
docs/recipes/reader/reports/phase5_fresh_verse_ux_acceptance_report.md
```

If the directory does not exist, create it.

Use this exact structure:

```md
# Reader Recipe Phase 5 Fresh-Verse UX Acceptance + Patch Pass Report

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
- Fresh creator flow status:
- Actual created Reader Verse status:
- User-friendliness status:
- Copy/jargon status:
- Browser/runtime status:
- Mobile status:
- Biggest blocker:
- MVP status after this phase:
- Recommended next step:

## 2. What Reader Is
Summarize the recipe in 10-15 lines for future maintainers.

## 3. Recon Summary
List files, flows, commands, and runtime setup inspected.

## 4. Fresh Verse Creation Results
Document:
- creator option visibility
- selected starter
- creation path
- recipe instance persistence
- manifest.recipe.key
- runtime enter path
- readerArchive mount
- screenshots or observations if available

## 5. First-User Understanding Audit
Document:
- what was understandable
- what was confusing
- what copy was changed
- what actions were unclear
- what remains optional polish

## 6. Creator / Builder UX Audit
Document:
- Reader option copy
- variant/starter copy
- preview/presentation clarity
- jargon found/fixed

## 7. Owner Workflow QA
Document:
- first screen
- setup tasks
- publish work
- edit work
- add reference
- attach reference
- feature work
- share

## 8. Visitor / Member UX QA
Document:
- public visitor behavior
- member behavior
- anonymous behavior
- controls hidden/shown
- permission clarity

## 9. Copy / Jargon / Over-Explanation Changes
For each changed copy area:
- old issue
- new copy
- why changed

## 10. Bugs Found And Fixed
For each bug:
- symptom
- reproduction
- root cause
- fix
- files changed
- test/proof

## 11. Bugs Found And Deferred
For each:
- symptom
- severity
- why deferred
- recommended future fix

## 12. Mobile UX QA
Document:
- desktop
- tablet
- mobile
- small mobile if tested
- overflow
- readability
- fixes made

## 13. Error Handling QA
Document tested error states and outcomes.

## 14. Regression Tests Run
For each:
- command
- result
- what it proves
- failures/limitations

## 15. Exact Files Changed

## 16. Acceptance Gate Status
Mark each Phase 5 gate:
- passed
- failed
- partial
- not tested

## 17. Final Reader Usability Verdict
State one:
- User-friendly MVP complete
- MVP complete but UX polish recommended
- Not user-friendly yet, blockers remain

## 18. Handoff Packet / Final Summary
Write a standalone summary for future Reader maintenance.
```

---

## Phase 5 Acceptance Gates

Phase 5 is complete only if:

```txt
1. Reader appears as a clear creator/builder option.
2. Reader creator copy is understandable and not jargon-heavy.
3. A fresh Reader Verse can be created or closest live path is documented.
4. New Reader Verse can be entered.
5. readerArchive mounts from that fresh flow.
6. First owner screen explains what to do.
7. Owner can publish a first work.
8. Owner can add at least one reference.
9. Owner can attach a reference to a work.
10. Visitor can understand and read public archive content.
11. Owner/member/visitor states are clear and safe.
12. Share/focusPostId works from the fresh verse.
13. No dead buttons or fake actions remain in core Reader flows.
14. Copy avoids internal jargon.
15. Copy is not overly long or over-explained.
16. Empty states are helpful.
17. Error messages are understandable.
18. Mobile first-use is acceptable.
19. Existing tests still pass.
20. Any bugs found are fixed or explicitly deferred.
21. Phase 5 report is written.
```

If any gate fails, do not call Reader user-friendly complete. Mark the gate failed/partial and explain exactly what remains.

---

## Completion Message

At the end, report:

```txt
- Phase 5 status:
- Fresh Reader Verse created:
- Creator option confirmed:
- User-friendliness verdict:
- Copy/jargon verdict:
- Bugs found:
- Bugs fixed:
- Bugs deferred:
- Files changed:
- Tests/probes run:
- Gates passed:
- Gates partial/failed:
- Phase 5 report path:
- Final Reader usability status:
```
