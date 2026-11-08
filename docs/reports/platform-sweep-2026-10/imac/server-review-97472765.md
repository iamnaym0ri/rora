# Round 2.2.7 server delta review

Verdict: **CHANGES-REQUIRED** on `9747276585adbb842cf1686929c8d9f1abced5aa`
(`server/platform-sweep-227`), fetched from origin for server-source #2212.
Base: released `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`.
Task `imac-review-server`, execution `imac-mw7ig5i8-pka2m`, 8 November 2026.
Prior reviews carry for unchanged code. This review makes no live or phone claim.

The 117 routing correction and 120 placeholder rejection pass the focused checks.
The new 122 Verse Logs implementation needs two corrections before acceptance.
The full required hosted CI gate is also incomplete on this exact source.

## Findings

### PS-FUNC-API-767 — P2: concurrent removal notices create duplicate log entries

Changed location: `backend-logic/verseArch/services/versePostOutcomeLog.js:93`.
The prior-row SELECT and subsequent INSERT are separate operations. Two successful
moderation writes for the same post can both see no earlier entry and both insert.
There is no corresponding unique constraint in the supplied catalog receipt.

The reviewer fixture invokes the real `noteVersePostRemoved` and the real owner
audit writer concurrently against the existing in-memory PostgREST fixture.
Two invocations produce **two** `verse.post.removed` rows with target `501`.
The sequential control produces one. This violates the new contract's
“once per post” rule and can fill the owner's activity history with repeated
outcomes. It is a concurrency defect, not a failure of the sequential test.

Requested correction: make recording the outcome atomic across concurrent writers
and retries, with a concurrency regression test. Preserve the generic metadata,
owner-only read and moderation success semantics. If a schema change is chosen,
include its disposable database, runtime-identity, sensitivity and rollback proof
under the batch's migration/release rules; this review applies no migration.

Evidence: `evidence/server-review-97472765/additional-boundaries.test.mjs` and
`additional-boundaries.json`. Three assertions/tests pass: reproduction of the
duplicate defect, sequential dedupe control, and owner/non-owner API control.

### PS-FUNC-API-768 — P2: database removal paths bypass Verse Logs

Changed location: `backend-logic/moderationArch/moderation/repository.js:92`.
The new hook runs only after the three JavaScript repository methods. It cannot
observe state transitions performed inside database functions.

A concrete path is the existing
`backend-logic/scripts/sql/PLATFORM_SWEEP_2026-11-01_27_reader_work_file_stages.sql:135`:
`reader_work_file_parent_v1` removes a Reader work when an attached file is refused.
It updates `moderation_subject_state` to `removed` and appends `auto_removed` to
`moderation_events`, without invoking the JavaScript repository or recording an
owner audit row. The file-verdict trigger calls this path. No new trigger or other
consumer in this delta bridges that transition to the new owner log.

An isolated SQL fixture executes the **exact function body** from this source on
a minimal schema: the pending file leaves its parent held; a refused verdict
makes the parent removed and records one moderation event; owner audit count
remains **zero**. Five assertions pass. This is PostgreSQL WASM/PGlite 18.6 fixture
evidence, not live evidence or a native PostgreSQL 17 proof. The omission also
follows directly from the exact SQL and new hook call sites.

The server's stated limit describes a different admission refusal that does not
set `removed`. This example does set `removed`, so it contradicts the advertised
coverage of any automated/async/moderator removal. Requested correction: cover
the actual durable removal paths, including Reader file verdicts, and prove one
generic owner entry without detector or moderation-reason details. Inspect the
other database admission/decision paths in the same correction. Do not claim
122 complete by narrowing its description to the three hooked methods.

Evidence: `reader-removal.probe.mjs`, `reader-removal-result.json`; unchanged
migration 27 function and trigger at lines 90, 135, 365 on the reviewed source.

Both findings carry `PS-FUNC-API-122` under supersedes. Neither closes that ID.
Criterion pinned: PLATFORM-SWEEP r4, round 2.2.7 owner/coordinator scope of
8 November 2026, and `verse-post-outcome-log-2026-11-08.1`.

## Accepted delta and verification

| Boundary | Evidence and result |
| --- | --- |
| 117 staged versus text-only routing | Presence uses the parser's exact absent/null/empty-string rule. Supplied 4 tests pass: keyed multi-image and single-image, older unkeyed create, text receipt routing, and foreign operation rejection. Existing text-receipt tests carry success/replay checks. |
| Invalid staged values | Reviewer handler fixture tries false, zero, array, empty object and encoded null/array; all return 400 without adopting a text receipt or writing a post. |
| 120 placeholder IDs | Supplied real-handler test passes: local UUID, zero, negative and alphanumeric IDs return 400 before database work. Numeric control reaches the next step. |
| 122 pre-publication outcomes | Reviewer real-handler fixtures: a reserved stage returns 503 plus generic `failed`; rejected gate returns 422 plus generic `refused`; neither creates a post. |
| 122 authorization | Real owner-audit handler plus real writer: owner reads one row; another user gets 403; absent user gets 401. Existing route still requires auth and rate limiting. |
| 122 generic projection | Supplied real writer/reader tests pass for three fixed summaries, enum-only metadata, author/target projection, invalid input and log-failure containment. No matcher, match, hash, reason or score is added to the response. |
| Schema and D-066 | No migration/table/grant change. Server's audit-role read receipt reports RLS enabled, zero policies/triggers, no action-type CHECK, service_role INSERT. This is attributed peer catalog evidence. D-066's new-table requirement is not triggered. |
| Contracts and bindings | Exactly three binding hashes changed; each matches its fetched source bytes. All 357 bindings and activationAllowed=false are recorded; no call/client/native product delta. |

Local supplied tests: 68 distinct tests across staged-create, outcome-log,
text-receipt and composer-stage suites. First run: 67 pass, one fixture-export
ENOENT because the workflow file was absent from the scratch export. After adding
that **unchanged exact-source file**, the affected composer suite passes 42/42;
all 68 distinct supplied tests therefore pass. No product change was made.
Reviewer additions: six Vitest cases pass (one deliberately asserts the duplicate
defect), plus five SQL assertions reproduce the removal omission with controls.
The first owner-read fixture used `id` instead of `verse_id` in its seed; corrected
fixture now exercises the actual model and passes. No authorization fix was needed.

The server's full 4802/4802 Vitest result is attributed supplied evidence, not an
independent whole-suite run. Old security/migration proofs carry at their original
scope because this source introduces no migration. No build was required here.

## Exact-source CI

Read-only GitHub Actions API reads find two push runs on this exact source:

- Baseline Checks `42458871987`: all four required jobs green. The optional Public
  Schema Exposure Gate is skipped.
- Secret Scan `42458872002`: both required jobs green.
- **Rora Backend Suites: no run on this commit.** Its four required jobs are absent.

The repository's actual `evaluateCi` returns `ok:false`, reason
`Rora Backend Suites: no push run on this commit`. Its workflow only runs on
release-suffixed branches, main, PRs or dispatch; this role-branch push did not
provide it. The six successful jobs are not all ten required jobs. The old
round-2.2.6 binding exception does not waive missing jobs.

Evidence: `hosted-ci-api.json` and `hosted-ci-gate.json`. The first local CLI read
could not find a token (`hosted-ci.json`); the connected GitHub read resolved that
tooling limitation without credentials being exposed or changed. No CI rerun,
workflow edit or branch push by another role was performed. Server must supply
the required hosted results on the corrected source using the approved CI path.

## Handoff limits

Server owns corrections 767/768 and closure of 122. Android may carry the accepted
117/120 behavior, but the consumable source review is changes-required. Calls
118/121 have no server diff. The native contribution `ba8ca5cab5db41c1da5a667a869930090ed8da57`
(handoff #2211) and its shared findings 764/765 remain separately pending review
and integration; no repeat native or phone work occurred here.

MAIN UI TOUCHED: none. Social ledger delta 0. No production action, SQL apply,
environment change, install, phone test, user email or owner acceptance claim.
All five inherited untracked paths remain preserved. Skills used: none.
Context: `docs/reports/platform-sweep-2026-10/imac/context.md` in the review-docs
commit named by the handoff.
