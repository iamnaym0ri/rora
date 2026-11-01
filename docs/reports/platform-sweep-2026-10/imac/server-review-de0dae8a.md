# Server delta review — de0dae8a

**Verdict: changes-required / server-review.** Exact source
`de0dae8a0e5e246c455c953cc41ed3e87edc679c`, `server/platform-sweep`, input #1297
(`6c71a754-69e4-4de3-b1ef-95bfce23da8b`), execution `imac-mvue76hw-912t3`.
Baseline is `f8835044db98f8925e3aa102fede24ea601a6e4e`, review #1293, docs
`4d9b89f0dd2fcbdb26fdb29498071344219be801`. Both supplied artifact hashes match.
The exact 24-file delta was fetched from origin. Earlier accepted subsets carry.

**PS-SAFE-API-011 remains open P0.** Most R1–R4 corrections are accepted on
source and fixtures. R2's durable outcome rule still misses a first release of
a held copy whose operation already committed, and the normal-writer race
through final refusal/expiry. The new exact lookup also projects a superseded
committed copy as release_failed. Keep these within the existing R2/R3 finding;
no new ID, severity change or owner decision.

Criteria: owner Part 4, 29 October 2026; ASVS 5.0.0 L2; Apple 1.2 pinned
28 October 2026; reliable-action/status-first contract. C = source, I = isolated
fixtures, D = disposable SQL. No P2 phone or O owner acceptance claim.

## Accepted corrections

- **R1 classification and portal:** 503 outcome_unknown and untyped errors
  remain in doubt; typed pre-write failures alone retry. The portal preserves
  action errors across reload and describes uncertainty and pending notices.
  Source/API-shape review and candidate tests; no portal build or UI proof.
- **R1 cancellation:** both endpoints use cancelHeldWrite. Fenced kinds ask
  the database first and honor committed. A lost fence answer reports failure;
  retry converges. Receiptless releasing records reject cancellation. The
  actual migration-10 fence/receipt trigger is exercised for main_message.
- **R2 prior release:** a takeover checks durable receipts/tombstones before
  replay. Receiptless uncertain creates/edits stay unresolved, preserving later
  edits. A receipt-backed prior commit reconciles without another dispatch;
  a later denial requires a fence before an unwritten result. Contract .5
  removes the unsafe normal-edit replay advice. The remaining first-release
  and final-decision paths are described below.
- **R3 lookup and fields:** exact owner/scope/operation lookup includes final
  decisions; the static namespace table is pinned to all 32 real gated routes.
  Wrong owner/scope do not expose a record. Context filters and cursor pages
  are implemented. One held_fields receipt covers initial/retry/read/decision
  answers, including explicit clears and fields deliberately not applied.
- **R4:** target_context and held_fields survive decision cleanup; request text
  is cleared. Immediate and delayed notices preserve context and distinguish
  overlapping identity spaces.
- Original-route authority, portal role/CSRF/audit gates and prior accepted
  H1–H4, 901, 054, 903, 717 and 031 subsets carry. No authorization relaxation
  was identified in this delta.

## Remaining R2 — reconcile every final outcome against the actual write

### First release can ignore a write that already committed

`heldTextService.js:954` reads the durable result only inside `if (reconcile)`.
A row first claimed from held goes directly to dispatch, and the first-attempt
refusal branch at line 975 records release_failed without checking its receipt.

The gate and this source already recognize a held-copy/normal-write overlap
(the double receipt probe and supersedeIfCommitted). A first attempt to release
the held copy therefore does not establish that the operation was never written.

Reviewer fixture: hold a keyed Main message, commit its ordinary write and
receipt, then change current legal authorization to denied. The real dispatcher
and requireAuth return legal_acceptance_required; the held service records
release_failed and sends held_text_refused although the receipt and message
remain. No second writer is invoked.

The independent SQL proof repeats the case with the **actual migration-10
receipt trigger**, a separate normal-writer connection, and the held service
running as service_role. Dispatch is injected as the same 403 outcome. The
database contains one message and one receipt while the service returns
release_failed and submits a refusal notice to the captured notifier.

**Required:** check the durable operation outcome for a first claim as well as
a takeover, and establish no-write before final refusal. Preserve current
authorization for a new write; a later denial cannot negate an earlier commit.
The previous acceptance of first-release authorization did not certify that
every first held-row claim represents an operation with no prior write.

### Final refusal and ordinary expiry use an unfenced pre-read

`refuseHeldText` at line 870 calls supersedeIfCommitted, then separately updates
held → refused. The ordinary expiry loop at line 1090 uses the same
pre-read/update pattern. A normal writer already in flight can commit after
the read. The held-row CAS serializes moderator decisions with releases; it
does not serialize the normal writer with the decision.

The second reviewer SQL proof injects a real commit on a separate connection
immediately after the runtime receipt SELECT returned absent, before returning
that result to refuseHeldText. The service records refused and captures its
notice; SQL confirms one committed message and one receipt. This is a controlled
interleaving on a disposable database, not a claim of a production occurrence.
Expiry shares the vulnerable source pattern; it was not separately reproduced.

**Required:** use the operation fence where available before an unwritten final
decision, honoring committed or unknown answers. For other namespaces, retain
uncertainty whenever no-write cannot be established. Cover first release,
moderator refusal, expiry and cancellation as one terminal-outcome class, with
commit-before/during-decision tests. Do not replace this with another unguarded
receipt read or infer absence from the held-row state.

## Remaining R2/R3 — superseded committed copies must read as committed

`supersedeHeld` at line 420 stores `release_failed / operation_committed`, and
outcomeAnswer at line 324 maps that state to 422 content_refused. ownItem
exposes release_failed through the new exact operation lookup. The ordinary
GET /actions path correctly prioritizes the actual receipt, so the two recovery
paths disagree about the same operation.

Reviewer fixture commits a normal write, lets refuseHeldText correctly detect
the receipt and supersede the held copy, then reads both paths. Exact held
lookup returns release_failed/reason operation_committed; heldOperationStatus
returns content_refused; ordinary GET /actions returns committed-unavailable.
No erroneous notice is emitted by this supersession, but contract .5 tells
clients that release_failed means nothing was written.

**Required:** represent supersession as a committed outcome consistently in
item, operation, retry and list projections, preserving target/context/field
metadata. Adjust contract .5 and client guidance together. A committed write
must not become a refused draft because the client recovered through a
different supported endpoint.

## Verification and limits

| Evidence | Result |
| --- | --- |
| I candidate focused Vitest | **187/187**, ten suites including all changed held suites, Main comment recovery, staged Look Into and media-safe send |
| I reviewer terminal fixtures | **2/2 defect assertions**: first release after a commit; contradictory superseded projections |
| D exact candidate heldTexts.pgproof | **17/17**, isolated PostgreSQL **18.4**, America/Chicago, service_role store/read/decision/withdrawal, RLS/ACL, real cancellation fence/receipt trigger, constraints and rollback |
| D reviewer terminal proof | **2/2 defect assertions** with real receipt-trigger writes: first release after commit; commit between refusal pre-read and decision |
| C integrity and bindings | 3,896 tracked blobs unchanged; 349 bindings match source plus their previously bound Android 7edbe7bc; activationAllowed=false; three Vercel guards false |

The initial reviewer fixture run included the candidate's 24 cases along with
the two new cases (26 passed). The final saved reviewer file contains only the
two additional cases, rerun as 2/2. Counts above do not double-count it.
Author whole-suite 3424/seven inherited failures and negative-control results
are carried as author evidence, not independently rerun or called green.

All SQL runs use the previously committed pgproof-local.mjs adapter: real SQL
through pgRestSubset, **not PostgREST**. The candidate receipt's postgres:17
image label is its requested Docker version; actual local engine is logged as
18.4. Candidate proof covers main_message's real receipt/fence; other operation
namespaces retain their source and fixture evidence. Reviewer SQL injects a
dispatch denial and a precise cross-connection interleaving. It establishes
the service/database boundary without claiming an HTTP or live production test.

Migration 11 remains sensitive (private undelivered text, moderation/retention):
SHA-256 `c3880cc33e2354fd35a05f3f3eb2a690109065ff3b8c3775c18a19604b96c4dd`.
Rollback unchanged:
`24cf33f1c2aac9e3cd2c0d1e99b0fd9b0ac0345db284209f758cd8b93240ed2c`.
The source proposal retains the absent-table prerequisite; CREATE TABLE IF NOT
EXISTS cannot upgrade an older applied version. Application, live catalog and
live runtime read remain owner-granted release work. This review applied peer
SQL only to disposable databases; wrote no migration. Rollback refuses while
rows exist. The portal dist rebuild remains a release step.

The author reports three pending binding mismatches on newer Android22dafa0d
(Auth, Login, oauthErrorCopy). These are the existing candidate-refresh dependency,
not a new server delta defect; do not describe the newer combined client as
binding-clean. No client-parity verdict is implied.

No secret values observed in changed code or fixture logs. Test-only local
configuration; generated verifier material not printed. No forbidden file,
production, phone, social action, build, install, store record or upload. Five
inherited untracked entries preserved. **MAIN UI TOUCHED: none. Skills used:
none.**

Server should finish the R2 terminal-outcome class and consistent recovery
projection in one follow-up, preserve accepted fixes, align the contract with
Android, and publish one exact source. No owner step blocks correction.
PS-3.01 remains in_progress; other states and Release 1 verification carry.
No whole-source, live, phone, store, seal or owner-acceptance pass.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at this report's
commit, supplied in the board handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-de0dae8a.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-de0dae8a/
