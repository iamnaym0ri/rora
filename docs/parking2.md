Showcase Alternative Layouts — Design-Fidelity Realignment and Certification

Execution key: showcase_alternative_layouts_fidelity_reimplementation_v1
Executor: Claude Opus 5
Mode: one continuous execution with internal checkpoints
Target recipe: gallery_showcase.showcase_wall/1
Layouts:

showcase.layout.promenade.v1 — Exhibition Promenade

showcase.layout.cabinet.v1 — Catalogue Cabinet

0. Mission

Realign both shipped Showcase alternative-layout presentation roots to the approved blueprint and standalone interactive specifications. The current implementation established the correct selection/runtime architecture, but its production presentation is not sufficiently faithful:

Exhibition Promenade requires a structural presentation reimplementation.

Catalogue Cabinet requires a substantial but bounded visual and responsive closure.

Both layouts have an F0 vertical-content-loss defect.

Complete the correction without changing the recipe's backend behavior, public contracts, frozen Design Studio contract/hash, layout identifiers, Creator selection seam, permissions, request topology, Resource subscriptions, canonical Showcase layout, or persistence model.

This is not a redesign and not an invitation to reinterpret the approved layouts. It is an implementation-fidelity closure.

Run continuously through the phases below. Pause only if an actual authority conflict, missing mandatory artifact, unavoidable contract change, or shared-worktree collision makes safe continuation impossible. Internal checkpoint failures should be corrected and re-run rather than handed back unfinished.

1. Mandatory authorities and reading order

Read these before editing:

Repository instructions, including AGENTS.md and applicable nested instructions.

The current Variant Layer context, decisions, and Showcase recipe documentation.

SHOWCASE_ALTERNATIVE_LAYOUTS_BLUEPRINT.md.

Showcase Layout A - Exhibition Promenade (standalone).html.

Showcase Layout B - Catalogue Cabinet (standalone).html.

The original Showcase alternative-layout recon and implementation reports.

showcase-alternative-layouts-fidelity-audit.md and its complete evidence directory.

The current Showcase host, layout registry/catalog, canonical root, alternative roots, shared layout parts, runtime model, Design Studio projection, Creator layout selection, stylesheets, fixtures, and tests.

Use the exact filenames above to locate the repository copies. If an artifact is not present in the repository, use the owner-provided attachment with that exact filename. Do not substitute memory or screenshots for an available source artifact.

Authority order

Resolve ambiguity in this order:

Owner direction in this brief.

Approved standalone HTML artifacts and their responsive/state boards.

SHOWCASE_ALTERNATIVE_LAYOUTS_BLUEPRINT.md.

The independent fidelity audit's measured source and browser evidence.

Existing canonical Showcase semantics, authority boundaries, and accessibility behavior.

Current alternative-layout production code only as integration evidence.

The standalone artifacts are visual/compositional authority, not permission or data authority. Production continues to obtain all data, availability, permissions, actions, and lifecycle state from the existing Showcase runtime model.

2. Established truth — preserve it

The following implementation results are already correct and are not to be reconstructed:

ShowcaseHost remains the sole useShowcaseRuntime mount.

The host remains the sole Resource subscription, request, URL/history, setup, dialog, toast, and focus-return owner.

Layout roots remain pure presentation consumers of the existing model and callbacks.

No layout root may call a Showcase endpoint, import the runtime hook, derive permissions, inspect authentication, or subscribe independently.

The closed static registry retains exactly the approved canonical, Promenade, and Cabinet layout identifiers.

Creator selection and recipe-state persistence retain the existing validated layout-selection seam.

The three layouts retain an identical request ledger for the same state and interaction.

Existing work, series, materials, artist, sharing, composer, discussion, setup, denial, and lifecycle semantics remain authoritative.

The canonical Showcase layout is not redesigned by this execution.

The frozen Showcase Design Studio contract and hash remain unchanged.

No migration is required or authorized.

Do not move presentation choices into the backend merely to simplify React. Do not create layout-specific endpoints or payloads. If a safe field already exists in the model, wire it. If a designed field truly does not exist, record that fact and use the blueprint's sanctioned absence behavior; do not invent private data or a second projection.

3. Authorized production scope

Expected primary owners:

ShowcasePromenadeRoot.jsx

ShowcaseCabinetRoot.jsx

verse-showcase-promenade.css

verse-showcase-cabinet.css

Bounded supporting edits are allowed only where proved necessary:

ShowcaseHost.jsx and shared Showcase CSS for a layout-owned onboarding/setup slot.

ShowcaseLayoutParts.jsx or new presentation-only primitives when Promenade and Cabinet require different work-detail or compact-sheet compositions.

ShowcaseDialog.jsx for the proven initial-focus correction without weakening its otherwise-correct trap, Escape, inert-background, and exact-restoration behavior.

Showcase fixtures, visual/contract tests, and evidence tooling.

Forbidden without stopping and reporting a blocker:

backend routes, services, schemas, or migrations;

Config Core or Design Studio contract mutation;

changing the frozen contract hash;

layout-id changes or an open/dynamic registry;

Creator UX redesign or a new selection authority;

canonical Showcase presentation redesign;

direct database writes or live Verse mutation;

permission, moderation, Resource, work, discussion, or sharing semantics changes;

duplicating runtime state or request ownership inside a layout root.

Preserve unrelated dirty work. Do not reset, clean, stash, checkout, rebase, amend, broadly stage, commit, push, deploy, bind, seal, or mutate production data unless separately authorized.

4. Audit findings that must be closed

Treat the independent audit ledger as a required correction checklist, not optional advice:

1 F0: both scroll owners invert the axes with overflow: auto hidden, making vertical content unreachable.

10 F1: setup collision, empty-state flattening, missing or substituted composition, hardcoded projection gaps, and Design Studio consumption failures.

10 F2: responsive breakpoint drift, compact navigation/dialog drift, heading-order defects, missing record/series/detail composition, and touch-size issues.

5 F3: typography/caption drift, hardcoded layout text, CSS cascade leakage, undersized touch target, and dialog initial-focus drift.

The audit identified 84 of 138 matched frames with lost vertical content. All ledger entries must be closed or explicitly classified with evidence as an owner-approved production adaptation. Do not silently lower a severity or declare a design element unnecessary.

The following are legitimate empty-Verse differences and are not defects:

no Featured artwork or lead record when no Work exists;

no promenade panels or catalogue records when the collection is empty;

zero counts;

no Series portals/register rows when no Series exists;

empty previews inside Rooms/index surfaces.

Emptiness does not justify removing the layout identity, statement, heading hierarchy, destination framing, setup placement, or surrounding empty-board composition.

5. Phase R0 — reconfirm baseline and freeze the edit plan

Before production edits:

Capture branch, HEAD, and dirty-worktree ownership.

Re-run or inspect the audit's matched-state harness and confirm the F0 reproduction.

Read both JSX roots and stylesheets line by line against the blueprint region map.

Confirm which fields already exist in the safe presentation model: official title, wall statement, artist identity/avatar/bio/link target, work dimensions/aspect, Series facts, materials, visibility/availability labels, actions, setup state, active facet, and discussion state.

Produce an internal file-ownership map for every correction.

Verify that no backend or contract edit is required.

Confirm the two standalone artifacts render at scale 1 and can be exercised across their state boards.

Checkpoint R0

Proceed automatically only when:

every audit mismatch has a source owner;

there is no unresolved conflict between the blueprint and standalone artifacts;

the existing runtime model can support the intended composition without new authority;

no unrelated dirty file must be overwritten.

If the safe model lacks a designed datum, document the exact field and its approved absence treatment. Do not create an unauthorized transport extension during this presentation closure.

6. Phase R1 — stop content loss and restore state framing

Close the cross-layout F0/F1 foundation before aesthetic recomposition.

6.1 Scroll ownership

Replace the inverted shorthand on .sp-scroll and .sc-scroll with explicit overflow-y: auto; overflow-x: hidden where those elements are the intended vertical owners.

Preserve flex: 1 and min-height: 0 through every parent needed for bounded scrolling.

Where the Promenade design intentionally uses a bounded stage rather than a tall document, reproduce that composition rather than merely making the incorrect stack scrollable.

Add a regression assertion that no element beneath [data-showcase-layout-root] with overflow-y: hidden has scrollHeight > clientHeight + 4, excluding only documented decorative clipping.

Verify pointer, wheel, touch, keyboard, and focus-driven reachability for non-focusable content as well as controls.

6.2 Setup placement

Remove the fixed host-level collision between .sw-hang and .sp-mark/.sc-title.

Provide a layout-owned setup slot while keeping setup truth and behavior in ShowcaseHost.

Promenade should use the approved band beneath the lintel or its explicitly designed bounded bubble adaptation.

Cabinet should use the approved bounded setup placement within its canvas hierarchy.

Add onboarding frames and zero-intersection assertions at all targets.

6.3 Identity and empty states

Treat the shared empty panel as a region inside each destination, not a replacement for the entire destination.

Preserve layout chrome, official identity, statement, semantic h1, collection/destination title, setup context, and action availability around it.

Ensure denied, fatal, loading, unavailable, and empty states retain the identity framing required by the designs without exposing unauthorized content.

Restore a valid [data-showcase-destination-heading] focus target in empty states.

Checkpoint R1

At all seven certified targets:

no vertical content is clipped or unreachable;

setup never covers identity or controls;

empty roots contain one logical h1 and retain designed framing;

the canonical layout and request ledger are unchanged.

Do not start visual certification until R1 is green.

7. Phase R2 — Exhibition Promenade structural reimplementation

Rebuild the production presentation around the approved Promenade spatial thesis. Preserve current semantics and callbacks, but do not preserve the simplified composition merely because it already exists.

7.1 Standing lintel

Implement the approved lintel hierarchy:

Rooms summoner;

contextual trail for wall → room → work;

New work and Share actions when the model authorizes them;

launcher reserve;

official identity in the specified typographic role.

Do not replace the trail with a title button. Do not hardcode Exhibition promenade where the official title belongs.

7.2 Wall stage

Recreate the first viewport as:

one bleeding Featured-work art pane;

object-fit: cover with the approved orientation/focal behavior;

the designed wash/scrim for text legibility;

a bounded wall-text column containing identity, statement, artist signature, Featured plaque, Series/provenance context, and authorized Open/Share/Edit actions;

a promenade band pinned to the foot of the stage rather than placed arbitrarily below a growing card.

Do not letterbox the Featured image on a generic dark card. Absence of a Featured work must use the approved empty-stage composition.

7.3 Promenade band and Works room

Implement the per-breakpoint promenade-height ladder from the blueprint rather than one fixed 224px value.

Restore the mono label row and Every work → affordance.

Use recorded media dimensions to retain varied panel widths and aspect character.

Build the Works room's large-track composition, room heading, facet chips, visible active facet, position rail, and position/status line.

Preserve selected/focused/active state without relying on color alone.

7.4 Series rooms

Restore the arched doorway/portal metaphor.

Use the Series lead work image when safely available.

Include count and required Series context.

Preserve empty/unavailable behavior without generic icon-card substitution.

7.5 Rooms sheet, phone bar, and work detail

At compact widths, use the approved bottom sheet rather than the shared centered note modal.

Include destinations, Series rooms, New work, and Share according to capability.

Restore the in-flow phone bar containing Rooms and Now showing …; do not float an unlabeled absolute pill over content.

Implement Promenade-specific work-detail stage replacement and neighboring context, with the active neighbor marked semantically.

Preserve discussion, materials, story, facts, sharing, and owner actions from the existing model.

7.6 Responsive model

Use the approved composition bands: stacked model below 1000px, phone model below 700px, plus the exact intermediate and 200%-zoom behavior in the artifact.

Do not squeeze the desktop stage into a narrow viewport.

Ensure both portrait and landscape media remain coherent.

Checkpoint R2

Compare Promenade to the artifact using matched populated, empty, owner, member, public, filtered, dense, work-detail, discussion, composer, loading, denial, failure, and onboarding states. Promenade may proceed only when its structure, not just its colors, matches the approved composition at all seven targets.

8. Phase R3 — Catalogue Cabinet visual and responsive closure

Retain the existing Cabinet topology while completing its approved contents and geometry.

8.1 Masthead and destination strip

Render the approved kicker: official title plus Catalogue of works.

Make the Cabinet identity a semantic h1.

Place provenance beneath the identity, including the linked artist, counts, and actual projected wall statement.

Remove the literal placeholder wall statement.

Restore authorized masthead tools.

Add destination-strip icons, labels, and counts.

At compact widths, surface the approved Index & filters entry.

8.2 Standing index and compact filter behavior

Restore Series, Medium, and Year facets with correct selected/pressed state.

Include the facet note, materials index list, and artist provenance card with safe avatar, bio/absence behavior, and profile/provenance action.

Fix index rows to their intended two-column structure; do not allow a third child to wrap the count beneath the icon.

Meet the 44px coarse-pointer floor.

Below the standing-index breakpoint, preserve the active filter in a persistent external filter bar with one-tap clear.

Use the approved bottom sheet with an 88% maximum height and rise behavior, not the generic centered modal.

8.3 Catalogue records and Featured section

Use showcaseAspectRatio or the existing sanctioned aspect authority for aspect-honest media plates.

Restore availability/visibility tags where allowed, story excerpt, metadata, and facts without inventing accession data that the blueprint does not specify.

Add the Featuring heading and lead-record context.

Restore sort line: count, active filter, clear, and ordering state.

Restore Open/Share/Edit actions on the lead record when authorized.

Maintain a logical heading order: masthead h1, catalogue/section h2, records h3.

8.4 Series register and work inspection desk

Replace the simplified table with register rows containing Series name/count, year span, medium summary, and thumbnail strip.

Implement the Cabinet-specific inspection desk and sticky record bar using the approved responsive grid.

Preserve the existing work lifecycle, materials, story, discussion, action descriptors, and uncropped-detail media behavior.

8.5 Responsive model

Retain index widths 260/240/224 according to the approved bands.

Move the index into its compact sheet below 1000px.

Change records to one column at 1024px and below.

Verify 1024–1150px and 769–999px explicitly; these are known drift bands.

Checkpoint R3

The Cabinet must retain its valid architecture while matching the artifact's masthead, index, records, register, work inspection, compact navigation, and responsive geometry. A generic catalogue that merely contains the right data is not sufficient.

9. Phase R4 — Design Studio, typography, interaction, and shared primitives

9.1 Frozen Design Studio consumption

Do not change the Showcase Design Studio contract or hash. Correct production consumption:

all 13 frozen mutable coordinates must reach their documented Promenade and Cabinet roles;

introduce role-scoped CSS aliases where necessary;

home_rail.* must paint the Promenade lintel/sheet/phone bar and Cabinet mast/strip/index/sheet according to the existing ledger;

rail_sections.* must paint their entries;

existing verse, Works, and Featured heading font/color roles must reach the correct headings;

general typography and surface roles must flow through both roots;

remove hardcoded chrome literals that bypass the projection;

verify all existing Showcase presets plus one valid custom configuration at both light and dark polarities.

The alternative layouts may arrange the roles differently, but they may not silently ignore the contract.

9.2 Shared-style ownership

Move .sw-alt-art or any other truly shared primitive styling into a shared Showcase owner.

Keep .sp-* and .sc-* rules isolated.

Do not rely on one layout's stylesheet being loaded to make the other layout render correctly.

9.3 Accessibility and interaction

Correct Cabinet heading order and preserve exactly one relevant h1.

Meet the 44px coarse-pointer target floor, including .sp-mark and Cabinet index rows.

The Rooms/index dialog should initially focus the first destination or designed first actionable item, not always the Close button.

Preserve focus containment, Escape, inert background, exact restoration, and dirty-draft protections.

Keep every status available without color alone.

Verify keyboard access to all content, not just all buttons.

9.4 Motion

Match the artifacts' restrained transitions for destination changes, sheet rise, active state, and stage replacement.

No content-reflow animation or delayed authority state.

Reduced motion must make transitions immediate while preserving state clarity.

Checkpoint R4

Run token-consumption, style-isolation, accessibility, focus, touch, reduced-motion, and interaction proofs. The frozen contract/hash and request ledger must remain unchanged.

10. Phase R5 — matched-state certification

Certification must compare production and design under the same data and state. Do not use a populated design against an empty Verse.

10.1 Required state matrix

Exercise both layouts across the audit's nineteen states:

emptyOwner

wall

works

series

seriesSel

materials

artist

work

discPop

composeNew

public

member

dense

media

denied

loading

fatal

setupPartial

setupDone

Targets:

1440×900

1280×800

1024×768

768×1024

390×844

320×720

720×450 as the documented 200%-zoom CSS-viewport equivalent

10.2 Required automated and manual proofs

one host, one root, one main, one Showcase vertical scroll owner;

no document/root horizontal overflow;

no clipped vertical content or hidden overflow ancestor with unreachable descendants;

exact request-ledger parity across canonical, Promenade, and Cabinet roots;

no extra request on layout selection, destination changes, compact-sheet opening, or Design Studio projection;

setup never intersects layout identity or controls;

empty-state identity and heading assertions;

Promenade varied-aspect assertion and Cabinet aspect-honest record assertion;

active Series filter remains visible and clearable at every breakpoint;

focus containment, initial focus, destination-change focus, and exact restoration;

44px touch targets on coarse pointers;

reduced-motion proof;

axe with zero serious/critical findings plus explicit heading-order and accessible-name assertions not covered by axe;

all existing Showcase contracts and browser suites;

Creator layout-selection regression;

Design Studio Showcase contract and runtime-projection regression;

production build, lint, syntax, and bundle isolation;

no backend, migration, contract, or canonical-layout diff outside the authorized boundary.

10.3 Visual evidence

Capture paired design and production frames for every required state/target. Include concise before/after headline comparisons for:

Promenade populated wall;

Promenade Works room;

Promenade Series portals;

Promenade work + discussion;

Promenade phone bar and Rooms sheet;

Cabinet masthead/index/catalogue;

Cabinet active compact filter;

Cabinet Series register;

Cabinet inspection desk;

both empty-owner/setup states;

at least two Design Studio presets and one custom configuration per layout.

Screenshots must show the complete reachable composition, not a viewport silently clipped by overflow.

11. Exit criteria and verdict discipline

The execution is complete only when:

SX-F0-01 is closed at every target and state.

Every F1, F2, and F3 audit entry has evidence of closure or an explicit owner-approved acceptance.

Exhibition Promenade faithfully implements the approved spatial thesis and receives FIDELITY_GREEN.

Catalogue Cabinet faithfully implements the approved composition and receives FIDELITY_GREEN.

Empty, loading, denial, failure, setup, populated, dense, work, discussion, and composer states remain functional.

All 13 frozen Design Studio coordinates have verified consumers in both roots according to their layout-specific roles.

Canonical Showcase behavior and styling do not regress.

Layout selection, Creator persistence, backend validation, contract hash, request bounds, permissions, and Resource authority remain unchanged.

Accessibility, responsive, build, bundle, and regression floors pass.

Do not use GREEN_WITH_MINOR_POLISH while any F0/F1 remains or while a layout's defining composition is absent. Do not call the work green merely because tests pass; the visual evidence and matched-state ledger are part of certification.

If complete fidelity is blocked, return the precise non-green verdict and blocker. Never weaken a test or silently reinterpret the design to manufacture a green result.

12. Required final report

Write a final closure report containing:

branch, HEAD, and dirty-worktree classification;

sources read and authority resolution;

files changed with ownership justification;

audit-ledger closure table for every F0–F3 item;

Promenade composition mapping: design region → production component/selector;

Cabinet composition mapping: design region → production component/selector;

Design Studio 13-coordinate consumer matrix for both layouts;

responsive breakpoint and scroll-ownership proof;

architecture-invariance and request-ledger proof;

accessibility, focus, touch, motion, and state results;

exact commands and pass/fail counts;

evidence index with matched before/after frames;

fixed, partially fixed, deferred, and accepted-adaptation sections;

migration verdict (NO_MIGRATION_REQUIRED unless an unexpected blocker is discovered and execution stops);

authorization statement confirming no commit, push, deploy, live binding/sealing, or database mutation unless separately authorized;

final verdict for each layout and the combined architecture.

13. Expected final outcome

The owner should be able to create or open Showcase Verses using either alternative layout and see the approved designs—not simplified approximations—while every existing Showcase capability, permission boundary, Design Studio customization, Creator selection, request bound, and backend contract continues to behave exactly as before.

