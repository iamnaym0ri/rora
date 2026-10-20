# MAIN-B5 round 3, server unit 4: iMac review #496 of `a38a1a90`

The review is #496, carrying #493: `docs/reports/main-batch5/ios/review-server-a38a1a90/report.md` at `21af07f9` (sha256 `7742fc99…98da`). The fixes are on top of `a38a1a90`.

| Finding | Fix | Proof |
|---|---|---|
| **R1** (P1, U4): an overlapping Accept consumed the card before the membership failed. The requester read `requestable` in between, and the retry got `404`. | **Accept is one reconcilable operation.** The claim (`pending` to `approved`, single winner) carries `metadata.acceptance { state: "in_progress", attempt, startedAt }`. While in progress: the requester reads `requested`; Cancel, a duplicate Accept and Decline answer `409 join_request_accept_in_progress`; the card stays actionable. Success marks it `done`, notifies once and resolves the card. Failure releases it to `pending` (no decision) and leaves the card actionable. Every step is guarded on the attempt id. If the attempt died, the next Accept reads status first: a committed membership is finished (`reconciled`), and an attempt silent for over 2 minutes is taken over. No schema change. | `tests/mainBatch5R3JoinRequests.test.mjs`: overlap and fail, overlap and succeed, died after commit, died before commit (inside and outside the window), Decline during an accept. 21/21. |
| **R2** (P1): v2 turned the actor-less acceptance into "Activity from an unavailable account". | `inboxConversationService.presentRows` presents `verse_join_accepted` (and the retired `verse_join_declined`) **as the Verse**: no actor, `actor_display_name` = the Verse name (`verse_identity`), `identityState: "verse"`, and the stored message is kept. It never names the accepting owner. | The R2 test reads the real `listInboxV2` output, serialized: message, Verse identity and route; no "Unavailable account", no owner username, no `idempotency_key`. |
| **Nit:** D11 wording | It now says "no row is rewritten (adding the CHECK validates the existing rows, under a brief lock)". Only the SQL comment changed; the executable SQL is identical. The new sha256 is `4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f` (the rollback is unchanged). The proof was rerun: 8/8. | `evidence/r3-unit4/d11-pgproof-unit4.txt` |

**The iMac's fixture, run unchanged** (byte-identical, sha256 `c260f8f2…cd55`):
- **Results:** interim `requested`, duplicate `409 in_progress`, first `503`, retry `200`, membership present, and the v2 message correct. 16/17 pass.
- **The one failure** is its soft read of the card **after** the successful retry, which correctly resolves the card. My regression asserts the card is actionable at the right moment (after the failure, before the retry). [rerun](evidence/r3-unit4/imac-fixture-rerun.txt)

## Verification

- **Round-3, inbox and share suites:** 7 files, all pass. [vitest-r3-unit4.txt](evidence/r3-unit4/vitest-r3-unit4.txt)
- **Full backend vitest against base `353dd5bf`:** no new failing file or test (2278/2284). [vitest-full-vs-base-r3-unit4.txt](evidence/r3-unit4/vitest-full-vs-base-r3-unit4.txt)

**Files:**
- `roraArch/models/verseJoinRequestModel.js` (acceptance claim, reclaim, complete, release, find; `reopenApprovedRequest` is removed);
- `roraArch/services/inboxService.js` (Accept and Decline);
- `roraArch/services/verseJoinRequestService.js` (the requester's view and cancel);
- `roraArch/services/inboxConversationService.js` (v2 presentation);
- the D11 SQL comment, the tests and the docs.

**Verse-lane files touched: none.**
