# Phase 3 — Main Instance-Native Repair Report

## Verdict

GREEN

## Executive Summary

Phase 3 removed self-verse instance collapse from Main and its adjacent
navigation/settings/feed surfaces. Before this phase, Main identified self-verses
by their shared base template key `aesthetic_club` in three load-bearing places —
the joined-verse feed query (`contentDeliveryService.getJoinedVerseFeed`), the
joined-list / settings payloads (`mainController` joined-list route, the
`useJoinedVerseList` hook, and `MainShell.mapJoinedRows`), and the feed privacy
filter — so two self-verses sharing the `aesthetic_club` template would merge in
the feed, share pin/favourite/default state, route to `/verse/aesthetic_club`,
and overwrite each other's follow maps.

Phase 3 consumes the Phase 1 canonical instance reference layer to make each of
those surfaces instance-native:

- The joined-verse feed now scopes self-verse posts by the viewer's joined
  self-verse **subaccount ids** (`verse_subaccount_id IN [...]`), never by
  `verse_type = aesthetic_club`; predefined verses keep their safe legacy key
  scope. Self-verse feed re-entry routes through the verse's own slug +
  manifest surface and carries the full instance identity into the nav target.
- The feed privacy/follow filter keys the viewer's seat by instance scope
  (`v:${verseId}` for self-verses) instead of the shared template key, so one
  self-verse's follow map can no longer overwrite a sibling's.
- Default / pin / favourite isolation is now resolved from the verseId lists for
  self-verses (key lists only for predefined) in the backend joined-list route,
  the `useJoinedVerseList` hook, and `MainShell.mapJoinedRows`. The rule lives in
  one pure, contract-tested helper (`resolveInstanceSettingFlags`) shared by the
  backend route and the Phase 3 contract.
- `MainShell.openVerseFromMain` now refuses to route a self-verse to
  `/verse/aesthetic_club`; it routes through `/verse/:slug[/:surface]` with
  `state.verseId` preserved, or refuses rather than collapse.

A new pure planner module (`feedInstancePlan.js`) and a new executable Phase 3
contract (`scripts/audits/mainInstanceNativeContract.mjs`, 40 assertions across
all 7 required cases) were added. Post-repair: the Phase 3 contract passes 40/40,
the Phase 1 instance contract still passes 69/69, the identity invariant is still
`ok=true` with mismatch count `0`, and the Phase 2 Channel Hub proof harness
still runs with the exact same result distribution as before (no new partials
introduced by Phase 3). No live production data was mutated.

## Scope

In scope and completed: Main joined-verse feed query + re-entry routing + privacy
filter; joined-list / settings default/pin/favourite isolation (backend route +
two frontend consumers); Main self-verse route opening safety; saved-content nav
target shaping at the feed producer. Out of scope (untouched): self-verse events,
Look Into, analytics/support, Channel Hub message stamping, invite/join writes,
recommendation candidate universe, recipe builders, the compiler, schema, and
live data. Share re-entry was already instance-safe (Phase 11A) and needed no
change; inbox nav-target **production** is event-system work owned by Phase 4 and
is explicitly deferred.

## Executor

Claude Code / Claude Opus 4.8. No escalation condition was hit: no live DB
mutation, no schema migration, no identity-creation/membership-persistence change,
and no destructive default/favourite/pinned migration was required. Fable and
Codex were not needed.

## Context Ingested

All required context (parkingLot.md §4) was read in full:

- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
- `docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md`
- `docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md`
- `docs/reports/self-verse-mvp-repair/phase-01-instance-reference-contract.md`
- `docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`
- `scripts/audits/selfVerseInstanceRefContract.mjs`
- `scripts/probes/channelHubE2EProof.mjs`
- `backend-logic/verseArch/shared/verseInstanceRef.js`
- `rora-frontend/src/main/utils/verseInstanceRef.js`
- `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`
- `docs/reports/self-verse-platform-integration-map-2026-06-11.md`

`docs/parking2.md` and `docs/parking3.md` were noted (pre-correction strategy
prompts, called out as stale by Phase 0); not relied upon. No expected file was
missing.

## Embedded Context Confirmed

- `aesthetic_club` is the single base self-verse template key (not a recipe, not
  identity); 14 active self-verses all carry it (probe re-confirmed live this
  phase). Not renamed, not reclassified.
- `channel_hub` is the only structured recipe; 5 active `channel_hub` recipe
  instances (verses 151/152/153/154/158). Confirmed.
- Recipe identity precedence (instance > manifest > builder) and the
  membership/subaccount invariant are unchanged and still clean.
- One correction to an assumption in the brief: `verses.default_surface` is **not
  a physical column** in the live schema (the default surface lives in
  `compiled_payload.manifest.runtime.defaultSurface`). The Phase 3 verse-row
  query therefore selects `compiled_payload` and lets the Phase 1 utilities read
  the surface from the manifest, rather than selecting a non-existent column.

## Phase 2 Acceptance Summary

Phase 2 (GREEN for its proving-loop deliverable) provided the read-only Channel
Hub proof harness used here as a pre/post guard, inventoried 5 active Channel Hub
instances, and confirmed identity + instance-contract + re-entry route safety.
Its FAIL (moderation message-target schema) and PARTIAL (analytics) findings are
pre-existing storage-shape items owned by Phases 6/7 and are out of Phase 3 scope.
Phase 3 used `node scripts/probes/channelHubE2EProof.mjs --read-only --json` as a
guardrail and did not claim any live write certification.

## Files Inspected

Backend: `roraArch/services/contentDeliveryService.js`,
`roraArch/services/verseHubService.js`, `roraArch/mainController.js`,
`roraArch/models/verseHubModel.js`, `roraArch/services/savedContentService.js`,
`roraArch/contracts/contentPacket.js`, `verseArch/shared/verseInstanceRef.js`,
`shared/db.js`. Frontend: `main/MainShell.jsx`,
`main/utils/verseEntryPath.js`, `main/utils/verseInstanceRef.js`,
`main/utils/versePriority.js`,
`main/verseSettings/hooks/useJoinedVerseList.js`,
`main/verseSettings/lib/validateVerseKey.js`,
`main/inbox/inboxEventRegistry.js`, `pages/ShareLandingPage.jsx`.

## Files Changed

New:

- `backend-logic/roraArch/services/feedInstancePlan.js` — pure (DB-free) feed +
  settings instance planner. Exports `planJoinedVerseFeedQuery`,
  `resolveInstanceSettingFlags`, `selfVerseScopeKey`, `isSelfVerseSubaccount`.
- `scripts/audits/mainInstanceNativeContract.mjs` — Phase 3 executable contract.
- `docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md` —
  this report.

Modified:

- `backend-logic/roraArch/services/contentDeliveryService.js` — instance-native
  feed query, self-verse re-entry routing + nav target shaping, instance-scoped
  privacy filter.
- `backend-logic/roraArch/mainController.js` — joined-list route consumes
  `resolveInstanceSettingFlags`; surfaces `recipeKey`.
- `backend-logic/roraArch/models/verseHubModel.js` — `getJoinedMemberships`
  surfaces `recipeKey` from the manifest.
- `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js` —
  instance-native default/pin/favourite + instance keying via
  `normalizeVerseInstanceRef`.
- `rora-frontend/src/main/MainShell.jsx` — instance-native `mapJoinedRows` +
  id-list context; `openVerseFromMain` refuses `/verse/aesthetic_club`.
- `docs/reports/self-verse-mvp-repair/README.md` — Phase 3 index row.

No live database rows were inserted, updated, deleted, or archived.

## Data Safety Mode

Code-only (plus read-only audits/probes). The repair changed code, added a pure
contract, and ran read-only audits/probes against production Supabase. No live
writes, no schema migration, no fixture archival, no settings backfill, no
`rora_posts` migration.

## Main Collapse Findings Before Repair

1. **Feed query** (`getJoinedVerseFeed`): loaded subaccounts without `verse_id`,
   derived `verseKeys = subaccounts.map(sa => sa.versetype)`, and queried
   `rora_posts.in("verse_type", verseKeys)`. For self-verses this collapsed every
   `aesthetic_club` verse into one bucket and pulled posts from self-verses the
   viewer never joined. Re-entry URL was `/verse/${verseKey}` →
   `/verse/aesthetic_club`.
2. **Feed privacy filter**: keyed the viewer's seat and follow map by
   `versetype`, so the last self-verse subaccount overwrote all others.
3. **Joined-list route** (`mainController`): `isPinned`/`isFavourite` OR-fell-back
   to `versetype` membership in the key list, so pinning one self-verse marked
   every sibling self-verse pinned.
4. **`useJoinedVerseList`**: recomputed `isDefault`/`isPinned`/`isFavourite` from
   key lists only, ignoring the backend's per-row booleans and re-collapsing.
5. **`MainShell.mapJoinedRows`**: same key-list collapse as (4).
6. **`openVerseFromMain`**: fell back to `navigate('/verse/' + verseKey)`, which
   for a slug-less self-verse emits `/verse/aesthetic_club`.

## Backend Feed / Content Delivery Changes

`contentDeliveryService.getJoinedVerseFeed`:

- Subaccount load now selects `verse_id`. The verse rows the subaccounts point at
  are fetched once (`verses` by `verse_id`, selecting
  `slug, name, template_key, is_predefined, compiled_payload, builder_config`).
- `planJoinedVerseFeedQuery(subaccounts, verseRowsById)` partitions the viewer's
  seats into `selfVerseSubaccountIds` (self-verse instance scope) and
  `predefinedVerseKeys` (legacy key scope).
- The post query is now scoped instance-native: self-verse posts by
  `verse_subaccount_id IN selfVerseSubaccountIds`, predefined posts by
  `verse_type IN predefinedVerseKeys`. When both groups are present they are
  OR-combined; the cursor `.or()` AND-narrows that set (PostgREST AND-combines
  separate `.or()` groups). `verse_type = aesthetic_club` is never used for
  self-verse content.
- For each self-verse post the packet now builds an instance-native re-entry:
  `enterVerseUrl = /verse/:slug[/:surface]?focusPostId=...` (via
  `buildVerseRouteTarget`), `verseName` from the verse row, and a nav target
  carrying `verseId`, `slug`, `subaccountId`, `templateKey`, `recipeKey`,
  `defaultSurface`. Predefined posts keep their legacy `/verse/:key` route and
  template display name unchanged. `verse.verseKey`, `contentType`, and renderer
  resolution intentionally stay template-keyed for rendering/saved-key/renderer
  back-compat (display name + route + privacy are the identity-bearing fields and
  are now instance-native).

## Backend Joined List / Hub Payload Changes

- `mainController` `/verses/joined-list` route now resolves
  `isDefault`/`isPinned`/`isFavourite` via the pure `resolveInstanceSettingFlags`
  helper, and surfaces `recipeKey`. Two self-verses now appear as separate rows
  (one per membership) differing by `verseId` and `slug`, with distinct route
  inputs and per-row settings flags that no longer bleed across siblings.
- `verseHubModel.getJoinedMemberships` surfaces `recipeKey` from the already
  loaded `compiled_payload.manifest.recipe.key`, so Channel Hub rows carry
  `recipeKey: channel_hub` without an extra query. (recipeInstanceId is left for a
  later pass — it requires a `verse_recipe_instances` join and is not needed for
  visual separation; rooms/channels already carry `recipe_instance_id`.)

## Backend Saved / Share / Inbox Nav Target Changes

- **Saved**: the saved nav target for a self-verse post is produced by the feed
  packet's `nav` field, which is now instance-native (verseId + slug +
  subaccountId + templateKey + recipeKey + defaultSurface + slug-based
  `verseKey`). This shapes the saved nav target at its producer without touching
  `savedContentService` storage or migrating saved rows.
- **Share**: already instance-safe (Phase 11A) — self-verse shares always carry
  `verseSlug` and `pickVerseRoutingKey` prefers the slug, never collapsing to
  `aesthetic_club`. No change required.
- **Inbox**: inbox nav-target *production* lives in the event system (Phase 4).
  Per §8.3 (no inbox event-creation rewrite) and §9.4 (defer event-dependent
  paths), it is deferred to Phase 4. The frontend inbox consumer does not route a
  verse via the template key, so there is no current collapse to fix on the
  consumer side.

## Frontend Joined List Changes

`useJoinedVerseList`:

- Imports `normalizeVerseInstanceRef`; each joined row is normalized through it
  to derive a safe `route`, `slug`, and `recipeKey`.
- `normalizeFromJoinedList` and `normalizeFromHub` now compute
  `isDefault`/`isPinned`/`isFavourite` instance-natively: self-verses resolve from
  the verseId lists (`defaultVerseId`, `pinnedVerseIds`/`quickSwitchPinnedVerseIds`,
  `favouriteVerseIds`) and trust the backend per-row booleans; predefined verses
  use the key lists.
- The priority sort now keys self-verses by `self:${verseId}` so the comparator's
  key-list fallback cannot re-collapse two same-template self-verses.

## Frontend Main Route Changes

`MainShell.openVerseFromMain` keeps the existing instance-native path (self-verse
with a slug → `/verse/:slug[/:surface]` + `state.verseId`) and adds a guard: if
the only available key is the self-verse template key (`aesthetic_club`), it
refuses (toast) rather than navigating to `/verse/aesthetic_club`. The three
search-result call sites already pass the instance slug as the route key, so they
route to `/verse/:slug`, never the template key.

## Frontend Settings Read Changes

`MainShell.mapJoinedRows` + `normalizeContext` now capture the id lists
(`defaultVerseId`, `pinnedVerseIds`, `favouriteVerseIds`) from the joined-list
response and resolve self-verse default/pin/favourite from those ids, key lists
only for predefined. Rows are keyed by `self:${verseId}` for sorting. This is the
same instance-isolation rule the backend route and the Phase 3 contract use.

## Share / Saved / Inbox Re-entry Changes

Saved re-entry is repaired at the producer (instance-native feed nav target).
Share re-entry was already instance-safe and is unchanged. Inbox re-entry
*production* is deferred to Phase 4 (event system). The frontend joined-list rows
now carry a pre-built safe `route` (from `normalizeVerseInstanceRef`) for any
consumer that wants to re-enter without rebuilding the route.

## Canonical Instance Utility Usage

Backend: `feedInstancePlan.js` and `contentDeliveryService.js` consume
`buildVerseInstanceRefFromSubaccount`, `buildVerseRouteTarget`, and
`SELF_VERSE_TEMPLATE_KEY` from `verseArch/shared/verseInstanceRef.js`. Frontend:
`useJoinedVerseList` consumes `normalizeVerseInstanceRef`; `MainShell` consumes
`SELF_VERSE_TEMPLATE_KEY`. No second canonical shape was invented — the planner
produces a *query/settings plan* built from the Phase 1 canonical refs, not a
competing identity object.

## Predefined Compatibility

Predefined verses keep legacy behavior everywhere: feed posts scope by
`verse_type IN predefinedVerseKeys`; routes remain `/verse/:key`; default/pin/
favourite resolve by key. `resolveInstanceSettingFlags` returns key-based flags
for `isPredefined: true` rows. Contract case 3 proves predefined default/pin/
favourite by key still work; the Phase 1 contract (69/69) re-confirms predefined
route compatibility.

## Self-Verse Route Safety

No Main path emits `/verse/aesthetic_club` for a self-verse:
`buildVerseRouteTarget` / `buildVerseInstanceRoute` refuse the template key;
`openVerseFromMain` refuses it; feed re-entry routes by slug + manifest surface
with `state.verseId`. Contract cases 1, 5, and 7 assert routes resolve to
`/verse/chatc/messages` and `/verse/myv/messages` (distinct), preserve
`state.verseId`, and never contain `aesthetic_club`.

## Settings Isolation Proof

Contract case 2: with `defaultVerseId = 151`, `favouriteVerseIds = [151]`,
`quickSwitchPinnedVerseIds = [151]` (and legacy `aesthetic_club` mirrors present
in the key lists), verse 151 resolves default + favourite + pinned, while verse
152 resolves to none of them — no `aesthetic_club`-wide bleed. The same pure
`resolveInstanceSettingFlags` rule backs the live joined-list route, and the
`useJoinedVerseList` hook + `MainShell.mapJoinedRows` apply the identical rule.

## Feed Query Proof

Contract case 4: viewer joined self-verses `{subaccount 221 → verse 151,
subaccount 222 → verse 152}` plus a predefined `{subaccount 5 → aesthetics}`.
`planJoinedVerseFeedQuery` returns `selfVerseSubaccountIds = [221, 222]` and
`predefinedVerseKeys = ['aesthetics']`, and never includes `aesthetic_club` in the
predefined key scope. This is the exact plan the live feed query consumes
(`verse_subaccount_id IN [221, 222]`), not `verse_type IN ['aesthetic_club']`.

## Privacy / Follow Map Proof

Contract case 6: `selfVerseScopeKey` returns `v:151` and `v:152` for the two
same-template self-verses (distinct, neither equal to `aesthetic_club`) and
`aesthetics` for the predefined seat. The live feed privacy filter keys both the
viewer following-map and the author following-map by this instance scope, so one
self-verse's follow map can no longer overwrite a sibling's.

## Tests / Contracts Added

`scripts/audits/mainInstanceNativeContract.mjs` — 40 assertions across all 7
required cases (two same-template self-verses; pin/favourite/default by id;
predefined legacy fallback; backend feed query planning; route opening; privacy/
follow map keys; saved/share/inbox nav target). Pure / DB-free: imports only
`feedInstancePlan.js` + the Phase 1 backend/frontend `verseInstanceRef.js`.
Result: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.

## Commands Run

```txt
# pre-repair guards
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # ran; baseline distribution

# syntax / import checks
node --check backend-logic/roraArch/services/feedInstancePlan.js
node --check backend-logic/roraArch/services/contentDeliveryService.js
node --check backend-logic/roraArch/mainController.js
node --check backend-logic/roraArch/models/verseHubModel.js
node --check scripts/audits/mainInstanceNativeContract.mjs
npx esbuild src/main/MainShell.jsx src/main/verseSettings/hooks/useJoinedVerseList.js (parse-only)  # exit 0
node -e "import('contentDeliveryService.js')"  (with env loaded)      # OK exports getJoinedVerseFeed

# post-repair guards
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # ran; same distribution as baseline
node backend-logic/tests/confidence.mjs                              # 7 passed, 2 failed (pre-existing env: missing migrations/ dir)
```

## Pre-Repair Guard Results

- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`.
- Channel Hub proof harness: ran read-only; 5 PASS (identity recheck, canonical
  ref, owner membership/subaccount, room/channel fetch, re-entry route), 4
  PARTIAL, 3 BLOCKED, 1 FAIL (moderation schema), 1 NOT_AVAILABLE — matching the
  Phase 2 baseline.

## Post-Repair Guard Results

- Phase 3 contract: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.
- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`.
- Channel Hub proof harness: ran read-only; **identical** result distribution to
  the pre-repair baseline (5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL / 1
  NOT_AVAILABLE). No new partials or failures were introduced by Phase 3.
- Backend confidence suite: 7 passed, 2 failed. Both failures are pre-existing
  environment issues (`backend-logic/migrations/` directory absent in this
  checkout), unrelated to Phase 3 code; process exit code 0.

## Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity` at
`2026-06-12T06:35:12.479Z`, environment `production`: `ok=true`,
`checkedActiveMemberships=40`, mismatch count `0`, `mismatchCounts={}`. Active
self-verse subaccounts `12`, all versetype `aesthetic_club`. Unchanged by Phase 3
(no data written).

## Phase 2 Harness Recheck

`node scripts/probes/channelHubE2EProof.mjs --read-only --json` at
`2026-06-12T06:35:25.778Z`: still runs; `identityInvariant.ok=true`; Channel Hub
target `151/chatc` canonical ref + re-entry route `/verse/chatc/messages`
(`state.verseId=151`, safe) still PASS. The PARTIAL/BLOCKED/FAIL cases are the
same Phase 6/7 write/storage-shape items Phase 2 recorded — Phase 3 did not
regress or newly partial any case.

## Failures Found

None introduced by Phase 3. Pre-existing items observed (not in Phase 3 scope):
the Channel Hub harness Moderation probe FAIL and Analytics PARTIAL
(`verse_chat_messages.verse_id` does not exist; counting must join via
room/channel — Phase 6); the confidence suite's 2 RLS-migration-inventory
failures (missing `backend-logic/migrations/` directory in this checkout).

## Integration Deferred

- **Inbox nav-target production** → Phase 4 (event system owns inbox event
  creation; §8.3/§9.4 forbid the rewrite here).
- **recipeInstanceId on joined-list rows** → later pass (needs a
  `verse_recipe_instances` join; not required for visual separation; recipeKey is
  already surfaced from the manifest).
- **Recommendation candidate universe / events / Look Into / analytics-support**
  → Phases 4–6 (explicitly out of Phase 3 scope).

## Risks Remaining

- **Multi-member self-verse feed semantics.** Per the brief, self-verse feed
  posts are scoped by the viewer's joined self-verse subaccount ids
  (`verse_subaccount_id IN [...]`). With the current data (each self-verse has a
  single member and there is ~1 self-verse post total) this is equivalent to the
  full instance feed. In a future multi-member self-verse, this shows the viewer
  their own self-verse posts within joined verses; broadening to all members'
  posts would mean scoping by `verse_id IN joinedSelfVerseIds` (a `rora_posts`
  read change), which §8.1 keeps out of this phase. Tracked as a behavior note,
  not a collapse.
- **Self-verse posts lacking `verse_subaccount_id`.** The feed query and packet
  routing rely on `verse_subaccount_id`. Live audit shows 1437/1437 verse posts
  carry it, so this is not a current gap; any legacy self-verse post without it
  would simply not appear in the joined feed (it is also excluded by the existing
  `.not(verse_subaccount_id is null)` filter). No migration was performed.
- **Account privacy is stored per `(user, verse_type)`**, so the private/public
  flag itself is still template-scoped for self-verses; Phase 3 made the
  mutual-follow scoping instance-native, but a per-instance privacy flag would
  require a `verse_user_settings` schema/semantics change (out of scope).

## Blocked Items

None. No escalation condition (live mutation, schema change, identity/membership
persistence change, destructive settings migration, unclear rollback) was hit.

## Phase 4 Readiness

GREEN. Main feed/settings/routing/privacy are instance-native and guarded by an
executable contract; the identity invariant and Phase 1/2 guardrails still pass.
Phase 4 (events/activity gate redesign) can proceed and should carry `verseId` /
`slug` / `recipeKey` / `defaultSurface` from the canonical ref into event
payloads and inbox nav targets — replacing the template-key event keying that
this phase left to Phase 4 by design.

## Recommended Next Action

Begin Phase 4 (events/activity gate redesign): make `verseEventService.recordEvent`
and inbox event production carry the canonical instance reference (`verseId`,
`slug`, `recipeKey`, `defaultSurface`) instead of `verseType`, so profile/friend
activity and inbox re-entry stop learning/keying by template. Keep
`node scripts/audits/mainInstanceNativeContract.mjs`,
`node scripts/audits/selfVerseInstanceRefContract.mjs`, and the read-only Channel
Hub harness as pre/post guards.

## Appendix A — Main Instance Contract Output

```txt
Main Instance-Native Contract (Phase 3)
  passed: 40
  failed: 0

CONTRACT_RESULT=PASS
```

Cases covered: (1) two self-verses with same templateKey → distinct rows/keys/
routes, neither `/verse/aesthetic_club`; (2) pin/favourite/default by id isolation
(151 set, 152 unaffected); (3) predefined legacy key fallback valid; (4) feed
query plan `verse_subaccount_id IN [221, 222]`, not `verse_type IN
['aesthetic_club']`; (5) route opening `/verse/chatc/messages` + `state.verseId`;
(6) privacy/follow scope keys `v:151` ≠ `v:152`; (7) saved/share/inbox nav target
preserves verseId, routes safe.

## Appendix B — Identity Probe Output

```txt
Self-Verse Identity Invariant Probe
Checked at: 2026-06-12T06:35:12.479Z
Environment: production

Verse counts:
  total=18
  active=18
  predefined=4
  selfVerse=14
  activeSelfVerse=14
  activeSelfVerseByTemplateKey={"aesthetic_club":14}
  activeSelfVerseByBuilderRecipe={"(none)":9,"channel_hub":5}
  activeSelfVerseByManifestRecipe={"(none)":9,"channel_hub":5}

Recipe instances:
  total=5
  active=5
  byStatusAndRecipe={"active:channel_hub":5}

Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}

Self-verse subaccount versetype:
  activeRows=12
  versetypeCounts={"aesthetic_club":12}
```

## Appendix C — Channel Hub Proof Harness Output

`node scripts/probes/channelHubE2EProof.mjs --read-only --json` at
`2026-06-12T06:35:25.778Z`, mode `read-only`, `identityInvariant.ok=true`:

```txt
PASS:    Identity invariant recheck, Canonical ref for Channel Hub,
         Owner membership/subaccount, Room/channel fetch, Re-entry route proof
PARTIAL: Two-instance separation, Invite availability, Owner control probe,
         Analytics/support probe
BLOCKED: Join/membership creation, Channel message send, Message stamping
FAIL:    Moderation probe (verse_chat_messages.verse_id absent — Phase 6/7)
N/A:     Mobile/tablet/desktop (harness is backend/read-only)
```

Distribution is identical to the Phase 2 baseline; Phase 3 introduced no new
partials or failures. Channel Hub re-entry remained `/verse/chatc/messages` with
`state.verseId=151`, `safe=true`.

## Appendix D — Relevant Logs

- Backend confidence suite (`node backend-logic/tests/confidence.mjs`): `7 passed,
  2 failed, 9 total`, exit 0. The 2 failures are
  `ENOENT ... backend-logic/migrations/` (RLS migration inventory) — pre-existing
  environment state, not Phase 3 code.
- Frontend parse check (esbuild, parse-only) on `MainShell.jsx` and
  `useJoinedVerseList.js`: exit 0, no warnings.
- `contentDeliveryService.js` import smoke (with backend `.env` loaded): module
  loads, exports `getJoinedVerseFeed`.
```

(All seven required contract cases pass; see Appendix A. No live production data
was mutated in Phase 3.)
