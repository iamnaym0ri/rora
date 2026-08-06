ariant Layer — Reader Frontend Stabilization and Accessibility Closure

Execution key: reader_frontend_stabilization_accessibility_closureExecutor: Claude Code Opus 5Execution shape: one continuous execution, two internal checkpointsScope: Reader frontend/runtime presentation stabilization onlyPredecessor: Reader Canonical Logic and Runtime Closure — GREENSuccessor: owner-directed final Reader visual polish, then Reader Shape Contract + Design Studio integrationDate context: August 2026

1. Mission

Stabilize the Reader recipe's frontend now that its canonical backend logic andRuntime Model are GREEN.

This is the bridge between logical closure and the owner's later finalvisual polish. Do not redesign Reader. Preserve its accepted Ink Archiveidentity, layout architecture, information hierarchy, and backend authorities.

The goal is to remove the remaining functional UI, state-presentation,responsive, keyboard, and accessibility defects so the owner can perform asmall subjective polish pass on top of a technically stable surface.

At completion, Reader should:

faithfully expose the newly completed create/edit/feature/archive/restorelifecycle;

show truthful loading, empty, partial-failure, offline, stale, pending,conflict, and success states;

preserve dirty drafts and current Runtime Model semantics;

render pagination and URL-backed navigation correctly;

expose only actions the server actually authorizes;

have no known serious/critical accessibility failures;

have WCAG-compliant essential text and controls;

have complete keyboard/focus semantics for dialogs and interactive regions;

behave cleanly at desktop, tablet, phone, 200% zoom, reduced motion, andkeyboard-only use;

retain the current Reader visual character rather than becoming a new design.

Proceed automatically through both internal checkpoints. Pause only if a fixrequires changing canonical backend authority, applying a migration, changingthe Reader product model, altering the responsive architecture, or making asubjective design choice that belongs to the owner's polish phase.

2. Fresh-context reading order

Do not edit before source recon.

Read through EOF and reconcile against executable repository truth:

AGENTS.md.

docs/variant-layer-docs/variantContext.md.

docs/blueprint.md, focusing on Reader, recipe runtime, Variant Layer,Command, and responsive/accessibility expectations.

docs/variant-layer/DECISIONS.md.

The latest Reader deep-recon report:docs/reports/self-verse-variant-layer/reader/reader-recipe-deep-recon-and-studio-readiness-report.md.

Its evidence index and measurement output under the Reader recon evidencedirectory.

The Reader logical closure report:docs/reports/self-verse-variant-layer/reader/reader-canonical-logic-runtime-closure-report.md.

All current Reader frontend source, CSS, runtime/controller modules, commandprovider, fixtures, and browser/contract tests.

The frontend-facing parts of the new Reader backend/runtime contracts onlyas necessary to understand semantic outcomes. Treat those authorities asfrozen unless a real defect is proven.

Existing Command launcher layout/focus contracts and shared overlay/dialogpatterns relevant to Reader.

At minimum inspect the current equivalents of:

rora-frontend/src/blocks/features/readerArchiveBlock.jsx;

rora-frontend/src/blocks/features/reader/ReaderView.jsx;

rora-frontend/src/blocks/features/reader/ReaderComposer.jsx;

rora-frontend/src/blocks/features/reader/ReaderReferenceShelf.jsx;

rora-frontend/src/blocks/features/reader/readerWork.js;

rora-frontend/src/blocks/features/reader/readerRuntimeModel.js;

rora-frontend/src/blocks/features/reader/useReaderRuntime.js;

rora-frontend/src/blocks/features/verseReaderBlock.jsx or the currentsecondary Reader entry;

rora-frontend/src/commands/providers/readerCommands.js;

rora-frontend/src/commands/recipeRuntimeActionRegistry.js;

relevant spans of rora-frontend/src/verseNav.jsx;

rora-frontend/src/verse-reader.css or its current Reader stylesheet owner;

current Reader visual/contract tests and fixture harnesses.

The reports describe intent and prior evidence. Current source decides what isactually present.

3. Authority and scope boundary

3.1 Treat the logical closure as the new authority

The preceding pass reports GREEN for:

centralized shared self-Verse visibility enforcement;

exact server-owned Reader publication authority;

separation between publication authority and Resource authority;

atomic feature/edit/archive/restore operations;

CAS/stale-write protection;

idempotent mutation replay;

audit-in-transaction behavior;

soft archive/restore semantics;

bounded work and Resource pagination;

state-derived setup truth;

stable archive/curator identity;

honest Reader command inventory;

useReaderRuntime as the recipe Runtime Model;

generation-scoped recipe action registration;

URL-backed section/topic/work state;

in-session dirty-draft protection.

Do not reopen these designs merely because the frontend could be made simplerby changing them.

3.2 If the frontend reveals a backend defect

Reproduce it and determine whether the frontend is misusing the contract.

If the bug genuinely belongs to canonical backend logic, stop that item andrecord:

exact request;

exact safe response/error;

expected contract behavior;

why a frontend-only repair would be false;

smallest backend correction required.

Do not cross ownership boundaries silently.

3.3 Database/migration posture

The previous pass authored but did not apply:

backend-logic/scripts/sql/2026-08-04_reader_work_mutation_authority.sql

This frontend pass must not apply it. It may use fixture/test/localauthorities already established by the repository, but there are no productiondatabase writes, migrations, bindings, deploys, commits, or pushes under thisbrief.

4. Preserve the Reader that already works

The Reader recon explicitly concluded that a redesign is not justified.

Preserve:

the warm dark Ink Archive identity;

brass/accent restraint;

editorial serif identity and mono signage roles;

Archive / References / About top-level structure;

masthead, topic filtering, work index, featured area, curator rail, referenceshelf, reader view, composer, and setup ownership;

the existing desktop/tablet/phone responsive architecture;

one-region/full-bleed recipe ownership;

semantic Resource Core integration;

current route ownership and Runtime Model boundaries.

Permitted visual changes are corrective:

accessible text/token adjustment;

focus styles;

collision/overflow fixes;

content wrapping;

reading measure correction;

touch-target correction;

dialog/scrim semantics;

loading/error/pending presentation;

compacting an objectively obstructive mobile element;

responsive type sizing required to prevent clipping;

small spacing changes necessary for accessibility or overflow.

Do not introduce a new aesthetic direction, new navigation model, dashboardlayout, glassmorphism, gradients, new component architecture, or speculativefeatures. Subjective beauty work belongs to the following owner polish phase.

5. Recon findings to close

Reverify every finding before changing source. Finding numbers reference theReader deep-recon report.

5.1 Already claimed fixed by the logic pass — verify, do not reimplement

F-11 — Resource authority promoted to work authority

The logical closure says publication authority and Resource authority are nowseparate and semantic capabilities are server-derived. Verify the UI neveruses a broad canManage to expose Reader work publication actions.

Expected: owner publication controls and Resource actions are independentlydescribed; member/moderator/resource-manager presentation matches server truth.

F-23 — Curator degraded to archive name

The logical closure says curator identity now comes from the exact Verseowner's active subaccount. Verify empty/reordered archives remain stable.

F-25 — Composer draft protection

The logical closure says dirty drafts are protected by the Runtime Model.Verify all destructive navigation surfaces use it; do not create a seconddraft owner.

5.2 Must be fixed during this stabilization pass

F-09 — Paper reading mode is half-styled

Bring Paper mode to functional visual completeness using the existing Readerdesign vocabulary. It must not leave dark-mode fragments, unreadable controls,or broken state surfaces.

This is corrective completion, not a Paper-mode redesign.

F-10 — Rail reference labels escape their container

Long Resource/reference labels must wrap or truncate intentionally with fullaccessible naming. No text may paint outside its owned rail/card.

F-12 — False empty state during loading

Loading is not empty. The archive must distinguish:

initial loading;

loaded empty;

loaded content;

stale known content;

partial dependency failure;

terminal failure.

Never flash an empty archive merely because data has not arrived yet.

F-13 — Feed error blanks the whole archive

One failed dependency must not erase stable archive identity and unaffectedcontent. Preserve known-good data where safe and render a scoped, truthfulfailure state with retry where the Runtime Model supports it.

F-14 — Reference title and description collide on one line

Restore a readable semantic hierarchy. Title and description must have distinctlayout roles, predictable wrapping, and no collision at any target width.

F-15 — Text-note overlay is not a proper dialog

Use the repository's established accessible dialog behavior:

semantic dialog role;

accessible label;

focus containment;

correct initial focus;

Escape handling;

background inertness where appropriate;

exact trigger focus restoration;

safe close behavior;

no nested interactive-control violations.

F-16 — Serious/critical axe violations

Reproduce the recon violations on current source, fix their root causes, and runthe accessibility scanner again. Required exit: zero serious and zerocritical violations on Reader-owned surfaces in the required state/viewportmatrix.

Do not suppress rules to obtain zero.

F-17 — Twelve Reader text selectors fail WCAG AA

Correct the semantic text ladder/tokens so essential text meets the applicableWCAG contrast floor against every surface on which it actually renders.

Do not flatten the Reader into pure white text everywhere. Preserve hierarchywhile raising failing roles to compliant values. State text, errors, disabledcontent, and focus indication must remain distinguishable without relying onlyon color.

F-18 — No authored focus treatment

Create one recipe-coherent visible focus treatment for every Reader-ownedinteractive element. It must:

be visible against both default and Paper surfaces;

not be clipped by overflow containers;

survive 200% zoom;

not rely on browser-default inconsistencies;

preserve the recipe's restrained visual identity.

F-19 — Setup strip dominates the phone first screen

Compact its phone presentation without changing setup semantics or desktoparchitecture. The member must be able to reach actual archive content withoutthe setup checklist consuming the usable first viewport.

Use progressive disclosure/compact ownership already consistent with theReader system. Do not delete setup truth.

F-20 — Global Command launcher collides with About at phone width

Resolve the collision from the Reader side if possible without changing globalCommand architecture. Respect the launcher's reserved geometry. If the globallauncher itself violates its published layout contract, isolate and reportthat dependency instead of redesigning Command.

F-21 — Reading measure is approximately 78ch at desktop

Bring long-form work into a comfortable bounded reading measure while retainingthe existing Reader layout. This should affect the reading body, not arbitrarilyshrink the archive index.

F-22 — Archive name clips at 768

Use responsive type/available-space handling so legitimate long archive namesremain readable without horizontal overflow or destructive collision.

F-24 — Missing main landmark / skip path

Add the appropriate Reader main landmark and a keyboard-usable skip mechanismconsistent with the application shell. Do not create duplicate mainlandmarks if the outer Verse shell already owns one; inspect the rendered treeand select the correct semantic solution.

F-26 — 44px touch-target misses

At coarse-pointer tablet/phone breakpoints, all required Reader controls mustmeet the accepted touch floor without making fine-pointer desktop densityneedlessly large.

F-27 — No visible pressed/pending feedback

The new Runtime Model owns pending states. Ensure the UI actually expressesthem:

create/save;

feature/unfeature;

archive/restore;

share;

reference operations where applicable;

Load more;

retry.

Prevent duplicate submission. Pending, success, failure, stale, and conflictmust be communicated in text or semantics rather than color alone.

6. Functional frontend certification matrix

The preceding logic pass implemented the workflows. This pass must prove theiractual browser presentation.

6.1 Work lifecycle

Prove:

owner creates a work;

owner opens an existing work;

Edit is reachable from a truthful control;

edit loads current canonical values;

edit preserves untouched values;

save pending is visible and duplicate submit is suppressed;

feature/unfeature updates without changing displayed visibility/body;

archive requires confirmation and removes the work from active projection;

archived owner view is reachable where designed;

restore returns the work correctly and leaves feature false according to theestablished lifecycle;

stale/conflict response preserves the local draft;

dependency failure preserves the local draft;

non-owner never receives mutation controls merely because they can manageResources.

6.2 Dirty-draft protection

Verify dirty protection for every relevant escape route:

close/cancel;

section change;

topic change;

selected-work change;

route navigation;

browser back/forward;

Verse change;

command-triggered navigation;

overlay/dialog dismissal where applicable.

A failure, offline state, conflict, or lost authority may disable save, but mustnot erase the controlled draft.

6.3 URL state

Verify the shipped equivalents of:

section=archive|references|about|archived
topic=<topic>
work=<work-id>

Requirements:

direct entry restores valid state;

refresh restores valid state;

browser back/forward restores state;

invalid syntax falls back safely;

denied/cross-Verse/archived-for-nonowner work does not leak existence;

URL restoration never paints stale content from the previously opened work;

unrelated query parameters survive Reader-owned URL writes.

6.4 Pagination

Verify at least two pages of:

active works;

archived works for owner;

References/Resources where pagination exists.

Prove:

Load more pending state;

stable order;

no duplicate cards;

no stale page append after filter/Verse change;

malformed cursor produces a safe failure;

loaded counts remain labelled truthfully.

6.5 Setup and archive identity

Verify:

setup appears only to the proper viewer;

completion reflects current canonical state, not clicks;

removed author-bio task is absent;

setup action navigates to an actually completable flow;

share completion occurs only after supported share success;

archive title/description edit reflects the accepted server result;

curator identity remains stable with no works and reordered works.

6.6 Commands and action registry

Prove:

every visible Reader command performs a supported action;

removed/dead commands do not appear;

one command results in one Runtime Model action;

development remount/double mount cannot duplicate an action;

stale registration cleanup cannot remove the current generation;

commands do not use rora:reader-action as an active ownership path;

exact Verse/recipe generation scoping is preserved.

7. Loading, error, stale, and offline experience

Inventory every asynchronous Reader dependency and give it a truthful visualstate without creating a dashboard of banners.

At minimum:

State

Required presentation behavior

initial loading

intentional skeleton/loading structure; never an empty archive

loaded empty

genuine empty state only after successful empty projection

stale known content

preserve safe known content and mark freshness calmly

works failure

archive identity survives; scoped retry/error

Resource failure

works remain; reference area fails independently

mutation pending

triggering action visibly pending and duplicate-safe

mutation rejected

local content/draft preserved with human-readable next step

stale conflict

explicit conflict; draft preserved

offline

known content may remain; mutations unavailable; draft preserved

authority lost

mutation controls become inert/absent; no fake optimistic success

Use plain user-facing language. Do not surface diagnostic codes, internalfunction names, CAS terminology, policy internals, stack traces, or SQL errors.

8. Responsive proof targets

Use the current recipe architecture at all targets. Do not rebuild it.

Required browser targets:

desktop 1440;

desktop 1280;

tablet 1024;

tablet 768;

phone 390;

phone 320;

200% zoom;

reduced motion;

keyboard-only journey.

At every relevant target prove:

no horizontal page overflow;

no clipped focus rings;

no unreachable control;

no Command launcher collision;

no archive-name clipping;

no reference-label escape;

readable long work/title/topic/reference content;

usable setup presentation;

compliant coarse-pointer targets;

dialog content fits without viewport escape;

reader body measure remains intentional;

active/pending/error text remains legible;

Paper and default mode both remain coherent.

Use real computed dimensions and browser evidence, not screenshot inspectionalone.

9. Accessibility acceptance

9.1 Semantics

Verify:

heading hierarchy;

main landmark ownership;

skip navigation;

nav labels;

dialog labeling;

list/tab semantics where current UI uses them;

buttons vs links are semantically correct;

no clickable non-interactive containers;

form labels and validation associations;

status/live-region behavior for asynchronous results;

accessible names for icon-only controls;

image/Resource alternative behavior where applicable.

9.2 Keyboard

Complete keyboard journeys for:

Archive navigation;

topic filtering;

open/close work;

create/edit work;

feature/archive/restore;

references;

setup actions;

dialog confirmation/cancel;

Load more;

Command-triggered Reader action.

Focus must return to the exact logical trigger after overlay/dialog close unlessthe target was legitimately removed, in which case return to the nearest stablesemantic target.

9.3 Automated scan

Run axe or the repository's accepted scanner against at minimum:

populated archive;

empty/loading archive;

Reader view default;

Paper reading mode;

composer/edit state;

References;

About/setup;

confirmation/text-note dialog;

phone archive;

200% zoom representation.

Exit floor for Reader-owned regressions:

serious = 0
critical = 0

Do not disable rules or exclude Reader-owned subtrees to reach this result.

10. Styling discipline

Prefer repairing shared Reader tokens/roles over selector-by-selector patcheswhen several failures have the same semantic cause.

Examples:

one readable muted-text ladder instead of twelve arbitrary color overrides;

one focus-ring role instead of unique focus colors per button;

one touch-floor rule scoped to coarse pointers;

one long-form reading measure token;

one dialog elevation/scrim treatment;

one overflow/wrapping policy for Resource labels.

Do not hard-code viewport-specific exceptions unless the underlying layoutrequires them and source measurements justify them.

Do not change the recipe's canonical accent or identity merely to make testseasy. Repair contrast relationships carefully.

11. Two internal checkpoints

Checkpoint A — Functional/state/a11y closure

Perform source recon, reproduce current findings, then implement:

truthful loading/empty/error/stale/offline states;

lifecycle control presentation;

pending/pressed/result feedback;

draft/navigation verification;

URL and pagination browser correctness;

command/action registry correctness;

Paper-mode completion;

dialog semantics;

contrast/focus/landmark/accessibility fixes;

reference wrapping/hierarchy;

setup/identity verification.

Run focused contracts and representative browser flows.

Checkpoint A passes only when no known frontend logic defect orserious/critical accessibility defect remains.

If a genuine backend-contract defect is discovered, report it rather thansilently expanding scope.

Checkpoint B — Responsive/browser/regression certification

After A is green:

run the complete viewport matrix;

exercise all required Reader states;

run automated accessibility scans;

measure overflow, focus visibility, touch targets, reading width, and commandcollision;

run Reader contracts;

run universal Command/action registry regressions;

run Resource Core frontend contracts touched by Reader presentation;

run relevant shared Verse shell/navigation tests;

run frontend lint;

run production build;

scan the production bundle for fixture/harness/test leakage.

Fix pass-owned failures and rerun until green. Isolate unrelated baselinefailures with before/after evidence; do not weaken their assertions.

12. Tests and evidence required

The final report must provide real counts where available.

Focused tests

Reader Runtime Model/controller contracts;

Reader work adapter/projection contracts;

Reader command/action registry tests;

Reader pagination/URL/draft tests;

Reader component contracts;

Resource frontend adapter contracts affected by pagination/references;

accessibility semantics tests.

Browser evidence

Capture only useful evidence, but cover the state matrix:

normal owner archive;

normal member archive;

loading;

genuine empty;

partial feed failure;

offline/stale;

Reader view dark;

Reader view Paper;

create/edit dirty;

save pending;

conflict/failure;

archive confirmation;

archived owner view;

restored work;

References with long labels;

About/setup;

second-page work/Resource loading;

phone and tablet representatives;

200% zoom;

reduced motion;

keyboard/focus journey.

Evidence must be fixture/test-only and excluded from production inputs.

13. Explicitly out of scope

Do not perform:

Reader backend authority redesign;

shared visibility-policy redesign;

SQL migration application;

database schema changes;

production database reads/writes unless separately authorized;

a Reader visual redesign;

subjective final polish beyond corrective stabilization;

new Reader features;

persistent cross-session drafts;

hard delete;

Reader mutable-property ledger;

Reader Shape Contract construction/freeze;

Reader Design Studio previews, controls, presets, registry, or bindings;

replacement of the existing Reader design/accent surface in anticipation ofStudio;

Channel Hub changes;

Command Panel redesign;

Creator work;

commit, push, deployment, or production activation.

If a desirable improvement belongs to one of these categories, record it forthe successor phase instead of expanding the diff.

14. Worktree discipline

Record branch, HEAD, and complete dirty-path ownership before editing.

Existing dirty/untracked work belongs to the owner or prior executions unlessproven otherwise.

Do not reset, clean, stash, checkout, rebase, amend, or broadly stage.

Use bounded edits.

Do not regenerate or delete predecessor evidence unnecessarily.

If a test generates owner-owned evidence as a side effect, preserve it orrestore only those exact generated files safely and report the event.

Nothing is committed or pushed under this brief.

15. Required closure report

Write:

docs/reports/self-verse-variant-layer/reader/reader-frontend-stabilization-accessibility-closure-report.md

It must contain:

executive verdict: GREEN, YELLOW, or RED;

baseline/final worktree ownership;

mandatory sources read;

current Reader frontend topology;

exact recon finding disposition for F-09 through F-27, distinguishing itemsalready fixed by the logical closure from work performed here;

every file changed and why;

functional state matrix;

lifecycle browser proof;

URL/pagination/draft/command proof;

loading/error/offline/conflict behavior;

accessibility semantics and automated scan results;

contrast/focus/touch/reading-measure measurements;

responsive matrix and overflow/collision results;

request/render/performance observations and any regression risk;

verification totals;

production build and bundle-isolation result;

fixed, partially fixed, deferred, and unrelated baseline issues;

exact list of intentionally deferred subjective polish opportunities;

explicit statement that backend authority, SQL migration, Shape Contract,Design Studio, binding, deployment, commit, and push were not performed;

exact handoff to final Reader polish.

Do not mark GREEN if a Reader-owned serious/critical accessibility violation,frontend logic defect, unreachable lifecycle control, draft-loss path,responsive overflow, or known state-honesty defect remains.

16. Final acceptance contract

This pass is GREEN only when all of the following are true:

Reader's new canonical work lifecycle is fully usable from the browser.

No frontend action implies authority the server does not grant.

Loading never impersonates empty.

A scoped failure does not erase unrelated stable Reader content.

Pending operations have visible, duplicate-safe feedback.

Conflict/offline/failure preserve dirty work.

URL restoration, back/forward, topic state, and work state are correct.

Work and Resource pagination are reachable beyond page one without duplicateor stale append.

Setup reflects canonical state and contains no dead task.

Curator/archive identity remain stable.

Paper mode is visually and functionally complete.

Reference labels and descriptions do not escape or collide.

Reader overlays have correct dialog/focus semantics.

Reader-owned serious/critical accessibility violations are zero.

Essential Reader text/controls meet applicable contrast requirements.

Every Reader control has a visible, unclipped focus treatment.

Required coarse-pointer controls meet the accepted touch floor.

Setup does not consume the phone experience.

Command launcher and Reader chrome do not collide.

Long-form reading measure is intentional and comfortable.

Legitimate archive names remain readable at tablet/phone widths.

Main/skip semantics are correct for the actual rendered shell.

There is no horizontal overflow at the required targets.

Reduced motion and keyboard-only journeys work.

The production build passes and test/evidence artifacts stay out of theproduction bundle.

No backend authority, migration, Shape Contract, Studio integration, binding,deployment, commit, or push occurred.

When these conditions are met, stop. Do not continue into subjective polish.The owner will inspect the stabilized Reader and separately authorize the finalvisual polish pass.

Target final statement: Reader frontend stabilization is GREEN. Thecanonical Reader logic remains unchanged and fully represented in the UI;lifecycle actions, loading/error/offline/conflict states, pagination, URLnavigation, commands, and dirty drafts are truthful; responsive behavior,keyboard/focus semantics, contrast, touch targets, dialogs, and automatedaccessibility certification are green. The Ink Archive identity is preserved.Subjective visual polish and all Reader Shape Contract / Design Studio workremain deliberately deferred.