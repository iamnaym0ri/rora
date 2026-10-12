# Update035 — exact consolidated client source review PASS

Recorded 2026-10-12T17:53:45.814583+00:00. **PASS_SOURCE_REVIEW** for C `83cbad5a703c9b3f9600df0d21e36af24e942f06`, frontend `fe5bcab129f3caa32db150e827924ae405bc930f`, root `e298bf1ecb4de54dd9ed45fe23c3425c47192d55`. No new source blocker found in the focused review. This is the matching final-source review required for coherent successor assembly under the coordinator's existing conditional authority. It is not a phone acceptance PASS, installation cue or production/website release.

## Exact source, integration and independence

Android branch android/c7-journey-consolidated was read at documentation publication2a2fe0f8046d6a454d2f80432eb5616cb197ed3f. Its android-consolidated-repair-source.json pins the exact C/trees above. Raw source commit and nontruncated published tree verified. Merge603d6b6cff9dd1d92622f3fd6a27df4364d360d9 has parents763a15339a34b74054f525a1202dfddda798771b and1d51afde6d55e21ca240e12a7ad254ca66c46d09; published commit chain retains Android repairae96171b and iMac portrait proposal. Ancestry metadata is retained, not inferred from an unverified patch.

Isolated review worktree: /Users/josh/Projects/rora-ios-c7-final-journey-review. Runtime/frontend files are the exact final source; changed blobs verified, frontend tree fe5bcab1 verified, full root index and raw commit reconstructed exactly. One historical documentation ZIP (shared-post-initial-trace.zip, blob653a34d9a1072353432efd12bbafd746807d5fee) is indexed by its published hash but not materialized. Therefore this is **not a complete build checkout** and must not be reused for an exact-R device build. This omission affects no runtime/test under review. Harness documents and ignored output are local overlays; tracked application/test source is unchanged. Complete combined R remains the future build prerequisite.

All five ae96171b authored source/test files are byte-identical: MessagesSection.jsx, NativePlatformBridge.jsx, fullscreenBack.js, fullscreenBack.test.mjs and messages-profile-return-history.spec.ts. Update034 publication9533b653 carries where applicable; no wholesale rerun of its28 Node/4 LookInto/6 adjacent/3 route-contract suite. Because useMessageScroll changes, affected scrolling and selected LookInto return interactions were rerun on final source as detailed below.

Incremental runtime delta from ae96171b consists only of Info.plist, useMessageScroll.js, new videoFullscreen.js and one row attribute in LookIntoNativeConversation.jsx. No journal, auth, origins, signing/entitlements, Android orientation, keyboard helper, backend or standalone Verse controller change. Runtime changes beyond accepted C are seven files, plus the two previously reviewed test deltas. Fable remains isolated.

Info.plist is byte-identical to iMac-authored1d51afde: iPhone-qualified Portrait declaration only; generic and iPad arrays and all prior semantic values unchanged. plutil and semantic comparison pass. Android's portrait-independent-review.json is its independent review; my verification here is incorporation/source-equivalence checking of my own authored fix, not independent self-approval. Source declarations do not prove corrected iOS27 launch frames.

## Observer and scroll ownership assessment

The new observer is scoped to video elements inside the conversation scroller. Native webkitbeginfullscreen/webkitendfullscreen/presentation-mode and standard/prefixed DOM fullscreen events are distinct signals. Duplicate begin preserves one snapshot; mixed native/DOM ownership waits for both corresponding exits; foreign/unmatched video events do not release another video. Inline/PiP alone does not start ownership. Active-video removal releases ownership through MutationObserver, and disposal removes listeners/observer without restoring an old conversation.

On entry, the hook cancels an active smooth Jump's completion/timer/listeners and captures watched committed-row anchor/offset, conversation key, bottom distance and last-message key. During presentation, ordinary arrival, media-load, row-resize, scroll-read, viewport-resize and older-page paths do not overwrite that position. A pending older-page request loses scroll ownership but is not cancelled or presented as cancelled network work. Explicit Jump is ignored during active presentation and works again afterward.

On matching exit, latest-follow resumes only when the saved location was within the existing bottom threshold and the last-message key is unchanged. Otherwise the watched row anchor is restored, so an arrival while watching does not replace the watched position with latest. Existing two-second settling handles post-exit layout; actual user input and explicit Jump relinquish the restoration anchor. Conversation change clears ownership. If the watched row/video is removed, detached targets are not restored. No new global page-scroll controller or native player animation is implemented.

MessagesSection owns the common main-chat-body scroller around Main DM, legacy LookInto and native channel/work previews. Thus the hook reaches all three. LookIntoNativeConversation's committed MessageRow now forwards data-message-id through rowAttrs; pending rows remain excluded. Reading anchors use string identity and DOM offsets through existing helpers. This also affects native LookInto return/late layout; it is not only a video patch.

Android's existing Back helper stays byte-identical and is invoked by its Android-only Capacitor Back event. It is distinct from this shared presentation observer and must not be described as controlling native iOS fullscreen. Browser DOM fullscreen was exercised independently below; actual iOS27 native event sequence and animations remain physical acceptance items.

## Executed final-source checks and preserved bounds

| Final-source verification | Result and model boundary |
|---|---|
| WebKit supplied fullscreen boundaries |7/7 groups PASS: latest normal/reduced; older watched row with resize/late growth/user takeover; arrivals/duplicate/mismatched events/Jump; conversation switch/stale end; removed video; presentation-mode/PiP. Synthetic native events, real production hook.|
| WebKit interrupted smooth Jump |PASS; presentation cancels pending completion, no underlying auto-follow/older load; Jump succeeds after exit.|
| WebKit real native-channel renderer + hook |PASS controlled event/arrival model. Watched committed row40 retained videoY238.53125 before/after; pending row has no data-message-id. No decoded video or physical channel/work acceptance.|
| WebKit actual DOM video Fullscreen API + unchanged Android exit helper |PASS with event-synchronized displacement; same local route and restored position. Actual desktop DOM event, not native iPhone presentation or Android hardware Back.|
| Six affected real-app WebKit regressions |6/6 PASS: partially visible Back anchor/late media; early Jump both motion modes; manual latest reentry/late layout both modes; simulated Android inline-editor/scroll ownership/composer interaction.|
| Final-source LookInto return integration |2/2 PASS: history return normal motion and explicit Exit reduced motion, using Update034 mocked app fixture. Same target/row anchor restored, late row growth stable, next Back reaches LookInto list. Other unchanged return combinations carried, not recounted.|
| Independent observer lifecycle test |PASS: foreign video ignored, duplicate begin once, mixed native+DOM waits for both exits, real MutationObserver removal releases once, disposed native/document callbacks inactive.|
| Independent pre-entry displacement control |Expected limitation REPRODUCED: displacement before synthetic begin persists1770px. Not a positive acceptance result.|
| Exact source/retained repairs/plist checks |PASS; no tracked application edits or assertion relaxation.|

The six affected app cases retain existing early-Jump **2000ms /2px** acceptance and subsequent2100ms stability; partially visible/late-media case exercises actual user takeover. Test-only earlier canonical-route wait remains unchanged from ae96171b. Android-editor test simulates its handler in desktop WebKit and is not physical iPhone keyboard proof. Browser reduced motion is emulation, not an actual OS setting.

Supplied scripts were executed through direct Playwright WebKit contexts rather than Android's Chromium CLI. The supplied DOM script's embedded limit string still says Chromium; runner explicitly records WebKit and actual browser results. This is a runner adaptation, not a changed source/assertion. Final LookInto scripts use the same generated fixture/assertions with localhost port47831 changed to47841. Local mocked API data; standalone harness requests block outside localhost. No production traffic or phone input.

Evidence: webkit-fullscreen.json/log, webkit-affected.txt, webkit-lookinto-integration.json, independent-observer.json, retained-repairs.json, source-verification-local.json, published-ancestry.json, Android report/receipt/independent plist review and runnable harnesses/generators. Fetched supporting files were verified against Android's published manifest. Own server PID42412 command verified then stopped; ports47841/47842 had no listeners. Browser contexts closed in finally. No persistent instrumentation or watcher.

## Explicit event-order and physical limits

Android's initial actual-DOM-fullscreen probe applied displacement after fullscreenElement appeared but before the entry event established ownership. It failed. The later positive probe waits for fullscreenchange before applying modeled displacement. Both results remain retained; the latter is a narrower contract, not proof that the initiating installed-iPhone sequence is covered.

Independent WebKit control confirms the same boundary on final source: before top6031/videoY458; move the scroller1770px **before** dispatching synthetic begin; after end top4261/videoY2228. The observer saves the already-displaced entry position. This establishes lack of protection before its entry snapshot in that model. It does not establish that iOS27 actually displaces before begin, nor the first native event/frame. Treat it as a required corrected-journey observation boundary, not a newly proven native root cause or a hidden test PASS.

Actual Update033 evidence remains message309/account28/thread2: scrollTop6753→4983 and videoY245.765625→2015.765625,1770px displacement with stable final geometry. Older296 attribution stays superseded. Source PASS means the demonstrated after-entry application ownership gap and controlled regressions are addressed. **Actual iOS27 position retention, initiating event order and awkward rotation/resizing are still OPEN_PHYSICAL.** If the corrected journey still moves, obtain bounded event/geometry evidence and repair that demonstrated sequence; do not infer smoothness or full closure from this review.

Renderer limits: actual native-channel component was modeled; work-discussion uses the same changed row attribute but was not separately rendered in this review. Legacy LookInto was exercised through actual mocked app navigation; its fullscreen hook behavior relies on shared scroller plus boundary fixtures, not a separate actual legacy video/phone test. Main hook modeled latest/older videos; actual phone decoding and native presentations remain untested. No renderer's physical result is inferred from another's model.

## Final dispositions and assembly handoff

- ANDROID-R5-FULLSCREEN-BACK: retained independently reviewed source, plus desktop DOM/helper interaction PASS; corrected Android journey pending.
- C7-R5-LOOKINTO-VERSE-RETURN: retained source plus final shared-hook return integration PASS; actual native/legacy corrected-device return pending.
- IOS-R5-COLD-LAUNCH-LANDSCAPE: exact iMac plist proposal incorporated, independently source-reviewed by Android; corrected iOS27 first-frame launch pending.
- IOS-R5-FULLSCREEN-VIDEO-POSITION: shared ownership/row-anchor source and controlled post-entry checks PASS; actual native position and transition polish remain open with pre-entry limitation explicit.
- Identity ambiguity remains CLOSED for account30/Verse1/thread50a596f5-9edb-40b9-8550-f450a7908417: selfsubaccount12; counterpartsubaccount1/account28, name missMakim4, displayName null, username iamnaym0ri. Different label precedence is a separate open UX finding, no identity/backend mutation or wrong-thread correction.

Server may now perform the already-authorized coherent successor assembly after consuming this matching final PASS. Preserve its backend/safety lineage, legal/native configuration, savedSubmissionsLive.test.mjs combined-only correction, deployment guards and Fable exclusion. Publish exact combined R/C/revision/root/frontend, supersession and runtime-equivalence/test-only delta. Do not use source-review worktree as a complete exact-R build or build a documentation tip. No intermediate ae96171b assembly or new readiness-only approval requested.

Both phones remain R5; iPhone installed R73e1f01db954f3ff482d79ee545d76d8c688e412/account28, existing signer/session/data and installation receipt607ecc75 unchanged. No phone action, owner instruction, install, send, collector or deployment occurred in this review. No fresh pending-operation state claimed. After published candidate/coordinator device handoff: complete exact-R build, safe in-place replacement/preflight and short meaningful corrected-flow retries. This review itself does not start that stage.

Owner testing remains exploration-led across Main, Verses and Command Panel; scripted owner sequence stays stopped. Agents handle technical/hidden checks. Production/website deployment and watchers remain held. Website alignment is an explicit later step, not implied by phone builds. Prior permissions/accessibility/recovery/live-operation gaps and closed Photo312/Video323/A1/iPhoneA7 evidence carry with their documented scope. Never replay0947aa67 or20dcb1ce.

Final receipt: docs/mobile/product-readiness/c7-2026-10-08/ios-consolidated-repair-review.json and compatibility ios-repair-review.json. Prior accepted-C review archived byte-for-byte; Update034 scoped receipt preserved. Publication SHA recorded separately after guarded publication.
