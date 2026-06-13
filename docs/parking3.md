```txt
# Rora Self-Verse MVP Audit Context Packet
# For Powerful Audit Agent

You are about to audit the attached Self-Verse Full MVP Completion Strategy against the live Rora codebase and platform behavior.

Your job is not to politely agree with the strategy.

Your job is to stress it against the actual system, find what is wrong, incomplete, risky, outdated, overcomplicated, under-specified, or strategically suboptimal, and return a hard verdict.

Assume the platform integration map and current-state reports are real-time and reflect the most recent known state.

You should read this context packet first, then read the full strategy document produced after it, then audit the strategy against the codebase and live platform realities.

---

# 1. High-Level Product Context

Rora is evolving from a normal social app into a platform that can mint independent user-created social systems called Self-Verses.

A Self-Verse is not just a themed room or template.

A Self-Verse is intended to behave like its own small social product, with:

- its own identity/membership layer,
- its own owner/admin controls,
- its own runtime features,
- its own recipe-specific resources,
- its own invite/share entry points,
- its own moderation and support posture,
- its own analytics/readiness state,
- and its own place inside the wider Rora platform.

The current MVP completion goal is:

Rora MVP is complete when a user can create one production-grade Self-Verse from each of the 6 archetypes, invite others, have members join, use the recipe-specific features, and have those Verses behave correctly across the entire Rora platform.

This means the MVP is not complete just because the recipe compiles.

It is not complete just because `/verse/:slug` opens.

It is not complete just because starter resources appear.

The MVP is complete only when Self-Verses are platform-real.

---

# 2. The 6 Archetypes And MVP Recipe Goal

The platform has 6 compiler archetypes:

1. `chat_community`
2. `hybrid_club`
3. `media_social`
4. `boards_collections`
5. `editorial_journal`
6. `gallery_showcase`

The original target was one production-grade recipe per archetype:

| Archetype | Target Recipe |
| --- | --- |
| `chat_community` | `channel_hub` |
| `hybrid_club` | `living_room` |
| `media_social` | `discovery_loop` |
| `boards_collections` | `reference_library` |
| `editorial_journal` | `reader` |
| `gallery_showcase` | `showcase_wall` |

However, live production data introduced an important correction:

- `chat_community` has real recipe instances through `channel_hub`.
- `hybrid_club` live data shows `aesthetic_club` recipe instances.
- It is not yet clear whether `aesthetic_club` is a real recipe, a legacy recipe label, an undocumented recipe, a scaffold, or the correct MVP candidate for `hybrid_club`.

You must audit `aesthetic_club` carefully.

Do not assume `living_room` should be built from scratch unless the codebase and live data support that decision.

---

# 3. Current Live State Summary

Known live production state from the latest audit:

## Verse Inventory

- total `verses`: 18
- predefined verses: 4
- self-verses: 14
- active self-verses: 14
- self-verses with archetype `hybrid_club`: 8
- self-verses with archetype `chat_community`: 6
- self-verses with recipe `aesthetic_club`: 9
- self-verses with recipe `channel_hub`: 5

Important:

One live user has 7 active `aesthetic_club` self-verse instances.

This proves same-template/self-verse multiplicity is not hypothetical.

Any platform logic that collapses self-verses by `versetype`, `verseKey`, or template key is unsafe.

---

# 4. Current Recipe State

## `chat_community / channel_hub`

Channel Hub is the only clearly real and structurally developed recipe.

It has:

- catalog identity,
- compiler overlay,
- recipe instance persistence,
- seeded rooms/channels,
- origin stamping,
- recipe-state hydration,
- owner setup tasks,
- read markers,
- moderation routes,
- analytics routes,
- audit routes,
- support visibility,
- access request/pin/suggested-channel paths.

But live data still shows:

- `verse_chat_messages`: 26 total
- messages with `channel_id`: 0
- messages with `recipe_instance_id`: 0
- messages joined to self-verse rooms: 0

So Channel Hub is structurally real but not fully live-proven as a production-grade channel-scoped recipe.

The strategy proposes making Channel Hub the reference recipe only after full-platform hardening.

Audit whether this is correct.

## Other Recipes

The other recipe paths are not yet confirmed as production-grade.

The strategy assumes that missing recipes should be built only after the platform becomes instance-native.

Audit whether any existing implementation already changes this assumption.

---

# 5. Platform Integration Reality

Self-Verse now touches much more than `verseArch`.

It connects to:

- `/verses` runtime and builder routes,
- `/rora/main`,
- `/api/share`,
- `/s` public share routes,
- identity and subaccount creation,
- memberships,
- Main feed,
- Main settings,
- recommendation service,
- event learning,
- profile activity,
- friend activity,
- saved content,
- Look Into messaging,
- inbox/notifications,
- moderation,
- owner control room,
- Rora support catalog,
- analytics services,
- privilege/admin portal.

This is the reason the strategy argues that recipe expansion must wait until instance-native platform correctness is established.

Your audit should specifically test whether that sequencing is correct.

---

# 6. Strongest Completed Foundation

The latest integration map says the strongest completed foundation is:

## Identity

Self-verse identity is mostly instance-native.

Self-verse seats are keyed by:

`(user_id, verse_id)`

and memberships link through:

`verse_memberships.subaccount_id`

Known relevant behavior:

- `identityModel.subAccCreation()` is dual-mode.
- If `verseId` is supplied and the target is not predefined, it delegates to self-verse identity creation.
- If `verseId` is absent or predefined, it preserves legacy `(user_id, versetype)` behavior.
- `createSelfVerseIdentity()` inserts/restores `verse_sub_accounts` keyed by `(user_id, verse_id)` and upserts `verse_memberships`.
- `verseModel.fetchSubAccountUser()` is dual-mode:
  - without `verseId`, it performs legacy lookup by `(user_id, versetype)`;
  - with `verseId`, it loads membership by `(user_id, verse_id)` and then loads `membership.subaccount_id`.

This is a strong boundary, but live data has 3 active membership/subaccount mismatches.

Those mismatches must be treated as important because many proposed platform improvements rely on membership/subaccount joins as truth.

---

# 7. Weakest Platform Dependencies

The latest audit identified these weak points:

## 7.1 Main Feed / Content Delivery

`contentDeliveryService.getJoinedVerseFeed()` still appears to start from `versetype`.

It loads active subaccounts with:

- `id`
- `versetype`
- `profiledata`
- `acc_settings`

It derives `verseKeys` from `subaccounts.map(sa => sa.versetype)`.

It queries posts by `verse_type`.

It builds routes like:

`/verse/${verseKey}`

This is a major key-collapse risk.

Audit whether the strategy correctly prioritizes fixing this before recipe expansion.

## 7.2 Main Settings

Production settings are still mostly legacy-keyed.

Known live counts:

- `rora_main_settings` rows: 37
- rows with `defaultVerseId`: 1
- rows with non-empty `favouriteVerseIds`: 0
- rows with non-empty `quickSwitchPinnedVerseIds`: 0
- rows with legacy `defaultVerse`: 37
- rows with legacy favourites: 1
- rows with legacy pins: 1

The strategy proposes making self-verse default/pinned/favourite behavior ID-based.

Audit whether this is sufficient and what migrations/backfills are needed.

## 7.3 Events / Learning / Activity

`verseEventService.recordEvent()` is currently key-first.

Live data shows:

- `verse_hub_events`: 496 rows
- 0 rows with `context.verseId` or slug
- `user_verse_activity_events`: 307 rows
- 0 rows with `context.verseId` or slug

This means event learning and activity are not currently instance-native.

The strategy proposes an event context primitive and instance-aware event payloads.

Audit the proposed event shape and whether it fits current tables/services.

## 7.4 Recommendations

Recommendation service currently has some instance-aware enrichment, but scoring/candidates appear to remain key-first.

The strategy proposes a hybrid model:

- template-level learning,
- recipe-level learning,
- instance-level learning.

Audit whether this is the correct recommendation strategy or whether a different model is safer.

## 7.5 Look Into / Messaging

Look Into summaries are partially instance-aware.

But thread preview/send still appear to resolve the user’s subaccount by:

`(user_id, versetype)`

not by:

`(user_id, verse_id)`

This can misaddress users who belong to multiple self-verses sharing the same template.

The strategy proposes making Look Into resolve identity by `verseId` where present.

Audit whether this is sufficient and whether there are hidden DM/thread constraints.

## 7.6 Analytics / Support Telemetry

`verseAnalyticsService` reportedly counts `verse_chat_messages` by `verse_id`.

But live `verse_chat_messages` storage appears room-scoped, not directly verse-scoped.

This means support/analytics may not reflect live storage truth.

The strategy proposes recipe-specific telemetry adapters.

Audit whether telemetry adapters are the correct abstraction, and whether `verse_chat_messages` should instead gain `verse_id`, `channel_id`, and/or `recipe_instance_id` as required columns.

---

# 8. Core Strategic Thesis To Stress-Test

The strategy’s central thesis is:

Self-Verse MVP completion requires platform-wide instance-native correctness before large-scale recipe expansion.

In simpler terms:

Do not build five more recipes until the platform stops collapsing self-verse instances into legacy keys.

You must try to disprove this thesis.

If the thesis is wrong, explain why.

If it is right, identify the exact implementation blockers and missing details.

---

# 9. Canonical Instance Reference Proposal

The strategy proposes a canonical instance reference object:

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

For predefined verses:

- `verseId` may be nullable in legacy contexts.

For self-verses:

- `verseId` must be present.
- slug should be present.
- defaultSurface should be present.
- subaccountId should be present when viewer identity matters.
- recipeKey and recipeInstanceId should be present when recipe runtime exists.

Audit this object.

Questions:

1. Is this the correct shape?
2. Are fields missing?
3. Are any fields unnecessary?
4. Should `slug` or `subaccountId` ever be primary instead of `verseId`?
5. Are there flows where a self-verse reference cannot safely provide `verseId`?
6. Does this align with current backend/frontend data shapes?
7. Where should this object be created?
8. Which services should consume it first?

---

# 10. Proposed New Primitive Classes

The strategy separates primitives into two classes:

## 10.1 Platform Instance Primitives

These coordinate Self-Verse identity across the entire platform:

- Instance Reference Primitive
- Instance Resolver Primitive
- Instance Routing Primitive
- Membership Invariant Primitive
- Main Settings Preference Primitive
- Main Feed Aggregation Primitive
- Event Context Primitive
- Activity Projection Primitive
- Saved/Share Target Primitive
- Inbox Target Primitive
- Look Into Identity Primitive

Audit whether this primitive list is complete.

Find missing platform consumers.

Find places where this abstraction is overkill.

Find places where the strategy should be more concrete.

## 10.2 Recipe Runtime Primitives

These coordinate reusable recipe/runtime systems:

- Setup Checklist Primitive
- Resource Origin Primitive
- Recipe State Primitive
- Permission / Visibility Primitive
- Audit Primitive
- Moderation Primitive
- Moderation Subject Registry
- Analytics Counter Primitive
- Telemetry Adapter Primitive
- Support Attachment Primitive
- Collection / Resource Primitive
- Media Object Primitive
- Interaction Primitive
- Search Index Hook Primitive
- Recommendation Hook Primitive
- Publishing Primitive
- Feed Primitive

Audit whether this list is complete and whether any primitive should be merged, split, deferred, or renamed.

---

# 11. Rora Support Systems Context

Rora support systems are intended to be Rora-owned services that attach to or support independent Self-Verses.

They may include:

- platform safety floor,
- policy enforcement,
- content delivery,
- operational telemetry,
- spec upgrades,
- admin intervention,
- identity verification,
- moderation pipeline,
- abuse review queue,
- search index,
- recommendation engine,
- federation feed,
- scale health support,
- analytics insights,
- media embedding,
- monetization ads.

Support attachment modes:

- `auto`
- `opt_in`
- `requested`
- `view_only`
- `future`
- `unavailable`

The strategy says support systems must be honest.

If a metric is unavailable, the owner UI must say unavailable.

If telemetry is partial, the owner UI must say partial.

If scale support is not real autoscaling, it must not pretend to be autoscaling.

Audit whether the support strategy is sufficient for MVP.

---

# 12. Updated Recipe Production Standard

The strategy defines a production-grade recipe as one satisfying:

1. Catalog contract
2. Compiler contract
3. Persistence contract
4. Runtime contract
5. Platform contract
6. Owner contract
7. Member contract
8. Testing contract

The most important correction is the Platform Contract.

Each recipe must define:

- Main feed artifacts,
- share targets,
- saved content targets,
- inbox targets,
- event payloads,
- profile activity projections,
- recommendation hooks,
- Look Into behavior if applicable,
- moderation subject registry,
- support service requirements,
- telemetry adapter.

Audit whether this production standard is correct, too strict, too loose, or missing something.

---

# 13. Expanded MVP Gate

The strategy proposes this expanded universal MVP gate:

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

Audit this gate.

Questions:

1. Is anything missing?
2. Is anything unnecessary for MVP?
3. Should any gate be deferred?
4. Which gate is most likely to fail first?
5. Which gate requires schema migration?
6. Which gate requires only service-layer refactor?
7. Which gate requires frontend changes?

---

# 14. Proposed Implementation Order

The strategy recommends:

1. Freeze audits as baseline.
2. Repair identity/membership mismatches.
3. Audit and classify `aesthetic_club`.
4. Build canonical instance reference/resolver/normalizer.
5. Make Main feed/settings instance-native.
6. Make events/activity/recommendations instance-aware.
7. Fix saved/share/inbox target consistency.
8. Fix Look Into/message identity resolution.
9. Fix analytics/support telemetry against live schema.
10. Harden Channel Hub as full-platform reference.
11. Resolve `hybrid_club` official recipe path.
12. Build Showcase Wall.
13. Build Reference Library.
14. Build Reader.
15. Build Discovery Loop.
16. Run expanded MVP gate across all 6 archetypes.
17. Declare Self-Verse MVP complete only after all gates pass.

Stress-test this order.

You should decide:

- Is this the right order?
- Should Channel Hub hardening happen earlier?
- Should support telemetry happen before Main?
- Should `aesthetic_club` audit happen before all platform work?
- Should recipe scaffold be created earlier?
- Should generic resource substrate be defined before platform refactors?
- Are there dependency cycles hidden in this order?

Return a better order if needed.

---

# 15. Key Risk Matrix

Audit these known risks:

## High Risk

1. Main aggregation collapses same-template self-verses.
2. Event/recommendation layer learns template behavior instead of instance behavior.
3. Support/analytics cannot prove readiness because counters do not match live storage.
4. Adding more recipes before platform contracts are fixed multiplies repair work.

## Medium-High Risk

5. Membership/subaccount mismatches route users to the wrong instance.
6. Look Into sends/previews through the wrong subaccount identity.
7. Main settings cannot reliably pin/favourite/default individual self-verses.

## Medium Risk

8. Share routing is mostly strong but docs/comments are stale.
9. Low live self-verse traffic hides runtime bugs.
10. Saved content has the right shape in some rows but is not live-proven with self-verse content.
11. Inbox invite flow has little or no live proof.
12. Existing `aesthetic_club` live data may complicate recipe migration.

Add risks that are missing.

Correct severity if wrong.

---

# 16. Areas You Must Inspect In Codebase

Inspect at minimum:

## Backend

- `backend-logic/routes.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/verseArch/verseService.js`
- `backend-logic/verseArch/verseModel.js`
- `backend-logic/verseArch/shared/verseRuntimeContext.js`
- `backend-logic/verseArch/shared/verseContentSubstrate.js`
- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js`
- `backend-logic/verseArch/templateCompiler/*`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`
- `backend-logic/verseArch/controlPlane/roraSupportCatalog.js`
- `backend-logic/verseArch/services/verseAnalyticsService.js`
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/roraArch/services/contentDeliveryService.js`
- `backend-logic/roraArch/services/recommendationService.js`
- `backend-logic/roraArch/services/verseEventService.js`
- `backend-logic/roraArch/services/savedContentService.js`
- `backend-logic/roraArch/services/lookIntoService.js`
- `backend-logic/roraArch/contracts/subaccountCockpit.js`
- `backend-logic/shareArch/shareModel.js`
- `backend-logic/shareArch/shareService.js`

## Frontend

- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/utils/verseEntryPath.js`
- `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js`
- `rora-frontend/src/pages/ShareLandingPage.jsx`
- Any recipe runtime components
- Owner control room components
- Main feed components
- Saved content components
- Inbox/notification components
- Look Into UI components

## Database / Live Data

Inspect:

- `verses`
- `verse_recipe_instances`
- `verse_sub_accounts`
- `verse_memberships`
- `verse_chat_rooms`
- `verse_chat_channels`
- `verse_chat_messages`
- `rora_posts`
- `verse_boards`
- `saved_content`
- `verse_hub_events`
- `user_verse_activity_events`
- `friend_activity_events`
- `dm_threads`
- `dm_members`
- `dm_messages`
- `inbox_events`
- `rora_main_settings`
- moderation tables
- owner audit tables
- support-related tables/config

Add any missing tables.

---

# 17. Specific Findings To Confirm Or Refute

Confirm or refute each:

1. `channel_hub` is the only fully structured current recipe.
2. `aesthetic_club` requires classification before `hybrid_club` recipe work.
3. Main feed currently risks collapsing self-verses by template key.
4. Main settings are not yet production-adopted for ID-based self-verse preferences.
5. Events/activity are currently not instance-native.
6. Recommendation scoring is still key-first.
7. Look Into send/preview can resolve wrong subaccount for same-template self-verses.
8. Share routing is mostly self-verse safe.
9. Saved content is partly ready but not self-verse live-proven.
10. Analytics/support telemetry currently does not match live chat storage.
11. Channel Hub has not yet live-proven channel-scoped recipe-stamped messaging.
12. Adding recipes before platform instance fixes would multiply future repair work.

---

# 18. Output Format Required

Return your audit in this structure:

Verdict:
  GREEN / YELLOW / RED

One-line summary:
  Short direct statement of whether the strategy is safe to implement.

Critical Findings:
  Numbered list. Include only findings that materially affect MVP strategy.

Incorrect Assumptions:
  Numbered list. For each, include the corrected truth.

Missing Areas:
  Numbered list. Include code, data, frontend, platform, recipe, support, or testing areas missed.

Sequencing Critique:
  State whether the proposed implementation order is correct.
  If not, provide a corrected order.

Aesthetic Club Decision:
  Explain what `aesthetic_club` is and how it should affect the `hybrid_club` MVP recipe path.

Instance-Native Platform Critique:
  Evaluate the canonical instance reference object, resolver plan, and platform primitive strategy.

Main / Feed / Settings Critique:
  Evaluate whether proposed Main changes are correct and sufficient.

Events / Recommendations / Activity Critique:
  Evaluate whether proposed instance-aware event and recommendation model is correct.

Support / Telemetry Critique:
  Evaluate the telemetry adapter proposal and analytics/support readiness.

Recipe Strategy Critique:
  Evaluate recipe order, scaffold, shared resource substrate, and per-recipe production standards.

Testing / MVP Gate Critique:
  Evaluate whether the expanded universal MVP gate is complete and realistic.

Data Migration Risks:
  List all migrations/backfills/repairs needed and their risk.

Final Recommended Plan:
  Provide the best revised implementation order.

Greenlight Conditions:
  List exact conditions required before implementation should begin.

Blocked Items:
  List items that cannot safely proceed without more information or code changes.

---

# 19. Desired Audit Style

Be strict.

Do not be diplomatic.

Do not rubber-stamp.

Do not assume the strategy is correct.

If the strategy is too broad, say so.

If it misses code paths, identify them.

If the recipe order is wrong, replace it.

If the MVP standard is too strict, explain what can be deferred safely.

If the MVP standard is too loose, add the missing gates.

If a proposed abstraction is overengineered, call it out.

If a proposed abstraction is necessary, confirm it and explain why.

The final output should help decide whether Rora can safely begin the Self-Verse MVP completion push or whether platform corrections must happen first.

---

# 20. Final Goal Reminder

The final goal is the user-defined Rora MVP completion standard:

Rora reaches full MVP completion when all 6 archetypes each have one production-grade recipe, users can create those Verses, invite friends or members, use each Verse’s core features without broken flows, and the Verse behaves correctly across the entire Rora platform.

This includes:

- creation,
- recipe instance persistence,
- live starter resources,
- owner controls,
- member flow,
- invite/share,
- Main routing,
- feed/settings correctness,
- saved/share/inbox routing,
- events/activity/recommendations,
- moderation,
- support systems,
- telemetry/analytics,
- scale-readiness posture,
- and re-entry persistence.

Audit the attached strategy against that goal.

If the strategy gets Rora to this goal safely, greenlight it.

If not, return the corrected path.
```
