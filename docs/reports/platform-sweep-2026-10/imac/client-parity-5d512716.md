# Final 2.2.5 iPhone parity — changes required

PLATFORM-SWEEP r3 / imac-parity-client / **imac-mw35xt6y-upk9c.a2**.
Client **5d5127165aa171777ca312deecc40ab9542c054c** (#2042), native
**d2c298e715dafa0a30bcee6260f50e8eefd36601**. Review base #2009:
3863279de129cc8d2064596fd94fad43c4373f7f. This owner retry resolves the
attempt-1 automation prerequisite. One build and one in-place install completed.

**CHANGES-REQUIRED: PS-UX-IOS-742 remains partially fixed; new PS-FUNC-IOS-745
confirms that the new receipt adapter cannot finish a successful text create on
production R2.2.4.** No new Aesthetic post was submitted after that fixture
established the incompatibility. The old unknown #2009 draft remains intact.
These are source/fixture defects, not claims of another live post failure.

## Required corrections

### PS-UX-IOS-742 — P2, immediate author posting still waits for acknowledgement

The upload percentage/progress copy was removed. However,
`rora-frontend/src/verses/aestheticPhone/AestheticPhoneComposer.jsx:603` still
awaits `postStages.post` before `authoredPosts.remember` and `POST_CREATED`.
While pending, uploading is true and the author stays in the composer.
The owner's 1 November #286 rule requires a normal author-visible post immediately.

I/fixture `delayed-author-probe.mjs` executes the actual submit callback with a
controlled unresolved promise: request1, uploading=true, authorRow=false,
navigationIntents=0. Only after resolution: uploading=false, authorRow997,
navigationIntents1. No HTTP or device write. Required: optimistic normal author
presentation with the frozen operation identity, safe unknown recovery, and generic
refusal/removal replacement. Removing progress text alone does not close742.

### PS-FUNC-IOS-745 — P1, older-server success becomes an unrecoverable unknown

The coordinator explicitly requires graceful behavior while production remains
R2.2.4, source 77f4db665eb4de6f95fadad6780ce5315615ce01. Its create handler
`backend-logic/verseArch/verseService.js:14577` returns200 `{ok:true,postId,post}`
and does not provide the new operation status route. Candidate
`src/platform/composerStages.js:165` saves a submitted operation then dispatches
POST before establishing server support. `textPostReceipt.js:17` requires the
new typed operation and committed fields. The valid legacy success is therefore
classified unknown; later reconciliation calls a route absent from R2.2.4.

I/fixture `legacy-api-probe.mjs` uses the actual composer engine/recovery store
with the pinned old response contract and status404. Successful200/post901 becomes
unknown, durable operation remains, and later attempts/remounts issue status reads
only. Exactly one POST: the no-duplicate fence is correct and must stay intact.
The incompatibility leaves users unable to complete the flow after a successful
write. This is not evidence of live duplication or a server authorization defect.

Required: establish compatible receipt support before any create dispatch and
provide a safe unsupported state, or obtain an explicit compatible-server ordering
decision before this client is used. Do not accept an untyped response as an
absence/receipt, discard an uncertain operation, or add blind resend. Add the
successful-legacy-response/missing-status case to the realistic compatibility tests.
Server deployment and migration remain the owner's release actions.

## Source, fixture and build evidence

- Fetched exact source and docs 70ad7cde; all8 supplied artifact SHA256s match.
  Docs receipt changes only eight Android docs/evidence files. Backend/shared trees
  equal reviewed aeebc5af. Prior backend#2036, bindings#2041,743/744 passes carry.
- Inspected cumulative83-path client delta and touched posting/call/session/sheet
  contracts. Independent96 focused Node cases pass (text recovery, staged composer,
  review projection, call adapters/lifecycle/exit/minimize). The two additional
  actual-method probes above expose gaps not covered by that passing suite.
  An initial prerequisite-only run lacked TypeScript/node_modules and one exact
  fixture import; the recorded96 pass ran after the locked install and exact
  source fixture extraction. No expectations or product source were changed.
- Fresh GitHub job reads:10/10 required jobs success, one configured schema skip.
  Run-to-commit association comes from the hash-verified exact-head artifact.
  Runs41979399091,41979399143,41979399096; no CI rerun or exception for this client.
- Build composition: exact candidate plus42 tracked native files fromd2c298e7.
  2821/2821 raw Git blobs match. A first path-filtered hash pass falsely flagged
  three CRLF font licenses under the scratch prefix; direct raw-byte/Git-blob
  comparison proved all three exact, with no edits. Lock SHA256
  2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e.
- `check_go` approved each required stage with retry `state_verified`: npm ci,
  intact build:mobile, cap sync ios, Xcode signed build, then one in-place install.
  Ordinary guards passed:17 isolation files,18 operations,9813 freeze,357 legal
  bindings, zero private-plane findings. Xcode26.3/iOS26.2, Debug1.0.0(1), iPhone
  family[1], strict signature, SIWA, Declared Age Range, three applinks,
  Photos add description and15 privacy types. No store archive/upload.
- Installed154/154 asset hashes match. Entry index-DixZ0C6C.js. Signed executable
  cd3c61d478f3c1c3b3658a71f95407b9a535b3185211ba9cc0788fc28106b460.
  ZIP8720d2135d6e53b7e33a35f5a5757a1db2f04960aaca4521049a462d23a1558f.
  **Do not repeat this build/install.** Scratch `.b6-builds/platform-sweep-parity225-final-5d512716/`.

## Installed/live results and limits

| Check | Evidence and result |
|---|---|
| W20 own send / W21 | Existing Verse 1 Look Into thread, only 28/30. One new text sent by native input; gray pending frame becomes normal at bottom, composer empties. One POST 200, then native delete200; authenticated GET has zero ID/caption matches. No retry. |
| W06 | Native OS URL open, no app forced: bare/app `/s/profile/iamnaym0ri` land at `/profile/iamnaym0ri`, warm and cold. Captured warm guard→profile and cold launch/guard→profile, no Feed detour observed. This certifies the profile route/origins tested, not every link type or www hosting. |
| W02 search / keyboard | Profile Search top sheet: outer scroll0, input31.984pt; sheet472pt without keyboard,464pt with viewport508. Native Done/refocus/Done/Close works. It is a top-sheet clamp observation, not a same-height pass for all half sheets. #2009 GIF half-sheet424pt/48pt input proof carries. |
| Large standard text | Settings50%→100% with larger accessibility sizes OFF. Feed, search/keyboard and message-list navigation remain readable on exercised controls. Restored50%; no full screen matrix claimed. |
| VoiceOver | OFF→ON, native labels/tree and foreground inspected; restoredOFF by native switch. WDA speech/state controls report unsupported runtime, so spoken traversal is NOT CERTIFIED. |
| W22 | Prior safe-hide on absent older-server export policy carries. Attachment menu opened/canceled without selecting a file. No new Save/export/zoom claim. |
| W08 / calls | No incoming event or real call generated. Incoming island and real call checks remain open; calls explicitly after release. |
| C731 / internal post swipe | No new post due745 and retained draft restriction; no deletion. Own Verse 1 posts GET 200/33 returned no sweep-test candidate; no existing owner post was modified. Physical cold-post deletion/internal post swipe remain open. #2009 root Aesthetic edge-back pass carries. |

A first cold-bare7-second recording ended before terminal destination capture;
its later native screenshot already showed the profile, while the old Inspector
bridge timed out after process termination. One further cold-bare18-second
recording completes the transition and path proof. No install or write repeated.
Raw frames contain unrelated/private content, so only their hashes/private local
paths are published. No fabricated full parity pass.

## Preservation and reversal

Fresh before-build and immediately-preinstall account 28/me200: seven drafts,
three failed actions, one mutation. After install, after social reversal, after
links and final **2026-11-05T07:16:36.141Z** all 11 rows byte-identical,
working=durable SHA256d2c7f638f99300b73c7282a6cb893674529c5bb0feafafeabf74caa645e1dacd.
Push hashes unchanged excluding the established installation-record comparison.
FinalMain Feed/BODY/no dialogs, native screenshot verified. VoiceOver OFF,
text 50%, larger accessibility sizesOFF. WDA34922 and forwards34920/34921 stopped.

New social action: `[sweep-test] iPhone 225 send parity 20261105`, account 28 to30
inside existing Verse 1 thread 50a596f5-9edb-40b9-8550-f450a7908417.
POST `/verses/dm/message` at06:51:55.379490Z host;200 at06:51:56.616748Z,
id aaa2dc87-9bca-437c-affa-ad7e962a472d. Native DELETE 200 at06:53:43.742939Z;
GET 200 at06:54:27.711Z device has zero ID/text matches. Reversed; ledger updated.
No new post, image upload, share, report, call, account switch or other social act.
Normal activity/heartbeat reads/writes accompany navigation.

The #2009 caption `[sweep-test] iPhone 225 cold-focus deletion 20261104`,
account 28/persona 1/Verse 1, attempt2026-11-04T21:11:14.350054Z, remains UNKNOWN.
Draft row b5a5fb885d2aa15cff1382c27a4430d5cfc8c3c257d4714e7a6bd74c6187f87b
unchanged. No retry/discard. New receipts cannot attest that older unkeyed create.
Server read-only reconciliation remains separate; an empty list is not nonreceipt.

## Handoff

Android: correct742 and745 while preserving frozen identity, receipt validation
and status-only recovery. Publish exact-source tests and all-green combined CI.
Coordinator: schedule remaining physical cases after correction/compatible-server
ordering; keep historical account 28 reconciliation andPS466 tooling separate.
PS-3.11/3.26 remain in_progress. No product/native/shared/backend changes, production
deploy, migration, environment change, user email or store action. MAIN UI TOUCHED:none.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
Evidence: `evidence/client-parity-5d512716/attempt2/`. Reproduce the two isolated
probes with Node22 and the candidate frontend directory as argument; no network.
CONTEXT FILE: `docs/reports/platform-sweep-2026-10/imac/context.md` at the
containing docs commit cited by the handoff.

## Historical attempt 1 — superseded by the owner retry above

### Attempt 1 automation prerequisite

PLATFORM-SWEEP r3 / imac-parity-client / imac-mw35xt6y-upk9c.a1.
Client **5d5127165aa171777ca312deecc40ab9542c054c** (#2042), intended native
**d2c298e715dafa0a30bcee6260f50e8eefd36601**. Prior client review #2009 was
3863279de129cc8d2064596fd94fad43c4373f7f. Last server binding pass #2041,
docs 5de7c6e4055226008c0dd8ea2bda3cbf77868791, carries.

**Blocked before preservation/build/install.** A single start of the existing
WebDriverAgent runner using `xcodebuild test-without-building` failed:

> The test runner failed to initialize for UI testing. (Underlying Error: Timed out while enabling automation mode.)

The current run started at 2026-11-05T06:28:13Z and failed at 06:29:30Z.
A read-only CoreDevice lock query at 06:29:29Z reported `passcodeRequired=false`
and `unlockedSinceBoot=true`. This is an automation initialization failure,
not a claim that the phone is locked or that a particular prompt was observed.
No screenshot, foreground, account, draft/pending-work or installed-build read
could be obtained. The startup waiter was stopped after the runner failed;
WebDriverAgent and both USB forwards are stopped. No restart loop was attempted.

## Completed and limits

Fetched the exact client source and docs receipt
70ad7cde19657045387a4d834b3d95908ba23025. All **8/8** supplied SHA256s match.
Receipt differs only in eight Android docs/evidence paths. The candidate's
backend and shared trees equal reviewed aeebc5af. Android's exact-head 10/10
hosted-CI result remains supplied evidence, not a new CI query. The cumulative
83-path client delta and the receipt/composer changes were inspected for scope;
client behavior review is incomplete. No source/fixture or physical parity pass
is claimed. Prior accepted facets carry only at their original scope.

No product build, install, test suite, social action or native flow input occurred.
No check_go was requested because fresh preservation could not be established.
No product files changed; all five inherited untracked paths are retained.

## Resume

Owner: on the iPhone, check Settings > Developer > Enable UI Automation, handle
any automation authorization prompt locally, and leave Rora open and awake.
Then admin retry imac imac-mw35xt6y-upk9c. Never send the passcode in chat.
The review task has no progress handoff form, so its required verdict is blocked.

After that prerequisite: fresh foreground and preservation/installed-build read,
then finish delta source/fixture review. Recheck production R2.2.4 compatibility:
the new text-receipt adapter requires typed operation receipts, so successful
posting against the older server is not established by source-only inspection.
Preserve the historical #2009 draft. For the newly authorized post, select a
separate empty draft scope in an existing Verse after inspecting current state;
do not overwrite the retained Aesthetic Verse1/persona1 new-post scope.
Then ONE guarded ordinary build/native d2c298e7 and ONE in-place install, followed
by the scheduled targeted flows. No build/install of 5d512716 happened this turn.

The latest coordinator note authorizes a NEW text-only Only-me post while leaving
the old unknown attempt untouched. It supersedes the earlier blanket wait on any
new post; it does not authorize retry/discard of the retained attempt. 722/742,
remaining half sheets/keyboard, own send/W21, viewer Save/zoom, island, cold/warm
bare/app links, internal post swipe, C731 and accessibility remain unverified on
this candidate. Real calls remain after release. Historical account28 reconciliation,
PS466 tooling, migrations and release grants remain separately scheduled.

Last-known phone state is #2009, not a fresh claim: client3863279d/native d2c298e7,
11 journal rows including the retained unknown sweep draft; original10 preserved
then. Attempt time 2026-11-04T21:11:14.350054Z, caption
`[sweep-test] iPhone 225 cold-focus deletion 20261104`. No outcome or cleanup claim.

Skills used: [rora-iphone](/Users/josh/.codex/skills/rora-iphone/SKILL.md).
The task's fresh-preservation prerequisite could not be met with automation
unavailable. No request for routine taps or a passcode disclosure.
MAIN UI TOUCHED: none. SWEEP-SOCIAL delta: zero. No production write/deploy,
environment, account, device-setting, store or email action.

Evidence: `evidence/client-parity-5d512716/`. CONTEXT FILE:
`docs/reports/platform-sweep-2026-10/imac/context.md` at the containing docs commit.
