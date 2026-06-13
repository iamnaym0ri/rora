# Phase 4 — Events / Activity Instance-Native Report

## Verdict

GREEN

## Executive Summary

Phase 4 repaired the event/activity/inbox production layer so self-verse events
stop being rejected or mis-keyed by predefined-only verse metadata and by the
shared base template key `aesthetic_club`.

The root bug was confirmed live this phase: `verseEventService.recordEvent`
validates every event's `verseKey` against the predefined-only `verse_metadata`
registry, which contains exactly four keys — `anime, car, tech, aesthetics`.
`aesthetic_club` (the base self-verse template key, the `verseKey` every
self-verse event carries) is **absent**. So before this phase **every** self-verse
hub event (`enter`, `return`, `join`, `like`, `dwell`, …) hit
`throw new Error("Unknown verse: aesthetic_club")`, was swallowed by
`recordEventSafe`, and produced **no** hub event, **no** profile activity, and
**no** friend activity. Self-verses were not "collapsed" into one bucket — they
were hard-rejected at the gate.

Phase 4 splits the gate:

- **Predefined events** keep the exact `getVerseMetadata` gate and the exact
  learning-table write set (`verse_hub_events` + `verse_global_stats_daily` +
  per-user stats + tag weights). Unchanged.
- **Self-verse events** are now validated by live instance identity (the verse
  row exists, is not predefined, carries a `verseId` and a `slug`, and resolves
  to a safe `/verse/:slug[/:surface]` route), **never** the predefined registry.
  Each self-verse event now carries a canonical instance context (`verseId`,
  `slug`, `templateKey`, `legacyVerseKey`, `recipeKey`, `recipeInstanceId`,
  `defaultSurface`, a safe `route`, and a `navTarget`) in the event's existing
  `context` JSONB, so activity/inbox consumers can re-enter the exact instance.
  Self-verses are deliberately **not** written into the predefined-recommender
  learning tables (keyed by `verse_key`), because that would re-collapse every
  self-verse onto `aesthetic_club`.

A new pure helper (`eventInstanceContext.js`) builds and validates that context
from already-fetched rows, consuming only the Phase 1 canonical instance
reference layer. The Phase 4 self-verse enter/return fan-out now passes
`verseId`/`slug` into `emitEnteredVerse`, so the (already instance-aware) friend
activity card routes to the exact instance; the join and set-default callsites
thread `verseId` so live self-verse joins/enters are instance-native end to end.
On the frontend, the profile-activity verse chip was hardened to never navigate
to `/verse/aesthetic_club`, and a canonical inbox verse-route normalizer was
added (the live inbox consumer was already slug-safe).

Post-repair: a new executable Phase 4 contract passes 59/59 across all 10
required cases; the Phase 1 instance contract still passes 69/69; the Phase 3
main instance contract still passes 40/40; the identity invariant is still
`ok=true` with mismatch count `0`; and the Phase 2 Channel Hub proof harness runs
with the **identical** result distribution as the pre-repair baseline. A
read-only live smoke against real verse 151 confirms the resolver + helper
produce `/verse/chatc/messages` (safe, `state.verseId=151`, no collapse). No live
production data was mutated and no event was live-written for proof.

## Scope

In scope and completed: the `recordEvent` validation gate; a pure event instance
context builder/validator; self-verse event payload shape (canonical instance
context in `context` JSONB + a safe `navTarget`); the self-verse enter/return
friend-activity fan-out; profile-activity write + timeline re-entry data; the
join/set-default live callsites; frontend inbox verse-route normalization and the
profile-activity verse chip route-safety guard; an executable Phase 4 contract.

Out of scope (untouched, by the brief): Look Into / capability identity (Phase 5),
telemetry/analytics/support counting (Phase 6), the Channel Hub
`verse_chat_messages.verse_id` moderation/analytics storage-shape mismatch
(Phase 6/7), Channel Hub message send/stamping and invite/join writes (Phase 7),
recommendation candidate universe, recipe builders, the compiler, schema, and
live data. The profile-activity **aggregate** grouping (`active now` / counts) is
left template-keyed on read by design (see Integration Deferred).

## Executor

Claude Code / Claude Opus 4.8. No escalation condition was hit: no schema
migration, no live data backfill, no rewrite of existing event rows, no
destructive cleanup, no fixture archival. Event storage carries instance identity
in the existing `context` JSONB column without any DB change, so Fable was not
required; the repair was delicate runtime surgery (not a broad sweep), so Codex
was not used.

## Context Ingested

All required context (parkingLot.md §4) was read in full:

- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md`
- `docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md`
- `docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md`
- `docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`
- `scripts/audits/selfVerseInstanceRefContract.mjs`
- `scripts/audits/mainInstanceNativeContract.mjs`
- `scripts/probes/channelHubE2EProof.mjs`
- `backend-logic/verseArch/shared/verseInstanceRef.js`
- `rora-frontend/src/main/utils/verseInstanceRef.js`
- `backend-logic/roraArch/services/feedInstancePlan.js`

Missing files (noted, not blocking):

- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
  and `phase-00b-identity-data-repair-report.md` — **present** and read (the
  README/Phase 1/3 reports also embed their results).
- `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md` and
  `docs/reports/self-verse-platform-integration-map-2026-06-11.md` — **present**
  (untracked at repo root per `git status`); their facts were already embedded in
  the Phase 1/3 reports and re-confirmed live.
- `docs/parking2.md` / `docs/parking3.md` — present; treated as stale
  pre-correction strategy prompts (called out by Phase 0/3), not relied upon.

No expected file was genuinely absent; the embedded packet was self-contained.

## Embedded Context Confirmed

- `aesthetic_club` is the single base self-verse template key (not a recipe, not
  identity); 14 active self-verses all carry it (probe re-confirmed live this
  phase). Not renamed, not reclassified, not treated as a recipe.
- `channel_hub` is the only structured recipe; 5 active `channel_hub` recipe
  instances (verses 151/152/153/154/158). Confirmed.
- Recipe precedence (instance > manifest > builder) and the membership/subaccount
  invariant are unchanged and still clean (`ok=true`, mismatch `0`).
- **Correction/refinement to the brief's framing.** The brief describes the bug
  as "reject **or** mis-key (collapse)". The live state is specifically
  **rejection**: `verse_metadata` = `{anime, car, tech, aesthetics}`,
  `aesthetic_club` absent, so self-verse events `throw "Unknown verse"` and are
  swallowed — they were never recorded at all, so there was no collapsed bucket to
  un-collapse. The repair both unblocks recording and makes it instance-native.

## Phase 3 Acceptance Summary

Phase 3 (GREEN) made Main feed/settings/routing/privacy instance-native
(self-verse posts scoped by `verse_subaccount_id`, never
`verse_type=aesthetic_club`; pin/favourite/default isolated by `verseId`;
`openVerseFromMain` refuses `/verse/aesthetic_club`) and explicitly **deferred
inbox nav-target production to Phase 4**. Phase 4 consumes the same Phase 1
canonical layer Phase 3 used, keeps the Phase 3 `mainInstanceNativeContract`
(40/40) and Phase 1 contract (69/69) green, and picks up the deferred event-system
work without touching Phase 3's surfaces.

## Files Inspected

Backend: `roraArch/services/verseEventService.js`,
`roraArch/services/verseActivityService.js`,
`roraArch/services/friendActivityService.js`,
`roraArch/services/verseHubService.js`, `roraArch/services/verseLikeService.js`,
`roraArch/services/inboxService.js`, `roraArch/models/inboxModel.js`,
`roraArch/models/verseEventModel.js`, `roraArch/models/verseActivityModel.js`,
`roraArch/contracts/verseMetadataRegistry.js`,
`roraArch/schemas/verseHubEventSchema.js`, `roraArch/mainController.js`
(event route), `verseArch/verseModel.js` (`fetchVerseById`/`fetchVerseBySlug`),
`verseArch/shared/verseInstanceRef.js`. Frontend:
`main/inbox/inboxEventRegistry.js`, `main/components/MainInboxItem.jsx`,
`main/MainShell.jsx` (`navigateInboxTarget` / `runInboxAction`),
`main/profileActivity/ProfileActivityBar.jsx`,
`main/profileActivity/cards/FriendsActivityCard.jsx`,
`main/profileActivity/lib/activityNormalize.js`,
`main/utils/verseInstanceRef.js`.

## Files Changed

New:

- `backend-logic/roraArch/services/eventInstanceContext.js` — pure (DB-free)
  event instance context builder + validator. Exports
  `buildEventInstanceContext`, `validateEventInstanceContext`,
  `looksLikeSelfVerseEvent`, `SELF_VERSE_TEMPLATE_KEY`.
- `scripts/audits/eventInstanceNativeContract.mjs` — Phase 4 executable contract
  (10 cases, 59 assertions).
- `docs/reports/self-verse-mvp-repair/phase-04-events-activity-instance-report.md`
  — this report.

Modified:

- `backend-logic/roraArch/services/verseEventService.js` — split validation gate
  (predefined `verse_metadata` vs self-verse live instance identity); self-verse
  events carry canonical context in `context` JSONB; instance identity threaded
  into `emitEnteredVerse` + `recordProfileActivitySafe`; predefined-recommender
  learning writes skipped for self-verses.
- `backend-logic/roraArch/services/verseActivityService.js` — profile-activity
  timeline surfaces per-event `verseInstance`/`navTarget` (re-entry data) from the
  context JSONB; aggregate grouping unchanged.
- `backend-logic/roraArch/services/verseHubService.js` — join (×4) and
  set-default callsites pass `verseId` so live self-verse joins/enters are
  instance-native.
- `rora-frontend/src/main/inbox/inboxEventRegistry.js` — added
  `normalizeInboxVerseRoute` (canonical safe verse re-entry from an inbox
  payload).
- `rora-frontend/src/main/profileActivity/ProfileActivityBar.jsx` —
  `navigateToVerse` refuses to navigate to `/verse/aesthetic_club`.
- `docs/reports/self-verse-mvp-repair/README.md` — Phase 4 index row.

No live database rows were inserted, updated, deleted, or archived.

## Data Safety Mode

Code-only (plus read-only audits/probes). Read-only DB access: the identity
audit, the Channel Hub proof harness, a verse_metadata key probe, and a read-only
live smoke that fetched real verse 151 and built (but did not write) an event
context. **No event was live-written for proof** (the contract is pure/mock, per
§10/§12). No schema migration, no event/inbox backfill, no fixture archival.

## Event Collapse Findings Before Repair

1. **Hard rejection at the gate.** `recordEvent` → `getVerseMetadata("aesthetic_club")`
   → `null` → `throw "Unknown verse: aesthetic_club"`. `verse_metadata` keys are
   `{anime, car, tech, aesthetics}`; `aesthetic_club` is absent. Every self-verse
   `enter`/`return`/`join`/`like`/`dwell`/`dismiss` event was rejected and
   swallowed by `recordEventSafe`.
2. **No self-verse friend activity.** Because `recordEvent` threw before reaching
   the `emitEnteredVerse` fan-out, self-verse `enter`/`return` produced no
   `friend_entered_verse` rows at all (the emitter already accepted optional
   `verseId`/`slug`, but the caller never reached it / never passed them).
3. **No self-verse profile activity.** `recordProfileActivitySafe` was never
   reached for self-verses, so Card 1's profile activity bar showed nothing for
   self-verse usage.
4. **Frontend collapse risk on the fallback path.** `ProfileActivityBar`'s
   `navigateToVerse` fell back to `navigate('/verse/' + key)`; had a self-verse
   `friend_entered_verse` row ever existed without a `slug`, the key
   (`aesthetic_club`) would have produced `/verse/aesthetic_club`.

The inbox event producers (`inboxService`) and the live inbox consumer
(`MainShell.navigateInboxTarget` / `runInboxAction`) were inspected and found
**already safe**: verse invites carry `verseId` + `verseSlug` in the action
payload and route through `/verse/:slug/...` (via `resolveVerseEntryPath`), never
`/verse/:templateKey`.

## recordEvent / Event Gate Changes

`recordEvent(userId, params)` now:

1. Reads optional instance hints (`verseId`, `slug`, `templateKey`,
   `subaccountId`, `isPredefined`) from either top-level params or the
   passthrough `context` (the `/verses/event` Zod schema already allows arbitrary
   `context` keys — no schema change).
2. Classifies the event via `looksLikeSelfVerseEvent` (self when
   `verseKey === aesthetic_club`, `templateKey === aesthetic_club`, or an explicit
   `isPredefined === false`).
3. **Self-verse path:** resolves the verse row read-only
   (`verseModel.fetchVerseById` then `fetchVerseBySlug`), builds the event
   instance context, and runs `validateEventInstanceContext(..., {requireSafeRoute:true})`.
   On failure it throws `SELF_VERSE_EVENT_IDENTITY_INCOMPLETE` (swallowed by
   `recordEventSafe`, exactly as a rejected event is today — no silent success).
   The predefined `verse_metadata` gate is **not** consulted.
4. **Predefined path:** unchanged — `getVerseMetadata` existence + `isEnabled`
   gate, `meta.tags` for tag weighting.

The validation is not "anything goes": a self-verse must have a real verse row,
a `verseId`, a `slug`, and a safe route; unknown keys with no instance identity
are rejected.

## Event Instance Context Changes

`eventInstanceContext.buildEventInstanceContext({ verse, membership, subaccount,
recipeInstance, actor, target, route, legacy })` (pure) resolves the canonical
ref via the Phase 1 builders (membership > subaccount > verse-row > synthetic
from legacy hints), builds a safe route via `buildVerseRouteTarget`, and returns:

```
{ instanceRef, eventVerseContext: {
    verseId, slug, templateKey, legacyVerseKey, recipeKey, recipeInstanceId,
    defaultSurface, isPredefined, viewer, actor, target,
    route: { pathname, state:{verseId}, safe },
    navTarget: { type, verseId, slug, templateKey, recipeKey, recipeInstanceId,
                 defaultSurface, path, state },
    legacy: { verseType, versetype },   // compatibility only — never the route source
    warnings,
} }
```

`validateEventInstanceContext` requires `verseId` + `slug` + safe route for
self-verses (and surfaces any `error`-severity warning, e.g. a
membership/subaccount mismatch) and a usable key/slug for predefined.

## Inbox Event Nav Target Changes

Backend inbox event **production** (`inboxService`) was inspected and found
already instance-safe for verses — `emitVerseInviteReceived` writes
`nav_target: { route:"verse_invite", token, verseId }` and an `action_payload`
carrying `verseId` + `verseSlug` + `verseName` + `verseTemplateKey`. No
`/verse/aesthetic_club` nav target is produced by any inbox emitter. The inbox
event storage (`inbox_events.nav_target` JSONB + `action_payload` JSONB) can hold
the canonical nav target with no schema change, so no schema blocker arose.

Frontend: added `normalizeInboxVerseRoute(event)` to `inboxEventRegistry.js`,
which builds a safe `/verse/:slug[/:surface]` route (with `state.verseId`) from an
inbox event's verse-bearing payload using `normalizeVerseInstanceRef` +
`buildVerseInstanceRoute`, returning `null` (never `/verse/aesthetic_club`) when a
self-verse would collapse. The live consumer (`navigateInboxTarget`) was already
slug-safe and is therefore left unchanged (documented).

## Activity Payload Changes

- **Friend activity** (`emitEnteredVerse`): `recordEvent` now passes
  `{verseId, slug, defaultSurface, isPredefined}` on `enter`/`return`, so the
  `friend_entered_verse` payload carries instance identity. `FriendsActivityCard`
  already reads `verseId`/`slug`/`defaultSurface` and routes the verse chip via
  `ProfileActivityBar.navigateToVerse(verseKey, instance)`.
- **Profile activity** (`recordProfileActivity`): receives the enriched `context`
  (now including `verseInstance`) and stores it in
  `user_verse_activity_events.context` (existing JSONB). The activity-summary read
  (`getUserVerseActivitySummary`) now surfaces per-event `verseId`/`slug`/`navTarget`
  in the `todayTimeline`, so a card can re-enter the exact instance. The aggregate
  `activeNow`/`countsByVerse` grouping stays template-keyed on read (display
  compatibility) — see Integration Deferred.

## Frontend Inbox / Activity Route Changes

- `inboxEventRegistry.normalizeInboxVerseRoute` — new canonical safe verse
  re-entry helper (never emits `/verse/aesthetic_club`).
- `ProfileActivityBar.navigateToVerse` — route-safety guard: if the only key
  available is `aesthetic_club` and there is no safe instance slug, it refuses
  rather than navigate to `/verse/aesthetic_club`. The instance-aware branch
  (`/verse/:slug[/:surface]` + `state.verseId`) is unchanged. Predefined keys keep
  `/verse/:key`.
- The live inbox consumer (`MainShell.navigateInboxTarget` / `runInboxAction`) was
  proven already safe and left unchanged.

## Canonical Instance Utility Usage

Backend `eventInstanceContext.js` consumes `buildVerseInstanceRefFromVerseRow`,
`buildVerseInstanceRefFromMembership`, `buildVerseInstanceRefFromSubaccount`,
`buildVerseRouteTarget`, `isSelfVerseRef`/`isPredefinedVerseRef`, and
`SELF_VERSE_TEMPLATE_KEY` from `verseArch/shared/verseInstanceRef.js`.
`verseEventService.js` consumes the new helper + `SELF_VERSE_TEMPLATE_KEY`.
Frontend `inboxEventRegistry.js` consumes `normalizeVerseInstanceRef` +
`buildVerseInstanceRoute`; `ProfileActivityBar.jsx` consumes
`SELF_VERSE_TEMPLATE_KEY`. No second canonical shape was invented — the event
context is a thin event/inbox projection of the Phase 1 ref, and `legacy.*` is an
explicitly-labelled compatibility adapter, never the identity/route source.

## Predefined Compatibility

Predefined events are byte-for-byte on the prior path: the `getVerseMetadata`
existence + `isEnabled` gate, the `verse_global_stats_daily` aggregate write, the
per-user `verse_user_verse_stats` write, and the `updateTagWeights(meta.tags)`
write all still fire for predefined verses. Contract case 1 proves a predefined
event yields `isPredefined=true`, legacy `verseType="aesthetics"`, route
`/verse/aesthetics`, and `validation.ok=true`; the Phase 1 contract (69/69)
re-confirms predefined route compatibility. The dwell→`verse_feed_events`
cross-write is now gated to predefined-only (it resolves the seat by template key
via `fetchSubAccountUser`, which is unambiguous only for predefined verses);
self-verse dwell never reached that path before (it was rejected), so this is not
a behavior loss.

## Self-Verse Event Validation

Self-verse events validate by instance, not the predefined registry:

- missing `verseId` → `MISSING_VERSE_ID`, rejected (contract case 3);
- missing `slug` → `MISSING_SLUG` + unsafe route, rejected, `navTarget=null`
  (contract case 4);
- membership/subaccount verse mismatch → `MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH`,
  rejected (contract case 9);
- a full verse row → accepted, `navTarget`/route instance-native (cases 2, 5, 8).

A read-only live smoke against real verse 151 returned `verseId=151`,
`slug=chatc`, `route=/verse/chatc/messages` (safe, `state.verseId=151`),
`validation.ok=true`, no collapse.

## Self-Verse Route Safety

No event/activity/inbox path emits `/verse/aesthetic_club` for a self-verse:
`buildVerseRouteTarget`/`buildVerseInstanceRoute` refuse the template key;
`navTarget` is `null` when a self-verse cannot route safely;
`normalizeInboxVerseRoute` returns `null` rather than collapse; and
`ProfileActivityBar.navigateToVerse` refuses the `aesthetic_club` fallback.
Contract cases 2, 4, 5, 6, 7, 10 assert "never `aesthetic_club`".

## Two-Instance Activity Separation Proof

Contract case 6: `verse 151/chatc` and `verse 152/myv`, both
`templateKey=aesthetic_club`, produce distinct `verseId`s, distinct slugs,
distinct routes (`/verse/chatc/messages` ≠ `/verse/myv/messages`), distinct
`navTarget.path`, and distinct `navTarget.state` — no shared `aesthetic_club`
identity bucket. The two live Channel Hub instances 151/152 confirm this shape via
the Channel Hub proof harness (`roomOverlap=0`, `channelOverlap=0`, distinct
recipe instance ids).

## Membership/Subaccount Event Context Proof

Contract case 8 (matching `membership.verse_id=151` / `subaccount.verse_id=151`):
`validation.ok=true`, `viewer.subaccountId=221`, `actor.subaccountId=221`, no
mismatch warnings. Contract case 9 (`membership.verse_id=151` /
`subaccount.verse_id=152`): `MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH` surfaced and
`validation.ok=false` — the event is not accepted silently. The detection reuses
the Phase 1 `detectMembershipSubaccountMismatch`.

## Tests / Contracts Added

`scripts/audits/eventInstanceNativeContract.mjs` — 59 assertions across all 10
required cases (predefined compatibility; self-verse validation by instance;
missing verseId; missing slug; inbox nav target; two-instance separation;
compatibility fields; matching membership/subaccount; mismatched
membership/subaccount; frontend inbox normalization). Pure / DB-free: imports only
`eventInstanceContext.js`, the Phase 1 frontend `verseInstanceRef.js`, and the
frontend `inboxEventRegistry.js`. Result: `CONTRACT_RESULT=PASS`, 59 passed,
0 failed.

## Commands Run

```txt
# pre-repair guards
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # baseline 5P/4Pa/3B/1F/1NA
# verse_metadata key probe (read-only)                               # {anime,car,tech,aesthetics}; aesthetic_club absent

# syntax / import checks
node --check backend-logic/roraArch/services/eventInstanceContext.js
node --check backend-logic/roraArch/services/verseEventService.js
node --check backend-logic/roraArch/services/verseActivityService.js
node --check backend-logic/roraArch/services/verseHubService.js
node --check scripts/audits/eventInstanceNativeContract.mjs
node --check rora-frontend/src/main/inbox/inboxEventRegistry.js
npx esbuild ProfileActivityBar.jsx (parse-only)                      # exit 0
import smoke (env loaded): verseEventService / verseActivityService  # load OK, exports present
read-only live smoke: fetchVerseById(151) -> buildEventInstanceContext # /verse/chatc/messages, ok

# post-repair guards
node --check scripts/audits/eventInstanceNativeContract.mjs          # OK
node scripts/audits/eventInstanceNativeContract.mjs                  # PASS 59/59
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # same distribution as baseline
node backend-logic/tests/confidence.mjs                              # 7 passed, 2 failed (pre-existing env: missing migrations/)
```

## Pre-Repair Guard Results

- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Phase 3 main instance contract: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`.
- Channel Hub proof harness: ran read-only; 5 PASS / 4 PARTIAL / 3 BLOCKED /
  1 FAIL / 1 NOT_AVAILABLE; identity `ok=true`; re-entry `/verse/chatc/messages`.
- `verse_metadata` probe: keys `{anime, car, tech, aesthetics}`; `aesthetic_club`
  absent (confirms the rejection bug class).

## Post-Repair Guard Results

- Phase 4 event contract: `CONTRACT_RESULT=PASS`, 59 passed, 0 failed.
- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Phase 3 main instance contract: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`.
- Channel Hub proof harness: **identical** distribution to baseline (5 PASS /
  4 PARTIAL / 3 BLOCKED / 1 FAIL / 1 NOT_AVAILABLE); identity `ok=true`; re-entry
  `/verse/chatc/messages` (`state.verseId=151`, safe). No new partials/failures.
- Backend confidence suite: 7 passed, 2 failed — both pre-existing
  (`ENOENT … backend-logic/migrations/`), unrelated to Phase 4; identical to the
  Phase 3 baseline.

## Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity`, environment
`production`: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`,
`mismatchCounts={}`. Unchanged by Phase 4 (no data written).

## Phase 1 Contract Recheck

`node scripts/audits/selfVerseInstanceRefContract.mjs`: `CONTRACT_RESULT=PASS`,
69 passed, 0 failed. The new event helper consumes the Phase 1 builders without
altering them.

## Phase 3 Contract Recheck

`node scripts/audits/mainInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`,
40 passed, 0 failed. Phase 4 touched events/activity/inbox only; Phase 3's
feed/settings/routing surfaces are unchanged.

## Phase 2 Harness Recheck

`node scripts/probes/channelHubE2EProof.mjs --read-only --json`: still runs;
`identityInvariant.ok=true`; Channel Hub target `151/chatc` re-entry
`/verse/chatc/messages` (`state.verseId=151`, safe) still PASS; result
distribution identical to the Phase 2/3 baseline. The PARTIAL/BLOCKED/FAIL cases
are the same Phase 6/7 write/storage-shape items — Phase 4 did not regress or
newly partial any case.

## Failures Found

None introduced by Phase 4. Pre-existing items observed (not in Phase 4 scope):
the Channel Hub harness Moderation FAIL + Analytics PARTIAL
(`verse_chat_messages.verse_id` absent — count via room/channel joins, Phase 6);
the confidence suite's 2 RLS-migration-inventory failures (missing
`backend-logic/migrations/` directory in this checkout).

## Integration Deferred

- **Profile-activity aggregate grouping** (`getUserVerseActivitySummary`'s
  `activeNow`/`countsByVerse`) stays keyed by `verse_key` (`aesthetic_club`) on
  read — an aggregate display, not a per-instance re-entry surface. The
  per-event `verseId`/`slug`/`navTarget` is now surfaced in `todayTimeline` for
  re-entry; re-keying the aggregate counts by `verseId` is a read-side display
  change left as follow-on (it does not affect route safety or re-entry).
- **`verse_hub_events` / `user_verse_activity_events` row keying** stays
  `verse_key=aesthetic_club` (template) with the instance identity in `context`
  JSONB — no schema migration. Full instance-keyed columns are a Phase 6
  analytics/schema concern.
- **Opportunistic callsites** (`verseLikeService.toggleVerseLike`,
  `verseHubService` favourite/leave) still pass only the template key; for
  self-verses these fail-safe (rejected, swallowed) exactly as before. They can be
  threaded with `verseId` in a later pass where the instance id is in scope; not
  required for any GREEN guard.
- **Look Into / analytics-support / Channel Hub message stamping / invite-accept
  writes** → Phases 5–7 (explicitly out of scope).

## Risks Remaining

- **Self-verse events depend on callers supplying `verseId`.** The join and
  set-default callsites now thread it; the frontend `/verses/event` route accepts
  it via `context`. A self-verse event from a caller that omits `verseId` is
  rejected (swallowed) — the same observable outcome as before this phase (no
  regression), but it means full self-verse event coverage requires callers to
  pass the instance id. Tracked, not a collapse.
- **Read-side aggregate grouping** (above) means the profile-activity *counts*
  view still groups two self-verses together; re-entry is instance-native, the
  count display is not. Display-only, no route risk.
- **No live event write was executed** (data-safety §12), so end-to-end recording
  is proven by a read-only live build + the pure contract, not by a live inserted
  row. A controlled live-write proof belongs to a later certification phase.

## Blocked Items

None. No escalation condition (schema migration, live data backfill, event-row
rewrite, destructive cleanup, unclear rollback) was hit. Event storage carried
the canonical context in existing JSONB columns without a schema change.

## Phase 5 Readiness

GREEN. Events/activity/inbox production is instance-native and guarded by an
executable contract; the identity invariant and Phase 1/2/3 guardrails still pass.
Phase 5 (Look Into / capability identity repair) can proceed and should reuse the
Phase 1 canonical ref + this Phase 4 event context pattern (carry `verseId` /
`slug` / `recipeKey` / `defaultSurface`; never route by `aesthetic_club`) for any
Look Into / capability surface that currently identifies self-verses by template
key.

## Recommended Next Action

Begin Phase 5 (Look Into / capability identity repair): make Look Into summaries
and capability gating carry the canonical instance reference (`verseId`, `slug`,
`recipeKey`, `defaultSurface`) instead of `versetype`, keeping
`node scripts/audits/eventInstanceNativeContract.mjs`,
`node scripts/audits/mainInstanceNativeContract.mjs`,
`node scripts/audits/selfVerseInstanceRefContract.mjs`, and the read-only Channel
Hub harness as pre/post guards.

## Appendix A — Event Instance Contract Output

```txt
Event Instance-Native Contract (Phase 4)
  passed: 59
  failed: 0

CONTRACT_RESULT=PASS
```

Cases covered: (1) predefined event compatible (route `/verse/aesthetics`,
validation ok); (2) self-verse validated by instance (`/verse/chatc/messages`);
(3) missing verseId rejected (`MISSING_VERSE_ID`); (4) missing slug rejected
(unsafe route, `navTarget=null`); (5) self-verse inbox navTarget (verseId+slug+
`state.verseId`); (6) two same-template self-verses separate; (7) compatibility
`legacy.verseType`/`versetype` present, route built from slug not `aesthetic_club`;
(8) matching membership/subaccount (viewer/subaccount identity, no mismatch);
(9) mismatched membership/subaccount rejected (`MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH`);
(10) frontend inbox normalization (`normalizeInboxVerseRoute` + `normalizeVerseInstanceRef`/
`buildVerseInstanceRoute`, safe route, `state.verseId` preserved, non-verse event → null).

## Appendix B — Identity Probe Output

```txt
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}
```

`activeSelfVerseByTemplateKey={"aesthetic_club":14}`,
`active channel_hub recipe instances=5`, self-verse subaccount versetype
`{"aesthetic_club":12}`. Unchanged by Phase 4 (no data written).

## Appendix C — Channel Hub Proof Harness Output

`node scripts/probes/channelHubE2EProof.mjs --read-only --json`, mode `read-only`,
`identityInvariant.ok=true`:

```txt
PASS:    Identity invariant recheck, Canonical ref for Channel Hub,
         Owner membership/subaccount, Room/channel fetch, Re-entry route proof
PARTIAL: Two-instance separation, Invite availability, Owner control probe,
         Analytics/support probe
BLOCKED: Join/membership creation, Channel message send, Message stamping
FAIL:    Moderation probe (verse_chat_messages.verse_id absent — Phase 6/7)
N/A:     Mobile/tablet/desktop (harness is backend/read-only)
```

Distribution identical to the Phase 2/3 baseline; Phase 4 introduced no new
partials or failures. Channel Hub re-entry remained `/verse/chatc/messages` with
`state.verseId=151`, `safe=true`.

## Appendix D — Relevant Logs

- `verse_metadata` key probe (read-only): `{anime, car, tech, aesthetics}`;
  `aesthetic_club` present? `false` — confirms self-verse events were hard-rejected
  before this phase.
- Read-only live smoke (`fetchVerseById(151)` → `buildEventInstanceContext`):
  `verseId=151 | slug=chatc | templateKey=aesthetic_club | recipeKey=channel_hub`;
  `route=/verse/chatc/messages | safe=true | state={"verseId":151}`;
  `navTarget.path=/verse/chatc/messages`; `validation.ok=true`; `collapses? false`.
- Import smoke (env loaded): `verseEventService` exports
  `SELF_VERSE_TEMPLATE_KEY, recordEvent, recordEventSafe`; `verseActivityService`
  loads, `recordProfileActivitySafe` present.
- Backend confidence suite: `7 passed, 2 failed, 9 total`; the 2 failures are
  `ENOENT … backend-logic/migrations/` (RLS migration inventory) — pre-existing
  environment state, not Phase 4 code.
- Frontend parse checks: `node --check inboxEventRegistry.js` OK; esbuild
  parse-only on `ProfileActivityBar.jsx` exit 0.
```
