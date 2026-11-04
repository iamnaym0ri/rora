# Release 2.2.5 — W-09 unread count failures and DM counter correction

PLATFORM-SWEEP r3, server-fix-continue, execution server-mw1i90tg-hxy4n.
Base/input 818c7200e37bf5380ae889b1b56b666b701578f7, delivered server-work #1918
(7d329af7-6c90-499d-85ac-2b5d6446db97). The source is the commit containing
this report, pinned in the structured handoff on server/platform-sweep-22-r.

## Disposition

**PS-FUNC-API-080 / W-09 remains OPEN, partially implemented.** This checkpoint
corrects DM count reads and exposes failed measurements. It does not complete
Look Into aggregate, row and selection parity. The native recipe contribution,
complete target discovery and read markers remain required before release.
No live, installed or independent-review pass is claimed.

The start check read context/directives and AGENTS.md, fetched the exact remote
base, verified all 13 supplied artifact hashes, and confirmed SSH push access
with a dry run. The initial tree was clean. One inbox read through #1919 covered
Android #1916/1917 together: 776784c3's W-08 notification work is context only,
not a new server contract or final binding request. No intermediate Android
binding was folded and no client bytes were copied.

## Confirmed source defects and correction

1. `messagingService.getUnreadSummary` previously turned a Look Into exception
   into numeric zero without an availability flag. Main failure instead rejected
   the whole summary, losing an independently available Look Into measurement.
   The two reads still run concurrently. Each now has an explicit availability
   flag, logs a failure through the existing logger, and preserves the other
   result. The response has private/no-store cache control and measuredAt.
2. `messagingModel.countUnreadThreads` previously coerced a null scalar RPC
   result to zero. The new shared unreadCount normalizer accepts nonnegative
   safe integer numbers and decimal bigint strings only. Null, booleans, arrays,
   objects, fractions, negatives and unsafe integers are unavailable, not zero.
   Existing production database mode and development fallback policy remain.
3. Look Into's DM row path skipped every thread whose latest sender was the
   viewer. That does not prove earlier incoming messages were read. Its cached
   last_message_at filter also cannot establish delivery/read-marker order for
   an older message released later. Both row and aggregate count paths now ask
   the existing `dm_thread_unread_counts_v1` counter for the discovered threads,
   without these suppressions. Deactivated and purged owned seats are excluded.
4. A missing DM counter previously fell back to a capped content scan (aggregate)
   or an approximate per-thread scan (rows). Neither established exact counts.
   Those fallbacks are removed. Each requested thread must have exactly one
   matching, valid result; missing, duplicate, wrong-thread or malformed results
   and RPC failures make the read unavailable. A revoked membership's missing
   counter row is never converted to zero.
5. Verse, thread and member query errors previously allowed incomplete successful
   row projections. These errors now propagate through the existing 500 response.
   A recipe adapter exception that escapes the adapter also rejects the complete
   summaries response instead of silently dropping a seat. Internal native adapter
   partial-result behavior is still outstanding, explicitly listed below.

The DM helper deduplicates thread IDs and sends at most 500 per existing RPC,
using the existing six-worker pool utility. It verifies response cardinality
and identity and safely sums counts. This bounds each RPC response, not initial
membership discovery. The aggregate has at most six counter calls in flight;
the row service has its existing six-seat pool, each with an inner counter pool
(up to 36 counter calls in the many-batch case). No global six-call claim or
production load measurement is made. No per-message content fallback remains
in these DM count paths; existing preview hydration is unchanged.

This modifies no send, receipt, retry, mark-read, moderation, block, membership
grant, or SQL function. Existing DM counter authority/delivery rules are reused,
not newly proven against production. No authorization is loosened. Existing
aggregate-versus-row authority differences remain a release blocker for W-09.

## Contract and client handling

walkthrough-2026-11-04.6 clarifies unread failure semantics and explicitly marks
the implementation checkpoint PARTIAL_NOT_RELEASE_READY. The existing shape is
preserved with the already-proposed additions:

```
{ direct, lookInto, total, available: { direct, lookInto }, measuredAt }
```

All count fields remain numeric for legacy consumers. A failed rail has count0
and available=false; that zero is a compatibility placeholder. Both reads can
fail with HTTP200 and both flags false. A total is fresh only when both flags
are true; combined safe-integer overflow returns500. measuredAt is the response
measurement completion, not an atomic cross-query database snapshot. Successful
reads here still have the incomplete W-09 coverage described below; availability
is not a claim that native parity has been completed.

Android should retain each last successful count on false/absent availability,
retain the previous total until both rails are available, and retain rows on a
non-2xx summary read. Keep quiet refresh and existing authenticated routing.
An old API response without these additions does not prove the new contract.
No new polling endpoint or per-selection endpoint is introduced in this chunk.
Other package sections are unchanged. The 47 prior desired examples remain;
one both-rails-unavailable example makes 48. These examples are not runtime proof.

## Verification and limits of proof

Fresh **I**, 61/61 Vitest across three files, 53 new cases:

- `unreadSummaryAvailability.test.mjs`: 21 cases run the actual handler with
  isolated counter IO. Success, independent and combined failure, genuine zero,
  malformed values, concurrent reads, timestamp/header and unsafe-total refusal.
- `unreadMainAggregate.test.mjs`: 20 cases run the actual model with database-mode
  probe and scalar RPC doubles. Safe numbers/bigint strings, invalid results and
  database errors; no fabricated zero. This is not a disposable-Postgres proof.
- `lookIntoSummaryConcurrency.test.mjs`: 20 cases run the actual row service and
  aggregate with recording IO doubles. Existing scheduling and order controls
  carry. Twelve added cases exercise own-latest and stale-tail suppression,
  active seat selection, missing/malformed RPC outcomes, dependency errors and
  batching 1001 discovered memberships as 500/500/1. The discovery double is
  unlimited; this does NOT prove discovery beyond PostgREST's row ceiling.
  Two prior adapter-failure expectations change deliberately from partial200 to
  complete500, because silently missing rows cannot be reported as a fresh view.

The DM fixture models delivery/read marks. Actual counter SQL was not executed
here; its privacy/moderation/held-release semantics are carried infrastructure,
not a fresh database or live proof. Recipe adapter IO is doubled; these tests
do not prove native counts, complete authorization parity or query performance.

Fresh **I/C**, 13/13 existing Overview polling contracts pass. **C/I**, 12/12
package probes with 48 desired examples pass. Commands from repository root:

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/unreadSummaryAvailability.test.mjs backend-logic/tests/unreadMainAggregate.test.mjs backend-logic/tests/lookIntoSummaryConcurrency.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs --node backend-logic/tests/overviewPollEfficiency.contract.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-contracts/check.mjs
```

The sanitized runner uses isolated IO and does not load backend .env. Results
are in evidence/release-2-2-5-unread/. Two own source bindings refreshed;
357 bindings validate, all other legal fields unchanged, activationAllowed=false.
Full legal readiness remains NOT READY for carried prerequisites, selections
and evidence. Three deployment guards remain false. No build/install/deploy
step was attempted; no check_go-dependent action was needed. Exact input, scope,
secret and whitespace checks are in checks.txt.

## Remaining W-09 work, in order

1. Use one authorized target model for aggregate, rows and selection. The current
   aggregate still counts DM seats only and does not apply the same Verse/recipe
   eligibility filtering as the row service. Do not label it the complete native
   total or release W-09 based on this checkpoint.
2. Prove complete bounded discovery beyond provider row ceilings, including owned
   seats and memberships. Reconcile the row's ten displayed DM targets with the
   total over all discovered threads. Counter result batching alone solves neither.
3. Channel Hub currently counts a bounded content projection after its channel
   access checks; replace it with an exact delivery-aware count read. Reader and
   Showcase discussion targets hardcode zero/canMarkRead=false and have no proven
   persisted read marker. Their current per-work content reads and swallowed
   per-target errors also fail the desired cheap, truthful aggregate contract.
4. Publish any needed additive read-marker contract, preserve native/private/work
   authority and block/lifecycle gates, and prove any necessary migration on
   disposable Postgres after a read-only live catalog check. Migration approval
   is already standing; apply live only in the combined owner grant.
5. Independent review, combined client integration and live/installed verification
   remain for all of W-09. No owner decision is required to continue this work.

Then W-22/24/26, C-PRIV/P3, call server needs and E2EE groundwork OFF last.
W-06 Android website integration/www hosting correction and final phone parity
remain carried; do not wait for them before continuing server work. Final
cumulative Android bindings are folded only at its candidate, not intermediates.

## Release and preservation

No new SQL or migration, production read/write, environment change, deploy,
email, phone action or social action in this turn. Migrations31–36 remain
prepared/disposable-proven and combined-owner-grant only. This progress source
is not a release proposal for deploying partial W-09 independently. At the
combined grant verify the existing DM/Main counter function signatures and
runtime access alongside the completed W-09 catalog/runtime checks. Reverting
this source restores the prior failure/coercion defects; there is no data
rollback for this chunk because it writes no data and changes no schema.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta:0; no reversal. Skills-used:none.
Phones/accounts, Photo312/event1917, Video323/event1928 and recovery evidence
preserved. CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md
at this source.
