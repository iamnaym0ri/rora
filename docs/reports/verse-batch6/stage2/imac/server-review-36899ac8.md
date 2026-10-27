# Independent server successor review: 36899ac8

25 October 2026, VERSE-B6S2 revision 2. Task `imac-review-server`, execution `imac-mvogyach-gpqr3`, input #802 / `96e9d12d-dbae-4d92-b29f-3082aaa399a5`.

**Verdict: changes required. SR-D55-01 remains reproducible in the pre-migration fallback.** The migrated transaction is substantially improved, and the other seven findings are reviewed in the scopes below. No iMac product edits, phone actions, builds, installs, production access, environment changes or deployments occurred.

Reviewed exact fetched **36899ac82be656929034b1633b3201b1f01f3ea4**, including **eeab17524b6c925e67b3f6a71bcb2e0d6a3caa0d** (#798), as one successor bundle from **c00ed65547704e1667e40c4a3dece763d81294a5**. Earlier d55/c00 findings and unchanged passes retain their original evidence limits. All eight supplied artifact hashes match. The 48-file delta changes no shared client, native project, admin portal, or dependency manifest. All three changed legal source bindings match; `activationAllowed=false`.

## Remaining finding: SR-D55-01, P1, unsafe pre-migration role removal

Canonical scope: **LG-ALL-members-05 / proposed LG-ALL-members-14**, CP-04. Exact-source locations: `verseArch/governance/verseRolesRoutes.js:207–220,276–316`; `verseArch/verseModel.js:5161–5182`, under `backend-logic/`.

When `apply_verse_custom_roles_v1` is absent, the route deliberately uses `applyCustomRolesWithoutFunction`. It saves governance, then `clearCustomRoleFromMembership` reads a holder's current row, constructs an entire replacement metadata object, and sends that snapshot to the old mutation RPC. The “still carries this id” check happens before the RPC. It is neither an atomic conditional update nor a compare-and-swap.

The original adverse timing still fails: a moderator's timeout commits after this new read but before the clear RPC. The clear removes `muted_until` and overwrites the newer note, then returns **HTTP 200 / `outcome.state: completed`**. In a second probe at the same boundary, a concurrent reassignment from `curator` to `helper` is erased and also reported completed. Reading the row later has narrowed the race window, not removed it.

**I / fixture reproduction:** real HTTP roles route and real model over isolated tables. Only the database RPC is doubled, with the same full-metadata replacement semantics as the repository SQL. `apply_verse_custom_roles_v1` returns the existing missing-function error; an intervening mutation commits immediately before the old RPC. See `governance-boundaries.probe.mjs` and `independent-boundaries.txt`. Both failures retain their actual response and synthetic final metadata. No real membership is involved.

**Required correction:** make this path atomic/conflict-checked, or refuse the unsafe change before saving governance when the required function is absent. A typed unavailable response with no writes is a valid compatibility outcome. Revise the contract and migration ledger's “either deploy order” explanation accordingly. Prove the missing-function path with both interleavings, including no partial governance save if refusing. Re-review only that correction and affected consumers; carry this review's other exact-source passes.

The new migrated path's SQL uses current-row updates inside one transaction. Its sequential authority, holder-count, identity and rollback checks pass here; the supplied two-connection PostgreSQL interleavings were inspected and remain server-supplied evidence. This finding does not claim that the new transaction reproduced the fallback's loss. It also does not justify applying a migration through the relay.

## Finding dispositions

| Finding | Successor evidence | Proposed state |
|---|---|---|
| SR-D55-01 | New transactional path reviewed; pre-migration timeout and reassignment still lost with false completed outcomes | **Reproduced / partially repaired**, remains open |
| SR-D55-02 | Complete paged fallback; holder after 1,000 rows refused, dangling-id reuse refused; SQL counts and clears 1,002 holders | Reviewed, server subset |
| SR-D55-03 | Actorless and actor-bearing `resource.resource_created` project as system; authored controls in governance suite pass | Reviewed |
| SR-D55-04 | Departed-member kick supplies `member_not_active`; focused governance refusal cases and RL001 mapping pass | Reviewed |
| SR-C00-01 | Model chooses v2 for a sole nonzero slot, preserves action identity, handles replay/missing function/read failure; SQL singleton/replay/byte-target checks pass | Reviewed, enablement still pending |
| SR-C00-02 | Real receipt constraint rejects empty, duplicate, NULL-first, mismatched-first, NULL-entry, non-1-based and oversized arrays; legacy NULL and valid pair accepted | Reviewed |
| SR-C00-03 | Real coverage reader plus health builder reports the retained 25-hour-old heartbeat as stale; fresh, older-than-horizon, absent-history and failed-read cases remain distinct | Reviewed, production diagnosis/remedy separate |
| SR-C00-04 | Failed own-pending query returns `pendingMine:null` / unavailable, distinct from a successful empty list; shelf retained, admission failure partial, uploader scoping retained | Reviewed |

The fallback's missing-RPC and empty mutation-return controls now correctly produce partially applied outcomes. The paged-read proof uses the holder beyond the new deterministic sort order. Reuse is a separate dangling-id fixture after the corrected removal refusal; it no longer assumes that the preceding removal incorrectly succeeded.

## Migrations and W-2 proof

| Migration | SHA256 | Reviewed boundary |
|---|---|---|
| #1 forward, Channel Hub multi-attachment | `4c0c76cf5704bd20f598ea499d49d3e58fd6294773fc636bcb55f974a12fa777` | No data drop/backfill; widens two existing CHECKs, adds nullable receipt list with NULL-safe invariant, patches allocator/access functions and adds v2. Service-role-only v2; old slot-0 v1 remains usable. |
| #1 rollback | `69d4f820e05aa205aa63bb53df70d4d32078bb2372de7fc9dc594b328db3ca6e` | Refuses while dependent rows exist, restores old constraints/functions on an eligible database, retains the column. |
| #2 forward, custom-role identity | `ef15dec2e54ac1d70087be675ec7810dfe23797a3c84481fd7fe65aa5a8106d0` | No apply-time row rewrite; adds owner-only transactional function, patches the existing authorization RPC with a lock and undefined-role refusal. Sensitive auth semantics explicitly named. |
| #2 rollback | `0ee8223425b132474cee5a480efaf7f93116d82970728a2fceefe95b375dc8fd` | Removes new function/restores old RPC tokens; does not restore roles already cleared by an authorized operation. Sequential rollback passes. |

Both migrations and the ledger explicitly say **NOT applied**. Existing-table constraint changes, SECURITY DEFINER patches and authorization sensitivity are named. An API rollback does not undo schema, storage or already-authorized data changes. The new receipt constraint is safe for legacy NULL lists. Existing role-write signatures remain unchanged; keeping/dropping a dangling id is accepted while newly assigning it is refused. The fallback's unsafe concurrency means unconditional “either deploy order” safety is not accepted.

**W-2 admission evidence gap closed at the tested database boundary.** The updated proof loads real MEDIA_SAFETY 01/04/06/07 table/functions/triggers. Three bindings produce one open cumulative admission and two superseded admissions. Every attachment target is unavailable while checking or refused; the release guard refuses a back-door reveal; real release then exposes all three targets and writes the outbox. This is SQL target-access evidence, not streamed-storage or installed-phone certification. The automated/human decision functions 08/09 are not loaded; their guarded state writes are simulated. Minimal neighbouring tables and `account_is_hidden=false` remain explicit harness doubles.

Independent execution used **PGlite 0.5.11 / PostgreSQL 18.6 WASM in memory**, with original assertions and SQL. Review adapter substitutes isolated engines for Docker databases and omits only `CREATE EXTENSION pgcrypto` (built-in `gen_random_uuid`); it opens no database socket. W-2 **47/47** passes. Role migration **12/12 sequential** checks pass; R4–R6 concurrency checks are deliberately omitted in this engine. The server's separately supplied PostgreSQL 17 **15/15** role and **47/47** W-2 runs are not relabeled as independent PostgreSQL 17 runs. No new product dependency was added.

Keep `maxFiles=1` until the owner's live migration receipt and release prerequisites. This review does not enable five images or release held media.

## O16 artifact review and CP-09 limits

`cp-live-facts.md` and retained JSON outputs contain no credentials, signed URLs, storage keys, message/report/note bodies or profile content found in this review. Static URL/JWT/private-key/database-URL/signed-query scans have zero matches; source query selections and report text were also inspected. Public catalog names, IDs, aggregates, timestamps and system vocabulary remain. The `note` field in the sanitized catalog output is the sanitizer's infrastructure-omission explanation, not an account note. Recorded error-head fields are empty.

The archived wrapper opens `REPEATABLE READ READ ONLY`, checks `transaction_read_only=on` before queries, and rolls back in `finally`. Inspected query scripts issue reads/catalog checks; none applies migrations or releases media. **Four retained JSON session receipts explicitly record `readOnly:on`; the report claims five sessions (two follow-ups), but only one follow-up receipt/script is retained.** The fifth session and Railway exact-string log searches remain reported evidence, not independently complete receipts. This is a non-blocking provenance limit: retain the omitted receipt or clarify the count in the next substantial handoff. No new live access is requested or performed; O16 is spent.

S3's writer-disable diagnosis is supported by the supplied startup-log observation and read aggregates, not a fresh environment inspection. Operator actions E1/E2 remain at release, and the separate read-path failure is still undiagnosed. W-1 remains held for human review; the proposed author-facing explanation is unresolved. No claim here that either issue was repaired in production.

The CP-09 handler/DB proof source and **server-supplied 22/22** receipt were reviewed: Leave writes then fresh reads/30-day timer/rejoin; archive/restore persistence and denied roles; roles PUT/GET via the new transaction. It invokes handlers after auth/rate-limit middleware, so it is not full middleware/HTTP certification. Settings cleanup is unseeded; swallowed recommendation/notice effects and remaining comments/invites/member-action/resource-create routes remain named limits. No broader CP-09 or client-facing row is closed.

## Verification and retained failures

| Run | Result | Classification |
|---|---|---|
| Exact-source governance, resources/health, multi-attachment, contract-fixture suites | **108/108** | Independently executed isolated fixtures |
| Independent original boundary replay, with new RPC targeting/paged-order fixture adjustments | **8/11**, three failures retained | Two product failures under SR-D55-01; one obsolete coverage bootstrap described below |
| Same health/resource assertions through current real coverage reader | **3/3** | Independent current-path fixture proof |
| Adapted W-2 SQL harness | **47/47** | Independent in-memory SQL, including real admission chain and rollback |
| Adapted role SQL harness | **12/12** | Independent sequential SQL; no concurrency claim |
| Server PostgreSQL role concurrency / CP-09 handler proofs | **15/15 / 22/22 supplied** | Source/receipt reviewed, not rerun here |

The original health probe manufactured `{selected, retained}` and omitted the new reader fields (`latestTickAt`, `readOk`, `earliestRetainedAt`, `horizonAt`). Its retained failure is an **obsolete fixture bootstrap**, not evidence that the real successor path still says never. `operationalTelemetryService.js:633,1089,1162` defaults to `readHealthCoverage` and passes that result to the builder. A separately named probe now invokes that real reader with the same known-old tick and unchanged stale assertion; it passes. The failed transcript remains unchanged.

Two local setup errors occurred before test execution (system Python lacks tarfile `filter`; initial output directory in the wrong checkout); recorded in `setup-notes.txt`. Neither was a product failure. Full historical suites and freeze were not rerun. Server's **2674/2680 with six inherited failures**, node resource/private-storage failures and four inherited legal issues remain their supplied classifications, not PASS. No freeze regeneration.

## Handoff and register proposals

- **CP-04:** SR-D55-01 remains open under members-05 / metadata preservation; SR-D55-02/04 and migrated sequential subsets reviewed. Do not close role removal overall.
- **CP-05:** LG-ALL-res-04 unavailable/partial pending contract reviewed; client adoption/write-coverage limits remain.
- **CP-06:** LG-ALL-LOG-01/02 classification and LG-ALL-DIAG-02 source freshness repair reviewed. E1/E2 and installed presentation remain pending.
- **CP-08:** W-2 migration/SQL admission subset reviewed; no dependency-live, installed or owner-accepted advance. W-1/W-3 and other dispositions unchanged.
- **CP-09:** new supplied server write proofs inspected with the limits above; inventory remains in progress.

Coordinator owns canonical register changes. Server should batch the fallback repair and contract/ledger correction into the next meaningful source. No owner action is needed for that repair. The parity gate has passed by coordinator directive at 23:28Z; the separate design gate and next client round remain pending.

**Skills used:** Impeccable `08d5b470` `harden` concurrent operations, large datasets and error states; `operate` evidence boundaries. Decision: retain the original interleaving and separate real-reader input from obsolete manually shaped coverage. Artifacts: independent probes and failure transcript; validation: two surviving race failures, 108 focused passes and the bounded SQL checks. Previously verified 123/123 kit provenance carries; text only, no launcher/hooks.

**MAIN UI TOUCHED: none. VERSE DIRECTION: none this turn** (server review, no new device/D-check claim). The iPhone remains on the ordinary 01b9 composition from #800; no fresh preservation claim. Context: `docs/batch6/agent-context/imac.md` at this report's pushed iOS commit, named in the relay handoff.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-36899ac8.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/stage2/imac/server-review-36899ac8-evidence/
/Users/josh/Projects/rora-main-b4/docs/batch6/agent-context/imac.md
