# Round 2.2.6 correction review — changes required

Reviewed fetched server-source `270b7815e23c7125e90206f611da86ee125e73cb`
on `server/platform-sweep-226`, delta from
`d1fb0eb1839df1fa699e78a48aa7bf6a5ab12186`. Task `imac-review-server`,
execution `imac-mw6eaxo4-a70t8`, input #2157. Documentation parent is
`4223b0c7de1ed4241ec9f7d4a2f7514e754801bd` on `ios/platform-sweep`.

**CHANGES REQUIRED.** R3–R7 / findings 758–762 are accepted on source and
proposed **fixed-unverified**. R1/756 (P0) and R2/757 (P1) are partially corrected
but remain **open**. The accepted binding fold and 115 correction from #2155
carry unchanged. No prior accepted surface was re-audited.

## R1 / PS-SAFE-API-756 — two remaining intake failures

The new advisory lock and durable intake correctly serialize concurrent first
submissions. An initial storage or owner lookup failure is now retryable; an
owner read error no longer becomes a successful ownerless match. Those facets
are accepted. The remaining failures are in the new completion/restart paths.

**R1a: non-durable failure becomes terminal success.**
`backend-logic/mediaArch/knownContent/cloudflareNotice.js:200` unconditionally
advances the intake to `handled` after the handler returns. The handler's return
is a result containing failure flags, not a guarantee of preservation or recording.

Independent fixture uses the **real createMatchHandler**, generated RSA key and
benign text buffer, injected failed evidence-store and match-record operations,
an unwritable temporary spool path, and a mocked failed alert. Intake bookkeeping
remains available. The actual handler returns `durable=memory_only`,
`recorded=false`, `bytesPreserved=false`, `suspended=false`, `alerted=false` and
no case. Nevertheless the intake becomes `handled`; a subsequent paste answers
`already_handled` without calling the handler. There is no durable match record
for the recovery worker. The portal claims completion while the case, preservation
and reporting have not occurred. No production system was involved.

Correction: only complete an intake when its required work has completed or a
durable recovery owner has demonstrably accepted it. Preserve a retryable state
or a recorded, truthful manual handoff when no durable work exists. Check the
handler's actual outcome; returning from a non-throwing handler is insufficient.

**R1b: lease expiry does not fence the old handler.**
`cloudflareNotice.js:158–192` lets a resumed intake allocate a **new evidence ID**
after the orphan window when no record is found. Migration 45's
`advance_cloudflare_notice_v1` permits that replacement. Its token fences intake
updates, but the token is never passed to the match handler's case/report writes.

Independent fixture pauses the first handler before its durable side effect,
advances the fake clock past both lease and orphan windows, and runs a second
request with the legitimate `known=true, exists=false` answer. The second handler
completes with evidence ID B; then the first resumes with ID A. Both handler
invocations produce a case outcome, and both service calls return `handled`.
The old intake update is rejected, but only **after** its match side effects.
The existing match recorder is idempotent by evidence ID, so distinct IDs do
not deduplicate those effects. This is a service/state-model proof, not a claim
that a second case was created on PostgreSQL or production during this review.

Correction: keep the intake's logical match/case identity stable across recovery
and enforce fencing/idempotency at the side-effect boundary, including delayed
workers. Absence of a record plus elapsed time does not establish that the earlier
worker cannot write later. Extend the disposable proof to cover resumed handling,
not only two simultaneous first submissions.

## R2 / PS-SAFE-API-757 — XML fields are still read with regular expressions

Explicit nonempty codes, HTTP status checks, operation roots and ordinary report
identity checks are corrected. However,
`backend-logic/mediaArch/knownContent/reporters/ncmecCyberTipline.js:107–122`
matches an outer wrapper and searches the body for the first textual tag. It
does not establish XML well-formedness or unique direct-child fields.

One independent fixture runs the complete reporter with three mocked finish
answers: an unclosed child element; conflicting duplicate response codes; and
success fields inside an XML comment followed by a real refusal and different
report ID. **All three mark the production-mode fixture case `finished` and
`external_report_status=reported`.** Every HTTP call is mocked; nothing reached
NCMEC. In the comment case, the parser treats commented-out text as the response.

Correction: use bounded, well-formed XML parsing with external entities/DTDs
disabled, then validate the operation's exact root and unambiguous direct-child
response fields. Reject malformed, duplicate/conflicting or missing fields and
keep an ambiguous finish recoverable. Preserve the existing already-finished
recovery semantics without accepting an unrelated report's answer.

## Accepted R3–R7 delta

| Finding | Proposed state | Source and fixture evidence |
|---|---|---|
| PS-SAFE-API-758 | fixed-unverified | Claim errors are distinguished from ineligible claims, retried, then handed off through a retried owner alert. Outbox copy reads case state; cases created later by recovery correctly request manual reporting. |
| PS-SAFE-API-759 | fixed-unverified | Reuse checks applicable matcher readiness; partial/loading/not-ready configurations cannot consume a cached clearance or forward. Stand-in runtime-generation changes force a scan; Arachnid-only identifiers remain unchanged. |
| PS-FUNC-API-760 | fixed-unverified | Recipient memberships are paged before bounded call queries, excluding own calls. Unrelated traffic no longer hides the recipient's call. Existing authorization/contact/minor/lifecycle gates carry. |
| PS-LEGAL-API-761 | fixed-unverified | An exact awaiting-review count is separate from the oldest unalerted batch. Two hundred previously alerted reviews no longer hide the next initial alert. |
| PS-SEC-API-762 | fixed-unverified | Another user's unreadable deletion hold yields HTTP 503 without account fields; held returns 404. Self and restored-account paths remain covered. |

These are **C/source and isolated fixture** acceptances, not installed/live closure.
No new finding ID is needed: the remaining cases extend the existing 756/757
requirements. Native 2578550d/#2145 and all unrelated accepted facets carry.

## Verification, migration and CI

- Independently ran nine supplied focused suites: **91/91 pass** (Cloudflare,
  NCMEC, reuse readiness, L1 stage, incoming calls, deletion alerts, deletion
  visibility, legal interim notices and 115). Exact backend lockfile matches the
  existing dependency cache, SHA-256 `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.
- Reran all eight earlier bug assertions. Six now reject the old behavior. Two
  Cloudflare stubs target the removed RPC shape and fail at that contract boundary;
  they alone prove no fix. The corresponding corrected owner/storage scenarios
  passed in the supplied service suite. No misleading “8 regression passes” claim.
- Added **3/3 passing defect assertions**, confirming R1a, R1b and R2 above.
  Reproducible append script and sanitized results are in the evidence directory.
- Peer whole-suite result **4782/4782** is attributed, not independently rerun.
- Inspected revised migration 45 and its PG17 **12/12** receipt, including two
  concurrent first connections, service-role read, denied direct writes, denied
  anon/authenticated access and populated/empty rollback. PG17 was not available
  locally; no independent database execution is claimed.
- Migration 45 is **sensitive**: a restricted intake table and service-only
  functions governing child-safety work. SHA-256
  `f06f5b3c34cdad41caec0a8e2a1e695aca06929554f9bbd1be7ce17acd722d24`;
  rollback `8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d`.
  The exact rollback hash is recorded mechanically in `source-checks.json`;
  rollback retains populated intake data and all withholding/events. R1 requires
  further work before acceptance. Migrations 43/44 and L10 are unchanged. Apply,
  live catalog/grant checks and D-066 runtime read remain release-grant steps.
- **357/357** bindings match Android `7cffda6c75c3792acab3eeb616260405a31e0e91`
  frontend plus this server's remaining paths. Only callService/identityService
  binding hashes changed here. All non-binding legal fields are unchanged,
  including `activationAllowed=false` and `reviewedFinalDocuments=false`.
- Exact-head CI: Baseline run **42373765807** failed Frontend Lint And Build
  solely on the three folded client bindings (MainShell.jsx, FeedSection.jsx,
  verseNav.jsx). Three other baseline jobs passed; Public Schema Exposure Gate
  was configured skipped. Secret Scan **42373765775** passed both jobs. Thus
  **five pass, one fails**, not a green head. Four Backend Suites jobs do not
  run on this role branch. The historical #283 exception is not expanded here;
  record a current disposition or provide the green combined head. Every required
  release job must pass. No workflow, guard or hosted run was changed/triggered.

The server report §5j records a coordinator disposition to use original in-memory
bytes for S-03 and keep the sealed copy unreadable to the API. This review records
that provenance; it does not activate reporting or alter key custody. Real NCMEC
verification remains pending owner test credentials. PhotoDNA and reporting stay
OFF. Owner r10 approval and confirmation that Cloudflare's tool is enabled remain
separate before active disclosure; no activation is claimed.

Next: fix only the remaining 756/757 boundaries, preserve accepted R3–R7, refresh
the affected proof/bindings and publish one corrected server-source. Coordinator
to resolve the current source-only CI mismatch at the release gate.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none. Skills used: none applicable.
No product edits, build, install, phone, provider, production, environment or user
email action. Five inherited untracked paths remain. Context updated in this docs commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-270b7815.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-270b7815/
