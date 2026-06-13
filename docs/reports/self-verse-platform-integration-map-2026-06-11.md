# Self-Verse Platform Integration Map

Date: 2026-06-11

Scope: how the self-verse system connects to the rest of Rora, what depends on it, what still collapses to legacy verse keys, and which platform areas would be affected by a system-wide self-verse improvement strategy.

Related report: `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`

## Executive Result

Self-verse is no longer an isolated `verseArch` feature. It now touches Main, identity, subaccounts, share routing, saved content, profile activity, recommendations, Look Into messaging, moderation, owner control room, support services, and the privilege portal support catalog.

The strongest completed foundation is:

- Instance-native identity: self-verse seats are keyed by `(user_id, verse_id)` and linked through `verse_memberships.subaccount_id`.
- Runtime entry: `/verse/:slug` can resolve a numeric verse instance and the frontend can pass `state.verseId`.
- Verse runtime kernel: many verse runtime routes consume `(userId, verseType, verseId, mode)` through `req.verseCtx`.
- Builder/control plane: create, compile preview, owner overview, invites, rooms/channels, recipe state, and admin config are self-verse aware.
- Share routing: public share payloads can carry `verseSlug`, `verseId`, and `defaultSurface` for self-verse posts/boards/trackers.

The weakest platform dependencies are:

- Main feed/content delivery still starts from `versetype`, not `verse_id`.
- Recommendation, event learning, profile activity, global stats, and friend activity are still key-first.
- Main settings mostly stores legacy key lists in production; ID-list adoption is barely populated.
- Look Into summaries carry instance data, but thread read/send actions still choose the user's subaccount by `(user_id, versetype)`.
- Channel/analytics support assumes columns that do not match live storage.
- Live usage of self-verse content is still low, so the contracts are ahead of actual scale traffic.

## Live Data Snapshot

Read-only production DB audit run: `node /tmp/rora_selfverse_platform_link_audit.mjs`, audited at `2026-06-11T22:26:20.076Z`.

### Verse Inventory

| Area | Live Count |
| --- | ---: |
| `verses` total | 18 |
| predefined verses | 4 |
| self-verses | 14 |
| active self-verses | 14 |
| self-verses with archetype `hybrid_club` | 8 |
| self-verses with archetype `chat_community` | 6 |
| self-verses with recipe `aesthetic_club` | 9 |
| self-verses with recipe `channel_hub` | 5 |

Important mismatch with the MVP goal: live self-verses currently cover two archetypes, not one working end-to-end recipe per archetype.

### Identity And Membership

| Area | Live Count |
| --- | ---: |
| `verse_sub_accounts` total | 46 |
| subaccounts with `verse_id` | 46 |
| active subaccounts with `verse_id` | 44 |
| deactivated subaccounts | 2 |
| self-verse subaccounts | 9 |
| active self-verse subaccounts | 9 |
| self-verses represented by active self-verse subaccounts | 9 |
| `verse_memberships` total | 40 |
| active memberships | 40 |
| memberships with `subaccount_id` | 40 |
| active memberships missing `subaccount_id` | 0 |
| active membership/subaccount mismatches | 3 |

All three membership mismatches are `subaccount_points_to_other_verse`. That means the membership row has a `subaccount_id`, but that subaccount's own `verse_id` points to a different verse. This should be repaired before using membership/subaccount joins as the only truth for high-scale self-verse routing.

There is also one live user with 7 active `aesthetic_club` self-verse instances. That is useful proof that same-template self-verses are not hypothetical; platform code must not collapse by `versetype`.

### Main Settings

| Area | Live Count |
| --- | ---: |
| `rora_main_settings` rows | 37 |
| rows with `defaultVerseId` | 1 |
| rows with non-empty `favouriteVerseIds` | 0 |
| rows with non-empty `quickSwitchPinnedVerseIds` | 0 |
| rows with legacy `defaultVerse` | 37 |
| rows with legacy favourites | 1 |
| rows with legacy pins | 1 |

Main settings are still effectively legacy-keyed in production. The code has ID-list support, but data adoption is minimal.

### Content Runtime

| Area | Live Count |
| --- | ---: |
| `rora_posts` total | 1470 |
| Main-native posts | 33 |
| posts with `verse_subaccount_id` | 1437 |
| posts with `verse_type` | 1437 |
| posts with `verse_id` | 1437 |
| numeric `rora_posts.verse_id` rows | 2 |
| numeric `verse_id` rows joined to `verses` | 2 |
| numeric self-verse post rows | 1 |
| post/subaccount verse mismatches | 0 |
| self-verse boards | 1 |
| `verse_chat_messages` total | 26 |
| chat messages with `room_id` | 25 |
| chat messages with `channel_id` | 0 |
| chat messages with `recipe_instance_id` | 0 |
| chat messages joined to self-verse rooms | 0 |

This means current self-verse content traffic is tiny: one self-verse post and one self-verse board. Channel Hub has recipe/resource infrastructure, but live chat traffic is not proving channel-scoped, recipe-instance-stamped behavior yet.

### Saved, Events, DM, Inbox

| Area | Live Count |
| --- | ---: |
| `saved_content` rows | 7 |
| saved rows with `source_verse_key` | 7 |
| saved rows with `source_subaccount_id` | 7 |
| saved rows with `nav_target` | 7 |
| saved rows whose nav target has `verseId` | 7 |
| saved rows whose nav target has slug | 0 |
| saved rows from self-verse subaccounts | 0 |
| `verse_hub_events` rows | 496 |
| hub event rows with `context.verseId` or `context.verse_id` | 0 |
| hub event rows with slug | 0 |
| `user_verse_activity_events` rows | 307 |
| profile activity rows with `context.verseId` or `context.verse_id` | 0 |
| profile activity rows with slug | 0 |
| `friend_activity_events` rows | 0 |
| `dm_threads` rows | 5 |
| DM threads with self-verse members | 0 |
| `inbox_events` rows | 72 |
| `verse_invite_received` inbox rows | 0 |

The live data confirms the main event/learning/activity layer has not adopted self-verse instance context yet.

## Platform Map

### 1. Route Topology

`backend-logic/routes.js` mounts the platform domains:

- `/rora/main` for Main V2.
- `/rora/main/moderation` for public moderation submissions.
- `/verses` for verse runtime, builder, self-verse admin, rooms/channels, invites, and content.
- `/s` and `/api/share` for public share entry and JSON share payloads.
- `/p/:token` for the hidden privilege portal when `PRIV_PORTAL_TOKEN` is set.

Evidence: `backend-logic/routes.js:55-71`, `backend-logic/routes.js:73-97`.

This means self-verse improvements can affect at least three backend route domains: `/verses`, `/rora/main`, and `/api/share`, plus privilege/admin support views.

### 2. Self-Verse Creation And Builder

The `/verses` controller owns builder and self-verse lifecycle routes:

- `POST /verses/create`
- `GET /verses/mine`
- `GET /verses/builder/catalog`
- `POST /verses/builder/compile-preview`
- `GET /verses/discover`
- `PATCH /verses/:id/admin/config`
- `GET /verses/:id/admin/overview`
- invite, room/channel, recipe state, moderation, audit, and analytics routes

Evidence: `backend-logic/verseArch/verseController.js:53-75`, `backend-logic/verseArch/verseController.js:77-106`.

Runtime routes are then wired with `attachVerseRuntimeContext` for posts, DMs, chat, feed, search, settings, boards, and activity. Evidence: `backend-logic/verseArch/verseController.js:117-247`, `backend-logic/verseArch/verseController.js:264-348`.

Implication: adding one working recipe per archetype is not just a compiler/catalog task. Each archetype needs its own runtime surface, resource substrate, moderation subjects, metrics, share targets, and owner controls.

### 3. Identity And Membership

Self-verse identity is the best-formed dependency boundary.

`identityModel.subAccCreation()` is dual-mode:

- `verseId` supplied and not predefined: delegate to `createSelfVerseIdentity`.
- `verseId` absent or predefined: preserve legacy `create_sub_account` keyed by `(user_id, versetype)`.

Evidence: `backend-logic/roraArch/models/identityModel.js:183-241`, `backend-logic/roraArch/models/identityModel.js:270-314`.

`createSelfVerseIdentity()` inserts/restores a `verse_sub_accounts` row keyed by `(user_id, verse_id)` and upserts `verse_memberships` with `subaccount_id`. Evidence: `backend-logic/verseArch/selfVerse/selfVerseIdentity.js:77-90`, `backend-logic/verseArch/selfVerse/selfVerseIdentity.js:136-197`.

`verseModel.fetchSubAccountUser()` is dual-mode:

- no `verseId`: legacy lookup by `(user_id, versetype)`.
- with `verseId`: load active membership by `(user_id, verse_id)`, then load `membership.subaccount_id`.
- if membership has no `subaccount_id`, it refuses the legacy fallback.

Evidence: `backend-logic/verseArch/verseModel.js:343-418`.

Strategic meaning: any platform subsystem that only has `verseType` is not fully self-verse safe. It must either receive `verseId` or resolve through a canonical instance reference before reading/writing.

### 4. Runtime Kernel And Content Substrate

`buildVerseRuntimeContext(req)` extracts `userId`, `verseType`, `verseId`, and `mode`, and explicitly does not invent missing values. Evidence: `backend-logic/verseArch/shared/verseRuntimeContext.js:53-105`.

`ensureSubaccount(ctx)` resolves the viewer through `fetchSubAccountUserForRequest()`. Evidence: `backend-logic/verseArch/shared/verseRuntimeContext.js:119-141`.

`ensureManifest(ctx)` lazily loads `verses.compiled_payload.manifest`. Evidence: `backend-logic/verseArch/shared/verseRuntimeContext.js:144-190`.

`verseContentSubstrate` centralizes the core boundary:

- `verseId` present means membership-aware Mode 2.
- `verseId` absent means legacy Mode 1.
- self-verse feed pool uses the V2 RPC with `p_verse_id_filter = String(verseId)`.
- self-verse post creation refuses fallback if numeric `verseId` is missing.

Evidence: `backend-logic/verseArch/shared/verseContentSubstrate.js:33-85`, `backend-logic/verseArch/shared/verseContentSubstrate.js:112-158`, `backend-logic/verseArch/shared/verseContentSubstrate.js:160-220`.

Strategic meaning: this is the right place to keep self-verse/predefined split logic. New recipe surfaces should consume this rather than reimplementing lookup rules.

### 5. Frontend Verse Runtime

`VerseNav` can receive `state.verseId`, otherwise resolves `/verses/resolve/:verseName`, then enters `/verses/enter/:resolvedVerseId`. It also loads rooms, recipe state, and channel reads by numeric `verseId`. Evidence: `rora-frontend/src/verseNav.jsx:527-560`, `rora-frontend/src/verseNav.jsx:563-633`.

`resolveVerseEntryPath()` is the frontend helper for default surfaces. It prioritizes `messages` before `feed` because chat/community recipes should not land on the generic feed fallback. Evidence: `rora-frontend/src/main/utils/verseEntryPath.js:1-18`, `rora-frontend/src/main/utils/verseEntryPath.js:30-41`, `rora-frontend/src/main/utils/verseEntryPath.js:86-102`.

`MainShell.openVerseFromMain()` routes self-verses through slug/default surface and passes `state.verseId`. Evidence: `rora-frontend/src/main/MainShell.jsx:852-877`.

`MainShell` also sends `verseId` for default, pinned, and favourite mutations. Evidence: `rora-frontend/src/main/MainShell.jsx:1106-1160`.

Strategic meaning: the frontend route shell is mostly prepared. The weaker part is not navigation, but whether Main data sources provide the correct instance fields.

### 6. Main Hub, Settings, And Cockpit

Main hub code is mixed.

The backend `verseHubService` declares instance-aware behavior and returns joined rows with `verse_id`, `slug`, `is_predefined`, `default_surface`, and `archetype`. Evidence: `backend-logic/roraArch/services/verseHubService.js:1-16`, `backend-logic/roraArch/services/verseHubService.js:200-225`.

`recommendationService` enriches `subaccountPanel` rows with `verseId`, `slug`, `defaultSurface`, and `archetype`. Evidence: `backend-logic/roraArch/services/recommendationService.js:559-599`.

But the recommender's scoring universe is still verse-key driven:

- learning tables are read by `verse_key`.
- scored candidates come from `verse_metadata`.
- joined state is by `joinedSet.has(vk)`.
- default/pinned/favourite are compared by legacy keys.

Evidence: `backend-logic/roraArch/services/recommendationService.js:341-418`, `backend-logic/roraArch/services/recommendationService.js:422-545`, `backend-logic/roraArch/services/recommendationService.js:613-668`.

Frontend settings are also mixed. `useJoinedVerseList.normalizeFromJoinedList()` reads `verseId`, but computes `isDefault`, `isPinned`, and `isFavourite` only from key-based lists. Evidence: `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js:28-63`. Its fallback `normalizeFromHub()` honors row booleans, but still falls back to key lists. Evidence: `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js:66-106`.

Cockpit is better: it loads membership context by subaccount and preserves same-template self-verse cards rather than deduping them. Evidence: `backend-logic/roraArch/contracts/subaccountCockpit.js:59-118`, `backend-logic/roraArch/contracts/subaccountCockpit.js:176-203`.

Strategic meaning: Main Hub should become instance-first before many users create multiple same-template self-verses. Otherwise the UI will route correctly in some places but rank, sort, badge, and display settings incorrectly.

### 7. Main Joined-Verse Feed And Saved Content

`contentDeliveryService.getJoinedVerseFeed()` is currently the biggest key-collapse point.

It loads active subaccounts with `id, versetype, profiledata, acc_settings`, not `verse_id`. It derives `verseKeys` from `subaccounts.map(sa => sa.versetype)`, queries `rora_posts` with `.in("verse_type", verseKeys)`, and builds `enterVerseUrl = /verse/${verseKey}`. Evidence: `backend-logic/roraArch/services/contentDeliveryService.js:49-84`, `backend-logic/roraArch/services/contentDeliveryService.js:178-235`.

Its privacy filter is also key-based: viewer following and privacy are grouped by `versetype` and `userId:verseType`. Evidence: `backend-logic/roraArch/services/contentDeliveryService.js:274-352`.

Saved content stores normalized snapshots with `source_verse_key`, `source_subaccount_id`, and `nav_target`. Evidence: `backend-logic/roraArch/services/savedContentService.js:12-27`, `backend-logic/roraArch/services/savedContentService.js:56-68`, `backend-logic/roraArch/services/savedContentService.js:197-210`.

Live saved rows already have `navTarget.params.verseId`, but no saved rows currently come from self-verse subaccounts. So the route shape is partly ready, but not proven with real self-verse content.

Strategic meaning: if self-verses are expected to be hostable, Main feed delivery needs to query joined instances, not joined template keys. Otherwise a user who joins two `aesthetic_club` verses may see a merged feed.

### 8. Share System

Share routing is relatively strong.

`shareModel.getCreatorForSubaccount()` resolves a subaccount to `verseRouting` with `verseId`, `verseSlug`, `isPredefined`, `templateKey`, `defaultSurface`, and `verseKind`. Evidence: `backend-logic/shareArch/shareModel.js:286-353`.

`shareService.buildInAppDestination()` carries `verseSlug`, `verseId`, and `defaultSurface` into the destination. Evidence: `backend-logic/shareArch/shareService.js:222-270`.

Verse post and board payload builders prefer slug/ID from the creator subaccount's verse routing. Evidence: `backend-logic/shareArch/shareService.js:454-522`, `backend-logic/shareArch/shareService.js:525-560`.

`ShareLandingPage` also explicitly chooses `verseSlug` over legacy `verseType` for self-verse payloads. Evidence: `rora-frontend/src/pages/ShareLandingPage.jsx:18-40`, `rora-frontend/src/pages/ShareLandingPage.jsx:55-74`.

Gap: `shareModel` still has a stale comment saying `rora_posts` has no `verse_id`, while live data shows 1437 posts with `verse_id`. Evidence: `backend-logic/shareArch/shareModel.js:17-20`. This does not currently break share routing because the implementation uses subaccount routing, but it is a maintenance hazard.

### 9. Events, Learning, Recommendations, And Activity

This is the largest strategic gap.

`verseEventService.recordEvent()` is the unified event ingestion path and accepts only `verseKey`, `eventType`, `surface`, and `context`. It validates with `getVerseMetadata(cleanKey)`, writes event/global/user/tag stats by `cleanKey`, then writes profile activity and friend activity by `cleanKey`. Evidence: `backend-logic/roraArch/services/verseEventService.js:16-41`, `backend-logic/roraArch/services/verseEventService.js:58-93`.

The dwell cross-write also calls `fetchSubAccountUser(userId, cleanKey)` without a `verseId`, forcing Mode 1. Evidence: `backend-logic/roraArch/services/verseEventService.js:95-113`.

Live data confirms this layer has not adopted instance context:

- `verse_hub_events`: 496 rows, 0 with `context.verseId` or slug.
- `user_verse_activity_events`: 307 rows, 0 with `context.verseId` or slug.

Strategic meaning: system-wide self-verse improvement should define a canonical instance event contract before adding more recipes. Otherwise recommendations and activity will learn from templates, not from actual user-created communities.

### 10. Look Into And Messages

Look Into summaries are partially instance-aware:

- summaries load `verse_sub_accounts.id, versetype, verse_id`.
- summaries load verse rows to attach slug/default surface.
- `buildLookIntoSummary()` receives `verseId`, `slug`, `isPredefined`, and `defaultSurface`.

Evidence: `backend-logic/roraArch/services/lookIntoService.js:77-118`, `backend-logic/roraArch/services/lookIntoService.js:339-353`.

But thread preview and send still resolve the user's current subaccount by `(user_id, versetype)`, not by `verse_id`. Evidence: `backend-logic/roraArch/services/lookIntoService.js:374-399`, `backend-logic/roraArch/services/lookIntoService.js:457-481`.

Strategic meaning: Look Into will misaddress users who belong to multiple self-verses sharing the same template once those verses have DM traffic.

### 11. Owner Control Room, Support System, And Privilege Portal

The owner control overview is the strongest bridge between self-verse and Rora support systems.

`buildOwnerControlOverview()` joins verse row, manifest, governance, Rora posture, capabilities, metrics, controls, permissions, owner audit, and support attachment. Evidence: `backend-logic/verseArch/controlPlane/controlOverviewService.js:384-431`.

`roraSupportCatalog` is an authoritative platform support contract used by:

- owner control overview,
- privilege admin portal,
- preview payloads.

It enumerates support services such as platform safety floor, policy enforcement, content delivery, moderation pipeline, abuse review, search index, recommendation engine, telemetry health, media embedding, spec upgrades, scale health support, admin intervention, analytics insights, monetization ads, federation feed, and identity verification. Evidence: `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:1-55`, `backend-logic/verseArch/controlPlane/roraSupportCatalog.js:61-78`.

Gap: analytics support is not fully aligned with live chat storage. `verseAnalyticsService` counts `verse_chat_messages` by `verse_id`, but live `verse_chat_messages` does not have that column; live chat messages are currently room-scoped. Evidence: `backend-logic/verseArch/services/verseAnalyticsService.js:32-49`, `backend-logic/verseArch/services/verseAnalyticsService.js:52-88`, `backend-logic/verseArch/services/verseAnalyticsService.js:106-150`.

Strategic meaning: support/scale dashboards must be fixed to count by the actual resource model for each recipe. A support catalog without truthful telemetry cannot answer "ready to host X users."

## Dependency Graph

### Canonical Self-Verse Objects

- `verses`: instance row, slug, owner, visibility/status, template key, governance, builder config, compiled payload/manifest.
- `verse_recipe_instances`: active recipe identity and recipe state origin for seeded resources.
- `verse_sub_accounts`: per-user identity inside a verse; for self-verses it must carry `verse_id`.
- `verse_memberships`: membership and role keyed by `(verse_id, user_id)`, linked to `subaccount_id`.
- `verse_chat_rooms` / `verse_chat_channels`: current strongest recipe-specific resource substrate for `chat_community`.
- `rora_posts`: shared Main/Verse content table, carrying `verse_type`, `verse_id`, and `verse_subaccount_id`.
- `verse_boards`: board resources owned by `subaccount_id`.
- `verse_chat_messages`: live chat messages currently store `room_id`; live audit found no `channel_id`/`recipe_instance_id` populated.

### Platform Consumers

- Main settings: `rora_main_settings.settings.verses/platform`.
- Main recommender: `verse_metadata`, `verse_user_verse_stats`, `verse_global_stats_daily`, `verse_pair_stats_daily`, `verse_user_tag_weights`.
- Main feed: `contentDeliveryService` reading `rora_posts` from joined subaccounts.
- Saved content: `saved_content`.
- Activity: `verse_hub_events`, `user_verse_activity_events`, `friend_activity_events`.
- DM/Look Into: `dm_threads`, `dm_members`, `dm_messages`.
- Share: public share resolver and share landing page.
- Moderation/support: moderation reports, owner audit, support catalog, privilege portal.

## Affected Areas For A System-Wide Self-Verse Improvement

High-impact areas:

- `verseArch/templateCompiler`: every archetype needs a real recipe, manifest, default surface, blocks, routes, resource seeds, and validation.
- `verseArch/verseService.js`: create/update/migrate/invite/rooms/channels/feed/chat/settings/boards/moderation behavior changes can cascade across all self-verses.
- `verseArch/shared/*`: runtime context and content substrate are central; changes affect posts, feed, chat, boards, settings, activity, and search.
- `roraArch/services/recommendationService.js`: currently template-keyed scoring and candidates. Needs instance-aware candidate/support for user-created verses.
- `roraArch/services/contentDeliveryService.js`: joined feed must move from joined `versetype` to joined instance membership.
- `roraArch/services/verseEventService.js`: event ingestion must carry `verseId`/slug/default surface through learning, activity, friend fan-out, and dwell cross-write.
- `roraArch/services/verseHubService.js` and settings frontend: ID-list settings must become the actual displayed source, not a mostly-unused parallel field.
- `roraArch/services/lookIntoService.js` and `verseBridgeService.js`: Main-side message previews/replies must resolve subaccount by instance when possible.
- `verseArch/services/verseAnalyticsService.js`: analytics must count through real storage shape, not assumed columns.

Medium-impact areas:

- `shareArch`: mostly healthy, but doc/comment and fallback routing should be cleaned up.
- `savedContentService`: should store a full instance routing snapshot, including slug/default surface, not just whatever `navTarget` happens to carry.
- `inbox_events`: invite/notification events should carry instance refs in `nav_target`, `action_payload`, or `focus_target`.
- `subaccountCockpit`: mostly ready, but depends on membership/subaccount data quality.
- owner control room UI: can display support and posture, but live metrics and scale readiness are not yet strong enough.
- moderation reporting: self-verse moderation exists, but each new archetype resource type must have subject validation.

Lower-impact but still touched:

- public route map and share landing pages,
- profile activity cards,
- docs/vault/generated maps,
- QA scripts and launch gates.

## Strategy Prerequisites Before "One Recipe Per Archetype"

1. Define one canonical instance reference object and use it everywhere:

```js
{
  verseId,
  verseKey,
  slug,
  isPredefined,
  defaultSurface,
  subaccountId,
  recipeKey,
  archetype,
  recipeInstanceId
}
```

For predefined verses, `verseId` can be nullable in legacy paths. For self-verses, it should be required.

2. Add/standardize resolver helpers:

- backend: resolve from `verse_id`, `slug`, `subaccount_id`, or membership;
- frontend: normalize incoming rows from joined-list, hub, share, saved, inbox, activity, and messages.

3. Repair live data before scaling:

- fix the 3 active membership/subaccount mismatches,
- backfill `rora_main_settings` ID fields for default/pinned/favourite where possible,
- verify all self-verse subaccounts have matching memberships.

4. Move Main feed from template-key to instance-key:

- load joined memberships with `verse_id`,
- query posts by numeric `verse_id` or subaccount membership,
- produce deep links with slug/default surface,
- privacy/follow maps should include instance coordinates.

5. Move events and learning to instance-aware input:

- `recordEvent()` should accept and persist `verseId`, `slug`, `defaultSurface`, `isPredefined`,
- friend/profile activity should fan out instance payloads,
- dwell cross-write should call Mode 2 subaccount lookup when `verseId` exists,
- recommendation tables need either new instance columns or a deliberate hybrid of template-level and instance-level stats.

6. Fix support telemetry:

- align `verseAnalyticsService` with live chat storage (`room_id -> verse_chat_rooms -> verse_id`) or add/maintain `verse_id` on chat messages,
- decide whether channel messages must always write `channel_id` and `recipe_instance_id`,
- expose active members, moderation queue size, and scale thresholds honestly.

7. For each archetype recipe, define the platform resource contract:

- What rows are created at verse creation?
- What runtime tables are read/written?
- What owner controls exist?
- What moderation subjects exist?
- What share targets exist?
- What Main feed/search/recommendation artifacts exist?
- What support services attach automatically, by owner opt-in, or by admin approval?

8. Add verification gates by subsystem:

- creator flow compile/create/enter;
- membership/subaccount invariant;
- Main feed with two same-template self-verses;
- default/pin/favourite with two same-template self-verses;
- share/saved/inbox deep links route by slug/verseId;
- event learning records instance context;
- analytics/support counts match live storage;
- moderation/reporting validates resource ownership by `verse_id`.

## Risk Matrix

| Risk | Severity | Reason |
| --- | --- | --- |
| Main aggregation collapses same-template self-verses | High | Live data already has a user with 7 same-template self-verses; feed/recommendation/settings still use keys in multiple places. |
| Event/recommendation layer learns template behavior instead of instance behavior | High | 496 hub events and 307 profile activity rows have zero instance context. |
| Support/analytics cannot prove "ready to host X users" | High | Analytics service expects `verse_chat_messages.verse_id`, but live schema is room-scoped. |
| Membership/subaccount mismatches route users to wrong instance | Medium-High | Live audit found 3 active mismatches. |
| Share routing drifts because comments/docs are stale | Medium | Implementation is mostly safe, but stale `rora_posts.verse_id` comments can mislead future work. |
| Low live self-verse traffic hides runtime bugs | Medium | Only one self-verse post, one self-verse board, zero self-verse DM/chat traffic in live data. |
| Adding more archetype recipes before fixing platform contracts multiplies repair work | High | Every recipe will need Main, share, moderation, support, analytics, and activity integration. |

## Recommended Improvement Order

1. Data repair and invariant probe:
   - repair membership/subaccount mismatches,
   - add a repeatable read-only invariant script for self-verse identity.

2. Canonical instance reference:
   - backend serializer,
   - frontend normalizer,
   - shared field names across joined-list, hub, share, saved, inbox, events, Look Into.

3. Main aggregation pass:
   - feed delivery,
   - recommendations,
   - settings hooks,
   - activity/friend/profile event payloads.

4. Support/scale telemetry pass:
   - analytics service fixed to live schema,
   - active member/traffic counts,
   - support catalog counts and owner control overview wired to real values.

5. Recipe substrate pass:
   - define resource contract per archetype,
   - implement each recipe end to end,
   - avoid shipping a recipe whose Main/support/moderation/share paths are undefined.

6. User-host readiness gate:
   - create a verse,
   - invite/join users,
   - post/chat/board/share/save,
   - moderate/report,
   - see Main/recommendation/activity,
   - owner sees accurate health/support/scale.

## Verification Performed

- Code map through `routes.js`, `verseController.js`, runtime context/substrate, identity, verse model/service, Main hub, recommendation service, content delivery, saved content, Look Into, share, support catalog, owner control overview, cockpit, frontend entry routing, and frontend settings.
- Read-only live DB audit using backend `.env` credentials.
- No functional code changes were made in this report pass.
- No test suite was run because this was an audit/report task, not an implementation change.

