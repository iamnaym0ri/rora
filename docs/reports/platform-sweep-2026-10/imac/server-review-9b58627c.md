# Server delta review — changes required

PLATFORM-SWEEP revision 3 / imac-review-server / imac-mw30ujr4-jqiku.
Source **9b58627cc71850960661e893f1dcbdde62f55570** (#2014), reviewed only from
**8044e7af4f58e2b58dd885aa93c780051d4f28c8** (accepted #1995).
Receipt **d3def3967b33b15ce314012ef963e33c6fae22fd** is documentation-only over
that source. Pinned client for bindings: **70132ce91ab4231cf6ec973d8f3f53a9342a52be**.

## Required corrections

**PS-SEC-API-743 — P1: existing-call create/replay bypasses call authority.**
`backend-logic/roraArch/services/callService.js:211–214` returns the RPC session
on both `call_already_active` and same-key replay after checking only current
conversation members. It does not apply `verifyCallAccess`/`callPeersAllowed`
to that existing session as state, history, active and join now do.

The isolated probe imports the exact service and lifecycle code. Current thread
members are synthetic users 1 and 2; its call's former creator 3 is blocked.
State returns 403. Create with a different intent returns 409 **with the restricted
session**, including creator identity, timestamps and provider room reference.
A second probe makes actor 1 the creator, keeps blocked former member 3 active
in the call, and confirms same-key replay returns 200 while state returns 403.
No token minting, media access or real account action is claimed. The reused
session paths are touched by this delta; the wider legacy behavior is not re-audited.

Server: authorize the canonical existing session before returning any replay or
active-conflict payload, with the same block/minor/creator/peer rules as the
read endpoints. Preserve immutable operation identity and generic denials. Add
service tests covering removed/blocked former creators and participants, both
Main and Verse, and unavailable authority reads. Never expose the session as a
convenience conflict payload when the viewer may not read it.

**PS-FUNC-API-744 — P2: a failed provider-finished transition cannot recover on
redelivery.** The new v2 branch at `callService.js:781–782` calls the transition
RPC after inserting a `processed:false` webhook row. If that RPC fails, the
outer signature catch reports 401. On redelivery, `:744–753` treats the existence
of that row as successful processing without checking `processed` or retrying.

An isolated verified-provider seam exercises the real `handleWebhook`: first
RPC error → 401 with an unprocessed inbox row; recover the RPC and redeliver the
same event → 200 “Already processed”, still one RPC invocation, still
`processed:false`, answered session still active. The new drainer expires only
unanswered calls and cleans only terminal rows, so it does not repair this answered
call. This retained webhook receipt weakness is now on the new lifecycle path;
no real provider outage or webhook was generated.

Server: distinguish receipt from completion; durably retry unfinished events,
mark processed only after the transition commits, and separate signature errors
from processing failures. Prove transient RPC failure, same-event redelivery,
concurrent duplicate delivery and terminal timestamp/event uniqueness. Keep the
existing signed-webhook boundary and provider cleanup retry intact.

## Exact-source CI gate

Fresh GitHub job metadata and decoded failure logs confirm **8/10 required jobs
green**, one configured schema skip, and raw release gate false on 9b58627c.
Both failing logs contain the exact checkout SHA.

- [Frontend Lint And Build](https://github.com/iamnaym0ri/rora/actions/runs/41964552450/job/127038420819): 9810/9813 freeze. Two W26 handler hash fields plus the Command Panel two-GET inventory differ from the server-only client tree. Lint was skipped after build failure.
- [Legal Artifact Integrity](https://github.com/iamnaym0ri/rora/actions/runs/41964552501/job/127038420529): exactly 11 client source mismatches, no backend mismatch.

These match the server's disclosure. No new exception has been granted for this
runtime-changing head; the old b1e666f7 and bindings-only 8044e7af decisions are
not a blanket waiver. Coordinator must disposition these exact source-only
failures for the corrected source, or the source must satisfy its required CI.
Do not weaken a guard, copy client files onto the server branch, or spend hosted
minutes repeating a known fold mismatch without a decision. Combined client and
release sources each still require every required job green. This is a release
gate, not a third invented product defect.

## Accepted evidence and limits

C/source: 15 product/test paths changed. No shared-client, native, workflow,
portal or embed-worker changes; migrations 31–37 are byte-identical. Prior W10,
W05, W06, W09, W22 and W24 passes carry by identity. No general re-review.

C/input: all **10/10** dispatch artifact hashes verified from fetched d3def3967.
All **357/357** source bindings match exact server or pinned Android Git bytes;
**24/24** requested client bindings match. Exactly four client plus three server
binding values changed; other legal metadata is unchanged, activationAllowed
is false, and all three Vercel deployment guards remain false. Independent
comparison reproduces exactly 11 server-only client mismatches. Source/receipt
and all reviewed runtime bytes were checked by hash. See inputs-verified.json.

I/source-fixture: **3/3 reviewer probes reproduce the defects**, not correctness
passes. **82/82** existing tests in five focused call suites pass locally. Local
Node22.23.3 uses the existing review dependency cache: pg8.17.2 and LiveKit2.15.0
match the lock; Vitest4.1.11/Zod4.3.6 differ from lock4.1.12/4.6.7. This local
fixture result is not represented as an exact-lockfile CI run. The exact-head
hosted whole-backend suite is independently observed green; server receipt
reports295files/4621tests and final90focused tests. No local build or dependency
installation was done.

I/disposable-DB: the exact candidate `callLifecycle225.pgproof.mjs` and SQL ran
with only the launcher replaced by the existing local PostgreSQL adapter.
**13/13 passed on PostgreSQL18.4**: service-role reads and RPCs, denied anon/auth,
30s+60s boundaries, creator-not-answer, keyed replay, create rollback, both
join/expiry lock orderings, parallel create, history authority, worker retry,
direct/group leave, negative deadline control, and rollback preservation/reapply.
The server's PostgreSQL17 proof and its exact hash carry separately. The local
cluster was stopped and its disposable directory removed. No production SQL.

C/migration38: SQL hash976713650cc912919e1bd2a33b7b55bc69bbce563eb5244586d6b1bc6d80723e;
rollback hashfcd5052bc47cde9b86902ccc4874911794a0a1b5d57bcd4b012cffb6cdc61dba.
Eight nullable columns, five indexes, three service-only SECURITY DEFINER RPCs;
no new table/backfill/table-RLS/table-grant change. Call admission/termination is
sensitive. Session row lock precedes DB-clock read. Apply order after31–37,
before new API, ACCESS EXCLUSIVE lock with5s timeout and ordinary indexes are
truthfully documented. Rollback revokes the new RPCs after restoring the old API
and stopping the drainer, preserving rows/events/timestamps; it does not promise
that old code preserves new expiry semantics. D-066 new-table criterion N/A;
disposable service-role SELECT/EXECUTE was exercised. Runtime/catalog verification
at the later release grant remains required.

C/live-catalog evidence only: inspected the server's rora_audit_ro READ ONLY
receipt and query text, including25columns/10constraints/11indexes/58grants/
2policies. Existing constraints agree with the relevant proof schema. This is
review of recorded server evidence, not a fresh iMac production read. No live
migration or provider behavior is certified.

## Preservation and next step

Server corrects743/744 and republishes one coherent delta with tests and exact
source evidence. Coordinator dispositions the source-only CI gate. Android
then incorporates the reviewed lifecycle contract with frozen intent identity;
no call UI integration, provider or phone approval is given by this review.

The separate722/742 account28 text-only post receipt and reconciliation remain
unresolved. Android#2012 records partial client fixes WEB461/462; this server
source explicitly does not implement the missing receipt/reconciliation.
No phone was accessed this turn. Last-known installed3863279d/native d2c298e7,
all10 original recovery rows plus the uncertain sweep draft, remain as #2009.
Do not resend, discard or infer nonreceipt; exact caption/time are in context
and social-ledger.md. No social action or ledger mutation this turn.

MAIN UI TOUCHED: none. Skills used: none applicable to this source-only review.
No product edits, production write/deploy/environment change, phone build/install,
store action, user email, call, real child-safety input or forbidden file read.
Five inherited untracked paths preserved. Only iMac reports/evidence are committed.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/imac/context.md at the containing
review documentation commit; the relay handoff supplies the exact commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-9b58627c.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-9b58627c/
