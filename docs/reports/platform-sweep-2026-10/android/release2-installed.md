# Release 2 Android install and benign-image receipt

**Installed and observed:** exact combined release **85b10e22ccc7936024b58d116487b95e304f324a** on the A16, upgraded in place with ordinary development signing. One benign image published as message **342** and was unsent successfully. Account30, its session and legitimate drafts were preserved. This is the Android receipt for release-source **#1582**, deploy-verified **#1585**, phones-available **#1395**, execution `android-mvwxfnlb-vk554`. It is not store-signing proof, whole-release completion or owner acceptance.

## Source, build and installation

Fetched the exact R from `origin/server/platform-sweep-r`. The managed branch stayed `android/platform-sweep`; its product tree remains the reviewed client `cfb9e32d` (#1576). All twelve inherited untracked paths were preserved. The build used an isolated snapshot inside the managed worktree at `C:/rw/main-b4/output/release2-a1/source`, extracted from R, including every legal-bound path. No product edit, broad merge, dependency change, fixture profile or legal-preview bypass occurred.

Source verification checked 5,078 archived files: 5,077 match their Git blobs exactly; `android/gradlew.bat` differs only by archive LF→CRLF conversion, with normalized contents identical. All349 legal bindings pass; `activationAllowed=false`. Three Vercel deployment guards remain false.

| Check | Result |
|---|---|
| Build gates | `check_go(android-build)` GO before original build and local-shell restart; `check_go(android-install)` GO before upgrade |
| Toolchain | Node22.23.4, npm10.9.9, JDK21; approved Android release profile, development `assembleDebug` signing |
| Exact locks | Frontend SHA256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`; backend `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`; unchanged after npmci |
| Dependencies | Backend301 packages (`--ignore-scripts`); frontend287 packages, ordinary lifecycle enabled. No application prebuild check skipped |
| Ordinary mobile build | Contract18/18, freeze9813/9813, Vite2979 modules, private-plane69 text assets/0 findings |
| Native build | Capacitor sync and Gradle assembleDebug passed;277 tasks executed |
| Artifact | `rora-85b10e22-debug.apk`,18,520,833 bytes; SHA256 **8d3d03f77077ba010ac409fd3c755d40b0c7b7d8f25a0d8f4c9ab33732fe757c** |
| Identity | `com.rorasocial.app`,1.0.0/build2,target36,min24; real API `https://api.rorasocial.com`, site `https://app.rorasocial.com`, link host `rorasocial.com` |
| Signing | Development certificate SHA256 **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**, identical to installed predecessor; APK v2+ verified |
| Packaged bytes | All154 web assets match dist-mobile;4 native libraries aligned;0 forbidden findings,0 source maps; entry `/assets/index-BbC6Olal.js` |
| Installation | One `adb install -r`, Success; installed update time31Oct16:55:33 local. Pulled installed APK equals built APK exactly |

The first frontend npmci invocation stopped because Windows PowerShell5 treated a dependency deprecation warning as an error. It was rerun under PowerShell7 on the same lockfile. Existing uuid, Vite chunk/font, Gradle and Capacitor deprecation warnings are recorded; none was suppressed by changing product code. The first inspection immediately after native launch encountered a document-initialization localStorage denial; the settled read succeeded and proved preservation.

## Preservation and safe stopping points

Initial phone state: unlocked, static carrier disclosure screen, no keyboard, no device holder or forwarding connection. Repeated screen/status observations showed the same surface with no observed owner input before taking the own lock; no carrier control was touched. Rora was launched and account30 read freshly at21:44:21Z. Before install at21:55:15Z it was idle at Feed, with five drafts, zero actions and zero mutations; all rows and journal matched the baseline. Old APK SHA256 `46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b` differed from R, so rebuilding was necessary.

After install, all five row hashes, full journal/mirror and push storage were exact. Session and push-install cookie hashes were exact; the CSRF token refreshed on startup, and the former third-party `_cfuvid` cookie was absent. No raw cookie values were retained.

After the upload and reversal, the four legitimate non-test draft rows remained exact. The existing empty `draft:message:main:2` bookkeeping envelope refreshed; all five keys remained; the thread2 envelope had empty text/reply/files, with zero actions/mutations across the journal. Full-journal equality across the social action is not claimed. Final journal/mirror: `aa0d96a558f2f6ef6a48c28673f5a9373290e210d07328bcc8e3b9188b3d4705`. Session/push hashes and post-startup CSRF remained exact.

Own locks21:44:16–22:03:35Z and22:05:03–22:07:15Z. A fresh preservation read preceded the second read-only navigation pass. Final22:07:16Z: Home, no keyboard, no lock, no forward. No uninstall, clearing, logout, account switch, networking/accessibility change, call, report, user email, deployment, environment change or store action. Ordinary read/activity and notification history are preserved.

## Physical delta checks

- **403:** native swipe over the Settings rows moved the index scroll owner from0 to375.47px and revealed Account Lifecycle. Native tap opened it. This closes the exact trapped-swipe defect on Android.
- **704/407/719 Android portion:** lifecycle confirmation opened without submitting; focusing its empty textarea showed the real keyboard, shrank the modal621→390px and revealed the editor above it. Hardware Back dismissed the keyboard; the48×48px Close worked; Back returned to Settings. No text, password, code request or account action. Largest text size and VoiceOver/TalkBack were not repeated.
- **412 / F-WA7b:** existing owner28 shared message334 → actual post preview → Enter Verse → `/verse/myarchive/feed` → native hardware Back returned to the open thread2, not the list. The visible Conversation details control was then successfully native-tapped, proving detail visibility rather than merely mounted DOM.
- **413:** Conversation details → Block entry opened the visible viewport-contained Block/Restrict sheet. Cancel worked; thread2 stayed open. No final Block/Restrict or relationship mutation. The iMac owns duplicate716's cross-platform state.
- **912:** the one successful media message had no checking/review/delivering label in sender observations and persisted after a native reopen. The fresh server projection then reported released/full. Mock refusal/failure boundaries carry from source reviews; no scanner failure was forced live.

Observation limits: a Settings refresh notice appeared immediately after an app resume and was absent on the fresh Account visit at22:03:04/27Z; no edit was made or save attempted. A native target lookup for a below-fold lifecycle entry initially landed on Android Recents; after returning and scrolling, the actual dialog was opened safely. Refused/stale selector probes sent no input; only the helper's own9222 forward was removed. Shared-card nested buttons are deliberately inert in the DM preview; the actual `Open shared post` launcher was used. These harness events are retained, not represented as successful gestures.

## One upload and its reversal

Only the existing owner-controlled Main DMthread2 (30→28) was used; no Main post or new Verse. Fresh participants were verified28/30. Caption: `[sweep-test] R2 Android benign shapes 20261031.`

Generated512px PNG `sweep-release2-android-20261031.png`: rectangle, circle and text only,6368bytes, SHA256 `3d409aa38afa0a622c387e5192dd39a79c9467b096e89a5de5d225b76506a9bb`. Visually checked; no people. Selected via native file picker21:59:59.886Z. Scan-on-attach remains deferred; this was the ordinary release flow.

| Event (UTC) | Receipt |
|---|---|
|22:00:42.137–42.815 native Send|Exactly one Send. Operation/upload ID **54ed300d-23c8-4938-8681-37b9d0a7cc66**, slot0 |
|22:00:42.850 status-first|POST status200/absent |
|22:00:43.914 upload|Exactly one upload POST;201/stored, response22:00:47.182 |
|22:00:47.187 send-staged|Exactly one POST;201, **message342**,sender30,thread2; response22:00:48.674 |
|Initial server projection|soft_hidden/checking, kept invisible in sender UI; not omitted from evidence |
|Server created/released|created22:00:49.677; admission **released22:00:53.186796**,automated stage |
|22:01:24 native reopen;22:01:39.994 read|message342 visible/full,released,pendingfalse,failedfalse; image rendered,no scan label. Separate recipient-device observation not claimed |
|22:02:21.833 confirm Unsend|DELETE `/rora/main/messages/342`200 at22:02:23.110;messageId342 |
|22:02:29 native reopen;22:02:36.806 read|No tagged row or test state; composer empty,0 attachments |
|Device fixture cleanup|Exact generated-file hash checked; only that Downloads file removed; absence proven |

Host/native and server timestamps are kept distinct; no clock-equality or recipient latency claim. No retry/re-upload occurred. The social ledger contains the complete reversal. Restricted storage retention is server-owned; successful unsend does not assert deletion of audit or legally retained records.

## Disposition and remaining gates

**Implemented:** R contains the reviewed client/server/native composition. **Independently reviewed:** client-contract#1569/#1579, client-parity#1580, server#1575 and native#1442 carry by source identity. **Installed and observed:** this Android development artifact, successful benign upload/reversal and the focused flows above. **Owner accepted:** not claimed.

Android findings403,412 (including oldF-WA7b) and413 become verified for their exact Android defects. Canonical719/716 and wider912 remain for their owners and final reconciliation;422 is not promoted without its outstanding installed contrast coverage. PS-3.11/PS-3.17/PS-3.26 remain in_progress at batch scope, with these Android components evidenced.

No new blocking defect found in this smoke. Server-reported F1/F2 video/cover issues remain release2.1 work; this test used a fresh image only. F3 legal timers, CS4/NCMEC, deferred CS6items1/5 and room/Hub recovery contracts, store signing/registration/closed testing, legal activation, SIWA/provider and O16 gates remain separate. No P0 or whole-platform closure is inferred from a successful upload. Server next reconciles both phone receipts against R.

Evidence codes: **P2** physical A16 input/screenshots; **I** installed artifact/preservation; **C** exact source/build and passive response receipts; **D** evidence validator and carried fixture proofs; **O** owner terms/coordinator instruction only. Skills: `rora-android-phone` and its README. **MAIN UI TOUCHED: none in source this turn**; installed previously approved Settings, shared-Verse Back, block sheet and sender-state fixes were exercised.

Verification: `node docs/reports/platform-sweep-2026-10/android/evidence/release2/verify.mjs` passes against the actual receipts and pulled APK. Evidence is minimised to the owned mutation; no headers, credentials, request payloads or media URLs are retained.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release2-installed.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release2/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/social-ledger.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
