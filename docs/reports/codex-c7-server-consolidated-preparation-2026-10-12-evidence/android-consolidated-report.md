# C7 consolidated journey repair — final client for exact review

Recorded 2026-10-12. **Source proposal ready for final iMac review. Installed R5 is unchanged.** This consolidates the completed Android repairs, independently reviewed iPhone launch declaration, and a shared conversation fullscreen-position correction. It does not close corrected-device acceptance or authorize installation/deployment.

## Exact identities and provenance

| Identity | Value |
|---|---|
| Final client C | `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| Client frontend | `fe5bcab129f3caa32db150e827924ae405bc930f` |
| Client root | `e298bf1ecb4de54dd9ed45fe23c3425c47192d55` |
| Guarded publication branch | `android/c7-journey-consolidated` |
| Isolated worktree | `C:/rw/c7batch` |
| Preserved Android source | `ae96171b9248c3e730eb6c267ce483c2c55ed524` |
| Incorporated iMac source | `1d51afde6d55e21ca240e12a7ad254ca66c46d09` |
| Integration merge | `603d6b6cff9dd1d92622f3fd6a27df4364d360d9` |
| Accepted client base | `afe687f6a2f644bf8d8d277c134998f3ec97de11` |
| Current installed Android | pr-15 / R5 `73e1f01db954f3ff482d79ee545d76d8c688e412` |

Both authored source commits are ancestors of final C. The exact iMac commit was imported from its verified Git bundle, SHA256 `1990dd2b20208d78e6e5e41eb25b733736f4371e3c375862dc279e889df3d254`, preserving its commit identity. The merge starts from Android documentation publication `763a15339a34b74054f525a1202dfddda798771b`; those reports/evidence remain intact. A later documentation commit publishes this report and receipt; it is not the source C. Historical receipt pins are not repointed.

Final C supersedes ae96171b as the **proposed complete batch only**. It does not supersede installed/server candidate R5. No combined successor R/revision is assigned here.

At the meaningful handoff boundary, one fetch found iMac `9533b653cc833037cf6eceaf15a34d2f1bd4d315` and server `42693645780f8697953f983e9c626ea934c3a4ca`. iMac Update034 independently passes ae96171b with no source blockers: 28 Node cases, four WebKit Look Into cases, six adjacent WebKit cases and three actual-handler route contracts. Its final-consolidated review is still pending. Server control retains R5, replacement hold, scripted owner testing stopped, and final-source/matching-review prerequisites. Copies and Git/SHA256 provenance are in `upstream-inputs.json`.

## Findings ledger disposition

| Finding | Current disposition |
|---|---|
| ANDROID-R5-FULLSCREEN-BACK | Completed Android source repair and independent iMac scoped PASS carried by exact bytes. New desktop DOM fullscreen interaction check passes. Corrected Android physical retry pending. |
| C7-R5-LOOKINTO-VERSE-RETURN | Completed navigation/reply-target/anchor repair and scoped iMac PASS carried. New scroll interaction checks pass. Physical return and missing native-renderer cases remain pending. |
| Fixture identity ambiguity | **CLOSED** for the specified fixture by verified server mapping below. |
| C7-LOOKINTO-VERSE-LABEL-PRECEDENCE | Separate UX consistency finding remains open; no name/identity policy change. |
| IOS-R5-COLD-LAUNCH-LANDSCAPE | Exact iMac plist proposal independently reviewed and incorporated. Source PASS; physical first-frame/launch acceptance pending. |
| IOS-R5-FULLSCREEN-VIDEO-POSITION | Missing presentation scroll ownership corrected and controlled source regressions PASS. Exact native initiating event remains unestablished; iOS physical closure and transition polish remain open. |

### Verified identity reconciliation

For account30 / Verse1 / thread `50a596f5-9edb-40b9-8550-f450a7908417`, self is subaccount12; counterpart is subaccount1/account28. Profile values are name `missMakim4`, displayName null, username `iamnaym0ri`. Look Into uses displayName then username; Verse detail uses name first. Both labels identify the same counterpart and thread.

The coordinator-relayed result and server's retained read-only receipt close mapping ambiguity. No fresh API/database query, identity mutation, backend change or speculative wrong-thread correction was made. This explicitly replaces the earlier report's mapping-pending disposition for this fixture; it does not close navigation-return acceptance.

## Complete runtime delta and platform reach

Seven runtime files differ from accepted C afe687f6, plus two previously published test files:

| File under `rora-frontend/` | Change and reach |
|---|---|
| `src/main/messages/MessagesSection.jsx` | **Unchanged from ae96171b:** preserve Look Into conversation/target/reading snapshot before Enter Verse, origin return and selected-target ownership; committed legacy rows expose anchors. Shared Android/iOS/browser Main. |
| `src/platform/NativePlatformBridge.jsx` | **Unchanged from ae96171b:** fullscreen dismissal precedes Android layer/history Back. Native Android event path. |
| `src/platform/fullscreenBack.js` | **Unchanged from ae96171b:** DOM fullscreen exit ownership/repeated Back/error handling. Does not control iOS native video fullscreen. |
| `ios/App/App/Info.plist` | Exact iMac addition: iPhone-qualified supported orientations contains Portrait only. Generic/iPad values preserved. iOS launch configuration only. |
| `src/main/messages/lib/videoFullscreen.js` | New conversation-scoped observer for native video begin/end/presentation-mode and standard/prefixed DOM fullscreen events. Shared runtime; platform events determine activation. |
| `src/main/messages/hooks/useMessageScroll.js` | Save watched row/reading ownership during presentation; suspend ordinary scrolling writers/readers; restore on exit and reuse existing settle/user-takeover behavior. |
| `src/main/messages/components/LookIntoNativeConversation.jsx` | One row attribute supplies stable committed-message anchors. Pending rows remain excluded. Native channel/work discussion previews in Main Look Into. |

The two unchanged ae96171b test deltas are `src/platform/fullscreenBack.test.mjs` and the shared-post canonical-route setup wait in `tests/visual/messages-profile-return-history.spec.ts`. Assertions were not weakened. Incremental delta from ae96171b is only the plist, scroll hook, new video observer and native-row attribute. `source-verification.json` verifies exact retained blobs and both ancestries. Both incremental and complete frontend patches are supplied.

**Scope correction from tracing the enclosing DOM:** `MessagesSection` owns the common `.main-chat-body` scroller around Main DM, legacy Look Into, and `LookIntoNativeConversation`. Therefore the new scroll guard reaches all three renderers, including native channel/work previews. It does not change standalone Verse scroll controllers, native player playback/orientation code, or global browser scrolling. Native renderer physical coverage is not inferred from legacy/Main evidence.

No authentication, sessions, origin, journal/recovery persistence, backend, request/response contract, signing, entitlements, Android orientation, zoom or keyboard-handler code changed. The existing Android Back helper is deliberately separate from native iOS presentation ownership.

## Independent iPhone cold-launch review

The source adds only `UISupportedInterfaceOrientations~iphone = [UIInterfaceOrientationPortrait]`. Python plist parsing confirms every existing key/value is semantically identical. Generic Portrait/LandscapeLeft/LandscapeRight and the four iPad orientations remain as before. AppDelegate's phone runtime portrait mask, SceneDelegate construction and Xcode Debug/Release `INFOPLIST_FILE=App/Info.plist` were inspected. No build-setting orientation override was found. Capacitor's bridge reads the generic dictionary key directly; keeping it avoids silently changing its iPad policy.

Apple documents device-qualified plist selection and initial orientation selection from supported orientations. These support the targeted launch declaration. They do not prove the exact frame that produced the owner-observed flash. [Apple plist device qualifiers](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/AboutInformationPropertyListFiles.html), [Apple orientation keys](https://developer.apple.com/library/archive/documentation/General/Reference/InfoPlistKeyReference/Articles/iPhoneOSKeys.html).

This is Android's independent Windows source review of iMac-authored code. No Xcode/SDK compile or physical iOS27 launch was performed here. The estimated one-second flash remains an owner observation, not measured timing. Corrected-build sideways cold launch is required; do not describe the declaration as fixing video-position or transition animation.

## Fullscreen-position investigation and correction

### Correct physical evidence

Authoritative Update033 corrects the fixture to account28 / thread2 / **message309**, video `d664f24154c4417083fdc866185f61f3.mp4`, installed R5. At 2026-10-11 **21:43:34.975 UTC**, scrollTop was6753 and videoY245.765625. At **21:50:14.057 UTC**, after fullscreen → sideways → close, with no owner scroll afterward, scrollTop was4983 and videoY2015.765625: **1770px displacement**. Final viewport414×896, scale1, scrollport689 and content7442 were unchanged. Same conversation/usable portrait return passed. The older message296 attribution is superseded and is not used to validate this repair.

Those snapshots exclude persistent final content-height change as an explanation, but do not identify the initiating native event or intermediate geometry. Awkward rotation/resizing was separately observed and remains unresolved by source-only position evidence.

### Confirmed application gap

The scroll hook had no video-presentation lifecycle ownership. Native-induced scroll/resize could update reader/latest state; existing resize, media-load, arrival and older-page handlers could then act on that transient position. Nothing retained the watched message across native presentation. An interrupted smooth Jump also retained its completion callback. A controlled 1770px displacement using the real hook remained after native end on the old source.

Apple documents native video begin/end events; WebKit distinguishes them from document DOM fullscreen events. The helper observes both, without treating the Android Back API as iOS video control. [Apple video events](https://developer.apple.com/library/archive/documentation/AudioVideo/Conceptual/Using_HTML5_Audio_Video/ControllingMediaWithJavaScript/ControllingMediaWithJavaScript.html), [WebKit event distinction](https://bugs.webkit.org/show_bug.cgi?id=174626). These sources establish API rationale, not a trace of the installed iOS27 event sequence.

On entry, the hook records the watched video, committed row anchor/offset, conversation key, bottom distance and last-message key, cancels an active Jump, and suspends ordinary scroll writers/readers and older-page asks. Duplicate begin does not replace the snapshot; unmatched end does not release another video's ownership. Native/DOM modes are tracked separately. Switching conversation disposes the listeners; removing the video releases ownership without restoring a detached target. Inline/PiP alone does not start fullscreen ownership.

On matching exit, it restores the watched row. It resumes latest only when the prior latest position and last-message key still match; a row arriving while watching does not hide the watched video. Existing two-second layout settling, explicit Jump cancellation and real-user takeover rules handle subsequent layout. This is reuse of an existing settle boundary, not a claimed native animation duration or durability delay.

Native Look Into rows lacked anchors. A real-renderer local fixture confirmed that an appended row moved the watched video150px despite the new hook's distance fallback. Adding the existing row attribute retains its exact254.53125px video position; pending rows have no anchor. This is a small related correction, with old/new evidence.

**Limit:** the source closes a demonstrated application protection gap. The precise UIKit/WebKit initiating event remains unproven, and a scroll change before the entry event is not covered by these proofs. Actual iOS fullscreen/rotation/exit and awkward transition behavior require the eventual corrected phone retry. No physical PASS is claimed.

## Focused verification

All new execution was local Chromium/Node against disposable fixtures; no production API or phone activity. Native-event models deliberately dispatch events and move layout; they are not real iOS fullscreen.

| Evidence | Result |
|---|---|
| `portrait-independent-review.json` | PASS_SOURCE_ONLY; exact plist/consumer/provenance review. |
| `fullscreen-position-baseline.json` → `fullscreen-position-positive.json` | Old hook fails controlled1770px return; corrected hook restores videoY458/top6031. |
| `fullscreen-boundaries-chromium.json` | 7/7 groups PASS: latest normal/reduced; older/resize/late growth/user takeover; arrivals/duplicate/mismatched events/Jump; conversation switch; removed video; presentation-mode/PiP separation. |
| `fullscreen-jump-cancel.json` | PASS: interrupted smooth-Jump timer cannot pull the list during fullscreen; Jump works after exit. |
| `dom-fullscreen-positive.json` | PASS: actual desktop video Fullscreen API, unchanged Android Back helper, retained route and restored video position. No decoded-playback claim. |
| `native-fullscreen-baseline.json` → `native-fullscreen-positive.json` | Actual native renderer + hook:150px old displacement; corrected stable videoY; pending row excluded. |
| `affected-scroll-tests.txt` | 6/6 existing app tests PASS: partial anchor/late media, early Jump both motion modes, manual latest reentry/late layout both modes, Android editor/ownership/composer interaction. |
| `focused-verification.json`, `source-verification.json` | Focused lint, whitespace and exact source/ancestry/delta checks PASS. |

Retained negative `dom-fullscreen-initial.json` injected displacement when `fullscreenElement` first appeared, before `fullscreenchange` established ownership. It failed. The corrected probe waits for the actual event before modeling later native displacement; this is an explicitly narrower event-order contract, not an erased failure. Initial native harness setup was corrected to use the component's `attachments` descriptor and the CLI file argument before old/new measurements; setup errors are not counted as app failures or passes.

Previously completed Android and iMac checks are **carried**, not re-executed or counted as new work. All five ae96171b source/test blobs are unchanged. Because the shared hook now changes, final iMac review must inspect that integration and run affected fullscreen/return checks; unchanged file hashes alone do not certify the interaction.

## Smallest affected review and physical rerun set

1. **iMac exact final-source review:** verify C/trees and retained ancestries; independently inspect new shared hook/observer/native anchors. Run focused WebKit presentation-event, arrival/late-layout, cleanup, explicit Jump and Look Into return interactions. Distinguish this review from iMac's authored plist work and Android's independent plist review.
2. **Eventual Android corrected-flow retry:** existing owned video → fullscreen → Back once and rapid Back; return stays in conversation/position; next Back behaves normally. Exercise Look Into Enter Verse → history/explicit return with original target/reading position. Include native channel/work renderer only when an existing suitable fixture is available.
3. **Eventual iPhone corrected-flow retry:** actual iOS27 sideways cold launch with rotation lock temporarily off; existing message309 → fullscreen → both orientations → close; retain same video/reading position and usable portrait. Record event/geometry timing if displacement persists. Assess transition awkwardness separately. Restore original rotation setting (previous restoration remains unconfirmed).
4. **Shared scroll interactions:** older watched row, late media, explicit Jump/user takeover and native renderer anchors. A real fresh-arrival case remains for separately coordinated traffic; current local arrival models do not authorize or certify a live send.

No broad baseline rerun is requested. Missing physical native-renderer, continuous-IME, broader accessibility, actual OS reduced-motion and other prior obligations retain their existing status. Main DM/legacy Look Into Edit-Cancel proof is not promoted to all editors. Closed Photo312, Video323/event1928 and scoped recovery/correlation passes are preserved. Never replay0947aa67 or20dcb1ce.

## Server handoff and cleanup

After matching final review, server can assemble the coherent successor under existing conditional authority. Retain its backend/safety lineage, deployment guards and `src/main/contracts/savedSubmissionsLive.test.mjs` combined-only correction. The client C starts from accepted client ancestry; its frontend is not the combined frontend. Publish the actual combined trees and explain the retained test-only difference. Do not build this documentation tip or assemble an intermediate ae96171b candidate.

Current Android remains pr-15/R5/account30, existing signer/session and three drafts. No launch, ADB read, phone setting, attachment, storage, account or pending-operation mutation occurred in this source turn. Last successful Android safe state remains the historical2026-10-11T20:23:41.069Z checkpoint; the later incomplete background inspection is not fresh zero-action proof. A future replacement requires a fresh safe-boundary check. No owner action is requested now.

Own named Chromium session `c7batch` was closed; own Vite PID33708 was command-verified and stopped; ports47841/47842 were absent afterward. CLI scratch was moved only within the isolated worktree into ignored output. `cleanup.json` records zero phone actions, installs, deployments and collectors. All other worktrees and the primary worktree's unrelated modifications are preserved. No runtime source remains uncommitted after C; the publication adds evidence/documentation only.

**Next dependency:** matching iMac review of exact final C, then server assembly; corrected-device acceptance follows coordinator handoff. R5 remains current and overall affected physical acceptance is not PASS.

Receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-consolidated-repair-source.json`.

Evidence: `docs/reports/codex-c7-client-batch-2026-10-12-evidence/`.

Preserved prior Android report/receipt: `docs/reports/codex-c7-android-journey-repair-2026-10-11.md` and `docs/mobile/product-readiness/c7-2026-10-08/android-journey-repair-source.json` at publication763a1533. Original physical installation/results remain on `android/phase8b-device-testing` publicationb0e8b60a (`android-install.json`, `android-r5-physical.json`, and `docs/reports/codex-c7-android-r5-results-and-handoff-2026-10-11.md`).
