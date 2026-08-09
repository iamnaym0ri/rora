Rora Variant Layer — Showcase Gallery Logical Alignment & Authority Closure

Execution type: implementation + certificationExecutor: Claude Code Opus 5Execution posture: one continuous run with three internal passes/checkpointsContext posture: fresh-chat safe; repository truth must be reconstructed before editingTarget recipe: current gallery_showcase.showcase_wall implementation — verify exact coordinates before relying on themPrimary predecessor: latest report titled “Showcase Gallery / Showcase Wall deep recon and Design Studio readiness” plus its showcase-deep-recon-evidence/Goal: close the material authority, privacy, persistence, read-model, identity, sharing, and product-truth defects found by recon so the owner can begin the final Showcase UI/UX polish with a logically trustworthy recipeNot this execution: final visual polish, final mutable-value ledger, Showcase Shape Contract freeze, Design Studio registration/binding, alternate layouts, Command Panel V2, Creator V2, deployment, commit, push, or live migration application

0. Outcome

Take Showcase from the current recon verdict:

RED — material authority, privacy, and data-integrity failures make polish premature

to:

LOGICAL GREEN — Showcase has one truthful recipe-specific publication/read boundary, protected Work media, explicit publication authority, safe Featured semantics, coherent Series semantics, canonical artist/wall identity, truthful sharing/setup behavior, and adversarial/concurrency proof. UI/UX polish and Design Studio integration may proceed separately.

This is not a redesign. Preserve the gallery-spine composition and every already-good capability identified by recon.

The owner intends Showcase to be the third and final deeply completed MVP recipe alongside Channel Hub and Reader. Do not expand it into a social network or collection platform while closing it.

1. Mandatory product decisions — treat these as owner direction

The recon intentionally stopped on several owner decisions. They are resolved for this execution as follows.

1.1 Publication and management authority

Showcase is a curated visual gallery, not an open community posting wall.

The Verse owner may publish and manage Works.

An actor may additionally publish/manage only when an existing server-owned delegation/capability system explicitly grants Showcase curation/management authority.

Ordinary active membership alone never grants publication, edit, feature, or curation power.

Never derive mutation authority from a browser role label, canManageResources, a client boolean, or the author name.

Do not create a parallel role system.

If no existing delegation primitive can express exact Showcase management safely, ship owner-only mutation authority for this MVP and record delegated-curator support as a future Command/role decision. Do not weaken the boundary to approximate delegation.

An authorized Showcase manager may manage any Work in that Showcase Verse; the generic author-only RPC must no longer define recipe-management truth.

1.2 Featured semantics

Featured means zero or one lead Work per Showcase Verse.

Zero featured Works is valid.

Featuring Work B atomically replaces Work A as the lead.

Unfeaturing the current lead produces zero featured Works.

Concurrent feature attempts must leave a valid singleton result.

Feature/unfeature must never alter Work visibility unless the request explicitly and separately changes visibility through an authorized Work edit.

The client must not determine the invariant by sorting multiple booleans.

1.3 Work visibility and media

Keep all three existing Work visibility modes:

public

members

private / owner-only according to current canonical vocabulary

The main Work image must therefore move under sanctioned Resource/media authority.

New canonical Work media must not persist a permanent public/signed URL.

Reuse Resource Core and existing same-Verse Resource lifecycle/access infrastructure.

Prefer the already-existing canonical coverResourceId/Resource-ID semantics if repo truth supports them rather than inventing another descriptor vocabulary.

Public Works may resolve public-safe renditions through Resource Core.

Members/private Works must resolve only through permission-gated access.

Moderation, archive/removal, replacement, cleanup and retry semantics remain Resource-owned.

Historical URL-backed media must be compatibility-only and receive an explicit safe migration/backfill posture (§8).

1.4 Series / Sets

Do not build a new Set table or collection subsystem.

For MVP, the actual feature is a Series facet:

series is a bounded Work field;

equal canonical Series values group Works;

no independent Set entity, Set permissions, empty Set, Set ownership, Set archive, or Set ordering exists.

Make backend/contract truth consistently call this a Series facet. Product-facing false claims such as “Sets are rooms/boards” must be retired or corrected where necessary for truth. Full stylistic/copy polish may wait for the owner polish pass.

1.5 Artist identity

The Showcase artist/studio identity is the Verse owner’s Verse-scoped identity/subaccount projection, not whichever member authored the first or Featured Work.

Reuse the platform’s canonical subaccount/membership identity authority.

Do not read private global account fields.

Individual Work attribution may still identify the actual Work author where appropriate.

The Wall/About artist identity remains anchored to the owner/studio.

Do not invent a deep new profile system in this pass.

1.6 Wall identity / statement

There must be one canonical durable source for the wall title/statement.

Reuse the existing canonical Verse/recipe identity/config authority already present in the repo if it can represent this safely.

Do not create a second Showcase identity table merely to close this pass.

The old apparent builder_config.showcase/legacy design writer must not remain an active competing authority if the renderer does not consume it.

Preserve historical data where compatibility requires it, but retire misleading write reachability.

Presentation styling belongs to future Design Studio; identity/content does not.

The executor must document the exact selected existing owner before editing and prove there is only one reachable writer afterward.

1.7 Sharing / public gallery

Keep real public Showcase sharing as an MVP capability.

Public Wall/Work links must be genuinely readable without manufacturing an active Verse subaccount merely to view public content.

Public projection includes public-safe Wall identity, artist identity, public Works and public-safe Resource renditions only.

Members/private Works and Materials must never leak through public projection or guessed IDs.

Member/private Work links may remain authorization-gated; a share action never grants access.

Reload/back/deep-link behavior must preserve the intended public Work target.

Sharing must produce a stable canonical route/intent, not a transient local focusPostId that disappears on reload.

Do not add comments, likes, follows, recommendations, or other social features.

1.8 Setup truth

Setup tasks must measure actual state or a precisely defined successful action.

Data-backed tasks remain data-backed.

“Add wall statement” completes only when the canonical wall statement exists according to the chosen identity authority.

“Share the wall” may complete when the application successfully produces/copies/displays a valid share link; it must not complete merely because an unrelated acknowledgement endpoint was called.

Setup writes remain server-owner-gated and idempotent.

2. Recon findings this execution must close

Treat the predecessor report as the issue ledger, then revalidate current source before touching code.

Blockers

SW-R01 — Feature/unfeature omits visibility and generic update defaults the Work to public.

SW-R02 — Active membership alone can reach Work create/Featured mutation.

SW-R06 — main Work media uses permanent public rora-media URLs regardless of Work visibility.

High logical/authority/data findings in scope

SW-R03 — Showcase metadata not required; generic posts can contaminate the Wall and metadata can be erased.

SW-R04 — edit target lacks a sufficient exact target-Verse/recipe fence.

SW-R05 — frontend management affordance and backend author-only truth disagree.

SW-R07 — upload happens before durable validation/write with no adequate cleanup/idempotent lifecycle.

Featured singleton/concurrency defect.

Sets/Series product-contract overclaim.

visitor/share claims do not match authenticated runtime reality.

artist/About derives from Work author instead of owner identity.

stale legacy wall/design writer/copy path.

generic heavy social-feed read path is side-effectful, capped at 48, no-store, incomplete for Showcase counts/facets.

original-media delivery lacks sanctioned renditions and intrinsic sizing metadata.

setup tasks inherit false Work/Feature/Statement/Share truth.

old certification lacked real owner/member/manager/anonymous/foreign/stale/concurrency authority proof.

Explicitly not required for logical GREEN in this pass

The predecessor also found visual/a11y/responsive defects. Do not turn this execution into the polish pass.

Unless a UI change is necessary to make new authority/product semantics truthful, defer:

whitespace/composition tuning;

microtype;

final 320px visual corrections;

visual tablet navigation refinement;

comprehensive form/dialog/tab visual redesign;

final focus-animation polish;

final color/contrast styling;

final mutable controls/presets.

Record them for the next pass without fixing unrelated presentation.

3. Mandatory source/recon before edits

This is an implementation run, but do not start by coding.

Read completely:

AGENTS.md;

current Variant Layer context/blueprint/decisions;

latest Showcase deep recon report and its evidence;

all historical Showcase reports needed to understand compatibility promises;

Showcase catalog/compiler/metadata/backend/frontend/Command/setup sources;

generic post/feed writers/readers currently used by Showcase;

Resource Core model/service/routes/storage/access/moderation/cleanup APIs;

the Channel Hub profile Resource lifecycle only as an architectural reuse reference where staged/bound media is relevant;

Reader Resource/file publication patterns only where they expose a reusable Resource Core primitive;

Verse membership/subaccount/role/capability authorities;

Config Core mutation registry and the current wall/Verse identity authority;

current public Verse/read/share routing;

migrations, RLS, grants, post RPCs and tests that can affect the changes;

current production binding registry only to prove Showcase remains unbound; do not register it.

3.1 Pre-edit integration map

Before editing, write a short map into execution notes/report describing:

Concern

Current owner

Post-closure owner

Reuse/extend/new

Migration?

Required rows: Work read, Work create/edit, Featured, main image, attachments/Materials, visibility, Series, owner identity, wall statement, share/public projection, setup, audit/invalidation.

If a planned change would duplicate an existing canonical owner, stop and redesign the implementation to reuse the owner.

4. Internal Pass 1 — canonical Showcase authority and read model

4.1 Create one recipe-specific server boundary

Showcase must stop using the generic post mutation path as its authority definition.

Implement or narrowly extend a canonical Showcase service/router/model boundary that reuses the underlying post storage but owns Showcase rules.

Every mutation must rederive on the server:

authenticated actor;

exact Verse;

active eligible gallery_showcase.showcase_wall recipe instance;

active membership when required;

owner/delegated Showcase-management authority;

target Work existence;

target Work belongs to this exact Verse;

target row is a valid Showcase Work;

requested visibility and metadata shape;

Resource identities/visibility/moderation where referenced.

No body-provided role, Verse authority, recipe identity, author identity, Resource visibility, or capability grants permission.

4.2 Require recipe identity for Work rows

Define the smallest exact canonical predicate that means “this post is a Showcase Work.”

New Showcase Work creation must require valid Showcase metadata.

The recipe-specific list/detail path returns only rows satisfying it.

Generic Verse posts in the same Verse must not fall back into gallery cards.

Generic post updates must not be able to erase the recipe identity/metadata of a Showcase Work through an overlapping reachable path.

Preserve unknown unrelated metadata only when safe and architecture requires it; never preserve authority-bearing unknown keys.

Retire or gate overlapping generic writer routes for Showcase Works so there is one reachable canonical mutation owner.

4.3 Canonical Work manager semantics

Centralize the server decision.

The frontend receives a server projection/capability such as “may manage this Showcase”/“available actions”; it does not infer mutation rights from Resource management, role label or authorship.

Rules:

owner: manage;

explicitly delegated canonical Showcase manager: manage if such an existing delegation primitive exists;

ordinary member: read according to visibility, no management;

public/anonymous: public read only;

inactive/removed/foreign: fail closed according to current privacy policy.

If the repository lacks an exact safe delegated-management primitive, owner-only is the accepted MVP fallback.

4.4 Dedicated Showcase read projection

Remove Showcase runtime dependence on the personalized social feed as its canonical Work list.

The read model must:

query exact Verse + valid Showcase Work predicate;

enforce visibility for the viewer;

have no impression writes, feed feature backfills, recommendation/taste/social side effects;

provide deterministic pagination/cursor behavior;

support more than 48 Works without silently corrupting counts/facets/Featured selection;

return accurate or explicitly scoped Work count, Series facets and Featured identity;

batch author/subaccount projection rather than N+1;

batch Resource identities needed for display rather than N+1;

use bounded page sizes and stable ordering;

return private/no-store/public cache semantics appropriate to viewer scope.

Do not build a new works table merely because the generic feed is wrong. Reuse rora_posts if it remains the canonical durable content owner.

4.5 Durable Work navigation

Make Work detail selection addressable/reloadable using existing routing conventions.

Direct public Work link must survive reload.

Back returns to the correct Showcase context.

Private/member link revalidates viewer access.

Unknown/foreign/hidden Work does not leak existence or content beyond current error-policy vocabulary.

Do not create a whole new router subsystem if existing Verse route intents can encode this canonically.

Checkpoint A

Before Pass 2, prove:

ordinary membership cannot create/edit/feature;

target Verse/recipe is exact;

generic posts do not appear;

generic writer bypass is closed;

dedicated Showcase GET has no write side effects;



48 fixture/proof does not corrupt counts/facets/Featured;

public/private read projections behave distinctly;

direct Work target survives reload.

If any of these require a product decision contrary to §1, stop and report rather than inventing a new product model.

5. Internal Pass 2 — Resource-owned Work media, Featured integrity, identity, sharing

5.1 Canonical main Work media

Move new main Work images under Resource Core.

Use the narrowest existing sanctioned pattern. Prefer canonical Resource IDs already supported by Showcase metadata, especially coverResourceId, if executable truth confirms it fits.

Requirements:

upload/intake requires authorized Showcase publisher;

image MIME/size rules come from Resource Core;

Resource is Verse-scoped;

durable Work state stores stable Resource identity, not URL/path/bucket/key/token;

Work visibility determines or is compatible with Resource delivery posture;

public: public-safe rendition allowed;

members/private: authenticated/authorized rendition only;

moderation/removal makes media unavailable without leaking reason;

replace/remove has deterministic Resource lifecycle semantics;

failed Work save does not leak or duplicate bytes indefinitely;

retry does not create duplicate media for the same accepted attempt;

one Resource referenced by another valid object is not incorrectly destroyed.

Reuse existing staged/bound/discard/cleanup semantics if available. Do not implement a second Resource Core inside Showcase.

5.2 Historical main-media compatibility and backfill

Current historical Showcase Works may contain public URL-backed main media.

Implement an explicit transition posture:

canonical new writes never create that form;

public legacy Works may remain readable through bounded compatibility while migration is pending if current URL policy declares them safe;

members/private legacy Works must fail closed rather than return a known public-media URL until converted;

provide a resumable, idempotent, auditable backfill/migration path if conversion requires fetching/moving existing bytes;

never silently change private/member Work visibility to avoid migration;

never delete the old object before the new Resource and Work reference are durably accepted;

rollback must preserve recoverability.

If moving existing bytes requires network/storage operations that are unsafe for automated migration, author a separate operator/backfill script with dry-run and explicit apply; do not run it against production in this execution.

5.3 Featured singleton

Implement Featured through the canonical Showcase mutation authority.

The authoritative operation must atomically enforce zero-or-one per Verse.

Prefer a database transaction/RPC/constraint strategy consistent with repo conventions rather than application-side “unset then set” races.

Prove:

feature first Work;

feature second replaces first;

unfeature current -> zero;

unfeature non-current is safe/idempotent as appropriate;

visibility is byte/value preserved;

same-request replay is safe;

two concurrent feature attempts never leave two featured rows;

foreign/hidden/non-Showcase Work rejects;

failed audit/transaction produces no partial feature state.

5.4 Mutation revision/idempotency posture

The recon found no meaningful duplicate/stale protection.

Use existing repository mutation conventions where possible. The exact solution need not copy Config Core, but must provide integrity proportional to Work mutation:

duplicate submission cannot create duplicate Works/bytes;

lost-response retry has deterministic outcome;

edit must not silently overwrite a newer edit if the repository has a canonical revision/CAS primitive available;

idempotency identity is scoped to actor + Verse + operation target;

idempotency never grants authority;

all coupled database mutations/audit effects are atomic.

If introducing a revision coordinate is necessary, keep it narrow and migration-backed. Do not create a generic new platform concurrency system in this recipe pass.

5.5 Canonical owner/artist identity

Change Wall/About artist derivation to the Verse owner's safe Verse-scoped identity projection.

Do not depend on first/Featured Work author.

Do not expose email/auth/global-account secrets.

Batch/reuse existing membership/subaccount reads.

A missing PFP/name/bio uses safe recipe fallbacks.

Individual Work attribution remains the actual author projection where shown.

Do not build member profile browsing in this pass.

5.6 Canonical wall identity/statement

Resolve the current renderer and writer graph, then choose one existing canonical authority.

Requirements:

one reachable writer after closure;

owner-only or existing canonical config authority;

input bounded and plain-text/sanitized according to existing rules;

setup reads the same canonical value;

renderer reads the same canonical value;

public projection includes only safe wall identity fields;

stale builder_config.showcase or generic design writer cannot mutate a second value that the renderer ignores;

preserve dormant historical data rather than destructively rewriting it when not necessary.

Do not implement Design Studio styling here.

5.7 Public Wall and share semantics

Implement a real safe public read boundary for public Showcase content.

Public viewer may receive:

safe Verse/Wall label and statement;

safe owner/artist display projection;

public Showcase Works;

public-safe Series facets/counts;

public-safe Resource renditions for public Works;

public Studio Material metadata only if Resource Core visibility itself says public and the recipe intends to expose it.

Public viewer may never receive:

members/private Works;

private/member Resource URLs or descriptors that reveal storage internals;

moderation reasons;

membership/private profile data;

write/manage capabilities;

hidden Resource existence.

Share Wall should copy/return the canonical public wall link. Share Work should create a stable link to a public Work. For members/private Works, sharing may copy an authorization-gated link but the recipient must independently qualify; no share token grants access in this pass.

5.8 Series truth

Keep storage as the existing bounded series field/facet.

Normalize consistently enough to avoid accidental duplicate facets where current data rules permit.

No Set CRUD/entity.

Correct backend capability/manifests/contracts that falsely imply boards/rooms/independent Sets.

Frontend may receive the minimal wording correction needed to stop promising nonexistent Set lifecycle. Leave visual redesign for polish.

5.9 Setup truth

Rewire completion to canonical post-closure state.

Verify all seven tasks. Data-derived tasks must use the dedicated Showcase read/identity/Featured truth, not the old generic feed behavior.

For share completion, acknowledgement is accepted only after a successful canonical link-generation/copy/display event and must not imply the URL was visited.

Checkpoint B

Pass 2 is complete only when disposable/fixture proof shows:

no new Work main image persists a public/signed URL;

members/private media fails closed to unauthorized viewers;

canonical Resource replacement/removal/retry is safe;

Featured is atomic singleton and visibility-preserving;

owner/artist identity cannot be hijacked by a member-authored Work;

wall statement has one owner;

public Wall/Work share is actually publicly readable for public content;

private/member content does not leak;

Series claims match actual facet semantics;

setup tasks reflect canonical state.

6. Internal Pass 3 — truthful frontend integration and certification

This is not the final Showcase polish. Touch frontend only as necessary to consume the new logical truth safely.

6.1 Replace obsolete frontend assumptions

Update the Showcase runtime so it:

consumes the recipe-specific read model;

uses server-issued management capabilities/actions;

never infers Work authority from Resource-management booleans;

renders canonical Resource media/renditions;

does not retain/use raw legacy URL for protected Work media;

handles pagination/load-more or equivalent complete-list behavior truthfully;

uses canonical Featured identity instead of selecting arbitrarily among booleans;

resolves artist identity from owner projection;

uses durable Work navigation/deep links;

displays public/member/private states based on server truth;

handles unavailable/removed/moderated main media calmly;

preserves the existing good gallery composition.

6.2 Failure/draft behavior

Without redesigning Composer, certify:

failed upload preserves the draft;

failed create preserves draft + staged media identity safely;

retry reuses the same accepted upload/idempotency coordinate;

stale edit does not silently overwrite;

rejected authority does not erase local input;

partial resource failure does not claim the Work was saved;

duplicate click does not duplicate Work or media;

private media never flashes a public legacy image during failure/fallback.

6.3 Public mode

Public Wall/Work presentation must be read-only.

no owner/editor actions rendered from optimistic client role;

no Command requirement for viewing;

no forced subaccount creation merely to view public content;

auth-only/private content fails closed;

sign-in/member prompts, if existing architecture supplies them, must not expose existence of private targets.

6.4 Minimal truth/copy cleanup

Correct only copy that would otherwise lie after this closure:

Sets/Series lifecycle claims;

public/share claims;

wall statement editor claims;

palette/design claim pointing at a dead legacy editor;

artist/profile claim if it still says a different source of truth.

Do not spend this pass on typography, spacing, layout art direction, theme polish or new visual systems.

7. Migration / SQL / backfill policy

The predecessor recon predicted a migration is likely. That is acceptable in this implementation.

Authorized

author new migration SQL required for atomic Showcase mutation authority, revision/idempotency coordinate, constraints, or safe relational support;

author indexes only when actual query plans show they are needed;

author an explicit resumable media backfill/operator script if legacy media must move into Resource Core;

prove migrations against disposable PostgreSQL/storage fixtures;

apply migration more than once in disposable proof when idempotence is expected;

document production application order and rollback.

Not authorized

apply migration to production/shared Supabase;

mutate live Works/media;

download/re-upload user media from production;

bind/register Showcase;

commit/push/deploy.

Migration discipline

Do not add a table just because a typed service is new. Reuse rora_posts, verse_resources, existing audits/events and existing subaccount/config owners where possible.

If a new database function is sufficient, prefer that over a duplicate durable model.

8. Main-media migration acceptance

This deserves explicit evidence because it is the largest privacy correction.

The report must state exactly:

current legacy media shape(s);

new canonical media shape;

how new uploads enter Resource Core;

how resource visibility aligns with Work visibility;

how a protected rendition is resolved;

how moderation/removal behaves;

how replacement/removal behaves;

how staged/failed uploads are cleaned or retained safely;

how retry avoids duplicate bytes;

how historical public Work images remain compatible;

how historical Members/Private Works fail closed before backfill;

exact dry-run/backfill procedure;

rollback procedure;

whether old public objects can eventually be deleted and under what independently verified condition.

No statement such as “wrapped URL in a descriptor” counts as Resource ownership.

9. Required authority/adversarial matrix

Run server-level tests, not just mocked browser assertions.

At minimum cover:

Scenario

Required result

unauthenticated create/edit/feature

deny

ordinary active member create/edit/feature

deny

owner create/edit/feature

allow

explicitly delegated manager

allow only if a real canonical delegation exists

spoofed browser role/capability

ignore/deny

foreign Verse Work ID

deny without leak

generic non-Showcase post in Showcase Verse

absent from Showcase read; cannot mutate through Showcase boundary

Showcase Work via generic overlapping writer

blocked/gated from recipe-destroying mutation

foreign Verse Resource ID

deny

guessed same-Verse Resource not valid for actor/work

deny according to Resource authority

removed/moderated Resource

fail closed

private Work as anonymous

absent/denied without media leak

member Work as anonymous

absent/denied without media leak

public Work as anonymous

safe projection only

feature private/member Work

visibility unchanged

two concurrent feature attempts

exactly zero-or-one final lead; never two

stale edit

no silent overwrite

identical save retry

one durable result

same idempotency key/different payload

reject

upload succeeds/work save fails

no duplicate Work; safe staged/cleanup posture

failed transaction/audit

no partial Work/feature/resource mutation

public share reload

resolves same public target

private share reload unauthorized

no content/media leak

Tests must assert database/storage effects where applicable, not merely HTTP status.

10. Required query/performance proof

The dedicated read path is a correctness fix as much as performance work.

Prove:

Wall GET performs no writes;

pagination returns all eligible Works across pages without duplicate/missing rows under stable ordering;

counts/facets are not silently capped to the first 48;

Featured lookup is deterministic and bounded;

author/owner identity is batched;

Work Resource media is batched/resolved without per-card database N+1;

file/material access URLs are still generated only on actual access where appropriate;

original full-size images are not blindly loaded for every card when Resource Core exposes sanctioned renditions;

query plans use suitable indexes for Verse + Showcase predicate + ordering/visibility patterns;

public and authenticated projection do not share unsafe cache state.

Do not add speculative indexes without EXPLAIN evidence.

11. Regression floor

Run all existing relevant suites plus new closure coverage.

Required families:

Showcase metadata;

backend wiring;

catalog/compiler;

Work adapter;

Command provider;

Resource packs;

Resource Core contracts;

private storage;

Resource moderation;

membership/subaccount/role authority touched by closure;

Config Core identity writer tests if touched;

generic post/feed regression tests affected by bypass retirement;

frontend Showcase contracts;

existing Phase 5/6 browser suites;

new Showcase authority/service/HTTP suite;

new Featured concurrency proof;

new media Resource lifecycle proof;

new public/private projection/share proof;

dedicated read-model pagination/count/query proof;

production build;

scoped lint/syntax/diff check.

Do not rewrite historical tests merely to align them with new behavior unless the old assertion explicitly encoded a superseded product rule from §1. When changing such an assertion, document the exact rule transition in the report and add stronger replacement coverage.

The final polish/a11y suite may still legitimately remain YELLOW after this run. Logical/security/data suites may not.

12. Preserve these already-good Showcase properties

Do not accidentally destroy the parts recon found sound:

exact gallery_showcase.showcase_wall catalog/compiler branch;

dedicated full-bleed showcaseWall renderer;

gallery-spine visual identity;

bounded metadata.showcase field normalization/projection where still appropriate;

progressive disclosure in Composer;

metadata-only edit preserving media when media is not changed;

Studio Materials fully owned by Resource Core;

same-Verse Resource validation;

fresh access generation on file open rather than per-card URL minting;

Resource Core moderation/removal/privacy semantics;

exactly seven bounded Showcase Command actions unless a false action is explicitly retired by this brief;

setup endpoint owner gate/task-key validation/idempotency/audit;

recipe-specific official starter pack as opt-in Resource Core content;

scoped .sw styling;

Wall/Works/Detail/Materials composition as the baseline for the later owner polish.

Do not import Channel Hub social/profile features or Reader publishing/discussion machinery.

13. Explicitly deferred to the owner's polish pass

After this logical closure the owner intends to inspect and polish Showcase personally.

Leave these for that pass unless a logical change makes a tiny correction unavoidable:

major desktop composition changes;

spacing/whitespace/proportion changes;

typography hierarchy;

sidebar visual redesign;

responsive art direction;

final 320 layout;

final accessibility remediation beyond controls touched here;

animations/transitions;

artist card visual redesign;

Work frame/art treatment;

Studio Material styling;

onboarding styling;

final mobile/tablet presentation;

all mutable-value decisions;

all preset themes.

Do not write or freeze a Showcase Shape Contract while these remain owner-unreviewed.

14. Design Studio isolation

Showcase must remain unregistered/unbound throughout this run.

Do not:

add a production Shape Contract;

add control catalog entries;

add preview renderer entries;

add preset families;

add production registry entry;

add default binding policy;

stamp a real Showcase recipe instance;

reuse the stale legacy design config as though it were Design Studio state.

It is acceptable for the closure report to update the readiness handoff describing the new logical truth the future contract must respect.

The expected future Design Studio work should remain implementable with existing global architecture. If this logical closure unexpectedly requires a new global control/preview/Config Core capability, report that as a blocker rather than smuggling it into this pass.

15. Worktree and parallel-safety rules

The worktree may already contain owner work.

inspect status/diff before editing;

classify pre-existing dirty files;

preserve unrelated changes;

no reset, clean, stash, checkout/revert of owner work;

no broad formatting sweep;

no broad staging;

no commit/push/deploy;

no production data mutation;

if an existing dirty hunk overlaps required code, work around it or document the collision before proceeding.

16. Final report requirements

Write a durable report under the repository's existing Showcase/Variant Layer report convention.

Required structure:

16.1 Executive verdict

Use:

LOGICAL_GREEN / READY_FOR_OWNER_POLISH

YELLOW / BOUNDED_LOGICAL_BLOCKER

RED / MATERIAL_LOGICAL_BLOCKER

Do not withhold logical GREEN merely because known visual polish/a11y work remains, but list that debt explicitly.

16.2 Baseline and ownership

HEAD, dirty worktree classification, files touched, authorization statement.

16.3 Pre-edit integration map

Current owner -> final owner for every domain.

16.4 Canonical post-closure topology

Show exact flow for:

public Wall read;

member/owner Wall read;

Work create;

Work edit;

Featured mutation;

Work media intake/access;

share/deep link;

wall/artist identity;

setup completion.

16.5 Writer graph

Prove one reachable Showcase mutation authority and identify any intentionally retained generic non-Showcase writers.

16.6 Media lifecycle

Answer every item in §8.

16.7 Authority matrix

Exact results and evidence from §9.

16.8 Featured/concurrency proof

Database-backed if applicable.

16.9 Public/private sharing proof

No mocked “visitor” evidence may be described as anonymous production-style authority proof.

16.10 Read-model/performance proof

Request/query counts, pagination, counts/facets, side-effect absence, EXPLAIN evidence.

16.11 Migration verdict

NO_MIGRATION, NARROW_MIGRATION_REQUIRED, or BACKFILL_REQUIRED, with exact authored artifacts and unapplied status.

16.12 Verification ledger

Every suite with exact pass/fail counts.

16.13 Recon finding disposition

For each SW-R01…SW-R31 relevant to logic, mark:

fixed;

partially fixed;

deferred to owner polish;

superseded by explicit owner decision;

still blocking.

No finding may silently disappear.

16.14 Residual risks

Especially staged Resource cleanup/backfill operations, legacy public objects, and anything deployment-dependent.

16.15 Updated polish handoff

List only the remaining UI/UX/a11y/responsive work the owner can safely tackle next.

16.16 Future Design Studio handoff

State the stabilized product/authority semantics the eventual mutable ledger and Shape Contract must treat as fixed product truth.

17. Exit gate

Do not call this run logically GREEN unless all are true:

ordinary membership no longer implies publication authority;

server-owned Showcase management authority is exact;

create/edit/feature target exact Verse + recipe + Work identity;

generic post path can no longer contaminate or erase Showcase Work identity;

main Work media is canonical Resource-owned for new writes;

Members/Private media cannot leak by public URL;

historical protected Work media has a fail-closed/backfill path;

failed/retried media/work saves do not duplicate or silently orphan data beyond documented staged cleanup posture;

Featured is zero-or-one, atomic, concurrency-proven, and visibility-preserving;

dedicated Showcase reads have no social-feed write side effects;



48 Works no longer silently corrupt recipe truth;

Series is honestly represented as a Work facet, not a fake Set entity;

Wall/About artist identity comes from safe owner Verse identity;

wall statement has one canonical owner/writer;

public Wall/Work sharing is genuinely public only for public content;

private/member content fails closed;

setup reflects canonical state;

real server-level role/foreign/stale/replay/concurrency tests pass;

any required SQL/backfill is authored and disposable-environment proven but not applied live;

existing Resource Core, catalog/compiler, Command and unaffected Showcase regression floors remain green;

Showcase remains unbound/unregistered in Design Studio;

no deployment, commit, push, or production mutation occurred.

If these conditions are met, stop with:

SHOWCASE LOGICAL GREEN — READY FOR OWNER POLISH.

The next execution is deliberately visual/product polish, not more hidden architecture work.

18. Final executor instruction

This is a closure pass, not an excuse to rebuild the recipe.

Reuse existing Rora authorities aggressively. The earlier Showcase implementation predates the stricter modern standards proven by Channel Hub and Reader, so the goal is to align its seams with those standards while preserving Showcase's own distinct product identity.

Fix the real cracks: authority, privacy, media ownership, target fencing, Featured integrity, read-model truth, identity, sharing, and retry/concurrency safety.

Do not polish the gallery and do not start Design Studio work.

When this report is GREEN, the owner should be able to open Showcase knowing that any remaining ugliness is presentation debt—not a hidden security or data-integrity problem.

