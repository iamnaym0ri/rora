# Server review — 2.2.5 source 1411632c

PLATFORM-SWEEP r3; imac-review-server; execution imac-mw1pn000-lb5x6, attempt 3.
Reviewed source: `1411632c32059fc8865cc54895d19303249fed7a`,
`server/platform-sweep-22-r`; input #1964 / 5fdc51d8-5859-4a13-aebe-e9d882aa6efb.

## Verdict and required correction

**CHANGES-REQUIRED: exact-source hosted CI evidence is not green.** No confirmed
product defect was found in the reviewed delta. The source and fixture facets
below are accepted and carry into the next review; do not repeat the cumulative
review when only CI evidence or a small correction changes.

**R225-CI-1 (review requirement, not a new product finding):** the exact source has
10 failed jobs and one configured schema-gate skip. Failed jobs have no recorded
steps. The cause is UNKNOWN: neither a code failure nor an account/billing cause
has been established. The server's local release-CI-gate 11/11 is a test of the
gate, not successful hosted execution. Obtain successful required checks on this
exact source, or publish a corrective source and its exact-head checks. Preserve
all security gates. The coordinator's instruction for this review explicitly
requires CI on the exact head. The older limited binding exceptions do not explain
or authorize ten unexecuted failures.

Checked through GitHub's exact-SHA Actions/check-run/job metadata on 4 November
2026 at 06:03–06:08 UTC, saved in `evidence/server-review-1411632c/ci-exact-head.json`:

| Workflow | Observed jobs |
| --- | --- |
| [Baseline](https://github.com/iamnaym0ri/rora/actions/runs/41782807029) | Backend Syntax Gate, Frontend Lint And Build, Admin Control Plane, Protected Data Codec: failure; Public Schema Exposure Gate: configured skip |
| [Backend suites](https://github.com/iamnaym0ri/rora/actions/runs/41782806933) | Legal Artifact Integrity, Backend Vitest, Security Node Suites, Embed Worker Proofs: failure |
| [Secret checks](https://github.com/iamnaym0ri/rora/actions/runs/41782807080) | History Secret Scan, Tracked Source Secret Guardrail: failure |

Log retrieval returned BlobNotFound, and the connector refused annotation URLs.
No cached credential was available for a read-only fallback. No rerun or setting
change was attempted. This is a completed review with a concrete evidence gap,
not an owner-action blocked turn. Existing PS-SEC-CI-021/055/102 stay
fixed-unverified; 102's source coverage correction is accepted. No duplicate
product finding was added to the iMac register for an unknown CI execution cause.

## Scope, recovery and source identity

The previous independent pass was #1830 on
`f6b4e0fb6f0203abf59449f00b6d90758b623fa8`, carrying #1824 on
`67101a60818a2d3e73b604315fafd83aa0ec030b`. Confirmed 2.2.4 facets carry.
The cumulative 2.2.5 base is `e3465cd9caacbdc515634e5e6e85c440ac25cac8`;
its six relevant product roots match released R2.2.4
`77f4db665eb4de6f95fadad6780ce5315615ce01` by Git identity. All unreviewed
2.2.5 changes and their touched surfaces were reviewed. The final server turn's
delta from `aa899c449af63c46cc7cd5c2b7a5c277053899d5` adds seven migration
proofs to CI, corrects two test doubles/assertions and completes the declared
freeze inventory; it does not introduce another runtime implementation.

Attempt 1 left local review evidence but no verdict or commit. Attempt 2 made no
side effects. Attempt 3 checked context, remote heads and board #1965–1968: only
start messages exist for this execution. Existing tests were not repeated after
recovery. The iOS branch and remote remained d2c298e7 before this docs checkpoint;
the server remote remained the exact reviewed source. Five inherited untracked
entries remain untouched. The review archive under `.b6-builds/` contains no
operator .env files and is not a release artifact.

## Accepted source and fixture facets

All file references in this section are relative to the reviewed server source.
These are C (source) and I (isolated fixture) observations, not live or installed
proof. Criteria are the pinned OWASP ASVS 5.0.0 L2 authorization, validation,
logging and secure-development requirements; PLATFORM-SWEEP r3 and the owner's
2.2.5 directives 305–307, including the invisible-scanning rule.

| Surface / IDs | Reviewed boundary and evidence |
| --- | --- |
| W-10 / 073 | `shared/externalMediaImport.js`, GIF resolver, `mediaArch/knownContent/providerGifClearance.js`, staged upload and Main/Look Into/Hub consumers bind server-resolved provider identity to exact original and stored bytes. Private provenance cannot be supplied as a request flag. L1 precedes storage/decoding; provider bypass requires scanned matcher results and current owner/stage/admission proof. Arbitrary URLs, forged flags, expired proof and failed verification retain ordinary screening or fail closed. Provider previews are not published as unscanned media. |
| W-10 delivery / 073 | SQL31–35 and worker verify each exempt object, revision and participant/owner relationship. Ordinary mixed media still receives its assessment. Fresh receipt/outbox processing preserves committed outcomes, status-first replay and no blind resend. Hub release occurs only after complete attachment binding. Mixed Hub plus ordinary media keeps its explicitly deferred ordinary assessment, 075. |
| W-05 / 077 and C-PRIV | `shareArch/shareService.js`, controller, model and renderer enforce current public/live/released read authority before metadata. Unknown, private, held and removed content is generic. Owner-only projection never enters crawler cards. Fresh authority checks and no-store responses prevent stale item-image reuse; anonymous image fetches remain bounded. Crawler GET does not increment shares. Source/handler tests cover the read boundaries; live account matrix is still pending. |
| W-06 / 078, iOS741 | Association request names 9W8CN9V8NR.com.rorasocial.app, allowed routes and rora_web exclusion. Supplied Android certificate evidence is preserved. Website ownership and www's previously observed 307 remain explicit release gates, not claimed fixed by server source. |
| W-09 / 080 | Main and existing Look Into DM targets, plus authorized listed Hub targets, use bounded discovery and strict count validation. Errors/missing rows are unavailable, not zero. Existing read markers and target authority remain. No new discovery or Reader/Showcase markers are implied; 081/080b remain declared deferred. |
| W-22 / 082 | `verseArch/contentPolicy/*` and SQL37 enforce active owner authority, strict payloads and revision CAS for writes; existing member authority gates reads. Unknown/schema failure is not an affirmative capability. Image-save policy does not claim to prevent screenshots or external copying. |
| W-24 / 083 | `recipes/recipeShareCapabilities.js` uses public Verse and anonymously readable item authority. Own held/removed projections are not share candidates. Canonical Reader identity and destinations are preserved. |
| W-04 / 076, 086–094 | Counts and board totals retain resource/owner authority before and after batched reads; pagination totals use readable items. Truncation and unavailable snapshots stay unknown. Postcommit cache/count failures do not turn a successful mutation into a retryable send failure. SQL36 is service-only and bounded. |
| W-15/07/26 / 074,079,084,085 | Overview GIF/hero/black selection, cold recipe identity, Aesthetic room refusal and tracker outcomes retain existing authority and identity boundaries. No existing room is deleted. |
| W-18 / 095–101, 911 | `services/callService.js` and `contracts/callSetup.js` preserve minor/follow/block admission, terminal receipt checks and per-call provider room identity. Optional setup uses the existing endpoint and strict versioned validation. Encryption upgrade remains disabled, with no server key/media processing. Calls are encrypted in transit and not recorded; DMs remain server-readable. Fixtures are not a call/provider or phone proof. |
| 061/067/069 | Completion logs use declared route patterns rather than request URL data. Public gate metadata is omitted without altering its persisted enforcement. Portal queue/detail labels share current lifecycle projection; portal source and output hashes match the carried build. |
| 102–104 and bindings | CI includes all seven new proofs (20→27), with other job controls unchanged. Corrected storage-order assertion still protects the common allocation seam; catalog fixtures now represent real aggregate rows without weakening missing/error behavior. Exact freeze additions and unchanged wire examples remain documented. Final Android bindings still require one final fold. |

## Independent checks and their limits

Evidence is in `evidence/server-review-1411632c/`.

- All **26/26 supplied artifacts** match their supplied SHA-256 values.
- All **28/28 migration SQL, rollback, proof-source and proof-log hashes** match.
- All **141 cumulative product/test path hashes**, **357 legal source bindings**,
  **105 portal source/output hashes**, and six baseline product roots match.
  Three Vercel branch guards are false; legal activationAllowed remains false.
- **1,187/1,187 Vitest tests in 46 selected changed files** pass on each file's
  final run. `test-summary.json` maps every file to its retained log. This is not
  represented as one clean invocation or as the whole backend suite.
- **5/5 Node staged-upload tests** and **7/7 worker proof files** pass independently.
- Initial local import failures came from missing synthetic Supabase test
  configuration; the corrected run used CI-style closed-local-port fixtures.
  Initial cold-renderer timeouts and their cascading stub failure were resolved
  by an isolated 47/47 preview-file run with a 30-second test timeout. No product
  or test source was changed. Original failed diagnostics remain for transparency; terminal ANSI escapes and
  trailing whitespace are removed from the published text logs.

Local tests used Node22.23.3, Vitest4.1.11 and an existing release dependency cache,
not a fresh installation from this source's lockfile. Operator credentials were
not inherited. The local evidence supplements, and cannot replace, exact-head
hosted CI. The server's 4,609/4,609 whole-suite result, 14 contract probes, 11
release-gate tests and 110 disposable PostgreSQL assertions are carried evidence,
not additional independent test totals. No historical suite was rerun merely
to restate a pass.

## Migration and release gates retained

All seven migrations and rollback scripts were read. Their matching disposable
PostgreSQL17 proof logs carry by exact hash; Docker/psql were unavailable locally,
so this review does not claim a new disposable or live execution.

| Migration | Sensitivity and rollback boundary |
| --- | --- |
|31|New restricted provenance table, RLS/service RPCs and owner/digest/age constraints. Runtime-identity read is represented in its disposable proof; live D-066 must be repeated after apply. Rollback disables new use and retains rows.|
|32|Moderation/publication writer and trigger changes. Prior-definition guards and locks protect replacement; rollback restores writers without deleting delivered rows.|
|33|Per-object mixed assessment authority. Ordinary media remains assessed. Worker must be stopped/drained and restored compatibly before SQL rollback; retained data is not erased.|
|34|Hub provenance ownership and immutable stage binding. New capability is revoked on rollback; column/stage evidence retained.|
|35|Provider-only Hub publication at the complete send seam. Reverse before34; preserve committed messages and receipt semantics.|
|36|Service-only count RPC, valid bounded target IDs and reader rule. Revoke runtime execution on rollback, retain function/data and restore compatible API.|
|37|Owner-controlled image-save preference/revision and strict CAS. Additive defaults, no lossy conversion; revoke mutator on rollback, keep owner choices.|

Apply31→37 only in the reviewed release under the owner's grant. Re-read live
preconditions, verify columns/constraints/indexes/RLS/grants and record backend
runtime D-066 for31. Rollback dependency order37→31 and compatible API/worker
restoration remain required. This review writes/applies no migration and makes
no production query. Sensitivity approval is already recorded by the owner;
actual release application and verification have not happened.

Additional outstanding gates: final Android binding fold; all required combined
CI; direct200 JSON association files on bare/app/www; Play signing identity when
available; C-PRIV/live provider/count/portal matrices; ONE final iPhone parity
including W-02/W-11/W-25/W-27/C-731 and cold/warm links; final combined releases;
store and legal readiness. Four inherited legal readiness issues remain and
activation stays false. No user email is authorized or sent.

## Register disposition and handoff

No new product finding or closure is asserted. Implemented server IDs remain
fixed-unverified pending their separate live/installed proofs. 075 and081/080b
retain their declared deferred scope;078/iOS741 remain open overall. Accepted
102–104 source corrections carry, with hosted CI execution still required.
PS-3.01, PS-3.11 and PS-3.25 remain in_progress; this review advances their
independent source evidence without claiming full verification or acceptance.

Next: server/coordinator resolve R225-CI-1 and supply exact-source checks (or a
reviewable corrective delta). Preserve the accepted facets above. Android can
continue the authorized final client integration; no install or assembly grant
is implied by this verdict. Next review is limited to changed source and CI.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0; no phone access or cleanup.
Skills used: none applicable to this source/fixture review. No build, install,
production read/write, deploy, environment, store or foreign-territory edit.
The historical phone preservation state remains in context.md; it is not a
fresh read. Context and this report are bound to the iOS documentation commit
named in the structured handoff.
