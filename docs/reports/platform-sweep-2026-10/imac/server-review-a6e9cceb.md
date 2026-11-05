# Server correction review — pass

PLATFORM-SWEEP revision 3 / imac-review-server / imac-mw322z30-x332y.
Reviewed source **a6e9cceba7fad9784e489aa97193cf8bfaa54f28** (#2020), only the
delta from **9b58627cc71850960661e893f1dcbdde62f55570** (our #2017 corrections).
Receipt **16e93db74c018617f2d271275f9034e71b9dc10f** is docs-only over the source.
The reviewed binding peer is **70132ce91ab4231cf6ec973d8f3f53a9342a52be**.

PS-SEC-API-743 and PS-FUNC-API-744 are verified at source/fixture/disposable-DB
level. No remaining defect was found in this correction delta. This verdict
accepts the explicit coordinator exception for this server-only head; it does
not describe raw CI as green or authorize deployment, migration application,
phone installation, or a real call.

## Corrections verified

**743: canonical-session authority.** `callService.js:214–221` requires an
existing canonical session and checks both `verifyCallAccess` and
`callPeersAllowed` before emitting a replay or active-conflict session. Blocked
former creators/participants and disallowed minor-mode peers receive a generic
403 with no session/provider room; failed participant reads return 503. Current
thread membership alone no longer exposes the canonical call. Allowed replay
and conflict retain their original identity and response shape. The unchanged
RPC marks both reused-session paths `isExisting:true`.

The 16-case Main/Verse × former creator/participant × blocked/minor/unavailable/
allowed handler matrix passes. It covers the two exact failures in #2017 and
checks parity with the state reader. Existing call/minor/admission tests also
pass. No broader claim about untouched legacy call routes is made.

**744: durable webhook completion.** `handleWebhook` now separates signature
rejection (401) from retryable persistence/processing failure (503). The new
`callWebhook.js` retains the first signed payload under `(provider,event_id)`;
duplicates still invoke the processor, and missing IDs receive a stable digest.
An insert collision cannot replace the canonical payload. Only the signed
handler reaches this processing path; no provider credentials or event payloads
were added to processing-error logs.

Migration 39 locks the receipt, then the active session, and commits session,
participant/event writes and `processed:true` together. An already-completed
receipt is harmless; unfinished work remains retryable. Maintenance drains up
to 100 pending receipts with `FOR UPDATE SKIP LOCKED`; each processing failure
rolls back its subtransaction and gets a retry timestamp, allowing other work
to proceed. Existing provider cleanup and unanswered deadlines carry.

Actual SQL/service proofs cover transient transition failure, redelivery,
completion-write rollback, restart recovery without redelivery, concurrent
same/different events, one terminal event and stable terminal timestamp,
legacy/disconnect/unknown-event semantics, a failing receipt-shortcut negative
control, and rollback/reapply. All passed. Provider interactions are mocked;
no live provider or phone claim is made.

## Independent verification

- C/source: exact remote source and receipt fetched; seven changed product/test
  paths. Shared client/native, workflows, dependency manifests/locks, portal,
  embed worker and migrations 31–38 are unchanged. Earlier accepted facets
  carry; this is not a repeated full platform audit.
- C/input: **7/7** supplied artifact hashes verified; **357/357** legal bindings
  match exact server/pinned-client Git blobs and **24/24** requested client
  bindings match. Only the `callService.js` binding changed. Other legal
  metadata is identical; `activationAllowed:false`; all three deployment guards
  remain false. Exactly eleven server-only client mismatches reproduced.
- I/fixture: **102/102** tests in six focused call suites passed, including the
  new 20-case regression file. Node22.23.3 uses the existing dependency cache:
  Vitest4.1.11 and Zod4.3.6 differ from lock4.1.12/4.6.7; pg8.17.2 and
  LiveKit2.15.0 match. This is not an exact-lockfile local run. Fresh exact-head
  hosted logs separately confirm **296 files / 4641 tests** passed.
- I/disposable-DB: exact candidate proof and SQL, with only the launcher adapted
  to local PostgreSQL18.4, passed **19/19**. Server PostgreSQL17 evidence was
  hash-verified separately. Handler SQL executes through `service_role`; new
  RPC execution is denied to anon/authenticated. The temporary cluster was
  stopped and removed. No production database connection was made here.
- C/static: both changed runtime modules pass `node --check`; exact delta and
  review docs pass whitespace checks. Explicit-path secret scan is recorded in
  `evidence/server-review-a6e9cceb/secrets.txt`.

Commands and structured receipts are in `evidence/server-review-a6e9cceb/`.
The old three defect probes remain evidence of the prior head; they were not
rerun as acceptance tests or relabeled as current passes.

## Migration 39 and release limits

SQL SHA256: `dc9cb1d46ed5d0548f7a71b908b2355f7931f2f8f14e8538854ff6b19fa41f60`.
Rollback SHA256: `26b9a2aa5b9b1f4f7020b28e3635532ce64d612d01a632a692941d51d3597296`.
One nullable timestamp, one partial index and two service-only SECURITY DEFINER
functions with fixed search path; no new table, row rewrite, or existing table
grant/RLS change. It is sensitive call-termination work. Apply **after 38 and
before the API**, only under the later owner release grant. ACCESS EXCLUSIVE
lock and ordinary index creation are disclosed, with a 5s lock timeout.

Rollback revokes the two new RPCs, retaining receipts, session state and schema
additions. Restore compatible API/worker code before rollback; rollback 39 before
38. It does not promise to preserve the corrected recovery behavior in the old
API. D-066's new-table requirement is N/A; disposable runtime reads and RPC
access are nevertheless proven. Live post-apply catalog/runtime verification
remains required at release.

C/live-catalog evidence only: inspected the server's recorded `rora_audit_ro`
READ ONLY catalog queries and receipt: 7 columns, 2 constraints, 3 indexes,
18 grants, 0 policies, including the existing unique `(provider,event_id)`
constraint and service-role privileges. This is structural pre-apply evidence,
not a claim that migration 39 is already live or that personal rows were read.

## Exact-source hosted CI

Fresh metadata and checkout-bearing logs cover all five runs and eighteen jobs:
13 success, 3 failure, 2 configured schema skips. The ten required job names
are **8/10 green**, with raw `evaluateCi=false`.

- [Frontend](https://github.com/iamnaym0ri/rora/actions/runs/41968174586/job/127049972306)
  and its duplicate run fail only three freeze assertions (9810/9813): two W26
  hash fields and the Command Panel inventory missing exactly the two approved
  GET routes. Imported-helper and other direct-route sets match.
- [Legal](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971411)
  fails only eleven client binding hashes; no server binding mismatch.
- [Whole backend](https://github.com/iamnaym0ri/rora/actions/runs/41968174238/job/127049971439)
  passes 296 files / 4641 tests. The other required job names are green.

The current coordinator directive expressly approves these exact server-only
failures for **a6e9cceb**. That supersedes the older receipt's pre-decision
"no exception" note. No guard or workflow changed and no run was retriggered.
The **combined client-source and release-source each require all jobs green**,
without this exception. Android14f49ff3's earlier green CI does not cover this
new server correction until it is incorporated and checked on the new head.

## Carried work and handoff

Android incorporates this correction once, preserving frozen operation identity,
then verifies the combined source. The coordinator-directed PS-FUNC-IOS-722
text-only create/status receipt remains separate server-contract work; it was
omitted by the earlier scope note and is not a defect of this correction delta.
722/742 and the exact unknown iPhone test-post outcome remain open. The existing
draft must not be resent or discarded before authoritative reconciliation.

Calls remain encrypted in transit, without recording; the E2EE groundwork stays
off. Provider/installed/live call proofs and later release/store gates remain
separate. No new release permission is inferred from this review.

MAIN UI TOUCHED: none. Skills used: none applicable to this source-only review.
No phone, build/install, production SQL/deploy/environment, user email, or shared
product-code action. Five inherited untracked paths are preserved.
CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the containing
iMac review documentation commit.
