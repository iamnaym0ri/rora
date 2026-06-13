# Phase 7B — Invite / Join Closure Report

## Verdict
GREEN

## Executive Summary
The only remaining Phase 7 gap — invite accept / join with a controlled non-owner member fixture — is closed. Controlled, operator-owned test user `50` (`mr.test`) accepted a fresh single-use invite to Channel Hub verse `151` (`chatc`) and became a valid, instance-native member: membership `368` and subaccount `230` both key on `verse_id = 151`, are linked (`membership.subaccount_id = 230`), role `member`, status `active`. The canonical member ref routes to `/verse/chatc/messages` (never `/verse/aesthetic_club`), invite use accounting is correct (single-use invite `87` consumed and re-resolves `410 INVITE_EXHAUSTED`), and two-instance separation holds (user `50` is not a member of verse `152`). The identity invariant remained `ok=true` with mismatch count `0` (active memberships `40 → 41`).

While proving the joined-list / Main connected-regression surface, the closure surfaced one precise pre-existing runtime bug: `getJoinedMemberships` selected a non-existent `verses.name` column, raising Postgres `42703`, which `relationMissing()` treated as recoverable and silently dropped **every** self-verse to the legacy versetype-only fallback (`verseId=null`, `isPredefined=true`). That collapsed the frontend `self:verseId` instance key, defeated instance-native settings isolation, and produced quick-switch routes of `/verse/aesthetic_club` — the exact base-template route collapse this runway exists to eliminate. The bug was repaired narrowly (remove the column; derive the display name from `compiled_payload.name`). After the fix the joined-list returns verse `151` as `verseId=151 / slug=chatc / isPredefined=false / recipeKey=channel_hub` routing to `/verse/chatc/messages`.

## Scope
Scoped Phase 7 closure / targeted repair / certification rerun. No new recipe was built, Channel Hub was not rebuilt, and no schema migration, backfill, destructive cleanup, or identity-model redesign was performed.

## Executor
Claude Code / Claude Opus 4.8.

## Phase 7 Gap Being Closed
Phase 7 was YELLOW solely because invite accept / join and new-member membership/subaccount creation were never executed without a controlled non-owner member fixture. This phase supplies that fixture and proves the full fresh-join path plus connected regressions.

## Controlled Member Fixture
- userId = `50`
- username = `mr.test`, name = `createTester`
- email = `blacksworddragon9@gmail.com` (the operator's own email — a self-owned test account, not a real third-party user)
- Pre-state: not owner `28`; **not** a member of verse `151` (no membership, no subaccount); zero `aesthetic_club` subaccounts; only prior footprint was the predefined Aesthetics verse (verse_id `1`, subaccount `21`).
- Fixture status: **fresh** for the first apply (true new join). The post-fix re-verify run classified it **existing-member** (idempotent re-certification).
- Other `test`-named accounts (`64`, `78`, `213`) were rejected as fixtures: they belong to third-party emails (real users), not test-owned.

## Context Ingested
`docs/parkingLot.md` (this brief); Phase 7 certification report; the Phase 7 harness `scripts/probes/channelHubE2EProof.mjs`; the Phase 7 contract `scripts/audits/channelHubReferenceCertification.mjs`; invite/join service path (`createVerseInvite`, `resolveVerseInvite`, `acceptVerseInvite` in `verseService.js`); identity creation path (`identityModel.subAccCreation` → `selfVerseIdentity.createSelfVerseIdentity`); subaccount resolution (`verseContentSubstrate.fetchSubAccountUserForRequest`); joined-list path (`verseHubService.getJoinedVerses`, `mainController` `/verses/joined-list`, `verseHubModel.getJoinedMemberships`, `recommendationService.buildRecommendationSnapshot`); capability path (`lookIntoInstanceContext.resolveSelfVerseSubaccountSelection` / `selfVerseCapabilityScopeKey`, `selfVerseIdentity.verifyMemberInVerse`); owner audit (`ownerAuditService.recordOwnerAuditEvent`); frontend joined-list hook `useJoinedVerseList.js`.

## Files Inspected
- `scripts/probes/channelHubE2EProof.mjs`
- `scripts/audits/channelHubReferenceCertification.mjs`
- `backend-logic/verseArch/verseService.js` (invite create/resolve/accept)
- `backend-logic/roraArch/models/identityModel.js` (`subAccCreation` dual-mode routing)
- `backend-logic/verseArch/selfVerse/selfVerseIdentity.js` (`createSelfVerseIdentity`, `verifyMemberInVerse`)
- `backend-logic/verseArch/shared/verseContentSubstrate.js` (`fetchSubAccountUserForRequest`)
- `backend-logic/roraArch/services/verseHubService.js` (`getJoinedVerses`)
- `backend-logic/roraArch/models/verseHubModel.js` (`getJoinedMemberships` — repaired)
- `backend-logic/roraArch/services/recommendationService.js` (`buildRecommendationSnapshot` / `subaccountPanel`)
- `backend-logic/roraArch/mainController.js` (`/verses/joined-list`)
- `backend-logic/roraArch/services/lookIntoInstanceContext.js`
- `backend-logic/verseArch/controlPlane/controlOverviewService.js`, `ownerAuditService.js`
- `rora-frontend/src/main/verseSettings/hooks/useJoinedVerseList.js`

## Files Changed
Product code:
- `backend-logic/roraArch/models/verseHubModel.js` — `getJoinedMemberships`: removed the non-existent `verses.name` column from the embedded select and now derive `name` from `compiled_payload.name`. This stops the `42703` error that was silently degrading every self-verse joined row.

Harness / contracts / report:
- `scripts/probes/channelHubE2EProof.mjs` — extended the Phase 7 harness with Phase 7B invite/join closure proofs: load the real member `rora` row, emit `controlledMember`, `inviteAcceptProof`, `joinProof`, `membershipProof`, `subaccountProof`, `memberCanonicalRef`, `joinedListProof`, `eventInboxProof`, `lookIntoCapabilityProof`, `analyticsSupportProof`, `priorContracts`, and `identityInvariantAfterJoin`; capture created membership/subaccount rows; prove invite exhaustion; made the accept path idempotently re-verifiable (fresh vs existing-member).
- `scripts/audits/channelHubInviteJoinClosureContract.mjs` — new pure/no-DB Phase 7B contract (the 7 required cases).
- `docs/reports/self-verse-mvp-repair/phase-07b-invite-join-closure-report.md` — this report.
- `docs/reports/self-verse-mvp-repair/README.md` — added the Phase 7B row.

## Data Safety Mode
Mixed: read-only guards plus controlled apply against the **production** Supabase project (`tsghhaohnxlbdsrawsbc.supabase.co`). All writes were either authorized closure fixtures (invite, test membership/subaccount for operator-owned user `50`, tagged owner message, read marker) or a quarantine action (revoking the leftover invite `88`). No real third-party user data was created, modified, or deleted.

## Controlled Apply Plan
Target verse `151/chatc`, owner `28`, owner subaccount `221`, default channel `35/general`, room `30`, recipe instance `704f42b4-dc85-49bc-a82c-fe83fdde2e07`. Planned writes: one fresh invite (`max_uses=1`, 1-day expiry), accept-invite as member user `50` (creates membership + subaccount), one tagged owner chat message, one owner read-marker upsert. Accept/join conditional on `--accept-invite --member-user-id=50`. Marker `[phase7b-invite-join-closure]`.

## Test Data Created
Run 1 (fresh join, marker `[phase7b-invite-join-closure]`):
- `verse_invites.id = 87`, verse_id `151`, max_uses `1`, expires `2026-06-14T06:35:49.982Z`, token suffix `X72L6oDo`; **consumed** (use_count `1`).
- `verse_memberships.id = 368`, verse_id `151`, user_id `50`, role `member`, status `active`, subaccount_id `230`.
- `verse_sub_accounts.id = 230`, verse_id `151`, user_id `50`, versetype `aesthetic_club`, active.
- `verse_owner_audit_events.id = 35`, verse_id `151`, action `owner.member.joined`, actor_user_id `50`, target_id `50`, metadata `{joinPath: invite_accept, inviteId: 87}`.
- `verse_chat_messages.id = 839773bc-2f29-4310-8b8c-1ac9fac042df` (owner-sent certification message, channel `35`, room `30`, recipe instance `704f42b4-...`).
- `verse_chat_channel_reads` upsert, composite key `{channel_id:35, user_id:28}` (owner read marker; pre-existing row updated).

Run 2 (post-fix idempotent re-verify, existing-member):
- `verse_invites.id = 88` — created then **revoked** (unused; `revoked_at` set, use_count `0`).
- `verse_chat_messages.id = af19d5b3-abd4-4d92-9f18-054f9dc26d85` (owner-sent certification message).
- No new membership/subaccount (idempotent — existing rows verified).

## Cleanup / Quarantine Plan
- Leftover invite `88` was **revoked** after the re-verify run (no remaining live closure invite). Invite `87` is exhausted (`use_count = max_uses = 1`) and self-rejects. Phase 7's invite `86` (not created by this closure) is left untouched and self-expires `2026-06-14`.
- Test membership `368` and subaccount `230` remain as the persistent proof of the join (operator-owned user `50`). They are quarantined by row id; safe to remove later via the recorded ids if a clean slate is wanted (subaccount `230` has no dependent message/read/post rows — only the historical audit event references it).
- Owner certification messages `839773bc-...` and `af19d5b3-...` remain tagged in channel `35`. No destructive cleanup performed.

## Pre-Closure Guard Results
All PASS. Phase 1 `69/69`, Phase 3 `40/40`, Phase 4 `59/59`, Phase 5 `55/55`, Phase 6 `83/83`, Phase 7 `53/53`; identity invariant `ok=true`, checkedActiveMemberships `40`, mismatch `0`; read-only harness resolved target/second and correctly blocked write-dependent proofs (`environment=production`).

## Invite Creation Proof
PASS. Apply created fresh invite `87` for verse `151` (`max_uses=1`, 1-day expiry); resolve returned `200` with `verse_id=151`, `slug=chatc`, `template_key=aesthetic_club`, `uses_remaining=1`. No `/verse/aesthetic_club` material.

## Invite Accept Proof
PASS. Member user `50` accepted invite `87` via the real `acceptVerseInvite` service path (status `2xx`). Use accounting: `use_count` incremented `0 → 1`, invite exhausted, post-accept re-resolve returned `410 INVITE_EXHAUSTED` — a single-use invite cannot be accepted twice. (Run 2 confirmed the existing-member branch is idempotent and does not re-consume.)

## Membership Creation Proof
PASS. `membershipId = 368`: verse_id `151`, user_id `50`, role `member` (non-owner), status `active`, subaccount_id `230`. Created by `acceptVerseInvite → subAccCreation → createSelfVerseIdentity` (the instance-native `(user_id, verse_id)` path; predefined RPC bypassed because verse `151` is not predefined).

## Subaccount Creation Proof
PASS. `subaccountId = 230`: verse_id `151`, user_id `50`, versetype `aesthetic_club`, active (not deactivated/purged). `versetype` carries the base template for compatibility, but identity is bound to `verse_id = 151`. `membership.subaccount_id (230) === subaccount.id (230)` — no mismatch.

## Canonical Member Ref Proof
PASS. `buildVerseInstanceRefFromMembership` produced `verseId=151`, `slug=chatc`, `templateKey=aesthetic_club`, `recipeKey=channel_hub`, `recipeInstanceId=704f42b4-...`, `viewer.subaccountId=230`, `viewer.membershipId=368`, `viewer.role=member`; route `/verse/chatc/messages` (`safe=true`); no `MEMBERSHIP_SUBACCOUNT_*` warnings; never `/verse/aesthetic_club`.

## Joined List / Main Regression Proof
PASS (after the repair below). Member `50`'s joined-list (`getJoinedVerses` → `subaccountPanel`, and `mainController` `/verses/joined-list` → `getJoinedMemberships`) returns verse `151` as a distinct self-verse instance: `verseId=151`, `slug=chatc`, `isPredefined=false`, `recipeKey=channel_hub`, instance key `self:151`, quick-switch route `/verse/chatc/messages`. The predefined Aesthetics verse stays `verseId=1 / isPredefined=true / /verse/aesthetics`. Settings isolation is instance-native (Phase 3 `resolveInstanceSettingFlags` keys self-verses by verseId, so verse `151` flags do not bleed to verse `152`). Phase 3 contract `40/40` after the change.

Before the repair this proof was PARTIAL: the joined-list returned verse `151` with `verseId=null / slug=null / isPredefined=true`, collapsing the quick-switch route to `/verse/aesthetic_club`. See **Files Changed** and the bug detail in **Remaining Notes**.

## Event / Inbox Regression Proof
PASS for event; inbox NOT_AVAILABLE by design. The accept path fired owner-audit event `35` (`owner.member.joined`, verse_id `151`, actor `50`, target `50`, `joinPath=invite_accept`). No member-directed inbox event is emitted because the invite carried no `recipient_user_id` (a shareable-link invite, not a directed invite) — `verse_invite_received` only fires for directed invites. Phase 4 contract `59/59` after the run.

## Look Into / Capability Regression Proof
PASS. With the member's post-join subaccounts: `resolveSelfVerseSubaccountSelection({requestedVerseId:151})` resolves to the verse-151 subaccount (reason `verse_id`); the same call with `requestedVerseId:null` fails closed (`verse_id_required` / `ambiguous`); `selfVerseCapabilityScopeKey(memberRef)` carries the instance id (`v:151`), never the template key; `verifyMemberInVerse({userId:50, verseId:151})` returns `ok=true`. Phase 5 contract `55/55` after the run.

## Analytics / Support Regression Proof
PASS. Owner control overview `metrics.members.value = 2` (owner `28` + new member `50`); verse analytics `messages ≥ 1` and `recipe_messages ≥ 1` (no `read_failed`, no dependency on `verse_chat_messages.verse_id`); post-join identity invariant recomputed `ok=true`, mismatch `0`, checkedActiveMemberships `41`. Phase 6 contract `83/83` after the run.

## Optional Member Message Proof
Not executed because the owner Phase 7 certification already proved controlled send / channel+recipe stamping / fetch, and this closure is invite/join-focused; sending as the new member was unnecessary to prove membership/subaccount creation and would add avoidable production message rows.

## Two-Instance Separation After Join
PASS. Member `50` is active in verse `151` only (`verse 151 active members = 2`); not a member of verse `152` (`user 50 active in verse 152 = 0`). Target route `/verse/chatc/messages`, second route `/verse/myv/messages` — distinct. No shared `aesthetic_club` membership/subaccount bucket: the two instances key by distinct `verse_id`.

## Route Safety Sweep
PASS. `rg -n "/verse/aesthetic_club" backend-logic scripts rora-frontend/src rora-frontend/tests` returns only comments, contract assertions, refusal guards, and the new explanatory comment in `verseHubModel.js` — no route emitters. The pre-fix joined-list route collapse to `/verse/aesthetic_club` is eliminated.

## Contracts Added / Updated
- Added `scripts/audits/channelHubInviteJoinClosureContract.mjs` (pure, no DB) — `60/60` PASS. Cases: (1) invite accept payload carries instance identity; (2) new member membership/subaccount shape + no mismatch; (3) canonical member ref after join; (4) duplicate/ambiguous self-verse subaccount protection (verseId selection vs ambiguous/verse_id_required fail-closed); (5) invite use accounting (fresh acceptable, consumed/expired/revoked rejected, cannot accept single-use twice); (6) two-instance separation (member in 151 only, routes differ, no shared template bucket); (7) connected regression payloads (analytics/lookInto/capability carry member verseId/subaccountId, never collapse to `/verse/aesthetic_club`).
- Phase 7 certification contract (`channelHubReferenceCertification.mjs`) kept stable and re-run `53/53`.

## Commands Run
- `node scripts/audits/selfVerseInstanceRefContract.mjs` (Phase 1) → `69/69`
- `node scripts/audits/mainInstanceNativeContract.mjs` (Phase 3) → `40/40`
- `node scripts/audits/eventInstanceNativeContract.mjs` (Phase 4) → `59/59`
- `node scripts/audits/lookIntoInstanceNativeContract.mjs` (Phase 5) → `55/55`
- `node scripts/audits/telemetrySupportTruthContract.mjs` (Phase 6) → `83/83`
- `node scripts/audits/channelHubReferenceCertification.mjs` (Phase 7) → `53/53`
- `node --check scripts/audits/channelHubInviteJoinClosureContract.mjs` + run (Phase 7B) → `60/60`
- `node --check scripts/probes/channelHubE2EProof.mjs`
- `npm --prefix backend-logic run audit:selfverse:identity` → `ok=true`, mismatch `0` (40 pre, 41 post-join)
- `node scripts/probes/channelHubE2EProof.mjs --read-only --json` (pre and post fix)
- `node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --dry-run-apply-plan --accept-invite --member-user-id=50 --content-marker "[phase7b-invite-join-closure]" --json`
- `node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --accept-invite --member-user-id=50 --content-marker "[phase7b-invite-join-closure]" --json` (run 1: fresh join; run 2: post-fix re-verify)
- `cd backend-logic && npx vitest run tests/channelHubAccountRoutes.test.mjs tests/channelHubMemberModeration.test.mjs` → `45/45`

## Post-Closure Guard Results
All PASS. Phase 1 `69/69`, Phase 3 `40/40`, Phase 4 `59/59`, Phase 5 `55/55`, Phase 6 `83/83`, Phase 7 `53/53`, Phase 7B `60/60`; identity invariant `ok=true`, checkedActiveMemberships `41`, mismatch `0`; read-only harness clean (no failures); apply harness (re-verify) all proof cases PASS except the frontend Playwright proof, which is `NOT_AVAILABLE` from the backend/live-data harness by design. Backend channelHub vitest suite `45/45`.

## Identity Invariant Recheck
PASS. `ok=true`, checkedActiveMemberships `41`, mismatchCount `0`, mismatchCounts `{}`. The join added exactly one active membership (`368`) with a correctly-linked same-verse subaccount (`230`); no mismatch introduced.

## Final Channel Hub Certification Verdict
COMPLETE. Every Phase 7 proof plus the Phase 7B invite/accept/join, new-member membership + subaccount creation, canonical member ref, and connected regressions (joined-list/Main, event/inbox, Look Into/capability, analytics/support) pass with a controlled non-owner member.

## Final Repair Runway Verdict
COMPLETE. The self-verse MVP repair runway is closed: identity, Main, events/activity, Look Into/capability, telemetry/support, Channel Hub reference certification, and now invite/join are all GREEN, with the identity invariant clean throughout.

## Remaining Notes
- Precise runtime bug fixed: `verseHubModel.getJoinedMemberships` selected `verses.name`, a column that does not exist (`compiled_payload.name` is the display-name source used by `createVerseInvite`/`resolveVerseInvite`). The resulting `42703` ("column verses_1.name does not exist") matched `relationMissing()` ("does not exist") and was treated as recoverable, silently routing the query to the legacy versetype-only fallback (`verseId=null`, `isPredefined=true`) for **all** users. Downstream this broke the frontend `self:verseId` instance key, forced predefined classification, defeated instance-native pin/favourite/default isolation (verse `151` flags could bleed to sibling self-verse `152`), and collapsed quick-switch routes to `/verse/<template_key>` (`/verse/aesthetic_club`). A repo-wide sweep found no other embedded `verses.name` selects, so the fix is complete.
- The fix is backend-only; the frontend joined-list hook already consumes `verseId`/`isPredefined` correctly (it was receiving degraded data). The mocked Channel Hub Playwright specs use route fixtures, so they do not exercise the live joined-list endpoint; Phase 7 already ran them green (`channel-hub.spec.ts` 15 passed/1 skipped, `mobile-channel-hub-phase7.spec.ts` 9 passed) and no frontend code changed, so they were not re-run here. A live-authenticated browser pass remains the only Channel Hub verification outside automated coverage.
- Test membership `368` / subaccount `230` for operator-owned user `50` are intentionally retained as the durable proof of the join.

## Recommended Next Action
Begin recipe construction: `living_room` for `hybrid_club`.

## Appendix A — Invite / Join Closure Contract Output
`node scripts/audits/channelHubInviteJoinClosureContract.mjs`:

```text
Channel Hub Invite / Join Closure Contract (Phase 7B)
  passed: 60
  failed: 0

CONTRACT_RESULT=PASS
```

## Appendix B — Apply Harness JSON
Run 1 (fresh join) proof cases — all PASS except joined-list (PARTIAL, pre-fix) and frontend (NOT_AVAILABLE):

```text
PASS  Invite accept (controlled non-owner member)
PASS  Join creates instance-native membership + subaccount
PASS  New member membership shape
PASS  New member subaccount shape
PASS  Canonical member ref after join
PARTIAL Joined-list / Main regression after join   (pre-fix: getJoinedMemberships 42703 fallback)
PASS  Look Into / capability regression after join
PASS  Event / inbox regression after join
PASS  Analytics / support regression after join
controlledMember = { userId: 50, username: "mr.test", fixtureStatus: "fresh" }
createdRows = invite 87, membership 368, subaccount 230, message 839773bc-...
inviteUseAccounting = { use_count: 1, max_uses: 1, exhausted: true, reResolveStatus: 410, reResolveCode: INVITE_EXHAUSTED }
```

Run 2 (post-fix idempotent re-verify) proof cases — all PASS except frontend (NOT_AVAILABLE):

```text
PASS  Joined-list / Main regression after join
      evidence: joinedCount=2; targetEntry=151/chatc; secondEntryPresent=false; memberRoute=/verse/chatc/messages
controlledMember = { userId: 50, fixtureStatus: "existing-member" }
inviteUseAccounting = { use_count: 0, max_uses: 1, exhausted: false, expectation: "idempotent-not-consumed" }
createdRows = invite 88 (later revoked), message af19d5b3-...
failures = []
```

## Appendix C — Created Row IDs
- `verse_invites`: `87` (consumed, single-use), `88` (revoked)
- `verse_memberships`: `368` (verse 151, user 50, member, active, subaccount 230)
- `verse_sub_accounts`: `230` (verse 151, user 50, aesthetic_club, active)
- `verse_owner_audit_events`: `35` (owner.member.joined, verse 151, actor/target 50, inviteId 87)
- `verse_chat_messages`: `839773bc-2f29-4310-8b8c-1ac9fac042df`, `af19d5b3-abd4-4d92-9f18-054f9dc26d85`
- `verse_chat_channel_reads`: composite `{channel_id:35, user_id:28}` (owner, updated)

## Appendix D — Identity Probe Output
`npm --prefix backend-logic run audit:selfverse:identity` (post-join):

```text
Identity invariant:
  ok=true
  checkedActiveMemberships=41
  mismatchCount=0
  mismatchCounts={}
```

## Appendix E — Relevant Logs
`getJoinedMemberships(50)` after the fix (the actual repaired function):

```text
verseId=1   slug=aesthetics versetype=aesthetics    isPredefined=true  recipeKey=null         defaultSurface=null      name="Aesthetics Verse"
verseId=151 slug=chatc      versetype=aesthetic_club isPredefined=false recipeKey=channel_hub  defaultSurface=messages  name="chatC"
```

Pre-fix root-cause error (raw query selecting `verses.name`):

```text
{ code: "42703", message: "column verses_1.name does not exist" }
```

Pre-fix `subaccountPanel` quick-switch collapse (user 50), now eliminated:

```text
BEFORE: vt=aesthetic_club verseId=null slug=null isPredefined=true  quickSwitchPath=/verse/aesthetic_club
AFTER:  vt=aesthetic_club verseId=151  slug=chatc isPredefined=false quickSwitchPath=/verse/chatc/messages
```
