# Round 2.2.6 recovery follow-up — changes required

Source `e3a7c0f61930af0d06fa622273402f420fb426d8`, fetched from
`origin/server/platform-sweep-226`. Delta from
`270b7815e23c7125e90206f611da86ee125e73cb`; input #2161, task
`imac-review-server`, execution `imac-mw6f2iwp-fg14b`. Documentation parent:
`2274c14499580156cfa61734cc6c9ec36f7431f8` on `ios/platform-sweep`.

**CHANGES REQUIRED.** Findings 756 P0 and 757 P1 remain open with narrower
remaining boundaries. The three defect assertions from #2159 no longer reproduce
their original failures. Accepted 758–762, the binding fold, 115 and unrelated
facets carry unchanged. This review contains no product changes.

## R1 / PS-SAFE-API-756 — an unknown database outcome is treated as no write

The new outcome check prevents the old unconditional `handled` response. The
updated guard also stops an old handler that discovers its claim was lost, and
resuming an interrupted `handling` state no longer starts a replacement handler.
Those corrections pass the supplied positive fixtures. The new
`handling → open → new evidence ID` path still permits duplicate cases.

At `backend-logic/mediaArch/knownContent/matchHandling.js:219`,
`recordStatusFirst` returns `recorded:false` when both the write replies and
subsequent status reads fail. That means **unknown**, not proven uncommitted.
`cloudflareNotice.js:221–226` treats this result, with no confirmed fallback,
as `match_not_durable` and reopens the intake. The next paste bypasses
`knownContentAttemptState` because the intake is now `open`, and chooses a new
evidence ID. Migration 45's new claim-holder reopen transition permits this.

Independent fixture uses the **real match handler** and the supplied intake
state model. The mocked database commits each match once per evidence ID but
loses every write reply; status reads fail. Evidence storage and local spool
also fail, while intake bookkeeping remains available. The first call returns
`incomplete`, although the mock database contains one case. The second paste
returns `incomplete` and leaves **two cases keyed by different evidence IDs**.
The attempt-state reader was never called. A worker having returned does not
prove that its database operation did not commit.

This is an isolated service/database-boundary proof, not a claim of live or
disposable-Postgres case creation. All payloads, storage, database and email
responses were mocked; the bytes are generated benign text.

Correction: keep the logical evidence/case identity across an ambiguous outcome.
Distinguish a proved non-write from unreadable status, reconcile using that
identity, and never allocate a replacement merely because `recorded` is false.
If the outcome cannot be resolved, retain recoverable work or give a truthful
manual handoff that does not claim no case exists. Preserve the already-correct
first-intake serialization and lost-claim guard. Cover a committed write whose
reply and status reads are lost in the service and disposable proof.

Also reconcile the heartbeat evidence: `cloudflareNotice.js:141` passes the
120-second `NOTICE_LEASE_SECONDS` for `heartbeat`, whereas the report describes
the handling heartbeat as a 600-second claim. The SQL proof passes 600 explicitly,
so it does not establish the JavaScript caller's value. This is a source-evidence
discrepancy within the same open lifecycle finding. A heartbeat check preceding
a write is not an atomic fence on an already-started database operation.

## R2 / PS-SAFE-API-757 — already-finished bypasses required report identity

The bounded XML reader corrects the prior unmatched-tag, duplicate-field and
comment-field failures. DTD/entity/PI refusals, direct-child fields, limits and
ordinary code-0 identity checks pass the supplied suite.

However, `ncmecCyberTipline.js:237–243` treats the report identity as mismatched
only when the response contains one. The nonzero-code branch returns before the
required-identity check. At line 376, `finish` accepts code `5102` as completion.
Consequently a well-formed response containing code 5102 but **no reportId**
marks the requested case finished and externally reported.

Independent fixture starts a production-mode **mock** case in `described`, with
report ID 4242, and returns this mocked finish body:

```xml
<reportDoneResponse><responseCode>5102</responseCode><files/></reportDoneResponse>
```

Recovery reports one finished case and changes `external_report_status` to
`reported`. No request reached NCMEC. The official response specification marks
`reportId` as exactly one element in D.1/D.2 and identifies 5102 as the
already-finished code. [NCMEC public API documentation](https://report.cybertip.org/ispws/documentation/index.html)
(checked 7 Nov 2026).

Correction: require the expected report identity before **either** code-0 success
or the already-finished completion shortcut. Missing identity remains an unknown
finish outcome; preserve `described` and retry/reconcile without marking reported.
Retain the valid same-ID 5102 recovery path and the corrected XML validation.

## Verification and carried gates

- Independent supplied suites: **56/56 pass** — Cloudflare notice 17, NCMEC
  reporter 23, L1 stage 16. The backend lockfile remains
  `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`,
  matching the existing isolated dependency cache.
- Reran #2159's three defect assertions: all three reject their old outcomes
  (`incomplete`, `manual`, `described` respectively). The guard-aware supplied
  tests supplement the old delayed-handler stub; no claim that the old stub
  alone proves all side-effect fencing.
- **Two new independent defect assertions pass**, confirming the remaining
  unknown-commit and missing-report-ID cases. The append script and sanitized
  results are under `evidence/server-review-e3a7c0f6/`.
- Peer whole-suite **4788/4788** is attributed, not rerun here.
- Inspected migration 45's revised PG17 **13/13** receipt and changed proof,
  including two-connection resumed claims, refused replacement, claim-holder
  reopen, runtime read/access denial and rollback. No local PostgreSQL execution
  is claimed. The proof does not cover the committed-write/lost-reply boundary.
- Migration 45 remains **sensitive and unapplied** under the release grant:
  SHA-256 `8eab2c997e9328acf42b4231ed0edd0be8930a8e468630455c1aa4d1f3381576`.
  Rollback is unchanged:
  `8c35c5d0338bb2e44b34c044824ffdf3785d59725e6283af776a4349190fb63d`.
  It retains populated intake data and all withholding/events. Live application,
  catalog/grants verification and D-066 runtime read remain release steps.
  Migrations 43/44 and L10 carry unchanged.
- `release.json` and all bound files are byte-identical to 270b7815. The prior
  **357/357** Android-7cff/server composition check carries. No binding refresh
  is missing for this delta; activation stays false.
- Exact-head Baseline **42375316957** fails Frontend Lint And Build solely on
  MainShell.jsx, FeedSection.jsx and verseNav.jsx, the three folded client bytes
  absent on the server branch. Its other three applicable jobs and both jobs in
  Secret Scan **42375316956** pass; the schema job is configured skipped. No
  full green claim. Four Backend Suites jobs are not triggered on a role branch.
  The requested current coordinator disposition remains pending; old #283 is
  not widened here. The combined release must pass every required job.

No new finding ID: the two reproductions are remaining requirements of 756/757.
758–762 stay fixed-unverified with their accepted source proof. Native 2578550d
and server's #2145 native pass carry. PhotoDNA/NCMEC activation, owner r10 approval,
Cloudflare console confirmation and the S-10 client read investigation remain
separate. The server's recorded S-03 original-buffer disposition and offline key
custody are unchanged; no permission or activation is inferred from this review.

Next: correct the two remaining boundaries together, reconcile the heartbeat
parameter/evidence, preserve accepted facets, and publish one corrected source.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: none. Skills: none applicable.
Evidence is C/source plus isolated fixtures. No product edits, build, install,
phone, provider, production, environment or user email action. Five inherited
untracked paths preserved. Context updated in this documentation commit.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/server-review-e3a7c0f6.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/server-review-e3a7c0f6/
