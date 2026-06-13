# Phase 7 — Channel Hub Reference Certification Report

## Verdict
YELLOW

## Executive Summary
Channel Hub is certified as the reference self-verse recipe for canonical identity, controlled message send, message stamping, read/fetch, two-instance traffic separation, analytics, owner overview, moderation target resolution, read markers, route safety, and desktop/tablet/mobile frontend behavior. The phase remains YELLOW because invite accept/join and new member/subaccount creation were not executed without a controlled non-owner member fixture.

## Scope
Phase 7 only. Certified the repaired Channel Hub system as the first production-grade reference recipe. No recipe construction and no product code repair was performed.

## Executor
Codex / GPT-5 coding agent.

## Context Ingested
Read `docs/parkingLot.md`, Phase 0 through Phase 6 repair reports, README index, current self-verse recipe state reports, platform integration map, `docs/parking2.md`, and `docs/parking3.md`.

## Embedded Context Confirmed
Confirmed `aesthetic_club` is the shared base template, not a recipe identity. Confirmed Channel Hub target `verse#151` (`chatc`) and second instance `verse#152` (`myv`) both use recipe `channel_hub` under template `aesthetic_club`. Confirmed route files live in `backend-logic/verseArch/verseController.js` and `backend-logic/verseArch/moderationRoutes.js`, not `backend-logic/verseArch/routes/*`.

## Phase 6 Acceptance Summary
Phase 6 telemetry/support truth remained green. `verse_chat_messages` has no `verse_id`; repaired analytics and moderation resolve through room/channel/recipe-instance shape. The Phase 6 contract recheck passed `83/83`.

## Files Inspected
Key files inspected: `docs/parkingLot.md`, Phase 0-6 reports, `scripts/probes/channelHubE2EProof.mjs`, `backend-logic/verseArch/verseService.js`, `backend-logic/verseArch/verseModel.js`, `backend-logic/verseArch/services/verseAnalyticsService.js`, `backend-logic/verseArch/services/verseModerationService.js`, `backend-logic/verseArch/controlPlane/controlOverviewService.js`, `backend-logic/verseArch/shared/verseInstanceRef.js`, `rora-frontend/src/main/utils/verseInstanceRef.js`, `rora-frontend/src/verseNav.jsx`, `rora-frontend/tests/visual/channel-hub.spec.ts`, and `rora-frontend/tests/visual/mobile-channel-hub-phase7.spec.ts`.

## Files Changed
Product code changed: none.

Harness/report files changed:
- `scripts/audits/channelHubReferenceCertification.mjs`
- `scripts/probes/channelHubE2EProof.mjs`
- `docs/reports/self-verse-mvp-repair/phase-07-channel-hub-reference-certification-report.md`
- `docs/reports/self-verse-mvp-repair/README.md`

Test artifacts touched by Playwright screenshot writes:
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_owner_announcement_post.png`
- `docs/self-verse-design/chat-community/recipes/channel_hub/screenshots/after/channel_hub_member_denied_announcement.png`

## Data Safety Mode
Mixed: read-only guards plus controlled apply. Apply mode required `--apply --certify-channel-hub`, used marker `[phase7-channel-hub-cert]`, captured created rows, and performed no delete cleanup.

## Controlled Apply Plan
Present and executed. Target was `verse#151/chatc`, owner user `28`, owner subaccount `221`, channel `35/general`, room `30`, recipe instance `704f42b4-dc85-49bc-a82c-fe83fdde2e07`. Planned writes were one tagged chat message, one one-day/max-one-use invite, and one read-marker upsert. Accept/join was conditional on a controlled member user and was not run.

## Test Data Created
- `verse_invites.id=86`, `verse_id=151`, `max_uses=1`, expires `2026-06-14T04:18:06.433+00:00`, token withheld except suffix `YxKN95fw`.
- `verse_chat_messages.id=af09ac20-47ca-4b1f-93ca-ad589c3f895e`, `room_id=30`, `channel_id=35`, `recipe_instance_id=704f42b4-dc85-49bc-a82c-fe83fdde2e07`, content marker `[phase7-channel-hub-cert] 2026-06-13T04:18:00.424Z`.
- `verse_chat_channel_reads` composite key `{ channel_id:35, user_id:28 }`, `verse_id=151`, `last_read_at=2026-06-13T04:18:09.849+00:00`; previous row was null.

## Cleanup / Quarantine Plan
No destructive cleanup. The chat message remains tagged. The invite is constrained by max one use and one-day expiry. The read marker is captured by composite key. No real rows were deleted or reverted.

## Channel Hub Certification Findings Before Apply
Before apply, target `151/chatc` had 3 active rooms, 7 active channels, 0 messages, 0 channel-scoped messages, 0 recipe-stamped messages, and clean owner membership/subaccount identity. Read-only proof could only classify send/stamp/read/analytics non-zero as blocked or partial.

## Harness Modernization Changes
Replaced the stale Phase 2 probe behavior with a Phase 7 harness. The old `verse_chat_messages.verse_id` probe is retained only as expected storage-shape diagnostic evidence. The harness now emits top-level Phase 7 proof blocks, apply plan, created rows, updated rows, cleanup plan, failures, deferred items, and legacy `proofCases` compatibility.

## Certification Contract Added
Added `scripts/audits/channelHubReferenceCertification.mjs`, a pure no-DB contract. It passed `53/53` and covers canonical identity, two-instance separation, send/stamp payload shape, analytics scope, moderation target shape, read-marker scope, invite/accept route material, frontend route safety, and unsafe base-template route refusal.

## Target Instance
Target: `verse#151`, slug `chatc`, template `aesthetic_club`, recipe `channel_hub`, default surface `messages`, owner user `28`, recipe instance `704f42b4-dc85-49bc-a82c-fe83fdde2e07`.

## Second Instance
Second: `verse#152`, slug `myv`, template `aesthetic_club`, recipe `channel_hub`, default surface `messages`, owner user `28`, recipe instance `9371f7bb-e6cc-4663-b08e-89560f88c83d`.

## Canonical Instance Proof
PASS. Target route `/verse/chatc/messages` with `state.verseId=151`; owner membership `332` points to subaccount `221` with no membership/subaccount mismatch warnings.

## Invite Creation Proof
PASS for create and resolve. Controlled apply created invite row `86`, resolved token preview with `verse_id=151`, `slug=chatc`, `template_key=aesthetic_club`, `max_uses=1`, `uses_remaining=1`.

## Invite Accept / Join Proof
BLOCKED. Not executed because no controlled non-owner member user fixture was supplied. This is a certification coverage gap, not a product failure observed in this phase.

## Membership / Subaccount Proof
PASS for existing owner identity. Global identity invariant remained `ok=true`, mismatch count `0`, checked active memberships `40`. New-member membership/subaccount creation remains blocked with invite accept/join.

## Message Send Proof
PASS. Real service path `verseService.sendChatMessage -> verseModel.sendRoomMessageByRoomId` wrote message `af09ac20-47ca-4b1f-93ca-ad589c3f895e`.

## Message Stamping Proof
PASS. Message row carried `room_id=30`, `channel_id=35`, `recipe_instance_id=704f42b4-dc85-49bc-a82c-fe83fdde2e07`, `sender_subaccount_id=221`, and the Phase 7 marker.

## Message Read / Fetch Proof
PASS. `getChatMessages` returned the controlled message for target channel `35`; fetched count was `1` and `sentMessageFetched=true`.

## Two-Instance Traffic Separation Proof
PASS. Marker was present in target instance only: `markerInTarget=1`, `markerInSecond=0`, target messages `1`, second messages `0`.

## Analytics Non-Zero Proof
PASS. Apply harness reported verse analytics `messages=1`, `recipe_messages=1`, `active_senders=1`; channel analytics for channel `35` reported `messages=1`, `active_senders=1`. The legacy `verse_chat_messages.verse_id` probe remained unavailable as expected.

## Owner / Support Overview Proof
PASS. Apply harness reported owner overview `instanceTelemetry.messageCount.value=1`, `recipeMessageCount.value=1`, `activeSenderCount.value=1`, support attached `6/16`, controls `49`. A later sandbox read-only run had a transient DNS partial; escalated isolation reruns returned the expected `1/1/1`.

## Moderation Target Proof
PASS. `ensureTargetBelongsToVerse` resolved controlled message `af09ac20-47ca-4b1f-93ca-ad589c3f895e` to `verseId=151`, `roomId=30`, `channelId=35`, recipe instance `704f42b4-dc85-49bc-a82c-fe83fdde2e07`.

## Read Marker Proof
PASS. Controlled read-marker upsert wrote composite key `{ channel_id:35, user_id:28 }` with `verse_id=151` and `last_read_at=2026-06-13T04:18:09.849+00:00`.

## Event / Activity Proof
PASS by regression contract. Phase 4 event/activity contract passed `59/59`; no new live event was emitted because the Phase 7 message certification did not require an event write.

## Frontend Desktop / Tablet / Mobile Proof
PASS for mocked Playwright route-layer certification. Scoped `channel-hub.spec.ts` run passed `15`, skipped `1` owner setup done-state fixture test. Dedicated `mobile-channel-hub-phase7.spec.ts` passed `9/9`. Live authenticated browser proof remains outside this mocked suite.

## Route Safety Sweep
PASS. `rg -n "/verse/aesthetic_club" backend-logic scripts rora-frontend/src rora-frontend/tests` found only comments, assertions, or refusal checks, not route emitters. Canonical target and second routes were `/verse/chatc/messages` and `/verse/myv/messages`.

## Predefined Compatibility
PASS by Phase 1 and Phase 6 contracts. Predefined routes remain legacy-compatible, and self-verse routing refuses base-template collapse.

## Canonical Utility Usage
PASS. Harness and contract use `buildVerseInstanceRefFromVerseRow`, `buildVerseInstanceRefFromMembership`, `buildVerseRouteTarget`, frontend `normalizeVerseInstanceRef`, and repaired analytics/moderation/owner overview services.

## Commands Run
- `node scripts/audits/selfVerseInstanceRefContract.mjs`
- `node scripts/audits/mainInstanceNativeContract.mjs`
- `node scripts/audits/eventInstanceNativeContract.mjs`
- `node scripts/audits/lookIntoInstanceNativeContract.mjs`
- `node scripts/audits/telemetrySupportTruthContract.mjs`
- `npm --prefix backend-logic run audit:selfverse:identity`
- `node --check scripts/audits/channelHubReferenceCertification.mjs`
- `node --check scripts/probes/channelHubE2EProof.mjs`
- `node scripts/audits/channelHubReferenceCertification.mjs`
- `node scripts/probes/channelHubE2EProof.mjs --read-only --json`
- `node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --json`
- `npx playwright test tests/visual/channel-hub.spec.ts --grep "desktop default|tablet default|mobile default|phase7|invite|message|owner|non-owner"`
- `npx playwright test tests/visual/mobile-channel-hub-phase7.spec.ts`
- Escalated isolation checks for owner overview, analytics, and created message row after sandbox DNS `EAI_AGAIN`.

## Pre-Certification Guard Results
PASS. Phase 1 `69/69`, Phase 3 `40/40`, Phase 4 `59/59`, Phase 5 `55/55`, Phase 6 `83/83`, identity invariant `ok=true` mismatch `0`. Initial read-only Channel Hub probe resolved target/second and correctly blocked write-dependent proof before apply.

## Post-Certification Guard Results
PASS. Phase 7 contract `53/53`; Phase 1 `69/69`; Phase 3 `40/40`; Phase 4 `59/59`; Phase 5 `55/55`; Phase 6 `83/83`; identity invariant `ok=true`, mismatch `0`. Apply harness exited `0` with no failures.

## Identity Invariant Recheck
PASS. `ok=true`, checked active memberships `40`, mismatch count `0`.

## Phase 1 Contract Recheck
PASS. `Self-Verse Instance Reference Contract`: passed `69`, failed `0`.

## Phase 3 Contract Recheck
PASS. `Main Instance-Native Contract`: passed `40`, failed `0`.

## Phase 4 Contract Recheck
PASS. `Event Instance-Native Contract`: passed `59`, failed `0`.

## Phase 5 Contract Recheck
PASS. `Look Into Instance-Native Contract`: passed `55`, failed `0`.

## Phase 6 Contract Recheck
PASS. `Telemetry / Support Truth Contract`: passed `83`, failed `0`.

## Phase 2 Harness Recheck
PASS for executable harness and apply proof. Read-only mode remains intentionally partial for write-dependent send/read cases.

## Failures Found
No product failures found in canonical identity, send, stamp, read/fetch, traffic separation, analytics, owner overview, moderation target, read marker, route safety, or mocked viewport certification.

## Integration Deferred
- Invite accept/join and new member/subaccount creation require a controlled non-owner member fixture.
- Live authenticated browser proof is not covered by the mocked Playwright route-layer tests.

## Risks Remaining
The active invite row `86` remains valid until expiry unless consumed or manually revoked. The controlled message remains visible in channel `35/general`. The read marker for owner user `28` was created for channel `35`.

## Blocked Items
Invite accept/join is blocked by missing controlled member fixture. No product fix was attempted.

## Final Repair Runway Verdict
COMPLETE_WITH_NOTES. Channel Hub is a certified reference for the repaired self-verse substrate, but recipe construction should not start until the invite accept/join fixture gap is deliberately accepted or closed.

## Recommended Next Action
Create or identify one controlled non-owner test user, rerun `node scripts/probes/channelHubE2EProof.mjs --apply --certify-channel-hub --accept-invite --member-user-id=<id> --json`, then begin recipe construction if it passes.

## Appendix A — Channel Hub Reference Certification Contract Output
`node scripts/audits/channelHubReferenceCertification.mjs`:

```text
Channel Hub Reference Certification Contract (Phase 7)
  passed: 53
  failed: 0

CONTRACT_RESULT=PASS
```

## Appendix B — Apply Harness JSON
Key apply output:

```json
{
  "mode": "apply",
  "target": "151/chatc",
  "secondTarget": "152/myv",
  "messageSendProof": "PASS",
  "messageStampingProof": "PASS",
  "messageReadProof": "PASS",
  "twoInstanceTrafficSeparation": "PASS",
  "analyticsProof": "PASS",
  "ownerOverviewProof": "PASS",
  "moderationTargetProof": "PASS",
  "readMarkerProof": "PASS",
  "inviteJoinProof": "PARTIAL",
  "failures": []
}
```

## Appendix C — Identity Probe Output
`npm --prefix backend-logic run audit:selfverse:identity`:

```text
Identity invariant:
  ok=true
  checkedActiveMemberships=40
  mismatchCount=0
  mismatchCounts={}
```

## Appendix D — Analytics / Owner Overview Proof Output
Escalated isolation after sandbox DNS flake:

```json
{
  "analytics": {
    "messages": 1,
    "recipe_messages": 1,
    "active_senders": 1,
    "channel_messages": 1
  },
  "ownerOverview": {
    "messageCount": 1,
    "recipeMessageCount": 1,
    "activeSenderCount": 1
  }
}
```

## Appendix E — Playwright / Frontend Output
`channel-hub.spec.ts` scoped grep: `15 passed`, `1 skipped`, duration `2.6m`.

`mobile-channel-hub-phase7.spec.ts`: `9 passed`, duration `1.5m`.

## Appendix F — Created Row IDs / Cleanup Notes
Created row ids: invite `86`, message `af09ac20-47ca-4b1f-93ca-ad589c3f895e`, read marker composite `{ channel_id:35, user_id:28 }`. No destructive cleanup was performed. Invite token was not printed in full; only suffix `YxKN95fw` was recorded.
