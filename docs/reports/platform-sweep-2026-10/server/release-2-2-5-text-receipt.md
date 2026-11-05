# Release 2.2.5 — reliable generic text-post create (722)

Task `server-contract-request`, execution `server-mw32gs5s-3mbbn`, input Android
#2024 / `56f4f49e-08ef-4faf-a493-40f77fd9a3a8`. Product base
`a6e9cceba7fad9784e489aa97193cf8bfaa54f28` (iMac PASS #2023), worktree checkpoint
`16e93db74c018617f2d271275f9034e71b9dc10f`. Exact Android
`99c751c4a103304497535f0375abab347ddc1188` fetched from origin; six supplied
artifact SHA256s verified in `evidence/release-2-2-5-text-receipt/inputs.json`.
The input requests ONLY722; no call follow-up or client binding refresh.

Product source: `c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e`, pushed to guarded `server/platform-sweep-22-r`
without `[skip ci]`; only this branch triggered full CI.

## Result and limits

PS-FUNC-API-109 supersedes PS-FUNC-IOS-722 and PS-FUNC-WEB-461 for the duplicate
create class: implemented, proposed fixed-unverified. The old real handler creates
two posts with the same key; the regression fails on reviewed a6e9cceba with
`expected length1, got2`. The new handler and real writer return one post and
its authorized current status. This is source/fixture/disposable-DB evidence,
not an installed or live result. Original account28 create reconciliation,
PS-FUNC-IOS-742 and phone parity remain separately scheduled; preserve its
unknown draft, key and payload. No retry, cleanup or account28 production read
was performed in this turn.

Contract: `contracts/text-post-receipt-225.json`, version
`verse-text-post-2026-11-05.1`. Real response fixtures:
`backend-logic/tests/fixtures/textPostReceipt225.json`.

- Existing POST `/verses/aesthetic/posts/create`, same multipart meta and aliases,
  now honors `Idempotency-Key` for generic text-only creates. No header preserves
  the old behavior; Reader/media/staged routes retain their own contracts.
- GET `/verses/aesthetic/posts/operations/:operationId?verseType=...&verseId=...`
  rechecks current account/persona/Verse authority and the normal contact,
  privacy, reader, lifecycle/moderation and age/content projection guards.
- Account/key transaction locking plus atomic post/receipt commit prevents
  concurrent/late/restarted requests from producing a second post. A committed
  identity rejects changed body, persona or target. Refusal consumes it too.
- Unknown includes in-flight, rolled-back, never-received and historical writes.
  It never proves absence. Client recovery is status-only and bounded; keep the
  original operation, no blind resend/new UUID/cancellation/replacement.
- Committed answers contain the current normal author projection, or only the
  original ID if unavailable/deleted. Held own posts retain normal projection;
  no review/scan status is exposed. Client retires only the matching original
  operation/snapshot; a newer draft survives.
- Recovery lasts30 days. The compact identity/HMAC/target/persona/outcome fence
  remains until account erasure, preventing deletion/expiry from reopening a
  key. No draft text/body/media in this ledger. Account deletion explicitly
  purges it; the account FK also cascades and rejects late orphan insertion.

The existing publication gate, private and minor restrictions, rate limit,
request parsing and service signatures are preserved. This adds one optional
writer argument and a service-only RPC. Calls, E2EE OFF, workflows, dependencies,
client/native source and migrations31–39 are unchanged. MAIN UI TOUCHED:none.

## Evidence

I/source-fixture:17 new tests execute the actual create/status handlers, writer,
HMAC identity and projection orchestration with synthetic DB/authority seams.
They cover lost response, old unkeyed negative, changed body/target/persona,
foreign account, late first, current access loss, each read guard, held own
projection, refusal, deletion, expiry, malformed/unavailable and all response
fixtures. Reader replay: 25 tests carry on the touched writer (focused 42 total).

I/disposable-DB:13 checks on PostgreSQL17 using exact migration40, including
runtime `service_role` SELECT/execute (D-066), denied anon/authenticated,
post/receipt/publication-trigger transaction, both concurrent lock orderings,
late first, conflict, refusal race, rollback/restart, injected post and receipt
failures, deletion/expiry fences, forged payload/media denial, distinct-key
negative, account erasure and data-preserving rollback. Publication trigger in
this small proof is synthetic; unchanged production moderation trigger proofs
carry. No provider or production mutation.

I/local:whole Vitest: 297 files/4,656 tests green before the final response-fixture
and alias tests; final focused 42 tests verify those too. ciGate 11 tests, syntax and
whitespace pass. Exact-head hosted whole-suite result is recorded below.

C/integrity:three touched existing server bindings refreshed (accountDeletion,
verseController, verseService); no Android binding values changed.357/357 exact
with pinned Android99c751c4 bytes through the actual legal guard; old manifest
negative exactly those 3 server paths. Server-only tree still has the 11 inherited
client mismatches. `activationAllowed=false`; other release metadata unchanged.
All 24 cumulative Android requested hashes match their exact Git blobs and the
manifest (peer-bindings.json). No client files copied, no guard bypass. Combined source/release must pass all CI.

## Migration40 — prepared, NOT applied to production

Sensitive/pre-approved: new durable per-account operation identity and retention,
account-erasure FK/manifest, new table RLS and service-only RPC. No rewrite,
backfill, row deletion, destructive type change or new environment variable.

SQL SHA256: `f1c4f64045bd7f180a686431b792e7e0ab92e92700c705e50490ea98152b37bd`.
Rollback SHA256: `8a724aa4c01bfce29ac42d52be5af24d2a0233981ff6e638febbb3c81df70bc5`.

Exact files/SHA256s and verification instructions are in
`evidence/release-2-2-5-text-receipt/migration.json` (this report's companion).
Apply `PLATFORM_SWEEP_2026-11-05_40_text_post_receipt.sql` after 39 and before the
new API in the owner's granted release. Unchanged31–39 ordering carries. New
`verse_text_post_operations` has account/key primary key, outcome checks,
account FK, RLS/no client policies; service_role has SELECT/DELETE and commit RPC
EXECUTE. No direct service INSERT/UPDATE or client access is granted. Existing
post table triggers remain in the atomic insert. New table/catalog/FK locks,
5s lock_timeout; runtime lock is per account/key, no global queue/backfill.

Prerequisite read: live catalog shows rora_posts 29 columns/11 triggers and the
rora account primary key; new table absent. `get_verse_post` returns the owner's
Verse row, so it is suitable for this recovery projection. Schema/function
reads were through dedicated audit role, BEGIN REPEATABLE READ READ ONLY,
rolled back; SQL/results are in catalog.json and authority-catalog.json.
Initial information_schema reads returned 0 columns/0 tables because this audit
role has no table access; replaced with pg_catalog queries, not interpreted as
missing schema. Those initial queries are also recorded in query-log.json.
No personal rows, codes, tokens or secret values were read.

At the owner grant: verify migration 39 receipt, exact 40 SHA, expected prerequisites,
apply 40 once; read columns, constraints/indexes, RLS/no client policy and grants;
execute `SELECT count(*) FROM public.verse_text_post_operations` through the
backend's actual runtime identity and record D-066. Verify the new API route and
read-only unknown outcome using an unused synthetic UUID on an owner-controlled
existing Verse. No user email. Any actual test post requires the batch's phone/
social authorization and reversal ledger. Nothing here authorizes production.

Rollback: stop/drain keyed text creates first (do not route frozen keyed creates
into the old unkeyed handler). Run the lock-first rollback: ACCESS EXCLUSIVE on
new receipt table, revoke only commit RPC EXECUTE, preserve every post/receipt/
fence, read permission and erasure DELETE. No data loss/backup-dependent step.
Retained state can be reenabled by reapplying reviewed 40. Ordinary API rollback
alone cannot safely accept pending keyed-text submissions without that gate.

## Exact-source hosted CI

All three runs on `c6294d6fa6cbcc7a521a6ee39af845fe4b9f746e` completed: **8/10 required
jobs green**, two disclosed failures and the configured schema-gate skip. Whole
backend: **297 files / 4,658 tests pass** on the exact source (job checkout SHA
verified). No account-level/billing failure. The raw `ciGate` result is false.

| Workflow | Job | Conclusion |
|---|---|---|
| Rora Baseline Checks (41972610802) | [Admin Control Plane (127064080236)](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064080236) | success |
| Rora Baseline Checks (41972610802) | [Protected Data Codec (127064080405)](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064080405) | success |
| Rora Baseline Checks (41972610802) | [Frontend Lint And Build (127064080554)](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064080554) | failure |
| Rora Baseline Checks (41972610802) | [Backend Syntax Gate (127064081335)](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064081335) | success |
| Rora Baseline Checks (41972610802) | [Public Schema Exposure Gate (127064081632)](https://github.com/iamnaym0ri/rora/actions/runs/41972610802/job/127064081632) | skipped |
| Secret Scan (41972610810) | [History Secret Scan (127064080379)](https://github.com/iamnaym0ri/rora/actions/runs/41972610810/job/127064080379) | success |
| Secret Scan (41972610810) | [Tracked Source Secret Guardrail (127064080761)](https://github.com/iamnaym0ri/rora/actions/runs/41972610810/job/127064080761) | success |
| Rora Backend Suites (41972610634) | [Embed Worker Proofs (127064079664)](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064079664) | success |
| Rora Backend Suites (41972610634) | [Legal Artifact Integrity (127064079949)](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064079949) | failure |
| Rora Backend Suites (41972610634) | [Backend Vitest (whole suite) (127064079960)](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064079960) | success |
| Rora Backend Suites (41972610634) | [Security Node Suites (127064080004)](https://github.com/iamnaym0ri/rora/actions/runs/41972610634/job/127064080004) | success |

Frontend failure is exactly9810/9813: W26 inventory `handlerBodyHash` and intent
`bodyHash` expect7d353fa49e5130b6 but server-only client has3f10b2590b1914b6;
`sheets.commandPanel.http` lacks GET `/verses/:x/content-policy` and
GET `/verses/showcase/public/:x/wall`. Legal failure is exactly the11 inherited
client-only hashes listed in ci-failures.json, matched against the local actual
guard; zero server mismatches. Both failing-job checkout logs name this source.
No unrelated test/code failure, workflow/guard change or client copy. Coordinator
must disposition these failures for THIS exact server source; prior-source
exceptions are not a blanket waiver. Combined client/release must pass all jobs.

The evidence folder contains ci-exact-head.json (all jobs/steps), ci-failures.json
(exact relevant log lines), ci-disposition.json and hosted-vitest.json. The
read-only token cannot access check-runs (403, as before); Actions run/job reads
and connector job logs provide the evidence. No rerun or account setting change.

## Handoff

Android: after iMac review, integrate this versioned status contract once; retain
frozen account/target/key/body/draft correlation and unknown-state preservation;
then ordinary guarded build and full all-green combined client CI. iMac: review
only a6e9cceba..new source and touched surfaces; prior743/744 PASS carries by
identity. Coordinator separately dispositions account28 reconciliation and the
Android dev-toolchain audit (omit-dev0, full3high/9moderate per input; unchanged
lockfile). No runtime dependency update was requested here.

Skills-used: none applicable. No subagents, phone/install/social/call/video,
production write/deploy/env or user email. Three Vercel guards remain false.
Full resume state: `docs/reports/platform-sweep-2026-10/server/context.md`.

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/release-2-2-5-text-receipt.md
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/contracts/text-post-receipt-225.json
/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-text-receipt/
/home/iamnaym0ri/projects/rora-main-b4/backend-logic/tests/fixtures/textPostReceipt225.json
