# Release 2.2.5 — W-09 shared DM target discovery

PLATFORM-SWEEP r3, server-fix-continue, execution server-mw1iqotx-f3tu3.
Base d178e55ce62adb01b81969bf3cabeee100e3309f, delivered server-work #1920
(0f3c8e92-88e2-4eb4-94e8-6844dc6be075). The source is the commit containing
this report, pinned in the structured handoff on server/platform-sweep-22-r.

**PS-FUNC-API-080 / W-09 stays OPEN, partially implemented.** This chunk makes
DM candidate discovery consistent across rows and the aggregate contribution,
proves bounded complete discovery in fixtures, and removes the ten-target
display cutoff. Native recipe counts/read markers still block W-09 completion.
Nothing is deployed; this is a progress checkpoint, not a release-ready claim.

## Implementation

The previous aggregate read every owned seat's DM memberships, while the row
service also checked its bound Verse, communication medium and thread type.
It could therefore count a seat or thread absent from the rows. Both consumers
now call `roraArch/services/lookIntoDiscovery.js`. It selects active, unpurged
seats owned by the authenticated actor; loads bound nonterminal Verses; uses
the existing instance-context/medium resolver; and keeps DM memberships only
when the thread's stored type matches that seat's type. Missing/terminal Verse
rows, missing threads and unknown/non-DM recipes do not become DM candidates.
The same instance identity, legacy predefined handling and recipe selection
rules previously used by rows are reused, not replaced with a new authority.

`countUnreadLookInto` uses those candidate IDs and the existing validated DM
counter. It reads no DM bodies, preview fields, participant profiles or native
recipe content. The row handler uses the same discovery with preview hydration,
then the same per-thread counter. `targets[]` and legacy `threads[]` now contain
all discovered eligible DM threads; previously both stopped at ten while the
row total counted more. Their IDs, field shapes and count units are unchanged.
Counts can still change between separate requests; this is common selection
logic, not an atomic cross-endpoint snapshot.

All discovery reads use stable unique-key ordering, ranges of 500 and exact
cardinality. They require every requested page to have the expected size.
Missing/malformed counts or data, duplicate keys, changed cardinality between
pages, database errors and foreign returned identities fail the read. ID-list
queries use batches of at most 100. The resource budget is 10,000 rows per
logical collection, including the combined result of ID batches; exceeding it
returns unavailable rather than an apparently complete partial answer. Budget
failure reaches the prior count availability flags or the existing row500.
This limit is a resource refusal, not a badge saturation rule or a stored-data
limit. The source contract names it explicitly.

This applies to owned seats, bound Verse rows, DM memberships, DM thread rows,
row participant memberships and row profile hydration. Profile query failure
now rejects the row response rather than silently substituting missing labels.
Aggregate count reads do not depend on profiles. Thread and participant reads
still overlap; the existing six-seat processing pool/order tests still pass.
Counter batches/pools from #1920 are unchanged. No per-target content request
is added to the DM aggregate. ID metadata reads scale with discovery pages;
there is no claim of constant request cost or measured production latency.

The helper is candidate discovery, not a replacement for recipe-native access
or per-message policy. Native private-channel, work, moderation, membership,
block and lifecycle rules remain on their existing paths. Existing SQL counters
are unchanged and have not been freshly checked against the live catalog here.
Their full visibility/block/lifecycle parity still needs verification as W-09
is completed. No send, read marker, receipt, retry, grant or schema was changed.

## Contract and client impact

walkthrough-2026-11-04.7 adds the shared DM discovery rules, complete target
arrays and resource refusal semantics. The unread implementation remains
PARTIAL_NOT_RELEASE_READY. The prior .6 availability and measuredAt semantics
remain. All other package sections and the prior 48 examples are unchanged;
one eleven-target example makes 49 desired examples.

Android can continue consuming the existing IDs/count fields, without assuming
ten targets is the maximum. Keep last successful totals/rows on unavailable or
non-2xx. Do not replace native counts with a fabricated zero or label the whole
W-09 aggregate complete based on this checkpoint. No client/native bytes or
intermediate bindings were copied. Final cumulative binding fold stays due at
the client candidate.

## Verification

Fresh **I**: 57/57 Vitest in two files. The actual row handler, discovery helper,
DM aggregate and summary handler run with recording database/RPC IO doubles.
`lookIntoSummaryConcurrency.test.mjs` has 36 cases, 16 added this turn;
`unreadSummaryAvailability.test.mjs` retains its 21 cases. New boundaries:

- Eleven targets appear and sum to the row and DM aggregate contribution.
- 1,001 memberships are discovered at offsets0/500/1000, not silently cut at
  the provider ceiling; thread/member ID queries are at most100 IDs. Likewise
  1,001 owned seats include the last seat and exclude foreign/inactive seats.
- Archived/missing bound Verses, wrong thread types, unknown and native recipes
  cannot inflate the DM contribution. Existing recipe rows are still delegated
  to their adapter; no native aggregate parity is claimed by this test.
- Truncation, missing exact count, malformed data, foreign ownership or thread
  scope, >10,000 rows, changed page count, duplicate page and later-page error
  all refuse a result before the DM counter. The global budget is also tested
  across separate ID batches (101 seats with100 memberships each).
- Aggregate reads contain no preview/profile/message hydration; a profile-only
  failure rejects rows while the independent aggregate can still succeed.

The IO double models PostgREST counts/ranges; no live database, network, provider
or PostgreSQL proof is implied. Stable offsets plus cardinality/duplicate checks
detect the tested changes, but cannot certify a transactional snapshot under
same-cardinality concurrent replacement. No such guarantee is claimed. Budget
and denial fixtures are synthetic. The original20 cases passed after extraction;
the final57-case run includes them and is the result counted, not an added20.

Fresh **C/I**: 12/12 package probes,49 desired examples. Commands:

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/lookIntoSummaryConcurrency.test.mjs backend-logic/tests/unreadSummaryAvailability.test.mjs
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-contracts/check.mjs
```

The sanitized runner avoids backend .env and uses isolated IO. Earlier Main
model/Overview proofs carry unchanged. Evidence is under
`evidence/release-2-2-5-unread-targets/`. Ten supplied hashes match the exact
fetched remote base; clean start and SSH push dry-run passed. One inbox read
through1921 confirmed1920 delivered and no peer input. One own legal binding
refresh;357 valid, non-binding fields unchanged, activationAllowed=false.
Full legal readiness stays the same NOT READY for carried prerequisites,
selection and release evidence. All three deployment guards stay false.

## Remaining work and release

Next W-09 work: native Hub complete participation discovery and delivery-aware
aggregate counters, Reader/Showcase persisted read-marker/count semantics and
bounded work authorization, then aggregate integration using the same target
authority. Native content-page counts, hardcoded discussion zero and internal
per-target failure dropping remain. Verify the existing DM/Main SQL visibility
rules against the runtime catalog and prove any needed correction; the current
new tests deliberately isolate SQL IO. If a read-marker migration is needed,
standing approval applies, but first read the catalog and prove it on disposable
Postgres; apply live only with the combined owner's release grant. No new owner
decision is needed to continue.

After W-09: W-22/24/26, C-PRIV/P3, calls and E2EE groundwork OFF last. W-06
website/www correction, review and final phone parity remain carried. Existing
migrations31–36 stay prepared/disposable-proven, combined-grant only. This chunk
has no SQL or production read/write, build, install, deploy, variable or email.
No check_go-dependent action was attempted. No data rollback is needed; a source
rollback restores the old truncated/disagreeing discovery. The complete W-09
source still needs independent review, combined integration and live/phone proof.

MAIN UI TOUCHED:none; server response data only, including the W-09 target array
correction, no layout/control/client edit. SWEEP-SOCIAL ledger delta0; no reversal.
Skills-used:none. Phones/accounts, Photo312/event1917, Video323/event1928 and
closed recovery proof preserved.

CONTEXT FILE: docs/reports/platform-sweep-2026-10/server/context.md at this source.
