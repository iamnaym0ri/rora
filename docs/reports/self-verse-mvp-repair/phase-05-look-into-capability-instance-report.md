# Phase 5 — Look Into / Capability Instance-Native Report

## Verdict

GREEN

## Executive Summary

Phase 5 repaired the Look Into / capability / thread layer so a self-verse DM
thread or permission stops being resolved by the shared base template key
`aesthetic_club` (i.e. `versetype`). The root bug was confirmed **live** this
phase and is severe: `getLookIntoThread`, `sendLookIntoMessage`, and
`markLookIntoRead` all resolved the participant subaccount with
`verse_sub_accounts.eq(user_id).eq(versetype, verseKey).maybeSingle()` where
`verseKey` is `aesthetic_club` for **every** self-verse. User 28 holds **10**
active `aesthetic_club` subaccounts, so that `.maybeSingle()` returns **NULL with
PostgREST error PGRST116** ("multiple rows returned") — and the handler then
returns **403 "No active subaccount for this verse"**. Before this phase, every
Look Into thread preview / reply / mark-read for any user with two or more
self-verses 403'd. In addition, `buildEnterVerseUrl(verseKey, …)` emitted
`/verse/aesthetic_club?…` — the forbidden collapse route — and the frontend rail
grouped all self-verses under one `aesthetic_club` group key (one representative
row, merged participants), hiding every self-verse but one.

The repair makes the whole layer instance-native:

- **Subaccount resolution.** A new private resolver `resolveLookIntoActor`
  resolves self-verses by `(user_id, verse_id)` through the canonical
  membership-aware resolver `fetchSubAccountUser(userId, verseKey, verseId)`
  (never `(user_id, versetype)`). A self-verse request with **no** `verseId`
  **fails closed** (no first-row fallback, no template-keyed lookup). Predefined
  verses keep the exact legacy `(user_id, versetype)` lookup (one verse per key —
  the key is safe identity).
- **Canonical context.** A new pure helper `lookIntoInstanceContext.js` (modeled
  on the Phase 4 `eventInstanceContext.js`, consuming only the Phase 1 canonical
  reference layer) builds a Look-Into-shaped instance context — `verseId`, `slug`,
  `templateKey`, `legacyVerseKey`, `recipeKey`, `recipeInstanceId`,
  `defaultSurface`, a safe `route`, a `navTarget`, and `participant`/`target`
  identities — plus a validator, a pure subaccount-selection function, a safe
  enter-URL builder (never `/verse/aesthetic_club`), and an instance-keyed
  capability resolver.
- **Summaries / thread / send / read.** All four endpoints now carry / resolve
  by instance identity. Summaries gained `templateKey`/`legacyVerseKey`/
  `recipeKey`/`recipeInstanceId`/`instanceNavTarget` and a slug-based
  `enterVerseUrl`; the thread endpoint returns `lookIntoContext`.
- **Capability gate.** Self-verse capability is bound to the resolved instance
  (`scopeKey = v:<verseId>` + the viewer's actual subaccount/membership), not the
  shared `aesthetic_club` key — so two self-verses never bleed.
- **Frontend.** The three Look Into actions (thread / read / send) now send
  `verseId`; the rail groups by a per-instance key (`v:<verseId>`) so two
  self-verses stay distinct; the enter-verse route was already slug-safe
  (Phase 3) and is left unchanged (documented).

Post-repair, a new executable Phase 5 contract passes **55/55** across all 10
required cases; Phase 1 (69/69), Phase 3 (40/40), and Phase 4 (59/59) contracts
still pass; the identity invariant is still `ok=true` with mismatch count `0`; the
Channel Hub proof harness runs with the **identical** distribution to baseline
(5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL / 1 NOT_AVAILABLE), `identityInvariant.ok=true`,
re-entry `/verse/chatc/messages`. A read-only live smoke against real verse 151
resolves subaccount 221 (and verse 152 → subaccount 222, distinct), produces
`/verse/chatc/messages` (safe, `state.verseId=151`, `scopeKey=v:151`), and
reproduces the pre-repair `PGRST116`/NULL collapse. No live data was mutated; no
message was written for proof.

## Scope

In scope and completed: the four Look Into endpoints (`getLookIntoSummaries`,
`getLookIntoThread`, `sendLookIntoMessage`, `markLookIntoRead`); a pure Look Into
instance context builder/validator/selector/capability resolver; the Look Into
summary contract payload; the send schema; the capability-gate documentation
contract; the frontend Look Into action payloads + instance-aware rail grouping;
an executable Phase 5 contract.

Out of scope (untouched, by the brief): telemetry/analytics/support counting
(Phase 6); the Channel Hub `verse_chat_messages.verse_id` moderation/analytics
storage-shape mismatch (Phase 6/7); Channel Hub message send/stamping and
invite/join writes (Phase 7); final Channel Hub certification; broad DM
architecture unrelated to self-verse instance identity; recipe builders, the
compiler, schema, and live data. The video-call scope key
(`buildCallScopeParams`, keyed by versetype) is a separate call/room subsystem,
not Look Into identity — left as-is.

## Executor

Claude Code / Claude Opus 4.8. No escalation condition was hit: no schema
migration, no live data backfill, no rewrite of existing thread/message rows, no
destructive cleanup, no fixture archival. The DM thread tables already carry
`verse_type` and the subaccount/membership rows already carry `verse_id`, so
instance identity is resolvable without any DB change — Fable was not required.
The repair was delicate runtime identity surgery (not a broad sweep), so Codex
was not used.

## Context Ingested

All required context (parkingLot.md §4) was read:

- `docs/reports/self-verse-mvp-repair/README.md`
- `docs/reports/self-verse-mvp-repair/phase-00-baseline-hygiene-identity-report.md`
  (present)
- `docs/reports/self-verse-mvp-repair/phase-00b-identity-data-repair-report.md`
  (present)
- `docs/reports/self-verse-mvp-repair/phase-01-canonical-instance-reference-report.md`
  + `phase-01-instance-reference-contract.md`
- `docs/reports/self-verse-mvp-repair/phase-02-channel-hub-e2e-proof-report.md`
- `docs/reports/self-verse-mvp-repair/phase-03-main-instance-native-report.md`
- `docs/reports/self-verse-mvp-repair/phase-04-events-activity-instance-report.md`
- `scripts/audits/selfVerseIdentityInvariantProbe.mjs`,
  `selfVerseInstanceRefContract.mjs`, `mainInstanceNativeContract.mjs`,
  `eventInstanceNativeContract.mjs`
- `scripts/probes/channelHubE2EProof.mjs`
- `backend-logic/verseArch/shared/verseInstanceRef.js`
- `rora-frontend/src/main/utils/verseInstanceRef.js`
- `backend-logic/roraArch/services/feedInstancePlan.js`,
  `eventInstanceContext.js`

Also present and consulted: `docs/reports/self-verse-recipe-mvp-current-state-2026-06-11.md`,
`docs/reports/self-verse-platform-integration-map-2026-06-11.md`,
`docs/parking2.md`, `docs/parking3.md` (the parking docs are treated as stale
pre-correction strategy notes, per Phase 0/3/4, not relied upon).

Missing files: none. No expected file was genuinely absent.

## Embedded Context Confirmed

- `aesthetic_club` is the single base self-verse template key (not a recipe, not
  identity); 14 active self-verses all carry it (probe re-confirmed live:
  `activeSelfVerseByTemplateKey={"aesthetic_club":14}`, subaccount
  `versetypeCounts={"aesthetic_club":12}`). Not renamed, not reclassified.
- `channel_hub` is the only structured recipe; verses 151/152/153/154/158.
  Confirmed (verse 151 → `recipeInstanceId=704f42b4-…`, `recipeKey=channel_hub`).
- Recipe precedence (instance > manifest > builder) and the membership/subaccount
  invariant are unchanged and still clean (`ok=true`, mismatch `0`).
- **Confirmed and sharpened.** The brief's "403 … when users have multiple
  self-verses because subaccount lookup uses `(user_id, versetype)`" is exactly
  reproduced live: user 28 has **10** active `aesthetic_club` subaccounts;
  `.eq(user_id,28).eq(versetype,'aesthetic_club').maybeSingle()` returns
  **NULL + PGRST116**, which the handler maps to **403**. The collapse is a
  resolution failure, not a silent wrong-row (PostgREST refuses multi-row
  `maybeSingle`); either way the repair is the same: resolve by `verse_id`.

## Phase 4 Acceptance Summary

Phase 4 (GREEN) made event/activity/inbox production instance-native (self-verse
events validated by live instance identity, carrying canonical context in the
event `context` JSONB; never routing by `aesthetic_club`) and explicitly deferred
Look Into / capability identity to Phase 5. Phase 5 reuses the same Phase 1
canonical layer and mirrors the Phase 4 `eventInstanceContext.js` pattern in a new
`lookIntoInstanceContext.js`, keeps Phase 4 (59/59), Phase 3 (40/40), and Phase 1
(69/69) contracts green, and picks up the deferred Look Into work without touching
Phase 4's surfaces.

## Files Inspected

Backend: `roraArch/services/lookIntoService.js`,
`roraArch/contracts/lookIntoContract.js`,
`roraArch/contracts/verseCapabilityGate.js`,
`roraArch/contracts/verseMetadataRegistry.js`,
`roraArch/schemas/sendLookIntoMessageSchema.js`, `roraArch/mainController.js`
(Look Into routes), `roraArch/services/verseBridgeService.js`,
`verseArch/verseModel.js` (`fetchSubAccountUser`, `fetchVerseById`,
`fetchVerseBySlug`, `isSubAccMemberOfThread`, `resolveVerseIdByName`,
`dm_*` helpers), `verseArch/shared/verseInstanceRef.js`,
`roraArch/services/eventInstanceContext.js`, `roraArch/services/feedInstancePlan.js`.
Frontend: `main/messages/MessagesSection.jsx`,
`main/messages/components/LookIntoRail.jsx`,
`main/messages/lib/messageNormalize.js`, `main/utils/verseInstanceRef.js`,
`main/messages/components/MessageView.jsx`.

## Files Changed

New:

- `backend-logic/roraArch/services/lookIntoInstanceContext.js` — pure (DB-free)
  Look Into instance context builder + validator + pure subaccount selector +
  safe enter-URL builder + instance-keyed capability resolver. Exports
  `buildLookIntoInstanceContext`, `validateLookIntoInstanceContext`,
  `resolveSelfVerseSubaccountSelection`, `buildLookIntoEnterUrl`,
  `resolveLookIntoCapabilities`, `selfVerseCapabilityScopeKey`,
  `looksLikeSelfVerseLookInto`, `SELF_VERSE_TEMPLATE_KEY`.
- `scripts/audits/lookIntoInstanceNativeContract.mjs` — Phase 5 executable
  contract (10 cases, 55 assertions).
- `docs/reports/self-verse-mvp-repair/phase-05-look-into-capability-instance-report.md`
  — this report.

Modified:

- `backend-logic/roraArch/services/lookIntoService.js` — added `resolveLookIntoActor`
  (instance-native subaccount resolution, fail-closed for self-verses missing
  verseId); `getLookIntoSummaries` builds canonical instance context per
  subaccount, instance-aware capabilities, and safe enter URLs; `getLookIntoThread`
  / `sendLookIntoMessage` / `markLookIntoRead` resolve by instance and accept
  `verseId`; the thread endpoint returns `lookIntoContext`.
- `backend-logic/roraArch/contracts/lookIntoContract.js` — `buildLookIntoSummary`
  carries `templateKey`/`legacyVerseKey`/`recipeKey`/`recipeInstanceId`/
  `instanceNavTarget`.
- `backend-logic/roraArch/contracts/verseCapabilityGate.js` — Phase 5
  documentation note on `isCapable` (template-tier only; per-instance grant is
  bound at the service layer). No behavior change.
- `backend-logic/roraArch/schemas/sendLookIntoMessageSchema.js` — optional
  `verseId` field (so the frontend's instance id reaches the handler through the
  `validate` middleware, which strips unknown keys).
- `rora-frontend/src/main/messages/MessagesSection.jsx` — thread/read/send
  requests send `verseId`; Look Into grouping/selection keyed by per-instance
  `instanceKey`; collapsed-rail meta resolved by row versetype.
- `rora-frontend/src/main/messages/components/LookIntoRail.jsx` — group/select/
  dropdown keyed by `instanceKey` (two self-verses no longer collapse into one
  rail row).
- `rora-frontend/src/main/messages/lib/messageNormalize.js` — `buildLookIntoRows`
  derives `instanceKey` + carries canonical fields; `groupLookIntoByVerse` groups
  by instance key.
- `docs/reports/self-verse-mvp-repair/README.md` — Phase 5 index row.

No live database rows were inserted, updated, deleted, or archived.

## Data Safety Mode

Code-only (plus read-only audits/probes). Read-only DB access: the identity
audit, the Channel Hub proof harness, and a read-only live smoke that fetched real
verse 151, resolved subaccounts for user 28 (verses 151/152), and reproduced the
pre-repair `PGRST116` collapse — all reads, no writes. **No message was
live-written** (the contract is pure/mock, per §10/§12). No schema migration, no
thread/message backfill, no fixture archival.

## Look Into Collapse Findings Before Repair

1. **403 on thread preview / send / mark-read for multi-self-verse users.**
   `getLookIntoThread`, `sendLookIntoMessage`, `markLookIntoRead` resolved the
   subaccount with `verse_sub_accounts.eq(user_id).eq(versetype,'aesthetic_club').maybeSingle()`.
   Live: user 28 has **10** active `aesthetic_club` subaccounts → `maybeSingle()`
   returns NULL + `PGRST116` → handler returns **403 "No active subaccount for
   this verse"**. Reproduced this phase (read-only).
2. **Forbidden collapse route.** `buildEnterVerseUrl(verseKey, threadId)` emitted
   `/verse/aesthetic_club?surface=messaging&threadId=…` for self-verses (summary
   `enterVerseUrl`, per-thread `enterVerseUrl`, and the thread endpoint
   `enterVerseUrl`).
3. **Capability keyed by template.** `isCapable('aesthetic_club', …)` answered for
   the shared template key, identical for every self-verse — unable to gate one
   self-verse independently of another.
4. **Frontend rail collapse.** Look Into rows were grouped by `verseKey`
   (versetype); two self-verses both keyed `aesthetic_club` collapsed into one
   group, `buildGroupDisplayRow` picked a single representative and merged
   participants from both verses — the second self-verse was unreachable and the
   per-verse reply-target dropdown opened for both at once (shared open key).

`getLookIntoSummaries` itself iterated per-subaccount (distinct `id` + `verse_id`),
so unread/thread computation was already per-subaccount; the collapse there was in
the emitted route + capability key + the frontend grouping that consumed the
summary.

## Subaccount Resolution Changes

New `resolveLookIntoActor({ userId, verseKey, verseId, select })`:

- **Self-verse** (`verseKey === aesthetic_club`): requires `verseId`; resolves via
  `fetchSubAccountUser(userId, verseKey, verseId)` — its Mode-2 path looks up the
  active `verse_memberships` row by `(user_id, verse_id, status=active)` then loads
  the subaccount by `membership.subaccount_id` (the Phase-10B fence: no
  versetype-keyed fallback for self-verses). Missing `verseId` →
  `400 self_verse_verse_id_required` (**fail closed**); no active membership →
  `403 no_subaccount`.
- **Predefined**: unchanged legacy `(user_id, versetype).maybeSingle()` (one verse
  per key, safe).

The pure analog `resolveSelfVerseSubaccountSelection({ requestedVerseId, verseKey,
isPredefined, candidates })` encodes the same rules for the contract: verseId →
exact `verse_id` match (never first row); no verseId + multiple self-verse
candidates → `ambiguous` (`AMBIGUOUS_SELF_VERSE`); no verseId + one →
`verse_id_required` (`MISSING_VERSE_ID`); predefined → versetype match.

Live proof: `fetchSubAccountUser(28,'aesthetic_club',151)` → subaccount 221;
`(…,152)` → subaccount 222 (distinct). The legacy `maybeSingle()` for the same
user returns NULL/`PGRST116`.

## Thread Preview Changes

`getLookIntoThread` now reads `verseId` from the query, resolves the participant
via `resolveLookIntoActor` (instance-native; no more 403 for multi-self-verse
users), keeps the `isSubAccMemberOfThread` guard (the real per-thread
authorization), and returns a `lookIntoContext` (verseId / slug / templateKey /
legacyVerseKey / recipeKey / recipeInstanceId / defaultSurface / safe route /
navTarget / participant) plus a slug-based `enterVerseUrl` for self-verses (legacy
key for predefined). It can no longer preview the wrong self-verse or collapse to
`/verse/aesthetic_club`.

## Thread Send Changes

`sendLookIntoMessage` reads `verseId` (now in `sendLookIntoMessageSchema`),
resolves the **sender** subaccount via `resolveLookIntoActor` (self-verse: by
`verse_id`, fail closed if missing), then proceeds through the unchanged block
check / attachment / insert / activity path. A self-verse send can no longer
resolve the wrong sender subaccount or fall back to the `aesthetic_club` key. Per
§12 no message was live-written for proof; correctness is proven by the contract +
the read-only resolver smoke.

## Capability Gate Changes

`resolveLookIntoCapabilities({ ref, isMember, baseCapabilities })` (pure) binds
the capability grant to the resolved instance: the tier (canReply / canPreview /
canSendMedia) comes from the existing template/recipe DM tier, but the **grant**
requires a real instance (`scopeKey = v:<verseId>` for self-verses) the viewer
actually belongs to (`isMember`). A self-verse with no instance identity, or a
non-member, gets everything denied. `getLookIntoSummaries` uses it per subaccount
(the viewer holds the subaccount → `isMember=true`). `verseCapabilityGate.isCapable`
gained a Phase 5 note that its template-keyed answer is not per-instance
authorization for self-verses. Contract case 6: verse 151 (member) `canReply=true`,
`scopeKey=v:151` vs verse 152 (non-member) all-denied, `scopeKey=v:152` — different
result, different scope, no bleed.

## Summary / Card Payload Changes

`buildLookIntoSummary` already carried `verseId`/`slug`/`isPredefined`/
`defaultSurface` (Phase 3). Phase 5 adds `templateKey`, `legacyVerseKey`,
`recipeKey`, `recipeInstanceId`, and `instanceNavTarget` (a pre-built safe nav
target). `getLookIntoSummaries` fills them from the per-subaccount canonical
context and sets `enterVerseUrl` via the safe instance enter-URL builder. No UI
redesign, no card styling change — identity + route safety only.

## Frontend Look Into Route Changes

- **Already safe (unchanged):** `enterVerseMessaging` (the "Open" deep link) was
  made instance-aware in Phase 3 — it routes self-verses via
  `/verse/<slug>/<defaultSurface>` with `state.verseId` and only falls back to the
  legacy `/verse/<verseKey>` for predefined. Documented, left as-is (per §9.1
  "if frontend is already safe, document evidence and do not change it").
- **Repaired (§9.2):** the three Look Into action requests (thread / read / send)
  now include `verseId` for self-verse actions.
- **Repaired (§9.3 / RED guard):** the rail no longer keys self-verse Look Into
  state by `aesthetic_club`. `buildLookIntoRows` derives a per-instance
  `instanceKey` (`v:<verseId>` for self-verses, versetype for predefined);
  grouping/selection/dropdown-open all key by it, so two self-verses stay distinct
  rows. `verseKey` (versetype) is preserved for the API param, meta lookup, and
  display.

## Canonical Instance Utility Usage

Backend `lookIntoInstanceContext.js` consumes `buildVerseInstanceRefFromVerseRow`,
`buildVerseInstanceRefFromMembership`, `buildVerseInstanceRefFromSubaccount`,
`buildVerseRouteTarget`, `isSelfVerseRef`/`isPredefinedVerseRef`, and
`SELF_VERSE_TEMPLATE_KEY` from `verseArch/shared/verseInstanceRef.js`.
`lookIntoService.js` consumes the new helper. The frontend contract case 10 uses
`normalizeVerseInstanceRef` + `buildVerseInstanceRoute` from
`main/utils/verseInstanceRef.js`. No second canonical shape was invented — the
Look Into context is a thin projection of the Phase 1 ref, and `legacy.*` is an
explicitly-labelled compatibility adapter, never the identity/route source.

## Predefined Compatibility

Predefined Look Into is byte-for-byte on the prior path: `resolveLookIntoActor`'s
predefined branch is the identical `(user_id, versetype).maybeSingle()` lookup;
the enter URL for predefined keeps the exact legacy `buildEnterVerseUrl` form
(`/verse/<key>?surface=messaging[&threadId=…]`); `isCapable` is unchanged;
predefined subaccounts keep versetype grouping (one verse per key). Contract case 1
proves a predefined Look Into yields `isPredefined=true`, `legacy.verseType="aesthetics"`,
route `/verse/aesthetics`, validation ok, versetype-resolved subaccount, and enter
URL `/verse/aesthetics?surface=messaging&threadId=…`.

## Self-Verse Validation

`validateLookIntoInstanceContext` requires (self-verse) `verseId` + slug + safe
route, and surfaces any error-severity warning (e.g. membership/subaccount
mismatch) as a failure:

- missing `verseId` → `MISSING_VERSE_ID`, rejected (contract cases 5, 8);
- no slug / unsafe route → `MISSING_SLUG` + `UNSAFE_SELF_VERSE_ROUTE`, `navTarget`
  unsafe, enter URL `null` (case 8);
- membership/subaccount verse mismatch → `MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH`,
  rejected (case 9);
- full verse row → accepted, instance-native (cases 4, 5, 7).

## Self-Verse Route Safety

No Look Into path emits `/verse/aesthetic_club` for a self-verse:
`buildVerseRouteTarget`/`buildLookIntoEnterUrl` refuse the template key (return
`null`/unsafe); the summary/thread `enterVerseUrl` is slug-based for self-verses;
`navTarget` is `null` when a self-verse cannot route safely; the frontend
`enterVerseMessaging` routes by slug. Contract cases 4, 5, 7, 8, 10 assert "never
`aesthetic_club`". Live: verse 151 → `/verse/chatc/messages`, `collapses?=false`.

## Two-Instance Look Into Separation Proof

Contract case 7: `verse 151/chatc` and `verse 152/myv`, both
`templateKey=aesthetic_club`, produce distinct `verseId`s, distinct slugs, distinct
routes (`/verse/chatc/messages` ≠ `/verse/myv/messages`), distinct `navTarget.path`,
and distinct participant subaccounts (221 ≠ 222) — no shared identity bucket. The
frontend `instanceKey` (`v:151` ≠ `v:152`) keeps them as separate rail groups.
Live: `fetchSubAccountUser(28,…,151)=221`, `(…,152)=222` (distinct).

## Membership/Subaccount Look Into Context Proof

Contract case 9 (`membership.verse_id=151` / `subaccount.verse_id=152`):
`MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH` surfaced in `lookIntoContext.warnings` and
`validateLookIntoInstanceContext` returns `ok=false` — the context is not accepted
silently. The detection reuses the Phase 1 `detectMembershipSubaccountMismatch` via
`buildVerseInstanceRefFromMembership`. The live identity invariant remains
`ok=true`, mismatch count `0` (no such mismatch exists in live data; the case
proves the guard fires when one is constructed).

## Tests / Contracts Added

`scripts/audits/lookIntoInstanceNativeContract.mjs` — 55 assertions across all 10
required cases (predefined compatibility; self-verse resolution by verseId;
ambiguous legacy lookup fails closed; thread preview context; thread send context +
fail-closed; capability gate by instance; two-instance separation; missing verseId;
membership/subaccount mismatch; frontend normalization). Pure / DB-free: imports
only `lookIntoInstanceContext.js` and the frontend `verseInstanceRef.js`. Result:
`CONTRACT_RESULT=PASS`, 55 passed, 0 failed.

## Commands Run

```txt
# pre-repair guards
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
node scripts/audits/eventInstanceNativeContract.mjs                  # PASS 59/59
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # baseline 5P/4Pa/3B/1F/1NA

# syntax / import / parse checks
node --check backend-logic/roraArch/services/lookIntoInstanceContext.js
node --check backend-logic/roraArch/services/lookIntoService.js
node --check backend-logic/roraArch/contracts/lookIntoContract.js
node --check backend-logic/roraArch/contracts/verseCapabilityGate.js
node --check backend-logic/roraArch/schemas/sendLookIntoMessageSchema.js
node --check scripts/audits/lookIntoInstanceNativeContract.mjs
npx esbuild MessagesSection.jsx LookIntoRail.jsx (parse-only)        # PARSE OK
node --check rora-frontend/src/main/messages/lib/messageNormalize.js
import smoke (env loaded): lookIntoService / lookIntoInstanceContext # load OK, exports present
read-only live smoke: fetchVerseById(151) + fetchSubAccountUser(28,…) # see Appendix D

# post-repair guards
node scripts/audits/lookIntoInstanceNativeContract.mjs               # PASS 55/55
node scripts/audits/selfVerseInstanceRefContract.mjs                 # PASS 69/69
node scripts/audits/mainInstanceNativeContract.mjs                   # PASS 40/40
node scripts/audits/eventInstanceNativeContract.mjs                  # PASS 59/59
npm --prefix backend-logic run audit:selfverse:identity              # ok=true, mismatch 0
node scripts/probes/channelHubE2EProof.mjs --read-only --json        # identical distribution
node backend-logic/tests/confidence.mjs                              # 7 passed, 2 failed (pre-existing migrations ENOENT)
```

## Pre-Repair Guard Results

- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Phase 3 main instance contract: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.
- Phase 4 event instance contract: `CONTRACT_RESULT=PASS`, 59 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`,
  `activeSelfVerseByTemplateKey={"aesthetic_club":14}`,
  `versetypeCounts={"aesthetic_club":12}`.
- Channel Hub proof harness: 5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL /
  1 NOT_AVAILABLE; `identityInvariant.ok=true`; re-entry `/verse/chatc/messages`.

## Post-Repair Guard Results

- Phase 5 Look Into contract: `CONTRACT_RESULT=PASS`, 55 passed, 0 failed.
- Phase 1 instance contract: `CONTRACT_RESULT=PASS`, 69 passed, 0 failed.
- Phase 3 main instance contract: `CONTRACT_RESULT=PASS`, 40 passed, 0 failed.
- Phase 4 event instance contract: `CONTRACT_RESULT=PASS`, 59 passed, 0 failed.
- Identity invariant: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`.
- Channel Hub proof harness: **identical** distribution to baseline (5 PASS /
  4 PARTIAL / 3 BLOCKED / 1 FAIL / 1 NOT_AVAILABLE); `identityInvariant.ok=true`;
  re-entry `/verse/chatc/messages` (`state.verseId=151`, `safe=true`). The harness
  has zero Look Into references — it is isolated from Phase 5 code.
- Backend confidence suite: 7 passed, 2 failed — both pre-existing
  (`ENOENT … backend-logic/migrations/` RLS migration inventory), unrelated to
  Phase 5; identical to the Phase 4 baseline.

## Identity Invariant Recheck

`npm --prefix backend-logic run audit:selfverse:identity`, environment
`production`: `ok=true`, `checkedActiveMemberships=40`, mismatch count `0`,
`mismatchCounts={}`. Unchanged by Phase 5 (no data written).

## Phase 1 Contract Recheck

`node scripts/audits/selfVerseInstanceRefContract.mjs`: `CONTRACT_RESULT=PASS`,
69 passed, 0 failed. The new Look Into helper consumes the Phase 1 builders without
altering them.

## Phase 3 Contract Recheck

`node scripts/audits/mainInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`,
40 passed, 0 failed. Phase 5 touched the Look Into / messages layer only; Phase 3's
feed/settings/routing surfaces are unchanged.

## Phase 4 Contract Recheck

`node scripts/audits/eventInstanceNativeContract.mjs`: `CONTRACT_RESULT=PASS`,
59 passed, 0 failed. Phase 5 did not touch the event/activity/inbox layer.

## Phase 2 Harness Recheck

`node scripts/probes/channelHubE2EProof.mjs --read-only --json`: still runs;
`identityInvariant.ok=true`; Channel Hub target `151/chatc` re-entry
`/verse/chatc/messages` (`state.verseId=151`, safe) still PASS; result distribution
identical to the Phase 2/3/4 baseline (5 PASS / 4 PARTIAL / 3 BLOCKED / 1 FAIL /
1 NOT_AVAILABLE). The PARTIAL/BLOCKED/FAIL cases are the same Phase 6/7
write/storage-shape items — Phase 5 did not regress or newly partial any case.

## Failures Found

None introduced by Phase 5. Pre-existing items observed (not in Phase 5 scope): the
Channel Hub harness Moderation FAIL + Analytics PARTIAL
(`verse_chat_messages.verse_id` absent — Phase 6); the confidence suite's 2
RLS-migration-inventory failures (missing `backend-logic/migrations/` directory in
this checkout).

## Integration Deferred

- **Live thread-send write proof.** Per §12, no Look Into message was inserted for
  proof; correctness is proven by the pure contract + the read-only resolver smoke.
  A controlled live-write proof belongs to a later certification phase.
- **DM thread rows store `verse_type` (versetype), not `verse_id`.** Look Into
  resolves the instance from the viewer's subaccount/membership (by `verse_id`), so
  no thread-row migration is needed for correctness. If a future phase wants a
  thread to self-describe its exact instance without a viewer, an additive
  `dm_threads.verse_id` (or `nav_target` JSONB) column is the place — a Phase 6/7
  schema concern, not required for any Phase 5 guard.
- **Video-call scope key** (`buildCallScopeParams`, keyed by versetype) is a
  separate call/room subsystem; left as-is.
- **Profile-activity aggregate grouping** (Phase 4 deferral) is unchanged.

## Risks Remaining

- **Self-verse Look Into depends on the client supplying `verseId`.** The frontend
  now sends it on all three actions, and self-verse summaries carry `verseId`, so
  every in-app path provides it. A self-verse action from a client that omits
  `verseId` is rejected (`400 self_verse_verse_id_required`) — strictly safer than
  the prior 403/NULL collapse, but it means an old cached client would fail closed
  rather than silently mis-resolve. Tracked, not a collapse.
- **Mark-read fail-closed.** `markLookIntoRead` now also requires `verseId` for
  self-verses; it is fire-and-forget on the client (errors swallowed), so a missing
  `verseId` simply leaves unread state until the next instance-aware load — no
  wrong-verse clear.
- **No live message write** (data-safety §12), so end-to-end send is proven by the
  read-only resolver build + the pure contract, not a live inserted row.

## Blocked Items

None. No escalation condition (schema migration, live data backfill, thread/message
rewrite, destructive cleanup, unclear rollback, capability storage requiring schema
change) was hit. Thread membership + subaccount/membership rows already carry the
identity needed to resolve the instance by `verse_id` without any DB change.

## Phase 6 Readiness

GREEN. Look Into / capability / thread identity is instance-native and guarded by an
executable contract; the identity invariant and Phase 1/2/3/4 guardrails still pass.
Phase 6 (telemetry/support truth repair) can proceed. It should reuse the Phase 1
canonical ref + the Phase 4/5 context pattern, and is the right place to address the
read-side aggregate grouping (profile-activity counts) and the
`verse_chat_messages.verse_id` / analytics-support storage-shape items that the
Channel Hub harness still flags PARTIAL/FAIL.

## Recommended Next Action

Begin Phase 6 (telemetry / support truth repair): make analytics/support counting
and the moderation/analytics storage shape instance-native (resolve the
`verse_chat_messages.verse_id` gap and re-key aggregate counts by `verseId`),
keeping `node scripts/audits/lookIntoInstanceNativeContract.mjs`,
`node scripts/audits/eventInstanceNativeContract.mjs`,
`node scripts/audits/mainInstanceNativeContract.mjs`,
`node scripts/audits/selfVerseInstanceRefContract.mjs`, and the read-only Channel
Hub harness as pre/post guards.

## Appendix A — Look Into Instance Contract Output

```txt
Look Into Instance-Native Contract (Phase 5)
  passed: 55
  failed: 0

CONTRACT_RESULT=PASS
```

Cases covered: (1) predefined compatibility (route `/verse/aesthetics`, versetype
resolution, validation ok, enter URL `/verse/aesthetics?surface=messaging&threadId=…`);
(2) self-verse resolution by verseId (sub 221 for verse 151, not 222, reason
`verse_id`); (3) ambiguous legacy lookup fails closed (`AMBIGUOUS_SELF_VERSE`, no
first-row); (4) thread preview context (`verseId=151`, `/verse/chatc/messages`,
`state.verseId=151`, slug enter URL); (5) thread send context
(`verseId=152`/`subaccountId=222`, recipient `980`, missing verseId fails closed);
(6) capability by instance (`v:151` member allow vs `v:152` non-member deny);
(7) two same-template self-verses separate (distinct verseId/slug/route/navTarget/
subaccount); (8) missing verseId (`MISSING_VERSE_ID`, enter URL null, no
`aesthetic_club`); (9) membership/subaccount mismatch
(`MEMBERSHIP_SUBACCOUNT_VERSE_MISMATCH`, rejected); (10) frontend normalization
(`/verse/myv/messages`, `state.verseId=152` preserved, collapse payload unsafe, never
`aesthetic_club`).

## Appendix B — Identity Probe Output

```txt
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}
  activeSelfVerseByTemplateKey={"aesthetic_club":14}
  versetypeCounts={"aesthetic_club":12}
```

Unchanged by Phase 5 (no data written).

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

Distribution (`proofCases` PASS=5; `failures`=4 PARTIAL + 1 FAIL; `deferred`=3
BLOCKED + 1 NOT_AVAILABLE) identical to the Phase 2/3/4 baseline; Phase 5 introduced
no new partials or failures. Re-entry evidence:
`verseId=151; slug=chatc; templateKey=aesthetic_club; recipeKey=channel_hub; recipeInstanceId=704f42b4-…; route=/verse/chatc/messages; routeSafe=true`;
`pathname=/verse/chatc/messages; state={"verseId":151}; safe=true`.

## Appendix D — Relevant Logs

- **Pre-repair bug reproduction (read-only).** User 28 has **10** active
  `aesthetic_club` subaccounts: `[{id:221,verse_id:151},{id:222,verse_id:152},
  {id:223,verse_id:153},{id:224,verse_id:154},{id:227,verse_id:138},
  {id:229,verse_id:140},{id:226,verse_id:158},{id:228,verse_id:139},
  {id:216,verse_id:145},{id:192,verse_id:137}]`. The legacy
  `.eq(user_id,28).eq(versetype,'aesthetic_club').maybeSingle()` returns
  **NULL with error `PGRST116`** → the pre-repair handlers return **403**.
- **Post-repair resolution (read-only live).** `fetchVerseById(151)` →
  `{verse_id:151, slug:'chatc', template_key:'aesthetic_club', is_predefined:false}`.
  `fetchSubAccountUser(28,'aesthetic_club',151)` → subaccount `221`
  (`membershipVerse=151`, `membershipSub=221`); `(…,152)` → subaccount `222`
  (distinct). `buildLookIntoInstanceContext` →
  `verseId=151 | slug=chatc | recipeKey=channel_hub | defaultSurface=messages`;
  `route=/verse/chatc/messages | safe=true | state={"verseId":151}`;
  `navTarget.path=/verse/chatc/messages`;
  `enterUrl=/verse/chatc/messages?surface=messaging&threadId=live-thread-uuid`;
  `capabilities scopeKey=v:151 canReply=true canPreview=true`;
  `validation.ok=true | collapses?=false`.
- **Import smoke (env loaded).** `lookIntoService` exports
  `getLookIntoSummaries, getLookIntoThread, markLookIntoRead, sendLookIntoMessage`;
  `lookIntoInstanceContext` exports the 8 Phase 5 functions.
- **Backend confidence suite.** `7 passed, 2 failed, 9 total`; the 2 failures are
  `ENOENT … backend-logic/migrations/` (RLS migration inventory) — pre-existing
  environment state, not Phase 5 code.
- **Frontend parse checks.** esbuild parse-only on `MessagesSection.jsx` and
  `LookIntoRail.jsx` → `PARSE OK`; `node --check messageNormalize.js` OK.
```
