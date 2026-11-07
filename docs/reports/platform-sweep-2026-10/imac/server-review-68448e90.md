# Round 2.2.6 recovery delta — changes required

Reviewed exact `68448e90d8b025b2363a3c0d180c401d5f429b9b`, fetched from
`origin/server/platform-sweep-226`, against
`e3a7c0f61930af0d06fa622273402f420fb426d8`. Input #2165; execution
`imac-mw6fnjan-gx12u`; task `imac-review-server`. Documentation parent
`d74730f014a3762ba9f51f1bc00558ba52664802` on `ios/platform-sweep`.

**CHANGES REQUIRED:** 756 remains open for the unresolved-state read-retry
transition below. Its earlier duplicate-case reproduction is corrected.
757 is accepted on source, proposed `fixed-unverified`. Accepted 758–762,
the binding fold/115, and unrelated facets carry without repeat audit.
No product files were changed by this review.

## R1 / PS-SAFE-API-756 — unresolved read failures cannot consume the retry budget

The new unresolved state retains the evidence ID after an unknown write result.
The independent real-handler fixture from #2163, updated to assert the corrected
outcome, now reconciles the same ID and leaves one mock case. Supplied fixtures
also cover unreadable status with a truthful manual handoff, readable status,
replacement refusal when a database row exists, and the settle window. The single
600-second claim value now agrees across begin, handling, heartbeat and SQL
defaults. These corrections are accepted at source/fixture scope.

One path added by this delta remains broken:

1. The initial handler cannot establish a durable result; the intake enters
   `unresolved` with `attempts=1` and retains its evidence ID.
2. A later paste proves that ID absent and passes the settle window. The service
   then reads the original owner and media before starting a replacement.
3. If either read fails temporarily, `cloudflareNotice.js:169–174` calls
   `advance("open")`. Migration 45, lines 161–163, allows that transition only
   when the current state is already `open`. `unresolved → open` is forbidden.
4. The service swallows the transition error. The response says attempt 2,
   but the saved counter stays at 1. After each claim expires, the next paste
   repeats this behavior. It never reaches the configured three-attempt manual
   handoff or its owner alert.

Two independent defect fixtures cover the owner-read and media-read variants.
Each performs three further pastes with expired claims. Every response is
`incomplete`, announces attempt 2, and leaves `state=unresolved, attempts=1`.
The match handler runs once; the manual alert runs zero times. This is a
source plus isolated service/state-model proof; the model's refusal matches
the reviewed SQL transition. It is not an independent Postgres or live claim.

Correct the failure bookkeeping for an unresolved replacement attempt: retain
the existing evidence identity and reconciliation safeguards while durably
counting failed owner/media reads and reaching the bounded manual handoff.
Do not restore the old ambiguous-result reopen behavior. Add both read-failure
variants to service coverage and the corresponding transition to the disposable
proof. The original open-state retry behavior must continue to pass.

## R2 / PS-SAFE-API-757 — accepted on source

`ncmecCyberTipline.js:239–249` requires the expected report identity before
accepting completion codes 0, 5102 or 5101. Missing or mismatched identity remains
unknown; an ordinary refusal remains a refusal. The independent #2163
production-mode mock response with 5102 and no report ID now leaves the case
`described` and `not_reported`, with recovery pending. The corrected-case
assertion passes. Supplied positive coverage preserves same-ID completion and
strict XML checks. No request reached NCMEC. Real-provider verification remains
pending the owner's test credentials; automated reporting stays OFF.

## Evidence and release gates

- Independently reran supplied focused suites: **59/59 pass** (Cloudflare 19,
  NCMEC 24, L1 stage 16). Exact backend lockfile matches the isolated dependency
  cache: `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`.
- Reran both original #2163 defect assertions: both fail to reproduce their old
  outcomes. Two updated independent positive assertions pass. Two additional
  defect assertions pass, confirming R1 above. All database, storage, provider
  and mail interfaces are mocked; generated benign text only.
- Peer whole-suite result **4791/4791** and migration 45 **PG17 14/14** were read
  and attributed, not rerun on this Mac. The PG proof covers first-submission
  concurrency, resumed claims, committed rows refusing replacement, settle
  timing, service-role access, denied API roles and data-preserving rollback.
  It does not cover the unresolved owner/media read-failure transition above.
- Sensitive migration 45 remains unapplied: SHA-256
  `18573d0e34767abfbc856f13bc55001876d468cc5c1c092846b38acdb6307747`;
  rollback unchanged
  `8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d`.
  Migrations 43/44 and L10 are unchanged. Live application, catalog verification
  and D-066 runtime reads remain server release steps under the owner's grant.
- `release.json` and all bound files are unchanged from e3. The 357-binding
  composition proof with Android `7cffda6c` carries; `activationAllowed=false`.

Exact-head hosted CI: Baseline run **42376609025** has three green jobs and one
failed job, Frontend Lint And Build. Its only build error is the three folded
client bindings: MainShell, FeedSection and verseNav. Secret Scan run
**42376609152** has both jobs green. Public Schema Exposure Gate is configured
skipped. The four Backend Suites jobs do not run on this role branch; no claim
that those jobs ran here.

The new coordinator CI disposition explicitly names **e3a7c0f6 only**. It is
recorded as accepted for that prior head and is not silently extended to this
new commit. A disposition for this head, or the next corrected server-source,
remains required. Final combined client-source and release-source must have
every required hosted job green. No workflow or guard was changed.

Next: server corrects only the remaining 756 read-failure bookkeeping and
republishes; coordinator records the exact-head CI disposition. Next review is
the delta from 68448e90 plus its touched surfaces. Keep 757 and all previously
accepted corrections intact. Owner r10 approval, Cloudflare console confirmation,
real NCMEC verification and the uncertain S10 client read path retain their
previous separate dispositions.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: zero. Skills used: none.
No build, install, phone interaction, production action, environment change,
provider request or user email. Five inherited untracked entries preserved.

Report: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-68448e90.md`

Evidence: `/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-68448e90/`
