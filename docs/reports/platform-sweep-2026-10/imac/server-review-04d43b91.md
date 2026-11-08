# Round 2.2.7 migration and worker delta review

**CHANGES-REQUIRED** on fetched server-source
`04d43b917a28967488c997d7e150aa5ffd6ef2a7`, `server/platform-sweep-227`.
Task `imac-review-server`, execution `imac-mw7k9an7-2kxoo`, source-ready #2226,
8 November 2026. Delta from `0bbc5f5186abc8b6dc76012dfe7c061848ae63d8`;
earlier accepted 117/120/487/123/490 behavior carries. All ten required hosted jobs
on this exact head pass. The remaining finding concerns migration verification,
not the successfully exercised forward migration.

## PS-SEC-DB-769 — P2: migration 46 verification accepts missing protections

In `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-08_46_verse_post_outcome_once.verify.sql`:

1. **Line 26:** the fixed-search-path check uses `NOT (... = ANY(f.proconfig))`.
   After `ALTER FUNCTION public.verse_post_outcome_note_removed_v1() RESET search_path`,
   `proconfig` is NULL. That expression is NULL; the PL/pgSQL IF does not enter its
   failure branch. The script emits `migration_46_verify_passed` even though its
   SECURITY DEFINER function no longer has the required fixed search path.
2. **Lines 14–16:** the operation-index check matches keys and predicate but never
   checks `pg_index.indrelid` or the table name. A same-named unique index on a
   different public table passes. The reviewer fixture then inserts two identical
   operations into the real owner log and still receives `migration_46_verify_passed`.

These are two reproduced false positives in one migration verification finding.
The forward SQL creates the correct configuration and indexes. This finding does
not claim a live exploit or that the forward migration itself produces either bad
state; it establishes that the promised post-apply guard cannot detect them.

**Required correction:** make required function settings fail closed when NULL
(for example, test membership with `IS NOT TRUE`) and bind both index checks to
`public.verse_owner_audit_events` by relation OID. Add both negative controls to
the PostgreSQL 17 migration proof. Preserve the forward SQL, rollback and accepted
writer behavior unless another change is specifically justified. Publish one
corrected exact-head source with all required CI jobs.

**Independent proof:** `evidence/server-review-04d43b91/verify-negative-controls.pgproof.mjs`
and `.txt`: six checks on disposable native PostgreSQL **18.4**. Valid forward
configuration passes; SECURITY INVOKER, PUBLIC EXECUTE and disabled-trigger
controls correctly fail; missing search path and wrong-relation index incorrectly
pass. Two passing test assertions deliberately reproduce defects. This is a
minimal catalog fixture, not live catalog evidence or PostgreSQL 17 evidence.

Pinned criterion: PLATFORM-SWEEP r4 Part 1 A3 and Part 6 I-03, round 2.2.7
owner/coordinator scope pinned 2026-11-08; migration 46's explicit verifier
contract (fixed search path and exact once-only indexes).

## Accepted corrections and carried boundaries

**767: accepted on source/disposable DB; fixed-unverified for release.** The two
partial unique indexes replace read-before-write deduplication. Concurrent removal
writes and concurrent keyed refusals produce one row. A duplicate insert is handled
as an existing entry without logging an error. Different author/outcome and unkeyed
attempts remain distinct. Sequential retry and restore/re-remove keep the required
single removal entry. Existing API signatures and owner-only read authorization
are preserved.

**768: accepted on source/disposable DB; fixed-unverified for release.** The AFTER
INSERT/UPDATE OF visibility_state trigger handles durable removed transitions,
including the real migration 27 Reader file-verdict path. The old JavaScript hook
is removed; repository.js equals released f8b758bf bytes. API, initial removed
state, Reader and Showcase surfaces produce the generic entry with only contract,
outcome and surface metadata. A failing log constraint is caught as a SQLSTATE-only
WARNING while the removal commits. That proof establishes the tested error path;
it does not assert that a synchronous trigger never waits on a database lock.
These scoped corrections address the two original register IDs, both of which
continue to supersede 122. They do not certify a deployed feature.

**Migration 46:** sensitive audit/moderation change, pre-approved within the batch;
adds two partial unique indexes, one function and one trigger. No new table, RLS,
grant, column or row rewrite. Fixed-search-path SECURITY DEFINER function has
PUBLIC privileges revoked in the forward file. Forward and rollback set a five
second lock timeout; rollback takes locks and removes only the introduced database
objects, retaining all audit rows. Independent proof executes forward, verification,
duplicate-apply refusal, data-preserving rollback and reapply. The real API writer
and reader run through the SQL adapter as `service_role`. New-table D-066 does not
apply. Production apply, post-apply catalog and runtime receipt remain owner-grant
release work; none occurred in this turn.

The server's read-only audit catalog receipt was inspected: live column types,
existing trigger inventory, index inventory and absence of name collisions agree
with the supplied fixture at the reviewed scope. The audit role cannot read audit
row counts. The no-existing-post-outcomes statement is source-history evidence,
not a successful live count; the forward unique index also fails if conflicting
rows exist. The proof omits unrelated live triggers and is not a full production
clone. No claim of complete live rehearsal is made.

**124 worker mapping: source/fixture pass.** The named new default
`sfw-2026-11-08.1` implements the supplied owner decision: adult/violence
VERY_LIKELY refuses, other answered likelihoods pass, missing/UNKNOWN required
dimensions remain review unless a known dimension already refuses. Video still
has the documented adult-only dimension. The old mapping is retained by its
version, including explicitly pinned policies. Known-content matching and
child-safety code boundaries do not change. Only the pure mapping and its proof
expectations changed. Independent CI worker proofs pass 7/7, including 23 mapping
tests with exhaustive combinations and old-version controls. Additional changed
provider/video/Docker proof files were inspected, not executed here or claimed
covered by those seven checks. Owner-controlled active policy pin and exact
affected-hold count remain UNKNOWN until the release's prescribed reads; existing
holds/refusals are not automatically cleared.

No call-service, client, native, phone or Main UI delta. In-app Answer scope carries;
lock-screen/notification call push is backlog `PS-FEAT-CALL-PUSH` by the coordinator's
current decision. OS-only camera/microphone permission remains a consuming-client
requirement and has no new physical certification in this review.

## Verification receipts

| Evidence | Result and scope |
| --- | --- |
| Remote identity and artifacts | Exact fetched SHA; dispatch report/contract/forward hashes and verify/rollback hashes all match (5/5). |
| Focused independent Vitest | 19/19: aestheticStagedCreate117 8, verseLogs487 6, versePostOutcomeLog122 5. |
| Independent real SQL proof | Supplied migration proof 13/13 on local disposable native PostgreSQL 18.4, using exact SQL and real writer/reader with pgRestSubset. Before-46 controls reproduce 767/768. |
| Reviewer verifier controls | 6/6 checks; two explicitly assert the false positives described above. |
| Worker CI proofs locally | 7/7 files; mapping contract 23 tests. Numeric/mock signals only; no real media or provider requests. |
| Hosted Security Node | Exact-head run 42462351304, job 128674153519: ciGate 11/11; all 33 PostgreSQL proof files reached in the fail-fast chain, migration 46 13/13; job success. Hosted PG17 proof is separate from local PG18.4 evidence. |
| Exact-head CI | Baseline 42462351322, Secret Scan 42462351309, Backend Suites 42462351304: all 10 required jobs green. Actual source `evaluateCi` returns true, no exceptions. |
| Legal bindings | Only repository.js binding changed, matches released bytes; 357 bindings, activationAllowed=false. Hosted Legal Artifact Integrity passes. |

Evidence directory: `evidence/server-review-04d43b91/`. Exact-source scratch export
used lockfile-identical existing dependencies and no .env. Initial direct Node
test invocation used the wrong runner; the correctly scoped Vitest invocation
passed 19/19. The failed runner log is retained separately. Disposable servers
were stopped and their owned data directories removed. Existing five untracked
paths were preserved. No product code, production database, environment, build,
install, phone, user email or social action changed.

Next: server corrects 769's verifier and adds both sensitivity controls, then
publishes one source. Review only that delta and touched surfaces; carry all passes
above. The overall review remains CHANGES-REQUIRED despite green hosted CI.

MAIN UI TOUCHED: none. Skills used: none. Owner acceptance: not claimed.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-04d43b91.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-04d43b91/
