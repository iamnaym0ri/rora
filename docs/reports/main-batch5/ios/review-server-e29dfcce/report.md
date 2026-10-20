# MAIN-B5 round 3: bounded server re-review — PASS

Reviewed **`e29dfcce233c89ed31181e0d9df4b41f62de1e0b`**, fetched from `origin/server/main-batch5`, against **`b05d31b028a781e3a3e10aa69a29727b6f859355`**. Scope is #502's remaining R1 acceptance race and the D12 correction. R2, D11 wording, and unchanged earlier review evidence carry forward. No remaining blocking finding in this delta; **R1 is closed**.

## Why R1 closes

`backend-logic/scripts/sql/MAIN_B5R3_2026-10-20_accept_verse_join_request.sql` locks the request row before checking `approved`, `in_progress`, and the exact attempt. A cancelled, released, finished, missing or superseded request cannot reach the membership write. Ownership is checked inside the function. Membership creation through the existing identity function and setting acceptance to `done` share the same transaction and request lock. A raised error rolls back the call; the identity function retains its membership lock, coordinate advisory lock and ban refusal.

The previous failure reproduced through the real service fixture, unchanged from [the independent testcase](../review-server-b05d31b0/takeover-case.mjs), now gives:

| Observation | Result |
|---|---|
| New attempt fails | 503; request pending, owner card actionable |
| Requester cancels | 200; request cancelled, card dismissed |
| Old attempt resumes | 409 `join_request_superseded` |
| Final memberships / acceptance notices | **0 / 0** |

`inboxService.js:2072` uses the guarded RPC. Its normal completion path runs only for `accepted`; other outcomes cannot emit a notice or claim completion. The existing-membership reconciliation now honors the guarded completion result (`:2022`). Release filters on status, in-progress state and attempt (`verseJoinRequestModel.js:214`), so an RPC transport failure cannot reset a committed `done` state or a newer attempt. The next Accept recovers the committed state, emits the idempotent notice and resolves the card (`inboxService.js:1911`). A newer successful attempt leaves one membership and one notice when the old attempt resumes.

No residual production-reproducible instance of the reviewed R1 race was identified. This is a source and isolated-database review, not production deployment verification.

## Independent verification

- **121/121 tests in seven focused suites**, including all 25 join-request cases, the verbatim takeover regression, lost-response reconciliation, ownership change, and persona parity. [Output](supplied-tests.txt).
- **9/9 D12 SQL checks on disposable PostgreSQL 18.4**, independently rerun on this iMac. The server's supplied 17.6 result remains separate. The SQL and assertion body are unchanged; only the Docker helper import and awaited cleanup were adapted to the local disposable transport. [Output](d12-pgproof.txt), [adapter](reviewEmbeddedPostgres.mjs).
- The SQL race uses separate connections: the old call is observed waiting on a database row lock before the takeover commits; it then reads the changed attempt and writes nothing. This is not a mocked lock.
- SECURITY DEFINER and pinned `public, pg_temp` search path verified; `anon` and `authenticated` execution denied; `service_role` execution succeeds. Missing-request runtime calls write nothing. Banned membership, non-approved statuses, replay, rollback preserving memberships, and re-application pass.
- Backend delta passes `git diff --check`. The full source delta reports only a harmless trailing blank line in the server's captured test log (`vitest-r3-unit5.txt:148`); no correction required for this review.

## Release and limits

D12 and rollback hashes match the publication:

- D12: `09213bbe0c57e5037cccfcdcd17f6855e9bfa7262cbc63fac856da921b740b26`.
- Rollback: `1c98b123aba96a4dd5bca1c140d180ec4413313f09312d3e7014e9f88e08567c`.
- D11 remains `4d1aecd2599c3f17899e42310d47cb108b988584781f6b799ee6b16a9ea02e9f`.

The contracts and release draft correctly list high sensitivity, E3/B1 pre-approval, **D11 → D12 → API → website**, and **API rollback before dropping D12**. D12 rollback removes only the function and preserves memberships. No table is created; the additional runtime-identity call is proved locally and remains an explicit production verification step under the release grant.

No backend implementation, phone, production, build or install action was taken. Only review reports and the iMac index changed; the existing untracked readiness document was preserved. Assembly, client integration/review, production application and final phone delivery remain separate gates.

VERSE-LANE FILES TOUCHED: none.

VERSE-LANE CONTACT: none. Candidate imports existing identity/health helpers read-only; no Verse-lane branch or worktree used.
