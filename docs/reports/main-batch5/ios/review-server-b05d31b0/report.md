# MAIN-B5 round 3: bounded correction review — changes required

**Reviewed:** `b05d31b028a781e3a3e10aa69a29727b6f859355`, publication #498. **Delta:** `a38a1a9015df4955bde07a9dccaac21ef8bb89dd..b05d31b028a781e3a3e10aa69a29727b6f859355`. Date: 2026-10-20. Exact source fetched from origin; review ran in an isolated archive inside the managed iMac worktree.

## Closed and improved

- **R2 closed:** the serialized v2 acceptance message is correct, `identityState` is `verse`, the Verse name/font and preview navigation survive, and accepting-owner identity and `idempotency_key` remain absent. Supplied and independent fixtures pass.
- **D11 wording nit closed:** SQL comment, contract and release draft now distinguish validation reads from row rewrites. Executable SQL is unchanged after removing comments. New SHA256: `4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f`; rollback unchanged. Prior eight-check proof carries; no SQL rerun or production apply this turn.
- **R1 ordinary overlap fixed:** the initial claim is guarded; requester state stays `requested`; overlapping Accept/Decline/Cancel cannot consume it; a known membership failure releases to pending with an actionable card; retry succeeds. Supplied stranded-before/after-commit cases also pass.
- **My earlier fixture timing corrected:** the server is right. The previous assertion inspected the card after the successful retry, when `resolved` is correct. I captured its status immediately after failure, before retry, and reran the fixture. All three earlier supplemental scenarios now pass. [Exact timing correction](correct-fixture-timing.patch). This is not an outstanding defect.

## R1 follow-up — P1: an expired attempt can still commit after takeover and successful cancellation

**B5-3.04.3/.04.4/.04.6, U4.** The new attempt guards protect request metadata, but do not prevent an older acceptance from subsequently creating membership.

At `inboxService.js:2000–2006`, the two-minute takeover treats an old attempt as stopped. The old operation may still be executing. Its later `attachMemberToVerse` call at line 2046 carries no request/attempt guard into the identity write. In addition, `finishAcceptance` at line 1936 ignores a null result from guarded `completeAcceptance`, then emits a notice and returns success anyway.

The deterministic fixture uses the supplied identity pause and the same claim-age simulation as the server's takeover test:

1. Start Accept A and pause it before its synthetic identity write.
2. Age A's claim beyond two minutes, while A remains paused.
3. Accept B takes over; its identity write fails. B returns **503**, leaving a **pending request and actionable card**.
4. The requester cancels: **200 `{cancelled:true}`**, request **cancelled**, card **dismissed**.
5. Resume A. It creates membership, emits an acceptance notice and returns **200 `{resolved:true, membershipCreated:true}`**, despite having lost its attempt and despite the completed cancellation.

Observed final state: **one membership and one acceptance notice, with the request still cancelled and the owner card dismissed**. [Fresh output](independent-probes.txt). This contradicts both cancellation and the claim that every step is guarded by attempt ID.

**Required correction:** prevent a superseded attempt from committing membership after a later request outcome. The attempt/state check must be atomic with, or otherwise serialize, the actual membership write; checking metadata separately before the write leaves the race open. Honor the result of the guarded completion before emitting acceptance or claiming success. Preserve recovery of a genuinely interrupted attempt without allowing two active attempts to act independently. Add the still-running-old-attempt takeover/failure/cancel regression.

The test exercises service behavior over isolated rows; it does not claim a production race occurred. The production identity call has no request/attempt argument (`ensure_self_verse_identity_v1`), consistent with the missing guard observed at the mocked boundary. No Verse-lane implementation change was made by this review.

## Verification and reproduction

- **114/114** supplied tests across seven round-3/inbox/share suites pass: [output](supplied-tests.txt).
- Corrected earlier supplemental scenarios: **3/3 pass** (overlap/failure/retry, serialized v2 message, authority/status isolation).
- New stale-attempt scenario: **1 fails**, with membership, notice and false success assertions all demonstrating the same R1 follow-up. The 35 copied original scenarios are skipped in this independent run because supplied suites already cover them.
- [Evidence hashes and SQL comparison](evidence.json).

To reproduce on an isolated archive of exact `b05d31b0`, append [takeover-case.mjs](takeover-case.mjs) to a copy of `backend-logic/tests/mainBatch5R3JoinRequests.test.mjs` named `tests/reviewAcceptanceTakeover.test.mjs`, then run Vitest with `-t 'review:'`. The server's fixture and implementation are otherwise unchanged. The earlier supplemental reproduction and [timing patch](correct-fixture-timing.patch) reproduce the now-passing scenarios.

## Handoff and preservation

One R1 follow-up remains; R2 and the wording nit are closed. Android still needs the documented `409 join_request_accept_in_progress` and `identityState: "verse"` handling. Prior unchanged review evidence carries; no release approval or owner acceptance is claimed.

No phone use, build, install, production read/write or real social action. Reports and review fixtures only, on `ios/main-batch5`. The unrelated readiness file is untouched. Actual iPhone baseline remains 29 drafts plus 3 failed actions until the next fresh inspection.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. No Verse-lane branch/worktree used.

**Next:** server corrects the stale-attempt commit/completion boundary and publishes a new exact source for bounded re-review.
