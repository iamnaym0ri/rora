# Phase 6 — Telemetry / Support Truth Report

## Verdict GREEN / YELLOW / RED

**GREEN.**

## Executive Summary

Phase 6 repaired the analytics / support / moderation / activity-aggregate truth
layer so self-verses and Channel Hub are counted by real instance identity
instead of a nonexistent column or the shared base template key `aesthetic_club`.

The root storage-shape bug was confirmed **live** this phase: `verse_chat_messages`
has **no** `verse_id` column. The analytics service counted messages with
`verse_chat_messages.eq("verse_id", …)` → Postgres error `42703`
(`column verse_chat_messages.verse_id does not exist`) → because `42703` is not a
"missing table" code, the service returned a misleading `{available:true,
value:0, error:"read_failed"}` for **every** verse (self and predefined). The
moderation message-target check selected the same column inside a `select`, so
the whole query errored and turned every message-target validation into a `500`.
Profile-activity aggregate grouping (`activeNow` / `countsByVerse`) keyed by
`verse_key`, collapsing all self-verses into one `aesthetic_club` bucket.

Phase 6 fixes the storage shape and the identity keying without a schema change:

- **Analytics** counts messages through `verse_chat_rooms.verse_id` /
  `verse_chat_channels.verse_id` → `verse_chat_messages.room_id` / `.channel_id`
  / `.recipe_instance_id`. It carries the canonical instance identity (verseId,
  slug, templateKey, recipeKey, recipeInstanceId, safe route, metric scope).
- **Moderation** message targets resolve to a verse through `room_id` / `channel_id`
  (and return the resolved `verseId` / `roomId` / `channelId` / `recipeInstanceId`),
  never through `verse_chat_messages.verse_id`.
- **Owner/control/support overview** gained an honest `instanceTelemetry` block
  (room/channel/message counts, recipe instance id, moderation readiness,
  analytics availability) with explicit available flags + evidence, plus
  canonical instance fields on the `verse` block.
- **Profile-activity aggregates** are now instance-native: two self-verses
  produce two groups (`v:151`, `v:152`), context-less old rows fall into an
  explicitly-marked `legacy:aesthetic_club` bucket (no invented identity), and a
  new `countsByInstance` array carries the per-instance descriptors the frontend
  renders by display name.
- **Support telemetry/health** services are classified as shared
  `platform_support_service` (FUTURE → `deferred`, UNAVAILABLE → `unavailable`),
  never instance-owned metrics.

A new pure helper (`analyticsInstanceContext.js`) builds and validates all of
this from already-fetched rows, consuming only the Phase 1 canonical reference
layer. A new executable contract passes **83/83** across all 10 required cases.
The Phase 1 (69/69), Phase 3 (40/40), Phase 4 (59/59), and Phase 5 (55/55)
contracts still pass; the identity invariant is still `ok=true` / mismatch `0`;
and the Channel Hub proof harness runs with the **identical** distribution to
baseline (5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL / 1 NOT_AVAILABLE). A read-only
live smoke against real verse 151 confirms the repair end to end: analytics
`messages` now reads `{available:true, value:0}` with **no** `read_failed`,
counted via room ids `[29,30,31]` / channel ids `[32–38]`; the owner overview
reports rooms=3, channels=7, messages=0 with evidence; route `/verse/chatc/messages`
(safe, `state.verseId=151`). No live production data was mutated.

## Scope

In scope and completed: analytics message/sender/recipe counting; the moderation
message-target storage-shape repair; the owner/control/support overview instance
telemetry; the profile-activity aggregate re-keying (backend + the frontend card
that renders it); support-service health classification; a pure analytics/support
instance context helper; an executable Phase 6 contract.

Out of scope (untouched, by the brief): Channel Hub live message send/stamping,
invite/join writes, final Channel Hub certification (Phase 7); new recipes; full
schema migration; historical analytics/event backfill; live data mutation.

## Executor

Claude Code / Claude Opus 4.8. No escalation condition was hit: no schema
migration, no live data backfill, no rewrite of existing analytics/event rows, no
destructive cleanup, no fixture archival. Messages already carry `room_id` /
`channel_id` / `recipe_instance_id`, and rooms/channels already carry `verse_id`,
so instance-native counting is resolvable without any DB change — Fable was not
required. The repair was delicate metric/identity semantics surgery (not a broad
sweep), so Codex was not used.

## Context Ingested

All required context (parkingLot.md §4) was read in full:

- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
- `docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md`
- `docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md`
  + `phase-01-instance-reference-contract.md`
- `docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md`
- `docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md`
- `docs/reports/self-verse-mvp-repair/phase-04-events-activity-instance-report.md`
- `docs/reports/self-verse-mvp-repair/phase-05-look-into-capability-instance-report.md`
- `scripts/audits/selfVerseInstanceRefContract.mjs`, `mainInstanceNativeContract.mjs`,
  `eventInstanceNativeContract.mjs`, `lookIntoInstanceNativeContract.mjs`,
  `selfVerseIdentityInvariantProbe.mjs`
- `scripts/probes/channelHubE2EProof.mjs`
- `backend-logic/verseArch/shared/verseInstanceRef.js`
- `rora-frontend/src/main/utils/verseInstanceRef.js`
- `backend-logic/roraArch/services/feedInstancePlan.js`, `eventInstanceContext.js`,
  `lookIntoInstanceContext.js`

`docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`,
`docs/reports/self-verse-platform-integration-map-2026-06-11.md`, `docs/parking2.md`,
`docs/parking3.md` are present and were consulted (parking docs treated as stale
pre-correction strategy notes per Phases 0/3/4/5).

Missing files: none genuinely absent. **Path correction (recorded per §5):** the
brief lists the analytics/support/moderation services under
`backend-logic/roraArch/services/`; the real files are under
`backend-logic/verseArch/services/` (`verseAnalyticsService.js`,
`verseModerationService.js`) and `backend-logic/verseArch/controlPlane/`
(`controlOverviewService.js`, `roraSupportCatalog.js`, `supportCountsService.js`).
The new Phase 6 helper was placed in `backend-logic/roraArch/services/` alongside
the Phase 4/5 helpers (`eventInstanceContext.js`, `lookIntoInstanceContext.js`).

## Embedded Context Confirmed

- `aesthetic_club` is the single base self-verse template key (not a recipe, not
  identity); 14 active self-verses carry it; subaccount versetype counts
  `{aesthetic_club:12}`. Not renamed, not reclassified. Re-confirmed live this
  phase (`activeSelfVerseByTemplateKey={"aesthetic_club":14}`).
- `channel_hub` is the only structured recipe; 5 active `channel_hub` recipe
  instances (verses 151/152/153/154/158). Confirmed
  (`byStatusAndRecipe={"active:channel_hub":5}`).
- Recipe precedence (instance > manifest > builder) and the membership/subaccount
  invariant are unchanged and still clean (`ok=true`, mismatch `0`).
- **Confirmed and sharpened.** The brief's "analytics can expect
  `verse_chat_messages.verse_id`" is exactly the live failure: the harness probe
  returns `column verse_chat_messages.verse_id does not exist` (`42703`), and the
  pre-repair analytics service returned `messages:{available:true,value:0,error:"read_failed"}`.
  The repair counts through `room_id` / `channel_id` / `recipe_instance_id`
  (verified live: room ids `[29,30,31]`, channel ids `[32–38]` for verse 151).

## Phase 5 Acceptance Summary

Phase 5 (GREEN) made Look Into / capability / thread identity instance-native
(subaccount resolution by `(user_id, verse_id)`; capability scope `v:<verseId>`;
never routing by `aesthetic_club`) and explicitly recommended Phase 6 address the
read-side aggregate grouping (profile-activity counts) and the
`verse_chat_messages.verse_id` analytics/support storage-shape items that the
Channel Hub harness still flagged PARTIAL/FAIL. Phase 6 reuses the same Phase 1
canonical layer and the Phase 4/5 context-helper pattern, keeps Phase 1 (69/69),
Phase 3 (40/40), Phase 4 (59/59), and Phase 5 (55/55) contracts green, and picks
up exactly those deferred items without touching Phase 5's surfaces.

## Files Inspected

Backend: `verseArch/services/verseAnalyticsService.js`,
`verseArch/services/verseModerationService.js`,
`verseArch/controlPlane/controlOverviewService.js`,
`verseArch/controlPlane/roraSupportCatalog.js`,
`verseArch/controlPlane/supportCountsService.js`,
`verseArch/controlPlane/supportPolicyStore.js`,
`verseArch/moderationRoutes.js` (analytics/moderation route wiring),
`verseArch/verseModel.js` (chat room/channel/message helpers,
`createVerseWithRecipeInstance`, count helpers),
`verseArch/services/recipeInstanceService.js` (`getActiveRecipeInstanceForVerse`),
`roraArch/services/verseActivityService.js`,
`roraArch/models/verseActivityModel.js`,
`roraArch/services/eventInstanceContext.js`, `lookIntoInstanceContext.js`,
`verseArch/shared/verseInstanceRef.js`. Frontend:
`main/profileActivity/ProfileActivityBar.jsx`,
`main/profileActivity/cards/VerseActivityCard.jsx`.

## Files Changed

New:

- `backend-logic/roraArch/services/analyticsInstanceContext.js` — pure (DB-free)
  analytics/support instance context builder + validator, metric-scope deriver,
  pure message counter, moderation message-target resolver, profile-activity
  aggregate grouping, and support-service health classification. Exports
  `buildAnalyticsInstanceContext`, `validateAnalyticsInstanceContext`,
  `deriveMetricScope`, `countMessagesInScope`, `resolveModerationMessageTarget`,
  `groupProfileActivityEvents`, `resolveActivityAggregateGroup`,
  `selfVerseMetricScopeKey`, `classifySupportService`,
  `TELEMETRY_METRIC_CLASSES`, `INSTANCE_TELEMETRY_CLASSIFICATION`,
  `SELF_VERSE_TEMPLATE_KEY`.
- `scripts/audits/telemetrySupportTruthContract.mjs` — Phase 6 executable
  contract (10 cases, 83 assertions).
- `docs/reports/self-verse-mvp-repair/phase-06-telemetry-support-truth-report.md`
  — this report.

Modified:

- `backend-logic/verseArch/services/verseAnalyticsService.js` — message /
  active-sender / recipe-message metrics count through room/channel/recipe-instance
  joins (never `verse_chat_messages.verse_id`); the summary carries the canonical
  `instance` analytics context + metric scope.
- `backend-logic/verseArch/services/verseModerationService.js` — message-target
  validation no longer selects the nonexistent `verse_id`; resolves the verse via
  `channel_id`/`room_id` and returns the resolved target identity.
- `backend-logic/verseArch/controlPlane/controlOverviewService.js` — added an
  honest `instanceTelemetry` block + canonical instance fields on the `verse`
  block.
- `backend-logic/roraArch/services/verseActivityService.js` — aggregate grouping
  re-keyed by instance scope via `groupProfileActivityEvents`; added
  `countsByInstance`; `todayTimeline` rows carry `instanceKey` + `displayName`;
  legacy `recentActivity` built from the instance aggregate.
- `rora-frontend/src/main/profileActivity/cards/VerseActivityCard.jsx` — renders
  the instance-native aggregate (`countsByInstance` + `displayName`) so two
  self-verses no longer merge under `aesthetic_club`.
- `docs/reports/self-verse-mvp-repair/README.md` — Phase 6 index row.

No live database rows were inserted, updated, deleted, or archived.

## Data Safety Mode

Code-only (plus read-only audits/probes). Read-only DB access: the identity
audit, the Channel Hub proof harness, and a read-only live smoke that called the
repaired readers against real verse 151 (owner user 28) — all reads, no writes.
No message/event/analytics row was written for proof (the contract is pure/mock,
per §10/§12). No schema migration, no analytics/event backfill, no fixture
archival.

## Analytics / Support Findings Before Repair

1. **Analytics message metrics returned a misleading `read_failed` zero.**
   `getVerseAnalyticsSummary` → `countTable({table:"verse_chat_messages", verseId})`
   → `verse_chat_messages.eq("verse_id", …)` → `42703`. Because `42703` is not in
   `MISSING_TABLE_CODES`, the service returned `{available:true, value:0,
   error:"read_failed"}`. `distinctSenderCount` (verse-level) and
   `getChannelAnalyticsSummary` had the same `.eq("verse_id", …)` defect.
2. **Moderation message-target validation 500'd.** `ensureTargetBelongsToVerse`'s
   `message` branch did `.select("id, verse_id, channel_id, room_id")`. The
   nonexistent `verse_id` made the whole query error (`42703`) → the function
   returned `500 "message lookup failed"` before any of its (already correct)
   `channel → verse` / `room → verse` fallback logic could run.
3. **Owner/control/support overview reported no message/channel/recipe truth.**
   `buildOwnerControlOverview` surfaced members/rooms/posts/likes but no message
   count, channel count, recipe instance id, moderation readiness, or analytics
   availability — and carried no canonical instance identity (recipeKey/scope/route).
4. **Profile-activity aggregate grouping collapsed self-verses.** `activeNow` and
   `countsByVerse` keyed by `verse_key` (`aesthetic_club` for every self-verse),
   so all self-verses merged into one bucket; the frontend rendered one
   "Aesthetic Club" row.
5. **Support counts/health were verse-row-driven but unclassified.** The support
   catalog + counts already distinguished self vs predefined per row, but did not
   label services as shared platform support vs instance/recipe metrics.

## Message Analytics Storage-Shape Changes

`verseAnalyticsService.js` now:

- `resolveVerseChatScope(verseId)` fetches `verse_chat_rooms` (`id, verse_id,
  recipe_instance_id`) and `verse_chat_channels` (`id, verse_id, room_id,
  recipe_instance_id`) for the verse — the only tables that carry `verse_id`.
- `countMessagesByRooms({roomIds, sinceIso})` counts `verse_chat_messages`
  `.in("room_id", roomIds)`.
- `distinctSenderCountByRooms({roomIds, sinceIso})` counts distinct
  `sender_subaccount_id` via the same room join.
- `countMessagesByRecipeInstance({recipeInstanceId, sinceIso})` counts
  `.eq("recipe_instance_id", …)` (the Channel Hub recipe metric).
- `getChannelAnalyticsSummary` counts `.eq("channel_id", channelId)` only (the
  route already verified the channel belongs to the verse).
- The summary now returns `instance` (the canonical analytics context with route,
  navTarget, and `metricScope:{scopeKey, verseId, recipeInstanceId, roomIds,
  channelIds}`) and a new `recipe_messages` metric.
- Honest unavailability: if the rooms table itself is unreadable, `messages` /
  `active_senders` are marked `available:false` rather than a faked zero.

No path selects or filters `verse_chat_messages.verse_id`. **Verified live**:
verse 151 → `messages:{available:true,value:0}` (no `read_failed`), `channels:7`,
`active_senders:{available:true,value:0}`, scope `v:151` / roomIds `[29,30,31]` /
channelIds `[32,33,34,35,36,37,38]`.

## Moderation Target Resolution Changes

`ensureTargetBelongsToVerse` (`message` branch) now selects
`id, channel_id, room_id, recipe_instance_id` (no `verse_id`), keeps the
supplied-channel/room match checks, and resolves the verse binding through
`channel_id` (→ `ensureChannelBelongsToVerse`) or `room_id`
(→ `ensureRoomBelongsToVerse`). A message with neither binding fails closed
(`403 message verse binding unavailable`). On success it returns the resolved
target identity `{kind:"message", messageId, verseId, roomId, channelId,
recipeInstanceId}`. The pure analog `resolveModerationMessageTarget` (in the
helper) proves the same resolution for the contract: message→room→verse,
message→channel→verse(+recipe), unbound→fail-closed, cross-verse→rejected, all
with `usedVerseIdColumn:false`.

## Owner / Control / Support Overview Changes

`buildOwnerControlOverview` gained `buildInstanceTelemetry({verseId, capabilities})`
which reports, honestly:

- `roomCount` (active + total, from the capability summary),
- `channelCount` (from the repaired analytics scope),
- `messageCount` (join-counted, with `evidence:"counted via verse_chat_rooms.verse_id
  → room_id join (not verse_chat_messages.verse_id)"`),
- `recipeMessageCount` (recipe metric),
- `activeSenderCount`,
- `recipeInstanceId` / `recipeKey`,
- `moderationReadiness` (from `getModerationSummary` availability + counts),
- `analyticsAvailability` (with reason when unavailable),
- the canonical `instance` (verseId/slug/templateKey/legacyVerseKey/recipeKey/
  recipeInstanceId/route/navTarget/scopeKey).

The `verse` block also carries `legacyVerseKey`, `recipeKey`, `recipeInstanceId`,
`scopeKey`, `route`, `navTarget`. Each metric is labelled with a `metricClass`.
**Verified live** for verse 151: rooms=3, channels=7, messages=0 (with evidence),
recipeMessages=0, moderationReadiness available, analyticsAvailability available,
route `/verse/chatc/messages` (safe). Predefined verses keep their existing
overview shape (the new block degrades to honest counts/unavailable).

## Profile Activity Aggregate Changes

`getUserVerseActivitySummary` now groups via `groupProfileActivityEvents`:

- self-verse events with `context.verseInstance.verseId` → group `v:<verseId>`;
- self-verse events with no instance context → single `legacy:aesthetic_club`
  group, explicitly `legacy:true` / `ambiguous:true`, **no** invented verseId;
- predefined events → their (unique) `verse_key` group.

It returns `countsByVerse` (now keyed by instance scope so two self-verses stay
distinct), a new `countsByInstance` array of rich descriptors
(`{instanceKey, verseKey, verseId, slug, templateKey, legacyVerseKey, recipeKey,
displayName, navTarget, count, lastEventAt, isSelfVerse, legacy}`), an
instance-aware `activeNow`, and `todayTimeline` rows carrying `instanceKey` +
`displayName`. `getProfileVerseActivity`'s legacy `recentActivity` is rebuilt
from `countsByInstance`. The frontend `VerseActivityCard` prefers
`countsByInstance` and renders self-verses by `displayName` (slug), predefined by
the meta map. **Live note**: user 28 has no self-verse activity rows yet (Phase 4
unblocked recording but did not backfill), so the live aggregate shows only the
predefined `aesthetics` group (count 45) — predefined compatibility confirmed
live; the self-verse instance separation is proven by contract cases 5/6.

## Support Telemetry / Health Changes

`classifySupportService` classifies each Rora support-catalog service by
`implementationStatus`: ACTIVE/PARTIAL → `platform_support_service` (a shared
platform service, never an instance-owned metric — matching the brief's examples:
moderation pipeline, policy enforcement, content delivery, recommendation engine,
telemetry health, search index, media embedding, admin intervention),
FUTURE → `deferred` (analytics insights, scale health, media embedding),
UNAVAILABLE → `unavailable` (monetization ads). Per-instance counts
(room/channel/message/active-sender) are `instance_metric`; the recipe-stamped
message count is a `recipe_metric` (`INSTANCE_TELEMETRY_CLASSIFICATION`). No new
support system was built; existing `buildVerseSupportAttachment` /
`getSupportServiceCounts` (already verse-row-driven, self-vs-predefined separated)
are unchanged.

## Frontend Analytics / Support Changes

`VerseActivityCard.jsx` (§9.2): `normalizeActiveNowRows`, `normalizeTimelineRows`,
and `normalizeCountRows` now carry `instanceKey` + `displayName` + `isSelfVerse`;
`normalizeCountRows` prefers the instance-native `countsByInstance` array and
falls back to the legacy `countsByVerse` object; a new `resolveRowName` renders
self-verses by their backend display name (predefined by the meta map); React
keys use `instanceKey`. `ProfileActivityBar.jsx` was inspected and left unchanged
— its `navigateToVerse` already refuses `/verse/aesthetic_club` (Phase 4) and is
instance-aware. No owner/support analytics dashboard UI exists to change (the
owner overview is backend payload only here); no charts were added or polished.

## Canonical Instance Utility Usage

Backend `analyticsInstanceContext.js` consumes
`buildVerseInstanceRefFromVerseRow`, `buildVerseInstanceRefFromMembership`,
`buildVerseInstanceRefFromSubaccount`, `buildVerseRouteTarget`,
`isSelfVerseRef`/`isPredefinedVerseRef`, and `SELF_VERSE_TEMPLATE_KEY` from
`verseArch/shared/verseInstanceRef.js`. `verseAnalyticsService` and
`controlOverviewService` consume the new helper; `verseActivityService` consumes
`groupProfileActivityEvents` + `resolveActivityAggregateGroup`. The frontend
contract case 9 uses `normalizeVerseInstanceRef` + `buildVerseInstanceRoute`. No
second canonical shape was invented — the analytics context is a thin projection
of the Phase 1 ref, and `legacy.*` is an explicitly-labelled compatibility
adapter, never the identity/route/metric-scope source.

## Predefined Compatibility

Predefined analytics/support behavior is preserved: `countTable` for pins /
reports / access (which legitimately carry `verse_id`) is unchanged; predefined
analytics context routes to `/verse/<key>` with `isPredefined:true`; predefined
activity events keep their unique `verse_key` grouping; the support catalog/counts
are untouched. Contract case 7 proves predefined route `/verse/aesthetics`,
validation ok, scopeKey `aesthetics`, and predefined activity groups
(`aesthetics`, `anime`) intact. The live smoke shows the predefined `aesthetics`
activity group (count 45) preserved. The message-join repair also *improves*
predefined verses (the old `verse_id` query failed for them too); predefined
verses with no chat rooms count an honest 0.

## Self-Verse Analytics Validation

`validateAnalyticsInstanceContext` requires (self-verse) `verseId` + slug + safe
route, and surfaces error-severity warnings as failures: missing `verseId` →
`MISSING_VERSE_ID` (rejected, navTarget null — contract case 9); the metric scope
is `null`/unscopable for a self-verse with no verseId (fail closed upstream).
Live: verse 151 → `verseId=151`, `slug=chatc`, route `/verse/chatc/messages`,
scopeKey `v:151`, `validation.ok=true`.

## Self-Verse Route Safety

No analytics/support/moderation/activity path emits `/verse/aesthetic_club`:
`buildVerseRouteTarget` refuses the template key; analytics `route`/`navTarget`
are `null`/unsafe for a self-verse that cannot route safely; the owner overview
route is slug-based; the activity aggregate carries no route for the legacy
bucket. Contract cases 1, 4, 9, 10 assert "never `aesthetic_club`". Live: verse
151 → `/verse/chatc/messages`, `collapses?=false`.

## Two-Instance Analytics Separation Proof

Contract case 10: verse `151/chatc` and `152/myv`, both
`templateKey=aesthetic_club`, produce distinct scope keys (`v:151` ≠ `v:152`),
distinct nav targets (`/verse/chatc/messages` ≠ `/verse/myv/messages`), distinct
recipe instance ids, and distinct metric room scopes — no shared `aesthetic_club`
bucket. Case 2 proves recipe-instance counts do not bleed across the two
instances. The live harness confirms the structural shape (roomOverlap=0,
channelOverlap=0, distinct recipe instance ids for 151/152).

## Message Count Proof

Contract case 1: verse 151, rooms `[30]`, channels `[35]`, message
`{room_id:30, channel_id:35}` → room-scoped count `1`, channel-scoped count `1`,
`usedVerseIdColumn:false`. Case 2: recipe-stamped counts separated per instance.
Case 3: messages with **no** `verse_id` field still resolve via room/channel
joins (room-scoped `2`, channel-scoped `1`), no error. Case 8: 3 rooms / 7
channels / 0 messages → honest `0` (not a faked success, not `read_failed`).
**Live**: verse 151 messages `{available:true, value:0}` counted via room ids
`[29,30,31]` (0 messages exist yet — an honest 0).

## Moderation Target Proof

Contract case 4: a message resolves to verse `151` via its room
(`reason:"resolved_via_room"`), and via its channel with the recipe instance id
(`reason:"resolved_via_channel"`, `recipeInstanceId=704f42b4-…`); an unbound
message fails closed (`MESSAGE_VERSE_BINDING_UNAVAILABLE`); a cross-verse message
is rejected (`MESSAGE_NOT_IN_VERSE`); all with `usedVerseIdColumn:false`. The
resolved verse's analytics route is `/verse/chatc/messages` (safe). The live
target has 0 messages, so no live message-target row was exercised (write proof
is Phase 7); the storage-shape resolution is contract-proven.

## Tests / Contracts Added

`scripts/audits/telemetrySupportTruthContract.mjs` — 83 assertions across all 10
required cases (Channel Hub message count via room join; recipe-instance count
without bleed; messages without verse_id; moderation message-target resolution;
self-verse aggregate grouping; old-row legacy/ambiguous fallback; predefined
compatibility; owner/control support truth; analytics route safety; two-instance
separation). Pure / DB-free: imports only `analyticsInstanceContext.js` and the
frontend `verseInstanceRef.js`. Result: `CONTRACT_RESULT=PASS`, 83 passed, 0
failed.

## Commands Run

```txt
# pre-repair guards
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
node scripts/audits/eventInstanceNativeContract.mjs                  # PASS 59/59
node scripts/audits/lookIntoInstanceNativeContract.mjs               # PASS 55/55
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # baseline 5P/4Pa/3B/1F/1NA;
                                                                     #   verse_chat_messages.verse_id 42703 reproduced

# syntax / import / parse checks
node --check backend-logic/roraArch/services/analyticsInstanceContext.js
node --check backend-logic/verseArch/services/verseAnalyticsService.js
node --check backend-logic/verseArch/services/verseModerationService.js
node --check backend-logic/verseArch/controlPlane/controlOverviewService.js
node --check backend-logic/roraArch/services/verseActivityService.js
node --check scripts/audits/telemetrySupportTruthContract.mjs
esbuild (stdin, --loader=jsx) VerseActivityCard.jsx / ProfileActivityBar.jsx # PARSE OK
read-only live smoke: getVerseAnalyticsSummary(151) / buildOwnerControlOverview(151,28) /
                      getUserVerseActivitySummary(28)                # see Appendix D

# post-repair guards
node scripts/audits/telemetrySupportTruthContract.mjs                # PASS 83/83
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
node scripts/audits/eventInstanceNativeContract.mjs                  # PASS 59/59
node scripts/audits/lookIntoInstanceNativeContract.mjs               # PASS 55/55
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # identical distribution;
                                                                     #   embedded verseAnalytics.messages no longer read_failed
node backend-logic/tests/confidence.mjs                              # 7 passed, 2 failed (pre-existing migrations ENOENT)
```

## Pre-Repair Guard Results

- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69/0.
- Phase 3 main instance contract: `CONTRACT_RESULT=PASS`, 40/0.
- Phase 4 event instance contract: `CONTRACT_RESULT=PASS`, 59/0.
- Phase 5 Look Into contract: `CONTRACT_RESULT=PASS`, 55/0.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch `0`.
- Channel Hub harness: 5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL / 1 NOT_AVAILABLE;
  `identityInvariant.ok=true`; analytics `messages:{available:true,value:0,error:"read_failed"}`;
  moderation message-target probe `42703`.

## Post-Repair Guard Results

- Phase 6 telemetry/support contract: `CONTRACT_RESULT=PASS`, 83/0.
- Phase 1 / Phase 3 / Phase 4 / Phase 5 contracts: PASS 69/0, 40/0, 59/0, 55/0.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch `0`.
- Channel Hub harness: **identical** distribution (5 PASS / 4 PARTIAL / 3 BLOCKED
  / 1 FAIL / 1 NOT_AVAILABLE); `identityInvariant.ok=true`; **embedded
  `verseAnalytics.messages` and `channelAnalytics.messages` now read
  `{available:true,value:0}` — the `read_failed` is gone**. The harness's own
  Moderation FAIL / Analytics PARTIAL persist because the harness *itself*
  hardcodes a direct `verse_chat_messages.verse_id` probe to demonstrate the
  storage shape; the **service** the harness invokes is repaired (see below).
- Backend confidence suite: 7 passed, 2 failed — both pre-existing
  (`ENOENT … backend-logic/migrations/` RLS migration inventory), identical to the
  Phase 4/5 baseline.

## Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity`, environment
`production`: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`,
`mismatchCounts={}`, `activeSelfVerseByTemplateKey={"aesthetic_club":14}`,
`byStatusAndRecipe={"active:channel_hub":5}`. Unchanged by Phase 6 (no data written).

## Phase 1 Contract Recheck

`node scripts/audits/selfVerseInstanceRefContract.mjs`: `CONTRACT_RESULT=PASS`,
69/0. The new helper consumes the Phase 1 builders without altering them.

## Phase 3 Contract Recheck

`node scripts/audits/mainInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`, 40/0.
Phase 6 touched analytics/support/moderation/activity-aggregate readers only;
Phase 3's feed/settings/routing surfaces are unchanged.

## Phase 4 Contract Recheck

`node scripts/audits/eventInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`,
59/0. Phase 6 left event *production* unchanged; it repaired the read-side
aggregate that Phase 4 explicitly deferred.

## Phase 5 Contract Recheck

`node scripts/audits/lookIntoInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`,
55/0. Phase 6 did not touch the Look Into / capability layer.

## Phase 2 Harness Recheck

`node scripts/probes/channelHubE2EProof.mjs --read-only --json`: still runs;
`identityInvariant.ok=true`; Channel Hub re-entry `/verse/chatc/messages`
(`state.verseId=151`, safe); distribution identical to the Phase 2/3/4/5 baseline.
The PARTIAL/FAIL Analytics/Moderation cases are the harness's own
nonexistent-column probes (unchanged by design); the service evidence the harness
captures (`verseAnalytics.messages`) is now clean.

## Failures Found

None introduced by Phase 6. Pre-existing items observed (not in scope): the
confidence suite's 2 RLS-migration-inventory failures (missing
`backend-logic/migrations/` directory in this checkout); the Channel Hub harness
Moderation FAIL / Analytics PARTIAL are the harness's own hardcoded
`verse_chat_messages.verse_id` probes (the service code they wrap is repaired).

## Integration Deferred

- **Live message-write proof.** Per §12, no Channel Hub message was inserted, so
  the join-based message count is proven against an honest live `0` + the pure
  contract, not a non-zero live row. The non-zero count proof belongs to the
  Phase 7 controlled message-send certification.
- **Live self-verse activity rows.** Live data has no self-verse
  (`aesthetic_club`) activity events yet (Phase 4 unblocked recording without
  backfill), so the live aggregate shows only predefined groups; the self-verse
  instance separation is contract-proven, ready for when self-verse events
  accrue.
- **Harness probe modernization.** The Channel Hub harness still uses its own
  direct `verse_chat_messages.verse_id` probe to demonstrate the storage shape.
  Updating the harness to assert the *service* counts (now clean) is an optional
  Phase 7 harness improvement, not a Phase 6 requirement.
- **DM thread `verse_id` column** (Phase 5 note) is unchanged and not required.

## Risks Remaining

- **Counts read 0 until live traffic exists.** Every message metric is an honest
  0 today (no messages in any sampled instance). The counting logic is proven by
  contract + live scope resolution; a regression that silently zeroed a non-empty
  instance would not be caught until live messages exist (Phase 7).
- **Aggregate display depends on `context.verseInstance`.** Self-verse activity
  rows written before Phase 4 (or by a caller that omits the instance context)
  land in the `legacy:aesthetic_club` bucket rather than a per-instance group.
  This is explicitly marked legacy/ambiguous (no false identity) — display-only,
  no route risk.
- **`recipe_messages` reads 0 until messages are recipe-stamped.** Channel Hub
  rooms/channels are recipe-stamped, but messages will only carry
  `recipe_instance_id` once the Phase 7 send path stamps them; until then the
  room-scoped count is the instance metric of record (documented in the metric).

## Blocked Items

None. No escalation condition (schema migration, live data backfill, analytics/
event-row rewrite, destructive cleanup, unclear rollback) was hit. Messages carry
`room_id`/`channel_id`/`recipe_instance_id` and rooms/channels carry `verse_id`,
so instance-native counting needed no DB change.

## Phase 7 Readiness

GREEN. Analytics/support/moderation/activity-aggregate truth is instance-native
and guarded by an executable contract; the identity invariant and Phase 1/2/3/4/5
guardrails still pass. The readers are ready to count correctly the moment Channel
Hub messages exist. Phase 7 (Channel Hub reference certification) can proceed and
should exercise the controlled message-send path, then assert non-zero
room/channel/recipe message counts through these repaired readers.

## Recommended Next Action

Begin Phase 7 (Channel Hub reference certification): execute a controlled
message-send (and invite-accept/join) under an approved apply plan, then assert
the repaired analytics/owner-overview readers report the resulting non-zero
room/channel/recipe-stamped message counts, keeping
`node scripts/audits/telemetrySupportTruthContract.mjs`,
`node scripts/audits/lookIntoInstanceNativeContract.mjs`,
`node scripts/audits/eventInstanceNativeContract.mjs`,
`node scripts/audits/mainInstanceNativeContract.mjs`,
`node scripts/audits/selfVerseInstanceRefContract.mjs`, and the read-only Channel
Hub harness as pre/post guards.

## Appendix A — Telemetry / Support Truth Contract Output

```txt
Telemetry / Support Truth Contract (Phase 6)
  passed: 83
  failed: 0

CONTRACT_RESULT=PASS
```

Cases: (1) Channel Hub message count through room join (no verse_id); (2)
recipe-instance count via channel/room stamp, no bleed; (3) messages without
verse_id resolve via joins; (4) moderation message target via room/channel →
verseId (+ recipe), unbound fail-closed, cross-verse rejected, route safe; (5)
two self-verse aggregate groups `v:151`/`v:152`, no `aesthetic_club` merge; (6)
context-less old row → `legacy:aesthetic_club` (legacy/ambiguous, no invented id);
(7) predefined analytics + activity compatibility; (8) owner/control support
truth (rooms=3, channels=7, messages=honest-0, support classified
platform/deferred/unavailable); (9) analytics route safety
(`/verse/chatc/messages`, `state.verseId=151`, scopeKey `v:151`, missing-id
fail-closed, never `aesthetic_club`); (10) two self-verse analytics separation
(distinct scope keys / nav targets / recipe ids / room scopes).

## Appendix B — Identity Probe Output

```txt
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}
  activeSelfVerseByTemplateKey={"aesthetic_club":14}
  byStatusAndRecipe={"active:channel_hub":5}
```

Unchanged by Phase 6 (no data written).

## Appendix C — Channel Hub Proof Harness Output

`node scripts/probes/channelHubE2EProof.mjs --read-only --json`, mode `read-only`,
`identityInvariant.ok=true`:

```txt
PASS:    Identity invariant recheck, Canonical ref for Channel Hub,
         Owner membership/subaccount, Room/channel fetch, Re-entry route proof
PARTIAL: Two-instance separation, Invite availability, Owner control probe,
         Analytics/support probe
BLOCKED: Join/membership creation, Channel message send, Message stamping
FAIL:    Moderation probe (harness's own verse_chat_messages.verse_id probe — 42703)
N/A:     Mobile/tablet/desktop (harness is backend/read-only)
```

Distribution identical to the Phase 2/3/4/5 baseline. Key difference in the
embedded service evidence (post-repair):

```txt
target.analytics.verseAnalytics.metrics.messages   = {"available":true,"value":0}   (was {…,"error":"read_failed"})
target.analytics.channelAnalytics.metrics.messages = {"available":true,"value":0}   (was {"available":false,"value":0})
```

The Moderation FAIL / Analytics PARTIAL cases are driven by the harness's *own*
hardcoded `verse_chat_messages.verse_id` probes (kept to demonstrate the storage
shape), not by the repaired service code.

## Appendix D — Relevant Logs

- **Pre-repair bug reproduction (read-only, live).** Channel Hub harness analytics
  probe: `column verse_chat_messages.verse_id does not exist` (`42703`);
  `verseAnalytics.metrics.messages={available:true,value:0,error:"read_failed"}`;
  moderation `messageTargetSchemaProbe.available=false`.
- **Post-repair read-only live smoke** (`getVerseAnalyticsSummary(151, "all")`):
  `messages={available:true,value:0}` (no `read_failed`),
  `recipe_messages={available:true,value:0}`, `channels={available:true,value:7}`,
  `active_senders={available:true,value:0}`,
  `instance.route={pathname:"/verse/chatc/messages",state:{verseId:151},safe:true}`,
  `metricScope.scopeKey=v:151`, `roomIds=[29,30,31]`, `channelIds=[32,33,34,35,36,37,38]`.
- **Owner overview live smoke** (`buildOwnerControlOverview(151, 28)`): `verse`
  carries `recipeKey=channel_hub`, `recipeInstanceId=704f42b4-…`, `scopeKey=v:151`,
  `route=/verse/chatc/messages`; `instanceTelemetry` reports `roomCount=3`,
  `channelCount=7`, `messageCount=0` (evidence "counted via verse_chat_rooms.verse_id
  → room_id join"), `moderationReadiness.available=true`,
  `analyticsAvailability.available=true`.
- **Activity aggregate live smoke** (`getUserVerseActivitySummary(28, 720)`):
  `countsByVerse` keys `["aesthetics"]`; `countsByInstance=[{instanceKey:"aesthetics",
  verseId:null, count:45, legacy:false}]` — predefined grouping preserved; no
  self-verse activity rows exist in live data yet (self-verse separation is
  contract-proven, cases 5/6).
- **Backend confidence suite**: `7 passed, 2 failed, 9 total`; the 2 failures are
  `ENOENT … backend-logic/migrations/` (RLS migration inventory) — pre-existing
  environment state, not Phase 6 code.
- **Frontend parse checks**: esbuild (stdin, `--loader=jsx`) on
  `VerseActivityCard.jsx` and `ProfileActivityBar.jsx` → `PARSE OK`.
```
