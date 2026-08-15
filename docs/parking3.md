Channel Hub — Alternative Layouts — Frontend Implementation Brief

Execution key: channel_hub_alternative_layouts_frontend_implementation

Executor: Claude Code Opus 5

Mode: one continuous execution with three internal phases and checkpoint gates

Recipe: chat_community.channel_hub/1

Current canonical presentation: channel_hub_switchboard_v2

Scope verdict: FRONTEND_PRESENTATION_ONLY

Backend verdict: NO_BACKEND_LOGIC_CHANGE_EXPECTED

Design Studio verdict: styling compatibility only; Design Studio does not select layouts

1. Outcome

Implement the two approved Channel Hub alternative layouts as production-quality frontend presentations of the existing recipe:

Stage rail — channel_hub.layout.stage_forward_rail.v1

Community map — channel_hub.layout.community_map.v1

The existing Switchboard remains the canonical third presentation:

Switchboard — channel_hub.layout.switchboard.v1

All three presentations must arrange the exact same Channel Hub systems differently. They must share:

one Channel Hub runtime;

one set of controllers and transports;

one selected-channel/Floor state;

one wall pager;

one message history and message scroller;

one composer;

one context-surface owner;

one profile system;

the same permission, moderation, membership, Resource, and Command truth;

the same existing Design Studio style values and runtime CSS-variable projection.

This execution does not add new Channel Hub capabilities or backend logic. It builds two alternative frontend compositions with the same polished quality, responsive completeness, state coverage, and accessibility as the canonical Switchboard.

The production runtime continues to choose Switchboard by default. Layout choice will ultimately belong to Creator V2. This execution adds only a fixture/development selector for local testing and certification; that selector must not become production authority.

2. Required source pack

Locate and read these files completely before editing. They may be in docs/, the repository root, or another owner-provided documentation path; use the exact filenames rather than assuming a path.

CHANNEL_HUB_ALTERNATIVE_LAYOUTS_BLUEPRINT.md

Channel Hub Layout A - Stage Forward Rail (standalone).html

Channel Hub Layout B - Community Map (standalone).html

Also read:

AGENTS.md and any nested repository instructions;

the current Channel Hub/Switchboard source and tests;

the latest Channel Hub responsive parity, profile, and frontend closure reports still retained by the repository;

the current frontend fixture/browser harnesses;

the existing Design Studio runtime-token application boundary for Channel Hub;

current production-build and fixture-isolation rules.

How to use the standalone HTML files

The standalone files are interactive design specifications. They are self-contained bundles with embedded fixture logic and fonts. They are not production source.

Use them to understand and verify:

geometry and hierarchy;

responsive transformations;

interaction and focus intent;

state composition;

dark and light treatments;

motion and reduced motion;

annotations and component placement.

Do not copy their bundler runtime, embedded fonts, fixture data, state harness, generated payloads, or complete stylesheets into production. Rebuild the layouts with current repository components, tokens, semantics, and production data.

Conflict order

Resolve conflicts in this order:

current repository behavior, accessibility, and authority truth;

this implementation brief;

CHANNEL_HUB_ALTERNATIVE_LAYOUTS_BLUEPRINT.md;

the two standalone visual specifications;

inferred design preference.

The following instructions override any contrary text in the supplied blueprint:

do not construct or modify a Shape Contract;

do not add layout selection to Design Studio;

do not persist a layout through Config Core;

do not update default-binding policy;

do not bind, rotate, seal, or migrate any Verse;

do not implement Creator V2 in this execution;

do not add backend layout authority.

3. Execution discipline

Run this as one continuous implementation with three internal phases. At each checkpoint:

record findings and evidence in the final report;

repair failures that fall within scope;

continue automatically once the checkpoint is green.

Do not wait for owner confirmation between green checkpoints. Stop only for a genuine blocker:

the designs require a missing backend capability rather than rearrangement;

the current frontend architecture cannot share runtime state without a broad logical rewrite;

a dirty-worktree overlap cannot be isolated safely;

the supplied artifacts are missing or corrupt;

a security, permission, privacy, or data-integrity regression cannot be avoided.

Preserve the dirty worktree. Do not reset, clean, stash, rebase, amend, broadly stage, or overwrite unrelated owner work. Classify every intended file before editing.

Do not commit, push, deploy, apply migrations, mutate production data, or operate Verse bindings.

4. Exact scope boundary

Area

Required action

Canonical Switchboard

Preserve visually and behaviorally

Stage rail

Implement as a new frontend presentation root

Community map

Implement as a new frontend presentation root

Runtime/controllers/transports

Reuse unchanged; adapter-only refactor if necessary

Backend routes/services/models

Do not change

Database/schema/migrations

Do not change

Shape Contract registry/hash

Do not change

Config Core

Do not change

Design Studio controls/previews

Do not add a layout control or layout preview catalog

Existing Design Studio style variables

Consume correctly in every layout

Creator/Creator V2

Do not implement; prepare a clean future frontend seam only

Layout persistence

None in this execution

Layout testing selector

Fixture/development-only, non-persistent, stripped from production

Existing profile/message/resource logic

Reuse unchanged

If recon finds that a backend or frozen-contract change is truly unavoidable, do not improvise it. Stop and report the exact call graph, missing coordinate, and smallest future change required.

5. Product invariants

The three layouts are different arrangements of one recipe. A layout is not allowed to become a reduced Channel Hub.

Same capabilities

Every layout must preserve:

Floor destination and room/channel navigation;

paginated channel wall and Load more behavior;

selected channel identity even when its node is not on the current wall page;

message history and exactly one message scroller;

exactly one active composer;

text, media, read-only, restricted, and posting-disabled channel behavior;

unread, tombstone, empty, loading, stale, offline, typed denial, and presentation-unavailable states;

People, Material, and Reference context surfaces;

profile open, view, edit, save, failure, conflict, and authority-loss flows;

Resource Core and moderation boundaries;

owner/member permission truth;

current Command launcher behavior and eligibility;

current formatting and accessibility semantics.

If an alternative layout lacks space for an existing capability, express it through the approved drawer, modal, sheet, or context placement. Do not hide or archive the capability.

Same authority

Layout code must not calculate permissions or invent actions. It receives and renders the same server-issued descriptors and existing frontend model truth as Switchboard.

Same request topology

Switching layouts inside the test harness must not:

refetch Channel Hub data;

recreate the Channel Hub runtime;

duplicate subscriptions;

reset selected room/channel state;

discard an open profile or draft;

instantiate a second wall pager;

issue per-layout Resource or membership queries;

create a cache or persistence layer.

Same Design Studio styling

The existing Channel Hub Design Studio contract and its sanctioned style variables remain unchanged. Each alternative layout must consume the same resolved tokens/surface variables appropriately.

Design Studio may continue changing the Channel Hub's sanctioned colors, fonts, and surface treatments. It must not display Stage rail or Community map as layout choices.

Do not add new mutable values merely because the new layouts contain different geometry.

6. Frontend architecture

6.1 Stable host above layout presentation

Keep the Channel Hub runtime, data model, controllers, transports, and durable interaction state above the layout branch.

Preserve one stable owner for at least:

view;

selectedChannelId;

openContext;

closingContext;

wall pagination;

profile intent/draft state;

composer state.

The expected topology is semantically:

Channel Hub runtime/controllers/transports
  -> stable presentation-session state
  -> allowlisted frontend layout registry
     -> canonical Switchboard root
     -> Stage rail root
     -> Community map root

Exactly one presentation root is mounted at a time. Alternative roots receive the same model, state, actions, and descriptors. They do not create competing authorities.

If current Switchboard owns some presentation-session state internally, extract the smallest stable hook/controller required for the alternatives while preserving canonical behavior. Do not rewrite unrelated Channel Hub logic.

6.2 Fixed frontend layout registry

Create one static allowlisted frontend registry:

Semantic id

Label

Root

channel_hub.layout.switchboard.v1

Switchboard

current canonical root

channel_hub.layout.stage_forward_rail.v1

Stage rail

new Layout A root

channel_hub.layout.community_map.v1

Community map

new Layout B root

Do not use request-controlled dynamic import paths. Alternative roots may be lazy-loaded through fixed imports.

The production caller continues passing the canonical identifier. An absent identifier resolves to canonical. An invalid identifier produces the current typed presentation-unavailable state rather than mounting arbitrary code.

This registry is a future-compatible frontend seam for Creator V2. Creator V2 integration and persistent selection remain out of scope.

6.3 Fixture/development selector

Extend the existing FIXTURE_ONLY/browser harness with a simple three-option layout selector so the executor and owner can test all roots locally.

Requirements:

available only in the fixture/development harness;

passes the selected semantic id as a prop to the stable host;

does not write to the database, Config Core, localStorage, sessionStorage, cookies, URL/query parameters, or Design Studio;

causes zero Channel Hub data requests;

preserves current fixture state while switching where technically safe;

does not ship in the production bundle;

is visually functional, not a polished Creator V2 control.

6.4 Shared component seams

Reuse current components. Add narrow presentation variants or semantic placement props only where the approved layouts require them.

Likely seams include:

mast placement/scale: banner versus edge treatment;

wall-node presentation: row, card, or chip while retaining one semantic model;

stage frame: flush or card;

context placement: docked, modal, or sheet;

launcher geometry published from the active root;

shared profile, context, composer, and status components;

shared formatters and permission descriptors.

For context modality, use an explicit semantic placement value. Preserve a bounded compatibility fallback for canonical Switchboard if current code still relies on geometry observation. Do not infer aria-modal or inertness solely from computed CSS in the new layouts.

For the launcher, publish existing geometry variables from the active root. Do not change launcher authority, logic, or invocation behavior.

6.5 CSS isolation

Give each alternative a unique root namespace and dedicated style entry. Do not place alternative roots under broad legacy .sbw ancestry merely to inherit CSS.

Add leak tests proving:

Switchboard selectors do not accidentally style either alternative;

alternative selectors do not alter Switchboard;

shared token/component rules cross the boundary only intentionally.

Do not clone the full Switchboard stylesheet. Reuse shared semantic tokens/components and author only the new orchestration and layout-specific rules.

7. Layout A — Stage rail

Implement channel_hub.layout.stage_forward_rail.v1 according to the approved standalone artifact and blueprint.

Desktop intent

Conversation is primary.

Replace the canonical full-width mast composition with the approved compact orientation treatment.

Use a narrow utility spine beside a channel rail.

Keep the selected channel stage dominant.

At the widest band, context docks beside the stage without covering it.

Preserve Floor as a real stage destination.

Responsive behavior

Target

Required composition

1440

spine + rail + dominant stage + docked context

1280

same hierarchy; context becomes a modal island

1024

compressed rail/stage; modal context

768

persistent spine; channel rail becomes a modal drawer

640 at 200%

tablet architecture, not phone architecture; no horizontal overflow

390

full-bleed stage, compact dock bar, navigation and context as sheets

320

same phone model with icon-first compression and accessible labels

Behavioral requirements

Floor closes context.

Switching channels keeps an allowed context surface open and re-scopes it.

Context close preserves the existing two-phase exit and returns focus only after the current 240ms exit phase.

Rail pagination and current-stage identity remain independent.

Drawer/sheet modality, inert background, Escape behavior, and exact focus restoration are semantic and testable.

Phone navigation and context sheets stay inside the Channel Hub shell.

One composer and one message scroller remain mounted for the selected stage.

The production result must look like the approved Stage rail artifact, not like Switchboard squeezed into a rail and not like the standalone demo pasted into the repository.

8. Layout B — Community map

Implement channel_hub.layout.community_map.v1 according to the approved standalone artifact and blueprint.

Desktop intent

Community/Floor is the primary spatial view.

Channels read as a community map rather than a vertical chat rail.

A selected conversation is summoned into a focused stage card.

At the widest band, context replaces the map-side column without resizing the stage.

Floor remains fully usable as the unselected/default state.

Responsive behavior

Target

Required composition

1440

community map + summoned stage; context replaces map-side column

1280

same conceptual hierarchy with compressed measures

1024

compact room towers; context is modal

768

stage card over the ground plane with the approved seam

640 at 200%

tablet composition with zoom-safe reading order

390

Floor-first; channel selection promotes a full-frame stage; context is a sheet

320

same phone model with bounded controls and no clipped state

Behavioral requirements

Use the shared wall pager, selected channel, message scroller, composer, and context owner.

The map must expose restricted, empty, unread, and pagination truth.

Channel selection preserves focus, existing intent behavior, and runtime identity.

Wide-desktop context replacement must not cause stage-width jitter.

Modal/sheet modes use the same containment, Escape ladder, exit phase, and restoration guarantees as Stage rail and Switchboard.

Floor and selected-stage transitions must remain understandable without motion.

9. Complete state and accessibility floor

Both alternatives must implement the blueprint's state catalog, including:

Floor and selected channel;

unread;

dense/long content;

private/restricted/posting disabled;

empty;

tombstone;

loading;

stale;

offline with cached content;

typed 503 and 403;

presentation unavailable;

People, Material, and Reference content/loading/empty/error;

context dock/modal/sheet;

profile self/other;

profile edit clean/dirty;

profile save pending/failure/conflict/authority loss;

composer pending/retry/offline/read-only.

Accessibility requirements:

coherent source and heading order;

existing keyboard navigation or appropriate roving navigation for channel collections;

correct tablist semantics where the design truly behaves as tabs;

no nested interactive controls;

44px minimum coarse-pointer targets;

fully visible focus rings;

semantic state words, never color alone;

background inertness only when semantically modal;

exact trigger focus return after the exit phase;

existing profile/composer Escape ladders preserved;

reduced motion makes layout, pane, sheet, and scrim transitions immediate;

200% zoom has no horizontal page scroll or lost controls.

Use current 150/200ms motion roles and current easing. Do not add decorative layout-shifting animation.

10. Three internal phases

Phase 1 — Frontend recon and shared presentation architecture

Recon before edits

Map and record:

current Channel Hub runtime and render call graph;

Switchboard state ownership;

wall pagination and selected-channel identity;

context placement, close phase, inertness, and focus restoration;

profile host and draft ownership;

composer/message-scroller ownership;

launcher geometry coupling;

current Channel Hub Design Studio CSS-variable application point;

CSS roots and production bundle boundaries;

fixture/harness entry points;

current responsive breakpoint ownership.

Classify intended files as:

REUSE_UNCHANGED;

REUSE_WITH_PRESENTATION_ADAPTER;

NEW_LAYOUT_PRESENTATION;

FIXTURE_ONLY;

FORBIDDEN_BACKEND_OR_AUTHORITY_CHANGE.

Implement

Establish the stable presentation host/state boundary above layout selection.

Add the fixed three-root frontend registry.

Keep the production caller pinned to canonical Switchboard.

Add the fixture/development-only selector.

Add semantic context-placement and launcher-geometry presentation seams.

Establish isolated root/style entries for Stage rail and Community map.

Wire all three roots to the existing Design Studio style-variable scope without modifying Design Studio or its contract.

Prove fixture layout switching causes zero data requests and preserves the stable runtime.

Capture canonical before-edit evidence at all seven targets and key states.

Checkpoint A gate

Continue only when:

no backend, schema, migration, Config Core, Shape Contract, binding-policy, or Creator file is required;

canonical Switchboard remains the production default;

exactly one presentation root mounts;

fixture switching does not recreate runtime/controllers/transports;

the selector is fixture-only and non-persistent;

existing Design Studio style values resolve on all three root scopes;

canonical visual and behavior baselines remain stable;

dirty-worktree ownership is safe.

If any backend change appears necessary, stop here and report it. Otherwise continue automatically.

Phase 2 — Stage rail implementation

Build Layout A with the shared components/state/actions from Phase 1.

Implement all seven responsive targets.

Implement the complete state catalog.

Integrate context, profiles, composer, launcher, wall pagination, Floor, status, and Resource surfaces without duplicating them.

Match dark/light, focus, motion, reduced motion, and overflow behavior from the artifact.

Add deterministic fixtures and browser evidence without shipping fixture identities.

Add isolation, state-continuity, Design Studio-token, and request-count tests.

Checkpoint B gate

Continue only when Stage rail:

is capability-complete relative to Switchboard;

passes all seven responsive targets;

passes state, focus, accessibility, and request-ledger floors;

consumes existing Design Studio values correctly;

introduces no duplicate logical system;

does not alter canonical Switchboard;

contains no copied standalone bundler/harness/font payload.

Continue automatically when green.

Phase 3 — Community map and combined certification

Build Layout B with the same shared state, components, and seams.

Implement all seven responsive targets and the complete state catalog.

Add deterministic fixtures and evidence.

Run the combined three-layout certification.

Prove the production build still defaults to Switchboard and contains no fixture selector.

Document the narrow frontend API Creator V2 will later use to provide an authoritative layout id. Do not implement that authority.

Write the final implementation report.

Checkpoint C gate

The execution is green only when every certification item in §11 passes.

11. Verification and evidence

Discover and run the repository's real commands. Do not invent suite names or claim uncaptured evidence.

Frontend architecture

Prove:

exactly one layout root mounted;

one runtime/controller/transport graph;

fixture switching causes zero network requests;

selected channel, Floor state, context state, wall page, profile intent, and composer state remain coherent;

invalid test identifier renders typed unavailable;

production caller always resolves canonical Switchboard;

no browser persistence or URL authority was introduced.

Existing Design Studio compatibility

Using existing safe test projection/fixtures, prove that every sanctioned Channel Hub style value reaches the correct surfaces in:

Switchboard;

Stage rail;

Community map.

Verify at minimum existing background/surface, channel/stage, typography, title, card, island, and responsive restrictions represented by the current frozen contract.

Do not add a layout control, layout preview card, contract term, or layout persistence test to Design Studio.

If accepted Design Studio Apply already triggers an authoritative Verse reload, ensure the behavior still works when either alternative is mounted in the harness. Treat this as regression coverage only; do not change layout selection through Apply.

Responsive and state matrix

Run automated invariant coverage across:

all three layouts;

1440, 1280, 1024, 768, 640 at 200% zoom, 390, and 320;

the complete board/state catalog supplied by the blueprint.

Capture bounded evidence:

all states at representative desktop, tablet, and phone widths for both alternatives;

all seven targets for default, selected, context, profile, offline, and restricted states;

canonical before/after captures at 1440, 768, and 390.

Assert:

no page-level horizontal overflow;

no clipped focus ring;

no covered close/back/composer control;

stage/current-channel identity survives pagination;

phone sheets stay inside the Channel Hub shell;

640 at 200% follows tablet rather than phone architecture;

touch targets meet the accepted floor.

Interaction and accessibility

Exercise keyboard-only journeys for:

Floor → channel → context → close;

channel switch with context open;

profile view/edit/cancel/save/failure/conflict;

composer submit/pending/retry/read-only/offline;

wall pagination and current-stage retention;

fixture layout switching with runtime state preserved.

Run automated accessibility scans at 1024, 768, 390, and 320 for each layout with context closed and open. Target zero serious and zero critical findings, then manually verify focus order, inertness, Escape, announcements, and exact restoration.

Regression floor

Run:

all Channel Hub frontend contracts;

current Switchboard integrated browser suites;

profile browser/controller/editing suites;

relevant frontend Resource/context/member contracts;

Design Studio frontend runtime/token regression tests only;

scoped lint and syntax checks;

production frontend build;

bundle-isolation checks.

Backend suites may be run read-only as regression evidence if normal repository certification requires them, but backend files must remain untouched.

Pre-existing failures must be reproduced against the untouched baseline and isolated precisely. Do not weaken assertions merely to make the alternatives green.

Production isolation

Prove the production output contains:

the three allowlisted production presentation roots as intended;

no fixture selector or fixture route;

no standalone HTML artifact;

no board/state harness;

no embedded sample member/content;

no annotation system;

no bundled font payload from the standalone artifacts;

no unrestricted dynamic import path.

12. Forbidden changes

Do not add or modify:

backend routes, handlers, services, models, tests, or policies;

database schema, migrations, grants, RLS, RPCs, or production data;

Shape Contracts, frozen hashes, contract registries, or binding policy;

Config Core persistence or presentation history;

Design Studio layout controls, layout previews, Apply payloads, or persistence;

Creator/Creator V2 selection UI or storage;

Verse bindings, rotations, sealing, or mass activation;

a second Channel Hub runtime, controller, transport, or cache;

layout-specific message/profile/member/resource APIs;

a new permission or role system;

localStorage, sessionStorage, cookies, or query-string layout authority;

request-controlled dynamic module imports;

hidden capabilities used to simplify a layout;

new mutable Design Studio values;

cloned full Switchboard stylesheets;

a global cross-recipe layout framework.

Do not alter message, profile, Resource Core, moderation, membership, permission, or Command semantics.

13. Expected file ownership

Exact paths must come from recon, but changes should remain in frontend presentation boundaries such as:

Channel Hub presentation host/selector;

new Stage rail root and namespaced styles;

new Community map root and namespaced styles;

narrow shared presentation variants/adapters;

fixture/harness layout selector and scenes;

frontend contract/browser/accessibility tests;

evidence and final report.

Any proposed change under backend-logic/**, SQL/migrations, Config Core, Shape Contracts, Design Studio control/preview registries, or Creator must trigger a scope stop rather than an edit.

14. Final report

Write:

docs/reports/self-verse-variant-layer/layouts/channel-hub-alternative-layouts-frontend-implementation-report.md

Include:

executive verdict;

branch/HEAD and dirty-worktree ownership;

artifacts and repository authority read;

Phase 1 runtime/state/component map;

exact frontend registry and production-default behavior;

component reuse versus new presentation code;

Stage rail implementation and responsive proof;

Community map implementation and responsive proof;

canonical Switchboard stability proof;

Design Studio style-token compatibility across all three roots;

request and runtime-identity ledger;

state/accessibility/browser evidence index;

production bundle-isolation proof;

exact test commands and results;

fixed, partially fixed, deferred, and pre-existing items;

Creator V2 future integration seam, without implementing it;

explicit proof that no backend, contract, Config Core, Design Studio selection, binding, or migration change occurred;

authorization statement confirming no commit, push, deploy, production mutation, or binding operation.

Allowed final verdicts

GREEN / FRONTEND_LAYOUTS_COMPLETE

SCOPED_GREEN / CREATOR_V2_INTEGRATION_DEFERRED

YELLOW / FOLLOW_UP_REQUIRED

RED / ARCHITECTURE_OR_REGRESSION_FAILURE

Do not declare GREEN if either alternative omits a capability, canonical Switchboard regresses, fixture switching recreates the runtime, Design Studio styles fail to project, responsive/accessibility floors fail, or fixture artifacts reach production.

15. What remains after GREEN

This execution intentionally ends before persistent layout selection.

Later, Creator V2 will:

present the three Channel Hub layouts during Verse creation;

own the polished selection UI and explanatory previews;

provide the chosen semantic layout id through the platform's authoritative creation configuration;

pass that resolved id into the frontend seam built here;

define whether layout choice is immutable after creation or changeable later through Command Panel V2.

Design Studio will continue styling the chosen layout but will not choose it.

No Creator V2, binding, persistence, or rollout work is authorized in this execution.

16. Final stop statement

The execution is complete when Channel Hub has two production-quality alternative frontend layouts sharing the canonical recipe's exact runtime and capabilities; all three roots render existing Design Studio styling correctly; the alternatives pass the full responsive, state, accessibility, and request-count floors; Switchboard remains unchanged and production-default; the local fixture selector can test all three without persistence or network work; and the frontend seam is ready for Creator V2 without any backend, contract, Config Core, Design Studio-selection, binding, migration, deployment, or production mutation being performed.

