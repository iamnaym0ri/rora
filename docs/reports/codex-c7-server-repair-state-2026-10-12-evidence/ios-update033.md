# Update033 — full iPhone coordinator handoff; scripted testing stopped

Recorded 2026-10-11T22:33:38.994460+00:00. Owner explicitly stopped the slow step-by-step physical sequence. Do not send another scripted owner action or resume the unfinished case without a new cue. This report reconciles Updates029–032 and preserves prior accepted evidence. **R5 installation/preflight PASS; overall affected physical acceptance NOT PASS.** Two new iPhone findings remain open, with source correction prepared for one.

## Owner's requested working method

Owner will explore Rora Main first, then go directly into Verses, using the app naturally and flagging rough/broken behavior. They want broader product coverage rather than spending most time repeating Messages cases. Agents should capture the flagged flow, investigate technically, batch coherent corrections, and ask the owner to retry meaningful repaired journeys. Use concise task-level prompts only when necessary; avoid returning to a long checklist of micro-actions.

Coordinator handles the less visible work: permission first-use/denial, sensitive/account/security/moderation boundaries, durable operation/recovery faults, notification/correlation windows and other acceptance that normal exploration cannot establish. Maintain a compact coverage map and one findings ledger, with expected behavior, reproduction, root cause, affected surfaces and closure evidence. Exploration is not evidence of those hidden guarantees. Existing holds on automated sends, account mutations, collectors and deployment are not lifted by the method change.

## Exact installed source and accepted installation

| Identity | Value |
|---|---|
| Batch/revision | RORA-C7-20261008 / 5 |
| R | 73e1f01db954f3ff482d79ee545d76d8c688e412 |
| C | afe687f6a2f644bf8d8d277c134998f3ec97de11 |
| Combined frontend | 6c1ef2825fad1a171e7ba5045f145ecfc80eb62a |
| Combined root | e5e09ad760ffc5973eda6542b2f5c6df4bce6743 |
| Client frontend | b35762a985dde8c21a7c3d415bed1c83c9222ff9 |
| Matching iMac source review | df84b5df1fe92b206a8ed593990f905a09188851 |
| Installation/preflight publication | 607ecc758e981f948143b937e71c416f84b7c9f2 |
| Device/account | iPhone11, iOS27.0 (24A437), account28 |
| Actual origin/entry | capacitor://app.rorasocial.com / assets/index-D-76E6ua.js |

Current control was verified at b789bd4fb3dee27d521d69ce8648deb0f139fb10 before installation: R5 current, not superseded, installation hold false. This is not a claim of another server poll at this stop. R5 replaced R4 in place with preserved identity, signing, entitlements, account and both empty drafts; no uninstall/reset. Complete exact-R checkout /Users/josh/Projects/rora-ios-c7-r5 verified all12,812 tracked entries, blobs/trees/raw commit;65 missing text blobs fetched through the authorized connector, existing hash-addressed objects reused. Complete ancestor history is not claimed. Only combined frontend delta from reviewed C was retained savedSubmissionsLive contract correction;3 tests passed. Backend/worker/legal/build helper/lockfile equal R4; deployment guards retained.

Debug app and matching Release archive succeeded with existing Xcode26.3/SDK26.2 and Node22.23.3. App/NSE signatures, certificate and full entitlements match respective R4 artifacts. Release archive is Apple Development signed, NOT distribution acceptance. Native executable/debug-dylib hashes and full configuration are in Update029 evidence. Installed native bytes were not extracted; correspondence rests on signed artifact, successful devicectl install and app inventory. Actual159 loaded local web files independently hashed in WKWebView and match both bundles: manifest e4f5b125c2de6dc858d7f8cf49d973c5b121e6e4979f07121ed6cb79ba38dc39, zero mismatches.

Debug app zip SHA256830f93c17cf73373581578b7a18ae73e1b5ac5a8719c82d2cb8e6ca8955b7731. Archive: /Users/josh/Projects/rora-ios-c7-r5/rora-frontend/ios/build/c7-r5-73e1f01d-release.xcarchive. Debug app: /Users/josh/Projects/rora-ios-c7-r5/rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app.

Fresh startup21:03:02.965Z: /me200/account28, two empty drafts (main209/main2), zero actions, exact working/durable journal equality, preserved five recorded storage hashes, no opening gate/storage error or unexpected recovery resources in bounded ResourceTiming. No full network audit claim. Phone auto-lock caused denied initial launch attempts, followed by successful launch. Web-file verification completed but inspector transport timed out; completed result was recovered and its temporary slot removed. Cleanup21:06:30.346Z confirmed no retained slots. R4 install receipt archived unchanged under history/ios-install-revision-4.json. R5 install receipt remains accepted; physical failures below do not invalidate it.

## R5 physical coverage completed before stop

| Case | Result and evidence boundary |
|---|---|
| Warm portrait both directions, Home/reopen | PASS owner observation with system rotation lock OFF; usable portrait retained. Original rotation lock was ON. |
| Sideways cold launch | FAIL initial landscape flash, then portrait. Approximately one second is owner estimate, not timing instrumentation. |
| Existing video fullscreen/sideways/dismiss | PARTIAL: same conversation and usable portrait return PASS. Rotation/resizing awkward; video retention FAIL, quantified below. |
| Ordinary composer keyboard open/dismiss | PASS owner confirms visible/usable composer and portrait. No typing or Send requested. |
| Photos picker, sideways, Cancel | PASS owner confirms usable portrait return; no selection requested. Existing grant/picker behavior does not prove permission first-use/denial. |
| App page pinch/double-tap | PASS owner reports no page zoom on text/background. Media-viewer transforms excluded; ordinary message-list pan was not separately explicitly confirmed in this answer. |
| Inbox initial layout | PASS owner and414x896 layout probe: title/top controls/all six filters visible before assisted focus/scroll. |
| Inbox filters | PASS owner selected All, Unread, Requests, Content, Mentions, Social and returned to All. |
| Inbox list scrolling | PASS owner confirms down/up scrolling. No exhaustive last-row/row-type claim. |
| Inbox close/reopen/close | PASS owner confirms ordinary × control and inbox reopening. Drag-dismiss NOT_RUN. |
| Look Into entry/list | Opened and inspected read-only. Available fixture identified; actual References opening not confirmed before stop. Info/Verse-return/Edit NOT_RUN. |
| R5 cold offline/new connection UI/Retry/reconnect | NOT_RUN. Prior R4 offline/reconnect does not certify changed R5 screen. |

No new test sends/uploads, Edit Save, inbox read/dismiss/accept/decline actions, account changes, calls, notification measurements, collectors or production actions were performed by the agent in this pass. Normal authenticated reads/lifecycle traffic occurred. Existing two unread inbox events were visible; no row activation was authorized. No broad enlarged-text/VoiceOver pass was opened.

## Finding1 — IOS-R5-COLD-LAUNCH-LANDSCAPE

Expected: portrait from the first launch frame with system rotation lock OFF. Actual owner observation: landscape for roughly the first second, then portrait. Warm rotation/resume passes remain valid; overall portrait launch acceptance is not closed.

R5's unqualified Info.plist orientation array allows landscape while AppDelegate restricts iPhone runtime to portrait. This mismatch is consistent with the observed correction after launch. No frame trace proves whether the visible phase is launch storyboard, cached snapshot or initial scene. Apple's documented device-qualified key resolution supports the proposed correction.

Prepared isolated iOS source **1d51afde6d55e21ca240e12a7ad254ca66c46d09**, parent **afe687f6a2f644bf8d8d277c134998f3ec97de11**, frontend **715a5604ab60cde35267489b5d658b1dfeeea018**, root **87fecf8c0e680bb97c5c0814efbd34707fddebd5**; local branch ios/c7-portrait-cold-launch. Sole change: six lines in rora-frontend/ios/App/App/Info.plist adding UISupportedInterfaceOrientations~iphone=[UIInterfaceOrientationPortrait]. Generic orientation array and iPad four-orientation array unchanged; this preserves Capacitor's generic-array reader and iPad policy. AppDelegate/SceneDelegate, shared UI, Android, browser and Fable unchanged. No force-rotation timers or iOS27-only API introduced.

plutil, git diff --check and parsed semantic equality of every prior plist key PASS. **Source correction prepared, not built/installed or physically accepted.** Independent review and incorporation into the coherent client repair batch are required before server candidate assembly. Corrected phone rerun: first visible frame of sideways cold launch both directions with rotation lock OFF, followed by native presentation/dismissal and usable portrait return. Do not clear app data to erase snapshots.

Android already has android:screenOrientation="portrait" on MainActivity in accepted C. It must not copy an iOS plist key. Assess the corresponding Android first-frame cold-launch journey if uncovered; no Android launch-flash defect has been established by this iPhone observation. No speculative Android patch requested.

## Finding2 — IOS-R5-FULLSCREEN-VIDEO-POSITION / transition polish

Owner-reported awkward rotation/resizing plus loss of video visibility after dismissing fullscreen. Correct fixture is latest owned message309 in already-read thread2/account30 counterpart, filename d664f24154c4417083fdc866185f61f3.mp4. Thread2 unreadCount0 verified before opening.

Important evidence correction: agent initially positioned older296, but owner played latest309. Playback metadata later confirmed309 at3.874s while296 stayed0. Earlier296 before/after offsets are NOT valid evidence of played-video displacement. They remain labeled superseded; the corrected bounded309 recheck is decisive.

At21:43:34.975Z before fullscreen: scrollTop6753, videoY245.765625. At21:50:14.057Z after fullscreen → sideways → close, with owner explicitly instructed not to scroll: scrollTop4983, videoY2015.765625. **1770px displacement**, video below screen. Both snapshots viewport414x896/scale1, scrollerheight689/contentheight7442; after video paused, inline, not fullscreen. Same conversation/usable portrait returned. These are endpoint snapshots, not transition frame timing.

Root cause remains unestablished. Persistent final content-size change is absent; native fullscreen/viewport transitions and shared scroll handling require investigation. Hook followLatestRef and user-takeover behavior were inspected as possible interactions, not asserted as cause. No competing shared patch was written. Android retains shared implementation ownership. This is not proof that ANDROID-R5-FULLSCREEN-BACK has the same cause. Investigate cross-platform implications, preserve manual position/latest-follow/takeover contracts, publish exact repair and focused evidence, then owner retries the meaningful corrected flow. No more baseline replay needed now.

## Existing Android findings and source work carried

Coordinator reported Android pr15/R5 installation plus14 scopedPASS/2FAIL/6NOT_RUN groups. Preserve Android's own receipts; this report does not independently recertify those counts. ANDROID-R5-FULLSCREEN-BACK and C7-R5-LOOKINTO-VERSE-RETURN remain Android-owned investigations. Do not call the latter wrong-thread navigation without destination identity evidence. No exact Android repair successor has been reviewed in this physical pass.

Potential iPhone Look Into fixture identified at22:20:01.877Z: MY LIBLARY/References, verseId303, instanceKeyv:303, verseKeyaesthetic_club, threadIdwork:3452, surfacework_discussion, unreadCount0, canMarkReadfalse. Owner stopped after being asked to select it; no confirmation it was opened. It is not a passed Verse return test. Prior source observation: enterVerseMessaging differs from rememberConversationReturn; no root-cause assertion. Capture destination IDs separately from displayed names in future targeted diagnosis.

Accepted source review df84b5df carries within scope. Connection refinement0a3374b3 and runtime portrait2dfede21 are included in accepted client/R5. Earlier independent header/LookInto/app-zoom review7221ede and source scrolling/inbox/durability reviews remain scoped evidence; they are not fresh physical proof. Scene callback deprecation at iOS27 was assessed earlier; SDK26 typechecking never certified launch behavior. Current physical evidence supports runtime portrait but exposes initial-launch gap.

## Historical proof to preserve; no replay

Update025 R4 core proof remains valid within its boundaries: exported owned photo297 IMG_0369.jpg through normal save, located Stuff/IMG_0369 JPEG57KB and opened decoded matching butterfly image; chooser/photo/file/camera cancellation; local GIF/camera capture preview/removal without submission; quiescent cold offline launch and authenticated reconnect with both drafts preserved. Export byte hash/provider root and first-use/denial were not certified. R4 connectivity recovery timing/automatic-vs-owner Retry not observed; do not claim it. R5 changed connection UI is still physically unrun.

Carry accepted actual WKWebView migration/normal relaunch and hydration, exact-source deletion-checkpoint review, scrolling/inbox source reviews and unaffected C2 proof by verified equivalence. Do not substitute normal restart, desktop WebKit, localStorage readback or delay for abrupt-stop/power-loss/strict-checkpoint proof. Historical A1 cancellation, iPhone A7 messages307/308, Photo312 operation7cd04a94/event1917, Video323/event1928 and closed server correlations remain closed within their original scope. Photo312 banner/sound/vibration were not separately certified. Never replay0947aa67 or20dcb1ce.

## Remaining coordinator-owned coverage map

- Current defects: cold-launch landscape flash (native proposal prepared); fullscreen video-position failure and transition polish (shared/native investigation pending); Android fullscreen-Back and LookInto-Verse-return findings.
- Unrun changed R5 surfaces: actual new offline/Wi-Fi icon/copy/Retry/reconnect; LookInto long-name/Info/Verse return and eligible Edit-Cancel; corrected-build launch/presentation verification; sheet drag-dismiss and representative unavailable row coverage. Existing Photos cancellation is representative, not exhaustive camera/share/fullscreen matrix coverage.
- Technical/sensitive acceptance: first-use/denied/revoked permissions; actual WKWebView strict preparation/abrupt-stop recovery, deletion checkpoint failure/feedback, cancellation/account boundaries, retained identity/duplicate prevention, original-file reselection, measured reconnect/arrivals and physical reading-position/early-Jump behavior. No new fault operation was manufactured here.
- Notification/live cases: U1 cold tap remains a test gap, not a speculative defect; live F-MW2 labels and other unclosed notification/media variants require named coordinated windows. Preserve closed incoming-video/photo proof rather than repeating it.
- Accessibility/enlarged-text/VoiceOver and retained stress findings remain deferred. Website durability, Channel Hub synchronous dispatch and broader Verse durability are not certified by the native adapter repair. Calls, moderation, account actions, live inbox mutation and production deployment remain separately controlled.
- Product exploration should broaden now to Main surfaces beyond Messages, then Verses. Coordinator should classify owner-reported issues and arrange hidden checks without burdening every exploration action with the old micro-checklist.

## Stop state, cleanup and transfer

No further device inspection/action after the explicit stop. Last confirmed screen was Main Messages > Look Into list. References open was requested but not confirmed. Last direct safe journal observation21:58:24.398Z: account28, two empty drafts, zero actions, working/durable match, no retained diagnostics. Hash07e0d62398d60c972522c75c82be7872747c8dd09470e8eb550e08e9f746f257 differs from installation hash after normal UI activity; no claim of physical-pass byte equality. No temporary attachment/editor known active; later activity was safe navigation and read-only snapshots, but a fresh final checkpoint was NOT performed. Future sensitive launch/offline/replacement needs its own current check.

Original rotation lock ON; last test setting OFF; restoration is NOT confirmed. Owner should turn it back ON when convenient. No connectivity/text-size/accessibility setting was changed in this R5 pass. No persistent collector/listener was installed by these probes; each successful inspector helper cleans its temporary result. Device, installed R5, signer and data are preserved.

This handoff includes chronological Update030 with corrected fixture attribution, reconciled findings ledger, Update031 source report/relay/patch, Update032 fullscreen repair input and evidence. Remote source branch is not asserted fetchable. Portable bundle preserves exact1d51afde with prerequisiteafe687f6; git bundle verify PASS. Bundle SHA2561990dd2b20208d78e6e5e41eb25b733736f4371e3c375862dc279e889df3d254; patch SHA25610541f86d27eebf3247c70c27b30f12a36349a4f687884e9ea38bdcf2ea8e01b. Text-only connector users can decode portrait-launch.bundle.base64, verify hash, then fetch the bundle in an isolated review checkout. A format-patch import can change commit SHA; record actual identity honestly.

Publication uses the guarded ios/phase-8b-device-testing documentation branch; publication result is recorded separately after successful lease/verification. No main/client runtime branch, app or service is changed by publishing this report. Source-only proposal is included as portable evidence, not integrated or accepted runtime.

Primary owner report: /Users/josh/Downloads/roraDev/2026-10-08-codex-c7-ios/033-coordinator-full-handoff-2026-10-11.md
Repo report: docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11.md
Evidence: docs/reports/codex-c7-ios-coordinator-full-handoff-2026-10-11-evidence/
Installation: docs/mobile/product-readiness/c7-2026-10-08/ios-install.json
