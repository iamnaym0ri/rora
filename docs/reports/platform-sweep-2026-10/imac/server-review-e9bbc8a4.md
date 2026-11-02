# Server review — release 2.2.2 Reader corrections

Verdict: **CHANGES-REQUIRED** on `e9bbc8a4b23324b2e99797e73ae0e9a48dee99f0`.
Only `79172fd4..e9bbc8a4` reviewed, input #1718; execution
`imac-mvyk0es9-fukav`. The start check found #1715 completed and this correction
unreviewed. The exact source was fetched from `origin/server/platform-sweep-22`.
Seven supplied artifact hashes match. All #1705/#1711/#1715 accepted facets carry.

## R1 / PS-FUNC-API-729 — partially fixed; one release bypass remains (P1)

The normal create is corrected. Harmless text plus a pending staged Reader file
now writes `moderationGate.hold=true`, and the insert trigger records the parent's
hold. The real read filter returns **zero rows to a non-author**, while the author
gets the work for normal posted rendering (#286). The clean-file control returns
one full row. Running the same adapted reproducer against `79172fd4` still fails
(pending work returned in full); its clean control passes.

The new migration couples the parent to file verdicts, but only at post writes
and file-admission changes. It does not guard an ordinary reviewed-post Clear.
The existing `decide_reviewed_post_v1` takes its no-post-admission branch and sets
the parent visible without consulting its claimed Resource admissions. The
existing media release guard checks only admissions for the **post** itself.

**Concrete disposable reproduction:** create a work held for a file whose
admission is `checking`; obtain the current review-version hash; call the real
reviewed-post RPC as `service_role`, using a valid synthetic moderator and session.
Observed: parent **visible**, file **checking**, normal audit record written.
Expected: the whole parent stays hidden from non-authors until every claimed
file clears. The separate all-files-released control permits Clear and passes.
The real read-filter's visible-state control confirms this state reads in full.
Unchecked file bytes are still denied; this is the parent-work visibility defect.

Relevant source at the reviewed commit:
- `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql:293`
  installs only the post-write and Resource-admission triggers.
- `backend-logic/scripts/sql/MEDIA_SAFETY_2026-10-06_09_human_decisions.sql:281`
  performs the reviewed Clear without a Resource check.
- `backend-logic/moderationArch/privilege/privilegeRouter.js:1032` routes ordinary
  post Clear through that RPC.
- `docs/reports/platform-sweep-2026-10/server/release-2-2-2-source.md:345`
  explicitly records the bypass as a limitation. It conflicts with #286 and this
  turn's requirement that every file clear before others see the work.

**Required correction:** enforce the claimed-file condition at every parent
release/restore path, including reviewed Clear. A parent decision must not silently
approve an undecided attachment. Retain ordinary moderation authority once files
have actually cleared; serialize the check with verdict changes. Prove pending
and human-review files cannot be bypassed, all-clear succeeds, and refusal still
removes the work. Carry the accepted normal-create and verdict-race checks.
No owner permission is needed for this server-owned correction.

## R2 / PS-FUNC-DB-730 — fixed-unverified on source

Accepted migration 27 .2 rollback: it runs **before the API rollback**, takes table
locks first, closes new staging, and moves never-consumed picks outside every
positive Verse while retaining their original Verse in `metadata.stageFence`.
Status, storage keys, admission state and recovery inventory are preserved;
zero new byte-removal queue entries are produced. Consumed files stay in place.
Re-applying 27 restores the fenced picks, and a restored pick publishes normally.
The existing schema has no Verse foreign key on `verse_resources.verse_id`.
Verse-scoped reads and the public byte-authority Verse join cannot reach the
negative Verse, while the closing trigger rejects new stages and moves back.
Lifecycle-hidden accounts stay with the existing deletion pipeline.

The real rollback, re-apply, closed-stage and in-flight-write lock checks all pass
on disposable PostgreSQL 18.4. They preserve the original reviewer's no-erasure
assertion. This is a source/disposable proof; no production migration was applied.
Use the new forward/rollback hashes in `evidence/server-review-e9bbc8a4/artifacts.txt`;
§9.3 of the server report supersedes its historical §8.3. Apply/catalog/runtime
verification remains part of the owner's release grant. No new table is created.

## Evidence and limits

| Proof | Result |
|---|---|
| I: Resource service, publication handlers, real parent read filter | 107/107 (24 + 79 + 4) |
| I: prior reviewer reproducer, one state-materialization mock correction | pending hidden + clean visible: 2/2; old-source negative: 1 failed, clean control passed |
| D: exact candidate migration 27 .2 + rollback | 28/28, real hold and release-guard logic, runtime `service_role` writes, negative control first |
| D: extended proof with real reviewed-post Clear RPC | 29 passed, 1 expected-behavior assertion failed: pending file's parent became visible; all-clear control passed |
| C: exact virtual server + android `57bb2008` bindings | 351/351; only `verseService.js` and `verseResourceService.js` bindings changed; activationAllowed=false |
| CI: exact head, Backend Vitest | 3900/3900, 270 files; security Node suites and worker proofs passed |
| CI: baseline and secret jobs | all executed non-exempt jobs passed; public-schema jobs skipped |

The only server-only CI failures are the accepted Android fold: Legal Artifact
Integrity (`verseNav.jsx`, missing `composerStages.js` and `useComposerStages.js`)
and frontend intent-freeze `POST_CREATED`. Frontend stops before Vite, so there
is **no Vite pass claim**. Combined assembly must pass every required job. The
Android #1717 binding fold is a later separate source, outside this delta.
See `ci.json` and selected log lines for run/job identities.

Local tests reuse the cached dependencies (Vitest 4.1.11; exact-lock CI is separate).
Local SQL uses PostgreSQL 18.4 instead of the server's Docker PostgreSQL 17. Tables
are narrow fixtures; the publication hold, release guard and reviewed Clear RPC
are actual source definitions. Synthetic account/session and benign child-safety
guards are fixture-only. No provider, production or real account is contacted.
The original reviewer test's empty state map could not model the insert trigger;
the one-line adaptation is recorded and its negative control still catches 729.
The SQL extension and exact commands are saved beside this report.

## Handoff and states

- 729 stays **open**, narrowed to the parent-release bypass; normal create and
  verdict coupling accepted.
- 730 moves **fixed-unverified**; production verification remains separate.
- 728 and prior accepted facets carry. 066/912, PS-3.11 and PS-3.26 remain in progress.
- Next: server supplies one narrow correction source, with release-path boundary
  tests; Android continues its already assigned incorporation and binding fold.

No product edits, build, install, phone action, migration apply, production read,
production write, email, environment change or deploy occurred. All five inherited
untracked entries are preserved. Skills used: none; GitHub connector read-only.
MAIN UI TOUCHED: none.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-e9bbc8a4.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e9bbc8a4/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
