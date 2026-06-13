# Rora Self-Verse Full MVP Completion Strategy

## Platform-Integrated Recipe System, Instance-Native Routing, Support Systems, and Production Readiness

Date: 2026-06-11
Status: Strategy v2 after Self-Verse Platform Integration Map
Primary Objective: Define the correct implementation strategy for completing the Rora MVP by making Self-Verse production-grade across the entire Rora platform, not only inside the `/verse/:slug` runtime.

---

# 0. Executive Summary

Rora’s Self-Verse system is no longer an isolated recipe/compiler feature. It now touches:

* Verse creation and builder catalog
* Runtime entry and routing
* Identity and subaccounts
* Membership
* Main feed
* Main settings
* Recommendations
* Events and learning
* Profile activity
* Friend activity
* Saved content
* Public share routing
* Inbox and invite routing
* Look Into messaging
* Moderation
* Owner control room
* Support service catalog
* Analytics and scale readiness
* Privilege/admin portal

The previous recipe-focused strategy was directionally correct but incomplete. The new platform integration audit proves that building five more recipes before fixing instance-native platform contracts would multiply the repair surface.

The most important correction:

```txt
Do not scale recipe count until Rora stops collapsing self-verse instances into legacy verse keys.
```

A Self-Verse is not production-grade merely because it compiles, creates starter resources, hydrates recipe state, and works inside its own Verse runtime.

A Self-Verse is production-grade only when the whole Rora platform treats it as a real independent instance.

Final MVP definition:

```txt
Rora MVP is complete when users can create an independent Verse from each of the 6 archetypes, invite others, use the recipe-specific features, and have that Verse behave correctly across Main, identity, feed, settings, share, saved content, inbox, messaging, events, recommendations, moderation, owner controls, support systems, analytics, and re-entry.
```

---

# 1. Current Verified State

## 1.1 Archetypes

Compiler archetypes:

| Archetype            | Current Recipe Status                                               |
| -------------------- | ------------------------------------------------------------------- |
| `chat_community`     | Has real recipe: `channel_hub`                                      |
| `hybrid_club`        | Live data shows `aesthetic_club`; must be audited/promoted/migrated |
| `media_social`       | Missing production-grade recipe                                     |
| `boards_collections` | Missing production-grade recipe                                     |
| `editorial_journal`  | Missing production-grade recipe                                     |
| `gallery_showcase`   | Missing production-grade recipe                                     |

Original planned recipe set:

| Archetype            | Planned Recipe      |
| -------------------- | ------------------- |
| `chat_community`     | `channel_hub`       |
| `hybrid_club`        | `living_room`       |
| `media_social`       | `discovery_loop`    |
| `boards_collections` | `reference_library` |
| `editorial_journal`  | `reader`            |
| `gallery_showcase`   | `showcase_wall`     |

Correction from latest audit:

`hybrid_club` cannot blindly proceed as `living_room` until `aesthetic_club` is audited.

`aesthetic_club` may be:

1. a real but undocumented recipe,
2. a legacy self-verse recipe,
3. a recipe-like label without full runtime,
4. the actual MVP candidate for `hybrid_club`,
5. or a recipe that should be renamed/aliased/migrated into `living_room`.

Decision required before hybrid recipe work begins.

---

## 1.2 Live Verse Inventory

Live production shows:

* `verses` total: 18
* predefined verses: 4
* self-verses: 14
* active self-verses: 14
* self-verses with archetype `hybrid_club`: 8
* self-verses with archetype `chat_community`: 6
* self-verses with recipe `aesthetic_club`: 9
* self-verses with recipe `channel_hub`: 5

Important consequence:

Rora already has multiple same-template/self-verse cases. One live user has 7 active `aesthetic_club` self-verse instances.

Therefore, platform logic must not collapse by `versetype`, `verseKey`, or template key.

---

## 1.3 Strongest Completed Foundation

The strongest completed areas are:

* Instance-native identity is mostly established.
* Self-verse seats are keyed by `(user_id, verse_id)`.
* `verse_memberships.subaccount_id` links membership to a specific subaccount.
* `/verse/:slug` can resolve a numeric verse instance.
* Frontend can pass `state.verseId`.
* Runtime routes can consume `(userId, verseType, verseId, mode)` through `req.verseCtx`.
* Builder/control plane is self-verse aware.
* Share routing can carry `verseSlug`, `verseId`, and `defaultSurface`.
* Owner control room and support catalog are conceptually strong.

---

## 1.4 Weakest Platform Dependencies

The weakest platform areas are:

* Main feed/content delivery still begins from `versetype`.
* Recommendation scoring is still largely key-first.
* Event learning and activity are still key-first.
* Main settings are mostly legacy-keyed in production.
* Look Into summaries carry instance data, but thread read/send actions still resolve by `(user_id, versetype)`.
* Analytics/support assumes columns that do not match live storage.
* Live self-verse traffic is low, hiding runtime bugs.
* Channel Hub has recipe infrastructure but not live-proofed channel-scoped, recipe-stamped chat traffic.

---

# 2. Strategic Correction

The strategy must shift from:

```txt
Harden Channel Hub
→ Extract primitives
→ Build 5 recipes
```

to:

```txt
Repair instance identity
→ Establish canonical instance reference
→ Make platform consumers instance-native
→ Fix analytics/support telemetry
→ Harden Channel Hub as full-platform reference
→ Resolve aesthetic_club/living_room
→ Build remaining recipes one at a time
```

The recipe system should not expand until the platform can reliably distinguish two self-verses with the same template key.

---

# 3. Non-Negotiable Architecture Principle

Self-Verses are independent social systems.

A self-verse instance must be identified primarily by `verseId`, not by `verseType`.

For predefined legacy verses:

```txt
verseKey / versetype fallback may remain acceptable.
```

For self-verses:

```txt
verseId is required.
```

If any subsystem receives only `verseType`, it is not fully self-verse safe.

---

# 4. Canonical Instance Reference Object

Rora needs one canonical instance reference object used across backend and frontend.

Recommended shape:

```js
{
  verseId,
  verseKey,
  slug,
  isPredefined,
  defaultSurface,
  subaccountId,
  membershipId,
  recipeKey,
  recipeInstanceId,
  archetype,
  ownerUserId
}
```

For predefined verses:

```txt
verseId may be nullable in legacy contexts.
```

For self-verses:

```txt
verseId must be present.
slug should be present.
defaultSurface should be present.
subaccountId should be present when viewer-specific identity is needed.
recipeKey and recipeInstanceId should be present when recipe runtime exists.
```

This object should become the shared coordinate for:

* Main hub
* Main feed
* joined list
* settings
* recommendations
* events
* saved content
* share payloads
* inbox events
* activity cards
* Look Into
* moderation
* support/analytics
* owner control
* recipe runtime

---

# 5. Updated Global Primitive Strategy

The previous global primitive model was recipe/runtime-focused.

The new architecture needs two primitive classes:

1. Platform instance primitives
2. Recipe/runtime primitives

---

## 5.1 Platform Instance Primitives

These primitives are mandatory before large-scale recipe expansion.

### 5.1.1 Instance Reference Primitive

Purpose:

* Define canonical self-verse identity payload.
* Prevent inconsistent field naming.
* Ensure every platform payload can point to a specific instance.

Used by:

* Main
* share
* saved content
* inbox
* recommendations
* profile activity
* Look Into
* support
* owner control
* recipe runtime

---

### 5.1.2 Instance Resolver Primitive

Purpose:

Resolve canonical instance reference from:

* `verseId`
* slug
* `subaccountId`
* membership row
* invite token
* share payload
* saved nav target
* inbox action payload

Rules:

* If `verseId` exists, resolve by `verseId`.
* If only slug exists, resolve slug to `verseId`.
* If only `subaccountId` exists, resolve through subaccount.
* If only `verseKey` exists and target is predefined, legacy fallback is allowed.
* If only `verseKey` exists and target is self-verse, return unsafe/ambiguous rather than guessing.

---

### 5.1.3 Instance Routing Primitive

Purpose:

Generate correct route targets.

Self-verse target should prefer:

```txt
/verse/:slug with state.verseId
```

or equivalent platform-supported deep link.

Should include:

* slug
* verseId
* defaultSurface
* optional focus target
* optional resource target

No self-verse route should depend only on `/verse/:verseKey`.

---

### 5.1.4 Membership Invariant Primitive

Purpose:

Protect identity correctness.

Required invariant:

```txt
verse_memberships.verse_id === verse_sub_accounts.verse_id
```

For active self-verse memberships:

* membership must have `subaccount_id`
* subaccount must exist
* subaccount must be active
* subaccount must point to the same `verse_id`
* no fallback to `(user_id, versetype)` should occur once `verseId` is known

Current live issue:

* 3 active membership/subaccount mismatches exist.

These must be repaired before scaling.

---

### 5.1.5 Main Settings Preference Primitive

Purpose:

Make default, pinned, and favourite verses instance-native.

Current issue:

Production mostly stores legacy keys:

* rows with `defaultVerseId`: 1
* rows with non-empty `favouriteVerseIds`: 0
* rows with non-empty `quickSwitchPinnedVerseIds`: 0
* rows with legacy `defaultVerse`: 37

Required behavior:

For predefined verses:

```txt
legacy key settings may remain.
```

For self-verses:

```txt
default/pinned/favourite must use verseId.
```

Test:

A user with two same-template self-verses can pin/favourite/default them independently.

---

### 5.1.6 Main Feed Aggregation Primitive

Purpose:

Deliver Main feed content by joined self-verse instances, not template keys.

Current issue:

`contentDeliveryService.getJoinedVerseFeed()` reads joined subaccounts by `versetype`, queries posts by `verse_type`, and builds `/verse/${verseKey}` URLs.

Required behavior:

For self-verses:

* load joined memberships with `verse_id`
* query posts by numeric `verse_id` or joined subaccount IDs
* preserve subaccount identity
* deep link by slug/defaultSurface/verseId
* privacy/follow maps must include instance coordinates

Test:

A user joins two same-template self-verses. Each has different posts. Main feed must not merge them.

---

### 5.1.7 Event Context Primitive

Purpose:

All platform events must carry instance context.

Current issue:

`verseEventService.recordEvent()` is key-first.

Live data:

* `verse_hub_events`: 496 rows, 0 with `verseId` or slug
* `user_verse_activity_events`: 307 rows, 0 with `verseId` or slug

Required event shape:

```js
{
  verseKey,
  verseId,
  slug,
  isPredefined,
  defaultSurface,
  recipeKey,
  recipeInstanceId,
  archetype,
  subaccountId,
  eventType,
  surface,
  context
}
```

For predefined verses:

```txt
verseKey-only events may remain valid.
```

For self-verses:

```txt
verseId must be present.
```

---

### 5.1.8 Activity Projection Primitive

Purpose:

Profile activity and friend activity must route to the correct instance.

Required behavior:

Activity cards should carry:

* verseId
* slug
* defaultSurface
* verseKey/templateKey
* recipeKey when available
* resource/focus target when available

Profile/friend activity must not collapse same-template self-verses.

---

### 5.1.9 Saved/Share Target Primitive

Purpose:

Saved content and share payloads must deep link back to the exact instance.

Share is already relatively strong.

Saved content currently stores:

* source_verse_key
* source_subaccount_id
* nav_target

Live saved rows have `navTarget.params.verseId`, but no self-verse saved rows are live-proven.

Required behavior:

Saved content from self-verses must store:

* source verseId
* source slug
* defaultSurface
* source subaccountId
* resource/focus target
* recipe/resource type if available

---

### 5.1.10 Inbox Target Primitive

Purpose:

Invite and notification events must route by self-verse instance.

Required behavior:

Inbox event payloads involving self-verses should carry:

* verseId
* slug
* defaultSurface
* invite token if applicable
* action payload
* focus target

Live issue:

* `verse_invite_received` inbox rows are currently 0.

This flow must be proven before MVP.

---

### 5.1.11 Look Into Identity Primitive

Purpose:

Look Into and DM actions must resolve identities by instance.

Current issue:

Look Into summaries are partially instance-aware, but thread preview/send still resolve current subaccount by `(user_id, versetype)`.

Required behavior:

If `verseId` exists:

* preview resolves viewer subaccount by `(user_id, verse_id)`
* send resolves sender subaccount by `(user_id, verse_id)`
* thread member identity preserves instance coordinates

Test:

A user in two same-template self-verses can send/read from the correct identity in each.

---

## 5.2 Recipe Runtime Primitives

These remain necessary.

### Setup Checklist Primitive

Owner readiness tasks.

### Resource Origin Primitive

Tracks:

* `recipe_instance_id`
* `recipe_origin_key`
* `recipe_origin_kind`
* starter vs owner-created resource
* drift detection

### Recipe State Primitive

Returns:

* recipe identity
* generated resources
* drift
* setup tasks
* permissions
* support state
* moderation state
* analytics summary
* unavailable reasons

### Permission / Visibility Primitive

Controls:

* view
* join
* post
* edit
* invite
* moderate
* owner actions

### Audit Primitive

Tracks:

* owner changes
* resource creation/deletion
* setup completion
* support attachment changes
* moderation actions

### Moderation Primitive

Handles:

* reports
* actions
* queue counts
* owner visibility
* Rora assist handoff

### Moderation Subject Registry

Every recipe must define valid moderation subjects.

Examples:

* channel message
* post
* board item
* showcase item
* article
* media post
* comment
* resource card

Each subject must validate ownership by `verseId`.

### Analytics Counter Primitive

Generic counters:

* members
* resources
* activity
* invites
* posts/messages/items
* last activity
* unavailable reasons

### Telemetry Adapter Primitive

Recipe-specific telemetry layer.

Every recipe must define how activity is counted for that recipe.

Example:

```js
{
  recipeKey,
  activityCounters(),
  resourceCounters(),
  moderationCounters(),
  memberCounters(),
  scaleSignals(),
  unavailableReasons()
}
```

This is mandatory because different recipes store activity differently.

### Support Attachment Primitive

Controls:

* support service registry
* auto/opt-in/requested/view-only/future/unavailable modes
* owner-visible support state
* attach/detach/request action
* audit events

### Collection / Resource Primitive

Shared resource model for:

* boards
* reference cards
* showcase items
* articles
* media objects
* featured/pinned resources

### Media Object Primitive

Handles:

* images
* videos
* links
* thumbnails
* media metadata
* content delivery hooks

### Interaction Primitive

Handles:

* reactions
* saves
* comments
* lightweight engagement counts

### Search Index Hook Primitive

Handles:

* indexable objects
* indexing eligibility
* requested/active/unavailable state
* support service integration

### Recommendation Hook Primitive

Handles:

* recommendation eligibility
* feed candidates
* ranking inputs
* unavailable/future state

### Publishing Primitive

Used by `editorial_journal / reader`.

Handles:

* drafts
* published posts/articles
* edits
* featured articles
* reader interactions

### Feed Primitive

Used by `media_social / discovery_loop`.

Handles:

* feed ordering
* loops/categories
* feed item serialization
* pagination
* interaction state

---

# 6. Updated Support System Strategy

Rora support systems are Rora-owned managed services lent to individual Verses.

They are not owned by the Verse.

They must be represented honestly.

Support services include:

* platform safety floor
* policy enforcement
* content delivery
* operational telemetry
* spec upgrades
* admin intervention
* identity verification
* moderation pipeline
* abuse review queue
* search index
* recommendation engine
* federation feed
* scale health support
* analytics insights
* media embedding
* monetization ads

---

## 6.1 Support Service Contract

Each support service must define:

```js
{
  serviceKey,
  displayName,
  implementationStatus,
  attachmentMode,
  eligibilityRules,
  requiredCapabilities,
  ownerDescription,
  unavailableReason,
  attachAction,
  detachAction,
  requestAction,
  telemetryOutput,
  auditEvents
}
```

---

## 6.2 Attachment Modes

Use these modes:

### `auto`

Automatically attached to eligible Verses.

Examples:

* platform safety floor
* policy enforcement
* content delivery
* operational telemetry

### `opt_in`

Owner can enable.

Examples:

* moderation assist
* analytics insights
* media embedding

### `requested`

Owner can request, Rora may approve/provision.

Examples:

* search index
* recommendation engine
* federation feed
* scale health support

### `view_only`

Visible but controlled by Rora.

Examples:

* admin intervention
* spec upgrades

### `future`

Declared but not usable.

Examples:

* scale health support if not implemented
* analytics insights if not implemented
* media embedding if not implemented

### `unavailable`

Disabled or unsupported.

Example:

* monetization ads

---

## 6.3 Telemetry Correction

Current issue:

`verseAnalyticsService` counts `verse_chat_messages` by `verse_id`, but live `verse_chat_messages` are room-scoped.

Therefore, analytics must not assume one universal schema.

Required fix:

Analytics must use recipe telemetry adapters.

Example Channel Hub counting:

```txt
messages:
  verse_chat_messages
  joined through room_id → verse_chat_rooms.verse_id

channel-scoped messages:
  verse_chat_messages.channel_id is not null

recipe-stamped messages:
  verse_chat_messages.recipe_instance_id is not null
```

For each recipe, telemetry must answer:

* what counts as activity?
* what counts as a resource?
* what counts as member engagement?
* what counts as moderation pressure?
* what scale signals exist?
* what metrics are unavailable and why?

---

## 6.4 Scale Health Support

Do not fake autoscaling.

MVP scale health support should report posture, not claim autonomous scaling.

Suggested scale posture states:

```txt
small_and_healthy
growing_no_intervention
watch_recommended
support_recommended
overloaded
unknown_due_to_partial_telemetry
```

Inputs:

* member count
* active member count
* invite growth
* resource count
* posts/messages/items per day
* errors if available
* latency if available
* moderation queue size
* storage/media pressure
* suspicious activity flags
* support eligibility

Owner control should explain unknowns.

---

# 7. Updated Recipe Maturity Standard

A recipe is production-grade only if it satisfies all layers below.

---

## 7.1 Catalog Contract

Each recipe must have:

* backend-owned catalog entry
* archetype mapping
* recipe key
* name
* description
* supported modes
* supported variants
* supported starters
* default mode/variant/starter
* design controls
* preview metadata
* support requirements
* no false warnings from its own defaults

---

## 7.2 Compiler Contract

Each recipe must compile into a manifest containing:

* `manifest.recipe.key`
* `manifest.recipe.archetype`
* `manifest.recipe.variant`
* `manifest.recipe.mode`
* `manifest.recipe.starter`
* default surface
* route layout
* region/block model
* behavior policy
* resource plan
* support requirements
* design tokens
* validation result

---

## 7.3 Persistence Contract

Recipe creation must persist:

* `verse_recipe_instances` row
* recipe identity
* archetype
* mode
* variant
* starter
* owner
* starter resources
* origin stamps
* setup tasks
* audit events

Starter resources must be live rows, not just manifest decorations.

---

## 7.4 Runtime Contract

Recipe runtime must expose:

* recipe state
* generated resources
* drift state
* owner/member permissions
* setup tasks
* support attachment state
* moderation summary
* analytics summary
* unavailable metric reasons
* empty states
* resource counts

---

## 7.5 Platform Contract

Each recipe must define:

* Main feed artifacts
* share targets
* saved content targets
* inbox targets
* event payloads
* profile activity projections
* recommendation hooks
* Look Into behavior, if applicable
* moderation subject registry
* support service requirements
* telemetry adapter

---

## 7.6 Owner Contract

Owner must be able to:

* complete setup
* invite/share
* manage resources
* manage access policy
* view members
* see moderation state
* see support system state
* see analytics/readiness state
* see audit events
* understand unavailable metrics

---

## 7.7 Member Contract

Member must be able to:

* enter the Verse
* join or request access
* receive/use invite
* land on correct default surface
* see starter resources
* use core recipe feature
* interact where allowed
* return later with state preserved

---

## 7.8 Testing Contract

Each recipe must have:

* compiler contract test
* catalog contract test
* persistence test
* runtime serialization test
* owner journey browser test
* member journey browser test
* invite/share test
* Main feed instance test
* saved/share route test
* event instance-context test
* moderation ownership test
* support telemetry test
* mobile/tablet/desktop smoke test

---

# 8. Expanded Universal MVP Gate

Old gate:

```txt
create → seed → hydrate → invite → join → use core feature → owner control → support visibility → moderation visibility → analytics visibility → re-entry
```

New gate:

```txt
create
→ seed
→ hydrate
→ enter by slug/verseId
→ invite
→ inbox/notification target works
→ join with correct subaccount
→ use core recipe feature
→ Main feed displays correct instance content
→ settings/default/pin/favourite work by instance
→ share route returns to correct instance
→ saved content returns to correct instance
→ event learning records instance context
→ profile/friend activity carries instance context
→ Look Into resolves correct instance identity when applicable
→ owner controls work
→ moderation validates resource ownership by verseId
→ support telemetry is truthful
→ analytics counts match live storage
→ re-entry preserves state
```

A recipe cannot be considered MVP-ready until this gate passes.

---

# 9. Implementation Plan

---

## Phase 0: Freeze Truth, Repair Identity, and Audit `aesthetic_club`

### Objective

Create a clean baseline before adding more recipe complexity.

### Tasks

1. Mark latest audits as source-of-truth:

   * Self-Verse Recipe MVP Current-State Audit
   * Self-Verse Platform Integration Map

2. Repair active membership/subaccount mismatches:

   * find all active memberships with `subaccount_id`
   * verify subaccount exists
   * verify `membership.verse_id === subaccount.verse_id`
   * repair or quarantine mismatches

3. Add repeatable invariant script:

   * active self-verse membership must have subaccount
   * self-verse subaccount must have verse_id
   * membership/subaccount verse_id must match
   * no active self-verse membership should route through legacy fallback

4. Audit `aesthetic_club`:

   * where it is defined
   * whether catalog exposes it
   * whether compiler knows it
   * whether runtime knows it
   * whether recipe instance rows treat it as real
   * whether live self-verses depend on it
   * whether it has resources/setup/support/runtime state
   * whether it should become official `hybrid_club` MVP recipe

### Exit Criteria

* No active membership/subaccount mismatches.
* `aesthetic_club` decision is documented:

  * promote,
  * migrate,
  * alias,
  * rename,
  * or freeze as legacy.

---

## Phase 1: Canonical Instance Reference Layer

### Objective

Create one canonical object and resolver path for self-verse instance identity.

### Backend Tasks

1. Add canonical instance reference serializer.
2. Add resolvers by:

   * verseId
   * slug
   * subaccountId
   * membership
   * invite token
   * share payload
3. Ensure all self-verse references include:

   * verseId
   * slug
   * defaultSurface
   * archetype
   * recipeKey when available
   * recipeInstanceId when available
4. For ambiguous self-verse key-only payloads, return unsafe/ambiguous instead of guessing.

### Frontend Tasks

Create shared normalizer for:

* joined list
* hub rows
* share payloads
* saved content
* inbox events
* activity cards
* recommendation cards
* Look Into summaries
* owner control rows

### Exit Criteria

All platform payloads that point to a self-verse can be normalized into the canonical instance reference object.

---

## Phase 2: Main Platform Instance-Native Pass

### Objective

Stop Main from collapsing self-verses into legacy keys.

### 2.1 Main Feed

Fix `contentDeliveryService.getJoinedVerseFeed()`.

Required behavior:

* load joined memberships with verse_id
* load self-verse subaccounts by verse_id
* query self-verse posts by numeric `verse_id` or `verse_subaccount_id`
* keep predefined fallback by `verse_type`
* build route using slug/defaultSurface/verseId
* privacy maps must include instance identity

Test:

A user joins two self-verses with the same template key. Each has unique posts. Main feed separates and routes them correctly.

---

### 2.2 Main Settings

Fix default, pinned, favourite behavior.

Required:

* self-verses use `defaultVerseId`
* self-verses use `favouriteVerseIds`
* self-verses use `quickSwitchPinnedVerseIds`
* legacy key fallback only for predefined verses
* migrate/backfill where possible

Test:

A user can pin/favourite/default two same-template self-verses independently.

---

### 2.3 Recommendations

Current recommender is key-first.

Required model:

```txt
template-level learning:
  archetype/template affinity

recipe-level learning:
  recipe quality and preference

instance-level learning:
  actual user-created Verse engagement
```

Tasks:

* preserve template stats for cold start
* add instance-aware candidate identity
* recommendations should not dedupe same-template self-verses
* ranking should support verseId when present
* recommendation cards should carry canonical instance reference

Test:

Two same-template self-verses can both appear as separate candidates when relevant.

---

### 2.4 Events and Learning

Upgrade `verseEventService.recordEvent()`.

Required:

* accept `verseId`
* accept slug/defaultSurface
* accept recipeKey/recipeInstanceId/archetype
* write instance context into event rows
* profile activity rows include instance context
* friend activity rows include instance context
* dwell cross-write uses Mode 2 subaccount lookup when `verseId` exists

Test:

Self-verse event produces `context.verseId` and routes back to the correct instance.

---

### 2.5 Saved Content

Required:

Saved content from a self-verse must store:

* source verseId
* source slug
* defaultSurface
* source subaccountId
* resource/focus target
* recipe/resource type when available

Test:

Save content from two same-template self-verses. Each saved item returns to the correct instance.

---

### 2.6 Inbox / Invite Events

Required:

Invite and notification payloads must carry:

* verseId
* slug
* defaultSurface
* invite token
* action payload
* focus target

Test:

A user receives an invite to a self-verse and enters the exact correct instance.

### Exit Criteria For Phase 2

A user with two same-template self-verses can use Main without any merge/misroute in:

* feed
* settings
* recommendations
* events
* saved content
* inbox/invites
* activity

---

## Phase 3: Look Into / Messaging Instance Pass

### Objective

Make Look Into and messaging actions resolve by instance, not template key.

### Tasks

1. Preserve current instance-aware summary behavior.
2. Update thread preview to resolve viewer subaccount by `verseId` when present.
3. Update send action to resolve sender subaccount by `verseId` when present.
4. Ensure DM thread members preserve self-verse instance identity.
5. Ensure same-template self-verses do not share or confuse messaging identity.

### Exit Criteria

A user who belongs to two same-template self-verses can preview/send messages from the correct self-verse identity.

---

## Phase 4: Analytics, Support, and Scale Telemetry Pass

### Objective

Make support readiness truthful and aligned with live storage.

### Tasks

1. Fix `verseAnalyticsService` to stop assuming `verse_chat_messages.verse_id` if live schema is room-scoped.
2. Add recipe telemetry adapter contract.
3. Implement Channel Hub telemetry adapter.
4. Add generic telemetry fallback for base/legacy self-verses.
5. Expose unavailable metric reasons.
6. Owner control should show:

   * attached support services
   * partial services
   * unavailable services
   * future services
   * scale posture
   * unknown telemetry reasons
7. Support catalog should consume real telemetry adapters where available.

### Exit Criteria

Owner control room can truthfully answer:

```txt
Is this Verse ready to host users?
What support systems are attached?
What systems are partial?
What systems are unavailable?
What activity exists?
What scale risks exist?
What is unknown?
```

No fake readiness labels.

---

## Phase 5: Harden Channel Hub As Full-Platform Reference Recipe

### Objective

Make `chat_community / channel_hub` the canonical production-grade recipe.

### Tasks

1. Prove HTTP send/fetch/re-entry through real runtime.
2. Create real channel-scoped messages.
3. Stamp messages with `recipe_instance_id` or document why not and implement migration plan.
4. Fix navigation design-control warnings.
5. Polish owner-facing channel CRUD.
6. Prove read/unread UI quality.
7. Prove pins/rules flow.
8. Prove access request flow.
9. Prove moderation report/action flow.
10. Add recipe telemetry adapter.
11. Verify Main feed/activity routing.
12. Verify share/saved routing.
13. Verify owner analytics/support state.
14. Verify mobile/tablet/desktop.
15. Update stale docs.

### Exit Criteria

Channel Hub passes the expanded universal MVP gate.

---

## Phase 6: Resolve Hybrid Club MVP Recipe

### Objective

Decide whether the MVP recipe for `hybrid_club` is `aesthetic_club`, `living_room`, or a migration/alias between them.

### Decision Rules

If `aesthetic_club` is real and useful:

```txt
Promote it into the official hybrid_club MVP recipe.
```

If `aesthetic_club` is legacy but close:

```txt
Migrate, rename, or alias it into living_room.
```

If `aesthetic_club` is broken/scaffold-only:

```txt
Freeze as legacy and build living_room cleanly.
```

If live user data depends on it:

```txt
Do not delete or orphan it.
Provide compatibility/migration.
```

### Exit Criteria

`hybrid_club` has exactly one official MVP recipe path, and existing live self-verses are not abandoned.

---

## Phase 7: Build Remaining Recipes One At A Time

### Recommended Order

1. `chat_community / channel_hub`
2. `hybrid_club / aesthetic_club` or `living_room`
3. `gallery_showcase / showcase_wall`
4. `boards_collections / reference_library`
5. `editorial_journal / reader`
6. `media_social / discovery_loop`

Reason:

* Channel Hub is the reference recipe.
* Hybrid Club already has live usage and must be resolved early.
* Showcase Wall establishes media/resource primitives.
* Reference Library establishes collection/search/resource depth.
* Reader establishes publishing.
* Discovery Loop comes last because media feed/recommendation complexity is highest.

---

# 10. Recipe Definitions

---

## 10.1 `chat_community / channel_hub`

Purpose:

Structured chat community with rooms, channels, member rail, setup tasks, moderation, pins, access controls, and owner controls.

Core resources:

* rooms
* channels
* channel messages
* pins/rules
* access requests
* read markers
* setup tasks

MVP proof:

A member joins, sends a channel-scoped message, re-enters, sees correct channel state, and owner sees correct activity/support/moderation state.

---

## 10.2 `hybrid_club / aesthetic_club` or `living_room`

Purpose:

Flexible social club space combining lightweight posts, shared discussion, featured objects, member presence, and room-like gathering.

Core resources:

* club feed/posts
* featured objects
* comments/reactions
* member rail
* announcements/pins
* optional zones/rooms

MVP proof:

Member joins, posts/replies/reacts, owner features/pins an item, Main/feed/share/activity route to the correct instance.

---

## 10.3 `gallery_showcase / showcase_wall`

Purpose:

Visual showcase Verse for art, projects, products, builds, portfolios, or curated visual collections.

Core resources:

* showcase items
* sections/collections
* featured item/wall
* item detail
* comments/reactions/saves
* owner curation

MVP proof:

Owner creates showcase item, member views/reacts/comments/saves, owner features/reorders, Main/share/saved route correctly.

---

## 10.4 `boards_collections / reference_library`

Purpose:

Structured knowledge/resource library where members collect, organize, discuss, and retrieve resources.

Core resources:

* boards
* collections
* resource cards
* tags
* notes/comments
* saves
* optional search support

MVP proof:

Owner creates resource, member saves/comments, owner organizes/pins, search support state is visible and honest.

---

## 10.5 `editorial_journal / reader`

Purpose:

Publishing-focused Verse for articles, essays, logs, journals, updates, or serialized writing.

Core resources:

* articles/posts
* sections/issues
* draft/published state if feasible
* featured article
* comments/reactions/saves

MVP proof:

Owner publishes article, member reads/interacts/saves, owner edits/features, activity/share/saved route to correct instance.

---

## 10.6 `media_social / discovery_loop`

Purpose:

Media-first discovery Verse built around posts, clips/images/links, loops/categories, feed browsing, reactions, saves, and optional recommendations.

Core resources:

* media posts
* discovery feed
* loops/categories
* comments/reactions/saves
* moderation subjects
* recommendation/search hooks

MVP proof:

Member views or creates media post, feed updates, interactions persist, recommendation/search support state is honest, moderation works.

---

# 11. Recipe Scaffold

Every recipe should follow a standard structure.

Suggested structure:

```txt
recipe/
  catalog.cjs
  compileOverlay.cjs
  defaults.cjs
  variants.cjs
  starters.cjs
  designControls.cjs
  resourcePlan.cjs
  seedResources.cjs
  serializeRecipeState.cjs
  setupTasks.cjs
  supportRequirements.cjs
  telemetryAdapter.cjs
  moderationSubjects.cjs
  platformTargets.cjs
  analyticsSummary.cjs
  tests/
    catalogContract.test
    compilerContract.test
    instancePersistence.test
    runtimeState.test
    ownerJourney.test
    memberJourney.test
    platformRouting.test
    supportTelemetry.test
```

Every recipe must answer:

* What does this Verse do?
* What rows are created at creation?
* What resources are starter-generated?
* What runtime tables are read/written?
* What can owner do?
* What can member do?
* What Main feed artifacts exist?
* What share targets exist?
* What saved targets exist?
* What events are emitted?
* What recommendation hooks exist?
* What moderation subjects exist?
* What support services attach?
* What telemetry adapter counts activity?
* What metrics are unavailable and why?

---

# 12. Data Model Strategy

Avoid creating separate tables for every recipe unless truly necessary.

Preferred shared substrate for non-chat recipes:

```txt
verse_resources
  id
  verse_id
  recipe_instance_id
  resource_type
  origin_key
  origin_kind
  title
  body
  metadata_json
  visibility
  created_by
  created_at
  updated_at

verse_resource_groups
  id
  verse_id
  recipe_instance_id
  group_type
  title
  metadata_json
  order_index

verse_resource_interactions
  id
  verse_id
  resource_id
  user_id
  interaction_type
  metadata_json
  created_at

verse_resource_comments
  id
  verse_id
  resource_id
  user_id
  body
  status
  created_at
```

Channel Hub may continue using specialized chat tables because chat has special behavior.

Other recipes should reuse resource primitives unless unique behavior justifies specialized tables.

This prevents Rora from becoming six different products stapled together by hope.

---

# 13. Frontend Strategy

Avoid six custom frontends.

Use a shared recipe shell with recipe-specific blocks.

Suggested model:

```txt
RecipeShell
  ├── RecipeHeader
  ├── RecipeNavigation
  ├── RecipeHome
  ├── RecipeResourceView
  ├── RecipeActionPanel
  ├── OwnerControls
  ├── SupportStatusPanel
  ├── EmptyState
  ├── LoadingState
  └── ErrorState
```

Each recipe provides:

* route model
* default surface
* resource card components
* action definitions
* owner controls
* empty states
* mobile layout behavior

Required UI rules:

* mobile must work
* invite/share must work
* empty states must be intentional
* owner controls must not leak to members
* unavailable support systems must not crash UI
* unsupported metrics render as unavailable with explanation

---

# 14. Owner Control Room Strategy

Owner control room should become universal across recipes.

It should show:

```txt
Verse readiness:
- recipe resources seeded
- setup tasks complete
- invite link ready
- members
- activity
- moderation assist state
- support services attached/requested/unavailable
- telemetry status
- scale posture
- unknowns
```

Owner must always be able to answer:

1. Is my Verse ready to invite people?
2. What is missing?
3. Who can access it?
4. What resources exist?
5. What happened recently?
6. Is moderation active?
7. What Rora systems support this Verse?
8. Is this Verse healthy?
9. What is unknown or unavailable?

---

# 15. Verification Strategy

Testing must be layered.

---

## 15.1 Invariant Tests

Required:

* membership/subaccount integrity
* same-template self-verse separation
* no unsafe legacy fallback when verseId exists

---

## 15.2 Compiler Tests

For each recipe:

* catalog exposes recipe
* compile preview succeeds
* manifest includes recipe identity
* default mode/variant/starter compile
* defaults do not generate false warnings
* resource plan is valid

---

## 15.3 Persistence Tests

For each recipe:

* create Verse
* recipe instance row exists
* starter resources exist
* resources are origin-stamped
* setup tasks exist
* audit events exist

---

## 15.4 Runtime Tests

For each recipe:

* recipe-state endpoint works
* generated resources serialize
* support state serializes
* moderation state serializes
* analytics summary serializes
* empty state works
* drift state works

---

## 15.5 Platform Tests

For each recipe:

* Main feed routes by instance
* settings default/pin/favourite work by instance
* share payload routes by slug/verseId
* saved content routes by slug/verseId
* inbox invite routes by slug/verseId
* event learning records instance context
* profile/friend activity carries instance context
* recommendations do not collapse same-template instances

---

## 15.6 Browser Tests

For each recipe:

* owner creates Verse
* owner lands in usable recipe
* owner sees setup
* owner invites member
* member joins
* member uses core feature
* owner sees activity
* share/save works
* moderation path works
* mobile viewport works

---

## 15.7 Live-Like Tests

For each recipe:

* real HTTP APIs
* owner account
* member account
* create resources
* verify database rows
* verify re-entry persistence
* verify correct instance routing

---

# 16. Greenlight Criteria For Auditor Agent

The strategy is greenlit only if all of the following are true or explicitly accepted as deferred with safe containment.

---

## 16.1 Identity Greenlight

* No active membership/subaccount mismatches.
* Self-verse identity resolves by `verseId`.
* Same-template self-verses do not collapse.
* Legacy fallback is blocked when `verseId` exists.

---

## 16.2 Routing Greenlight

* `/verse/:slug` resolves correct instance.
* Frontend passes/preserves `state.verseId`.
* Share/saved/inbox/activity links route to correct instance.
* Default surface is respected.

---

## 16.3 Main Greenlight

* Main feed queries self-verse content by instance.
* Main settings store self-verse prefs by ID.
* Recommendations can represent same-template self-verses separately.
* Events and activity carry instance context.

---

## 16.4 Support Greenlight

* Analytics counts match live schema.
* Channel Hub telemetry works.
* Support catalog does not lie.
* Owner control shows unknown/unavailable metrics honestly.
* Scale readiness is posture-based unless real scaling exists.

---

## 16.5 Recipe Greenlight

* Channel Hub passes expanded universal MVP gate.
* Hybrid Club recipe decision is resolved.
* Each new recipe has:

  * catalog
  * compiler
  * persistence
  * runtime
  * owner/member flow
  * platform targets
  * moderation subjects
  * telemetry adapter
  * support contract
  * tests

---

## 16.6 MVP Greenlight

Rora MVP is greenlit only when all 6 archetypes pass:

```txt
create
→ seed
→ hydrate
→ enter by slug/verseId
→ invite
→ inbox target
→ join with correct subaccount
→ use core feature
→ Main feed instance correctness
→ settings instance correctness
→ share/saved route correctness
→ event/activity instance context
→ Look Into correctness when applicable
→ owner controls
→ moderation ownership validation
→ support telemetry truthfulness
→ analytics live-schema correctness
→ re-entry
```

---

# 17. Audit Instructions For Powerful Agent

The audit agent should evaluate this strategy against the live system and answer:

## 17.1 Completeness Questions

1. Does this strategy cover every platform subsystem touched by Self-Verse?
2. Are any platform consumers missing?
3. Are any route domains missing?
4. Are any database tables missing?
5. Are any frontend surfaces missing?
6. Are any support systems missing?
7. Are any recipe runtime contracts missing?

---

## 17.2 Correctness Questions

1. Is `verseId` truly the correct primary coordinate for self-verses?
2. Are there any valid self-verse flows that cannot provide `verseId`?
3. Are there places where slug is safer than verseId?
4. Are there places where subaccountId should be primary?
5. Does the proposed canonical instance reference object contain too much, too little, or the wrong fields?
6. Does the proposed resolver strategy match the current codebase?

---

## 17.3 Risk Questions

1. What breaks if Main feed is converted to instance-first?
2. What breaks if recommendations become instance-aware?
3. What breaks if events require `verseId` for self-verses?
4. What migration/backfill is required for settings?
5. What migration/backfill is required for events/activity?
6. What migration/backfill is required for saved content?
7. What migration/backfill is required for chat messages?
8. What live data is unsafe to mutate?

---

## 17.4 Recipe Questions

1. Is `channel_hub` the correct reference recipe?
2. What exactly is `aesthetic_club`?
3. Should `aesthetic_club` become the `hybrid_club` MVP recipe?
4. Should `living_room` still be built?
5. Which recipe should be built next after Channel Hub?
6. Can non-chat recipes share a generic `verse_resources` substrate?
7. Which recipe truly needs specialized tables?
8. Which recipe has the highest integration risk?

---

## 17.5 Support/Telemetry Questions

1. Does `verseAnalyticsService` currently match live schema?
2. What is the correct way to count Channel Hub messages?
3. Should `verse_chat_messages` gain `verse_id`, or should analytics always join through rooms/channels?
4. What telemetry adapter interface is best?
5. What support metrics can be truthful today?
6. What support metrics must be marked partial/future/unavailable?

---

## 17.6 Final Auditor Output Requested

The audit agent should return:

```txt
Verdict:
  GREEN / YELLOW / RED

If GREEN:
  confirm this strategy is safe to implement.

If YELLOW:
  list blockers and required edits.

If RED:
  list critical incorrect assumptions and replacement strategy.

Required sections:
  - missed platform areas
  - incorrect assumptions
  - data migration risks
  - recipe order critique
  - support telemetry critique
  - MVP gate critique
  - exact implementation blockers
  - recommended revised order if different
```

---

# 18. Final Recommended Implementation Order

The final implementation order should be:

```txt
1. Freeze audits as baseline.
2. Repair identity/membership mismatches.
3. Audit and classify aesthetic_club.
4. Build canonical instance reference/resolver/normalizer.
5. Make Main feed/settings instance-native.
6. Make events/activity/recommendations instance-aware.
7. Fix saved/share/inbox target consistency.
8. Fix Look Into/message identity resolution.
9. Fix analytics/support telemetry against live schema.
10. Harden Channel Hub as full-platform reference.
11. Resolve hybrid_club official recipe path.
12. Build Showcase Wall.
13. Build Reference Library.
14. Build Reader.
15. Build Discovery Loop.
16. Run expanded MVP gate across all 6 archetypes.
17. Declare Self-Verse MVP complete only after all gates pass.
```

---

# 19. Final Strategic Position

The Self-Verse MVP is not a recipe-count problem.

It is an instance-native platform problem.

The correct goal is not:

```txt
Build six templates.
```

The correct goal is:

```txt
Make Rora capable of minting, routing, supporting, moderating, recommending, analyzing, and scaling independent user-created social systems.
```

Recipes are the visible product.

Instance-native platform correctness is the foundation.

Support systems are the safety net.

Telemetry is the truth layer.

Owner control is the command surface.

Main is the distribution layer.

If any of those collapse to legacy keys, the Self-Verse system is not production-grade.

Therefore, do not scale recipe count until instance routing, Main aggregation, events, support telemetry, and owner readiness are strong enough to carry multiple same-template self-verses without confusion.
