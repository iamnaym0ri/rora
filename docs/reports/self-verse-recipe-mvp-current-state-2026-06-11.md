# Self-Verse Recipe MVP Current-State Audit

Date: 2026-06-11  
Scope: self-verse creation, recipe catalog, live recipe instances, Channel Hub readiness, and Rora support-system attachment.

## Executive Summary

Hard goal: one fully functioning end-to-end recipe per archetype.

Current state: **1 of 6 archetypes has a real recipe**. `chat_community` has the `channel_hub` recipe. The other five archetypes compile through base archetype defaults and have presentation/roadmap copy, but no recipe overlay, no starter recipe identity, and no recipe-specific end-to-end runtime contract.

Live production state confirms the same: 18 total Verses, 14 self-verses, 5 active recipe instances, and all 5 recipe instances are `chat_community / channel_hub`.

The Channel Hub recipe is structurally real: compiler, catalog, creator flow, recipe instance persistence, seeded rooms/channels, recipe-state hydration, owner audit, moderation endpoints, analytics endpoints, and support attachment visibility exist. The biggest live readiness gap is that production has **0 channel-scoped chat messages** and **0 recipe-stamped chat messages**, so live data proves creation and seeding, but not real chat usage through the channel-scoped path.

## Archetype And Recipe Inventory

Compiler archetypes in `backend-logic/verseArch/templateCompiler/diversityCatalog.cjs`:

| Archetype | Base compile | Real recipe | Planned recipe copy | MVP status |
|---|---:|---:|---|---|
| `hybrid_club` | yes | no | Living Room | Missing recipe |
| `media_social` | yes | no | Discovery Loop | Missing recipe |
| `boards_collections` | yes | no | Reference Library | Missing recipe |
| `chat_community` | yes | yes, `channel_hub` | none | Only real recipe |
| `editorial_journal` | yes | no | Reader | Missing recipe |
| `gallery_showcase` | yes | no | Showcase Wall | Missing recipe |

Catalog truth from `templateCompiler.listBuilderCatalog()`:

- catalog version: `2`
- archetypes: `6`
- recipes: `chat_community.channel_hub`
- planned recipe placeholders: 5

Local compile verification showed all six archetypes compile and validate, but only `chat_community + channel_hub` emits `manifest.recipe.key`, `four_region_chat`, starter rooms/channels, and recipe-specific behavior policy.

## Channel Hub Current State

Implemented recipe core:

- Recipe key: `chat_community / channel_hub`
- Modes: `small`, `medium`, `large`
- Variants: `public_community`, `private_club`, `creator_fan_hub`, `friend_group`, `study_project_group`
- Starters: `cozy_crew`, `topic_network`, `staff_and_stage`
- Recipe route: `messages.layout.type = chat_hub`
- Region shape: `four_region_chat`
- Recipe persistence: `verse_recipe_instances`
- Origin stamping: rooms/channels stamped with `recipe_instance_id`, `recipe_origin_key`, `recipe_origin_kind`
- Runtime support: `/verses/:id/recipeState`, channel CRUD, read markers, setup tasks, suggested-channel accept, pins, access requests, member rail, moderation routes, audit routes, analytics routes

Variant compile probe:

| Variant | Mode | Starter | Rooms | Channels | Navigation | Warning |
|---|---|---|---:|---:|---|---|
| `public_community` | `large` | `topic_network` | 3 | 7 | `rails` | none |
| `private_club` | `medium` | `staff_and_stage` | 3 | 5 | `top-tabs` | default `navigationSkin` is dropped from design controls |
| `creator_fan_hub` | `large` | `topic_network` | 3 | 7 | `channel-pills` | default `navigationSkin` is dropped from design controls |
| `friend_group` | `small` | `cozy_crew` | 1 | 1 | `bottom-tabs` | default `navigationSkin` is dropped from design controls |
| `study_project_group` | `medium` | `staff_and_stage` | 3 | 5 | `rails-dense` | none |

The navigation warnings are not fatal because structural `navigationModel` still resolves from the variant, but they are creator-facing friction. For a "no trouble whatsoever" MVP, the allowed design control list should not warn on defaults shipped by the same recipe.

## Live Production Data

Read-only live probe results:

- total Verses: 18
- predefined Verses: 4
- self-verses: 14
- active Verses: 18
- deleted Verses: 0

Archetype distribution:

- `hybrid_club`: 8 self-verses
- `chat_community`: 6 self-verses
- `(none)`: 4 predefined

Recipe distribution:

- `channel_hub`: 5 self-verses
- no recipe: 9 self-verses plus 4 predefined

Active recipe instances:

- `public_community / large / topic_network`: 3
- `private_club / medium / topic_network`: 1
- `study_project_group / medium / staff_and_stage`: 1

Live Channel Hub rows:

| Verse | Variant | Rooms | Channels | Members | Messages | Channel-scoped messages | Setup tasks |
|---:|---|---:|---:|---:|---:|---:|---:|
| 151 `chatc` | public | 3 | 7 | 1 | 0 | 0 | 1 |
| 152 `myv` | private | 3 | 7 | 1 | 0 | 0 | 0 |
| 153 `secv` | study | 3 | 5 | 1 | 0 | 0 | 0 |
| 154 `cvx` | public | 3 | 7 | 1 | 0 | 0 | 0 |
| 158 `verse` | public | 4 | 7 | 1 | 0 | 0 | 3 |

Important live facts:

- `verse_chat_channels`: 33 rows
- all 33 channel rows are `starter_seed` and have `recipe_instance_id`
- `verse_recipe_instances`: 5 rows
- `verse_chat_messages`: 26 rows total
- channel-scoped messages: 0
- recipe-stamped messages: 0
- channel read markers: 13
- setup tasks: 4
- pins: 0
- access requests: 0
- moderation reports/actions: 0
- verse audit events: 13
- owner audit events: 31

Interpretation: production proves recipe creation, seeding, origin stamping, setup-task persistence, and some read-marker usage. It does not yet prove real member traffic through channel-scoped chat, moderation reports, pins, or access requests.

## Support-System State

Support service counts from live `getSupportServiceCounts()`:

| Service | Implementation | Mode | Attached self-verses | Notes |
|---|---|---|---:|---|
| Platform safety floor | partial | auto | 14 | Required for all Verses |
| Policy enforcement | partial | auto | 14 | Required for all Verses |
| Content delivery | active | auto | 14 | Required for all Verses |
| Operational telemetry | partial | auto | 14 | Health visibility, limited metrics |
| Spec upgrades | partial | view-only | 14 | Manual upgrade rollout |
| Admin intervention | active | view-only | 14 | Staff action path available |
| Identity verification | partial | auto | 1 | Public self-verses only |
| Moderation pipeline | active | opt-in | 0 | No self-verse has `moderation.roraAssist` on |
| Abuse review queue | partial | auto | 0 | Attaches only when moderation pipeline is on |
| Search index | partial | requested | 0 | No self-verse opted/requested indexing |
| Recommendation engine | partial | requested | 0 | No self-verse opted/requested recommendation |
| Federation feed | partial | requested | 0 | Requires index + recommendation |
| Scale health support | future | requested | 0 | Declared, not implemented |
| Analytics insights | future | opt-in | 0 | Declared, not implemented |
| Media embedding | future | opt-in | 0 | Declared, not implemented |
| Monetization ads | unavailable | view-only | 0 | Disabled platform-wide |

Support-system conclusion: the platform floor exists, but MVP readiness for hosted communities is not the same as scale readiness. Moderation assist is available but unused in live self-verses. Scale-health support is explicitly future. Telemetry is partial and does not include latency histograms or true active-user health. Owner control overview exposes support attachment, but `moderationQueueSize` is still marked unavailable in the control overview metrics.

## Fixed

- Builder catalog is backend-owned and versioned through `GET /verses/builder/catalog`.
- Creator flow reads live catalog data for archetype, recipe, variant, starter, and design controls.
- Compile preview returns `progressBuild`, route summary, starter counts, design tokens, and warnings.
- `channel_hub` compiles to real recipe metadata and starter structures.
- Verse creation writes recipe instances atomically through `create_verse_with_recipe_instance` when available, with fallback.
- Channel Hub rooms/channels are persisted as first-class live rows, not just manifest placeholders.
- Recipe-state endpoint returns drift, generated resources, setup tasks, reads, pins, access requests, and moderation summary.
- Channel send path now has code-level enforcement that Channel Hub sends must resolve a real `channel_id`.
- Local tests pass for catalog, compile preview, recipe instance helpers, runtime serialization, and moderation service contracts.

## Partially Fixed

- Channel Hub is the lone working recipe, but production has not exercised channel-scoped chat messages yet.
- Owner support/control surfaces exist, but several metrics are still unavailable or partial.
- Moderation routes and services exist, but live usage is zero and no self-verse has moderation assist attached.
- Analytics route computes basic live counts, but the support catalog correctly marks full analytics insights as future.
- Recipe migration path exists, but it is not evidence of multiple archetype recipes.
- Non-Chat archetypes compile and can be created as base archetype Verses, but those are not recipes.

## Deferred

- One real recipe each for `hybrid_club`, `media_social`, `boards_collections`, `editorial_journal`, and `gallery_showcase`.
- Production-safe live channel send round trip through the real HTTP API with owner/member accounts.
- Owner-facing channel CRUD UI in settings/control room.
- Per-channel unread counts at product quality, not just read-marker persistence.
- Pins/rules usage in live data.
- Access-request flow usage in live data.
- Scale-health support request/triage workflow.
- Owner-visible moderation queue sizing in control overview.
- DAU/WAU, latency, error-rate, and scale-pressure telemetry.
- CI gates that enforce the Channel Hub core contracts across desktop/tablet/mobile on real data.

## Audit Mismatches

- `Rora Vault/00 Generated/recipe-state.md` still says Channel Hub is "scaffolded/broken runtime". That generated note is stale relative to the later May 22 implementation, but the live message data still supports a cautious status: structurally implemented, not fully live-proven.
- `Rora Vault/.../Channel Hub Current Runtime State.md` says serializers drop channels. Current code serializes `room.channels`, and `channelHubRuntimeContract` passes. That doc is stale.
- Current catalog default for `private_club` compiles to `staff_and_stage`, but one live `private_club` recipe instance is `topic_network`. This may be historical/explicit owner selection, not necessarily a bug, but it is a live/current-catalog divergence to watch.
- Several Channel Hub variants emit warnings because their structural navigation skins are not allowed owner design-control values.

## MVP Gap To Hard Goal

Needed for "one fully functioning recipe per archetype":

1. Keep `channel_hub` as the reference recipe and run a production-safe HTTP round trip to prove channel-scoped send/fetch/re-entry on a live recipe Verse.
2. Build 5 more recipe overlays, one per missing archetype:
   - `hybrid_club / living_room`
   - `media_social / discovery_loop`
   - `boards_collections / reference_library`
   - `editorial_journal / reader`
   - `gallery_showcase / showcase_wall`
3. For each new recipe, require the same minimum stack Channel Hub has:
   - catalog entry with user-facing presentation data
   - compiler recipe overlay
   - variant/mode/starter model, even if v1 ships one variant and one starter
   - manifest recipe identity
   - durable recipe instance row
   - starter resources persisted into live tables where applicable
   - recipe-state hydration or an equivalent read model
   - owner setup tasks
   - owner audit events
   - moderation/support attachment visibility
   - at least one browser-level test and one backend contract test
4. Add a scale/readiness checklist to the owner control room:
   - members currently active
   - invite count/use count
   - room/channel/resource counts
   - moderation assist state
   - support services attached
   - telemetry available/unavailable reasons
   - declared "ready for X users" posture with honest unknowns

## Verification Performed

Local contract tests:

- `node tests/builderCatalogContract.mjs`: 472/472 passed
- `node tests/builderCompilePreviewContract.mjs`: 56/56 passed
- `node tests/recipeInstanceHelpers.mjs`: 35/35 passed
- `node tests/channelHubRuntimeContract.mjs`: 7/7 passed
- `node tests/channelHubModerationServiceContracts.mjs`: passed

Live read-only probes:

- `node scripts/_diag_channels_health.mjs`: partially ran; confirmed 33 channel rows and 0 channel-scoped messages, then failed on stale `user_id` column query.
- `/tmp/rora_selfverse_live_audit.mjs`: read-only aggregate SELECT probe, completed.
- `/tmp/rora_support_counts_audit.mjs`: support attachment count probe, completed.

Not performed:

- No live write/send round trip was executed, to avoid mutating production during an audit-only pass.
- No Playwright browser session was run in this pass.
- No full frontend build was run in this pass.
