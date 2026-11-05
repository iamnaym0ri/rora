# Release 2.2 second correction review — 4f170af9

Superseded verdict: coordinator #283 resolves the CI-only issue on this exact
source. See [the carry review](server-review-4f170af9-carry-283.md) for REVIEW-PASS.
The original evidence and historical decision below are preserved.

**CHANGES-REQUIRED solely on the explicit CI gate.** Both remaining product
corrections, R3/725 and R4/726, are independently accepted and move to
`fixed-unverified`. No further R3/R4 product change is requested. The exact
head has an additional failed CI job outside the coordinator's named exception.

Reviewed server-source #1657, `4f170af99548da92c9e8dbce3335fca5f9ac0375`,
ref `server/platform-sweep-22-r`, only against
`9c0e35bd546119a7121a71c249f406db1f63ac47` (verdict #1653).
Task `imac-review-server`, execution `imac-mvxbfhgt-gmwfn`, causation
`80fb2442-48b6-4c88-8a99-3902eb7fe141`. Start check read context, directives
and grouped inputs; this exact correction was not previously reviewed. Source
and Android's exact fold input were fetched from origin.

Evidence labels: **C** source/contracts, **I** isolated fixtures, **D** disposable
database. No physical-phone or live-production proof, or owner acceptance.

## Gate requiring a coordinator decision

The turn's explicit exception accepts **Legal Artifact Integrity** failing for
exactly three Android source mismatches and requires every other CI job green.
The final exact-head GitHub read shows:

| Job | Result |
| --- | --- |
| Legal Artifact Integrity, 124747045338 | Failure; accepted three-file exception |
| Frontend Lint And Build, 124747045584 | Failure; same three errors, outside the named exception |
| Whole backend Vitest, Security Node Suites, Embed Worker Proofs | Success |
| Backend Syntax, Admin Control Plane, Protected Data Codec | Success |
| History Secret Scan, Tracked Source Secret Guardrail | Success |
| Public Schema Exposure Gate | Skipped under its existing condition |

The frontend job fails in Vite's `coordinated-legal-release-check` build-start
hook before transforming any modules. Its three errors are exactly:

- `rora-frontend/src/axios.jsx`
- `rora-frontend/src/pages/legal/UpcomingPolicy.jsx`
- `rora-frontend/src/main/messages/lib/nativeAttachmentActions.js`

This is the same binding-fold cause, not a newly identified client defect.
The evidence does not establish that compilation after that guard succeeds.
Both branch runs on this head show the same frontend result. See `ci.json`,
`ci-frontend-excerpt.txt` and `ci-legal-excerpt.txt` in the evidence directory.
[Frontend job](https://github.com/iamnaym0ri/rora/actions/runs/41272185846/job/124747045584).

**Next action:** coordinator explicitly extends the server-only exception to
this duplicate frontend guard failure, or authorizes composition with the
three exact Android files. Server need not redo R3/R4 or remove any guard.
If only the gate decision changes, carry the source verdict by exact identity.
The eventual combined release still needs every required CI job green.
This is a normal changes-required handoff, not an owner-step blocker.

## R3 / PS-SEC-API-725 — accepted C/I

`verseService.js:10819` now obtains the real moderation-filtered row, validates
the single returned identity and projects that row, including the owner's
admission view. `getRoomOperationStatus` passes its already authorized row at
line 10908; `sendRoomOperationReplay` uses the same helper at line 10837.
Neither path fetches a raw row after checking a redacted result. Existing
membership, channel and persona authority stays in place.

The candidate's real-filter authority suite passes 10/10, covering
`removed_notice`, stripped content, `under_review_notice`, ordinary readable
content and in-send replay. The room retry suite passes 9/9. A withheld/empty
projection returns the minimal terminal 410 without message content.

The independent reviewer reproducer now returns an owner `removed_notice`
without the original harmless fixture text. It also preserves
`admission.state=checking` and `review.stage=automated`. Its empty-filter refusal
control still passes. Running the corrected assertion against prior 9c0e35bd
fails on the leaked text, establishing that the test detects the old defect.
The ordinary read's intentional owner-under-review view is retained.

## R4 / PS-FUNC-API-726 — accepted C/I/D

`sendReceiptLookup.js:239` returns `unknown`, reason `unproven_absence`, with
`exactReplayAllowed=false` when receipt, tombstone and held history are absent.
The old `not_received` enum is reserved, but no lookup branch emits it. All
current response paths withhold automatic replay permission. The Hub contract
is `.3`; the room contract is `.4`.

The independent rollout uses the real lookup function over disposable
PostgreSQL receipt and tombstone queries. It commits an action, simulates the
lost response, deletes it before migration 25, applies the exact candidate SQL,
then asks the API for status. Result: `unknown/unproven_absence`, no replay
permission, **zero recovery writes**. A genuinely never-sent action also stays
unknown. Repeating with the prior 9c0e35bd lookup returns `not_received/true`
and the contract-following recovery writes one message. No real account or
production row is involved.

Post-migration deletion still preserves a tombstone and refuses replay with
R4A04; its lock race, no-lock negative control, runtime-role read, purge and
rollback facets carry and pass in the candidate's expanded 9/9 database proof.
The focused Hub lookup suite passes 12/12. This is a recovery-permission proof,
not a claim that arbitrary new POSTs using historically unregistered keys can
be distinguished. A new server-issued key protocol is outside this correction.

Migration 25's change is **comment-only**, confirmed by comparing executable
SQL after comment removal. Its new full-file SHA is
`a36b728d96be841073c3364c5b169b1ea8f24178fd8d14e37edd42249ddc75ac`.
Rollback 25, migration 24 and rollback 24 are byte-identical to the accepted
source. Sensitivity, data-preserving rollback and prior disposable proofs carry.
Live application, catalog checks and D-066 runtime verification belong to the
later granted release; no migration was authored or applied to production here.

## Fold, scope and carried evidence

The exact diff is **12 files, 226 insertions / 62 deletions**. It contains the
two corrections, tests/contracts, comment-only SQL, report/proof and legal
binding refreshes. Client/native, admin portal/dist, worker, infra and dependency
lockfile trees are unchanged. No unrelated product change was found.

All five supplied artifact hashes match. Android request
`a9f0430167c925f5281dff0b3f86a16d86afc026` has 17/17 required hashes matching
both its actual Git blobs and these bindings. Exactly the three client files
above mismatch this server-only tree; their refreshed bindings equal Android's
bytes. The fourth refreshed binding is this delta's `verseService.js`.
Substituting only those three Android blobs yields **349/349 hash matches**.
That is a virtual source comparison, not an assembled build or CI pass.
`activationAllowed=false`; all three Vercel deploy guards remain false.

R1/723, R2/724 and R5/727 carry #1653 without re-review. Current-authority and
post-migration tombstone facets also carry. Previously accepted migration
22/23, rollback-063, prescreen, backup notice and worker-CI facets carry #1643.
No new finding ID. Findings 725/726 now join 723/724/727 as fixed-unverified;
the canonical register and installed/live closure remain with the next stages.

## Verification limits and preservation

Independent execution: candidate Vitest **31/31**, reviewer cases **3/3**;
prior-source negative controls fail the two corrected assertions and pass the
unchanged tombstone control. Exact migration 25 proof **9/9** plus the stronger
real-API rollout and old-source control described above.

Local tests use the documented cached dependencies: Vitest 4.1.11 versus
candidate 4.1.12, zod 4.3.6 versus 4.6.7; Supabase JS 2.91.1 and pg 8.17.2
match. No exact-lock local installation claim. Docker is unavailable; the
startup-only adapter uses loopback PostgreSQL 18.4, with exact SQL and fixture
assertions. All three clusters stopped and removed. Exact-head CI results are
separate evidence; no CI trigger or rerun was requested.

No backend/shared/native product edits, build, install, phone interaction,
production access/write, environment change, social action, user email,
store upload or legal activation. Five inherited untracked entries preserved.
PS-3.01, PS-3.11 and PS-3.26 remain in_progress. MAIN UI TOUCHED: none.
Skills used: none; GitHub connector used read-only. Separate phone preservation
and 722 follow-up instructions remain in context.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-4f170af9.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-4f170af9/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
