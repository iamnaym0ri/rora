# Release 2.2.4 — iPhone receipt

PLATFORM-SWEEP r3, `ios-release`, execution `imac-mvzzgory-9nyps`.
Inputs: release-source #1839, deploy-verified #1844, phones-available #1395.
Source **`77f4db665eb4de6f95fadad6780ce5315615ce01`**.

**INSTALLED by verified artifact reuse; both scoped live checks PASS.**
PS-FUNC-IOS-732 now renders the sender's room-only image from server bytes.
PS-FUNC-IOS-740 stores the native-picked image, publishes normally in Feed and
own profile without scan UI, and removes normally. Both new test items were
reversed. Account 28's seven recovery rows and push-state hashes are unchanged.
No new native or shared-client change, rebuild or reinstall was needed.

## Source and installed identity (I/C)

Read current context and all new board inputs first. The prior parity handoff
#1837 was complete; this release's live checks had not run. Fetched the release
and deploy-verification commits from the remote. All eight supplied artifact
SHA256 values match. #1844 explicitly supersedes the earlier blocked disposition
in its immutable checkpoint documents; no new access workaround was attempted.

Exact comparisons against installed candidate
`d90d4f0196a3e44322a6c674221ba878b47995a3`:

| Tree | Release and candidate identity |
|---|---|
| `rora-frontend` | `7a80f6dda39e85ade4021443c2382987cb965a35` |
| `rora-frontend/ios` | `50736967b4959a3030f30445692a191f430d2867` |
| `shared` | `f970521aaada8bc0759b92099bac2618e6314fae` |

The complete commit diff has 21 documentation files only. Native also equals
`35b27392b4df3f7147fbccf2111988492968991c`. The saved ordinary signed ZIP rehashes
to **`10d79e4a7d8f30cae3ad4037c7339d9349386e125cb40c912c9b18278b0f4259`**.
Fresh installed reads match **154/154 assets**, entry `index-CkJB-Cwt.js`.

The task explicitly requires reuse when client and native match, so there was
no build/install side effect and no new check_go call. The prior guarded build
and in-place install carry: ordinary Debug 1.0.0 (1), Xcode 26.3 / iOS SDK 26.2,
iPhone only, SIWA/Age Range entitlements, privacy manifest including Phone Number.
Receipt URI for this release:
`receipt://imac/77f4db665eb4de6f95fadad6780ce5315615ce01/Rora-d90d4f01.app.zip`.
This records equivalence to R; it does not claim a new binary compiled from R.

Prior source/fixture parity #1837 and server reviews #1824/#1830 carry unchanged.
No historical test suite was rerun. Exact-release CI acceptance is server #1839;
all required jobs passed there without the prior binding exception.

## Fresh preservation and method (P2/I)

At 01:04:55.568Z on 3 November 2026 (phone clock), Rora was foreground on Main
Feed, account 28, `/me` 200, seven recovery rows, working = durable. Fresh health
returned exact R. The native rora-iphone skill used its exclusive device lock;
each input located its target afresh and checked the foreground. No prompt,
SpringBoard, call screen or WDA failure interrupted the flow.

Only the approved generated PNG already in Photos was selected: 192×192,
525 bytes, SHA256
`e68c25b70abf26aaf880c8479d1b55a83a2e925d95e7f98c622d828f032b9a37`.
Native Photo Library selected that exact file once for each of the two tests;
no other photo was selected. There was no Inspector file injection. Newer Photos
items meant the fixture needed a native scroll into view. Raw Photos captures
stay private; git contains scoped metadata and capture hashes only.

All network times below use the observer's **host UTC, 3 November**. DOM times
are labelled separately. Script elapsed values include fresh-screen/input guards;
no duration is calculated across host and phone clocks.

## 732 — room-only server image (P2/I/live)

Account 28/persona 1, already-joined Aesthetic Verse 1, existing room 2 (`main`).
Caption: `[sweep-test] iPhone R2.2.4 room 20261103`.
Stage **`286cba80-0255-496a-a6ef-22766524bbd8/0`**.

- Pick-time status 200 `absent`; one upload starts 01:10:37.077621 and returns
  201 `stored` at 01:10:38.562195. Stored UI observed after **6.934 seconds**
  from picker-Done script start.
- Native Send reads the same stage as stored, then sends once. `/verses/chat/send`
  returns 200 at 01:10:59.056095. New message:
  **`09820d59-f3da-4647-922c-63c5cc7593dd`**.
- Read-only message API confirms `room_id=2`, **`channel_id=NULL`**, sender persona
  1. Its server media URL returns **200 image/png, 1,474 bytes**. Displayed image
  is complete at 192×192. Displayed bytes and server bytes both hash to
  **`31e2a40584928335f49d03bf5654fce5ebf741d4032d44240eac9b4c61899abe`**.

The rendered `src` is a blob URL because the existing `ProtectedImage` component
uses credentialed server fetch → blob in Capacitor. Hashing that displayed blob
and comparing it to a fresh read of the message's server URL proves this is the
server image, not the original 525-byte picker preview. The API media handle is
recorded by hash, not copied into the report. No “Image unavailable” fallback.

Native deletion sent one DELETE, 200 at **01:12:27.950316**. Message list read
200 at 01:12:30.335Z phone time: no message ID or exact caption match. Fresh
preservation before the next flow (01:13:04.593Z phone) still matched all seven
original rows. No room draft/stage residue or replay.

## 740 / #286 — native Only-me post (P2/I/live)

Same account/persona/Verse, Only me observed in composer. Caption:
`[sweep-test] iPhone R2.2.4 post 20261103`.
Stage **`4082cb92-231d-4c34-b800-279959962d0b/0`**.

- Pick-time status 200 `absent`; one upload starts 01:15:12.730501 and returns
  201 `stored` at 01:15:14.124038. Stored UI observed after **6.104 seconds**
  from picker-Done script start, with no visible scan or failure notice.
- Native Post checks the same stored stage, then one Create returns 200 at
  **01:15:35.325163**, post **3509**. Feed shows its completed 192×192 image at
  the first completed-publication observation, **3.741 seconds** from the publish
  script start; no scan UI or Done step.
- Native You opens own profile. First ready observation at **01:15:53.711Z phone**
  finds the exact caption's post, image complete 192×192, media state ready,
  no review/scan notice. The own-post API also reads the post normally.
- Native Post actions → Remove post → Remove sends one DELETE, 200 at
  **01:17:52.142554**. “Post removed” appears; focus closes to Feed and its card
  is absent at 01:17:54.262Z phone. Own list returns 200 with zero ID/caption
  matches at 01:18:04.054Z phone.

There were two image uploads total (one per flow), one room send, one post Create,
and one deletion for each. Each Send reused its stored stage; no retry or binary
re-upload. Ordinary viewing may produce automatic activity/heartbeat requests.

## Final state, limits and next action

Native Exit Verse and Feed returned Main Feed. At **01:18:56.581Z phone**, account
28, `/me` 200, Rora foreground, BODY focus, zero dialogs, full viewport 414×896.
All seven recovery rows and all push hashes exactly match the initial read.
Working = durable journal:
`ffb8532ede92d85dd658d3e18c2534d200f060470ec63e5a4fcfc431d1b68381`.
No new test draft or stage remains. The three failed shares, 717 Showcase row,
Main thread-2 draft, old room operation and empty Look Into draft are preserved.
Final health 200 confirms exact R at 01:18:57.409Z phone. WDA and both forwards
stopped. Generated Photos fixture retained; no photo-library deletion.

PS-FUNC-IOS-732 -> verified for this scoped sender/live proof plus carried source
review; PS-FUNC-IOS-740 -> verified with combined-release live evidence added.
PS-3.11 and PS-3.26 remain in_progress pending the server's overall reconciliation.
Other-audience/class checks carry separately from server review/deploy evidence;
this turn tests one existing room and the author. No forced held/rejected media,
network fault, timeout, call, cross-account or store flow was introduced. “Post
removed” is the normal user-deletion notice, not a new moderation-rejection test.
Backend storage purge completion belongs to the server's reconciliation.

Server: use room message 09820d59… / stage 286cba80… and post 3509 / stage
4082cb92… to reconcile the new tests read-only, then verify release 2.2.4 after
both phone receipts. Do not recreate these tests. No owner acceptance, archive,
App Store submission or seal is claimed.

MAIN UI TOUCHED: none authored. Skills used: rora-iphone. No product changes,
production SQL, deploy/environment change, user email, call, account switch,
logout, uninstall, data clear or network-setting change. Five inherited untracked
entries and all three false Vercel deployment guards are preserved.

/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/release224-iphone-receipt.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/evidence/release224/
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/social-ledger.md
/Users/josh/Projects/rora-main-b4/docs/reports/platform-sweep-2026-10/imac/context.md
