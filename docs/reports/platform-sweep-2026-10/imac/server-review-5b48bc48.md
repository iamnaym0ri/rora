# Round 2.2.6 server review — changes required

Reviewed source: `5b48bc484d0644c63a2a53b7c316cbc02fcc6a15`, fetched from
`origin/server/platform-sweep-226`. Review date: 7 November 2026.
Task `imac-review-server`, execution `imac-mw6cjiz5-3e230`, input #2147.

The round's delta is `4f7304b8084ba61b65ca4c234a328036cd9e31c6..5b48bc48`,
plus the S-01 server changes introduced by the owner UI round before that base.
The last server binding verdict #2103 on `e2341e24` and the scoped live release
receipt #2121 carry at their stated scope. They do not certify the new code below.
Native source `2578550d` already shipped as ios-source #2129 and passed server
review #2145; no native change or new build is part of this review.

Seven defects are reproduced on isolated fixtures. One P0, four P1, two P2.
The tests assert the observed failures; a passing reproduction is not a product
pass. None used a provider, SDK, real imagery, user account, email or live database.

## Required corrections

### R1 — PS-SAFE-API-756, P0: withholding is mistaken for completed Cloudflare handling

`backend-logic/mediaArch/knownContent/cloudflareNotice.js:69–92` commits the byte
fence first. If storage then fails, it returns `bytes: unavailable` without a
case, preservation record, suspension or reporter handoff. Every repeat exits
at line 76 with `already_withheld`, even after storage recovers. A crash between
the withhold and handler has the same outcome. An owner lookup error is also
silently converted to a genuinely ownerless object, so suspension is lost.
`rora-admin-portal/src/screens/CloudflareNoticeScreen.jsx:44` then claims this
object was handled before. Withholding bytes is necessary but does not complete
the reporting/preservation duties.

Fixture: transient first download failure, successful storage available on retry;
the real service performs only one download and zero handler calls. A second
fixture returns an owner lookup error; the real service passes a null uploader
and will not retry that step.

Persist an intake operation keyed to the object/notice, with one case/evidence
identity and resumable steps. Keep the immediate byte fence, but let incomplete
operations resume. Distinguish unavailable owner data from a proven absent owner.
Record and alert a manual fallback if bytes cannot be recovered; report truthful
completion in the portal. Prove recovery at each interruption point and concurrent
first submissions. Migration 45's `SELECT ... FOR UPDATE` does not lock an absent
row: two first callers can both reach its INSERT/ON CONFLICT and return `withheld`.
The new intake claim must serialize that case too.

### R2 — PS-SAFE-API-757, P1: malformed NCMEC responses can mark a report finished

`reporters/ncmecCyberTipline.js:103–123` converts a missing/empty `responseCode`
with `Number(null)`/`Number('')`, yielding zero. The HTTP client returns `ok:true`
even for HTTP 503 with that body. `finish()` at lines 222–229 then marks the case
finished; migration 44 marks a production case externally reported.

Fixture: `<reportDoneResponse></reportDoneResponse>` and an empty responseCode
both return success through the real client on HTTP 503. Require a well-formed,
operation-appropriate response with an explicit valid code, successful HTTP
status, and matching report identity before recording success. Reject truncated
or malformed XML and keep ambiguous outcomes recoverable. Test the complete
report state transition, not only a parser helper.

### R3 — PS-SAFE-API-758, P1: a failed initial NCMEC claim has no recovery or manual alert

`reporters/ncmecCyberTipline.js:278–284` catches a failed claim RPC and returns
`not_claimed`. No claim state exists for `list_stale_ncmec_reports_v1` to find.
The successful match-record path has already settled its pending record before
calling this reporter (`matchHandling.js:417–445`). The ordinary outbox text at
lines 223–232 chooses "automated ... being filed" solely from configuration,
not the case's actual state. The owner gets no truthful manual handoff.

Fixture: claim RPC unavailable, followed by healthy empty stale recovery; zero
submit calls, zero manual alerts, zero recovered cases. Separate an ineligible or
already-owned claim from a database error. Durably retry or establish a truthful,
audited manual handoff, with delivery retry. A missing/null automation state must
not be advertised as in progress. Also cover a case first materialized by match
recovery after the original in-memory reporter opportunity has passed.

### R4 — PS-SAFE-API-759, P1: cached clearance bypasses PhotoDNA readiness

`admissionStage.js:159–167` checks registry count, evidence and alert routing but
never the enabled matcher's readiness. Lines 270–283 can reuse an existing
clearance without calling the matcher. The cache identity at line 92 contains
only provider names, so it survives partial configuration, failed self-checks,
and replacement of the pinned hasher.

Fixture: the real partial-configuration PhotoDNA adapter reports `not_ready`,
but admission with a prior same-owner clearance returns `reused:1` without any
matcher call. This models an earlier healthy configuration followed by a restart
with incomplete configuration; a failed hourly self-check has the same bypass.

Require applicable matcher readiness before any image clearance/forward reuse.
Bind cached results to the relevant scanner/runtime generation so replacement
pins cannot reuse obsolete clearance. Keep video-only routing unchanged. Prove
ready-to-not-ready transitions, partial restart, stale pins and forward reuse with
stand-ins only. This is a Rora admission defect, not a provider evaluation.

### R5 — PS-FUNC-API-760, P2: unrelated traffic suppresses incoming calls

`roraArch/services/callService.js:1000–1011` selects the newest 50 unanswered
calls globally before checking the recipient's memberships. Fifty newer calls
in unrelated threads exclude a valid incoming call from every poll, while the
response still says `available:true` with an empty list.

Fixture: one eligible older incoming call plus fifty newer calls in a thread the
recipient does not belong to; real handler returns no calls. Restrict candidates
by recipient membership before applying the result limit, or use a bounded
recipient-specific query/RPC. Retain contact, block, minor and lifecycle gates.

### R6 — PS-LEGAL-API-761, P2: old reviews starve new deletion alerts

`roraArch/services/accountDeletionVerification.js:15–23` limits the oldest 200
unfinished reviews, then filters unalerted rows in JavaScript. If those 200 were
already alerted, every later completion receives no first alert until an older
review is closed. It returns `alertsPending:0` despite the unseen new item.

Fixture: 200 older alerted reviews plus one newer unalerted completion; zero
alert calls, the new row remains unalerted. Keep the all-pending health read/count
separate from a bounded query for unalerted rows, or page without starvation.
The supplied test double's `limit()` is a no-op; use a realistic bounded fixture.

### R7 — PS-SEC-API-762, P1: exact account lookup exposes a held account on read failure

`contracts/profileVisibility.js:216–220` returns `allowed:false,visibility:unknown`
when the hold read fails. `services/identityService.js:1043–1077` only hides
`unavailable`, then returns the full lookup payload with `redacted:false` for
`unknown`. The UI navigation flag does not enforce the deletion-hold promise.

Fixture: a pending-deletion account and failing account_deletion_requests read;
real `/pullUser` handler returns HTTP 200, its account ID and unredacted payload,
with only `canOpenProfile:false`. Refuse the lookup when hold status cannot be
established. Keep the owner's self-view and normal restored-account behavior.

## Accepted facets and evidence boundaries

| Surface | Review result |
|---|---|
| S-01 | Authentication/rate-limit wiring, membership/contact/minor gates, lifecycle filtering and video event contract accepted on source and six supplied fixtures; R5 remains. No call placed. |
| S-02 | OFF/partial adapter behavior, all pinned files verified before import, private temp files, batching, bounded retry and video separation accepted on source and mocked tests. Admission integration R4 remains. No licensed SDK, sample, test hash or provider result accessed. |
| S-03 | OFF/manual default, fixed endpoints, escaped request XML, ID/MD5 recording, claim fencing, owner-only metadata view and unknown-finish recovery accepted on mocks; R2/R3 remain. Not verified against NCMEC. |
| S-04 | Root authorization, action-bound step-up, CSRF/route guards, required pre-write audit, own-media resolution and service storage reads accepted. No public-edge byte fetch. R1 remains. |
| S-05 | Unfinished reviews keep essential.account_deletion non-ok, leased skips do not record success, existing alerts are not repeated. R6 remains. |
| S-06 | Outreach creator reference classified ANONYMISE; canonical erasure proof receipt carries. |
| S-07/S-09 | r9 document bytes preserved; r10 factual deletion correction and notice-pointer grant step; activationAllowed=false and reviewedFinalDocuments=false. Cloudflare enablement still requires owner confirmation before its disclosure ships; PhotoDNA/reporting disclosures stay switch-on prerequisites. |
| S-08 | Successful hold reads hide other-viewer search/profile and friend actions; self/restored views preserved. R7 remains. |
| S-10 | Server log receipt does not establish whether the lost read stopped in the client or at the edge. No proven server timeout fix; Android owns client investigation. |

Independent local execution: ten supplied focused suites, 94 tests. Initial run
93/94 because the review copy omitted `infra/vps` files; the seven-test legal
suite passes after adding those exact pinned inputs. No product failure was
inferred from that staging mistake. Eight added boundary fixtures reproduce
R1–R7; final boundary run is 24/24 including 16 original call/visibility tests.
Pinned dependency lock SHA-256:
`c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.
The existing Mac cache with that exact lock was reused; no dependency update.
The peer whole-suite 4754/4754 and portal build are attributed evidence, not
rerun here. No build, install or production action was performed.
All 357 legal source bindings independently match the exact commit's git-object
bytes. Evidence classification is C/source and isolated fixtures; no P2/installed
phone proof or owner acceptance is claimed.

Exact-head hosted read: Rora Baseline Checks run 42370118689 and Secret Scan
42370118718 succeeded: six applicable jobs. Public Schema Exposure Gate is
skipped by existing configuration. The four Rora Backend Suites jobs run only
on release branches/dispatch/PR; they did not run on this role head. Thus the
server's "full CI" description is not evidence of the ten-job release gate.
Assembly must satisfy that gate on its own exact head. No workflow was changed.

## Migrations and release gates

| Change | Sensitivity / proof reviewed | Rollback and remaining live proof |
|---|---|---|
| 43 runtime bucket | Sensitive child-safety infrastructure. Peer PG17 9/9, including negative broad-policy check, role behavior, concurrency-safe empty rollback. | Refuses removal when nonempty. Run its behavioral verify before any owner SDK upload; then catalog/private-bucket and actual API identity read at the granted release. |
| 44 report state | Sensitive child-safety records. Peer PG17 11/11; constrained transitions, one claim, stale recovery, grants, runtime role execution. R3 requires corrected failure coverage. | Drops functions only, retains report data. Apply before new portal reads; verify columns/constraints/grants and runtime reads under the release grant. |
| 45 object fence | Sensitive child-safety byte authority. Peer PG17 7/7; sequential idempotency, role boundaries, append-only event, invalidation. R1's missing-operation/race coverage is not established. | Function-only rollback retains fences/events. Live catalog/runtime checks at the release, after correction. |
| L10 notice pointer | Sensitive legal semantics. Peer PG17 10/10 on the real prior notice shape; r9 remains immutable and new r10 documents are appended. | Pointer rollback retains new documents and notice history. Owner confirms the correction/notice route and live predicates at grant; no activation here. |

Full migration/rollback hashes are in `evidence/server-review-5b48bc48/source-checks.json`.
Peer PG proof code and receipts were inspected. No local PostgreSQL/container
runtime is available for rerunning those proofs; no live catalog was queried by
the iMac. Pre-release files are not mislabeled as already applied. Server applies
and verifies under the owner's release grant.

## Remaining decisions and handoff

Server fixes R1–R7 in one coherent delta with the missing boundary proofs and
refreshes only affected legal bindings. PS-FUNC-API-115 is also explicitly left
open in its report (500 for validation rejection); Part 6 says development bugs
are fixed this round. Server/Android must resolve their respective parts or
obtain a coordinator disposition, not silently defer it.

S-03 currently sends the original in-memory buffer, then falls back to manual
after a pre-upload crash. It cannot decrypt the preserved copy with the current
offline private-key custody. That follows the older coordinator recommendation
but differs from Part 6's sealed-file recovery wording. Coordinator must record
that design disposition before calling S-03 complete for switch-on. Never move
the private key or activate either integration as part of this review. Real
NCMEC XSD/credential verification and owner Cloudflare console facts remain open.

Authoritative documentation checked: NCMEC requires explicit response codes and
finish before a report is submitted ([public API documentation](https://report.cybertip.org/ispws/documentation/index.html)).
Cloudflare documents emailed matched paths and cache scope, supporting the manual
intake choice ([CSAM Scanning Tool](https://developers.cloudflare.com/cache/reference/csam-scanning/)).
No legal interpretation beyond the owner's pinned batch criteria is asserted.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none. Skills used: none applicable
(code/fixture review only). All five inherited untracked paths preserved. No
user email, phone access, production read/write, build, install or provider call.

Context: `docs/reports/platform-sweep-2026-10/imac/context.md` in this review-docs commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-5b48bc48.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-5b48bc48/
