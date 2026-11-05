# W18: durable call lifecycle and conversation history

Task `server-contract-request`, execution `server-mw2zew96-wmfyf`, PLATFORM-SWEEP r3.
Exact pushed source: `9b58627cc71850960661e893f1dcbdde62f55570`.
Review base: `8044e7af4f58e2b58dd885aa93c780051d4f28c8`. Working base:
`3626b4e8404f8c10240f360583fdb64d0101fd1e` (intervening server documentation only).
Requested by Android #2012, exact fetched source
`70132ce91ab4231cf6ec973d8f3f53a9342a52be`. The coordinator approved calls and binding
refreshes in this turn. No deployment, production SQL write, environment change,
user email, phone interaction, client or native edit occurred.

## Result and client contract

PS-FUNC-API-105/106 are **implemented, fixed-unverified**: ready for independent
review, not a live or phone pass. PS-3.25 remains **in_progress**.
The full additive contract is `contracts/call-lifecycle-225.json`, version
`call-lifecycle-2026-11-05.1`, extending walkthrough .17 and existing calls .15/.16.

For new threaded voice/video calls, creation persists one start, a 30-second
ringing boundary, and a further 60-second waiting boundary. PostgreSQL owns time
and state. Creator autojoin is not an answer. The first authorized counterparty
join sets the answer timestamp in the same transaction as admission, under the
same row lock used by expiry. Time is read after acquiring the lock. A join at or
after the unanswered deadline is refused without a participant write. Once
answered, the existing direct/group leave/end rules apply; the unanswered timer
cannot terminate that call. Reconnects and process/device suspension do not reset
any deadline. Background expiry uses database time, not the API host clock.

The scheduler drains up to 100 due calls per tick through a service-only RPC.
Concurrent workers use SKIP LOCKED plus the same transition fence. Terminal
state, timestamps and expiry event are written once. LiveKit room cleanup has a
separate durable pending marker and retries; a cleanup failure does not invent a
successful provider disconnect. Lazy state/active/token/join reads use the same
expiry transition. Provider room-finished before any answer does not shorten the
90-second period. No call-media recording, transcription, compositing or moderation
was added; setup and token contract retained, E2EE disabled.

The client must freeze one UUID `operationId` before the first create transport
and preserve it through an unknown result. The same actor/key returns the same
call, including after it ends. A different target with that key is 409. Another
intent encountering an active conversation call receives 409 with the authorized
existing session; stop that rejected create and offer its normal Join action.
**Unkeyed old clients remain compatible, but unknown unkeyed creates are not safe
to retry after the active call disappears.** A new key denotes a deliberate new
call, never recovery. The server cannot deduplicate a fresh intentional key by
guessing that the user meant an earlier call.

`GET /rora/main/calls/state?sessionId=…` returns one authorized call card.
`GET /rora/main/calls/history?scope=…&threadId=…[&verseKey=…]` returns stable newest-id
keyset pages, default 30/max 50, with an opaque cursor. Cards contain identity,
caller reference, timestamps, active/ended state, nullable duration and current
join eligibility. They contain no provider credential, provider room or operation
key. One canonical card is keyed by sessionId, never a fabricated message. Duration
is elapsed start-to-end including ringing; it is not connected talk time. Legacy
answer timestamps remain unknown/null. No history backfill or second copy exists.

Each read retains current conversation membership, blocks and minor rules, plus
call creator/peer checks. Former Verse creators are also checked even if no longer
active participants. Existing restrictions remain silent-delivery/read-marker
semantics: this read does not write messages, unread state, presence or notifications.
Join/token recheck their existing authority; a history `canJoin` is not a grant.
New state/history queries are validated, rate limited through the existing limiter
(180/30 per minute per account), and returned private/no-store. Missing state has
`replayAllowed:false`; unavailable history has `available:false`. An empty active
lookup never proves a create was not received. Existing generic authority denials
remain fail-closed without exposing age/block details.

## Migration 38 and release grant entry

Sensitive: new call admission/termination serialization and three SECURITY DEFINER
functions, executable only by `service_role`. No new table, existing row backfill,
existing table grant/RLS change, destructive operation, dependency or environment
variable. Eight nullable columns preserve legacy rows; five indexes support
operation identity, due work and history. Apply **after migrations 31–37 and before
the new API**. All 31–37 artifacts remain unchanged. Worker order from the prior
2.2.5 proposal still applies; this change needs no embed-worker change.

| Artifact | SHA-256 |
| --- | --- |
| `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-05_38_call_lifecycle.sql` | `976713650cc912919e1bd2a33b7b55bc69bbce563eb5244586d6b1bc6d80723e` |
| `backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-05_38_call_lifecycle.rollback.sql` | `fcd5052bc47cde9b86902ccc4874911794a0a1b5d57bcd4b012cffb6cdc61dba` |

The transaction takes ACCESS EXCLUSIVE on call_sessions before alterations and
regular index creation; lock timeout is 5 seconds. No online/concurrent-index
claim. At the owner grant, inspect table size and active transactions first;
apply reviewed bytes only, stop on timeout or catalog discrepancy. Verify all
columns/indexes/function definitions, service-only EXECUTE, existing RLS/grants
unchanged, and PostgREST schema reload before the API deploy. Use the existing
guarded SHA release method, only under the later owner grant. No production
migration was applied here.

Data-preserving rollback: restore the previous reviewed API and stop its new
lifecycle drainer first, then execute the lock-first rollback. It revokes all three
new RPC entry points and retains every column, index, row, event and timestamp.
There is no DROP/DELETE or lossy conversion. Reapplying restores service access.
Old runtime ignores extra columns. Rollback stops v2 expiry handling, so inventory
active v2 calls and provider cleanup with the operator first; do not imply old
runtime preserves the new expiry guarantee.

D-066: **no new table**, so the new-table criterion is N/A. Nevertheless the proof
executes the real functions and reads calls through `SET ROLE service_role`, not
only admin catalog reads. Anon/authenticated EXECUTE is denied on all three RPCs.
At grant record a backend-runtime SELECT of the new columns with `LIMIT 0` and
function privilege checks without running mutating functions on real sessions.

## Evidence and verification

All evidence is under `evidence/release-2-2-5-call-lifecycle/`.

- **C/live catalog only:** dedicated `rora_audit_ro`, one repeatable-read READ ONLY
  transaction followed by ROLLBACK. `catalog.mjs` and `catalog.json` record every
  query, names and definitions only: 25 columns, 10 constraints, 11 indexes,
  58 grant entries, 2 policies. No personal rows, values, call or account activity.
  The earlier information_schema grants query returned zero because of audit-role
  visibility; the final query uses pg_class ACLs and records the actual 58 grants.
- **I/disposable PostgreSQL 17:** `callLifecycle225.pgproof.mjs`, 13/13 including
  its parent test. Real migration/functions and service handlers with synthetic
  provider and authority seams. Main/Verse direct/group; host-not-answer;
  immutable repeated-key deadlines; changed-target conflict; expired-key replay;
  failed create rollback then same-key recovery; answer/expiry races in both lock
  orders; concurrent creators; admission denial; authorized paged history; no
  provider fields; background expiry/restart and pending provider retry; existing
  direct/group leave; negative control removing the deadline fence; preservation
  hash across rollback, role denial and reapply. All containers stopped by helper.
- **I/isolated regressions:** 90/90 in six focused files after the final call changes.
  Existing minor follow, block, hangup, setup, readiness assertions retained.
  The two pre-v2 authority/legacy suites now have an explicit legacy-create RPC
  fixture; they still test real handlers/rules, not v2 SQL. Real v2 SQL is covered
  separately above. The PostgREST test subset now faithfully supports exact count,
  neq and NULLS FIRST needed for the real service proof; assertions were not removed.
- **I/full backend:** 295 files, 4,621 tests passed with the CI synthetic database
  environment (closed local port). The earlier run omitted those fixture variables
  and failed imports; retained as `vitest-missing-fixture-env.txt` and diagnosed in
  `import-diagnosis.txt`. It is not presented as a product regression or pass.
  Final narrowly changed authority/no-store/drainer paths were then rechecked by
  the 90 tests and disposable proof; exact final hosted suites are reported below.
- **I/syntax and release gate:** backend syntax command and ciGate tests pass.
- **C/I/bindings:** nine supplied Android artifact hashes, 24 requested bound hashes
  and 163 inventory hashes match exact fetched Git bytes. Exactly four client
  bindings plus the three changed server-bound files refreshed. All other manifest
  metadata is unchanged; activationAllowed=false. Actual legal artifact guard with
  exact pinned-client bytes passes 357/357; old-manifest negative fails seven changed
  bindings. Server-only checkout fails exactly eleven client paths, no backend path.
  The four unchanged legal activation readiness issues remain unresolved.
  After hosted frontend failed on source-only freeze differences, the unchanged
  peer scanner ran against exact Android70132 bytes:9813/9813 freeze,18 operations,
  120 share cases and69 room cases passed; no client file was written.

Full hosted CI is requested by a final source push without `[skip ci]`; no workflow,
freeze or legal guard was changed. The subsequent `ci-exact-head.json` receipt and
handoff name each exact-head job outcome. The known source-only client binding/freeze
mismatches do not constitute a new CI exception or an all-green release claim.
Both combined client-source and release-source still require every job green.

## Exact-head hosted CI receipt

Source `9b58627cc71850960661e893f1dcbdde62f55570`, checked 2026-11-05T04:00:35.291Z. **8/10 required jobs pass; raw evaluateCi=false.**

| Required job | Result | Job |
| --- | --- | --- |
| Backend Syntax Gate | success | [127038420571](https://github.com/iamnaym0ri/rora/actions/runs/41964552450/job/127038420571) |
| Frontend Lint And Build | failure — freeze9810/9813: two W26 handler fields and two GET entries awaiting client incorporation | [127038420819](https://github.com/iamnaym0ri/rora/actions/runs/41964552450/job/127038420819) |
| Admin Control Plane | success | [127038420879](https://github.com/iamnaym0ri/rora/actions/runs/41964552450/job/127038420879) |
| Protected Data Codec | success | [127038421087](https://github.com/iamnaym0ri/rora/actions/runs/41964552450/job/127038421087) |
| Tracked Source Secret Guardrail | success | [127038419924](https://github.com/iamnaym0ri/rora/actions/runs/41964552495/job/127038419924) |
| History Secret Scan | success | [127038420149](https://github.com/iamnaym0ri/rora/actions/runs/41964552495/job/127038420149) |
| Security Node Suites | success | [127038420041](https://github.com/iamnaym0ri/rora/actions/runs/41964552501/job/127038420041) |
| Backend Vitest (whole suite) | success | [127038420411](https://github.com/iamnaym0ri/rora/actions/runs/41964552501/job/127038420411) |
| Embed Worker Proofs | success | [127038420523](https://github.com/iamnaym0ri/rora/actions/runs/41964552501/job/127038420523) |
| Legal Artifact Integrity | failure — exactly11 source_mismatch client paths, no backend mismatch | [127038420529](https://github.com/iamnaym0ri/rora/actions/runs/41964552501/job/127038420529) |

Public Schema Exposure Gate is the configured skip, not a required pass. Both failed jobs executed their checks; this is not an account-level pre-step stop. Workflow/guard bytes are unchanged. Job log excerpts are in `ci-failures.json`; full job links above are authoritative. Exact peer freeze9813/9813 and legal357/357 pass, but neither is substituted for all-green combined hosted CI. No new server-only CI exception is claimed.

The read-only release token could read runs/jobs but check-run annotations returned403; GitHub connector job logs provided the exact failure details. No credential or permission change was attempted.

Additional untriaged signal, outside this call change: frontend npm ci reports12 vulnerabilities (9moderate,3high) on the unchanged client lockfile. Advisory identity/applicability was not investigated here; Android/coordinator should triage before release. No dependency edit or new vulnerability closure is claimed.

## Remaining work and preservation

Android incorporates the reviewed delta once, consumes the lifecycle/history
contract, preserves a call intent key, then performs an intact build and full
hosted CI. A later cumulative binding request may be needed when client bytes
change. The iMac reviews only this delta from 8044e7af and runs scheduled parity
under its own gates. No real call, provider or installed-device behavior was tested.
Existing issued-token/provider enforcement limits from .15 carry; no new encryption
claim or enablement.

The separate #2012 generic text-only post receipt request and account-28 timed-out
create reconciliation (722/742, WEB461/462) were not in the coordinator's listed
call implementation scope. They remain unresolved for coordinator scheduling.
Preserve that draft/key and UNKNOWN outcome; do not resend or delete by inference.
No report, finding or phone-parity closure is inferred from this source.

Earlier assembly remains held pending its exact coordinator input/release note.
PS-3.25 remains in_progress, 105/106 fixed-unverified. MAIN UI TOUCHED: none.
SWEEP-SOCIAL ledger delta: 0; no reversal. Skills used: none applicable; no subagents.
All three Vercel deployment guards and activation=false preserved. No main or
production-pin push; production reads limited to catalog above. No release
credential in backend .env was read. Protected photos/events and closed recovery
proofs preserved; no forbidden replay, phone, network, account or user-email action.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at the handoff's
exact documentation commit. Complete paths:

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-call-lifecycle.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/call-lifecycle-225.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-call-lifecycle/
