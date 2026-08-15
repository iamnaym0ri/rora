Channel Hub Alternative Layouts — Current Creator Selection and Real-Verse Activation

Execution key: channel_hub_creator_layout_selection_real_verse_activation
Executor: Claude Code Opus 5, fresh chat
Mode: one continuous execution with internal checkpoints
Target: current Creator + canonical Verse creation/configuration/bootstrap path
Starting point: the three Channel Hub presentation roots already exist and are certified
Expected verdict: GREEN / REAL_VERSE_LAYOUT_SELECTION_ACTIVE

0. Outcome

Close the one missing path in the Channel Hub alternative-layout phase:

A user creating an ordinary Channel Hub Verse in the current Creator must be able
to choose one of the three registered Channel Hub layouts. That semantic choice
must be validated by server authority, durably attached to the created Verse,
returned by the canonical Verse projection, and used by the real Channel Hub
runtime after navigation, reload, logout/login, and deployment.

This is not a fixture, query-string override, local preference, Design Studio
control, or Creator V2 redesign. It is the minimally finished production seam needed
to prove that multiple real Verses under the same recipe can use different layouts.

The three supported layouts are:

User-facing label

Semantic layout ID

Status

Switchboard

channel_hub.layout.switchboard.v1

canonical default

Stage Forward Rail

channel_hub.layout.stage_forward_rail.v1

alternative A

Community Map

channel_hub.layout.community_map.v1

alternative B

After this execution, the owner must be able to create three Channel Hub Verses with
the same recipe and choose a different layout for each. Each Verse must open directly
into its selected arrangement while retaining the same Channel Hub logic, data,
permissions, Design Studio styling, profile system, resources, moderation, context
surfaces, composer, and Command launcher.

1. Why this follow-up exists

The completed frontend layout implementation introduced and certified:

channel_hub.layout.switchboard.v1 → canonical SwitchboardLayoutRoot;

channel_hub.layout.stage_forward_rail.v1 → StageRailLayoutRoot;

channel_hub.layout.community_map.v1 → CommunityMapLayoutRoot;

one ChannelHubPresentationHost above a static, fail-closed layout registry;

shared presentation-session state, wall model, conversation stage, composer,
context surfaces, profiles, Design Studio projection, and runtime identity;

fixture-only visual switching through channel-hub-layouts-harness.html.

That execution deliberately pinned production to the canonical Switchboard. It did
not add a current-Creator selector, persist a selection, or resolve the choice in a
real Verse. Therefore its SCOPED_GREEN / CREATOR_V2_INTEGRATION_DEFERRED verdict was
technically accurate but incomplete for the owner's actual phase goal.

This follow-up supplies the missing production connection now. Creator V2 will later
improve the UI and broader variant workflow; it must not be required merely to test a
real alternative-layout Verse.

2. Mandatory source gathering

Before editing, read the repository's active instructions and then inspect the actual
current implementation. Do not rely on names in this brief when the repository has a
different canonical name.

Read, at minimum:

AGENTS.md and any nested instructions governing edited paths.

docs/variant-layer-docs/variantContext.md.

docs/blueprint.md and docs/variant-layer/DECISIONS.md.

docs/instructions.md — approved Channel Hub alternative-layout blueprint.

docs/parking.html and docs/parking2.html — standalone layout specifications.

docs/parking3.md — the prior implementation brief.

The newest report under
docs/reports/self-verse-variant-layer/layouts/ whose execution key is
channel_hub_alternative_layouts_frontend_implementation.

The full current Creator flow: recipe catalogue, recipe selection, step state,
validation, summary/review, submit payload, failure/retry, success navigation,
responsive UI, and its tests.

The complete Verse creation path from HTTP boundary through service/model/RPC or
canonical writer, including builder_config, recipe-instance creation, default
Design Studio binding policy, idempotency, audit, and response projection.

All current readers and writers of the likely durable configuration locations.

ChannelHubPresentationHost, channelHubLayoutRegistry, SwitchboardRuntime,
Verse.jsx, selfVerseCommandLauncher.css, and all current layout contracts.

The current Verse bootstrap/context projection that supplies recipe identity,
builder configuration, presentation state, and Design Studio projection.

Use rg to build the complete writer/reader graph before selecting a durable field.
Do not invent a field because its name sounds reasonable.

3. Non-negotiable architecture

3.1 Layout selection is structural configuration

Layout selection determines arrangement. It is not a Design Studio visual property.

Therefore:

do not add a layout picker to Design Studio;

do not add a layout value to the frozen Channel Hub Shape Contract;

do not revise or rotate the DS-R5 contract hash;

do not route the layout through presentation overrides;

do not make Design Studio Apply capable of changing the layout;

do ensure the selected layout continues consuming the same Design Studio styling
projection as the canonical root.

3.2 One canonical configuration authority

The Creator may collect a semantic selection, but it must not become a second
persistence owner. Follow the existing creation/configuration writer all the way to
its durable home.

Preferred posture:

reuse an existing recipe-instance or builder_config variant/layout coordinate;

extend its existing schema, writer, serializer, audit, and projection narrowly;

preserve the Phase 1 requirement that every builder_config write uses the
canonical writer;

preserve predefined-Verse isolation and pinned-legacy behavior.

If no sanctioned durable coordinate exists, identify that at Checkpoint A. Add the
smallest architecture-consistent coordinate only if absolutely required. Do not add a
new layout table, layout service, client-side database, or parallel configuration
writer. A database migration, new RPC, or authority change is a stop condition:
author the finding and ask the owner before proceeding with that expansion.

3.3 Server validation is authoritative

The browser may offer the three registered choices. The server must independently
validate:

the selected recipe is exactly chat_community.channel_hub/1 or its verified
canonical identity;

the value is one of the three exact semantic IDs;

the value is a semantic identifier, never a path, module name, CSS class, arbitrary
string, or component import;

a layout belonging to one recipe cannot be applied to another recipe;

missing selection resolves to the canonical Switchboard for compatibility.

Do not trust labels, array positions, role claims, query parameters, local storage,
cookies, or client-computed authority.

3.4 Existing Verse compatibility

Every existing Channel Hub Verse with no stored selection must continue rendering
the canonical Switchboard.

Pinned legacy and predefined Verses must not change behavior.

Existing archived recipes and non-Channel-Hub recipes must not receive the field,
selector, or runtime branch.

Unknown or malformed durable values must follow the existing fail-closed typed
unavailable behavior; they must not trigger a dynamic import or silently select an
attacker-controlled root.

This execution adds creation-time selection but does not declare the property
permanently immutable. A future canonical Config Core/Creator V2/Command workflow
may manage it. Do not create an unsanctioned post-creation editor here.

3.5 One runtime

Do not create another Channel Hub runtime, controller, transport, cache, permission
model, message system, profile host, Resource client, or context implementation.

The real runtime must resolve the server-projected semantic ID and pass it into the
already-built ChannelHubPresentationHost. The existing host and registry must select
exactly one presentation root while all shared logic remains singular.

4. Current Creator selector specification

The selector is intentionally modest but must look and behave like a normal part of
the existing Creator—not an internal debug control.

4.1 Placement and visibility

Show a Layout section only after the selected recipe resolves to Channel Hub.

Place it in the current recipe-configuration step where structural recipe choices
naturally belong, based on repository recon.

Reflect the selected layout in the Creator review/summary before submission.

If the user changes away from Channel Hub, remove or reset the Channel Hub-only
value so it cannot leak into another recipe's payload.

Default to Switchboard when the user makes no explicit change.

4.2 Choices and copy

Use accessible radio-card semantics or the Creator's existing equivalent:

Label

Short explanation

Switchboard

Balanced community wall and conversation stage. Default.

Stage Forward Rail

Conversation-forward layout with a compact navigation rail.

Community Map

Spatial community overview with a summoned conversation stage.

The copy may be adjusted slightly to match existing product voice, but the semantic
meaning and IDs may not change.

No “experimental,” “fixture,” “harness,” implementation filename, hash, or internal
identifier should be shown to ordinary users.

4.3 Minimum UX floor

complete keyboard operation with one selected option;

programmatic group label and selected state;

visible focus and selected treatment without relying on color alone;

no nested interactive controls;

touch targets at least 44px on coarse pointers;

no horizontal overflow at 320px, 390px, 768px, 1024px, 1280px, or 1440px;

the existing Creator's loading, back, cancel, retry, duplicate-submit, and dirty
draft protections remain intact;

the selected value survives moving backward and forward through Creator steps and a
failed submission retry.

Do not build elaborate preview art in this pass. A clean text-led card selector is
sufficient. Creator V2 owns the later visual refinement.

5. Durable and runtime contract

Use repository truth for the concrete field name and durable location. Regardless of
that naming, the semantic lifecycle must be:

Creator selection
  → bounded create payload
  → server recipe/layout validation
  → canonical Verse/configuration writer
  → durable semantic layout ID
  → canonical Verse bootstrap projection
  → Channel Hub runtime resolution
  → ChannelHubPresentationHost(layoutId)
  → exactly one registered presentation root

5.1 Creation behavior

The chosen layout and Verse creation must commit under the existing atomic creation
semantics. Do not create the Verse first and patch the layout in a second blind
request.

Existing idempotency/replay semantics must return the same created Verse and layout;
retries must not create duplicates.

A rejected layout must reject the create request cleanly—no partially created Verse.

The creation response should contain enough server-projected truth for the first
navigation to use the selected layout without a race or manual refresh.

5.2 Bootstrap behavior

The runtime must use the server-resolved stored value, not the original Creator
state.

A hard reload, new tab, logout/login, and later visit must produce the same layout.

The layout must not change based on viewport. Each selected root owns its documented
responsive recomposition internally.

The selected registry entry's launcherKey must be stamped as
data-channel-hub-layout on .verse-surface so the global Command launcher uses the
correct geometry.

Applying a Design Studio preset or custom appearance must retain the selected layout
and update the same real Verse automatically through the existing invalidation path.

Opening/closing Command, profile, People, Material, and Reference surfaces must not
alter the durable layout selection.

5.3 Shared identifier source

Avoid hand-maintained allowlists drifting between Creator, backend validation, and the
frontend registry.

First search for the repository's existing neutral recipe/variant contract catalogue.
If one exists, extend it. If none exists, introduce one small data-only shared module
that can be consumed by both backend validation and frontend metadata without importing
React or presentation modules into the backend. The frontend registry may bind those
semantic records to static component imports.

Do not move component ownership into the shared package and do not introduce dynamic
module resolution.

6. Internal execution phases

Execute continuously. Record each checkpoint in the final report. Continue
automatically unless a stop condition explicitly listed below is reached.

Phase 0 — Recon and authority decision

Capture branch, HEAD, dirty paths, and ownership before editing.

Trace Creator state → create request → server validation → durable writer → response
→ Verse bootstrap → Channel Hub runtime.

Inventory every reader/writer of the selected durable JSON/configuration object.

Identify whether the existing writer can atomically accept the layout selection.

Identify the one neutral allowlist/registry source or justify a narrow shared one.

Baseline the Creator, Verse creation, Channel Hub layout, Design Studio, and build
suites that will be used for comparison.

Checkpoint A deliverable: a short ledger naming the exact files, durable field,
writer, projection path, runtime consumer, and migration verdict.

Continue automatically only if the result reuses an existing durable structure and
canonical writer. Stop and report if it requires a new table, column, RPC, permission,
public endpoint, or second authority.

Phase 1 — Canonical selection and creation integration

Establish the shared semantic layout vocabulary without duplicating authority.

Add strict server-side recipe/layout validation to the canonical create boundary.

Extend the existing atomic writer/configuration payload with the selected layout.

Preserve omission → canonical default.

Add the Channel Hub-only selector and review summary to the current Creator.

Preserve all current Creator draft, validation, retry, back-navigation, and
responsive behavior.

Add negative tests for unknown IDs, cross-recipe IDs, paths, oversized strings, and
client payload tampering.

Checkpoint B: prove one create request produces one Verse with the exact selected
semantic ID and that rejected selections produce no Verse.

Phase 2 — Real runtime activation

Project the stored selection through the canonical authenticated Verse bootstrap.

Resolve the projected value into ChannelHubPresentationHost in the real runtime.

Stamp the selected registry entry's launcher key on .verse-surface.

Keep missing existing values on the canonical Switchboard.

Prove navigation and reload do not reset the choice.

Prove all three roots consume the same live runtime, permissions, profile,
Resource, moderation, context, composer, and Design Studio projection.

Do not edit the approved layout geometry unless a real-runtime integration defect
requires a bounded correction; document any such correction explicitly.

Checkpoint C: create or fixture-create one real Verse per layout through the
ordinary Creator path and assert the corresponding production root after navigation
and reload. The fixture harness alone is not acceptable evidence.

Phase 3 — Certification and handoff

Run the full scoped gate, capture actual-runtime screenshots, and write the closure
report.

At minimum certify:

Creator selector and review summary at 1440, 1024, 768, 390, and 320;

one real created Channel Hub Verse for each of the three layout IDs;

immediate post-create navigation selects the right root;

hard reload, new tab, and revisit select the same root;

existing Channel Hub Verse with no field remains canonical;

non-Channel-Hub Creator flows have no selector and no leaked payload key;

unknown/tampered value is rejected server-side;

canonical Switchboard regression floor remains green;

Stage Forward Rail and Community Map certification floors remain green;

Design Studio custom Apply changes appearance without changing layout and the Verse
reconciles without a manual refresh;

Command launcher geometry follows launcherKey in all three roots;

profile, People, Material, Reference, composer, message sending, attachment, and
moderation paths still use the same authorities;

production build contains the three roots and excludes every fixture/harness symbol.

7. Required verification families

Use exact repository commands discovered during recon. The final report must list the
commands and numeric results rather than saying “tests passed.” Include:

Current Creator unit/contract/browser tests.

Verse creation request/schema/service/model/RPC and idempotency tests.

New layout-selection server adversarial tests.

New Creator → create → navigate → reload browser proof for all three IDs.

Every Channel Hub frontend *.contract.mjs test.

channel-hub-alt-layouts.spec.ts.

Canonical Switchboard r3a/r6a/r6b plus the responsive parity floor.

Design Studio Channel Hub projection/Apply/reconciliation tests.

Accessibility scans for the Creator selector and all three actual Verse roots.

Scoped lint and syntax checks.

Production frontend build and bundle-isolation sweep.

Diff check proving no unauthorized fixture, test switch, local storage key, query
override, or dynamic import reached production.

Pre-existing failures must be reproduced against baseline and isolated. Do not weaken,
skip, delete, or rewrite an assertion merely to obtain green.

8. Explicitly forbidden

A Creator-only visual state that is not durably persisted.

Testing the result solely through channel-hub-layouts-harness.html.

Query-string, cookie, localStorage, sessionStorage, environment-variable, role, or
viewport layout authority.

Any public or user-authored module path, component name, CSS class, or import.

Dynamic import based on the stored value.

A second Verse creation or builder_config writer.

A second Channel Hub runtime/controller/transport/cache.

Adding the layout choice to Design Studio or its frozen Shape Contract.

Rotating or rewriting the Channel Hub Design Studio contract hash.

Rebuilding or redesigning the three approved layouts.

Changing message, membership, moderation, Resource, profile, or Command authority.

Changing predefined or pinned-legacy Verse behavior.

Automatically sealing a new Verse as part of layout selection.

Committing, pushing, deploying, applying a migration, binding/sealing a Verse, or
mutating production data.

9. Dirty-worktree discipline

The previous layout execution occurred in a dirty worktree and accidentally invoked a
pre-existing stash while troubleshooting. That incident did not affect product code,
but it must not recur.

Do not run git stash, git stash pop, git reset --hard, git clean, checkout
restoration, rebase, or broad staging.

Do not edit .claude/settings.local.json.

Treat every pre-existing dirty path as owner work unless the path is explicitly
required by this brief.

Use bounded patches and record every edited path.

If an owned change overlaps unrelated work in the same file, preserve both and
explain the bounded hunk.

Use unique ports and evidence directories.

10. Final report requirements

Write a report under the established Variant Layer layout-report directory with:

executive verdict;

branch, HEAD, dirty-worktree classification, and authorization statement;

the full recon reader/writer graph;

the chosen durable field and why it is canonical;

migration verdict;

semantic layout allowlist and validation boundaries;

Creator UX implemented;

creation transaction/idempotency behavior;

runtime/bootstrap resolution path;

existing-Verse compatibility proof;

real Creator-created Verse evidence for all three layouts;

Design Studio separation and Apply stability proof;

responsive and accessibility evidence;

request/runtime identity ledger showing no duplicate runtime or network cascade;

production bundle-isolation evidence;

files changed, classified by ownership;

exact test commands and numeric outcomes;

fixed, partially fixed, deferred, and pre-existing items;

the narrow Creator V2 handoff seam;

explicit statement that no commit, push, deployment, migration application, live
Verse creation, binding, sealing, or production mutation occurred.

The desired final verdict is:

GREEN / REAL_VERSE_LAYOUT_SELECTION_ACTIVE — the current Creator can create a
real Channel Hub Verse using any registered Channel Hub layout; the server validates
and durably owns the selection; the real runtime preserves it across navigation and
reload; old Verses remain canonical; Design Studio remains appearance-only; and
Creator V2 refinement is the only deferred selection work.

Use a yellow or blocked verdict if any part of that statement is not proven.

11. Owner acceptance after execution

Once the implementation report is green, the owner will:

run the current Creator locally;

create at least one Channel Hub Verse with Stage Forward Rail;

create at least one Channel Hub Verse with Community Map;

inspect both across desktop, tablet, and phone;

test conversation, context, profile, Command, resources, and Design Studio Apply;

approve or request bounded visual corrections;

only then commit, push, deploy, and repeat the creation proof against production.

Do not substitute harness screenshots for this owner acceptance.

End of execution brief.