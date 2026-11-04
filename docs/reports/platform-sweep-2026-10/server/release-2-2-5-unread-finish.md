# Release 2.2.5 — W-09 existing message counts

Task: PLATFORM-SWEEP r3 / server-fix-continue, server-mw1j3hl2-1glo8.a1.
Base: `63daa339f214efa6327f5c4c0c7ce210eec253d4`, server-work #1924,
message `2467e801-33e7-44bc-af30-6d52271ab3d4`. Source: the commit containing
this report, pushed on `server/platform-sweep-22-r`; exact SHA in handoff.

## Result and scope

PS-FUNC-API-080 / W-09: **fixed-unverified in the bounded server scope**.
The Look Into aggregate now includes the existing authorized Channel Hub target
counts, alongside its existing DM counts. For stable data, target counts sum to
row counts and row counts sum to the Look Into total. The mixed isolated fixture
has six DM and eight Hub unread messages: previously rows summed to14 while the
aggregate returned6; both now return14. Main direct counts and the independent
availability flags from .6 carry unchanged.

The coordinator's 4 November W-09 scope bound supersedes #1924's request for new
Reader/Showcase read markers, a wider native discovery engine, and exact native
delivery aggregation before W-22. Those are **deferred P3, PS-FUNC-API-081**.
This source finishes the requested server count wiring for the existing listed
message surfaces. It does not certify every conversation or every historical
message. Independent review, the combined release, and installed checks remain.

## Implementation

`backend-logic/roraArch/services/lookIntoService.js` reuses the same owned active
seat/Verse/medium discovery already used by rows. It counts DMs through the
existing counter, then calls the existing native adapter only for Channel Hub
seats, with at most six seats concurrently. That adapter retains membership,
private-room/channel authority, moderation projection, participation and read
markers. No authority or adapter queries changed. No work-discussion content is
fetched just to manufacture a count where no read marker exists.

Native row and aggregate sums use the same strict nonnegative safe-integer
validator. Missing/malformed counts and overflowing totals fail; a thrown native
read error reaches the existing summary failure handling, setting
`available.lookInto=false`, numeric fallback0 and total to the remaining known
direct rail. Clients retain their last-known failed-rail count. Row dependency
errors still refuse the fresh row response, rather than dropping a failed seat.

Selections retain `targetId`, `subaccountId`, `verseId`; Hub targets retain
`roomId`, `roomName`, `channelId` and their titles. These are the existing sources
for expanded-selection labels and per-row counts. No new response field, route,
schema, read-marker write, migration, notification, or per-target conversation
request. Aggregate Hub reads reuse the bounded batched message projection once
per participating seat; they are not a new cheap SQL aggregate. DM aggregate
reads still avoid preview/body/profile hydration. Separate HTTP reads can see
different moments; this is not an atomic cross-endpoint snapshot.

`walkthrough-2026-11-04.8` changes only the unread section/version, explicitly
defines the known scope and carried limits, and adds two desired examples.
All49 previous desired examples and other package sections are unchanged.
Reader/Showcase `unreadCount:0, canMarkRead:false` are preserved compatibility
placeholders, not evidence that those discussions were read. They are excluded
from the supported unread total. No new client work is implied beyond consuming
the existing counts and .6 availability semantics. Android remains sole client
writer; its final cumulative legal binding request is still due at candidate.

## Evidence

I: sanitized existing test runner (no backend .env, synthetic DB/network inputs):

```
node docs/reports/platform-sweep-2026-10/server/evidence/release-2-2-5-media/run-tests.mjs backend-logic/tests/lookIntoSummaryConcurrency.test.mjs backend-logic/tests/lookIntoChannelHubParticipation.test.mjs backend-logic/tests/unreadSummaryAvailability.test.mjs
```

76/76 Vitest in3files:44 summary/discovery,11 actual native adapter/authority,
21 actual summary availability. Thirteen new cases cover mixed aggregate/row
parity, current adapter count changes, failing native reads, no unsupported work
fetch, invalid counts/overflow, own latest reply, channel-specific/equal-time read
marks, withheld projection negatives and message/read-marker errors. Existing
authority controls include former membership, private rooms and channel policy.
Native model and moderation IO are mocked; this tests use of the existing
authority/filter and markers, not SQL or the moderation implementation itself.
The mixed aggregate test mocks the native adapter; the separate adapter tests
exercise its actual count logic. No disposable DB or live SQL proof this turn.

C/I:12/12 package probes,51 desired examples. These are contract examples, not
51 implementation proofs. `node --check` passes. Input hashes9/9 match fetched
base. SSH push dry-run passed before work. One existing own source binding
refreshed;357 bindings valid, activationAllowed=false. All three Vercel guards
remain false. Legal readiness remains the same four carried NOT READY issues;
no new mismatch. Checks, focused test output, contract probes and readiness
receipt are under `evidence/release-2-2-5-unread-finish/`.

Start check read context/directives/AGENTS and brief Parts1/4/5. The checkpoint
was delivered, but this scoped native aggregate work was not done. Peer #1922
at fetched `b9741a2d704800693dae4a3a16ec42ada5a57250` is W04 Feed client progress;
no binding fold or client merge. #1923 is its start notice. No peer input creates
additional scope. Inbox retrieval recovered #1922 omitted by the initial
latest-N window; no waiting for or polling future updates.

## Limits, release and continuation

PS-FUNC-API-081 is deferred by the coordinator scope bound: Hub participation
scan1000, max24 targets/Verse, wall scan range0..1000, and created_at/read-marker
comparison are unchanged; complete delivery-order/history counts beyond those
known projections are not proven. Reader/Showcase lack unread markers and their
existing per-work failures can omit target projections. No new system for them
in this release. Existing counter SQL policy parity and live load remain
unverified; these fixtures do not classify them as repaired or as new defects.

W06 website/www owner-grant correction and final phone parity carry. Migrations
31–36 remain prepared for the combined owner grant; no migration added here.
This source needs only the normal reviewed backend release; no new environment
variable or operator action. Rollback for this code is the prior reviewed source
through the combined owner-grant process, with no data change. Next: W22, W24,
W26, then C-PRIV/P3; calls and E2EE groundwork OFF last. Continue server-work;
final server-source only when the server package is complete.

MAIN UI TOUCHED: none (server response count data only). SWEEP-SOCIAL ledger
delta0, no reversal due. Skills-used: none. No production reads/writes, SQL,
build/install/deploy, environment changes, user email or phone action. No
check_go-dependent step attempted. All preserved records and recovery evidence
untouched. PS-3.11 stays in_progress; no owner acceptance or installed claim.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/server/context.md` at the
source commit accompanying this report.
