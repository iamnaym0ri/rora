# PLATFORM-SWEEP r2 — server delta review, 35a36bb9

**Verdict: changes-required / server-review** on exact source
`35a36bb9b3fb7e21618c02456b04a4e56d2aa4c5` (#1240). The outstanding
PS-AGE-API-031 corrections A and C are addressed on source. Two P1 items still
need corrections: registration ordering under PS-AGE-API-903, and the new
upload-recovery contract under PS-FUNC-IOS-717. Previously accepted subsets carry.

Task `imac-review-server`, execution `imac-mvu7dz9y-nohlq`; input
`7006cf39-1cc9-46e1-b961-309e668cd3e0`. Delta from
`7d5d944b3b9b56ff5f13778de2a03ded25214138` / changes-required #1220,
including previously unreviewed `8948152e` (§17) and `4b36f01d` deploy docs.
Exact source fetched and extracted under the managed worktree. Newer server-work
`c68a7c29` and `1b9ad148` is outside this verdict. No product changes.

Criteria: owner-approved Part 4 §§4/16-1–3/16-8 and decided 717, pinned
29 October 2026; ASVS 5.0.0 L2 and MASVS v2.1.0. This checks the decided
behavior, not the current legal state list or unresolved school-hour windows.

## 1. Corrections required

### D. PS-AGE-API-903 — an earlier renewal can put its generation back

**C/source:** `backend-logic/pushArch/pushInstallationModel.js:60` allocates
the generation before its database write. `touchAttachment` at line 349 writes
that stamp under account, attachment revision and session label only. Ordinary
same-session renewals do not change the attachment revision
(`pushRegistrationService.js:500`). The new zone writer at model line 689 checks
the generation correctly, but the registration write can regress that generation.

**I/fixture:** `reviewerPushRenewal.mjs` runs the real renewal model, zone writer,
zone reader and dispatcher. Start with one live account/session/installation.
Pause A after it allocates its older generation, before its update completes.
Let newer B renew the same binding and record Los Angeles. Resume A: its update
still matches, overwrites `last_seen_at` with the older value, and its delayed
Tokyo zone now matches that value. The real dispatcher accepts the minor's push
at the fixture instant when Los Angeles is 05:00 and Tokyo is 21:00.

One defect assertion test passes. The database boundary is memoryTables with an
explicit delayed completion; the provider is a recorder. No real push, minor,
phone or production traffic. This is distinct from the now-correct sequence
where both registration writes have already finished and only A's zone write
is delayed. The author's PostgreSQL/PostgREST proof covers that latter sequence.

**Required:** enforce registration ordering in the database write itself, or
make registration/zone updates atomic with equivalent stale-write protection.
An older renewal must not restore its generation after a later registration.
Keep account/session binding protections and queued-delivery semantics. Cover
overlapping same-binding renewals through dispatch, including a newer zone-write
failure, alongside the existing delayed-zone proof. This completes the same
open D request; no duplicate finding ID.

### U. PS-FUNC-IOS-717 — recovery states overstate cleanup and omit a retry handle

**C/source:** `verseArch/resources/verseResourceService.js:1380` returns `absent`
for `cleanup`, `cleaned`, and expired `reserved`/`stored` stages. The new
`contracts/upload-status-contract.json` says `absent` means the server holds
nothing and the same upload key may be retried. Expiry is not proof of deletion:
`shared/stagedMediaUpload.js:154` leaves a claimed stage pending after removal
fails. `MEDIA_SAFETY_2026-10-06_15_stage_lifetime.sql:40–52` sets `cleanup` before
removal, with a retry lease, and can retain expired stages during open admission.
`2026-09-10_user_media_staging.sql:34` rejects expired/cleanup/cleaned key reuse
with `media_upload_expired` (410).

**I/fixture, first reproduction:** invoke the real cleanup worker with a failed
storage-removal boundary. It reports one claimed, zero completed; the fixture
object remains and the stage remains `cleanup`. The real status service answers
`{ok:true,state:"absent"}`. Its current tests explicitly endorse this false
absence, so a passing suite does not establish the contract's claim.

**C/source + I/fixture, second reproduction:** line 1361 returns a deleted
Resource as `discarded/retry_required` without its Resource ID. Create and
discard through the real service with removal failure, then recover using only
the upload ID: the status answers `retry_required` but supplies no handle for
the documented `DELETE .../media/:resourceId` retry. That is precisely the
lost-receipt case the new endpoint serves. A client that retained an earlier
Resource receipt can retry; a client recovering with only uploadId cannot.

Both reproductions pass in `reviewerUploadStatus.test.mjs`. Storage and registry
RPC boundaries are fixtures, not an actual bucket or live SQL. The cited SQL
independently establishes the stage lifecycle and expired-key refusal.

**Required:** distinguish verified absence from pending/failed cleanup and
expired non-replayable attempts, and align the client instructions with the
actual 410 behavior. A discarded upload whose cleanup is retryable must provide
an authorized cleanup handle, or a documented server-owned recovery mechanism
that does not ask a receipt-less client to invent a Resource ID. Preserve the
same-upload identity and status-first recovery. Test failure and restart/lost
receipt cases, including a retained cleanup stage.

The exact old upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6` is a separate fact:
the server's read-only reconciliation records no registry row, Resource, Work
reference or staged image for that coordinate. That evidence is accepted as a
server-provided live read. It does not justify the general `absent` mapping.
The iPhone's retained local draft still needs Android's discard flow; it was
not opened or erased in this review.

## 2. Accepted delta and carried evidence

- **031 A:** `accountAgeSignalService.js:192` now revises each imported
  revocation with the same compare-and-swap discipline as ordinary reports.
  The two independent prior race fixtures, with only their final assertions
  changed to require protection, pass on disposable PostgreSQL 18.4 using two
  runtime-role connections. Concurrent reports preserve revocation; a report
  racing a failed importer hold re-establishes the hold. The candidate's 11
  sequence checks also pass. **A is addressed on source.**
- **031 C:** the protective hold is in the account creation INSERT
  (`authOnboardingModel.js:311`), selected before either completion route creates
  the account (`authOnboardingService.js:616,772,1274`). A failed signal store
  answers 201/pending with the account still held. Real completion, legal
  acceptance and authorization fixtures confirm that legal recovery cannot
  remove the hold. Adult/no-evidence recovery keeps it; only qualifying stored
  protection releases `store_signal_unrecorded`. **C is addressed on source.**
  This does not close the full 031 workstream or certify Apple provider behavior.
- **903 partial:** generation-bound zone writes and microsecond comparison
  correctly reject a delayed zone after a completed newer registration. Carry
  this accepted subset; D above concerns the preceding renewal write.
- **902:** birthday updates remain conditional on both missing birthday forms
  and no eligibility hold. An already-set birthday returns the explicit 409
  `birthday_locked`, preserving the stored value. Targeted tests pass.
- **717 authority:** status route is GET/no-store, authenticated, rate-limited,
  and requires the Verse owner at the runtime layer. IDs remain namespaced by
  account/persona; failed reads return 503. Existing upload/discard write paths
  and deterministic key derivation are preserved. Only U above needs correction.
- **011/901/905/057:** added contracts are explicitly future shapes, not claims
  of implemented held delivery, geography gating or minimum-version enforcement.
  Held-text release requires current authority; country headers require G-0;
  app version remains compatibility information, not authorization. Carry those
  limits. These IDs do not become verified through this review.
- **4b36f01d:** deploy-verification docs consistently bind the read-only catalog,
  D-066 and health receipts to release 1 R662e3cf2 and describe the then-idle
  known-content state accurately. Later successful phone receipts #1243/#1247
  are already published. No new production read or release verdict here.
- No migration changed in this delta. Prior 07/08/09 sensitivity, rollback,
  disposable proof and release-order requirements carry. Apply them through the
  final owner-granted release; this is not live schema verification.
- The exact combined binding basis is this backend plus Android `ad5b1884`.
  Independent hashes match all 349 source bindings; `activationAllowed=false`.
  This is a binding check, not a combined product build or legal activation.

## 3. Verification and limits

Evidence directory: `evidence/server-review-35a36bb9/`.

| Proof | Result |
|---|---|
| Exact candidate Vitest, 10 focused files | 135/135: age signals, both signup recoveries, birthday, revocation route, legal boundary, minor contracts and Showcase status |
| Exact candidate Node, 5 push suites | 135 unique tests pass across runs. Initial run: 134 passed, one cancelled when an unref'ed timeout left no event-loop handle. That unchanged registration suite passes 49/49 with a test-only keepalive preloader. |
| Candidate ageSignalSequences, real service + migrations 07/09 | 11/11 on local disposable PostgreSQL **18.4**, SQL subset adapter, two service_role connections |
| Independent prior importer races, expected protections | 2/2 on the same disposable engine/adapter; prior defect assertions at b1546f84 are the negative control |
| Reviewer remaining defects | 1/1 renewal/dispatch reproduction; 2/2 upload cleanup/recovery reproductions |

The adapter replaces only disposable-Postgres startup. The candidate's receipt
labels its requested Docker image `postgres:17`; local evidence separately
records the actual engine 18.4. No local PostgREST or container-version claim.
The server's 17/PostgREST results are supporting author evidence only. Disposable
clusters are stopped and removed. Tests use synthetic accounts, mock signals
and local fixture configuration; no production env file was copied or loaded.
Initial missing-local-config test imports were rerun with explicit loopback
fixture settings. No production values or provider calls appear in the evidence.

No phone flow, build, install, store action, production write, deploy, migration
application or environment change. No social action; the ledger is unchanged.
Three Vercel deployment guards remain false. Five inherited untracked entries
remain. MAIN UI TOUCHED: none. Skills used: none (source/fixture/disposable review).

## 4. Next handoff

Server: correct D/903 and U/717 together; retain the accepted A/C/B and other
subsets. Publish the next exact server-source with focused regression evidence.
No owner step is needed for these corrections. Native/client consumers must
keep the pending limitations; no whole-source pass or live 031/903/717 closure.
Context: `docs/reports/platform-sweep-2026-10/imac/context.md` at this report commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-35a36bb9.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-35a36bb9/
