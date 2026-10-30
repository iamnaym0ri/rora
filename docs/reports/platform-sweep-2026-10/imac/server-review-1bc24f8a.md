# Round 2 carry review — 1bc24f8a

**Verdict: changes-required on `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`.**
Input #1401, message `19d36733-f7b3-4365-bf50-12f2d4dad8ca`; execution
`imac-mvvl860d-l414u`. Reviewed the 30-path delta from
`69f930c6dbd4e17fa1584e84ae5b573baffac4ca`, the source reviewed in #1392.
No server product code was merged or edited.

The original capped work/hash reads are corrected, and #238's event cursor
passes. One R3 correction group remains under **PS-SAFE-API-012**: two changed
offset readers can skip rows when earlier rows leave their result set. The copy
finder case can close a notice while a copy remains live and blocks a whole
Round 2 source pass. The open-notice-list case is lower impact and should be
addressed in the same read-boundary correction. No new canonical finding.

Criterion: TAKE IT DOWN acceptance pinned **28 October 2026**, durable
continuation and truthful completion; **ASVS 5.0.0 Level 2**, recovery and error
handling. These are source, synthetic-fixture and disposable-database results,
not production observations or assertions about current production volumes.

## Accepted delta

- **012 durable detail:** exact per-state counts replace prefix-derived counts.
  Outstanding work is filtered before keyset pagination, with `after` and
  `nextAfter` and portal continuation controls. Settled records no longer consume
  the display budget. Removal-run history also advances by actual returned rows.
- **012 stored hashes:** keyset pagination reads all hashes through smaller API
  row caps. An enforced 50,000-hash bound explicitly marks incompleteness, which
  propagates to the removal record and prevents closure. The 10,001-hash/cleared
  seed regression passes. Chunked finder lookups and unique-key pagination are
  accepted; the reference reader exception is below.
- **012 migration 06:** the closure function now refuses an absent, nonnumeric
  or insufficient `imageHashes` count. The old capped-finder record stays open.
  Durable work settlement, function-only writes, append-only records, runtime
  reads and the data-preserving rollback remain intact.
- **012 open list, stable dataset:** all open notices are returned through a
  smaller row cap; the closed-history view stops at 1,000 and says `truncated`.
  The route and portal consume the new `{ requests, truncated }` envelope.
  Authority checks are preserved. A changing dataset still exposes case B.
- **904 / #238:** the opaque `(created_at, id)` cursor walks timestamp ties
  without missing events, including a nine-event single-transaction group,
  lower row caps, either party and timezone offsets. Legacy/malformed cursor
  rejection and unrelated-account refusal pass. Contract `.5` keeps the wire
  shape and documents passing `nextCursor` unchanged. Proposed state:
  **#238 fixed-unverified on source** under PS-AGE-API-904.

All accepted #1392 R1/R2/R4 facets and earlier Round 2 facets carry by source
identity; they were not re-reviewed. The last full server pass remains
#1311/eeb15315. Release-1 evidence is unchanged.

## Remaining R3 group: row movement at offset boundaries

### A. Copy scan skips its verification after one nonempty page — blocking

At this source, `backend-logic/moderationArch/privilege/takedownCopyRemoval.js`
lines **119–137** implement offset pagination followed by a verification read.
`paged()` counts only nonempty pages. `stable()` returns immediately at line
**133** when that count is at most one.

An empty second page does not establish a single-page dataset. If an earlier
reference is deleted between the first page and the empty probe, a remaining
reference shifts behind the next offset. `first.pages` is still one, so the
verification read is skipped and `scanLimited=false` is returned.

The independent default-boundary fixture uses the source's **PAGE=500**, with
**no simulated API cap**:

1. Five stored objects have the same synthetic hash. Posts 1000–1099 each have
   five references, and post 9999 has one last reference: 501 rows total.
2. The finder reads the first 500 references. Before its next read, post 1000's
   five references are deleted, modelling an ordinary content change. Post
   9999 remains live throughout but moves before offset 500.
3. The next read is empty. Only two reference reads occurred; `stable()` skips
   verification. The finder lists 100 distinct posts and omits 9999 while
   answering `scanLimited=false`.
4. Removal of those 100 subjects fits the existing 200-subject batch: post 1000
   is gone, the other 99 are removed. The actual orchestration returns
   `complete=true`, `copiesOutstanding=0`, `copiesRemaining=0` and no truncation.
   A control read of the now-stable references finds post 9999.
5. Passing that actual plan, settlements and record through migration 06 as
   `service_role` closes the notice as **removed**. Its one stored hash was
   fully counted, so the new hash-count guard correctly cannot detect a skipped
   reference. The missing copy was never planned.

There are also minimal two-reference/one-row-cap and 501-distinct-reference
reproductions. The latter proves omission without a cap but retains the normal
200-copy batch limit; the five-object fixture above proves false completion at
the default page size. No real media, subject or notice was used.

**Required:** do not infer read completeness from the number of nonempty pages.
Run the reference consistency check even after one nonempty page followed by an
empty read, or use a cursor/snapshot strategy that prevents this shift. A changed
reference set must either be fully reconciled or leave the scan explicitly
incomplete. Preserve the accepted durable work and hash-count protections.
The requested fix is at the reader; no new migration is implied.

Evidence: `reviewerReferenceBoundary.test.mjs` (two reproductions),
`reviewerDefaultBoundary.test.mjs` (default-boundary false completion), actual
`reviewer-default-boundary-run.json`, and the two additional checks in
`reviewerReferenceBoundary.pgproof.mjs`.

### B. The new open-notice list has the same offset shift — lower impact

`backend-logic/roraArch/services/takedownRequestService.js` lines **152–171**
filter open notices, then advance by an offset into that changing filtered set.
In the independent three-notice fixture with a one-row API cap, notice A closes
between pages. Notice B remains open throughout but shifts behind offset one.
The response lists A and C, omits B, and says `truncated=false`. A subsequent
undisturbed refresh finds B; this does not falsely close B or change its clock.

This is a lower-impact presentation omission, not a second P0. It contradicts
this delta's claim that every open notice is listed. Use a stable keyset over
the immutable `(due_at, reference)` pair, or detect incomplete reads explicitly.
Preserve the 1,000-row closed-history limit and the existing permission checks.

Evidence: `reviewerOpenListBoundary.test.mjs` and `reviewer-open-list.txt`.
Address both A and B as the remaining **PS-SAFE-API-012 / R3** read-boundary
group; all accepted facets above should carry into the next review.

## Verification and release limits

| Proof | Result |
| --- | --- |
| I candidate tests | 44/44: takedown routes 18, copy removal 22, event cursor 4 |
| I independent boundary tests | Four passing REPRO assertions demonstrate the remaining omissions: two minimal/reference cases, one default-page completion case, one open-list case |
| D candidate takedown proof | 14/14, including the old closure reproduction now refused, runtime-role reads and rollback checks |
| D candidate parent-link proof | 19/19, including SQL timestamp ties and timezone-offset cursor round trips |
| D reviewer SQL extension | Candidate 14 checks plus two actual-record false-closure reproductions: 16/16 |
| C input integrity | All five validated artifact hashes match; 2,725 extracted blobs match Git |
| C combined legal bindings | 349/349 with Android be9a22ce; activationAllowed=false |

Passing a **REPRO** assertion establishes the defect, not correct behavior.
The first focused invocation includes candidate 44 plus two reproductions
(46 total); the two remaining fixture tests ran separately. The SQL extension
was first run with the small example, then with the default-page example added;
those repeated candidate checks are not extra independent passes.

The database engine was local **PostgreSQL 18.4**, using the existing reviewer
startup adapter and the candidate's `pgRestSubset`; it was not production,
live PostgREST or the author's Docker PostgreSQL 17. All disposable clusters
stopped. Dependencies came from the existing cache; none were installed.
An initial open-list harness invocation used the wrong working directory and
found no test file; the corrected test passed its reproduction assertion. Its
initial log is retained. Author whole-suite 3564/3564 and portal-mount 10/10
evidence carries without rerunning those unchanged suites.

Migration 06 remains **sensitive and unapplied to production**, SHA256
`daa0e427622be4a50a4150163b7348714c4e270883d5d53b7c556f04948de8ee`.
The rollback is unchanged,
`3adaea7980839804dbe0281af3d228257088d1736ecd8a8b2379f79138f56c2d`;
it refuses while records/work exist and only drops empty proof tables.
Migrations 12/13 are unchanged; their hashes are in `bindings-and-migrations.json`.
Prerequisite reads, live catalog/RLS/grants and D-066 checks remain release-grant
steps. No migration was authored by this review. Portal dist rebuild remains
assembly work. No secret value was observed in the scoped product delta or
fixture logs; this is not a repository-history secret scan.

**MAIN UI TOUCHED: none. Skills used: none. SWEEP-SOCIAL ledger delta: zero.**
No phone, build, install, production read/write, deploy, environment, store or
social action. Native source 2d7e8fe07 and the pending owner-unlock request from
#1403 carry. Five inherited untracked entries and all three deployment guards
are preserved. Own 18-finding register states remain unchanged.

Next: server corrects A/B together and republishes one source, retaining the
accepted hash/work fixes, migration guard and #238. Android's one-time ordinary
incorporation/build and the separate contract/physical reviews remain downstream
of the corrected consumable source. No owner action is needed for these defects.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
review's documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-1bc24f8a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-1bc24f8a/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
