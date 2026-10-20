# MAIN-B5 round 3, server unit 5: iMac review #502 of `b05d31b0` (R1 follow-up), D12

The review is #502: `docs/reports/main-batch5/ios/review-server-b05d31b0/report.md` at `d6e21d86` (sha256 `6c0ef893…7439`). R2 and the D11 nit are closed there. The fix is on top of `b05d31b0`.

**Finding (P1, U4):** a stale attempt, taken over after 2 minutes, could still commit the membership after the takeover failed and the requester cancelled. It then claimed success (a notice and a `200`), because:
- the identity write carried no attempt guard;
- `finishAcceptance` ignored a null completion.

## Fix

- **D12 `accept_verse_join_request_v1`** (new `SECURITY DEFINER` function, `service_role` only) makes the membership write atomic with the attempt. One transaction:
  1. locks the request row `FOR UPDATE`;
  2. checks it is `approved` / `in_progress` / `attempt = this attempt` and the caller owns the Verse;
  3. creates the membership through the live `ensure_self_verse_identity_v1`;
  4. marks the acceptance `done`.

  Otherwise it changes nothing: `superseded`, `missing` or `not_owner`. A raise (a ban) rolls the whole call back.
- **`inboxService` handles every outcome:**
  - **`accepted`:** the notice and a `200`, through `finishAcceptance`, which runs only with proof of this operation's completion.
  - **Any other outcome:** `409 join_request_superseded`, or `join_request_accept_in_progress` if another attempt holds the request now. No notice, no success. On `not_owner`, the hold is released.
  - **Raise or transport failure:** a guarded release and `503`.
  - **Reconcile path:** an in-progress acceptance whose requester is already a member finishes only if its own guarded `completeAcceptance` lands.
  - **A lost response** (D12 committed, the card still actionable) is finished status-first by the next Accept: the notice once, the card resolved.
- **Persona:** `roraArch/contracts/selfVerseJoinerProfile.js` builds the same persona `createSelfVerseIdentity` sends. A parity test covers aesthetic_club, channel_hub and reader. No Verse-lane edit.
- **Health:** `noteFirstJoin` is called on a new membership, as for other self-Verse joins (read-only reuse).

## Proof

| What | Result |
|---|---|
| The iMac's `takeover-case.mjs`, appended **verbatim** (sha256 `a367c244…4f37`) to `tests/mainBatch5R3JoinRequests.test.mjs` | **passes**. Takeover `503`; cancel `200`; the request `cancelled`, the card `dismissed`; the old attempt `409 join_request_superseded`; **0 memberships, 0 notices**. |
| New D12 boundary tests | **pass**: an old attempt after a newer one succeeded (1 membership, 1 notice, 1 audit); a lost response finished once; an ownership change mid-accept (`not_owner`, handed back to pending). |
| Join-request suite | 25/25. With the round-3, inbox and share suites: 121/121. [vitest-r3-unit5.txt](evidence/r3-unit5/vitest-r3-unit5.txt) |
| **D12 on disposable PostgreSQL 17.6**, with the live identity function verbatim | **9/9**: grants (only `service_role`); the runtime-identity call (`-1` gives `missing`); the happy path and its replay; **the review case**; a newer attempt first; **a real two-connection lock race** (the old attempt waits on the row lock, then sees the new attempt and commits nothing); a ban rolls back; an ownership change; non-approved statuses; rollback and re-apply. [d12-pgproof.txt](evidence/r3-unit5/d12-pgproof.txt) |
| Full backend vitest against base `353dd5bf` | No new failing file or test (2285/2291). [vitest-full-vs-base-r3-unit5.txt](evidence/r3-unit5/vitest-full-vs-base-r3-unit5.txt) |

## Release

- **Order:** D11, then D12, then the API (which needs D12), then the website.
- **Rollback:** the API first, then D12 (drop the function), then D11.
- **Hashes:** D12 `09213bbe…0b26`; its rollback `1c98b123…567c`.
- See [release-steps-draft-round3.md](release-steps-draft-round3.md).

**Verse-lane files touched: none.** `verseArch/health/healthSignalRecorder.js` (`noteFirstJoin`) and `verseArch/selfVerse/selfVerseIdentity.js` (the parity test) are imported read-only.
