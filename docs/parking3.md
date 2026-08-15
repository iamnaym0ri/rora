Reader Recipe — Alternative Layouts Deep Recon Brief

Execution key: reader_alternative_layouts_deep_frontend_recon
Executor: Codex Sol 5.6
Mode: read-only investigation, live rendering, measurement, and evidence capture
Recipe: editorial_journal.reader · recipe version 1
Purpose: produce the authoritative design-input packet for two genuinely different Reader layouts
Implementation status: no alternative-layout implementation is authorized by this brief
Downstream consumers: Claude Design, then Claude Code Opus 5

0. Assignment

Perform a complete, source-grounded recon of the current polished Reader recipe at every supported viewport and meaningful product state. Reduce the recipe to its semantic regions, runtime authorities, reusable presentation primitives, layout-owned geometry, responsive adaptations, visual system, Design Studio projection, accessibility behavior, and real Creator/runtime selection seams.

The output must be detailed enough that Claude Design can create two structurally different layouts without guessing, removing capability, duplicating logic, weakening authority, or accidentally designing a skin instead of a layout.

This is not a redesign and not an implementation pass. Do not change Reader production code, backend logic, contracts, Design Studio, Creator, migrations, bindings, or live data. The only permitted writes are the recon report and its evidence directory.

The recon is successful when it answers, with exact source and browser evidence:

What the Reader can do today.

Which module owns every behavior and every durable field.

Which presentation pieces may be moved, wrapped, or recomposed.

Which pieces must remain singular and behaviorally unchanged.

What changes at desktop, tablet, phone, and 200% zoom.

What the frozen Reader Shape Contract and Design Studio currently control.

How every future layout can consume the same 12 semantic appearance values.

How a future Creator selection can persist a Reader layout without turning Design Studio into a layout selector.

What the two future design blueprints must specify before implementation is safe.

1. Product intent

Reader is the polished editorial/publishing Self Verse. Its defining experience is not merely a list of posts. It combines:

an archive identity and official Verse mast;

an owner/curator presence with notes and favourites;

topic browsing and a featured-first publication index;

long-form works with a dedicated reading canvas, pages, and Focus mode;

references and attached Resource Core work files;

saved works and compact Verse-local member profiles;

bounded live-reading presence;

optional work discussions;

owner composition/editing and work lifecycle controls;

sharing for the archive and individual works;

recipe-specific Design Studio appearance controls.

The canonical polished arrangement is authoritative as the baseline layout, not as the only possible arrangement. The two future alternatives may reorder and reframe semantic regions, but they may not become weaker Readers.

The future layout set must prove that one recipe, one runtime, one authority model, and one frozen appearance contract can support multiple high-quality arrangements.

1.1 What “two different layouts” means

A valid alternative must change meaningful composition and interaction flow, for example:

hierarchy and first viewport emphasis;

location and form of primary navigation;

relationship among archive identity, curator, notes, featured work, topic rail, and works;

reading-entry flow and work discovery;

desktop region topology and responsive recomposition;

placement and presentation of saved/profile/references/archived destinations.

A different background, font, radius, card style, spacing tweak, or reordered CSS grid with the same visual hierarchy is not a different layout.

The alternatives must still expose all sanctioned capabilities and all required states. A design may move a lower-priority feature into a drawer, sheet, tab, popover, overlay, or secondary route, but it may not silently remove it.

2. Current truths to verify, not blindly assume

The following are the latest known facts from the completed Reader work. Reconcile each against the current repository and record any drift. Executable source and active tests win over old prose.

Concern

Latest known truth to verify

Recipe identity

editorial_journal.reader, version 1

Production presentation

one polished canonical Reader arrangement

Runtime

one Reader runtime/model and one canonical publication authority

Current main destinations

Archive, Saved, References, Curator, Archived, own Profile

Work states

featured-first index, open work, compose/edit, archived handling, attachment presentation

Reading

one semantic article body, measured page flow, Previous/Next and keyboard navigation, Focus mode

Participation

compact member profile, saves, curator favourites, notes, active-reading presence, optional discussion

Resource path

Resource Core-backed work files/attachments; safe text import; permission-gated open

Design Studio

exact active Reader successor, 12 semantic coordinates, eight declared surfaces, six presets

Apply convergence

accepted/replayed Apply closes Studio and reloads the exact current deep Verse URL once

Layout selection

Reader has no certified multi-layout catalogue yet; inspect the current Channel Hub precedent

Do not preserve a known fact merely because it appears here. Confirm its exact identifier, owner, behavior, bounds, and current source path.

3. Authority order

Use this evidence order whenever sources conflict:

Current executable source and database/RPC contracts.

Active frontend/backend tests and current production registries.

Current Variant Layer decisions and recipe specifications.

The latest Reader closure, Design Studio, binding, and fleet reports.

Older Reader recon and historical implementation reports.

Owner screenshots as visual evidence of a real state, not architectural authority.

Never use archived prose to override current code. Record audit drift instead.

3.1 Mandatory source families

Locate and read the exact current paths rather than assuming the historical filenames still exist:

AGENTS.md and all applicable repository-local agent instructions;

Variant Layer context, blueprint, decisions, recipe identity, and presentation authority documents;

Reader core spec, current active Shape Contract documents/modules, hashes, preset catalog, preview catalog, token projection, and production registry entries;

the latest Reader logical closure, frontend stabilization, participation/discussion, UI closeout, work-file upload, Design Studio certification, binding/default-policy, and fleet reports;

Reader entry selection in verseNav, Verse, recipe state/bootstrap, runtime provider, runtime model, adapters, transports, commands, and share helpers;

every current Reader production component and stylesheet;

profile, saved-work, presence, notes, favourites, discussion, Resource Core, and work-mutation authorities used by Reader;

current Creator layout selection code and the completed Channel Hub layout catalogue, selection validation, persistence, projection, and layout-root registry;

all active Reader frontend/backend/browser tests and fixture harnesses;

the global command launcher and Design Studio host only where they interact with Reader geometry or lifecycle.

The report must list the exact files actually read. If a referenced document is missing or moved, report the pointer drift and identify the active authority.

4. Hard scope boundary

4.1 Permitted

read source, docs, tests, migrations, and reports;

run read-only source searches and static analysis;

run existing tests and production builds;

run existing fixture-only Reader browser harnesses;

render the current Reader locally at required viewports;

capture screenshots, computed styles, DOM measurements, focus journeys, and request counts;

create one report and one evidence directory;

identify defects, test gaps, and future implementation seams;

recommend two high-level layout opportunity axes without designing the layouts.

4.2 Forbidden

production Reader implementation edits;

backend or database changes;

Shape Contract edits, successor creation, re-freezing, hash changes, or registry edits;

Design Studio control, preview, preset, copy, runtime, or token changes;

Creator changes or a temporary production selector;

binding, sealing, unbinding, rotation, suspension, migration application, deployment, commit, push, or live mutation;

local storage, query strings, browser role flags, or fixture switches presented as a future durable layout authority;

a second Reader runtime, data adapter, route model, profile service, discussion system, save store, presence store, or Resource path;

changing tests to make an observed defect disappear.

4.3 Dirty worktree discipline

The worktree may already contain owner work. Before doing anything:

capture branch, HEAD, and git status --short;

classify dirty paths by likely owner/scope;

never reset, clean, stash, rebase, broadly checkout, or overwrite unrelated evidence;

use unique ports and evidence paths;

list every file written by the recon;

do not alter a dirty source file even if it contains an obvious defect—record it.

5. Deliverables

Create:

docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-deep-recon-report.md

docs/reports/self-verse-variant-layer/layouts/reader-alternative-layouts-recon-evidence/

The evidence directory should contain only useful, indexed evidence: screenshots, a compact measurement ledger, computed-style or region data, focus/request ledgers, and test output summaries. Do not dump uncontrolled browser traces or duplicate historical evidence.

The final report must follow the structure in §22 and end with one exact readiness verdict from §23.

6. Continuous execution with internal checkpoints

Run this as one continuous recon. Pause only for a genuine authority or environment blocker. Do not pause merely because one internal pass finishes.

Checkpoint A — baseline and authority

Before browser capture, prove:

exact Reader recipe identity and active production entry path;

canonical current layout root and runtime owner;

current Shape Contract identity/hash and binding/default policy;

known dirty-path ownership;

no source mutation is required to gather evidence.

If the current Reader cannot be rendered without changing production source, stop with a precise blocker. Do not build a substitute Reader.

Checkpoint B — complete topology and reuse boundary

Before making design recommendations, complete:

exact component census;

semantic region map;

route/section/state topology;

reader/writer/request graph;

component classification;

CSS/token ownership map;

singular global/overlay authorities.

Every production component relevant to layout must have an owner and a reuse classification.

Checkpoint C — browser and responsive truth

Before declaring design readiness, render and measure all required targets and state families. Confirm that screenshots use the same semantic content/identity while only viewport or state changes.

Checkpoint D — Variant Layer and future selection seam

Before final verdict, reconcile:

the 12-coordinate Reader appearance contract;

all surface previews and presets;

current token consumers;

layout invariants;

the Channel Hub real-Verse layout selection precedent;

the smallest future Reader selection architecture.

Checkpoint E — handoff completeness

The report is not complete until Claude Design could answer “what may move, what must stay, what must appear, and how every breakpoint behaves” without opening the repo for basic facts.

7. Canonical render and route topology

Trace the real path from entering a Reader Verse to every presentation state. Include exact modules and state coordinates.

At minimum map:

Verse navigation / recipe selection
  → Reader host
    → runtime/model/controllers
      → canonical Reader layout root
        → top mast and section navigation
        → Archive/home composition
        → Saved
        → References
        → Curator
        → Archived
        → own Profile
        → open Work
        → Focus mode
        → Compose / Edit work
        → profile overlay for self/other
        → notes editor / setup / confirmation surfaces
        → discussion and reply presentation

Answer precisely:

Is section navigation local state, URL state, query state, or runtime state?

Which deep links survive reload?

What opens as an in-layout surface versus a portal/overlay?

Which route owns browser history and focus restoration?

Does open Work replace the archive composition or overlay it?

Which layout regions remain mounted during section/work transitions?

Where do loading, stale, offline, denial, unavailable, and tombstone states render?

Which behavior is provided by global Verse infrastructure rather than Reader?

Produce one compact topology diagram and one exact route/state table.

8. Complete semantic surface catalog

Inventory every meaningful production surface. Do not stop at the Archive screenshot.

8.1 Required page and surface families

Family

Required recon coverage

Top mast/chrome

official Verse name, primary destinations, owner actions, profile entry, share, command launcher relationship, sticky/scroll behavior

Archive identity

display name, description, creator/count metadata, long/absent values

Setup/recommendations

incomplete, nearly complete, dismissed, owner-only, narrow layouts

Curator + Notes

populated/empty bio, avatar fallback, notes empty/one/maximum, owner edit actions, favourites relationship

Works heading/topic rail

default, selected topic, long labels, many topics, horizontal scroll, empty filtered result

Featured work

image/text/file variations if supported, presence/save/discussion signals, long title/abstract

Work index

feature-first order, ordinary rows, archived/private/member states, discussion preview, active viewers, save state

Saved

populated, empty, inaccessible/archived saved item omission, deep-link behavior

References

all supported Resource types, empty, long labels, permission badges, open failures

Curator page

bio/links absent and populated, favourites 0–3, owner actions, responsive composition

Archived

empty and populated, restore/control authority if present

Member profile

self/other, avatar present/absent, bio/links absent/populated, saved works, permission and failure states

Work detail

title/deck/metadata/body, attachments, active viewers, save/share/owner controls, discussion disabled/empty/populated

Reading pages

short work, long work, exact page count, Previous/Next, keyboard/wheel/touch behavior, Paper/Ink if still present

Focus mode

entry, exit, background inertness, all controls reachable, phone behavior, reduced motion

Composer/editor

create/edit, file select/import, attachments, visibility, discussion decision, validation, dirty guard, success/failure/retry

Share flows

archive and work, Web Share, clipboard fallback, cancellation/failure copy

Global typed states

initial loading, refresh/stale, offline, recoverable error, permanent denial, unavailable, empty Verse

For every surface list:

component and CSS owner;

source of data;

viewer visibility;

actions and server authority;

current placement;

scroll owner;

responsive adaptation;

whether it is reusable unchanged, reusable with a placement API, or layout-owned;

Design Studio coordinates consumed;

absence behavior;

content bounds and overflow rules.

9. Component census and reuse classification

Create an exact census of meaningful production components/modules. Do not inflate the count with icons, and do not hide major leaf components inside a vague “Reader component” row.

Classify each as exactly one primary type:

Classification

Meaning

LOGIC_AUTHORITY

runtime, controller, adapter, transport, serializer, request ledger, or semantic navigation that layouts must share

GLOBAL_PRIMITIVE

command launcher, Design Studio host, global portal/focus owner; never cloned by a layout

RECIPE_OVERLAY_PRIMITIVE

Reader profile/editor/dialog surface that remains singular above layout roots

REUSABLE_UNCHANGED

may be placed in any layout without behavioral or markup changes

REUSABLE_WITH_PLACEMENT_API

behavior stays singular, but a thin placement/variant/slot API may be required

RESPONSIVE_ADAPTER

compact navigation, sheet, or alternate presentation of the same semantic state

CANONICAL_LAYOUT_OWNED

current arrangement/root geometry; future alternatives should not inherit it accidentally

PRESENTATION_LEAF

safe visual leaf that can be reused or restyled within certified semantics

FIXTURE_ONLY

must never ship in production or become an authority

For each component answer:

Can both future layouts reuse it?

Does it contain hidden layout assumptions?

Does it read contexts/controllers directly?

Would moving it remount a controller, refetch data, lose draft state, or break focus?

What is the smallest safe seam: slot, variant prop, portal target, CSS region, or wrapper?

Which props/state identities must stay stable across layout changes?

Explicitly identify any component that currently mixes logic and placement enough to pressure implementation into duplication.

10. Runtime, data, and authority graph

Alternative layouts must be presentation variants of the same Reader, not three Reader products. Map all runtime and durable authorities.

10.1 Required domains

Verse recipe identity and bootstrap;

Reader work fetch/projection/pagination;

work create/edit/archive/feature and concurrency/idempotency;

topic derivation/filtering;

owner/curator identity and profile projection;

member profile projection/editing;

saved works;

curator favourites;

notes;

active-reading presence and refresh cadence;

discussion enablement, previews, roots, replies, moderation, and pagination;

Resource Core work-file upload/import/open/attachment lifecycle;

setup task truth;

archive/work sharing;

Design Studio semantic presentation values;

layout selection, once added later.

10.2 Required graphs

Produce:

one reader graph for Archive bootstrap;

one writer graph for every mutating action;

one request-count ledger per major surface/action;

one viewer/role/authority matrix;

one durable field ownership table.

For every request identify trigger, endpoint/service, bounds, cache owner, late-response handling, refresh behavior, and whether changing layouts may remount it.

Prove or flag:

no per-work presence, discussion, profile, or Resource N+1;

no duplicate Archive fetch caused by two layout regions;

no second profile/save/discussion writer;

no owner controls derived from client role labels;

no layout value mixed into profile/content metadata;

no raw storage URL/path becoming presentation state;

no controller identity loss when a responsive region moves.

This pass does not fix logic defects. Classify any discovered defect and explain whether it blocks design or only later implementation.

11. Visual-system inventory

Capture the current polished Reader visual language as roles, not as a screenshot description.

11.1 Required inventory

all Reader-owned CSS files and their responsibility;

outer compatibility/global CSS affecting Reader;

token sources and fallback literals;

background/surface/text/accent/status roles;

all font families and role assignments;

exact typography scale at every target;

spacing scale and max-width rules;

border/radius/shadow language;

icon and control treatment;

focus rings;

motion durations/easing;

reduced-motion behavior;

scrollbars and overscroll behavior;

sticky/fixed/portal z-index ownership;

image/artwork aspect-ratio and object-fit rules;

paper/ink reading modes if still active;

mobile touch floors.

Use computed browser values for representative nodes at 1440, 768, and 390. Source literals alone are insufficient where variables, clamps, inheritance, or Design Studio tokens intervene.

11.2 Separate identity from arrangement

The report must distinguish:

recipe identity: editorial hierarchy, long-form legibility, approved type roles, restrained surfaces, focus style, status vocabulary;

canonical arrangement: current header, section order, grid, region positions, rail widths, max-widths;

Design Studio appearance: the 12 sanctioned semantic values;

responsive adaptation: current legitimate topology changes;

content: names, bios, works, notes, resources, comments;

authority: permissions and lifecycle, never visual design.

Claude Design must know what it may reinterpret and what would turn Reader into a different recipe.

12. Responsive and layout behavior

Render these exact targets:

Target

Required purpose

1440

full desktop composition

1280

desktop compression without topology change

1024

landscape tablet / narrow desktop boundary

768

portrait tablet recomposition

390

mainstream phone

320

minimum phone stress case

200% zoom

WCAG reflow and effective narrow layout

For each target record:

visible regions and their order;

hidden/collapsed/moved regions and replacement affordances;

navigation form;

layout columns/rows and measured widths;

scroll containers and chaining;

sticky/fixed elements;

modal/sheet behavior;

minimum touch target and focus clearance;

long-content wrapping/truncation;

page-level horizontal overflow;

command launcher/overlay collision risk;

reading-page and Focus geometry;

whether functional parity is preserved.

12.1 Responsive-owned differences

Classify each difference as:

RESPONSIVE_OWNED_DIFFERENCE — intentional and should inform both new layouts;

CANONICAL_LAYOUT_ARTIFACT — tied only to the current arrangement;

PARITY_DEFECT — capability or state disappears unintentionally;

ACCESSIBILITY_DEFECT — touch/focus/reflow problem;

CONTENT_PRESSURE_DEFECT — fails only under long/dense content.

Do not demand pixel sameness. Demand semantic and quality parity.

13. State, content-extreme, and interaction matrix

Use deterministic fixtures or safe local data so only the intended variable changes.

13.1 Viewer scopes

owner/curator;

ordinary active member;

member viewing self profile;

member viewing another member;

public/limited viewer if Reader permits one;

inactive/restricted/removed target where relevant.

13.2 Content extremes

empty archive;

one work;

dense archive at the current page bound;

no featured work and multiple featured works if allowed;

short and maximum Verse/archive names;

absent and maximum description/bio/links;

no avatar and managed avatar;

zero/one/three favourites;

notes empty/one/max;

few and many topics, long topic labels;

work with no body but file attachment;

large text work near current body/page limits;

long title, abstract/deck, metadata, and Resource name;

discussion disabled, empty, populated, nested, and previewed;

no active readers and bounded multi-reader copy;

saved list empty/populated with omitted inaccessible items;

References empty and mixed Resource types;

Archived empty/populated.

13.3 Interaction journeys

Capture keyboard and pointer journeys for:

enter Verse and switch every primary destination;

filter topics and restore All;

open featured/ordinary work and return;

paginate by buttons, keyboard, wheel, and touch where supported;

enter/exit Focus and restore exact focus;

open self/other profile and follow a saved-work deep link;

Save/Unsave;

share Archive and work;

open a Resource-backed work file;

create and edit a work, including file upload/import and dirty dismissal;

open discussion, reply, paginate, and handle disabled/empty states;

reduced-motion transitions.

Record capability and focus behavior; do not mutate production.

14. Accessibility recon

This is not an axe-only exercise. Evaluate:

landmark and heading hierarchy on every primary destination;

accessible names for icon-only actions;

current navigation semantics and selected-state announcement;

topic rail semantics;

reading region/article semantics;

discussion hierarchy and reply relationships;

profile, composer, setup, confirmation, and Focus dialog semantics;

focus containment and exact restoration;

Escape ladders;

keyboard reachability of horizontal scrollers;

44px coarse-pointer targets where required;

focus rings inside clipped regions;

status/error announcement behavior;

non-color state cues;

contrast under canonical and representative Design Studio values;

reduced motion;

200% zoom reflow;

screen-reader duplication risk in paged longform;

inert background correctness in Focus/overlays;

reading order after responsive CSS rearrangement.

Run axe on the root surface at 1024, 768, 390, and 320 for the main Archive, open Work, Focus, profile overlay, and composer states where practical. Report serious/critical findings separately from manual defects.

15. Design Studio and frozen-contract reconciliation

Design Studio is appearance authority, not layout selection authority. Prove the current boundary.

15.1 Exact current coordinate ledger

Reconcile the current active/final Reader contract against source. The latest certified ledger is:

Surface

Coordinate

Kind

reader_shell

interfaceFontFamily

font

reader_shell

readerBackground

solid colour

top_mast

mastBackground

solid colour

top_mast

verseTitleColor

solid colour

archive_identity

displayNameColor

solid colour

archive_identity

displayNameFontFamily

font

archive_identity

displayNameScale

bounded number

topic_rail

railBackground

solid colour

curator_card

cardBackground

structured paint

curator_card

curatorNameFontFamily

font

works

workTitleFontFamily

font

discussion

discussionBackground

solid colour

featured_work is expected to remain a protected preview-only surface that inherits its title voice from works. Verify this exact truth, the contract hash, schema/capability versions, and source registry.

If the current repository differs, do not “correct” the frozen contract. Report the drift and determine the active truth.

15.2 Required mapping

For each coordinate record:

canonical base value;

control descriptor;

validation/contrast dependency;

preset coverage;

semantic projection value;

CSS token emitted;

every real canonical consumer;

current preview and loader;

responsive behavior;

absence/inheritance/reset behavior;

whether a future layout can consume it directly;

any current consumer tied too narrowly to canonical selectors.

15.3 Presets and previews

Verify:

six Reader presets and their exact names;

explicit set/inherit coverage of every coordinate;

eight declared surface previews plus whole-composition preview;

production/static loader isolation;

no fixture data in the main bundle;

accepted Apply one-shot reload behavior;

rejected/conflict/offline Apply retains the draft and does not reload.

15.4 Alternative-layout rule

All three eventual Reader layouts must consume the same semantic appearance envelope. The layout must not:

invent a layout-specific Design Studio property;

hardcode over a certified token;

turn content into presentation state;

change readability protections;

add a second preset/control/preview registry;

make Apply behave differently by layout.

Flag any current token projection or selector shape that would prevent one semantic value from painting all future roots.

16. Layout invariants

Produce an explicit invariant ledger. At minimum prove or classify:

16.1 Behavioral invariants

one Reader runtime/model/controller graph;

one canonical work authority;

exact owner/member/public capabilities unchanged;

the same section/work/profile deep links;

the same Save, share, presence, discussion, notes, favourites, archive, feature, and Resource behaviors;

the same create/edit validation and dirty-draft protection;

the same reading page count and Focus semantics;

the same Design Studio token envelope and Apply convergence;

no layout-specific request cascade;

no capability dependent on a hidden canonical-only control.

16.2 Presentation invariants

Reader editorial identity remains recognizable;

long-form body readability remains protected;

official Verse identity and archive display identity retain their semantic distinction;

Featured remains clearly featured;

works remain browseable and topic filtering remains reachable;

curator/notes, Saved, References, Curator, Archived, and Profile remain discoverable;

owner publication actions stay distinct from member participation actions;

status, empty, unavailable, and permission states stay honest;

global command launcher and overlays remain singular.

16.3 Responsive invariants

every desktop capability has an intentional tablet/phone path;

no desktop-only hover dependency;

no clipped profile/composer/Focus surface;

touch, focus, reduced motion, and 200% zoom remain certified;

responsive presentation never changes server authority.

17. Future Creator and durable layout-selection seam

This recon must inspect—not implement—the now-shipped Channel Hub precedent.

Known precedent to verify:

Creator exposes a recipe-scoped layout choice;

the selection is sent in builder_config.recipeLayout;

the server validates a semantic layout ID for the selected recipe;

durable truth lives in existing recipe-instance runtime flags, not browser storage;

recipe state projects the layout back to the real Verse runtime;

absent/unknown values fail to the canonical layout;

Design Studio remains appearance-only;

the layout value is written atomically with Verse creation;

no new table/column is required.

17.1 Reader questions

Answer with source evidence:

Is the current Channel Hub catalogue generic enough to register Reader without duplicating policy?

Is server validation hardcoded to Channel Hub, and what is the narrowest safe generalization?

Should durable runtime flags remain recipe-namespaced, and what existing convention controls the key?

Which recipe-state field should carry the resolved Reader layout?

Where should the Reader layout root registry live?

What is the canonical Reader layout ID under existing semantic-ID conventions?

How should unknown/retired IDs degrade?

How should existing Reader Verses with no value remain canonical?

How should current Creator V1 show the three choices without pretending to be Creator V2 polish?

Which fields/options must be absent for non-Reader recipes?

Does any migration or new durable schema appear necessary? Prove the answer.

What tests will prove create → response → recipeState → reload → runtime preservation?

Do not name the two alternatives before Claude Design names them. The report may recommend placeholder semantic slots and a canonical ID, but must distinguish a recommendation from a shipped identifier.

17.2 Expected architecture direction

The likely safe direction is:

Creator recipe choice
  → recipe-aware layout catalogue
  → server validation
  → existing recipe-instance runtime flags
  → recipeState projection
  → Reader presentation registry
  → one of three layout roots
  → one shared Reader runtime and one shared Design Studio envelope

Validate or correct that direction. Do not create a second layout authority.

18. Defect and risk classification

Every finding must receive one classification:

Class

Meaning

CANONICAL_INVARIANT

must remain true in all layouts

REUSABLE_SHARED_RUNTIME

shared logic/data authority

REUSABLE_PRESENTATION_PRIMITIVE

reusable UI with no new logic

LAYOUT_OWNED

arrangement/geometry legitimately differs

RESPONSIVE_OWNED_DIFFERENCE

intentional breakpoint adaptation

DESIGN_STUDIO_TOKEN

sanctioned appearance coordinate/derived role

CREATOR_SELECTION_SEAM

future recipe-aware selection/persistence work

LOGIC_DEFECT

current behavior contradicts its contract

VISUAL_DEFECT

current visual quality/overflow/alignment problem

ACCESSIBILITY_DEFECT

keyboard, semantics, focus, contrast, touch, or reflow issue

PERFORMANCE_DEFECT

unbounded request/render/reflow problem

TEST_GAP

behavior lacks trustworthy proof

DOCUMENTATION_DRIFT

prose/pointer differs from current authority

PRE_EXISTING_NONBLOCKER

real but outside design readiness

OUT_OF_SCOPE

intentionally unrelated to alternative layouts

Assign severity P0–P3, owning file, evidence, design impact, and recommended disposition. Do not hide a logic defect inside “polish.”

19. Design opportunity analysis

Do not design the final layouts. Instead, give Claude Design a constrained opportunity map.

Identify at least four independent axes, such as:

archive-first vs work-first entry;

curator-led vs publication-led identity;

persistent editorial rail vs top navigation vs contextual index;

featured-canvas emphasis vs dense catalogue emphasis;

integrated references/profile vs deliberate secondary surfaces;

continuous archive scroll vs sectioned editorial rooms;

reading transition as route, overlay, or stage replacement while preserving semantics.

Then recommend two non-overlapping composition directions that are plausible for Claude Design to explore. For each direction state:

the product tension it solves;

what first viewport emphasizes;

which canonical regions likely move;

what must remain singular;

how tablet/phone might recompose conceptually;

the primary implementation pressure point;

why it would be more than a skin.

These are prompts, not blueprints. Claude Design retains creative authority.

Avoid prescribing a color palette, exact dimensions, or final component geometry unless it is an invariant or measured constraint.

20. Claude Design handoff requirements

The recon report must end with a self-contained handoff section telling Claude Design to return:

one corrected/verified Reader alternative-layout blueprint;

one standalone interactive HTML design spec for Alternative A;

one standalone interactive HTML design spec for Alternative B;

exact desktop/tablet/phone and 200%-zoom compositions;

state boards for every required surface/state family;

component placement/reuse map tied to real current components;

navigation, scroll, focus, and transition behavior;

long-content/empty/error/permission behavior;

Design Studio token consumption for both layouts;

implementation notes that preserve the shared runtime and future real Creator selection.

The handoff must tell Claude Design:

use the current repo and recon packet as authority;

visually inspect/render the canonical Reader when possible;

use supplied screenshots as grounding, not as the only source;

design two alternatives plus preserve canonical as the third option;

not add product capabilities, backend fields, permissions, or Design Studio coordinates;

not remove any existing capability;

not turn Design Studio into a layout selector;

not produce two reskins;

not copy another product or the Channel Hub layouts;

name both layouts with clear user-facing names and semantic intent;

design all screen sizes, not desktop first with collapsed leftovers.

21. Verification required during recon

Use current commands discovered from the repository. Do not copy stale commands from old reports without verifying paths.

21.1 Source/static

current Reader frontend contract suites;

current Reader backend contract suites;

current Reader Shape Contract hash/registry tests;

current Design Studio Reader certification tests;

current Resource Core dependency tests relevant to work files;

syntax/lint for files read only if a standard non-mutating command exists;

production frontend build and bundle-isolation check.

21.2 Browser

At minimum run the active Reader stabilization, closeout, participation/discussion, work-file, responsive/accessibility, and Design Studio certification floors relevant to current source. Do not regenerate unrelated committed evidence without a unique output path.

21.3 Evidence minimum

full canonical screenshots at all seven targets;

each primary destination at desktop plus representative tablet/phone;

open Work, Focus, profile, composer, discussion, and empty/loading/error states;

computed-style role table;

semantic region/scroll-owner measurements;

focus journey ledger;

request-count ledger;

axe results;

layout-overflow and clipped-control assertions;

test/build totals and any pre-existing failures isolated.

Screenshots alone do not certify behavior. Assertions alone do not certify visual composition. Supply both.

22. Required report structure

The final recon report must contain these sections in this order:

Executive verdict

Baseline, HEAD, dirty-worktree ownership, and authorization statement

Sources read and authority order

Recipe identity, lifecycle, and active render path

Complete route/state/surface topology

Exact component census and reuse classification

Runtime/controller/data ownership graph

Writer and viewer-authority matrices

Request/query/performance ledger

CSS, token, typography, spacing, motion, and geometry inventory

Responsive comparison at seven targets

State/content-extreme matrix

Accessibility and interaction journeys

Frozen Reader Shape Contract and 12-coordinate reconciliation

Control, preview, preset, token-projection, and Apply convergence certification

Layout invariants

Current canonical layout-owned assumptions

Channel Hub precedent and future Reader Creator-selection seam

Defect/risk ledger

Two high-level design opportunity directions

Claude Design handoff packet

Implementation pressure points for the later Opus pass

Test/build/evidence index

Fixed / partially proven / deferred / blocker classification

Final readiness verdict and exact stop statement

Every architectural statement must cite an exact current file/module, test, browser measurement, or contract identity within the report. Do not use vague phrases such as “the system handles it.”

23. Verdicts

Choose exactly one:

GREEN / READY_FOR_CLAUDE_DESIGN

Use only when:

the current Reader runtime is coherent and testable;

all semantic regions and authority boundaries are mapped;

two layouts can be designed without unresolved product meaning;

the 12-coordinate appearance envelope is reconciled;

the future Creator/runtime selection seam is understood;

any remaining defects are clearly non-blocking for design.

YELLOW / DESIGN_INPUT_INCOMPLETE

Use when the current Reader is functional but one or more essential design inputs remain ambiguous, unrenderable, or unowned. Name the exact missing input and whether a narrow recon follow-up can resolve it.

RED / READER_LOGIC_NOT_STABLE

Use when a current logic, authority, privacy, persistence, or lifecycle defect makes layout design unsafe because the UI would be designed around behavior that cannot be trusted.

Do not mark red for ordinary polish defects. Do not mark green merely because tests pass.

24. Expected later implementation shape — recon only

The recon should assess, not perform, this likely later topology:

Reader shared runtime
  → resolved semantic layout id
    → Reader presentation registry
      → canonical Reader root
      → alternative A root
      → alternative B root

all roots
  → same runtime/controllers/transports
  → same profile/discussion/Resource primitives
  → same 12-value Design Studio envelope
  → same deep links and authority

Creator
  → recipe-aware layout catalogue
  → validated durable recipe-instance flag
  → recipeState projection

The implementation should eventually be one continuous Opus execution with internal checkpoints, including the real Creator selector in the same phase so the user can create and inspect actual Reader Verses under each layout. This recon does not authorize that work; it only makes it safe and accurately scoped.

25. Final stop statement

End the report with an explicit statement confirming:

no production source was modified;

no backend or database logic was changed;

no contract/hash/registry/preset/preview/control was changed;

no Creator selection was implemented;

no migration, binding, seal, deploy, commit, push, or live mutation occurred;

only the report and named evidence directory were written;

the exact next authorized step is either Claude Design or a named blocker closure.

Do not proceed into design or implementation automatically.

End of execution brief.