Showcase Alternative Layouts — Production Implementation and Creator Activation

Execution key: showcase_alternative_layouts_production_implementation_v1
Executor: GPT-5.6 Sol
Mode: one continuous execution with internal checkpoints
Recipe: gallery_showcase.showcase_wall/1
Baseline design: current polished Home Rail layout
Alternatives: Exhibition Promenade and Catalogue Cabinet
Expected migration verdict: NO_MIGRATION_REQUIRED
Deployment / commit / push / live Verse mutation: not authorized

1. Outcome

Implement the two approved Showcase layouts as production layout roots over the existing Showcase runtime, then expose all three Showcase layouts in the current Verse Creator so a newly created Showcase Verse persists and renders the selected layout.

The completed system must offer:

Home Rail — the current polished Showcase, preserved as the canonical default.

Exhibition Promenade — showcase.layout.promenade.v1.

Catalogue Cabinet — showcase.layout.cabinet.v1.

This is a structural presentation expansion of one recipe. It is not three recipes and must not create three runtimes, three permission systems, three Resource paths, or three Design Studio contracts.

At completion:

existing Showcase Verses with no stored layout continue rendering Home Rail;

new Showcase Verses can select any of the three layouts in the current Creator;

the selection persists atomically with the recipe instance and projects through the existing generic recipeState.layoutKey seam;

all three roots consume exactly the same Showcase data, actions, URLs, comments, Resources, permissions, and frozen Design Studio appearance envelope;

the two alternatives match the supplied blueprint and interactive HTML specifications at desktop, tablet, phone, and 200% zoom;

no layout choice appears in Design Studio;

no existing Verse or production binding is changed during this execution.

Run all phases continuously. Pause internally at each checkpoint, record the evidence, and continue automatically when the gate is green. Stop only for a genuine authority conflict, a missing required artifact, a migration requirement, or a design contradiction that cannot be resolved from the declared authority order.

2. Required source packet and authority order

Read these before editing:

repository AGENTS.md and all nearer-scoped instructions;

current git status, branch, and HEAD;

Variant Layer context, blueprint, and decisions documents;

Pasted markdown(20260816-203200).md — Showcase deep production recon;

SHOWCASE_ALTERNATIVE_LAYOUTS_BLUEPRINT.md;

Showcase Layout A - Exhibition Promenade (standalone).html;

Showcase Layout B - Catalogue Cabinet (standalone).html;

current Showcase production source, styles, tests, runtime, backend authorities, Creator flow, and Design Studio integration;

the shipped Channel Hub and Reader alternative-layout implementations, registries, Creator selectors, server validation, recipe-state projection, and reports as precedent.

Authority order:

this execution brief;

owner intent in the supplied commission;

current executable repository truth and server authority;

the approved Showcase alternative-layout blueprint;

the two standalone HTML specifications;

the deep recon and its evidence;

historical reports and screenshots.

The standalone HTML files are visual, responsive, interaction, and state specifications. They are not production source. Do not ship their harness, fixtures, bundled React/Babel runtime, annotations, board switcher, or invented sample data.

The blueprint's §19 production exclusions described the earlier design-only phase. This implementation brief explicitly supersedes those exclusions only for the production React/CSS roots, the closed layout registry, bounded Creator selector, recipe-scoped layout validation/persistence/projection, and tests required here. Every other exclusion remains in force.

The blueprint's proposed identifiers must be reconciled against current HEAD before use. If current shipped naming conventions require a mechanically different module or field name, record the mapping; do not change the semantic IDs without a true collision.

Editorial corrections to carry into the implementation report:

blueprint §7 contains a duplicated ShowcaseWorkPlate row; treat it as one semantic primitive;

blueprint §17 says “later Opus pass”; GPT-5.6 Sol is the implementation executor;

prototype viewer state must never determine comment authority: production uses server-issued canComment / canReply capability truth.

3. Non-negotiable architecture

3.1 One host, one runtime, three roots

The target topology is:

Verse shell
  ├─ resolves Verse + recipe instance
  ├─ resolves frozen Showcase Design Studio presentation
  ├─ resolves recipeState.layoutKey through a closed static registry
  └─ ShowcaseHost
       ├─ exactly one useShowcaseRuntime(...)
       ├─ exactly one URL/history owner
       ├─ exactly one Resource list/listener/access path
       ├─ exactly one Composer and draft authority
       ├─ exactly one active Work/detail/discussion authority
       ├─ exactly one setup/toast/dialog owner
       ├─ one focus-return registry
       ├─ request generation/abort protection
       └─ one selected presentation root
            ├─ HomeRailRoot
            ├─ PromenadeRoot
            └─ CabinetRoot

SelfVerseCommandLauncher remains a shell sibling and appears exactly once.

The layout roots are placement-only. They may arrange semantic primitives, maintain bounded local presentation state such as a sheet being open, and emit intents. They may not call Axios, mount useShowcaseRuntime, query Resource Core, own a comment service, calculate permissions, access Config Core, read Design Studio directly, or write durable state.

3.2 Shared root contract

Use one grouped contract equivalent to the approved blueprint:

server
  { verse, artist, stats, phase, materialsLoading, materialsError }

semantic
  { dest, seriesKey, work, composer, url }

presentation
  resolved Showcase token/style projection + data-design-bound state

actions
  { canEdit, canFeature, canCompose, canManageMaterials, canShare,
    canDiscuss, canComment, canReply, showVisibility, showMaterials,
    ...bound server-derived handlers }

uiState
  { setup, dialog, toast, upload, denied, sheet, tasks }

Do not force the exact grouping above if the current source has a cleaner equivalent. The invariant is one explicit semantic contract and no independent authority inside a root.

3.3 Semantic truth that cannot change

A Work remains the existing typed Showcase post.

A Series remains a bounded Work string facet, never a CRUD entity, folder, collection, or album.

Resource Core remains the sole image/file/access authority.

The existing shared comments system remains the sole discussion authority.

Work publication/edit/feature remains server-authorized and owner-only as currently shipped.

Public/member/private visibility and the shared 404 posture remain unchanged.

Existing URLs remain sw, series, and work, with Wall canonicalized to omission and legacy aliases read only for compatibility.

Existing create/edit draft, idempotency, CAS, upload, retry, and conflict behavior remains unchanged.

Existing setup truth remains server-derived; dismissal remains session-local.

Existing share behavior remains permission-neutral and must preserve a Work's canonical ?work= coordinate.

Exactly one Featured Work remains the current rule.

4. Authorized scope

The executor may change only what current repository truth proves necessary for:

extracting a thin shared Showcase host and canonical Home Rail root;

extracting shared semantic/presentation primitives without changing their authority;

implementing Promenade and Cabinet roots and responsive CSS;

adding a literal static Showcase layout catalogue/registry;

adding a functional Showcase layout selector to the current Creator, following the Channel Hub/Reader precedent;

validating and persisting the selection in the existing creation transaction;

projecting it through the existing generic recipe-state layout seam;

carrying already-server-owned comment capabilities into the host if the frontend currently drops or replaces them;

correcting the bounded recon defects SLR-01 through SLR-06, SLR-10, SLR-19, and SLR-20;

adding focused unit, contract, integration, browser, accessibility, and bundle-isolation tests;

producing implementation evidence and a closure report.

A narrow backend change is authorized only for the recipe-scoped Showcase layout allowlist/composition and, if proven necessary, preserving existing server comment capability fields in the projection. No new permission, endpoint, database domain, comment authority, or product capability is authorized.

5. Forbidden scope

Do not:

create a second Showcase runtime, service, API, Resource path, comment model, cache, or permission model;

copy the monolithic host into each root;

derive canDiscuss, canComment, or canReply from relationship, visibility, membership, or DOM state;

change the frozen Showcase Shape Contract, hash, schema/capability version, 13 coordinates, 15 surfaces, eight presets, token projection, controls, previews, default binding, sealing, or Apply→reload behavior;

put layout selection inside Design Studio;

redesign Creator V2; add only the bounded selector needed to create a real Showcase Verse with a chosen layout;

introduce Series CRUD, saves/bookmarks, archive/restore/delete, delegated curator, local moderation tools, member-profile overlays, new profile fields, or invented stale/offline truth;

add a database table, column, index, RLS rule, grant, SQL migration, or RPC unless a hard contradiction is found and reported before editing;

change Resource Core ownership, storage, rendition, access, visibility, or moderation behavior;

crop artwork without a clear route to the full aspect-honest Work detail;

build a module path dynamically from persisted data;

silently fall back when a present layout ID is unknown;

ship fixture data, prototype annotations, screenshot controls, standalone HTML runtime code, or test harness symbols;

commit, push, deploy, apply migrations, bind/seal/rotate a Verse, or mutate production data;

reset, clean, stash, rebase, amend, or overwrite unrelated dirty-worktree changes.

6. Continuous internal execution phases

Phase 0 — current-HEAD recon and implementation map

Before any edit:

Record branch, HEAD, dirty paths, and ownership. Preserve all unrelated work.

Locate every current Showcase frontend/backend/Design Studio/Creator/layout-selection source and test path; do not assume paths from the design-time HEAD still match.

Read the shipped Channel Hub and Reader layout catalogues, static registries, Creator selectors, validators, runtime-flag composers, create/migrate call sites, generic projectRecipeStateLayout(instance) projection, typed-unavailable roots, and tests.

Trace the Showcase writer/read graph and prove the existing JSONB seam can persist runtime_flags.showcase.layoutId without DDL or RPC changes.

Trace comment capability projection from server to ShowcaseDiscussion. Identify exactly where canComment and canReply are currently lost or replaced.

Capture baseline test/build status and isolate pre-existing failures with evidence.

Produce a mapping table from every proposed blueprint unit/identifier to its actual current-HEAD implementation path.

Enumerate all files this execution expects to edit and classify them as shared host, layout A, layout B, Creator/selection seam, test/evidence, or report.

Checkpoint A

Proceed only when all are true:

current source supports one host above a static layout registry;

no migration or new endpoint is required;

the exact comment-capability source is known;

no frozen Design Studio file needs a semantic change;

dirty-path ownership is safe;

no required design artifact is missing;

baseline failures are classified.

If a migration, new permission vocabulary, new durable field outside existing runtime flags, or Shape Contract successor appears necessary, stop and report the contradiction. Do not improvise it.

Phase 1 — shared host extraction and canonical parity

Extract the current monolithic Showcase surface into one shared host plus HomeRailRoot before implementing alternatives.

Required work:

Move runtime, server state, URL/history, Resource, discussion, Composer, setup, dialog, toast, focus, and request ownership into ShowcaseHost or the current equivalent.

Move current Home Rail placement into HomeRailRoot without changing its accepted visual composition or behavior except for the explicitly authorized recon closures.

Extract shared primitives in this order where current code supports it:

one destination model;

collection/list primitive independent of Home Rail reels;

Featured wrapper;

destination heading;

Artist context card;

loading, empty, fatal, and scoped-failure regions;

one accessible shared dialog/sheet primitive;

Work-detail shell.

Close the bounded implementation defects:

SLR-01: one thin host; no root duplicates runtime ownership;

SLR-02: dialog initial focus, Tab trap, Escape, close, and exact trigger restoration;

SLR-03: destination, Work, Composer, dialog, and browser-Back focus recovery;

SLR-04: use server canComment / canReply; no viewer-derived capability;

SLR-05: public Work share retains canonical path and search, including ?work=;

SLR-06: host-level AbortController/generation guard so late target responses cannot win;

SLR-10: new/shared actionable controls meet a 44×44 coarse-pointer floor; correct canonical instances touched by the extraction;

SLR-19: reserve an explicit 74px launcher gutter at every applicable band;

SLR-20: owner-empty heading order remains logical (h1 → h2 → h3).

Keep request/listener counts unchanged or lower. Root selection must not trigger additional runtime, Resource, membership, presentation, or discussion reads.

Checkpoint B — canonical parity gate

Before adding either alternative, prove:

Home Rail matches the pre-extraction canonical layout at all seven target widths;

current URLs, Work detail, Series facet, Materials, About/Artist, Composer, setup, sharing, discussions, upload/retry/conflict, and public/member/owner projections still work;

exactly one runtime, Resource listener, Composer draft, active Work detail, discussion instance, and Command launcher exists;

baseline Showcase, Resource, comments, Design Studio, and Creator tests remain green or only retain isolated pre-existing failures;

no serious/critical Axe finding and no new document overflow was introduced.

Do not continue with alternatives on top of a regressed canonical root.

Phase 2 — Exhibition Promenade root

Implement showcase.layout.promenade.v1 from the approved blueprint and Layout A HTML specification.

Desktop composition

A 56px lintel is the only persistent layout chrome.

It carries a labelled Rooms summoner, current trail, owner actions when authorized, Share, and the explicit launcher reserve.

Wall opens with one resolved Featured Work as the primary spatial anchor: a bleeding art stage plus wall text containing official/wall identity, statement, Artist signature, plaque, and allowed actions.

A bounded aspect-honest promenade runs along the stage foot. Portrait, square, and landscape work panels retain distinct proportions rather than being forced into one crop.

Opening a Work replaces the stage in place and retains the promenade as neighbour/context navigation.

Works and filtered Series rooms use the same cursor-backed Work collection in larger aspect-honest horizontal panels.

Series index is a doorway/facet surface, not an entity manager.

Materials, Artist, Composer, Work detail, discussion, loading, failure, denial, and empty states reuse shared primitives.

Responsive composition

At 1024, keep the lintel and no standing canonical rail.

At 768, stack art and wall text into one vertical canvas and present Rooms as a modal sheet.

At 390/320, present one strong art promise, a labelled bottom Rooms bar, a bounded promenade, and no five-tab clone of Home Rail.

At 200% zoom, retain one main region and no document-level horizontal scroll.

Horizontal Work scrollers own only their bounded axis, use overscroll-behavior-x: contain, support keyboard entry and arrow navigation, and expose current position without color alone.

Media geometry

Compute panel width from recorded intrinsic dimensions, clamped to the blueprint's target geometry.

Use the approved default ratio 1.28 only when legacy media has no dimensions.

Cropped stage/panel surfaces always link to an uncropped object-fit: contain detail presentation.

Unavailable media renders a calm tombstone and retains readable plaque/context; never show a broken image or derive a raw URL.

Checkpoint C — Promenade gate

Certify the required Layout A boards at 1440, 1280, 1024, 768, 390, 320, and 200% zoom, including owner/member/public, dense Works, Series, Materials, Artist, Work detail, discussion, Composer, setup, empty, failure, denial, dialog, reduced motion, and long content.

Continue only when Promenade remains a presentation root over the shared host and introduces no extra network/listener authority.

Phase 3 — Catalogue Cabinet root and closed registry

Implement showcase.layout.cabinet.v1 from the approved blueprint and Layout B HTML specification.

Desktop composition

An archive/front-matter masthead carries identity and a provenance line.

A destination strip sits directly below the masthead.

A standing index column provides Series, medium, and year facets, a Materials preview/index, and Artist provenance.

The Wall/Works canvas is a catalogue: one bounded Featured lead band followed by structured Work records.

Each Work record pairs an aspect-honest plate with readable label/value provenance.

Opening a Work turns the canvas into an inspection desk while the index remains stable.

Discussion appears below the shared Work detail only when the server projection authorizes it.

Responsive composition

At 1024, the catalogue becomes one record column while the bounded index remains only where the blueprint permits.

At 768 and below, the index becomes a shared accessible sheet and a visible compact filter bar retains the active Series coordinate with a one-tap clear.

At 390/320, use a compressed masthead, bounded scrolling destination strip, generous single records, and single-column inspection desk.

At 200% zoom, retain one main region, correct reading order, and no document-level horizontal scroll.

Media geometry

Derive record/lead plate geometry from the same intrinsic ratio source and the blueprint clamps.

Preserve the 1.28 legacy fallback.

Full detail remains aspect-honest and uncropped.

Closed static registry

Create or extend a Showcase-specific catalogue and production registry with literal static imports for exactly:

Label

ID

Default behavior

Home Rail (canonical)

showcase.layout.homeRail.v1

absent stored layout resolves here

Exhibition Promenade

showcase.layout.promenade.v1

explicit selection only

Catalogue Cabinet

showcase.layout.cabinet.v1

explicit selection only

Rules:

no dynamic import path from stored data;

absent layout resolves to Home Rail;

a present unknown ID renders a bounded typed-unavailable surface, proposed diagnostic showcase.layout.unrecognized;

a present unknown ID never silently becomes Home Rail;

layout-root failure must not expose internals or mount a different recipe;

the registry itself performs no network call.

Checkpoint D — three-root gate

Prove all three roots render from the same host contract and that switching the persisted key changes only structure. Verify no root contains a service call, permission calculation, Resource resolver, comment model, or Design Studio projection.

Phase 4 — current Creator selector and atomic layout persistence

Integrate Showcase layout selection into the current Creator using the already-shipped Channel Hub and Reader pattern. This is a bounded functional addition, not the Creator V2 redesign.

Creator behavior

Show the selector only when the chosen recipe is Showcase.

List Home Rail first and mark it canonical/default.

Provide the three names, one-line benefits, three short behavior bullets, and desktop/tablet/phone summaries from blueprint §20.

Use static 16:9 preview assets or repository-native selector specimens derived from the approved Wall boards. Do not embed the standalone HTML or its fixture runtime.

Default a new Showcase draft to showcase.layout.homeRail.v1.

Preserve selection through Creator review/back/forward state.

Include recipeLayout in the existing creation request only through the established generic field.

The final review names the chosen layout.

A malformed or cross-recipe layout fails with a clear bounded error; the Creator does not rewrite it silently.

Server and persistence behavior

Follow current Channel Hub/Reader conventions, reconfirmed against HEAD:

durable namespace: verse_recipe_instances.runtime_flags.showcase.layoutId;

allowed IDs: the three closed IDs above;

creation input: builder_config.recipeLayout / request recipeLayout through the existing composer;

writer: the existing create_verse_with_recipe_instance transaction;

read projection: existing projectRecipeStateLayout(instance) → generic recipeState.layoutKey;

default Design Studio binding data is merged beside the Showcase layout namespace, never overwritten by it;

existing Showcase Verses without the key project Home Rail;

wrong-recipe IDs and Showcase IDs supplied to another recipe are rejected;

present unknown stored IDs project typed unavailable;

no post-creation layout editor is introduced here;

no migration, SQL, RPC, or new public endpoint.

If current implementation uses a more generic validated helper after the prior recipes, extend that one source of truth rather than creating a parallel Showcase-only JSONB writer.

Checkpoint E — real creation contract gate

Prove at the contract/integration level:

each Creator option emits the exact ID;

each ID is accepted only for Showcase;

the selected ID and Design Studio default binding persist together in the same recipe-instance creation operation;

projection returns the exact layout key;

absent remains canonical;

unknown becomes typed unavailable;

creation retry/idempotency behavior is unchanged;

Channel Hub, Reader, and non-layout recipes do not regress.

Do not create or mutate a production Verse during this phase.

Phase 5 — Design Studio compatibility, certification, and closure

Frozen Design Studio invariants

All three layouts must consume the existing Showcase presentation resolver and preserve:

frozen hash sha256:bc84f2ec375f25aeac1112de278345fc4b6d657265a5c9747d1fd3719c056936;

schema 1.3.0, capability 1.1.0, applicability all_frames;

15 declared surfaces and the same 13 mutable coordinates;

all eight frozen presets plus valid custom values;

atomic contrast refusal and derived-alias behavior;

unbound → no Design Studio marker/tokens;

bound → the same semantic token meaning in every root;

Apply→immediate Verse reload behavior already shipped;

no gradients or layout/spacing/position/visibility coordinates;

no layout selector in Design Studio.

Verify every root under all eight presets and one valid custom appearance, including the light-polarity White Cube and Paper Archive presets. Primary ink, derived beds, focus rings, dividers, and text must remain legible. A malformed or insufficient-contrast projection must be dropped atomically, never partially painted.

Mandatory browser matrix

Test Home Rail, Promenade, and Cabinet at:

1440×900;

1280×800;

1024×768;

768×1024;

390×844;

320×720;

200% zoom with an equivalent 720×450 CSS viewport.

For each relevant root/target certify:

Wall owner/member/public;

Works sparse/dense/paginated;

Series index, active facet, ungrouped route, and clear-filter behavior;

Materials populated/empty/denied/unavailable;

Artist/About;

Work detail with and without optional facts/materials;

discussion populated/empty/replies/paging/denied/rate-limited/disabled;

Composer create/edit, file/resource selection, upload, validation, retry, conflict, cancel, and dirty guard;

setup incomplete/complete/dismissed;

initial loading, scoped failure, fatal failure, empty owner, empty member, unavailable media, and typed unknown layout;

long title/story/identity/metadata and missing dimensions;

keyboard-only navigation, browser Back, focus restoration, sheet/dialog trap, Escape, exact trigger return;

reduced motion;

44×44 coarse-pointer controls;

no horizontal document overflow, clipped focus ring, covered action, or hover-only requirement;

one logical heading tree and one main region;

zero serious/critical Axe findings.

Request, authority, and isolation proofs

Capture evidence that:

root selection adds zero network requests;

one runtime open retains the pre-implementation request ledger or improves it;

target changes abort/suppress late results;

one Resource list/listener exists;

one detail/discussion/Composer exists;

Resource access remains through current grants and no raw storage/signed URL is persisted or leaked;

server comment capabilities control the UI and client spoofing gains nothing;

public/member/private Work visibility is unchanged;

roots cannot expose Materials or discussion absent from projection;

Series remains a facet and no writer was introduced;

production bundles contain no fixture-only, annotation, harness, Babel, or standalone-spec symbols;

production uses literal root imports;

the frontend production build succeeds.

Regression floor

Run, at minimum, the current equivalents of:

Showcase canonical runtime/model contracts;

Showcase discussion contracts;

Showcase Resource/media/visibility/security contracts;

Showcase Creator/create/migration projection contracts;

generic recipe layout-selection contracts;

Channel Hub and Reader layout-selection regressions;

Showcase Design Studio contract, ingestion, token-projection, preset, default-binding, and Apply/reload suites;

Showcase owner/member/public browser suites;

accessibility scans;

targeted lint and syntax checks;

production frontend build and bundle-isolation scan;

git diff --check over owned changes.

Do not weaken a stale assertion merely to obtain green. Determine whether the implementation or assertion is wrong, record the evidence, and update a test only when current accepted behavior proves it stale.

Checkpoint F — completion gate

The execution is complete only when:

all three layouts are selectable for a new Showcase Verse;

all three render from one runtime and the correct persisted key;

Home Rail has no material regression;

Promenade and Cabinet match their approved specs across the seven targets;

Creator persistence/projection and unknown-value behavior are proven;

Design Studio repainting works identically by meaning across all layouts without changing the frozen contract;

all scoped tests/build/a11y/security/request/bundle gates are green;

any pre-existing failure is reproduced independently and classified;

no migration, deployment, binding, commit, or push occurred.

7. Exact navigation, focus, scroll, and motion contract

Destination change focuses the destination heading with tabIndex=-1.

Work open focuses the Work h1.

Work close/back uses the shared registry and focuses the exact invoking [data-work-id] after layout restoration.

Composer open focuses Title; cancel returns to the supplied invoker or destination heading.

Dialog/sheet sets meaningful initial focus, traps Tab/Shift+Tab, closes on Escape, and restores the exact trigger.

Browser Back follows the same Work/destination focus contract.

Series navigation retains the existing series=<slug> coordinate; both alternatives visibly show the active facet with one-tap clear rather than silently erasing it.

Public Work share includes the complete canonical URL/search.

No root creates a second page scroll owner.

Bounded horizontal regions contain overscroll and provide keyboard parity.

Reduced motion removes layout/sheet/dialog transitions immediately without hiding state.

No navigation result is represented by color alone.

8. Appearance and media rules

Layout controls structure. Design Studio controls only the existing appearance coordinates. Content controls neither.

Protected from layout-specific mutation:

Work content and Story text;

media pixels and resource identity;

Artist/profile content;

Series value;

Studio Materials;

discussion content and authority;

Composer data/lifecycle;

focus, semantic order, permissions, and visibility;

Design Studio contract meaning.

Media rules:

landscape ratio ≥1.15, portrait ratio ≤0.87, square otherwise;

recorded dimensions are authoritative for layout geometry;

missing legacy dimensions use only the documented 1.28 fallback;

crop focal behavior follows the existing descriptor/helper;

unavailable/withheld imagery never exposes a reason beyond the existing safe state;

cropped overview surfaces always lead to an uncropped detail surface;

owner-only visibility badges never appear in projections that do not contain the Work.

9. Deliverables

Produce:

production Showcase host/root/registry/Creator/selection implementation;

focused tests and durable evidence for all checkpoints;

selector preview assets/specimens if current Creator precedent requires them;

one closure report under the repository's established layout-report hierarchy, for example:
docs/reports/self-verse-variant-layer/layouts/showcase-alternative-layouts-production-implementation-report.md;

an explicit migration verdict;

a complete file-ownership list and dirty-worktree classification;

a final status of one of:

GREEN / READY_FOR_OWNER_DEPLOYMENT_AND_REAL_VERSE_TEST;

SCOPED_GREEN_WITH_PREEXISTING_FAILURES;

BLOCKED, naming the exact unmet gate.

The report must include:

baseline and final HEAD/worktree state;

proposed-to-actual source mapping;

architectural extraction proof;

SLR-01…SLR-20 disposition table;

per-layout responsive evidence index;

Creator/persistence/projection proof;

request/listener ledger before and after;

authority/security negative proofs;

Design Studio compatibility evidence;

accessibility results;

build/bundle-isolation results;

fixed, partially fixed, deferred, and pre-existing items;

authorization statement confirming no commit, push, deploy, migration, binding, sealing, or live Verse mutation.

10. Final handoff boundary

After a green report, stop. The owner will separately:

review the diff and evidence;

commit and push;

allow the normal frontend/backend deployment workflow to run;

create one real Showcase Verse for each alternative in production;

visually inspect desktop/tablet/phone behavior and Design Studio repainting;

request a bounded polish closure if necessary.

Do not pre-empt those operations.

End of execution brief.