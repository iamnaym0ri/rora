# L1 delta review — changes required

Reviewed **8a34c002ff2d2b73d9966b2699209c658143569e** against
**9f0b33fa3bdeb645648eb8bb3354293f14487d54**, the source of the prior #1080
verdict. Input #1090, `04fe8cc2-c944-4fc1-906d-8753c8664b36`;
task `imac-review-server`, execution `imac-mvsv8x7q-f1hkf`.

**Verdict: changes-required / server-review.** The prior709–713 defects have
reviewed source/fixture fixes, and043/044 are addressed. A new null-handling
gap in the evidence fallback's SQL integrity gates must be corrected before
assembly: **PS-SAFE-API-714 P1**. Do not assemble8a34c002 as review-passed.
This is server-resolvable; no owner action is needed for the code correction.

Scope: pipeline-L1 / D2-L5 plus reporting D2-L4; PLATFORM-SWEEP r1 Part3,
coordinator note and owner decision #1087, pinned28 October2026 with the
29 October database-fallback decision. ASVS5.0.0 L2. Legal obligations here
are the supplied acceptance criteria. Unchanged9f0b33fa passes carry from
server-review-9f0b33fa.md; this is not another whole-platform audit.

## New finding: PS-SAFE-API-714 P1, open

**Missing seal metadata passes the digest checks and permits fallback cleanup.**
This is a database integrity failure reachable through the granted service-role
functions. It is not a demonstrated public/anonymous route, a real evidence
loss or a claim that the normal JS sealer currently emits an empty envelope.

Three related predicates fail open on SQL NULL:

1. Migration04 `:71–75`: when the replay operation has an empty/missing envelope
   digest, its comparison with seal_sha256 evaluates NULL. The CHECK accepts
   it. A supplied buffer can therefore be accepted without a valid seal
   envelope, provided its own hash equals the separately supplied digest.
2. Migration01 `:349–365`: mark_known_content_bytes_preserved_v1 accepts an
   empty envelope object. Passing a null digest compares as not distinct from
   the missing envelope digest and marks bytes_preserved=true.
3. Migration04 `:98–109`: the delete guard's NOT(expression) is NULL when that
   envelope digest is missing. PL/pgSQL does not enter the refusal branch.
   clear_known_content_pending_v1 then removes the fallback row.

**Independent D/disposable proof:** the exact candidate migrations, applied
locally on PostgreSQL18.4, were exercised through SET LOCAL ROLE service_role.
Within one rolled-back fixture transaction, the probe supplied benign text
bytes, their digest and envelope={}; hold returned held. It recorded the fixture
operation, marked it preserved using a null digest and cleared the fallback
using the supplied digest. No Storage method was called. All three observed
booleans are true in `pgproof-null-boundary.txt`. The existing27 checks still
pass, showing that their wrong-digest cases do not cover missing/null metadata.

**Required change:** distinguish legitimate metadata-only records from sealed
records; require the relevant envelope/digest fields to be present, correctly
typed and non-null for sealed data. Make the CHECK and deletion predicate require
an explicitly true comparison; refuse null/missing/malformed digests in the
mark-preserved RPC, including already-marked rows as appropriate. Prove missing
envelope, empty object, missing/null digest and wrong-digest cases through the
real service-role functions; prove cleanup cannot discard an unsettled fallback.
Keep valid replay/rollback proofs passing. A digest consistency check alone does
not mathematically prove encryption: describe that guarantee as the real sealer
plus validated envelope/digest consistency, not “never plaintext by constraint.”

## Prior finding dispositions at this source

| ID | Delta reviewed and proof | Proposed state |
|---|---|---|
| PS-SAFE-API-709 P0 | Three upload paths now inspect original bytes without transforming, run L1, then decode/store. Earlier prepare callers searched; source-order inventory and real seal round-trip tests pass. Match/hold leaves original buffer untouched and never reaches normal storage. | fixed-unverified; independent source/fixture pass, release/phones due |
| PS-SAFE-API-710 P0 | Immutable seal and replay record precede record RPC. Status lookup resolves ambiguous DB commits. Storage failure falls to restricted DB, then local spool only if that fails. Recovery replays the same operation after restart; truthful pending alerts and report-after-case guard. Database hold and suspension proofs pass. New714 constrains approval of the revised fallback. | fixed-unverified; original failure reproduced by tests is addressed,714 open separately |
| PS-SAFE-API-711 P1 | Stable locator retained; no-upsert error triggers download/digest resolution; conflict never overwrites. DB-held bytes are read back before marking/clearing; unavailable/conflicting store retains the fallback. | fixed-unverified; modeled Storage proof, no live Storage claim |
| PS-SAFE-API-712 P1 | Alert route required for readiness; atomic outbox, leased retries/failed state and portal labels. Readiness holds now reach the alarm. Local fixtures and SQL outbox/retry checks pass. | fixed-unverified; actual mail delivery/essential recovery job still release prerequisites |
| PS-SAFE-API-713 P1 | Root/live-session audited export now returns account snapshot, provider/hash/context facts and envelope, never image bytes. Real SQL denies service-role/admin/dead session and records each root export. | fixed-unverified; reporting metadata source/DB contract passes |
| PS-SAFE-API-043 P3 (server-owned) | Enumerated failure fields replace dropped lowercase code values; shared logger retains them and still sanitizes payload/error fields. No raw provider exception added. Bounded saved-log checks pass. | proposed fixed-unverified by attribution; do not duplicate in iMac register |
| PS-LEGAL-API-044 P2 (server-owned) | Exactly10 changed bindings recomputed independently, all equal candidate bytes. Requirements/document selection unchanged; activationAllowed=false. | proposed fixed-unverified by attribution; no legal activation or acceptance |

New recovery job returns no match counts. Portal delta adds only alert-state
metadata; no media rendering path, evidence bytes or public evidence read grant.
Existing admission fail-closed/PhotoDNA-no-endpoint/provider semantics and live
ban predicates carry their prior source passes. This revision does not replace
the separate owner release, compiled portal, installed-phone or provider proofs.

## Migration and rollback review

All hashes are recomputed from the fetched candidate; full SQL/rollback hashes
are in `evidence/l1-review-8a34c002/migrations.json`.

| File | SHA256 | Result |
|---|---|---|
| 01 evidence | `929647c23ec1c8c7ef6535d072344db9d1d4fb934074c13318f3117f3e46e9c1` | Sensitive legal/deletion/audit semantics. New outbox, metadata export and account-delete hold trigger reviewed. Null mark-preserved gap714 needs correction. |
| 01 rollback | `d5b3249692040d70e8b6f8c0215cd0b3edd5c20c47c3298542fede6251962801` | Refuses while04 exists or evidence/access/cases exist; keeps private bucket. |
| 04 pending fallback | `5052ba2a09a1e8947bb9998c9f5ae7ba45b30ddcfcef65c84eca97bbb47703f2` | Sensitive evidence/legal hold. RLS/no table grants; service-only functions; immutable rows; hold includes pending rows. Null digest/delete predicates714 need correction. |
| 04 rollback | `cedabaafc0e4bcf8dda627b256324a0298bcdee758c7b69ea5b219467ff8ed86` | Refuses with rows; on empty fallback restores01 hold function bodies byte-for-byte. Drops only empty fallback structures. |

02/03 and their rollbacks are byte-unchanged from the prior review and carry.
The adapted SQL suite independently checked grants, service-role reads,
one-transaction record/suspension/audit, hold survival, root export, negative
access cases, rollback refusal/order and re-application. It used the same
pgRestSubset RPC adapter, not PostgREST. No production SQL was run or migration
applied outside this disposable fixture cluster. Destructive rollback execution
still requires the release's verified backup and guard conditions.

The release proposal now retains the account-delete hold across older API code
via a database trigger; it explicitly notes that rolling back the API removes
scanning. Application order01→04 before API,04 rollback before01, live catalog
and D-066 runtime checks are named. Verify the essential recovery job and actual
email delivery under the release. The PostgREST body ceiling for maximum-sized
fallback rows remains UNKNOWN(owner supplies); this must be reconciled before
relying on fallback durability for every supported upload size. Local spool loss
on redeploy when both backends are unavailable is documented and follows the
owner's selected last-resort design; no Railway volume is assumed.

Disclosure drafts remain unpublished. They reflect original-byte scanning and
database fallback, with provider retention/per-surface Vision facts still open.
Do not convert pending NCMEC/PhotoDNA prerequisites or unverified draft claims
into deployed capabilities. No new legal text or provider configuration changed.

## Verification and provenance

Evidence directory: `evidence/l1-review-8a34c002/`.

- Fetched exact8a34c002; all6 validated artifact hashes and20 changed source/
  test/legal files match Git. Isolated snapshot excludes secret/environment
  files; product worktree unchanged.
- **76/76 vitest**,8 suites: Review14, Stage15, LegalHoldGate3, Chunk2 11,
  uploadBytes, mainBatch4MessageBytes, mainBatch4ImageQueue,
  verseB6ReaderUploadRefusals. Original/ambiguous/DB failure/restart/alert cases
  use generated solid-colour bytes and mocked provider/storage/mail boundaries.
- **11/11 plain-node contracts** rerun for affected health/portal/security/upload
  seams; individual transcripts and contracts.json included.
- Original Docker postgres17 proof attempted and could not start: docker ENOENT.
  Author27/27 postgres17 transcript read, not relabelled as local17 proof.
- Existing installed native PostgreSQL **18.4** was available. A test-module
  override replaced only startDisposablePostgres with an isolated loopback
  temporary cluster; exact author script and SQL unchanged: **27/27 pass**.
  The first adapter startup failed with the long socket-directory choice;
  TCP-only startup succeeded. No system package installed or shared service
  restarted. Cluster stopped and its owned data directory removed.
- Independent null-boundary probe used that same adapter and exact SQL,
  with its own transaction rolled back; all three bypasses reproduced.
  `pgproof-local.mjs` and `pgproof-null-boundary.mjs` are exact copies of the
  executed scratch helpers. To reproduce, place either beside a `source/`
  snapshot containing candidate files/dependencies and run Node22.23.3 with
  `--experimental-test-module-mocks`; neither helper accesses a live database.
- Ten legal binding hashes match; seven fixture/private-field log patterns have
  zero hits. This is bounded scanning of fixture logs, not universal absence
  proof or production-log inspection. Whole-suite2968/2975, same7 inherited,
  and author's13/15 contracts remain attributed evidence, not new full-suite runs.

## Authorized Xcode follow-up

The new standing directive was also handled: AXIsProcessTrusted is now true.
System Events still timed out, but direct Accessibility navigation worked.
After an allowed check_go(ios-build), opened the exact existing audit archive,
pressed **Validate App**, then its recommended **Validate** method. Never pressed
Distribute App. Xcode then proposed creating an App Store Connect record for
com.rorasocial.app. That conflicts with the supplied existing-record/team fact.
Cancelled before Next; no new record, certificate/profile selection, export or
upload. This is a pre-validation discovery problem, not a returned Store rejection.
**PS-STORE-IOS-715 P1/open** records the gap, outside the server verdict.
Owner reconciles the existing record/team/account access, then resumes Validate
App; credential values are not requested. PS-1.14 remains in_progress.

## Delivery boundary

MAIN UI TOUCHED:none. Skills used:none; direct source/fixture/SQL review and
macOS Accessibility only, no phone skill. No iPhone action, install, network or
OS setting change; no social action. Prior preservation carries historically.
Android#1091 now supplies reciprocal report
`6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` on337; both reports still await portal
closure. Keep337 and do not repeat336 report. Five inherited untracked entries
and all three Vercel guards preserved. No subagents, production operation,
new product code or owner acceptance claim. PS-U.04 remains in_progress.

Next server step: correct714 with real PostgreSQL17 negative cases and refreshed
01/04 migration/rollback evidence, publish one server-source delta. Carry the
passes above; do not reopen709–713 absent a touched boundary or regression.
Context and the full Phase1 state are in context.md at this report commit.
