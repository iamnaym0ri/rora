# Server delta review — f8835044

**Verdict: changes-required / server-review.** Exact fetched source
`f8835044db98f8925e3aa102fede24ea601a6e4e`, `server/platform-sweep`, input
#1288 (`d95aa34e-d705-4b07-ac1f-055ec11f1faf`). Execution
`imac-mvucknnv-jeo4w`. Baseline: `cdfc2419ab393505a918ea17f179452c9b986179`,
review #1289, report commit `92665ea39068959602c1f5663a0eae1c9263bdd3`.

This is a 14-file delta. The source was published while the baseline review
was running; it does not claim to address #1289. The baseline was
**changes-required**, not a pass. The obsolete Round 1 carry instruction does
not apply to this different commit. Earlier accepted subsets carry unchanged.

**PS-SAFE-API-011 remains open P0.** No duplicate finding IDs, severity changes
or owner decisions. Main reliable-operation reads now recover held results;
that part of R3 is accepted on source. Release uncertainty, durable replay,
decided context and complete recovery still require corrections. The new
cancellation path also discards a committed result from its database fence.

Criteria: owner Part 4, 29 October 2026; ASVS 5.0.0 L2; Apple 1.2 pinned
28 October 2026; standing reliable-action/status-first contract. Evidence is
C source, I isolated fixtures, D disposable SQL. No P2 phone or O owner
acceptance claim.

## Required corrections, grouped with #1289

### R1 — cancellation must preserve a committed or uncertain result

The inherited 503 classification and portal findings carry by exact identity:
`heldTextRelease.js`, `HeldTextsScreen.jsx`, and the service from `decidedPatch`
through EOF are unchanged. Do not rerun those historical proofs. The prior
fixture establishes that a committed write can return to `held` after
503 `outcome_unknown`, allowing a false refusal.

The new cancellation has the same outcome problem:

- `backend-logic/roraArch/reliability/operationService.js:119` awaits
  `cancelOperation()` but ignores its `{state:'committed'}` answer and returns
  the earlier withdrawal as cancelled. The pre-read is not an atomic fence.
- `heldTextService.js:495` withdraws first, then calls `defaultTombstone` at
  line 508, which discards the cancellation RPC's result too. Its handler
  unconditionally reports cancelled. Both implementations swallow tombstone
  failures without durable repair of that fence.

Two reviewer fixtures demonstrate the result-discard bug. For the operation
endpoint, a simulated commit becomes visible at the RPC boundary: cancel
answers 200 cancelled, but the next GET answers committed-unavailable from the
receipt. The direct withdrawal handler likewise ignores an injected committed
result. These are controlled RPC/interleaving fixtures, not claims of a live
race. They exercise the real handlers and held store.

**Required:** one truthful cancellation outcome across the write receipt,
cancellation fence and held record. A committed result must win; a failed or
unknown fence must stay unresolved unless no-write is established. Preserve
or durably repair the fence, and test commit-before/during-cancel and lost
fence responses. Include both public endpoints. Retain the original R1
requirement that `outcome_unknown` never enables refusal, withdrawal or expiry.

### R2 — durable release reconciliation remains required

The stale release takeover and original-route replay are unchanged. Carry
#1289's evidence: an unkeyed edit can overwrite a later edit, and a subsequent
authorization denial can falsely classify an earlier committed write as
release_failed. Receiptless creates remain exposed to duplicate replay.

Contract .4 now also tells clients that a normally applied keyed native edit
can safely be reapplied because the same text is idempotent. This is not safe
after an intervening edit and does not provide a durable operation result.
Correct that advice together with R2. Keep current authorization for new writes;
it does not substitute for reconciling a previous write.

### R3 — Main read improved; native final recovery and field receipts incomplete

**Accepted:** `GET /actions/:kind/:operationId` now checks the caller's held
record after ordinary receipts and tombstones. It returns held/refused/
cancelled/committed-unavailable instead of falsely reporting absence. Reads
remain owner-scoped. Known-held-ID reads expose decided states without text.
A never-released hold can be withdrawn; a releasing row rejects withdrawal.

**Still required:** native route-keyed callers can lose the first 202 and its
heldId. `listOwnHeldTexts` at `heldTextService.js:368` filters to undecided rows
even with an operationId. One reviewer fixture holds a keyed Reader edit,
refuses it through the real service, then finds `items: []` by operationId
although the decided record still exists. GET by heldId works only if that
identifier was received. Supply an owner-scoped, namespace-bound exact lookup
covering final outcomes; do not require a POST replay to discover the result.

The new profile field contract has two concrete inconsistencies:

- `heldBody` at line 243 emits top-level `heldFields`/`notApplied`, but
  `heldResponse` at line 357 reads `fields.held`/`fields.notApplied`. An identical
  retry of a held Main profile returns empty arrays where the first answer
  reported `['bio']` and `['pfpUrl']`; the persisted fields remain intact.
- `fieldPaths` at line 254 excludes empty strings and empty arrays. A Reader
  profile save containing a held displayName plus `bio:''` and `links:[]`
  persists those clearing edits for release but reports only displayName.

Two reviewer fixtures reproduce these field mismatches. Return the same
accurate applied/not-applied field set for initial, retry and recovery answers,
including deliberate clears. Align the client's contract before its review.

### R4 — decided target context still disappears

The unchanged `decidedPatch` clears the complete request. Context and the new
field metadata live only inside that request, so decided receipts lose both.
The unchanged sender notice still lacks Verse/lane context. Carry the #1289
proof and correction: retain minimal non-text target/field context separately,
including delayed notices, while clearing the held text.

## Verification and migration

| Proof | Result and limit |
| --- | --- |
| I candidate tests | **76 passed**: operations10, identity25, hold7, release25, comment recovery9 |
| I independent reviewer tests | **5/5 defect assertions**: two cancellation results, native final lookup, retry fields, clearing fields |
| D exact candidate SQL proof | **14/14** on isolated local PostgreSQL **18.4**, America/Chicago; real service_role hold/read/decision/withdrawal, RLS/ACL, constraints, expiry, retention/cascade, rollback |
| C unchanged critical code | Release classifier, portal screen and decision/replay/notice/maintenance tail identical to cdfc2419; prior R1/R2/R4 proofs carry |
| C bindings and snapshot | **3,895** tracked blobs unchanged; **349/349** bindings match server plus Android 7edbe7bc; three Vercel guards false; activationAllowed=false |

The first focused test command passed 72 tests (67 candidate plus 5 reviewer)
but could not import the comment suite because the extracted snapshot omitted
frontend dependencies. One partial dependency retry also failed to import.
After extracting the exact source's frontend tree, the comment suite passed
9/9. Both preparation failures remain in evidence; no product/test was edited
to obtain the pass. Author whole-suite 3400 passes/seven inherited failures is
carried as author evidence, not independently rerun or called green.

Migration 11 adds `withdrawn` to the state constraint and notification index.
Its SHA-256 is
`ee4399e0ee739bacafb17b198013629776c29656e05d320aa05bfb3bff8efe07`.
Rollback is unchanged,
`24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c`.
It is sensitive private-text/moderation/retention work. The release proposal's
absent-table prerequisite still applies: CREATE TABLE IF NOT EXISTS does not
upgrade an older already-created constraint. The author says no prior version
has been applied live. Do the prerequisite, backup/rollback checks, live catalog
and runtime read within the owner-granted release. This review applied the
exact migration and rollback only to a new disposable database; rollback
refuses while any rows exist. No new migration was authored by the reviewer.

The SQL adapter is the previous committed pgproof-local.mjs, using real
Postgres through pgRestSubset, **not PostgREST**. The raw candidate receipt's
`image: postgres:17` is its requested Docker label; the actual engine here was
18.4 as logged. This does not claim live D-066 or migration application.

No secret values observed in the changed code or fixture logs. Only test-local
configuration and generated in-memory verifier material were used. No forbidden
files, production, phone, social action, build, install, store record or upload.
The five inherited untracked entries remain. **MAIN UI TOUCHED: none. Skills
used: none.**

## Handoff

Server should correct R1–R4 as one coherent follow-up, including the new
cancellation and field-receipt cases, retain accepted subsets, and publish one
exact server-source with the corrected client contract. No owner step blocks
these corrections. PS-3.01 remains in_progress. All other pinboard states and
Release 1 verification carry. No complete-source, live, phone, store, seal or
owner-acceptance pass is implied.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at this
report's commit, supplied in the board handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-f8835044.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-f8835044/
