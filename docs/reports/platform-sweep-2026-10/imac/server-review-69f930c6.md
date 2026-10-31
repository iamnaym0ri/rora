# PLATFORM-SWEEP — server correction review 69f930c6

**Verdict: changes-required on `69f930c6dbd4e17fa1584e84ae5b573baffac4ca`.**
Reviewed only the 35-path delta from `cd266dfedfc864e368fde259eb49c10801b396d8`
for #1387. Input #1390, message `ddf3507f-9905-43b5-8f55-03c2491ccbe4`;
execution `imac-mvvjhgd2-y7fzq`. Accepted facets from #1377/#1379/#1387 and
the last full pass #1311/eeb15315 carry. No peer source merged.

R1, R2 wording and R4 are accepted on source. R3 now persists discovered work
and prevents the original false completion, but its new read boundaries still
need one correction, described below. **PS-AGE-API-904: reviewed source facets
fixed-unverified. PS-SAFE-API-012: partially fixed; the canonical P0 stays open.**
No new canonical finding or owner decision is needed. The server's first
revision-3 fix turn can address the remaining R3 delta; revision 2 has no
address-review cycles left. #238 remains P3/nonblocking, unchanged.

## Accepted corrections

- **R1 / 904 — C, D, I.** Migration 13 now fences a null-expectation first
  settings save: if the parent created the document after the teen's read,
  the real save function refuses `40001`. A genuine first save still inserts;
  re-reading preserves the parent's values. The candidate proof runs the
  catalog-derived settings guard/save functions under the runtime role.
  The rollback restores the original save-function MD5
  `f4f6a57fe07e9f20b8e0bfd521b455f0` and preserves its grants. The push preference
  writer now uses the compare-and-set updater instead of a blind whole-document
  upsert; the contract checks all `*Arch` directories. No remaining R1 defect
  identified in this delta.
- **R2 / 904 — C, D.** Contract `parent-link-2026-10-30.5` corrects the
  operation, controls, data-erasure and change-note wording: mutation and
  receipt are atomic, while HTTP 503 or a lost answer is uncertain. The actual
  post-commit response-read failure produces 503; status returns the committed
  200 result; same-key/same-payload recovery makes no second change. The earlier
  atomic erasure correction stays accepted. Android must consume `changedIn5`.
- **R4 / 904 — C, I, D.** A successful supervision read is fresh for 60 seconds.
  A stale negative set refuses a potentially supervised account with 503; a
  missing-table result no longer erases established limits. Known reached
  limits, retry/recovery, adults, exits, end and day boundaries pass. These are
  the two exact #1387 schedules plus the candidate's adjacent cases. No remaining
  R4 defect identified within this review's stale/missing-cache scope.
- **R3 / 012 — C, I, D, partial acceptance.** Hashes and named/copy/manual work
  are persisted before removal. Changed or cleared seeds, replacement named
  subjects, failed outcomes, interrupted recording and 201-copy continuation
  retain obligations. SQL recomputes outstanding counts; a caller's zero claim
  cannot erase previously discovered work. Settlements, withdrawals with a
  reason, append-only records, runtime reads and rollback refusal pass. The
  independent real-profile-lookup regression checks now remove post 20 before
  completion in both old schedules.

## Remaining R3 correction — read all durable obligations or fail closed

**PS-SAFE-API-012; blocking continuation/correctness defect under the existing
R3 requirement.** Criterion: batch TAKE IT DOWN acceptance pinned **28 Oct 2026**,
durable continuation and truthful completion; **ASVS 5.0.0 Level 2** recovery and
error handling. These are source/fixture/disposable-DB findings, not observations
of live data or production volume.

Two newly added reads truncate durable data without exposing incompleteness:

1. `backend-logic/roraArch/services/takedownRequestService.js:173` reads only
   rows 0–4999 of **all** work, then filters for outstanding items and calculates
   totals from that prefix (`:177–182`). Settled rows therefore consume the
   entire read budget. In a 5,001-row fixture, the first 5,000 are settled and
   the last is an outstanding manual item. The real service answers
   `counts={total:5000,outstanding:0,attested:5000}, outstanding=[]`.
   The portal's hand-removal ticks and withdrawal control derive from this
   list (`TakedownRequestsScreen.jsx:93`, `:177`, `:185`), so the pending item has
   no completion control. The database correctly keeps the notice open, but
   the supplied portal continuation path cannot settle that item. This is not
   the intentional 500-item display limit: filtering before pagination and
   truthful totals would let the next outstanding page advance.
2. `takedownRequestService.js:190` reads only hashes 0–9999, without ordering,
   pagination or a truncation signal. The schema/planning function permits
   more hashes and later decisions may add them. With 10,001 persisted hashes,
   a cleared named profile and a still-live post whose hash is the omitted one,
   the actual loader/finder returns no copies and `scanLimited=false`.
   Removal orchestration returns `complete=true` with no removal of that post.
   A control using the complete hash set finds post 20. Passing that actual
   finder record to migration 06 in disposable PostgreSQL closes the notice
   as `removed`, even though all 10,001 hashes remain stored. This differs from
   the accepted protection for previously *discovered work*: the omitted seed
   prevents discovery of a matching copy on the later scan.

The fixtures deliberately exceed the code's explicit bounds. They do **not**
assume a particular production PostgREST row cap. A lower API cap can truncate
these reads earlier; its live value was not measured by this role. No claim is
made that a current production notice has these volumes.

**Required together:** query outstanding work directly with deterministic
pagination/continuation and compute truthful totals; page every stored hash
with deterministic ordering and bounded query chunks, or explicitly propagate
incompleteness and prevent closure at an enforced limit. Do not silently treat
a partial hash list as a complete scan. Preserve the accepted plan-before-remove
and SQL settlement protections. Test both explicit limits and an API cap smaller
than the requested range, advancing to later pages after earlier work settles.
No public phone contract change is implied; refresh a bound file only if changed.

Evidence:

- `evidence/server-review-69f930c6/reviewerDurableReads.test.mjs`:
  **2 passing REPRO assertions**, real service/finder/orchestrator, synthetic
  table/query seam, no media bytes or external network.
- `reviewer-copy-run.json`: exact record from the capped-hash reproduction.
- `reviewerTakedownReadBoundary.pgproof.mjs` and
  `reviewer-takedown-read-sql.txt`: candidate 12 checks plus **1 passing SQL
  closure reproduction**, using that record and the actual migration function
  as service_role. Passing REPRO asserts the remaining defect.

## Verification and limits

| Evidence | Result |
| --- | --- |
| I candidate focused Vitest | 47/47, four files: time limits, parent routes, copy removal, takedown routes |
| D candidate parent controls | 30/30; includes first save, post-commit 503/status recovery and rollback restoration |
| D candidate takedown SQL | 12/12; durable work, settlement, runtime-role reads/grants and rollback |
| I settings writer contract | 7/7 |
| I push registration | 49/49 with a test-process lifetime adapter; see qualification below |
| I original copy schedules, adapted to plan API | 3/3 regression assertions; actual profile object lookup |
| I/D remaining R3 boundary reproductions | 2 fixture assertions plus 1 SQL assertion reproduce the defect |
| C integrity | Four input artifact hashes match; 2,640 extracted candidate blobs checked against Git |
| C legal composition | 349/349 bindings with Android be9a22ce; its eight-file request matches; activationAllowed=false |

The SQL engine is **PostgreSQL 18.4** with the existing local startup adapter
and candidate `pgRestSubset`; it is not production, live PostgREST, or the
author's Docker PostgreSQL 17. All disposable clusters stopped. The copy
reproductions use synthetic work and moderation outcomes, never real content.
The two old copy schedules retain the server's reviewed interface adaptation;
their assertions were changed to require actual removal before completion.

Push test invocation corrections are retained: the initial harness omitted
fixture environment names, the next used the wrong working directory, and the
correct standalone invocation passed 48 with one unchanged unreferenced-timer
test cancelled when Node's event loop drained. Keeping the test process alive
with an import containing a fixed timer lets all 49 pass; no product/test
assertion was edited. Cached dependencies only; no installation or dependency
certification. Author whole-suite 3550/3550, node 66/66 and unchanged parent-link
18/18 evidence carry, not rerun here.

Both migration amendments remain **sensitive and unapplied to production**.
Full migration/rollback SHA-256 values are in `integrity.json`. 06 adds durable
hash/work tables with function-only writes; 13 replaces the existing settings
save branch. Before a granted release, re-read the prerequisites and function
definitions, then perform live catalog/grant/RLS and D-066 runtime checks.
No migration was authored by this review or applied outside disposable DBs.
Portal dist rebuild remains grant work. The server-only OAuth copy test
mismatch and final ordinary client build remain assembly/client prerequisites.

**MAIN UI TOUCHED: none. Skills used: none. P2 physical / O owner: none.**
No phone, build, install, production read/write, deploy, environment, store,
social action or new owner acceptance. Five inherited untracked entries and
all three false Vercel deployment guards preserved. Own findings register and
social ledger unchanged. No stage or seal completion claim.

Next: server's first r3 fix turn addresses the single remaining R3 read-boundary
group and publishes one source. Carry R1/R2/R4 and all other accepted facets.
Android then incorporates the corrected consumable source once, resolves the
exact lockfile, completes its guarded ordinary build and publishes one buildable
delta for contract/iPhone review. Release/install/native/store gates carry.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
review's documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-69f930c6.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-69f930c6/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
