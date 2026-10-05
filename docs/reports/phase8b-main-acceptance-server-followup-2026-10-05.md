# Main acceptance server follow-up — 5 October 2026

Status: **SERVER_MAIN_FOLLOWUP_READY**. S-next, production SQL, deployed API
and real-root/author checks are verified. This report does not declare READY_MAIN. The updated Main
Acceptance brief, including §2A and the server assignment, governs this work.
The owner explicitly confirmed no active/scheduled phone window and authorized
an idle window. A later named phone window freezes deploy/config/schema changes.

## Source and scope

- Published S-next: `6b88d0c3a341061a2e078bde50852f3663331330`, on `main` and
  `server/phase8b-main-closure`, normal fast-forward from docs successor
  `62adecf95a53fdb87aa65c1f46442d877aab3b97`.
- Its exact Git tree is `4783eb2bc43647fa331c28cef25863d919641fd0`, equal to local
  integrated source `fd48c052691f09c1fcebbbf75dafd3676598c431`. GitHub app publication
  has a different commit identity; identical trees were explicitly checked.
- Previous live S: `1941fe5ef4d6d41136f347e2a6946315b646930c`. Accepted starting B:
  `6397f654d895604caede416f54693beeedb30b41`. Resolved Android report head:
  `7f93d4c03b59f39ee096b503dce94901ea28536b`. Read iOS report head:
  `5351f034269d22dc72f0943eabe62b9e09f2da09`, still describing mc2 from
  `046d6e5ea36e66845eda176b842b2ac8e2ae621a`. No new installed B-next/M is inferred.
- Existing dirty owner checkout `/home/iamnaym0ri/projects/rora` and prior
  `rora-p8b-r3` are preserved. Three bounded helpers used separate worktrees;
  the lead integrated and controlled all production changes and live fixtures.
- No phone UI batch, APNs/cohort/environment change, legal activation, privileged
  account creation, broad session revocation or Android version-code change.
  r5/protocol 2, cohort 28,30 and development APNs remain the baseline.

## Coordinator prerequisites and changes

| Item | Result and exact behavior | Evidence tier |
|---|---|---|
| F1 Aesthetic author 404 | Predefined numeric Verse ID was misclassified as self-Verse; author RPC row then normalized incorrectly. Resolve predefined scope first and normalize the single result. Privacy and held/blocked restrictions remain. | 13 actual handler/PostgREST cells; S live fixture 3472 reproduced 404; S-next retest below |
| Held Main create/replay | All successful 201 paths read current canonical publication state. Pending review plus soft-hidden/quarantined adds the existing review marker. A cleared replay omits it, while preserving the original post ID. Required-state lookup failure is 500, refusal remains 422 without persistence. | Current-state, receipt, conflict/concurrency, refusal and edit proof; live replay below |
| S8 time | Live catalog confirmed post timestamps are UTC-valued timestamp-without-time-zone with UTC defaults/session. A column-scoped formatter qualifies affected Main/joined-feed fields, preserving microseconds and existing offsets. Raw cursors remain untouched. | UTC/Chicago and both DST boundary tests; live feed check below |
| Attachments | Main/Look Into: at most 3 files, **12,582,912 bytes each**, accepted MIME plus byte/decoder validation. No extension allowlist or expanded formats. Legacy Verse routes still persist only their first file despite parser count 3. | 31 parser and 5 decoder checks; exact contract linked below |
| Older history | Equal-time boundary reproduced 4/7 rows before fix and 7/7 after. Order by timestamp and ID; opaque nextBefore is `<created_at>\|<id>`. Legacy timestamp input keeps strict-before semantics. Common B passes the opaque cursor unchanged. | Historical/current-schema proof; production tie inventory was zero, not a live lost-history claim |
| Main delete | Existing author-owned Main route and exact-set batch suffice. Single 200 `{deleted:true,postId}`; repeated/missing/foreign/Verse 404 without effects; duplicate batch IDs 400. | Six real router/PostgREST/dispatcher cases, including forced CDN failure and retained cleanup tasks; live cleanup below |
| Inbox §2A | New authenticated v2 resolves current authorized identities and groups the full conversation event set before filters/page. Exact rail/badge unread aggregates replace capped scans. Old routes remain safe. | Twelve current-stack scenarios plus integrated regression and deployed checks below |

Main 201/replay example when currently held:

```json
{"id":3471,"review":{"status":"in_review","reason":"awaiting_human_review"}}
```

This is the additive portion of the existing response. The reason is the existing
canonical hold reason and may differ from the example. Clearing the post removes
`review` on a later replay; an original receipt never overrides current state.

Exact contracts:

- `docs/mobile/main-inbox-v2-contract-2026-10-05.md`.
- `docs/reports/phase8b-main-acceptance-attachment-contract-2026-10-05.md`.
- Cursor/attachment detail: `phase8b-main-acceptance-messages-2026-10-05.md`.
- Content detail: `phase8b-main-acceptance-content-2026-10-05.md`.
- Delete detail: `phase8b-main-acceptance-delete-2026-10-05.md`.

Inbox endpoints are `/rora/main/inbox/v2` and `/unread-count`, with POST `/ack`,
`/read`, `/read-all`, `/dismiss` under that v2 base. Stable IDs are `dm:<threadId>`
and `event:<eventId>`. Direct rows identify their peer; group rows name their
conversation with an authorized sender summary. Protected media authority remains
in force; unavailable identities/pictures receive honest fallback, and historical
stale identity copy is redacted. No DM body or peer read mark is exposed.

`unreadCount` stays exact; `countLabel` is 0–9 then 9+. Grouping precedes all six
existing filters and pagination. Account/filter-bound signed cursors pin the exact
observed event set, preventing late-committed lower sequence IDs from contaminating
old pages or actions. Tokens expire after 15 minutes and authenticate before
bounded decompression. A 3,107-event snapshot produced a 334-byte cursor and
264-byte action token. Returned row IDs remain excluded if deletion reorders them.

Loading the inbox never reads or acknowledges messages. Explicit acknowledgment
only updates observed carrier state. Explicit read/read-all monotonically advances
only the requester's observed DM watermark; later/unseen equal-time messages stay
unread. Dismiss retains underlying events and never reads the DM. New activity
reuses the conversation ID. Mark all covers unloaded items and preserves actionable
requests. Legacy event-only actions and push/badge contracts remain unchanged.
Counts must not be added a second time to the existing Messages or OS badge.

## Recovery, SQL and verification

Fresh encrypted recovery point `rora-recovery-20261005T183530Z.cms` completed
18:35:44.892612Z: 164,404,727 bytes, 471 objects; decryption verified manifest
hashes. This is same-host recovery, not host-loss resilience. Configuration-only
restore had zero person accounts, messages and storage objects. Decrypted material
was removed after setup; the encrypted point remains private.

`TRACK_B_2026-10-05_inbox_conversations.sql` is **applied in production**. Four
new functions supply exact per-thread/total unread counts, the authorized snapshot,
and bounded presentation/read actions. No existing tables, table grants/RLS,
backfill or legacy read function are changed. The baseline was empty. Rehearsal
proved forward twice, exact rollback, atomic failure recovery and reapply. Live
function definitions/owners/configuration exactly match rehearsal; anon and
`authenticated` cannot execute them, `service_role` can. Three backend-runtime RPC
reads returned expected empty results for a nonexistent principal. Both SQL files
and the scoped runner are versioned; live receipt records the recovery hash.

Final integrated verification: **20/20 current-stack tests**, **68/68 Vitest tests**,
**38/38 Node tests**. The initial command incorrectly gave two Node suites to
Vitest; corrected runner invocations pass, with the failed invocation retained as
an execution error. No unresolved isolated-test assertion failure is hidden. Companion receipts
retain content/delete/decoder/since tests without inflating them into one test run.
Legal implementation fingerprints were refreshed for changed bound code; exact
artifact integrity passes and activation remains false. Syntax/diff checks pass.

Inbox proof uses real Express routes, PostgREST and current-schema clones, with
synthetic fixture principals at requireAuth and provider egress refused. It covers
3,108 events, retry dedupe, multiple conversations/two senders, exact 3,107/3,108
rail/badge agreement, filters, private avatars, blocked/unavailable identities,
read elsewhere/new activity, ack/read separation, read-all beyond a page, read
races, forged/foreign/expired tokens, membership loss and two-connection late
commit behavior. These are isolated API tests, not physical phone acceptance.

## Live operator and successor checks

The owner's actual active root session was independently verified and the portal
reloaded. A separate ordinary browser signed into controlled adult 28; neither
phone installation/session was replaced. Only benign private blue-square posts
3471 (Main) and 3472 (Aesthetic) were created. No harmful public fixture was used.

Actual root checks on both fixtures passed: held private review bytes 200/no-store;
anonymous review denial; missing expectedReviewVersion 428; stale version 409;
current Clear 200; Mature classification and root lowering to General 200; Remove
and current Restore 200; private review bytes close with 404 after the decision.
The real browser rendered the held 64×64 image and private-review notice. Normal
held-media gateway requests from author and anonymous were both denied. Read-only
audit joins confirm the supplied real root actor for every recorded action group;
no privileged UUID, private portal address or credentials are published.

Deployed checks passed on S-next: Main held replay returned 201 with current
`in_review/uncertain_result`; after real-root Clear the same operation returned
201 with the same post ID and no marker. Aesthetic author GET, edit and edited
GET all returned 200. The edit invalidated the old root review (409). A subsequent
fresh Clear also encountered a concurrent canonical change and correctly returned 409; a fresh
review then cleared successfully. That failed assertion is retained in the raw
receipt as an expected concurrency boundary discovered by the runner, not a
hidden successful attempt.

The joined feed returned 68 offset-qualified timestamps. Authenticated inbox v2
returned 11 distinct rows, one conversation with authorized peer 30 and a protected
avatar reference, no message body and no peer read mark. This was read-only: no
inbox acknowledgment or DM read action occurred on live phone state. Legacy inbox
returned 200; anonymous v2 returned 401. Exact deployed admin HTML/assets match
the unchanged bundle, including `index-DSLw5pjr.js` SHA256
`98eb3abc05fb761382fa278375e516dc9c69c324363e439e49c72cd8cac981d6`.

API revision `cd791c02-64ad-44c0-82d0-670b90ad90f0` and dispatcher revision
`6bd19e4a-29e2-41b4-a78f-b8eb9007e66d` successfully serve S-next. Unchanged
embedding revision `874e9ad4-a838-4a4c-897f-893e092eb0ca` remains on S and its
health passes; the new source trigger was skipped. All GitHub deployment statuses
for S-next, including Vercel, are successful. API health reports healthy Supabase,
session store and Redis. Initial cutover sampling saw a transient connection
error; stable recheck passed. The portal verifier also initially lacked its old
local PRIV_PORTAL_TOKEN input; deriving that input privately from the supplied
ADMIN_PANEL_SITE fixed the verifier, with no production variable change. Direct
Vercel credentials still return 403; GitHub statuses provide the supported path.

Author deletion of both fixtures returned 200, subsequent reads 404 and repeated
Main deletion 404. Final storage/cleanup and audit state are recorded in
`fixture-cleanup.json`; the separate ordinary test browser is logged out alone.
Both storage objects are absent, both ownership rows are marked deleted, and
neither has an active reference. Four derived activity rows tied exactly to these
labeled fixtures were removed after checking both posts were absent; moderation
audit records remain intact. Both asynchronous cleanup rows completed with disposition `removed`, no error,
at 19:23:58.080Z and 19:23:58.326Z after the required purge drain. Earlier
`media_purge_pending` retry state was allowed to settle normally. Final evidence
is in `fixture-cleanup.json`. The tracked four disposable proof containers
and network were verified absent, and the decrypted restore was removed. Operator
access is retained privately for upcoming owner windows. Final comparison preserves
A16/account 30 revision 21 and iPhone/account 28 revision 19, both confirmed on
protocol 2/development. Three subsequent API health probes all returned 200/ok at
S-next; one earlier final snapshot had a transient fetch failure, retained in its
receipt rather than substituted for these explicit rechecks.

## Historical correlation completed

`phase8b-main-acceptance-correlation-2026-10-05.md` and adjacent evidence close
both requested investigations at their stated evidence tiers:

- A16 normal logout/login/registration is corroborated by HTTP 200/200/201,
  correct account/session attachment and revision 19→21. iPhone remains revision
  19 with the original attachment timestamp. The intermediate detached row and
  reason were not retained; no fresh traffic during that interval is invented.
  A7 does not need an identical repeat merely for server correlation.
- Seven Oct 4 iPhone deliveries map to distinct events/messages, each accepted on
  attempt 1, with seven diagnostic NSE runs and fourteen successful display/avatar
  requests. Two n9/badge-11 runs are **different events 1825 and 1826**, not retry
  duplication. Event 1824 was superseded. The later message already existed when
  the earlier notification counted unread state. Database joins are direct;
  matching NSE/HTTP intervals is explicitly chronological inference. Actual NSE
  active/sound fields support the diagnostic first-alert tier, not clean-phone
  sensory acceptance.

## Remaining acceptance and rollback

The server does not claim READY_MAIN, an accepted B-next/M, clean phone install,
VoiceOver/TalkBack, swipe/picker behavior, actual call or notification sound.

| Remaining row | Owner/dependency |
|---|---|
| Shared inbox identity/grouping/read UI, left/right gestures, Main Delete entry, attachments and accessibility | Android integrates accepted S-next into B-next; both phones exercise the same shared source |
| W-A / W-I affected scenarios and clean first-alert sensory evidence | Named device controller and UTC window through owner; server correlates attempt/requested APS/display/badge without sends or rollout outside the scenario |
| Normal end-this-session and still-existing-binding account replacement | Device lead exercises supported normal UI; prior stack proof and simple logout are not substituted |
| W-M second-viewer held/refused create/edit/delete and device feedback | Real second adult viewer/device; server has root and author access, not a supplied account-30 browser login |
| Two-sender group on actual phones | A third accessible adult and valid controlled relationship; account 54 remains unconfirmed, minor 78 is not repurposed |
| Final M compatibility | Android proposes M, iMac acknowledges clean install/archive, server compares actual API contracts; no SHA-only parity claim |

Rollback: deploy a reviewed application revert to S behavior first. Clients with
new composite history cursors reload the thread if returning to S. Remove v2 API
and exact-count callers before running the paired rollback that drops only the
four newly introduced functions. Existing event records and old endpoints remain.
No environment rollback is necessary. Recovery point and migration hashes are in
the live receipt. Root access is working and is not a remaining generic blocker.

## Owner handoff

The final report, companion contracts/reports and adjacent evidence are copied to
`/mnt/c/Users/roras/Downloads/roraDev/2026-10-05-phase8b-main-closure-server/`.
`receipt.json` is the compact prerequisite/completion checkpoint; the owner-copy
`main-acceptance-publication.json` records the final docs successor separately
from deployed S-next. Return this packet to the central coordinator through the
owner. Future named windows can use the retained root access and read-only
correlation paths; no unattended traffic is left running.
