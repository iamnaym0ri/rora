Variant Layer Phase 4A-R7 — Channel Hub Switchboard Secondary Live-Channel Dock and Final Reconstruction Brief

doc_key: variant_layer_phase_04a_r7_secondary_live_channel_dock_final_reconstruction_briefExecutor: Codex 5.6 Sol, one fresh context windowDirector: ChatGPT/Codex, with owner oversightPhase: Phase 4A-R7 — final Channel Hub reconstruction phasePredecessor status: R0–R6 GREEN · dependency audits 0/0 · complete local certification floor GREENPost-R7 destination: Hands-on Channel Hub polish, followed by post-polish recon and recipe-contract freezeProduction boundary: Local implementation and proof only. No commit, push, deployment, migration application, bucket provisioning, feature-flag change, authenticated production session, or production mutation.

1. Director instruction

Implement the original Switchboard design’s secondary live-channel dock as the final construction feature of the canonical Channel Hub.

The dock must give the Verse genuine multitasking depth: one primary channel remains open in the Stage while one secondary channel can be watched live in a compact Stage-adjacent surface. It must feel native to the accepted Switchboard rather than like a second chat application.

R7 must preserve every R6-certified invariant:

one canonical primary Stage;

one reliable composer;

one canonical message/authority boundary;

one presence source;

one Context Systems controller and surface;

one universal Command owner;

one Exit;

no hidden polling;

no client authority inference;

no cross-Instance leakage;

no migration unless an independently justified blocker is reported.

The dock is canonical functionality, not a speculative prototype. Implement its substrate, presentation, responsive suspension, accessibility, deterministic evidence, and final certification in this one R7 execution.

Do not redesign the Switchboard. Do not begin broad hands-on polish. Fix only defects required to integrate and certify the dock.

If the dock cannot be implemented without violating the singular-owner architecture or requires unresolved schema/authority changes, stop and report the exact blocker rather than creating a parallel system.

2. Final reconstruction outcome

R7 ends the engineered Channel Hub reconstruction.

If R7 returns GREEN:

the original canonical Switchboard design is functionally complete;

the Channel Hub leaves numbered reconstruction work;

the owner begins hands-on usage and polish;

bounded feature additions/removals may follow from lived experience;

after polish, a new microscopic recon captures final truth;

the Channel Hub recipe constitution, relationship contract, Resource/profile laws, Command ownership, and layout contract are synthesized and frozen;

the Variant Layer pathway proceeds to Reader.

R7 GREEN does not authorize production activation. Migration, bucket, clean-release, deployment, and authenticated certification remain separate operations.

3. Canonical dock product contract

These are binding R7 defaults. They resolve the open R6 product questions conservatively and consistently with the owner’s vision.

3.1 One dock only

At most one secondary channel may be docked.

Docking another channel replaces the current dock through one explicit action.

The dock can never represent the current primary Stage channel.

If the primary Stage navigates to the docked channel by any route, the dock closes to prevent duplicate surfaces.

3.2 Read-forward only

The dock displays a compact, bounded stream/summary of secondary-channel activity.

It has no composer.

It has no attachment control.

It has no reaction, edit, delete, pin, moderation, or role-management controls.

It does not emit presence heartbeat or claim that the actor joined the secondary channel.

3.3 No silent read advancement

Merely seeing the dock never marks the channel read.

The dock displays authoritative unread truth.

It must not call the mark-read endpoint.

Opening the dock does not modify read markers.

Selecting Open in Stage moves the channel into the canonical primary Stage, where existing Stage/read behavior remains authoritative.

Do not invent a separate dock-specific read state.

3.4 Summary-only presence

Presence comes from the existing canonical presence source.

The dock may show current active count and bounded member minis already authorized for that lane.

The actor does not heartbeat into the docked channel.

The dock does not increase presence membership or create a second presence owner.

3.5 Transient local selection

Dock selection is memory-only and scoped to actor + Verse + Switchboard presentation.

It is not persisted in the database.

It is not stored in localStorage/sessionStorage.

It is not written into Config Core.

It is not part of the canonical semantic URL.

It clears on actor change, Verse change, presentation fallback, global kill, logout, or unmount.

It may survive primary-channel changes inside the same mounted Verse as long as it does not become identical to the Stage.

3.6 Wide-screen feature

The live dock renders only when the Switchboard layout has sufficient wide-screen capacity.

Tablet and phone suspend it.

A suspended dock makes no requests, runs no refresh timer, owns no observer beyond the shared layout capability signal, and emits no live announcement.

The transient selection may remain in controller memory during a same-mount narrow interval.

Returning to an eligible wide layout reauthorizes and refreshes before showing current content.

If the target is no longer readable/active, it clears or displays one safe unavailable transition and then closes according to the final interaction contract.

3.7 Context coexistence

Stage + dock is the normal docked composition.

Stage + Context remains supported.

Stage + dock + Context may coexist only at a truly wide container size proven usable.

At narrower desktop widths, opening Context suspends/collapses the dock rather than compressing Stage/composer below the accepted quality bar.

A visually suspended dock must also be runtime-suspended.

3.8 Dock actions

Allowed:

Open in Stage — navigate the docked channel into the canonical Stage and clear the dock;

Close dock — clear the dock and restore focus appropriately;

channel identity/status display;

bounded unread/presence/activity truth.

Optional only if already supported safely by existing typed intents:

open a supplied member profile from an authorized compact message row;

open a supplied committed attachment through the existing deliberate access owner.

Omit optional row actions if they would expand scope or density.

Forbidden:

compose;

mark read;

join presence;

second Command;

second Context;

second profile/Resource owner;

arbitrary channel management;

persistent dock configuration.

4. Design intent

The dock embodies the Channel Hub’s core three words:

lively;

multitasking;

good complexity.

It should feel like a secondary live signal beside the primary work—not a second full application and not a tiny Discord pane.

The accepted reference is the original design’s:

second channel docked live beside the Stage

Visual expectations:

compact Stage-adjacent surface;

unmistakably secondary hierarchy;

same dark-neutral Switchboard material language;

restrained ember/semantic accents;

tracked mono labels where appropriate;

channel identity and status visible;

dense but legible activity;

no composer-shaped footer;

no permanent member rail;

explicit close/open controls;

natural empty/stale/offline/unavailable states;

no attention-seeking animation;

no decorative fake activity.

The primary Stage must remain dominant.

5. Mandatory reading order

Before editing:

repository AGENTS.md and closer-scoped instructions;

this R7 brief;

docs/variant-layer-docs/variantContext.md;

docs/blueprint.md;

the complete current decisions ledger;

docs/instructions.md, the fused Channel Hub master packet;

docs/designSpecs.html, especially the secondary-dock reference, canonical composition, responsive states, and visual system;

total Channel Hub recon and relevant evidence;

security-authority preproduction and production closure reports;

R0–R5 reports and source;

R6A report/source/evidence;

R6B final technical report;

R6B dependency-remediation addendum and evidence;

current Wall, Stage, ChatBlock, presence, unread/read-marker, semantic-state, context, composer, attachment, Command, profile, Resource, and focus owners;

R6 seam map and ownership census;

current frontend/backend contracts, schemas, routes, indexes, tests, and PostgreSQL proofs;

current package manifests/lockfiles and zero-audit evidence;

current branch/HEAD/worktree.

Conflict order:

this brief and explicit owner direction;

blueprint/decisions;

locked R0–R6 contracts;

current source/schema/runtime truth;

accepted reports;

older prose.

Do not rely on the seam report alone. Reconstruct the actual ownership graph from source.

6. Worktree discipline

The worktree contains the full accepted uncommitted reconstruction lineage.

Before editing:

record branch, HEAD, and git status --short;

classify every dirty path;

identify shared source carrying earlier phase work;

create an R7 ownership ledger;

record both zero-vulnerability audit baselines;

verify the three accepted migration hashes remain unchanged.

Rules:

preserve all earlier/user work;

use path/hunk ownership;

no reset, clean, stash, rebase, amend, force, checkout-discard, or broad staging;

no dependency upgrades unless a new direct requirement is unavoidable and separately justified;

no commit or push;

no unrelated cleanup;

no migration application;

no production action.

7. Required pre-edit dock recon

Before implementation, answer with source evidence:

Existing data/runtime

What exactly owns primary Stage messages?

What refresh mechanism and interval does it use?

Can that owner safely project one bounded secondary lane without creating another canonical store?

What does the wall-summary route already expose for the target channel?

Does existing realtime invalidation carry enough information to trigger dock refresh?

What endpoint/model can retrieve a bounded recent secondary-channel stream?

How are restricted/removed messages represented?

How are attachment descriptors projected?

How are unread counts calculated?

How is canonical presence keyed and batched?

Authority

Which existing resolver proves actor + Verse + room + channel read authority?

What denial semantics prevent private-channel enumeration?

How must sender/subaccount projection be fenced?

What happens when the dock target is archived, privatized, or removed?

Can any legacy/predefined lane accidentally enter the dock path?

Refresh ownership

Can dock refresh be scheduled through the existing wall refresh owner?

If not, what is the smallest shared scheduler extension that avoids a second autonomous poller?

How does runtime suspension stop all dock activity?

What happens on visibility/offline/reconnect?

What are fixed request/query counts?

Presentation

What exact CSS grid seam exists?

Which container widths support Stage+dock and Stage+dock+Context?

What focus owner launches and closes the dock?

How does a wall-node Dock action remain keyboard accessible without clutter?

How does Open in Stage use existing semantic navigation?

Classify the implementation:

reuse unchanged;

extend existing owner;

new bounded projection;

presentation-only;

deferred/forbidden.

Do not edit before producing the recon/decision ledger.

8. Data architecture selection

Choose the smallest architecture that preserves R6 ownership.

Preferred order:

Option A — extend an existing aggregate/shared refresh owner

Use when current Wall/Stage infrastructure can safely request and project a bounded secondary lane without duplicating stores or pollers.

Option B — add one bounded dock projection endpoint, driven by a shared scheduler

Use only if the existing aggregate cannot provide enough dock truth.

Requirements:

authenticated;

recipe-gated;

exact actor/Verse/room/channel authority;

one safe compact response;

no mutation;

no presence heartbeat;

no per-message/N+1 queries;

bounded recent messages;

actor unread;

current presence summary;

content-free tombstones;

same-Verse sender projection;

private/no-store;

strict schema;

typed errors;

one request/refresh owner shared with Switchboard runtime rather than an autonomous hidden poller.

Forbidden option

Do not mount a second ChatBlock, second Stage runtime, second message store, or independent 2.5-second poller.

If neither A nor B can preserve singular ownership without schema work, stop and report.

9. Canonical dock response contract

If a new projection is required, lock a strict versioned contract before implementation.

Maximum safe content:

version;

Verse ID;

room ID;

channel ID;

generated/freshness time;

safe channel identity:

name;

kind;

bounded topic;

posting/read display state;

bounded recent activity, recommended maximum 12–20 rows:

message ID;

created time;

bounded safe text;

same-Verse safe author mini;

content-free removed/restricted tombstone;

safe committed attachment descriptor only if already sanctioned;

actor unread count;

active presence count;

bounded safe presence minis;

earliest presence expiry;

explicit unavailable/stale state only when contract-owned.

Exclude:

raw permissions/runtime flags;

write authority;

sender user/auth IDs;

email/private profile fields;

signed/public URLs;

bucket/object paths;

storage tokens;

moderation reasons;

foreign identifiers;

config documents;

full Resource records;

unbounded history.

Final server response must be allowlisted and schema-validated before return.

10. Authority and privacy

Dock reads must use the same canonical authority primitives as direct chat:

request Verse
  = active room Verse
  = active channel Verse
  = active membership Verse
  = sender/subaccount Verse

Required:

active recognized membership;

owner/mod/member role only;

private-room membership;

channel read policy;

exact room/channel hierarchy;

same-Instance sender projection;

fail closed on provider/model uncertainty;

non-enumerating private/foreign target behavior;

no UI visibility as security.

Negative matrix:

foreign Verse path + channel;

room/channel mismatch;

private outsider;

missing/inactive membership;

unknown role;

archived room/channel;

stricter member/mod/owner read policy;

malformed/unsafe identifier;

foreign sender;

room-only message;

removed/restricted message;

stale/foreign presence;

recipe mismatch;

legacy/predefined lane.

No response may reveal a forbidden channel’s name/topic/activity/count/presence.

11. Selection and lifecycle controller

Create one dock-selection/runtime owner at the existing Switchboard presentation boundary.

State should include only:

selected dock target identity;

eligible/suspended/active/unavailable status;

bounded projection state;

freshness;

current request generation;

error;

focus-return target.

Lifecycle:

no dock selected → zero dock requests;

Dock action validates an already authorized wall target and binds selection;

runtime reauthorizes through the data boundary;

only eligible wide layout activates data;

narrow/context-constrained layout suspends and aborts;

returning eligible reauthorizes/refreshes;

primary navigation to same channel clears;

target denial/archive clears safely;

actor/Verse/presentation/unmount clears;

Close aborts, clears, and restores focus.

No:

local/session storage;

URL persistence;

Config Core write;

interval owned solely by dock;

background activity while hidden/suspended;

stale result after generation change.

12. Refresh and performance contract

The dock should feel live without becoming an independent polling system.

Requirements:

share the existing wall/runtime refresh cadence or invalidation owner;

no refresh while document is hidden unless the shared owner already has an authorized bounded behavior;

no refresh while offline;

reconnect refresh only if selected, eligible, visible, and stale;

no hot retry on 429/503;

exact abort/generation suppression;

one active dock request maximum;

no card/message fan-out;

fixed backend calls independent of row count;

conservative response limit;

private/no-store caching posture.

Prove exact request counts for:

no selection;

initial dock;

fresh repeated Dock action;

shared refresh;

narrow suspension;

return wide;

Context-induced suspension;

offline/reconnect;

channel change;

Close;

unmount.

Stress:

50 dock open/close cycles;

50 replacement selections;

25 wide↔narrow transitions;

25 Context open/close transitions with dock selected;

20 mount/unmount cycles;

dense Wall and maximum dock rows.

No listener/request/controller growth.

13. Presentation implementation

Implement the dock within the accepted .sbw system.

Required regions:

compact header:

dock label/signage;

channel name;

readable status;

Open in Stage;

Close;

bounded activity body;

message/tombstone rows;

unread/presence summary;

loading/empty/stale/offline/unavailable states.

Do not render:

composer;

attachment picker;

message actions requiring mutation;

member rail;

settings;

Command launcher;

fake media;

unsupported controls.

The dock must be visually secondary:

narrower than Stage;

quieter typography;

compact row density;

no full Stage mast duplication;

no competing accent hierarchy;

no attention animation.

Use icons from the existing icon system and existing tokens. No new visual framework or global style system.

14. Dock actions and focus

Dock from Wall

expose a keyboard-reachable Dock action only on readable channels;

hide/disable it for the current Stage channel;

hide it when layout cannot currently support selection only if that does not make the feature undiscoverable; otherwise allow selection with an honest wide-screen requirement;

action must not replace normal channel opening;

avoid hover-only access.

Open in Stage

invoke existing channel navigation/semantic owner;

do not directly mount Stage or mutate history independently;

clear dock after successful primary navigation;

canonical Stage then owns presence/read/composer.

Close

abort active request;

clear selection;

return focus to the exact surviving Dock trigger when possible;

otherwise use a predictable safe Stage/Wall focus target;

no body-focus loss.

Accessibility

dock is a named complementary region, not a dialog;

no modal trap;

logical heading;

accessible names;

visible focus;

non-color status;

polite bounded refresh announcements;

no per-message live announcement storm;

tombstones expose no hidden content;

reduced motion.

When suspended, the inactive dock must not remain in the accessibility tree.

15. Responsive composition

The existing container-query owner remains authoritative.

Required bands must be derived from verified capacity, not arbitrary viewport constants.

Truly wide desktop

Wall + Stage + dock;

optional Context coexistence only if proven;

primary Stage remains comfortably readable;

composer retains accepted width;

no horizontal overflow.

Standard desktop

Stage + dock OR Stage + Context;

opening Context suspends/collapses dock if four-surface composition is cramped;

no hidden dock refresh while suspended.

Tablet/live-ribbon

dock surface absent;

selection may remain memory-only;

no network or observer activity;

primary Stage and Context sheet unchanged.

Phone

dock absent;

no extra chip/rail unless an existing sanctioned place can communicate suspended selection without clutter;

zero hidden activity;

no focus target for absent dock.

Return wide

revalidate target;

show loading/stale truth;

do not flash old private content;

restore without auto-mark-read or heartbeat.

Certify:

1920 or equivalent truly wide;

1600;

1440;

1280;

1024;

768;

390;

320;

200% zoom;

constrained height;

long content.

16. Context and composer coexistence

The dock must not weaken:

R6 modal background inertness;

context focus containment;

exact trigger restoration;

one Context controller;

one reliable composer;

pending overlay settlement;

attachment lifecycle;

Stage scroll ownership.

Test:

dock open, then People;

dock open, then Material;

dock open, then Reference;

Context close returns to correct trigger;

dock resumes only if layout eligible;

pending send while dock refreshes;

attachment staged while dock opens/closes;

ambiguous send while dock selected;

Command opens with dock active;

profile/Resource/reference owner opens with dock active;

primary Stage channel changes to dock target;

Exit with dock active.

No surface should steal another’s focus or scheduler.

17. Dock states

Implement and test:

no selection;

initial loading;

loaded activity;

loaded empty;

unread;

zero/one/many presence;

stale with known same-scope data;

offline;

rate limited;

dependency unavailable;

permanent denial;

archived/removed target;

restricted latest rows;

layout suspended;

Context suspended;

returning-wide revalidation;

same-as-primary auto-clear.

Rules:

transient failure may retain same-scope safe data with stale labeling;

permanent denial clears protected content;

capacity/dependency error is not empty;

suspended is not error;

no automatic retry loop;

no fabricated activity.

18. Deterministic fixtures and harness

Extend the accepted fixture vocabulary; do not create an unrelated parallel system.

Required scenes:

dock normal;

busy;

burst;

empty;

unread;

private outsider;

member/mod/owner policy;

removed/restricted;

media descriptor;

stale;

offline;

429;

503;

target archived;

Stage same as dock;

replacement selection;

dock + People;

dock + Material;

dock + Reference;

pending composer;

attachment-ready composer;

wide coexistence;

Context-suspended desktop;

narrow-suspended tablet;

phone absent;

return-wide revalidation;

long names/messages;

zero/one/many presence.

Fixtures remain test-only and absent from production bundles.

19. Backend and PostgreSQL proof

If R7 adds or extends a backend projection:

create pure contract tests;

handler/service tests;

authority parity tests;

fixed-query ledger;

production-shaped disposable PostgreSQL fixture;

two Verses;

public/private rooms;

policy variants;

foreign/malformed hierarchy;

same/foreign sender;

removed/restricted rows;

unread markers;

current/stale/foreign presence;

1-row and maximum-row call-count equality;

zero database mutation.

Prefer existing indexes. Inspect production-shaped schema/index truth locally and use only authorized read-only catalog evidence if already available.

No migration is authorized by default.

If a new index/schema object appears necessary:

stop;

report query plan and exact need;

do not create SQL in R7 without director approval.

20. Security and privacy matrix

Prove:

no request without selection;

no request while suspended;

cross-Instance target denied;

private outsider sees nothing;

stricter policy enforced;

inactive/unknown membership denied;

foreign sender omitted;

stale/foreign presence omitted;

removed content tombstoned;

no signed/storage URL leak;

no raw role/permission/config leak;

no mark-read mutation;

no heartbeat mutation;

no mutation endpoint called;

no stale cross-scope publish;

no hidden activity after close/unmount;

legacy/predefined/pinned-legacy unchanged;

dependency audits remain zero.

Accessible names, data-*, logs, fixtures, and errors must also remain non-leaking.

21. Full regression floor

Rerun:

Frontend

all existing Channel Hub contracts;

all new dock contracts;

Command/Resource/profile owner contracts;

R3A–R6B complete Playwright floor, baseline 171/171;

new R7 browser suite;

axe/accessibility;

lint;

build;

bundle/isolation;

frontend audit.

Backend

security authority;

wall;

Context Systems;

reliable send;

private attachment;

account/profile;

Resource;

presentation selection;

Config Core;

privilege;

upload/parser;

Axios compatibility;

syntax;

backend audit.

PostgreSQL

Rerun the seven R6 proofs plus any R7 projection proof:

security;

wall;

context;

reliable send;

attachment;

presentation CAS;

Config Core;

dock, if backend projection added.

All must pass.

The three migration hashes must remain unchanged.

22. Visual and interaction evidence

Create natural-scale evidence for:

canonical Stage+dock at truly wide desktop;

busy dock;

empty dock;

unread/presence;

restricted/tombstone;

stale/offline/unavailable;

dock + Context coexistence;

Context-caused suspension;

primary navigation from dock;

focus-visible Dock/Open/Close;

1440/1280 capacity behavior;

tablet suspension;

phone absence;

200% zoom;

long content;

composer/attachment coexistence.

Perform Audit → Test → Fix → Re-test.

Because the design direction is locked, corrections must be bounded to hierarchy, spacing, overflow, clarity, focus, and state truth.

23. Explicit non-goals

Do not:

add a second composer;

add dock mutations;

add persistent dock storage;

change semantic URL contracts;

add roles/ban/delegation/access approval;

add notices/inbox/reactions/edit/delete;

redesign Stage/Wall/Mast/Context;

implement alternative layouts;

change relationship contracts;

create schema/migration by default;

apply R4 migrations;

provision bucket;

deploy;

begin hands-on polish inside R7;

begin recipe-constitution synthesis.

24. Bounded fix authorization

R7 may modify:

Switchboard runtime/shell/layout;

Wall-node presentation/actions;

new dock-specific frontend components/adapters/controller;

an existing shared refresh owner;

a new bounded dock backend projection if recon proves it is the safest architecture;

focused contracts/harnesses/tests/evidence;

small shared navigation/focus adapters;

report.

R7 may not:

replace core owners;

change existing response contracts incompatibly;

add migrations/schema;

change permission semantics;

broadly refactor ChatBlock;

change dependencies without a new advisory/compatibility need.

Stop on scope expansion.

25. Required report

Produce a standalone R7 report containing:

executive verdict;

baseline/worktree classification;

sources read/conflict order;

pre-edit dock recon;

selected architecture and rejected options;

canonical dock product contract;

files changed and ownership;

authority/data contract;

controller/lifecycle/suspension topology;

refresh/request/query ledger;

selection/open/close/navigation behavior;

unread/read proof;

presence proof;

presentation/component architecture;

responsive/capacity matrix;

Context/composer coexistence;

accessibility/focus results;

state atlas;

fixture/harness architecture;

security/privacy matrix;

performance/lifecycle stress;

backend/PG proof if applicable;

visual evidence catalog;

exact test commands/results;

complete regression results;

lint/build/bundle/audit;

deviations/bounded fixes;

findings by severity;

residual risks;

migration/no-migration decision;

rollback/removal posture;

production prerequisites, not executed;

hands-on polish handoff;

no-commit/no-push/no-deploy/no-production statement;

final reconstruction verdict.

Evidence labels:

SOURCE_VERIFIED

CONTRACT_VERIFIED

AUTHORITY_VERIFIED

RUNTIME_VERIFIED

LIFECYCLE_VERIFIED

PERFORMANCE_BOUNDED

ACCESSIBILITY_VERIFIED

RESPONSIVE_VERIFIED

VISUAL_VERIFIED

DB_PROOF_VERIFIED

BUILD_VERIFIED

AUDIT_VERIFIED

PRODUCTION_NOT_RUN

POLISH_HANDOFF_READY

26. R7 exit gates

R7 may close GREEN only if:

Product

one useful secondary channel can be docked;

dock is read-forward;

no compose/read/presence mutation;

selection is transient and scoped;

Open in Stage and Close behave correctly.

Architecture

no second canonical Stage/store/poller/composer/presence owner;

refresh ownership is singular and bounded;

suspension stops runtime activity;

Context/Command/profile/Resource owners remain singular.

Authority/privacy

canonical chat authority reused;

private/cross-Instance lanes do not leak;

unread is read-only;

presence is summary-only;

tombstones and attachments remain safe.

Responsive/accessibility

wide composition is excellent;

standard desktop suspension/coexistence is coherent;

tablet/mobile have zero hidden dock activity;

focus and navigation are correct;

axe and keyboard proof pass;

no overflow.

Performance

fixed query/request counts;

no N+1;

repeated selection/suspension/unmount is leak-free;

dense scenes remain bounded.

Regression

baseline 171 browser cases remain green;

R7 cases pass;

frontend/backend/PG/security/build/audit floors pass;

zero dependency vulnerabilities;

migration hashes unchanged.

Process

no production action;

no unapproved migration;

worktree preserved;

hands-on polish handoff complete;

no P0/P1 or blocking P2.

Expected final wording:

R7 GREEN — the secondary live-channel dock is implemented and certified, the canonical Channel Hub Switchboard reconstruction is complete, and the recipe is ready to enter hands-on polish. Production activation remains separately gated.

27. Hands-on polish handoff

The R7 report must identify a practical owner-testing path:

exact local/harness URL;

recommended scenes;

real interaction checklist;

known low-severity issues;

deferred product features;

places where lived use should decide rather than engineering assumptions.

Hands-on polish may then:

adjust density and spacing;

tune wording;

add/remove bounded runtime conveniences;

evaluate feature usefulness;

remove anything that feels ornamental;

strengthen domain identity;

fix lived UX friction.

Polish must not silently redefine authority or contracts; larger changes return through a scoped brief.

28. Final executor command

Proceed autonomously through:

full source/recon consumption;

pre-edit dock architecture decision;

contract and fixture lock;

substrate implementation;

presentation and responsive integration;

accessibility/focus implementation;

authority/privacy/performance proof;

full regression;

natural-scale evidence;

bounded fixes and re-test;

final report and polish handoff.

Do not stop after creating an inert prototype. Finish the real canonical dock and certify it.

Do not commit, push, deploy, migrate, provision, change flags, touch production, begin broad polish, or synthesize the final recipe constitution.

Finish with:

R7 GREEN — the secondary live-channel dock is implemented and certified, the canonical Channel Hub Switchboard reconstruction is complete, and the recipe is ready to enter hands-on polish. Production activation remains separately gated.

