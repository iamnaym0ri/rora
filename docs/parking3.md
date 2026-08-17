Showcase Alternative Layouts — Independent Fidelity and Implementation Audit

Execution key: showcase_alternative_layouts_fidelity_audit_v1
Executor: Claude Opus 5
Mode: read-only production/design comparison with durable evidence
Recipe: gallery_showcase.showcase_wall/1
Layouts under audit: Exhibition Promenade and Catalogue Cabinet
Production editing: forbidden in this pass
Commit / push / deploy / migration / live mutation: forbidden

1. Outcome

Independently determine whether the two production Showcase layout implementations faithfully reproduce their approved blueprint and standalone interactive design specifications.

Do not trust the prior implementation report as proof. Treat it as a set of claims to verify against executable source, live renders, computed styles, DOM/semantic structure, and the design artifacts.

The audit must answer, separately for each layout:

Does the production root preserve the design's actual composition, hierarchy, density, typography, geometry, responsive transformations, motion, interactions, and state-specific presentation?

Which visible differences are caused by comparing an empty new Verse with a populated prototype, and which remain when the same content/state is used in both?

Which mismatches are harmless production adaptations, which are polish defects, and which materially contradict the approved layout thesis?

Did implementation flatten or brute-force the designs through generic containers, fixed sizing, shared empty states, missing data, broad CSS, or canonical-layout assumptions?

Is the underlying one-host architecture still sound even if the visual roots are not faithful?

Can each layout be corrected through bounded CSS/component refinement, or does either root require structural recomposition?

This pass produces findings and a correction handoff only. It must not fix production code, rewrite tests, change the layout registry, or alter any contract.

2. Required inputs

Read all of the following before drawing conclusions:

Governing repository context

repository AGENTS.md and nearer-scoped instructions;

current branch, HEAD, git status, and dirty-path ownership;

Variant Layer context, blueprint, and decisions;

current Showcase source, runtime, shared primitives, all three roots, layout registry/catalogue, CSS, Creator integration, tests, fixtures, and reports;

current shell and Command-launcher geometry that can overlap recipe layouts.

Design and recon authority

SHOWCASE_ALTERNATIVE_LAYOUTS_BLUEPRINT.md;

Showcase Layout A - Exhibition Promenade (standalone).html;

Showcase Layout B - Catalogue Cabinet (standalone).html;

Pasted markdown(20260816-203200).md or its repository copy — deep production recon;

the original owner screenshots used during design;

the design's state boards, annotations, seven-target measurements, component maps, focus rules, and Design Studio preset boards.

Implementation claims under audit

SHOWCASE_ALTERNATIVE_LAYOUTS_PRODUCTION_IMPLEMENTATION_BRIEF.md;

Pasted markdown(20260817-013304).md or the final repository implementation report;

implementation evidence directory and measurements.ndjson;

all implementation-era Showcase layout tests and screenshot fixtures.

Owner-observed current renders

b70a7a47-85e7-4e60-b0f2-614351a69515.png — current Catalogue Cabinet empty/new-Verse render;

63143861-d2ab-4c5e-bc16-313206e8d2da.png — current Exhibition Promenade empty/new-Verse render.

The latest production source and server authority own logic. The approved blueprint and standalone HTML own layout thesis, visual hierarchy, geometry, responsive composition, motion, and intended interaction expression. The production implementation report owns nothing by assertion alone.

3. Non-negotiable audit rules

3.1 Match state before comparing appearance

The supplied production screenshots show new/empty Showcase Verses. The standalone designs contain populated and empty boards. Never compare a populated prototype directly with an empty production Verse and call every difference a fidelity defect.

For every comparison, hold constant:

layout ID;

viewport and zoom;

owner/member/public relationship;

Work count and pagination state;

Featured state;

Series facets;

wall/artist identity;

setup-task progress and dismissal state;

Materials data;

Work media aspect/dimensions/availability;

discussion state;

Design Studio preset/custom tokens;

selected destination, Series coordinate, and active Work;

reduced-motion preference.

At minimum, compare empty-to-empty and populated-to-populated independently.

3.2 Do not let the implementation define its own success criteria

Existing tests may prove that a root renders, avoids overflow, or mounts one runtime while still missing the intended composition. Passing tests are evidence of the property they assert, not proof of visual fidelity.

Inspect what each test actually measures. Mark implementation-report statements as:

PROVEN;

PARTIALLY_PROVEN;

UNSUPPORTED_BY_EVIDENCE;

CONTRADICTED.

3.3 No production edits

Do not modify React, CSS, backend, Creator, Design Studio, tests, contracts, fixtures used by production, migrations, or registry data.

Recon-only scripts and evidence may be created under the dedicated audit evidence directory. They must not enter the production bundle or rewrite existing evidence. Preserve the user's dirty worktree.

3.4 Separate visual fidelity from logical safety

A root may be logically correct yet visually wrong. Report these axes separately:

shared-host/runtime integrity;

data/authority correctness;

layout-structure fidelity;

styling/token fidelity;

responsive fidelity;

interaction/motion fidelity;

empty/error/state fidelity;

accessibility and focus fidelity.

4. Visible hypotheses to investigate, not assume

The owner screenshots suggest possible defects. Verify each against matched design states and source:

The circular setup-progress indicator appears to overlap and obscure the upper-left layout identity in both roots.

Layout titles appear clipped against the left viewport edge rather than occupying the designed masthead/lintel region.

Promenade's 56px lintel appears sparse and may omit or compress the designed wall-text/trail/owner-action hierarchy.

Cabinet's archive masthead/provenance hierarchy may have been reduced to a clipped title, a centered statistics line, and a generic action row.

Both empty states occupy a very large generic dashed rectangle and may be reusing a broad shared empty-state treatment rather than their layout-specific empty compositions.

The setup indicator's 0/7 and 1/7 placement may come from a canonical fixed-position assumption that was not remapped for the alternative roots.

The current screenshots may be missing expected identity, Artist, wall statement, or actions because the new Verse projection is empty—not because the root omitted them.

Production fonts, weights, title sizes, hairlines, whitespace, and vertical rhythm may be materially different from the standalone artifacts even though the correct dark token family is present.

Shared primitives may have been used at too coarse a level, flattening the distinct Promenade and Cabinet compositions into generic headers plus generic canvas cards.

CSS may pass overflow tests while achieving that result through excessive clamping, fixed heights, hidden overflow, or undersized content.

These are starting questions. Add any additional mismatch discovered during source and render comparison.

5. Internal investigation phases

Run the audit continuously through the following phases. Do not pause for ordinary findings. Stop only if a required artifact is missing or the current source cannot be rendered at all.

Phase 0 — baseline, ownership, and source reconstruction

Record current branch, HEAD, dirty paths, deployment status if knowable, and the exact implementation commit/diff range.

Locate the production files named by the implementation report and verify they exist at current HEAD:

ShowcaseHost.jsx;

ShowcaseHomeRailRoot.jsx;

ShowcasePromenadeRoot.jsx;

ShowcaseCabinetRoot.jsx;

ShowcaseLayoutParts.jsx;

ShowcaseDialog.jsx;

Promenade/Cabinet/canonical CSS;

layout registry/catalogue/unavailable root;

Creator and backend selection seams.

Map every design-spec region to the actual component and selector that renders it.

Trace the setup-progress indicator from state owner to DOM placement and CSS/z-index owner.

Trace wall title, official Verse title, Artist identity, wall statement, stats, Featured Work, Work collection, Series facets, Materials, owner tools, and setup tasks from projection to both roots.

Inspect the implementation diff for signs of brute-force construction:

large duplicated JSX blocks;

root-specific copies of canonical markup;

broad descendant selectors;

!important;

excessive absolute/fixed positioning;

viewport-specific magic numbers without tokens;

negative margins or transform nudges;

hidden overflow used to mask bad geometry;

inline styles replacing the design token system;

hard-coded colors/fonts outside approved tokens;

generic empty/error blocks forced into every root;

root code reconstructing data already normalized by the host;

CSS selectors that leak between Home Rail, Promenade, and Cabinet.

Compare the actual source mapping with the implementation report. Record any missing, inaccurately described, or unexpectedly broad change.

Checkpoint A

Before rendering, produce a source ownership map with:

Design region

Spec selector/board

Production component

Production selector

State/data source

Suspected drift

This checkpoint is evidence only; continue automatically.

Phase 1 — deterministic matched-state render harness

Build a recon-only comparison harness or use the existing fixture infrastructure without changing production behavior.

Required render pairs

For each layout, render the standalone design and production root with equivalent data for:

owner empty/new Verse;

owner populated with one Featured Work;

owner dense with mixed portrait, landscape, square, legacy-no-dimensions, and unavailable media;

member populated;

anonymous/public populated;

Works destination;

Series index and active filtered Series;

Materials populated and empty;

Artist/About;

Work detail with optional facts and Materials;

Work detail with populated discussion/replies;

Composer create and edit;

setup incomplete, partially complete, dismissed, and fully complete;

loading, scoped failure, fatal failure, denial, and unknown-layout unavailable;

long identity/title/story/metadata.

Use the same sample strings, counts, image assets, dimensions, focal points, and permission descriptors in each pair wherever the contracts permit.

Required targets

1440×900;

1280×800;

1024×768;

768×1024;

390×844;

320×720;

200% browser zoom using the blueprint's 720×450 CSS-viewport equivalent.

Record the actual browser zoom and CSS viewport separately. Do not substitute a narrower ordinary viewport and call it the same proof.

Render controls

turn prototype annotations off;

wait for repository fonts to load;

use the same appearance preset and color-scheme polarity;

disable incidental animation for screenshot diffing, then test motion separately;

normalize browser/device scale and scrollbar behavior;

capture viewport and full-page images where relevant;

capture the DOM outline, semantic roles/headings, and computed-style ledger;

use image overlays or difference heatmaps as supporting evidence, not as the sole verdict.

Measurement ledger

For every compared board measure:

region bounds and relative proportions;

header/lintel/masthead height;

side/index width;

canvas gutters and maximum width;

title/font family/size/weight/line-height/letter spacing;

vertical rhythm and first-viewport occupancy;

Work image aspect handling;

empty-state width/height/padding;

setup-progress position and collision clearance;

Command-launcher reserve;

scroll owners and overflow behavior;

touch-target dimensions;

z-index/modal/scrim behavior.

Do not use one global pixel-similarity percentage as the acceptance criterion. Structural ratios, typography roles, content order, interaction, and responsive topology matter more than incidental antialiasing.

Phase 2 — Exhibition Promenade fidelity audit

Compare ShowcasePromenadeRoot to Layout A and blueprint sections 3–18.

Composition requirements to verify

one 56px lintel as the standing chrome on desktop;

wall/trail identity and a labelled Rooms summoner;

authorized New Work/Share actions placed exactly as designed;

explicit Command-launcher reserve without identity clipping;

Featured art as the first spatial anchor;

a genuine wall-text region containing the designed identity, statement, Artist signature, plaque, and actions;

a bounded aspect-honest promenade with visibly different portrait/landscape/square widths;

Work detail replacing the stage in place while retaining neighbouring Work context;

Works/Series rooms expressed as the specified walking/gallery composition;

Series expressed as doorways/facets, never an entity;

Materials, Artist, Composer, discussion, failure, and empty states adapted to the Promenade language rather than dropped into a generic dashboard shell.

Responsive requirements to verify

desktop/tablet lintel and stage proportions;

768 stacked art then wall text, with a modal Rooms sheet;

390/320 one strong art promise, labelled bottom Rooms bar, bounded promenade, and no Home Rail five-tab clone;

200% zoom with one main and usable room navigation;

horizontal scroller keyboard parity and contained overscroll;

reduced-motion transitions.

Promenade-specific defect questions

Is the upper-left title genuinely clipped, or is an expected identity layer hidden under the setup indicator?

Is the setup-progress indicator layout-owned, host-owned, or incorrectly fixed to canonical coordinates?

Does the empty state preserve the “room/promenade” thesis, or is it the same generic dashed panel used elsewhere?

Are missing owner actions explained by permission projection, empty state, or implementation omission?

Does populated production still lead with art and wall text, or with a generic header and card?

Were aspect calculations actually used in rendered CSS geometry, or only calculated in data while cards remain visually uniform?

Does opening a Work preserve neighbouring context as the design requires?

Produce a separate Promenade mismatch ledger and provisional verdict.

Phase 3 — Catalogue Cabinet fidelity audit

Compare ShowcaseCabinetRoot to Layout B and blueprint sections 3–18.

Composition requirements to verify

a legible archive/front-matter masthead with identity and provenance line;

destination strip directly beneath the masthead;

explicit Command-launcher reserve and no overlap with setup state;

standing desktop index containing Series, medium, year, Materials preview/index, and Artist provenance;

one bounded Featured lead record rather than an unbounded hero or generic card;

a catalogue of structured Work records pairing aspect-honest plates with label/value provenance;

Series register/facet table based on current Work strings;

Work detail becoming an inspection desk while the index remains stable;

compact index becoming a shared accessible sheet;

state-specific Cabinet empty/failure/denial treatments rather than one generic canvas placeholder.

Responsive requirements to verify

1440/1280 index widths and two-column record geometry;

1024 single record column without losing provenance hierarchy;

768 and below index sheet plus persistent visible active-filter line;

390/320 compressed masthead, bounded destination strip, generous single records, and single-column inspection desk;

200% zoom reflow;

reduced motion and focus restoration.

Cabinet-specific defect questions

Why is the title in the owner screenshot clipped to what appears to be only part of the wall name?

Does the setup-progress ring occupy space the blueprint reserved for the archive masthead?

Is the centered metadata line a faithful provenance line or a simplified substitute?

Does the standing index contain the intended information, or only whatever was easiest to reuse from canonical navigation?

Does the huge dashed empty panel preserve the Cabinet's indexed/front-matter character?

Are populated records actually structured catalogue entries, or generic horizontal cards under new class names?

Does the inspection desk retain the index and put Story/provenance in the intended hierarchy?

Produce a separate Cabinet mismatch ledger and provisional verdict.

Phase 4 — cross-layout systems and design-envelope audit

The two roots must differ structurally without diverging logically.

Verify:

Shared-host integrity

one useShowcaseRuntime mount;

one Resource subscription/list;

one Composer draft;

one active Work detail;

one discussion authority;

one URL/history owner;

one setup/dialog/toast owner;

one shell Command launcher;

zero root-owned fetches or permission inference.

Design Studio integrity and visual compatibility

frozen Showcase contract/hash is unchanged;

all 13 existing coordinates reach both roots semantically;

no root hard-codes over tokenized backgrounds, title fonts, or title colors;

all eight frozen presets and one valid custom treatment render on both roots;

White Cube and Paper Archive correctly invert polarity and control ink;

invalid/low-contrast treatment is refused atomically;

layout selection remains outside Design Studio;

Apply→reload remains unchanged.

Accessibility and motion

one main and logical heading order;

full keyboard traversal;

initial focus and exact restoration;

shared dialog/sheet focus trap and Escape behavior;

44×44 coarse-pointer targets;

no clipped focus rings or hover-only actions;

reduced motion removes spatial transitions;

state is never expressed by color alone.

CSS isolation

Home Rail styles do not leak into Promenade/Cabinet;

Promenade and Cabinet styles do not collide;

common primitives are shared at semantic granularity, not visually flattened;

no layout relies on document-wide selectors or import order accidents;

light/dark preset behavior is not patched separately with uncontrolled exceptions.

Phase 5 — root-cause synthesis and correction handoff

Every mismatch must be classified by both severity and cause.

Severity

Level

Meaning

F0

architecture/authority/accessibility failure or unusable layout; blocks deployment

F1

major contradiction of the approved layout thesis or responsive topology

F2

meaningful geometry, typography, state, interaction, or polish drift

F3

minor finish difference unlikely to change perceived layout identity

N/A

matched-state/content difference, accepted production adaptation, or spec ambiguity—not a defect

Cause

CONTENT_STATE_MISMATCH;

MISSING_OR_DIFFERENT_PROJECTION;

COMPONENT_STRUCTURE_DRIFT;

SHARED_PRIMITIVE_TOO_COARSE;

CSS_TOKEN_DRIFT;

CSS_CASCADE_LEAK;

HARDCODED_GEOMETRY;

RESPONSIVE_RULE_DRIFT;

MOTION_OR_FOCUS_DRIFT;

EMPTY_STATE_FLATTENING;

SHELL_OR_SETUP_COLLISION;

SPEC_AMBIGUITY;

ACCEPTED_PRODUCTION_ADAPTATION;

TEST_COVERAGE_BLIND_SPOT.

Required mismatch-ledger fields

ID

Layout

State/target

Severity

Expected design

Actual production

Delta

Root cause

Owning component/selector

Correct owner

Fix class

Proof

Fix class must be one of:

CSS/token correction;

bounded component recomposition;

shared primitive split;

host placement correction;

missing safe projection wiring;

responsive rewrite;

motion/focus correction;

test/evidence correction only;

no change.

Do not write the fix. Provide enough precision that a later executor cannot reinterpret the finding loosely.

6. Required deliverables

Create:

docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-audit.md;

docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-fidelity-evidence/ containing:

matched screenshot pairs;

overlays/difference images where useful;

computed-style/geometry ledger;

DOM/semantic outline;

source ownership map;

mismatch ledger in machine-readable form;

exact commands and environment information;

a short correction handoff organized into the smallest safe phases, but no implementation brief and no production edits.

The main report must contain:

executive verdict for Promenade;

executive verdict for Cabinet;

combined architecture verdict;

matched-state methodology;

implementation-report claim audit;

complete mismatch ledger ordered F0→F3;

source/CSS root-cause analysis;

seven-target comparison summary;

Design Studio/preset comparison;

empty-state analysis;

accessibility/motion/focus analysis;

which differences came solely from the owner's empty new Verses;

exact recommended correction scope;

tests that passed but failed to detect visual drift;

a statement confirming no production code, contract, migration, deployment, or live data was changed.

7. Final verdict vocabulary

Issue a separate verdict for each layout and one combined verdict:

FIDELITY_GREEN — materially matches the approved design in matched states;

GREEN_WITH_MINOR_POLISH — recognizably faithful with only F3 drift;

LOGIC_GREEN_VISUAL_CLOSURE_REQUIRED — architecture is sound but F1/F2 visual/state work remains;

STRUCTURAL_REIMPLEMENTATION_REQUIRED — production root contradicts the approved composition and cannot be corrected safely through bounded polish;

BLOCKED_NOT_COMPARABLE — required state/artifact/render could not be produced.

Do not issue FIDELITY_GREEN merely because tests/build pass. Do not issue STRUCTURAL_REIMPLEMENTATION_REQUIRED merely because the owner's current Verse is empty. The verdict must come from state-matched evidence.

8. Authorization statement

This is an investigative pass only. It authorizes reading source, running local tests and render harnesses, and writing the audit report/evidence. It does not authorize:

production React/CSS/backend/Creator edits;

test weakening or baseline replacement;

Design Studio contract/preset/control/preview changes;

migrations or database writes;

creating, binding, sealing, or deleting a Verse;

deployment, commit, push, staging, stash, reset, rebase, or clean operations.

Stop after the report and evidence are complete. The owner will use the findings to commission a separate correction execution.

End of investigation brief.