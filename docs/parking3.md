Rora — Retired Recipe Gate and Recipe-Era Documentation Archive

Execution key: rora_retired_recipes_and_recipe_era_document_archive
Executor: Codex 5.6 Sol
Mode: one continuous execution · two internal parts · evidence-backed checkpoints
Date: 2026-08-13
Product decision: the active MVP recipe set is now Channel Hub, Reader, and Showcase Wall. Discovery Loop, Collection Atlas, Hearth, and Open Hours are retired from future creation while all existing instances remain supported.
Mutation boundary: no existing Verse, recipe instance, membership, content row, Resource, Config Core revision, Design Studio binding, or production data may be deleted, archived, rewritten, suspended, or migrated by this execution.

0. Outcome

Complete two related cleanup operations without destroying product history.

Part A — Retire four recipes from future creation

The following product recipes must disappear from every new-Verse creation/discovery surface and must be rejected by every authoritative creation path:

Discover — expected to map to Discovery Loop;

Collector — expected to map to Collection Atlas;

Hearth;

Open Hours.

Their source, runtime, serializers, routes, commands, migrations, tests, assets, fixtures and existing Verse instances remain intact. Existing Verses under those recipes must continue to open, read, write, share, moderate and otherwise behave exactly as they did before this execution. Only new instantiation and selection as a future recipe are retired.

Part B — Move completed recipe-era documentation out of the active Rora tree

Inventory the active repository documentation and move historical recipe recon, redesign, rebuild, polish, correction, one-off bug-fix reports, superseded execution briefs and their visual/evidence artifacts into the established Rora Archives location. Preserve everything, record every move, repair active references and leave the active Rora documentation tree focused on the upcoming phases:

flagship layout variants;

Command Panel V2;

Verse Creator V2;

main Rora reconciliation;

Admin alignment;

final MVP certification/release.

This is an archive, not a deletion or rewrite.

1. Naming honesty and mandatory recon

The owner-facing names above may not be exact shipped keys. Before editing, resolve the exact current identities from authoritative source. Expected mappings are only candidates:

Owner name

Candidate identity to verify

Notes

Discover

media_social.discovery_loop

adaptive/social recipe; preserve generic non-recipe media_social behavior

Collector

boards_collections.collection_atlas

Collection Atlas product recipe

Hearth

likely a hybrid_club recipe; exact key must be proven

do not conflate an owner-facing display name with living_room or another shipped key without evidence

Open Hours

likely a hybrid_club recipe; exact key must be proven

preserve live-row-by-verseId runtime behavior

Do not begin source edits until all four exact archetype/recipe/version tuples are proven and every current creation entry point is mapped.

Read through EOF before editing:

all applicable AGENTS.md files;

Variant Layer context, blueprint and complete DECISIONS.md;

Phase 0/1 compatibility and legacy reports, including pinned-legacy and predefined-Verse rules;

current recipe catalog/taxonomy/compiler/creator/instance creation/migration/default-binding authorities;

every server and frontend entry capable of listing, recommending, previewing, compiling, selecting, creating, cloning, importing or migrating into a recipe;

existing archived/retired recipe or Verse precedent in current source and reports;

current runtime/read/write paths for all four recipes;

Channel Hub, Reader and Showcase exact identities and future default-binding policies;

active documentation indexes, report trees, archive conventions, Git worktree layout and any sibling Rora Archives repository/directory;

source/test/docs references to every candidate document and evidence directory before moving it.

Use this conflict order:

this owner decision;

current locked architecture and decisions;

executable repository truth;

current flagship certification/binding truth;

predecessor reports;

older prose.

2. Definitions

Use these terms precisely in implementation and the final report.

Term

Meaning

Active flagship recipe

selectable for new creation and supported for existing instances: Channel Hub, Reader, Showcase Wall

Creation-retired recipe

absent from all new-creation surfaces and refused by server creation/migration authorities, but fully supported for existing exact instances

Archived Verse

an individual Verse whose lifecycle was archived; not authorized here

Pinned legacy Verse

pre-existing legacy lane without recipe identity; untouched

Predefined Verse

separate sealed/predefined system; untouched

Archived document

bytes preserved in Rora Archives with original path/hash recorded

Deleted

bytes or data removed without an archive copy; forbidden

The four recipes are creation-retired, not deleted, disabled globally, or converted into archived Verse instances.

3. Non-negotiable invariants

Existing instances of all four retired recipes continue to resolve by their exact identity/version.

Existing runtime routes, content, profiles/subaccounts, permissions, Resources, moderation, commands, saved data, shares and deep links continue to work.

No live recipe-instance status, Verse status, runtime flag, binding, config or content row is changed.

No source module required by an existing runtime is deleted, moved out of import reach, stubbed, commented out or replaced with a tombstone.

No database table, column, row, migration history or production object is deleted.

No generic archetype behavior is retired merely because one recipe under it is retired.

Generic media_social behavior for non-Discovery-Loop Verses remains unchanged.

Hybrid Club live rows remain runtime truth by verseId; manifest bindings remain config/seeds, not render data.

Pinned legacy and predefined Verses remain isolated and unchanged.

Channel Hub, Reader and Showcase creation, exact bindings, Design Studio commands, runtime projections and default-binding policies remain green.

Direct API/CLI/compiler requests cannot bypass retirement simply because the frontend option is hidden.

Retirement must be reversible by one reviewed source-policy change; it must not require reconstructing deleted code or data.

Documentation is moved, not erased. Git history and original-path discoverability must be preserved as far as the repository topology allows.

Part A — Four-recipe creation retirement

4. Recon deliverable: complete creation and runtime graph

Before changing code, produce an exact matrix for each recipe:

Concern

Questions to answer

Identity

exact archetype key, recipe key, recipe version, display name and aliases

Catalog

which server/client catalogs expose it and which catalog is authoritative

Creator

every card, filter, recommendation, starter, template, route and deep-link path

Compiler

how recipe selection reaches compilation and recipe-instance creation

API

every endpoint/RPC/service/CLI path capable of direct creation

Clone/import

whether duplicating, importing or restoring can create a new instance

Migration

whether another instance can migrate/rotate into this recipe

Defaults

archetype defaults, recipe defaults, featured/recommended selection and Design Studio default binding

Existing runtime

routes, resolvers, serializers, commands, Resources and current instance reads/writes

Tests

creation, catalog, compiler, runtime, privacy and existing-instance contracts

Live inventory

count/ids only if read-only production inspection is already authorized; otherwise state NOT_INSPECTED

The matrix must identify one canonical new-instance eligibility authority. If the repository already has a retirement/archive lifecycle, reuse it. If retirement is currently scattered, introduce the narrowest server-owned declarative policy and make all projections consume it. Do not create four unrelated frontend deny lists.

Checkpoint A

Continue automatically only when:

all four exact identities are proven;

all creation bypasses are named;

the existing-runtime dependency graph is known;

the retirement owner can be implemented without touching live instances;

no unrelated dirty-worktree owner conflict exists.

If “Hearth” or “Open Hours” maps ambiguously to more than one shipped key, stop and ask rather than guessing.

5. Canonical retirement model

Use existing repository conventions, but the semantic result must be equivalent to:

recipe lifecycle: archived / creation_retired
existingInstanceEligible: true
newInstanceEligible: false
creatorVisible: false
catalogDiscoverable: false
migrationTargetEligible: false
cloneTargetEligible: false
defaultSelectable: false

The actual schema/key names must come from source. Do not invent flags when an established lifecycle field already exists.

One source of truth

The backend/source catalog owns retirement. Frontend catalogs must receive or derive the filtered public creation projection from that authority. Test-only fixtures may explicitly include retired recipes to prove denial, but production UI must not hardcode a separate list.

If mirrored registries exist, preserve exact mirror rules and add parity tests. Prefer the current shared/canonical authority rather than adding another copy.

Exact archived set

The source-owned set contains exactly the four verified recipe identities. Channel Hub, Reader and Showcase Wall remain new-instance eligible. Aesthetic-club/compiler internals, generic archetypes, pinned legacy and predefined entries are not silently added.

Reason metadata

If current lifecycle vocabulary supports it, record a bounded source reason such as:

retired_from_mvp_creation_2026_08_13

This is audit metadata, not user-facing copy. Do not store a speculative product explanation or claim the recipes are broken.

6. Required removal from forward-facing product surfaces

After retirement, the four recipes must be absent from every path that helps a user make a new Verse:

Verse Creator recipe cards/options;

archetype recipe lists and empty archetype sections;

featured/recommended/quick-start choices;

search and filtered recipe discovery;

onboarding recipe suggestions;

template/starter selection where selecting the starter would instantiate that recipe;

create-from-example/demo/clone/import surfaces;

admin/operator new Verse recipe selectors;

public recipe catalog responses intended for creation;

direct create URLs and stale bookmarked Creator routes;

any mobile/tablet/desktop duplicate catalog;

test/dev production-shaped Creator fixtures that are expected to mirror selectable production choices.

Do not remove them from:

existing Verse navigation/history;

existing Verse landing/runtime routes;

owner/member/public rendering;

existing instance management and content tools;

share/deep-link resolution;

support/admin inspection of existing instances;

historical audit/reporting views.

If an archetype has no remaining active recipes, hide or mark that archetype unavailable only in new creation. Do not delete or rename the archetype.

7. Server-authoritative creation denial

Every path that can create a recipe instance must enforce new-instance eligibility immediately before mutation. UI hiding is not proof.

Cover at minimum:

ordinary Verse Creator submission;

direct backend create endpoint;

recipe-instance creation service/RPC;

compiler invocation from user-supplied recipe identity;

retry/idempotent creation;

clone/duplicate/fork;

import/restore-as-new;

migration/upgrade where the retired recipe is the target;

admin/operator new-instance tooling;

archetype default resolution;

starter/template/blueprint compilation;

replay of a previously valid but now-retired creation request.

Denial semantics

Return a stable public-safe typed result using existing error conventions, semantically:

{
  "code": "recipe_creation_retired",
  "message": "This recipe is no longer available for new Verses."
}

Do not leak internal flags, stack traces, SQL, catalog bodies or existing instance counts. The denial performs zero Verse, recipe-instance, config, membership, default-binding or outbox write.

Do not silently substitute another recipe. A request for a retired exact recipe must fail explicitly.

Race and replay

Eligibility must be checked within the current canonical creation boundary close enough to the mutation that a stale client cannot race retirement. Existing idempotent replay of a creation completed before retirement may return its original existing result if that is the established safe replay semantic; it must not create a second instance.

8. Existing-instance compatibility lane

Retirement affects creation, never runtime eligibility of existing rows.

For each of the four exact recipes, prove with an existing-instance fixture or disposable database row:

exact identity still resolves;

owner/member/public access behavior is unchanged;

runtime projection/serialization still works;

content read/write paths remain available according to existing capabilities;

commands and setup surfaces still resolve where previously supported;

Resources and attachments remain accessible under their existing policy;

share/deep links still open the same Verse/surface;

existing profile/subaccount behavior remains intact;

no retirement banner or tombstone replaces the recipe;

no forced migration, conversion or Design Studio binding occurs;

no background self-heal rewrites the instance into another recipe.

If any current runtime shares the same catalog lookup used for creation, split new-instance eligibility from existing-instance resolution rather than filtering the recipe out of the resolver entirely.

9. Default binding and future policy interaction

The four retired recipes must never receive a future new-instance default Design Studio binding because they cannot be newly instantiated.

Existing instances retain any current binding/config/runtime state unchanged.

Do not unbind, suspend or seal anything.

Channel Hub, Reader and Showcase default-binding policies must remain exact and atomic.

Generic creation proof must show the three flagship recipes remain selectable/creatable and receive their established exact default bindings.

A retired-recipe create request must fail before any default-binding or Config Core initialization write.

10. Part A verification

Catalog and UI

production creation catalog contains the intended active set and none of the four retired recipes;

retired options are absent at all supported viewports and in search/filter/recommendation states;

empty archetype groups do not appear as dead UI;

stale direct Creator URL produces a friendly unavailable state and a route back to active choices;

keyboard/accessibility scans remain green.

Backend/adversarial

direct create for each retired identity: typed denial, zero write;

client-spoofed active, newInstanceEligible or alias: ignored;

wrong casing/alias/version cannot bypass exact retirement;

clone/import/migration/default/starter paths cannot bypass;

concurrent/replayed attempts create zero new retired instance;

existing exact instance continues to resolve and mutate normally;

generic non-recipe archetype behavior remains unchanged;

pinned legacy and predefined lanes remain unchanged;

flagship creation/default-binding tests remain green.

Build/isolation

production build still contains runtime code required by existing instances;

no dead-code cleanup removes retired recipe chunks needed after navigation;

no runtime import errors from catalog filtering;

no new migration unless source recon proves existing durable creation authority cannot enforce retirement. If a migration appears necessary, stop before authoring it and explain why a source policy is insufficient.

Expected verdict

NO_PRODUCTION_DATA_MIGRATION_REQUIRED and NO_EXISTING_INSTANCE_MUTATION_REQUIRED.

Part B — Recipe-era documentation archive

11. Locate and validate the archive destination

Find the established Rora Archives destination from the filesystem, repository documentation or Git remotes. Record:

absolute path;

whether it is inside the same Git worktree, a sibling Git repository, or a plain archive directory;

applicable AGENTS.md instructions;

existing folder taxonomy and naming conventions;

writeability and collision status;

whether archived content is expected to be committed separately.

Do not invent a new destination if multiple plausible “rora archive” locations exist. Stop and ask the owner if the destination is absent or ambiguous.

Do not use rm, git clean, reset, checkout, stash, history rewriting, broad globs or a filesystem-wide move.

12. Build a pre-move documentation inventory

Walk the active Rora repository documentation tree using rg --files and explicit metadata. Inventory candidate files/directories with:

current path;

type and size;

Git state: tracked, modified, untracked, ignored;

owning recipe/system;

document class;

date/phase;

whether superseded;

inbound references from source/tests/docs;

whether named by a binding certificationRef, release report or operator runbook;

proposed destination;

move/keep decision and reason;

SHA-256 before move.

Do not classify solely by filename. Read enough of every candidate to understand whether it is historical polish or active authority.

Candidate archive classes

Archive completed recipe-era material such as:

recipe recon packets whose recommendations are already implemented/superseded;

UI/UX redesign, reconstruction and realignment briefs;

owner polish Round 1/2/3/etc. execution briefs and reports;

responsive-parity and visual-correction reports tied to completed polish;

one-off recipe bug investigation/fix/closure reports from the polish era;

old profile-overlay or recipe-component design blueprints superseded by shipped truth;

standalone HTML design artifacts for completed recipe redesigns;

screenshot/evidence directories, viewport matrices, accessibility captures, CSV signatures and comparison artifacts tied to those completed phases;

obsolete handoff copies and duplicated pasted reports stored under docs;

documentation for the newly retired recipes that is purely historical build/polish evidence and not required to support their live runtime.

Keep active

Do not move these merely because they are Markdown:

AGENTS.md;

current Variant Layer context, blueprint and DECISIONS.md;

canonical architecture specifications used by current code;

current Config Core, Design Studio, binding lifecycle/operator and default-binding authorities/runbooks;

migration application/runbooks and production health documents;

exact frozen Shape Contract/source files;

current final flagship certification/activation handoffs still needed for live operation;

next-phase Command Panel V2, Creator V2, layout, main-app, Admin and final-certification work;

active security/privacy/accessibility policies;

files read directly by tests, builds, scripts or packaging unless the dependency is intentionally and safely updated;

docs/parking*.md, owner notes or unrelated worktree files unless they unambiguously meet the owner’s archive rule;

anything whose purpose cannot be determined confidently.

Compact-authority rule

For each completed flagship recipe, the active tree may retain one compact current authority/handoff document if needed by production operations, frozen binding lifecycle, migration application or upcoming layout work. Intermediate polish/rebuild evidence should move. Do not retain dozens of historical files solely because one final report links to them; repair the link or point it through the archive index.

Checkpoint B

Before moving, create a machine-readable and human-readable move plan. Continue automatically only when:

every candidate has a deterministic destination;

no destination collision exists;

active dependencies are identified;

no canonical/next-phase authority is accidentally selected;

all dirty/untracked files have explicit ownership;

the archive destination is verified.

13. Archive taxonomy

Follow existing Rora Archives conventions. If the archive has no finer established taxonomy, use a reversible structure equivalent to:

Rora Archives/
  recipe-era-2026/
    channel-hub/
      recon/
      design-and-polish/
      fixes-and-closures/
      evidence/
    reader/
      recon/
      design-and-polish/
      fixes-and-closures/
      evidence/
    showcase-wall/
      recon/
      design-and-polish/
      fixes-and-closures/
      evidence/
    retired-recipes/
      discovery-loop/
      collection-atlas/
      hearth/
      open-hours/
    cross-recipe/
      responsive-and-accessibility/
      profile-and-subaccount/
      shared-fixes/
    manifests/

Preserve meaningful relative grouping. Do not flatten hundreds of similarly named reports into one folder.

Use stable filenames. Resolve duplicate basenames by preserving source subpaths or adding a deterministic phase/date prefix—not (1), copy, final-final, or random suffixes.

14. Safe move procedure

Same Git worktree

Use git mv for tracked files/directories. Preserve unrelated dirty changes. Do not stage or commit broadly.

Sibling archive repository

For each tracked/untracked item:

copy bytes to the verified archive destination;

verify file count, byte size and SHA-256;

only after verification, remove the source through a recoverable Git-aware operation;

record source repository/HEAD/path and destination repository/path;

do not commit or push either repository unless separately authorized.

Never delete the source first. Never overwrite an existing destination with different bytes. Identical duplicates may be deduplicated only when the manifest records both original paths and the shared digest.

Directories and evidence

Move an evidence directory as one unit when its index/report and artifacts form one proof set. Verify:

pre/post file counts;

total byte counts;

per-file or manifest hash coverage;

no symlink escapes;

no production secrets, .env, database dumps, credentials or signed URLs are being transferred.

If historical evidence contains secrets or live private data, stop and report it; do not casually copy it into another repository.

15. Archive manifests and discoverability

Create one durable archive manifest in Rora Archives and one compact pointer/index in active Rora docs.

Archive manifest fields

For every moved item record:

original repository and baseline HEAD;

original path;

archive path;

recipe/system;

category;

date/phase if known;

SHA-256;

byte size;

Git status at move time;

reason archived;

known replacement/current authority;

inbound references repaired or intentionally historical.

Prefer JSON or CSV for machine use plus a concise Markdown index for humans.

Active pointer

Leave one small document, following current docs naming conventions, that explains:

recipe-era implementation/polish history moved to Rora Archives;

archive root and manifest location;

the three active flagship recipes;

the four creation-retired recipes;

where current Variant Layer/Design Studio/next-phase authority remains.

This pointer replaces scattered historical breadcrumbs; do not leave a stub at every old path unless a runtime/test/immutable audit reference truly requires it.

Certification references

Search for final binding certificationRef strings and operational docs pointing to moved paths. Production metadata is immutable under this brief. Preserve traceability by mapping the exact old path to the new archive path in the manifest. Do not edit sealed binding JSONB or historical audit rows.

16. Reference and link repair

After moves:

update active Markdown links to archive locations when the archive is link-addressable under repository conventions;

update active indexes and “read next” chains;

update source/test fixture paths only when the artifact genuinely remains required and the new location is a supported input;

remove references to superseded briefs from current onboarding/context packets when a current authority replaces them;

preserve historical content bytes; do not rewrite old reports just to make them sound current;

run a docs link/reference scan for missing local targets;

use rg to prove no active path references a moved nonexistent location without a manifest mapping;

prove builds/tests do not depend on archived evidence.

Do not turn Rora Archives into a runtime/build dependency. Product code must not import from it.

17. Part B verification

Prove:

every planned item exists at its archive destination;

every source item selected for move is absent from the active tree only after byte/hash verification;

file counts and hashes reconcile;

no file was lost, truncated or overwritten;

active docs now contain no orphaned recipe-polish/evidence directories outside explicit keep decisions;

canonical architecture, decisions, migrations, current flagship operations and next-phase briefs remain active;

no broken local links in the active documentation set, except explicitly catalogued immutable historical references;

no source/test/build/package import broke;

git diff --check passes in each touched repository;

no secrets/private production data were introduced into archives;

no commit/push/deploy occurred.

The final report must include the counts:

candidates inspected
files kept active
files moved
directories moved
total archived bytes
links repaired
historical references mapped
collisions/deduplications
uncertain files left untouched

Combined certification

18. Two-part execution order

Run continuously in this order.

Internal Part 1 — Recipe retirement

recon exact identities and the full creation/runtime graph;

implement canonical source-owned creation retirement;

filter every forward-facing catalog/Creator path;

enforce server-authoritative denial across direct/bypass paths;

prove existing-instance compatibility;

prove flagship creation/default-binding and legacy/predefined isolation;

write Checkpoint A results.

Do not start document movement until Part 1 tests are green. The documentation archive must describe the actual final retirement implementation, not a plan that later changed.

Internal Part 2 — Documentation archive

verify Rora Archives destination and instructions;

inventory/classify all active docs/evidence candidates;

write pre-move plan and Checkpoint B;

perform verified moves;

create manifests and active pointer;

repair references;

run combined regression/build/docs checks;

produce the final report.

19. Required combined regression floor

Discover exact current commands from source. At minimum run:

recipe catalog/taxonomy/compiler/Creator contracts;

recipe-instance creation/idempotency/atomic creation proofs;

default-binding policy and creation proofs for Channel Hub, Reader and Showcase;

a retired-recipe denial matrix for all four identities and all bypasses;

existing runtime contracts for Discovery Loop, Collection Atlas, Hearth and Open Hours;

Resource, membership, command and share/deep-link contracts used by those recipes;

pinned legacy and predefined isolation tests;

frontend Creator browser tests at 1440, 1024, 768, 390, 320 and 200% zoom;

stale direct-link and typed-unavailable UX;

production build, lint, backend syntax and scoped/full git diff --check;

docs link/reference checker and archive hash reconciliation;

production bundle check proving existing retired-recipe runtime modules remain available while their Creator/catalog entries are absent.

If current coverage for an existing retired recipe is weak, add characterization tests before changing the catalog. Do not assume “code still exists” proves runtime safety.

20. Security and adversarial matrix

Scenario

Required result

ordinary user selects retired recipe

option absent

stale client submits retired exact key

typed denial, zero write

attacker spoofs recipe lifecycle flags

ignored; server source truth wins

alias/case/version manipulation

cannot bypass exact retirement

direct RPC/service call

denied before mutation

clone/import/migrate into retired recipe

denied before mutation

archived recipe used as archetype default

fails closed; no silent replacement

existing retired-recipe Verse opens

works normally

existing owner edits content

existing authority works normally

existing share/deep link

resolves normally

recipe retirement accidentally hides runtime resolver

test fails; implementation is non-green

archived docs contain credentials/private data

stop before transfer

archive destination collision

do not overwrite; resolve explicitly

broad glob selects active architecture

classification gate refuses move

archive move fails mid-batch

preserve verified results, stop, report exact partial state; never delete unverified source

21. Files and systems forbidden from broad modification

Unless a bounded hunk is proven necessary for retirement projection or link repair, do not alter:

Config Core persistence/history/outbox/rollback;

frozen Channel Hub, Reader or Showcase Shape Contracts/hashes;

Design Studio binding lifecycle or operator;

existing recipe runtime/business logic;

recipe database schemas/data;

Resource Core storage/visibility/moderation;

permissions/role vocabulary;

predefined Verse behavior;

pinned-legacy compatibility;

Command Panel V2 or Creator V2 future architecture beyond removing retired options from current creation;

unrelated owner notes/parking files;

Git history, branches, tags or remotes.

Do not opportunistically refactor retired recipes. Their runtime is preservation-only in this execution.

22. Final report

Create one report containing:

combined verdict;

baseline branch/HEAD and dirty-worktree ownership for both Rora and Rora Archives;

exact verified four-recipe identity table;

pre-edit creation/runtime graph;

canonical retirement authority and all consumers;

UI/API/compiler/clone/import/migration/default-binding disposition;

existing-instance compatibility evidence per recipe;

flagship/legacy/predefined regression results;

migration verdict and explicit no-production-row-mutation proof;

archive destination topology;

complete keep/move classification summary;

manifest/index paths;

counts and byte/hash reconciliation;

broken-link/reference results;

files changed in each repository;

tests and exact counts;

fixed / partially fixed / deferred / residual-risk / audit-mismatch classification;

no-delete/no-commit/no-push/no-deploy/no-live-data-mutation statement;

post-execution active roadmap.

Use one of these exact verdicts:

GREEN / RETIRED_RECIPE_AND_DOC_ARCHIVE_COMPLETE

PART_A_GREEN / DOCUMENT_ARCHIVE_BLOCKED

NON_GREEN / EXISTING_RUNTIME_REGRESSION

NON_GREEN / CREATION_BYPASS_REMAINS

another precise non-green blocker if necessary.

Do not call it GREEN merely because the four Creator cards disappeared.

23. Definition of done

Part A

exact identities for Discover, Collector, Hearth and Open Hours are proven;

one canonical source-owned creation-retirement policy covers exactly those four;

all four are absent from every new-creation/discovery surface;

every authoritative direct creation/bypass path refuses them with zero write;

clone/import/migration/default/starter paths cannot instantiate them;

existing instances of all four continue functioning unchanged;

no existing row, binding, config, content or status changed;

Channel Hub, Reader and Showcase creation/default binding remain green;

pinned legacy, predefined and generic archetype behavior remain unchanged;

no runtime source was deleted.

Part B

verified Rora Archives destination is used;

every candidate was read/classified before movement;

completed recipe polish/rebuild/fix/evidence clutter is moved;

active architecture, operations and next-phase docs remain;

archive manifest maps every original path to destination and hash;

active pointer/index exists;

file/byte/hash reconciliation passes;

no document/evidence was lost or overwritten;

active references are repaired or explicitly mapped;

build/tests do not depend on Rora Archives;

no secrets/private production data moved;

no commit, push or deploy occurred.

24. What remains afterward

Once this execution is GREEN, the active recipe-development era is closed. The active product set is:

Channel Hub — communities and communication;

Reader — publishing and long-form work;

Showcase Wall — visual work and portfolios.

The next roadmap becomes platform-level work:

two additional layout arrangements for each flagship recipe;

Command Panel V2;

Verse Creator V2;

main Rora reconciliation with the Self-Verse/Variant Layer;

Admin Panel alignment;

final MVP certification, deployment hardening and user release.

The four retired recipes remain recoverable showpieces and supported existing experiences. Re-enabling one later is a separate explicit product decision requiring source eligibility review and current runtime certification—not reconstruction from deleted code.

25. Final stop statement template

RORA RETIRED-RECIPE AND DOCUMENT ARCHIVE [VERDICT]. The exact recipes [identities] are creation-retired through [canonical authority]: they are absent from all new-Verse surfaces and every authoritative creation path rejects them with zero write, while all existing instances remain unchanged and functional. [file count] historical recipe-era files and [directory count] evidence directories totaling [bytes] were moved to [archive root], with original paths and SHA-256 digests recorded in [manifest]. No recipe/runtime source or production row was deleted, no existing Verse was archived, and no commit/push/deploy/live-data mutation occurred. The active MVP recipe set is Channel Hub, Reader and Showcase Wall; the next phase is [next platform phase].