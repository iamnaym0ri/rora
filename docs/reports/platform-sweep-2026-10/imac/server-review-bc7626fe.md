# PLATFORM-SWEEP — server delta review bc7626fe

**Verdict: changes-required on `bc7626fee7bf8ebbf9ad60d6c39b3f65cf8497f8`.**
Input #1376 / `e1e563a6-585c-4c3c-bb6c-652d6bc84e77`; execution
`imac-mvvh6ane-xyfqk`. Last server-review pass remains #1311 on
`eeb1531515f5dc205f9dce9e617fa4d8968caf42`. The intervening review #1377
required four corrections on `ef6d8c8a41a8a14381ee11d22f2653947babc42b`.
This turn reviews only its seven-path delta to bc7626fe, carrying that
review's accepted facets and outstanding corrections. No peer source merged.

The added handler version and operation-result fields pass the focused
checks. They do not fix #1377 R1–R4, so this exact source cannot receive a
whole-source pass. **PS-AGE-API-904 remains partially fixed on source;
PS-SAFE-API-012 remains open P0.** No new canonical finding ID, register
closure, owner acceptance or release authorization is implied.

## Accepted additions

- **C/I — 904:** `parentLinkService.js:22`, `:162`, `:393` now use the .3
  version and attach it to handler successes and failures. The data-download
  handler at `parentControlsService.js:358` does likewise. The usage heartbeat
  uses the same wrapper. Status codes, authority checks, item fields and
  logger behavior are unchanged by this delta.
- **C/D — 904:** operation lookup now includes `ok` and `operationId` in
  `operation.result`, matching the same-key service retry body. The contract
  explicitly excludes the outer `version` from the nested result. The real
  service/SQL proof tests deep equality and denies another account's lookup.
  This does not cure R1/R2's premature or absent durable outcomes.
- **C — legal bindings:** Android's final request at
  `5cb1ac0740ff28044ce79621b163ba30ed41b7bc` has all eight required hashes
  matching both the files at that commit and server `release.json`. Combined
  bindings (frontend from Android, other paths from bc7626fe) match **349/349**.
  `boundFilesFinal=true`; `activationAllowed=false`. No bound file or migration
  changed in this delta. The server's later docs-only record at 225926fd is
  evidence, not the reviewed product source.

## Corrections carried from #1377

The full observations, exact source anchors and reproduction scripts are in
[server-review-ef6d8c8a.md](server-review-ef6d8c8a.md). None of the changed hunks
alters the affected control, erasure, copy-removal or time-limit logic; no
historical reproduction was rerun merely to reconfirm identical code.

| Correction | Register | Still required |
| --- | --- | --- |
| R1 | 904, P1 | Serialize controls, persisted settings, restoration and operation outcomes with link termination, revisions, teen writes and account purge. Null-unlock must preserve or discharge restoration. |
| R2 | 904, P1 | Authorize, deduplicate, erase and record atomically. A missing operation must never claim no change after partial erasure. |
| R3 | 012, P0 | Retain durable continuation for failed, manual and paginated copies, with truthful completion, the original deadline and immutable attempt evidence. |
| R4 | 904, P1 | Fail safely on unreadable time-limit policy for non-exempt content while keeping safe exits available. |

Their prior evidence carries: seven actual-SQL parent-boundary defect
reproductions and two takedown fixture reproductions, grouped into four
corrections. The SQL fixture's settings writer was an injected SQL callback,
not production Supabase. Those limits remain unchanged. Criteria remain
ASVS **5.0.0 Level 2**, owner parent-authority decision **30 Oct 2026**, and
batch TAKE IT DOWN acceptance pinned **28 Oct 2026**. No fresh legal conclusion
or legal research is claimed by this code review.

## Contract wording exception in the new delta

**C/I — 904, documentation correction; not an additional security blocker.**
`parent-link-contract.json:5` promises a version on every parent-link and
heartbeat response, including refusals. Authentication, CSRF and rate-limit
middleware run before the versioned handlers. The independent fixture invokes
the real router's first middleware for `/parent-link` and `/usage/heartbeat`
without a session: both return **401** `{ message: "Unauthorized", code:
"unauthorized" }`, without `version`, and never reach the handler or database.

Narrow the promise to handler-produced responses and explicitly retain the
shared middleware refusal contracts. Do not relax or bypass middleware to
make the documentation true. The omission for CSRF/rate-limit responses is a
source trace, not a separate executed network test. The reproduction asserts
the exception; its passing result is not proof that the universal claim holds.

## Verification and limits

| Evidence | This turn |
| --- | --- |
| I candidate `parentLinkRoutes.test.mjs` + `parentLockSettings.test.mjs` | **14/14**, two suites |
| D candidate `parentLinks.pgproof.mjs` | **18/18**, including changed result equality, runtime-role reads, ACL, lifecycle and rollback assertions |
| I reviewer envelope boundary | **1/1 reproduction**, covering both unauthenticated routes |
| C exact source snapshot | **2,402 tracked blobs match**; no product modifications |
| C validated input artifacts | **4/4 SHA-256 values match** |
| C combined binding/request check | **349/349**, request **8/8** |
| C migration/rollback carry | All **8** previously recorded files byte-identical |

The disposable harness reuses the prior local adapter
`evidence/server-review-fc6c3cf7/pgproof-local.mjs`, substituting local startup
for Docker. Engine **PostgreSQL 18.4**, through candidate `pgRestSubset`, not
the author's PostgreSQL 17 or a live PostgREST service. Synthetic accounts
only; no real minor. The cluster stopped and its disposable directory was
removed. Cached dependencies were reused; no install or new dependency
certification. Author whole Vitest **3531/3531** and parentControls SQL
**15/15** carry as author evidence; unchanged independent checks from #1377
also carry and were not rerun this turn.

Tests ran using the managed Node 22.23.3 executable. Full output, artifact
and migration hashes, source/binding integrity and the reviewer fixture are
in `evidence/server-review-bc7626fe/`. The test environment uses an unreachable
loopback Supabase endpoint and synthetic test configuration. No secret value
was added to code, report or logs by this delta or the review.

No migration was authored or applied to production. Sensitive migration
application, live catalog verification, D-066 runtime reads and the release
proposal remain owner-granted Release 2 work after corrections and review.
Native work, O-15/O-16, store registration, archive validation, buildable client
parity and both-phone observation remain separate tasks. No phone, build,
install, deployment, environment change, production read/write or social action.
No check_go build/install action was needed.

**P2 physical / O owner evidence: none. MAIN UI TOUCHED: none.
Skills used: none.** Five inherited untracked entries preserved; all three
Vercel deployment guards remain false. Findings register and social ledger
unchanged. Accepted Release 1 evidence carries; no batch completion claim.

Next: server corrects #1377 R1–R4 together, narrows the envelope wording,
refreshes only changed bindings/migration proposal hashes, and publishes one
new exact source. No owner action is needed for these source corrections.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
review's documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-bc7626fe.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-bc7626fe/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
