# MAIN-B5 round 3, server unit 1: join requests, card identity, profile share

- **Branch:** `server/main-batch5`. `server/main-batch5-r` at `353dd5bf` was merged first as a fast-forward. The code trees then equalled R3 `c61133d3` (`rora-frontend/src`, `ios`, `android`, `rora-admin-portal`, `backend-logic`).
- **Production at start (read-only):**
  - `/health` reads `52412cee`;
  - Railway `446995f5` (`SUCCESS`; the others `REMOVED`);
  - Vercel `dpl_EMF5SaHSRMuSiyk2x1c5eTtpth8W` on both hosts.
- **Contracts:** [contracts.md, round 3](../contracts.md#round-3-manifest-revision-3): C5-3.04, C5-3.01, C5-3.06 and D11.

## Results by ID

| ID | Result | Evidence |
|---|---|---|
| **B5-3.04.4** (lead) | **Implemented.** Accept makes the requester a member at once, through the same identity path as an invite accept (`attachMemberToVerse`): no invitation step, no token. Decline is silent: the card is dismissed and nothing is sent. Only the owner can act; another member and the requester get `404`. The ask is re-checked at accept time (first generation, block, ban, hidden account), and a refusal closes silently. Containment answers `451` and decides nothing. A failed membership write hands the request back. Requests are rate-limited (10 per hour) and the cool-down is 24 hours. | `inboxService.js` `handleInboxAction`, `joinRequestAcceptRefusal`, `loadJoinerIdentity`; tests 14/14 |
| **B5-3.04.5** (lead) | **Implemented.** `verse_join_accepted`: "<name> invitation request accepted". It is actor-less and opens the Verse preview (`nav_target.route: "verse_preview"`). Push: "Your request to join a Verse was accepted." The native font comes from C5-3.01 `identity`. | `emitVerseJoinAccepted`; the vocabulary; `pushContract.js` |
| **B5-3.04.6** (lead) | **Implemented and proved.** The store needs no schema change (the live CHECK already has all four statuses; 0 rows). D11 adds the event type. Proved on a disposable PostgreSQL (8/8), with sha256 recorded. Not applied: this is for the release grant. API fixtures: requester, author, another member, non-member, blocked, banned, hidden. | `tests/mainBatch5R3JoinAccepted.pgproof.mjs`, `tests/mainBatch5R3JoinRequests.test.mjs` |
| B5-3.04.2 / 04.3 (partner) | **Server side implemented.** One `joinState` covers member, joinable, requestable, requested, locked and in_development, plus `inDevelopment`. Request, cancel and re-request are idempotent, never a blind resend, and the silent decline is masked. `POST` refuses first generation (`VERSE_LOCKED`, "This verse is locked") and Tech, Anime and Car (`VERSE_IN_DEVELOPMENT`). | `verseJoinRequestService.js` |
| B5-3.01.5 (partner) | **Server causes fixed.** The recommended-card placeholder "No verse description yet" is removed. Joined and recommended descriptions now come from the authoritative surface. `identity.description` + `descriptionState` are on every card's engagement item and share card. **Client causes identified for android** (file and line in the contract). | `verseEngagementService.js` `cardIdentity`; `recommendationV2Service.js`; `recommendationCandidateV2.js`; `verseHubModel.js`; tests 9/9 |
| B5-3.03.1 (partner) | **Server side done.** Every card source returns the display name (63/63 active Verses have one). `identity.name`, `fontClass` and `nativeFontFamily` are on every card and share card (including the DM Verse card). The hyphens come from client slug fallbacks. | the same |
| B5-3.06.2 (partner) | **No server change needed; proved.** Profile share already reaches anyone whose own setting allows it. The real policy code was tested for five recipient kinds. **Owner fact:** 36 of 43 accounts store "friends", so most strangers show "Can't receive". | `tests/mainBatch5R3ShareIdentity.test.mjs` |
| B5-3.06.3 (partner) | **No server change needed; proved.** No send path takes several recipients (a strict one-destination schema; lists are refused). The 10 cap is the client's selection rule. | the same |
| B5-3.P.1 (partner) | **Server part.** The join-request paths read a fixed set of rows per call (one Verse). `cardIdentity` adds no query per card: Rora's registry is read once (cached) per batch. | code |
| B5-3.R.1 (lead) | This server-source goes to the iMac's review. | handoff |

## Files

**Backend, all Main territory:**
- `roraArch/services/verseJoinRequestService.js`
- `roraArch/models/verseJoinRequestModel.js`
- `roraArch/services/inboxService.js`
- `roraArch/contracts/inboxEventVocabulary.js`
- `pushArch/pushContract.js`
- `verseSupportArch/verseAccessRegistry.js` (registry entry)
- `roraArch/services/verseEngagementService.js`
- `roraArch/services/verseShareCard.js`
- `roraArch/services/recommendationV2Service.js`
- `roraArch/contracts/recommendationCandidateV2.js`
- `roraArch/models/verseHubModel.js`

**SQL:** `scripts/sql/MAIN_B5R3_2026-10-20_verse_join_accepted_event.sql` and its `.rollback.sql`.

**Tests:**
- new: `tests/mainBatch5R3JoinRequests.test.mjs`, `tests/mainBatch5R3ShareIdentity.test.mjs`, `tests/mainBatch5R3JoinAccepted.pgproof.mjs`;
- updated: `tests/inboxEventVocabulary.contract.mjs` (accept and silent-decline rule).

**Verse-lane files touched: none.** Read and reused, not edited: `verseArch/shared/firstGenerationAdmission.js`, `verseArch/shared/legacyVerseCatalog.js`, `verseArch/shared/verseOwnerSurface.js`, `verseArch/verseModel.js` (`fetchActiveMembership`, via the existing dynamic import).

## Verification

- **D11:** disposable PostgreSQL 17.6, 8/8 checks. [d11-pgproof.txt](evidence/r3-unit1/d11-pgproof.txt)
- **Target suites:** 9 files, 152/152 tests (vitest). [vitest-r3-unit1.txt](evidence/r3-unit1/vitest-r3-unit1.txt)
- **Push:** the node:test suites pass the same on the branch and on base: `pushContract` 17/17, `pushCurrentEligibility` 7/7, `pushNotificationsV2` 38/38. [push-contract.txt](evidence/r3-unit1/push-contract.txt), [node-test-push-r3-unit1.txt](evidence/r3-unit1/node-test-push-r3-unit1.txt)
- **Full backend vitest against base `353dd5bf`:** no new failing file or test. The branch has 2269/2275 passing against base's 2151/2157; the remaining failures are inherited. [vitest-full-vs-base-r3-unit1.txt](evidence/r3-unit1/vitest-full-vs-base-r3-unit1.txt)
- **Inbox vocabulary contract: 28/31 on this branch.** The 3 failures are frontend-registry parity: android must add `verse_join_accepted`, set the labels to Accept/Decline and mark `verse_join_declined` retired. **With that exact entry it is 31/31** (scratch copy; the frontend file was not edited). [inbox-vocabulary-contract.txt](evidence/r3-unit1/inbox-vocabulary-contract.txt), [with the entry](evidence/r3-unit1/inbox-vocabulary-contract-with-frontend-entry.txt), [the entry](evidence/r3-unit1/frontend-registry-entry.diff)
- **Node contracts:** `selfVerseIdentityLifecycleContract`, `verseLifecycleReadPaths` and `settingsContract` fail the same checks on base (inherited, not touched here).
- **Production reads** (read-only): [production-read-r3-unit1.md](evidence/r3-unit1/production-read-r3-unit1.md)

## Judgment calls (owner's answers decided everything else)

1. **A banned member's preview reads `locked`** ("This verse is locked"), and their request is refused with `VERSE_LOCKED`. A ban is the owner's moderation, so asking does not undo it.
2. **An accept that can no longer happen closes as a silent decline**, with the same cool-down and nothing sent. The cases are first generation, a block, a ban, and an account that is gone or hidden. Containment instead leaves the card for later.
3. **Rora's own Verses take their name and description from the registry** (`verse_metadata`): "Aesthetic Verse", plus their short built-in description. The client's richer built-in text also exists; android picks one source for every surface. The "no sparkles except the Aesthetic preview title" presentation is the client's.
4. **Catalog-only listings** (formerly unlisted, plus 139) keep the owner decision of 2026-10-17 (identification metadata only). Their description reads `withheld` for non-members, not "No description yet".
5. **No change to anyone's stored message setting.** 36 of 43 store "friends". Changing a stored setting or the unset default (privacy repair A01–A10) is outside the recorded answers. It is listed for the owner's decision, not done.

## Not done in this unit (server)

- The release proposal (`release-proposal-round3.md`), at assembly. The draft is [release-steps-draft-round3.md](release-steps-draft-round3.md).
- iOS reviews, when an ios-source arrives.
