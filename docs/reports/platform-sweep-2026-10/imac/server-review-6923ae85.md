# Server review — Reader work-file release guard

Verdict: **REVIEW-PASS** on `6923ae857630da4f0073e7715f15b0be84d41b07`,
`server/platform-sweep-22`. Input #1728, execution `imac-mvykxj0u-dsojt`.
Only `3a0ffaad2f5df0b82ad53ea7aca84083d0c91b9d..6923ae85` was reviewed.
The start check found #1725 complete and this correction unreviewed. The exact
commit was fetched from origin; all six supplied artifact hashes match.

## PS-FUNC-API-729 — fixed on source; production verification outstanding

The remaining reviewed-post release bypass is closed. Migration 27 adds
`reader_work_file_release_guard`, a BEFORE UPDATE trigger on
`moderation_subject_state`. A transition to `visible` with a decision other than
`pending_review` consults every claimed work file still referenced by the post.
Missing or uncleared files refuse the transition with `RMS01` /
`reader_work_file_release_required`. The reviewed-post service maps this to a
typed 409 and tells the moderator to decide the file first. The generic state
writer retains its existing typed 409 mapping.

The new functions pin `search_path` and revoke API-role and PUBLIC EXECUTE.
The guard runs with the state-row update lock and takes no additional row lock;
the existing file-verdict path takes that same state row before deciding the
parent. A concurrent verdict/Clear test passes. The accepted stage consumption,
author projection, normal-create hold, verdict propagation and refusal facets
carry from #1723/#1725. No read authority or moderator permission is relaxed.

**Independent reproduction:** the original reviewer scenario now returns
`RMS01`; the parent stays `soft_hidden`, its file stays `checking`, and the
refused decision writes no audit record. On the prior `3a0ffaad` migration, the
same scenario returns success, makes the parent `visible` with its file still
`checking`, and writes one audit record. This is the original defect caught by
the control, not an infrastructure error.

Additional reviewer cases use the actual `decide_reviewed_post_v1` and
`post_review_version_v1` definitions with valid synthetic moderator/session
fixtures, invoked as `service_role`:

- Restore and appeal Overturn refuse both `checking` and `awaiting_review`
  files without changing the parent, appeal or audit. Each succeeds after
  clearance, with one audit entry and the appropriate appeal transition.
- A normal held post with no staged file still clears and writes its audit.
- One cleared file cannot permit Clear while another referenced file waits.
- The candidate's refusal test still removes a work when a file is refused;
  a direct restore remains denied. Ordinary state writes remain usable.

Relevant source: migration 27 lines 308–369; reviewedPostService.js lines 17–30;
readerWorkFileStages.pgproof.mjs lines 479–541. The source diff is 11 files:
one service, forward/rollback SQL, two tests, contract documentation, source
report and evidence. No client, native, dependency, legal binding or workflow
file changed. Contract `.2` wire fields are unchanged; its documentation and
migration digests changed only.

## Rollback and release conditions

PS-FUNC-DB-730 remains **fixed-unverified**. The rollback preserves picks and
now retains the release guard as well as the staging-closed guard. The exact
rollback refuses a premature parent release; reapplication restores staging
and recreates the release guard. No bytes or rows are erased by this delta.

Migration 27 is sensitive: it adds moderation write-path enforcement on an
existing table. Apply only with the owner's release grant. The table-lock set
now also includes `moderation_subject_state`, alongside posts, Resources and
admissions, with the existing five-second lock timeout. The release proposal
correctly adds the new trigger/functions to the catalog checks. It creates no
table; runtime service-role writes were exercised in the disposable proof.

- Forward SHA256: `73112ee452d45d2104e2301d12e4e839999155d5b2c91df67226a7d8496ecb21`.
- Rollback SHA256: `ebfd23aea116d6327e2149a535e05f08e5925913bc23b3a5b743db21e0632023`.
- Order remains: migration 27 rollback **before** API rollback, then migration
  26 rollback. Catalog/runtime verification against the deployed database is
  a release obligation, not claimed here.

The guard covers UPDATE transitions, not arbitrary privileged deletion of the
state row. That disclosed limit is unchanged and not a release bypass in the
reviewed application paths. The source contract's older sensitivity sentence
names the pre-existing two triggers; the migration and current release proposal
give the complete three-trigger scope and lock set. No additional product fix
is requested for that documentation shorthand.

## Verification

| Evidence | Result |
|---|---|
| D: exact candidate migration, rollback, runtime writes, races and catalog | 32/32 |
| D: candidate plus independent reviewer RPC controls | 36/36 |
| D: same extended proof, previous forward/rollback SQL | 27 pass / 9 expected failures; original release bypass reproduced; ordinary-post control passes |
| I: readerWorkFileStage tests, including both 409 mappings | 26/26 |
| C: supplied artifacts | 6/6 SHA256 matches |
| C: binding scope | no bound file changed; 352 bindings and `activationAllowed=false` unchanged |

Exact-head CI: Backend Vitest **3902/3902**, 270 files; security Node suites
(including the actual migration 27 proof on PostgreSQL 17), embed-worker proofs,
syntax, portal contracts/build, protected-data and both secret scans passed.
Every executed non-exempt job passed. CI results are recorded in `evidence/server-review-6923ae85/ci.json` and selected
log lines. The accepted server-only failures remain Legal Artifact Integrity
(`verseNav.jsx` mismatch and three missing Android staging modules), and
Frontend Lint And Build's `POST_CREATED` intent-freeze mismatch. Frontend stops
before Vite; there is no Vite success claim. Public-schema jobs are skipped.
The combined assembly must pass all required jobs, including the legal guard.

Local fixtures use the existing cached dependencies, not a new dependency
install; exact-lock CI is separate. Local disposable PostgreSQL is 18.4;
server and CI use PostgreSQL 17. Tables are narrow fixtures; publication hold,
media release guard and moderator RPC logic are sourced from the candidate.
Child-safety guards are benign fixture doubles. No production/provider or
real-account call occurred. The disposable processes stop and their data
directories are removed in `finally`. No P2 physical or O live proof is claimed.

## Handoff

729 moves from **open** to **fixed-unverified**; source independently reviewed.
730 and accepted #1705/#1711/#1715/#1723/#1725 facets carry. PS-3.11 and PS-3.26
remain in progress: the Android #1727 binding-only fold, cumulative client
review, combined assembly and 2.2.2 physical/live proof are separate steps.
No new blocker was found in this delta. No owner acceptance is claimed.

No product edits, build, install, phone action, production migration, production
read/write, environment change, deploy or email occurred. Five inherited
untracked entries are preserved. Skills used: none; GitHub connector read-only.
MAIN UI TOUCHED: none.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-6923ae85.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-6923ae85/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/findings.json
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
