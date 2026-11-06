# Release 2.2.5 — iPhone install and live checks

Execution `imac-mw5bhxrw-66g2o`, PLATFORM-SWEEP revision 3, 6 November 2026.
Release `ddfbe34e8a03efd6bb8284e139cfc19375f7c678`; product
`a3fd4f77098a7b9865c4294d12def5a1f222f693`; native
`d2c298e715dafa0a30bcee6260f50e8eefd36601`.
Authority: owner live confirmation #2110 and deploy verification #2112, plus
this dispatch's explicit post-release phone, Main DM and account-28/30 voice-call scope.

The release is installed in place. The owner ended the retry with “mark checks
complete” after confirming two-way voice audio. This report records the completed
checks and the limits below; it is an installation receipt, not a blanket feature
or store pass. Retry2 reused the exact installed artifact, with zero build/install.
Post, GIF, generated-image, Save to Photos, Universal Link routing, cold-link
deletion, internal Back and the paired voice/output-volume/end-card checks have
live evidence. Test post3515 and messages356/357 were reversed; calls59/60 are
ended on the server.750 remains partially corrected. Incoming-message island and
uninterrupted background audio are not verified.751 records a stale connected
notice and nonterminal local intent after the background transition. No product
code changed in either attempt.

## Build and install

Fetched the exact release and verification refs; all 15 supplied artifact hashes
match. The release iOS tree equals native d2c298e7. Staging used 5,835 exact
component blobs and the required 31 bound documents. An initial mobile build
stopped before module transformation because those documents were omitted from
staging. Their exact Git blobs were restored; the original failure is retained.
This was a staging mistake, not a product defect. The legal guard was unchanged.

`check_go("ios-build")` allowed the work and the corrected staging resume;
`check_go("ios-install")` allowed the single in-place install. Exact-lock
`npm ci`, ordinary `npm run build:mobile`, Capacitor iOS sync and the one completed
Xcode signed compile passed. Mobile checks: 17 isolation, 18 operation, 9,813
freeze and 357 legal bindings; 69 text assets / 9,158,220 bytes / zero forbidden
findings. Xcode 26.3 used iOS SDK 26.2. Deep/strict signature verification passed.
The signed app carries Sign in with Apple, Declared Age Range and all three
Associated Domains. The existing 15-type privacy manifest includes PhoneNumber.

Installed `com.rorasocial.app` version `1.0.0 (1)`, development signed. All 154
installed assets match the built artifact; installed entry is `index-pygzh_Mj.js`.
This is an ordinary release-client development install, not an App Store archive.

| Artifact | SHA-256 |
| --- | --- |
| `Rora-ddfbe34e.app.zip` | `7158e3e8c56e7c22b4d2ab625a262b0629a6744bf19665888d276619d5e5702f` |
| App executable | `9a5e0cfb7b2357544883e0240ec141c34ce8b426f1d823794e18ad26fb060ca4` |
| App debug dylib | `b63e3d442c393284c1414dd4a6571d1fcffc87628edd759427da0bee59396735` |
| App privacy manifest | `2d81a646a2ad25324215c00129c823d8cf726f6c4e0c7fe5e0bc349c9673d0ee` |

Receipt URI: `receipt://imac/ddfbe34e8a03efd6bb8284e139cfc19375f7c678/Rora-ddfbe34e.app.zip`.
The local artifact is under `.b6-builds/platform-sweep-release225-ddfbe34e/`.
Do not rebuild or reinstall on a continuation of these remaining paired checks.

## Live results and reversals

Native inputs use WebDriverAgent/XCTest. Screens and native accessibility trees
were read before actions. Web Inspector observations are labeled read-only and
are not presented as touch proof. The capture index hashes private frames and
receipts; unrelated phone content is not published in this report.

| Check | Installed/live result |
| --- | --- |
| 742 / 745 author receipt | One Private text-only post 3515 in owned Grunge V 138, persona 227. Ordinary author card before create response, no scan/progress notice; one committed operation. |
| Bare / app / www links | All three hosts open Rora and resolve 3515 on both cold and warm paths; nested `/feed/item?postId=3515` also resolves it. No observed redirect loop or black screen. |
| 750 visible landing | Caption visible now; remaining Close-control clipping described below. Not a blanket pass. |
| C-731 / internal Back | Native edge swipe closes focus while staying in the Verse. From a nested cold link, real Remove closes focus; one DELETE and authenticated 404 prove reversal. |
| Main DM GIF + text | One message 356 to account 30 in thread 2, generated geometric Giphy image, full/released receipt. Unsent once; absence proved. |
| Generated image / viewer | One message 357 to account 30, owner-generated purple/teal PNG. Native attach starts staging; send reaches full/released state; viewer opens. Unsent once; absence proved. |
| Save to Photos | Native Save Image succeeds without a permission prompt. New generated copy visible in native Photos picker; picker canceled without selecting it. |
| GIF half sheet / keyboard | Sheet remains 424 pt tall: y472..896 without keyboard, y84..508 with keyboard. Search remains 48 pt. Native Done restores viewport. |
| Search users sheet | Empty query, no history change. Input stays visible at y130, height31.984 pt; top sheet height464 with keyboard /472 after Done. No claim that every sheet variant passed. |
| Forward sheet | Friends read failed; generic timeout closed, no recipient or forward selected. Variant could not be completed. |
| Call UI / end card | Session59 created, local join/setup succeeded, iPhone showed connected voice room and Calling. Ended unanswered with no account30 answer; terminal end card matched server. |
| Incoming island / paired call | Attempt1 lacked counterpart. Retry2 below proves paired voice, owner-confirmed two-way audio and native output gain. Island remains unverified after owner redirected to the call. |

All timestamps below are UTC. Passive network events use the host capture clock;
DOM observations use the device clock. Their recorded ordering is evidence, not
a calibrated cross-device latency benchmark.

### Post 3515

Caption `[sweep-test] iPhone release225 links 20261106 ddf`, operation
`dd852c43-8775-4d0f-b697-e3a15c659729`. One create request at
18:50:31.811964; HTTP200 committed at18:50:33.705340 (host interval1.893s).
First ordinary author observation18:50:32.091, composer closed and no progress
notice; canonical action later cleared. No replay or duplicate create.

One DELETE at18:57:51.136136, HTTP200 at18:57:52.356106. First sampled closed
focus18:57:52.468, still `/verse/grunge-v/feed`. Authenticated detail GET404
at18:58:01.208. This delete is the fixture reversal and C-731 proof.

### Messages 356 and 357

356 caption `[sweep-test] iPhone R225 GIF plus text 20261106`.
Generated cube/pyramid/spheres GIF: Giphy `3o751WKykUFxUtrIiY`, 540x540.
Server created19:05:35.036, released19:05:35.139309; full receipt read19:05:41.092.
One native Unsend confirmation; GET200 at19:09:02.404 shows zero matching IDs,
caption matches and DOM matches. No other account was a counterparty.

357 caption `[sweep-test] iPhone R225 generated image 20261106`.
Existing owner-generated `sweep-test-740-native.png`: purple field/teal rectangle,
192x192, 525 original bytes; no human image. Pick-time upload request19:13:00.100998
returned201 at19:13:02.126369. At Send, status200 at19:14:15.437716 was followed
by send-staged at19:14:15.442234,201 at19:14:17.134058; no second upload request
in the capture. This proves staged transport, not an independently observed
vendor scan/cache decision. Server created19:14:16.766,
released19:14:20.531381; full receipt read19:14:26.917, image/png1474 stored bytes.
Viewer and native export completed; the saved generated photo is visible as
November06 1:17PM in the picker. No OS consent was tapped. Original and saved
generated local copies are retained; no Photos-library deletion was authorized.
One native Unsend confirmation; GET200 absence at19:24:21.341.

A long press during GIF action discovery opened an OS image menu; it was
dismissed without choosing an action. The successful reversals used native
own-row selection and Message actions. The export extension's accessibility
rectangles were relative to the extension; an initial inert header tap did
nothing, then a fresh visual target selected Save Image. No external recipient
was selected. These exploratory inputs are retained, not counted as passes.

### Attempt1: call 59 and owner prerequisite

One voice-call create to account30 at19:27:58.830391; create200 at19:27:59.611485,
join200 at19:28:00.411963 (participant60), setup200 at19:28:01.426346.
The iPhone showed “Connected to voice room”, Calling, and “Encrypted in transit ·
not recorded”. The call menu exposed volume controls. Account30 never answered.
Server ended it at19:29:29.548762; terminal GET200 at19:31:49.666 confirms
`answeredAt=null`, `endReason=unanswered`, `canJoin=false`, duration90 seconds.
The overlay closed and end card showed1m30s. No second create, join or end write.

The volume helper found the call already gone and failed its pre-input assertion;
no volume adjustment was sent. Two-phone audio, WebAudio volume effect and
background behavior are **UNKNOWN**, not failed product checks. No camera or
call-media recording was enabled. No token value was logged. The local intent
for session59 is `terminal=true` and retained as a receipt, not a pending call.

The owner was asked to answer on the A16, but the attempt ended before an answer.
The unanswered outcome was then corrected explicitly in commentary. Remaining
work needs the owner/counterpart ready on account30 and a coordinated phone turn.
Do not redial unattended, reinstall, recreate3515 or resend356/357.

## Remaining PS-UX-IOS-750

Same existing P2 finding, pinned to PLATFORM-SWEEP r3 / W-06, Apple HIG
2026-10-28 and WCAG2.2 AA where applicable. The prior offscreen target at y955.5
is corrected: the caption appears at y144.6875. However app warm from profile,
app cold, bare cold, www cold and nested cold settle with focus top-26.5 and
both Close controls y-16.5..31.5, under the status bar. Thirty settled observations
per flow and native frames support this result. Warm bare/www from the feed
instead place focus at47.5 and caption218.6875.

Read-only geometry shows `.verse-surface.scrollTop=982`, nested `.layout-grid`
top-982 and an empty root `--verse-safe-top`. Source inference: the shared
`useFocusLinkLanding.js` temporary scroll margin / `scrollIntoView` path at43–48
needs Android review with the real iOS safe area and nested scrollers. This is
not a proved native entitlement defect. Android owns the shared fix. Preserve
validated query handling, focus identity and Back/deletion behavior; no broad
redesign. No extra fixture is left for cleanup.

Ordinary reads also timed out in Forward and on return to Main Feed. Final native
screen shows Main Feed's “Can't reach Rora” card while `/me` is200. No Retry was
pressed and no root cause is asserted. Carry this observation with the existing
read-timeout/PS466 work; do not fold it into a new claim that750 caused it. Peer473
remains separately carried to2.2.6.

## Attempt1 preservation and final state

Fresh account28 preservation was read before build, immediately before install,
after install and before the live flows. Before/after install the original12
rows were byte-identical (7 drafts,4 actions,1 mutation), working=durable journal
SHA `61db9bf80c57fd9c85e8ed44a25a4afc66237b7a9884852fefa90e5e531f24f6`.

Final19:38:50.619: account28, `/me`200, Main Feed,0dialogs, keyboard closed,
active element BUTTON, viewport414x896. All12 original **values** remain exact;
11 original full rows remain exact. The already-empty Main thread2 draft only
has an updated timestamp, still zero text/files and the same value hash. One
terminal call59 receipt adds the thirteenth row (7 drafts,5 actions,1 mutation).
Final working=durable SHA
`df8dad58bd861a605d206ad0cfc8a751dd86e93f8de8a1891bbfb5d4740cc9f4`.
Both old unknown attempts are unchanged; no resend, discard or noncommit claim.

Preserved failed shares2937/1849/1943, Showcase717 mutation, roomfb50206e,
legitimate drafts, Photo312/event1917 and Video323/event1928. Prior3511/3512/3513
cleanup was not repeated. No logout, account switch, network, VoiceOver or text
size change. No OS prompt remained. Owned WDA34337 and forwards34335/34336 stopped.
Main Feed is foreground with the read-error card noted above, not a claimed
successful feed load.

No backend/shared/native product edit, migration, production deploy/environment
change, email, App Store record or upload. MAIN UI TOUCHED: none in source; only
the specifically authorized Main DM/call/sheet test flows were exercised.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md), under
the current dispatch's explicit social/call authorization. Attempt1 stopped for the paired-phone prerequisite; retry2 cleared it. The current
dispatch and owner instructions authorize these social/call actions.

Evidence: `evidence/release225-ddfbe34e/`; social actions: `social-ledger.md`;
continuation state: `context.md`. Source/fixture claims from earlier verdicts
carry at their stated scope; this report does not claim store or seal readiness.

## Retry2: completed paired call and scoped closeout

Prior blocked handoff #2116 is delivered at docs a500d0852. Before any mutation,
read the actual execution messages, fetched remote refs, installed identity and
account28 recovery state. All13 prior rows matched, and154/154 installed assets
matched again at19:59:57.321976Z. No rebuild, reinstall or earlier fixture replay.
WDA first timed out enabling automation; only the owned failed tooling stopped.
After the owner's “pass entered”, one fresh WDA start worked. No passcode value
was requested or recorded.

The owner said “Ready now”, then “just start the call please” instead of sending
the requested tagged incoming message. The bounded island observer saw no island;
this is **not a product-failure verdict**, since no controlled incoming fixture
was established. No incoming-island pass is claimed. A later untagged message was
visible in the conversation during owner-present use; the agent sent no text in
retry2 and did not remove that owner content.

### Call60: installed/live and owner evidence

ONE native start, Main thread2, account28 to30. Create POST20:13:29.722163Z,
HTTP20020:13:30.888562Z; join20020:13:31.656194Z; setup20020:13:32.762404Z.
Server started20:13:30.470248Z and answered20:13:42.707395Z. At20:13:54.002Z,
read-only SDK state showed connected, remote identity user:30, live subscribed
microphone tracks, local camera off, WebAudio mixing enabled and running.
The owner explicitly confirmed **“Audio works both ways”**. That is owner
listening evidence; no audio recording or agent audibility measurement occurred.

Native Call menu exposed output75% and input75%. A native drag moved output to26%
at20:15:00.239Z. Remote track gain moved from0.5625 to0.1950189769268036, agreeing
with the output multiplier and unchanged participant multiplier. Native fine
adjustment restored exactly75%, track volume/gain0.5625 at20:16:14.769Z; input
remained75%. Intermediate74%/76% values and the pre-input helper syntax failure
are retained privately; the latter caused no gesture. The peer briefly muted its
microphone during these observations; final remote track was unmuted/live.
The muted HTML audio element is not evidence of silence: this path routes remote
audio through the running WebAudio gain node.

Native Home at the20:16:56Z sequence placed Rora in background (app-state3,
SpringBoard foreground). At20:17:03.162Z the document was hidden and local room,
overlay and audio elements were gone. Native activate returned Rora; at
20:17:07.339Z the local room was still absent. **Continuous background audio is
not proven.** Source inspection explains deliberate local teardown:
useCallController.js50–65 clears the room/session on inactive media, and
useLiveKitRoom.js336 also disconnects. No background capability was added.

Authenticated GET at20:18:03.604Z confirms call60 ended, reason hangup,
endedAt20:17:08.952069Z, duration218s, canJoin=false. No termination request was
sent by this retry's native automation; no attribution of the remote hangup is
inferred. Native end card shows **Lasted3m38s**, matching the receipt. It remains
as call history. No replay, second call, camera or call-media recording.

### PS-FUNC-IOS-751: stale call state after background

The same final conversation frame still says “Connected to voice room” above the
ended218-second card. At20:19:31.401Z the recovery intent for session60 still has
terminal=false/rejected=false despite the independently read server terminal
receipt. Register751 P2 for Android/shared-client review. Source inference:
clearVcRoomState clears callSession, which tears down its terminal poll; the
inactive-media callback does not clear the connection notice or reconcile the
persisted intent on resume. Keep media-off behavior and receipt-first safety;
reconcile exact60 read-only before completing its local receipt. Never blindly
create, rejoin, terminate again, or discard the row. This known-ended session is
not either of the two older unknown post operations.

### Retry2 preservation and disposition

Final20:18:57.653Z: account28/me200, MainFeed foreground,0dialogs, keyboard closed,
loaded feed cards. Earlier ordinary read timeouts remain recorded, not declared
fixed by that successful load.13 rows remain;11 full rows exact. Empty thread2
draft retains its value hash with only timestamp changed; the existing terminal59
call-intent slot now records60/nonterminal. All12 pre-install value hashes remain
exact, both historical unknown rows unchanged, push hashes unchanged, no added or
removed row. Working=durable SHA
`6cd05c41b54cdc8153864ce55d36d16527175f67ab458134b00e904e848d3468`.
Final local60 discrepancy is preserved, not cleared by audit code. No new post,
image, GIF or message was sent by this agent in retry2. Thread2 GET200 at
20:18:28.690Z contains zero tagged sweep messages; prior reversals carry.
Owned WDA39154 and forwards39152/39153 stopped. Account, network, VoiceOver and
text size unchanged. Five inherited untracked entries preserved.

Owner “mark checks complete” ends this phone run. Publish ios-installed with the
existing app receipt and these scoped results;750/751 go to Android through the
coordinator. Island, other untested sheet variants and uninterrupted background
audio retain their explicit limits. Keep473/PS466 and store/seal work separate.
No new prerequisite or unattended call is requested. Skills: rora-iphone under
current explicit authorization. Evidence: `evidence/release225-ddfbe34e/retry2/`.
