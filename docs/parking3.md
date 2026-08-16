Reader Alternative Layouts — Production Implementation + Creator Integration

Execution key: reader_alternative_layouts_production_implementation_v1
Recommended executor: Claude Code Opus 5
Execution mode: one continuous run with internal checkpoints; continue automatically after a green checkpoint and stop only for a real architectural contradiction, unsafe migration requirement, or irreconcilable test failure
Recipe: editorial_journal.reader/1
Work type: frontend-heavy production implementation plus one narrowly bounded Creator/create-path persistence adapter
Target outcome: three selectable Reader layouts—canonical Ink Archive, Reading Room, and Broadsheet—running on the same Reader runtime and selectable when an actual Reader Verse is created

0. Start here: mandatory source packet

Read these files completely before editing anything:

READER_ALTERNATIVE_LAYOUTS_BLUEPRINT.md

Reader Layout A - Reading Room (standalone).html

Reader Layout B - Broadsheet (standalone).html

the current Reader deep-recon report and its logical-blocker closure report

the latest Reader stabilization, polish, Design Studio integration, binding, and certification reports

the Channel Hub alternative-layout implementation report and its Creator-selector follow-up report

current Creator, recipe-instance creation, runtime projection, and Channel Hub layout-selection source/tests

the frozen Reader Design Studio descriptor, preset catalogue, token projection, preview catalogue, control catalogue, binding policy, and associated tests

AGENTS.md and the current Variant Layer architecture/decision documents

The supplied blueprint is the composition and behavior specification. The two HTML files are interactive, inspectable design specifications. Open and inspect them at all included frames and states; do not copy their bundled implementation into production.

Authority order

When sources disagree, resolve them in this order:

current production authority, privacy, persistence, Resource Core, and Reader runtime contracts;

the post-closure Reader logical truth and frozen Design Studio contract;

this execution brief;

READER_ALTERNATIVE_LAYOUTS_BLUEPRINT.md;

the two standalone HTML design specifications;

old reports, captures, and prose.

Do not turn a stale report into production truth. Record every name mapping discovered during recon.

1. Required result

Implement the two supplied alternatives as real layouts of the existing Reader recipe:

Order

Layout

Target identifier

Role

1

Ink Archive

reader.layout.ink_archive.v1

current canonical layout and compatibility default

2

Reading Room

reader.layout.reading_room.v1

persistent editorial index plus reading-room spread

3

Broadsheet

reader.layout.broadsheet.v1

publication-led stage plus summoned index

The identifiers above are the intended public identifiers. Confirm they do not collide with shipped identifiers before freezing them in code. If the repository already contains an authoritative canonical Reader layout identifier, reuse it and document the mapping; do not create a duplicate alias.

At completion:

all existing Reader Verses with no layout value still render canonical Ink Archive without a data rewrite;

Creator displays the three Reader layout choices only when the Reader recipe is selected;

creating a real Reader Verse with Reading Room or Broadsheet persists that choice atomically;

reload, deep links, back/forward navigation, Design Studio Apply, and subsequent sessions keep the chosen layout;

every layout consumes the same Reader data, actions, permissions, routes, drafts, files, discussions, presence, profiles, and Design Studio appearance envelope;

no layout is selectable inside Design Studio;

Channel Hub selection and every non-Reader recipe remain behaviorally unchanged;

unknown stored layout identifiers fail closed to a typed unavailable state, never silently repair to canonical.

This is not three Reader recipes and not three copies of Reader. It is one recipe, one runtime, one semantic model, and three presentation roots.

2. Architectural invariants

2.1 Exactly one runtime

There must be exactly one mount of the canonical Reader runtime above layout resolution:

one useReaderRuntime;

one request coordinator;

one normalization path;

one Verse-keyed draft store;

one abort/generation model;

one presence heartbeat;

one supplementary refresh timer;

one Reader paging/focus controller;

one discussion controller;

one Resource/file authority path;

one SelfVerseCommandLauncher owned by the Verse shell.

No layout root may fetch, poll, normalize, authorize, persist, cache, or infer permissions.

2.2 Stable root contract

Resolve the runtime and presentation model once, then pass every root the same grouped contract, equivalent to:

{
  server,
  semantic,
  presentation,
  actions,
  paperMode,
  setPaperMode,
  resolvedDesignStyle,
  focusRefs
}

Use the repository's actual names. The important rule is ownership: roots receive already-authorized state and emit existing actions. They do not introduce a second action bus, DOM-event protocol, or layout-specific normalization layer.

2.3 Static layout registry

Use a static Reader layout registry. Stored data may select only a known literal key; it must never become a dynamic import path.

absent layout key   → canonical Ink Archive
known layout key    → corresponding static root
unknown layout key  → typed Reader layout unavailable surface

Unknown must not silently fall back, self-heal, or mutate storage.

2.4 Same semantic URL and history

All three roots preserve the existing coordinates and history seal:

section in the sanctioned Reader section vocabulary;

topic;

work;

exact work-to-archive return;

reload and deep-link truth;

back/forward behavior;

dirty-draft protection.

Index sheets, local dock states, Paper/Ink, and similar presentational states remain local and must not become new URL coordinates.

2.5 Design Studio stays appearance-only

Reader layout selection belongs to Creator/recipe-instance configuration. Do not add a layout dropdown, layout coordinate, spacing coordinate, or visibility toggle to Design Studio.

All layouts must consume the existing frozen Reader appearance contract exactly. The active frozen hash is expected to remain:

sha256:bee5d89ae4206f2cd0b6fd4e3d9fa35899dedcab15ea22b06f1ca30f76442d25

Confirm it from repository truth. If implementation appears to require changing that hash or adding a coordinate, stop and report the contradiction. Alternative placement is not a reason to version the appearance contract.

2.6 No capability drift

Do not add or remove Reader fields, permissions, endpoints, workflows, states, or product abilities. In particular, preserve:

archive identity and curator identity as separate things;

ordinary member profiles and saved-work lists;

live presence semantics;

notes;

references and files through Resource Core;

work visibility/lifecycle;

fixed-at-publication discussion choice;

discussion bounds, replies, moderation descriptors, and paging;

composer validation and upload retry behavior;

Ink, Paper, Focus, and measured pagination;

owner/member/denial boundaries;

existing automatic Reader Design Studio binding policy.

R-02 writer convergence and R-03 legacy compatibility work remain outside this execution unless current repository truth shows they were already closed. Do not expand this layout pass to solve them.

3. Bounded persistence and Creator topology

This is frontend-heavy work, but actual Creator selection requires a narrow server seam. Reuse the proven Channel Hub pattern and generalize it by recipe rather than copying it.

3.1 Creation flow

Creator recipe selection
  → recipe-aware Reader layout catalogue
  → selected literal layout id
  → existing create request field / builder configuration
  → server validates layout against selected recipe+version
  → same atomic recipe-instance creation
  → runtime_flags.reader.layoutId
  → generic recipeState.layoutKey projection
  → Reader static registry
  → exactly one presentation root

The repository may use different request names. Reuse the existing Channel Hub request envelope where possible, and record the exact mapping. Do not create a Reader-only HTTP endpoint.

3.2 Durable home

Persist the Reader layout identifier inside the existing recipe-instance JSONB/configuration structure, expected as:

runtime_flags.reader.layoutId

Project it through the existing generic runtime surface, expected as:

recipeState.layoutKey

Use current shipped names if they differ. No new table, column, index, policy, grant, or migration is expected or authorized. If repository recon proves this cannot be done atomically without a migration, stop at Checkpoint A and explain why.

3.3 Validation rules

The server must:

derive the selected recipe and version from the canonical creation flow;

accept only the three exact Reader identifiers for editorial_journal.reader/1;

default an omitted Reader layout selection to canonical;

reject a Reader layout id for Channel Hub or any other recipe;

reject a Channel Hub layout id for Reader;

reject unknown ids with a typed public-safe error;

store the selected id in the same transaction as instance creation;

return/project the selected id without a second writer or client repair;

preserve automatic Reader Design Studio default binding behavior independently of layout choice.

Do not auto-seal a new instance as part of layout selection unless the existing approved global binding policy already does so. Do not alter binding lifecycle policy in this pass.

3.4 Creator UI

Add a bounded layout step/section to the current Creator only when Reader is selected. This is not Creator V2 redesign work.

The selector must include:

Ink Archive first and selected by default;

Reading Room second;

Broadsheet third;

a desktop/tablet/phone preview or concise responsive summary for each;

clear selection state beyond color;

keyboard and coarse-pointer operation;

the chosen layout in the final review summary;

reset to canonical if the user changes from Reader to another recipe;

exact preservation when navigating backward/forward within the Creator draft.

Use this user-facing explanation:

Layout is chosen when the Verse is created and changes the structure of the Reader. Colours, type, and Reader surfaces remain editable in Design Studio.

Use thumbnails captured from the supplied specifications at 1440 in the populated owner state with annotations off, or produce equivalent repository-native thumbnails. Do not ship the standalone HTML files or their scripts in the production bundle.

4. Production component topology

The intended topology is:

Verse shell
└─ ReaderArchiveHost
   ├─ one Reader runtime
   ├─ frozen Design Studio style resolution
   ├─ Reader layout resolution
   ├─ shared global overlays and focus refs
   └─ exactly one root
      ├─ ReaderInkArchiveRoot
      ├─ ReaderReadingRoomRoot
      └─ ReaderBroadsheetRoot

Names are directional; conform to repository conventions.

4.1 Reuse classification

Unit

Required treatment

Reader runtime/model/work normalization

reuse unchanged above layout selection

Design Studio token projection

reuse unchanged

Reader view/paging/Focus/presence/discussion

reuse unchanged or placement wrapper only

Reader composer

placement wrapper only; fields, validation, uploads, retry, discussion choice unchanged

Reference shelf

placement wrapper only

Reader dialog

reuse unchanged for all modal surfaces and compact index sheets

Work actions and normalized work shape

reuse unchanged

Topic navigation

one shared primitive supporting row/column placement

Curator, stats, notes, setup, profile, failures, skeletons

shared primitives, placement wrappers only

Canonical Reader placement

extract into canonical root without redesign

Alternative roots

new presentation roots only

Legacy compatibility Reader block/raw note scrim

forbidden as a layout root

4.2 CSS isolation

Split or layer Reader styling so that:

shared tokens, primitives, dialogs, Focus, a11y, and reading behavior remain shared;

canonical-only geometry is scoped to the canonical root;

Reading Room selectors are scoped to its root;

Broadsheet selectors are scoped to its root;

no alternative selector changes canonical computed styles;

no root emits a second global token layer;

reduced motion, Paper mode, high zoom, focus rings, and coarse-pointer floors work in every root.

Do not copy the standalone HTML CSS wholesale. Port its composition into production classes and existing tokens.

5. Layout A — Reading Room implementation contract

Identifier: reader.layout.reading_room.v1
Thesis: orientation before consumption

Desktop

A standing editorial index owns the left edge.

The index contains official Verse identity, sanctioned Reader rooms with folio/count treatment, the complete topic vocabulary, and curator access.

The canvas is the sole normal scroll owner.

The main spread keeps archive identity, setup, Featured, and Works in the primary column.

Curator dossier, noteboard, and references occupy a persistent context column where width permits.

Opening a Work swaps the canvas while the index remains; all reading, paging, Paper/Ink, Focus, files, references, presence, and discussion stay the shared primitive.

Certified geometry

Target

Required composition

1440

300px index; 34px canvas gutters; 1fr + 340px spread; 34px gap; Featured 2-up; Works list

1280

276px index; 1fr + 306px; 28px gap; Featured 1-up with preview

1024

238px index; single canvas column; context becomes a 2-up band after Works

768

index becomes a modal left sheet; 56px identity row; single column; context 2-up

390

identity row carries only official title with launcher reserve; bottom dock provides Index, location, and creation/share actions; context stacks

320

same phone model; 12px page gutters; title may wrap to two lines

200% zoom

phone composition; no horizontal document scroll

The bounded topic list is a deliberate labelled scrollport. Aside from it and sanctioned modal/sheet bodies, there is one normal scroll owner.

Destination placement

Archive: identity → setup → Featured shelf → Works; contextual column/band.

Saved: the shared Works index primitive with Saved-specific empty copy.

References: full shared reference shelf; compact/context preview may remain present.

Curator: full shared curator page.

Archived: read-only index with existing restore actions for authorized owner.

Composer: 680px placement in the canvas with draft strip.

Work: shared Reader view inside the canvas.

Profile and member profile: shared Reader dialog.

6. Layout B — Broadsheet implementation contract

Identifier: reader.layout.broadsheet.v1
Thesis: the publication leads

Desktop

A restrained 56px ribbon is the only standing chrome.

The first viewport is a full editorial lead: folio treatment, lead work title, standfirst/body preview, byline/date/reading time/live presence, and a clear Begin reading action.

“Also in this edition” and curator notes behave as marginalia beside the lead where width permits.

Archive identity follows as an identity strip rather than preceding the publication.

The catalogue is dense and column-led, then the curator colophon and sources close the sheet.

Rooms and topics are available through a summoned right index sheet, not a permanent rail.

Opening a Work becomes a full-canvas takeover using the shared Reader view, plus a bounded continuation/next-in-archive strip.

Certified geometry

Target

Required composition

1440

56px ribbon; 74px + 1fr + 304px stage; 44–66px lead title; four-line preview; 3-column catalogue; 3-up sources

1280

folio rail drops; 1fr + 288px stage; 3-column catalogue

1024

single-column lead; Also/Notes 2-up band; 2-column catalogue; 2-up sources

768

same structural model with 22px gutters; ribbon retains Index and New work where authorized

390

ribbon title plus Back/Index only; stacked lead; full-width actions; 1-column catalogue; stacked colophon; full-height right sheet

320

ribbon wraps into title row and intrinsic-width control row; never shrink control labels

200% zoom

phone model; no horizontal document scroll

Ordinary open Work and Focus must remain visibly and semantically distinct. Focus is still the shared modal reading state; it must not become merely another Broadsheet page.

Destination placement

Archive: lead stage → identity strip → collapsed-by-default setup → catalogue → colophon → sources.

Saved: catalogue/sub-page using the same normalized Works primitive.

References: archive sources preview plus full reference room and index-sheet access.

Curator: shared full curator page entered from colophon or index.

Archived: same authoritative read-only/restoration behavior.

Composer: 680px canvas placement with a “Composer” ribbon crumb.

Work: shared Reader view takeover plus next-in-archive continuation.

Profile and member profile: shared Reader dialog.

7. Frozen Design Studio compatibility

All roots must consume the same eight surfaces and twelve editable coordinates. Do not rename or broaden them.

Surface / coordinate

Reading Room placement

Broadsheet placement

reader_shell.readerBackground

index/canvas beds derived from Reader background

sheet/stage bed

reader_shell.interfaceFontFamily

index, chips, metadata, status copy

ribbon, catalogue metadata, status copy

top_mast.mastBackground

standing index head; compact identity/dock chrome

56px ribbon

top_mast.verseTitleColor

official title in index/compact row

official title in ribbon

archive_identity.displayNameFontFamily

archive identity band

post-lead identity strip

archive_identity.displayNameColor

archive identity band

identity strip

archive_identity.displayNameScale

shared sanctioned ramp

shared sanctioned ramp

topic_rail.railBackground

vertical index and compact rail

catalogue rail and sheet list

curator_card.cardBackground

dossier/context room

colophon/curator room

curator_card.curatorNameFontFamily

dossier name

colophon name

works.workTitleFontFamily

Works and Featured titles

catalogue and lead titles

discussion.discussionBackground

shared reading discussion

shared reading discussion

featured_work remains previewable but has no mutable coordinate. Derived text, hairline, selected, contrast, button, avatar, and panel roles continue to come from the existing projection. Never hardcode a preset-specific foreground merely to make an artboard look correct.

Certify:

clean/unbound appearance;

all six frozen Reader presets;

representative valid custom appearance;

light and dark polarity;

two-stop curator paint;

Ink and Paper;

apply → automatic Verse refresh → same layout, exact semantic location, updated appearance;

no layout option anywhere in Design Studio.

8. Responsive, accessibility, motion, and content extremes

Required targets

Certify every root at:

1440 desktop;

1280 desktop;

1024 tablet landscape/coarse pointer;

768 tablet portrait;

390 phone;

320 phone;

200% zoom / approximately 640 CSS-pixel reflow.

Required invariants

one <main id="rd-main"> in normal states;

one normal scroll owner;

no document-level horizontal overflow;

shell launcher clearance at every target;

every coarse-pointer target at least 44px;

no control label flex-shrinks into clipping;

visible focus ring that is not cut by a scroller or panel;

exact trigger focus restoration after sheets/dialogs/Focus;

inert background and focus trap for every modal owner;

skip link and valid heading/landmark order;

selection uses text/shape/state, not color alone;

reduced motion removes shimmer, spinner motion, sheet slide, stage rise, and page settle rather than merely shortening them.

Content/state matrix

Run both layouts through:

owner, active member, denied/unavailable;

initial loading, refresh over known content, stale, offline;

scoped Works failure, scoped References failure, fatal runtime failure, retry;

empty archive, no featured work, one/two featured works;

twelve topics, dense catalogue, long identity, seven notes, long reference names;

short, three-page, book-length, and hostile-unbroken-token works;

archived read-only work, attached file/references, presence;

Ink, Paper, Focus;

discussion disabled, empty enabled, roots/replies, reply paging, index-row preview;

create/edit composer, dirty-discard guard, upload pending, upload failure/retry, offline draft;

own profile, other-member profile, identity/curator editor, note editor, unavailable, and index sheet.

Unknown or absent content must never be fabricated to satisfy layout geometry.

Canonical R-11 closure

Fix the known canonical compact mast overlap as an explicitly bounded parity correction while extracting the canonical root:

at <=680px, separate title and controls or move controls into the nav scroller;

give every nav/action control intrinsic room;

add assertions for title/action rectangle non-overlap at 390/320;

add assertions that each control's scrollWidth <= clientWidth at 390/320;

preserve canonical desktop/tablet appearance and behavior.

Do not use this correction as permission to redesign canonical Ink Archive.

9. Continuous internal execution phases

Phase 0 — recon and change map

Before editing:

inspect current dirty worktree and classify ownership;

trace Reader mount → runtime → rendering → overlays → Design Studio style application;

trace Channel Hub Creator selection end-to-end, including request validation, JSONB persistence, projection, runtime registry, tests, and production isolation;

identify every Reader canonical placement region that must be extracted without semantic change;

confirm the authoritative Reader recipe id/version, active contract hash, binding policy, and current create transaction;

confirm no migration is required;

define exact owned files and test/evidence paths;

render both standalone specifications at all seven frames and compare their state boards.

Checkpoint A

Record:

name/identifier mapping;

writer/projection path for layout selection;

one-runtime proof plan;

file ownership plan;

migration verdict;

any contradiction.

Continue automatically only if the verdict is NO_MIGRATION_REQUIRED, the three layout identifiers can be validated without collision, and no frozen Design Studio coordinate must change.

Phase 1 — shared host and canonical parity

extract the thin Reader host and stable root contract;

move canonical placement into the canonical root with zero intended desktop/tablet visual change;

keep overlays and global refs above/beside root selection as architecture requires;

introduce the static Reader layout registry with canonical only initially;

implement absent→canonical and unknown→typed-unavailable behavior;

isolate shared/canonical CSS;

close R-11 narrowly;

prove request/timer/draft/history/authority parity before alternatives are registered.

Checkpoint B

Required green evidence:

canonical visual/computed-style comparison at 1440/1280/1024/768;

no request or timer delta;

no draft/history/permission delta;

R-11 assertions pass at 390/320;

registry unknown-state test passes;

existing Reader contract and browser floors pass.

If canonical parity is not green, repair it before proceeding.

Phase 2 — Reading Room production root

implement Reading Room from the supplied blueprint/spec;

use only the shared runtime and sanctioned placement wrappers;

implement its desktop index, compact sheet, bottom dock, spread/context behavior, and all destinations;

certify all states, extremes, breakpoints, DS presets, focus, and motion;

ensure work reading never forks the shared paging/Focus/discussion behavior.

Checkpoint C

Reading Room must be independently green at all seven targets with the full state matrix, zero serious/critical accessibility issues, and no additional server call or timer.

Phase 3 — Broadsheet production root

implement Broadsheet from the supplied blueprint/spec;

implement the ribbon, lead stage, identity strip, catalogue, colophon, sources, and summoned index;

reuse Reader view/composer/dialog/reference/profile primitives;

preserve a clear difference between open Work and Focus;

certify all states, extremes, breakpoints, DS presets, focus, and motion.

Checkpoint D

Broadsheet must be independently green at all seven targets with the full state matrix, zero serious/critical accessibility issues, and no additional server call or timer.

Phase 4 — Creator and create-path integration

add a recipe-aware Reader layout catalogue;

generalize shared Creator layout selection without merging Reader and Channel Hub namespaces;

expose the three Reader options only for Reader;

preserve the selection in the Creator draft and review step;

reuse the current create request seam;

add strict server validation by recipe/version;

persist the selection atomically under the existing Reader runtime flags/configuration;

project it as the generic layout key;

register Reading Room and Broadsheet in the static Reader registry;

prove existing absent Reader instances remain canonical;

prove Channel Hub Creator/layout behavior is byte- or behaviorally stable;

prove noneligible recipes omit/reject layout input.

Checkpoint E

Using fixtures or a disposable database only, create canonical, Reading Room, and Broadsheet Reader instances through the real Creator/create path. Reload each and deep-link to at least one work and one non-archive section. The persisted layout must remain stable.

Do not create, bind, seal, rotate, or delete a production Verse during implementation.

Phase 5 — integrated certification and closure report

Run the complete matrix:

all three Reader layouts;

all certified viewports and zoom;

owner/member/denial;

all Reader destinations;

work/composer/profile/dialog/index/Focus states;

six presets plus custom;

create → persist → project → reload;

Design Studio apply → automatic reload without layout change;

deep link/back/forward/dirty guard;

request/timer ledger;

production build and bundle isolation;

Channel Hub and Creator regression floors;

Reader backend, frontend, Resource Core, discussion, presence, profile, and Design Studio contracts.

Produce one final report with exact commands, counts, evidence paths, residual risks, and a scoped verdict.

10. Verification floor

Unit/contract

Reader layout catalogue has exactly three unique ids in the intended order;

absent selection resolves canonical;

unknown selection resolves typed unavailable;

cross-recipe ids reject;

create request cannot smuggle an arbitrary stored key/path;

projection exposes only the sanctioned generic layout key;

every root consumes the same grouped contract;

no root imports transport/service code;

exact 12-coordinate Design Studio parity across all roots;

Channel Hub registry/catalogue unchanged.

Runtime/controller

one Reader runtime mount;

initial request count unchanged;

25-second presence and 30-second refresh ownership unchanged;

no layout-specific request, cache, timer, draft store, or abort controller;

target/Verse changes clear state once;

dirty draft survives the same failures and blocks the same transitions;

offline and stale behavior remain honest;

applying Design Studio changes reloads/reprojects once and keeps layout plus semantic location.

Browser

seven targets × three roots × authority/destination/state matrix;

no horizontal overflow;

launcher never covers controls;

one main and one normal scroller;

coarse target floor;

focus containment/restoration;

reduced motion;

200% zoom;

Ink/Paper/Focus;

file/reference access;

pagination and hostile token;

discussion roots/replies/paging/disabled absence;

Creator keyboard journey and final review;

actual post-create reload for all three layouts.

Accessibility

zero serious/critical automated findings;

valid dialog/sheet names and modal semantics;

no clipped focus ring;

control labels never truncate into ambiguity;

status/selection not color-only;

heading and landmark order coherent in each structurally different root.

Security/privacy

no public visitor state introduced;

no role/editability inference in roots;

no raw Resource URL or storage identifier added;

no cross-Verse content;

denied-is-missing behavior preserved;

Creator layout value grants no authority;

unknown keys cannot select imports/components;

no layout-specific server data projection.

Build/isolation

production frontend build passes;

backend syntax/contracts pass for the bounded validator change;

no design-spec, fixture, harness, annotation, or standalone HTML symbol ships in the production bundle;

scoped lint/diff checks pass;

unrelated dirty work remains untouched.

11. Explicit out of scope

Creator V2 redesign or general polish;

live layout switching after Verse creation;

layout selection in Design Studio;

new Reader appearance coordinates, presets, controls, previews, or contract successor;

new Reader content fields or backend capability;

new tables, columns, indexes, policies, grants, or migrations;

production binding, sealing, rotation, migration, deployment, or data backfill;

R-02/R-03 closure unless separately authorized;

Showcase layout work;

changes to archived recipes;

copying or shipping the standalone design-spec runtime.

12. Dirty-worktree and authorization discipline

Inspect before editing.

Preserve all owner and parallel changes.

Do not reset, clean, stash, checkout, rebase, amend, or broad-stage.

Do not edit unrelated reports/evidence.

Use unique ports and evidence paths.

Do not commit, push, deploy, bind, seal, rotate, or run a live migration unless the owner separately authorizes it.

Never use production data to manufacture implementation evidence.

If a test is already failing, isolate it against the pre-edit baseline and report it; do not weaken it merely to make the gate green.

13. Stop conditions

Stop and report instead of improvising if:

a migration appears required;

implementing either layout requires a new Reader capability or data field;

the frozen appearance contract must change;

the only implementation would duplicate the Reader runtime, discussion, paging, Focus, Resource, draft, or permission authority;

current authoritative behavior contradicts the design in a way that affects privacy, persistence, or capability;

Creator cannot persist layout atomically through the existing instance configuration;

a third layout cannot be introduced without regressing Channel Hub;

unknown stored layout values cannot fail closed;

canonical parity cannot be restored after extraction.

Visual differences caused solely by alternative composition are expected. Semantic, authority, request, persistence, and Design Studio differences are not.

14. Final report format

Return one report containing:

final verdict: GREEN, YELLOW, or RED;

branch/HEAD and dirty-worktree classification;

exact source documents/specs read;

identifier and field-name mapping;

files changed, grouped by host/shared, Reading Room, Broadsheet, Creator/server, tests/evidence;

canonical extraction and R-11 parity proof;

one-runtime/request/timer/draft proof;

Creator → validation → persistence → projection → registry proof;

Design Studio 12-coordinate and Apply/reload proof;

viewport/state/authority/accessibility matrices;

production build and bundle-isolation result;

pre-existing failures isolated from this scope;

deferred risks and explicit out-of-scope items;

authorization statement confirming no production mutation, commit, push, or deployment unless separately authorized.

Completion definition

The phase is complete only when a test-created Reader Verse can be created in each of the three layouts through the real Creator path, reload into the same layout, navigate every Reader capability through the same runtime, accept the same frozen Design Studio appearance changes, and pass the full responsive/accessibility/security/regression floor.

After that, the owner can perform visual inspection, deploy through the normal workflow, create one production test Reader Verse if desired, and then proceed to the Showcase alternative-layout cycle.

