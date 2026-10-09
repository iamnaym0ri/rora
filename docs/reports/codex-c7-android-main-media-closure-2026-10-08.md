# C7 Android takeover and Main/media closure — 8 October 2026

**Status: orientation complete; C7 integration and acceptance pending. Not ANDROID_MAIN_MEDIA_READY.**

Owner request for this turn: read the takeover brief and previous reports, establish USB debugging, and confirm understanding. This checkpoint completes that orientation. It does not certify the remaining implementation or device cases. Coordination batch: `RORA-C7-20261008`; run: `C7-ANDROID-ORIENTATION-20261008`.

Evidence: [orientation.json](codex-c7-android-main-media-closure-2026-10-08-evidence/orientation.json). Live API check: 21:08:45Z; WebView check: 21:10:19Z. Changes in this checkpoint are documentation and evidence only. No source integration, build, installation, commit, push, migration, deployment, account change, test message, or recipient-thread read was performed.

## Responsibilities and sequencing understood

- Android owns shared React/Vite client integration, Android native work, and the physical Galaxy A16. iMac owns iOS native/signing/builds and its phone; its shared fixes enter through Android. Server owns backend/database/configuration, release assembly, main, and deployments. Cross-track reporting goes through the owner to the coordinator.
- Preserve existing contracts, operation identity, draft recovery, debug/development signing, app data, local worktrees and owner pasteboards. Main has no post/tweet creation; profiles show Verse posts; logout stays in Settings.
- Media remains private until screening releases it, including recipient bytes, unread, inbox and push effects. Do not infer automatic checking from a generic moderation hold. Notification protocol 2 for 28/30 and development APNs are existing configuration, not an activation task.
- Complete Main/media, then the Verse gate and full Verse acceptance, then store preparation. Media delivery passes do not establish overall beta readiness.
- The current brief supersedes old instructions to downgrade iPhone to C6, recover its already-cancelled operation again, restart an A7 watcher immediately, or wait for permission to integrate the four scoped fixes.

## Freshly verified baseline

| Item | Verification |
|---|---|
| Main checkout / published Android | `android/phase8b-device-testing`, local and origin `14a5946512be98a7df7b8e62d61a9cf455e03b2b` |
| Shared frontend tree | `762a3bc791f8f01efcd905dbff21f8a94b9b52e2`, equal to C6 `301af7af1c93cc6fc9a152dbb9da6d00ee80245c` |
| Local C7 work | Clean worktree `C:/rw/c7mw`, branch `android/c7-mw-fixes`; commits `20bfa8ee84015f12acb9e9d12c5463cedadefbb4` and `5099ed3117d63ce134b01a2e9e20557b58fcc37a` present and preserved |
| Other worktrees | `C:/rw/a11y` and `C:/rw/c6ret` preserved; no checkout/merge/reset/clean/stash performed |
| iOS published head | After normal fetch: `26100b227f8b1ced25993823843e98f6eefca54c`; both shared fixes reachable and reviewed |
| Server implementation | `f68e6dfbbf9ff5a7b57f21c2c87408ed4601a87a` |
| main / live API | Git `origin/main` and public `/health` agree on `ae7211531cbbd0205b60b13a9c6245eec07c8f5f`; HTTP 200, status `ok` |
| C7 release receipt | `origin/server/c7-main-media-closure` absent after successful fetch of all branch refs; no candidate R or C7 live receipt available at this checkpoint |
| Deployment guards | Guard merge `80daac4b` is an ancestor; frontend, landing and waitlist `vercel.json` each directly checked: `git.deploymentEnabled: false` |
| Git connectivity | Normal `git fetch origin` succeeded; historical DNS override not needed |

The worker, dispatcher, website deployment IDs and database migration state remain evidence from the server's release report. The public API check does not independently verify those services or the live schema.

## USB and installed app verification

- `adb devices -l`: `R5GL54K932P`, authorized state `device`, Galaxy A16 `SM-A166U`, Android 16 / API 36. No trust prompt, daemon reset or driver change needed.
- Package `com.rorasocial.app`; resolved launcher `com.rorasocial.trial.MainActivity`; debuggable; version `1.0.0 (2)`.
- Installed `base.apk` copied to a task-specific temporary directory and independently hashed: **`d883440282962233bc5c802b70df10d7108f29085da9aa3eeea484bd6a0c873f`**, **25,051,202 bytes**. Exact match to reported pr-9.
- `apksigner verify --print-certs` succeeded. Signer SHA-256: **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`**, the existing debug signer.
- APK web assets: **159 files**, manifest **`13d1fcb9ed4a7f49667199569d1925c73d67a754defe86e81e90eacd810d0786`**, matching historical provenance with the existing build helper's sorting algorithm. Evidence also labels the alternate ordinal-sort digest; ordering changes a manifest digest without changing APK contents.
- Rora was already running. Connected to its WebView over an ephemeral ADB forward and CDP WebSocket; evaluated only `2 + 2` and `document.visibilityState`, receiving `4` and `visible`. Removed the temporary forward and closed the socket. No app launch, foreground action, navigation, native binding probe or storage access.
- Account 30 / mr.jj and push binding remain the previous install/window's report evidence; they were deliberately not re-read through an app flow during this orientation. No new push/readiness pass is claimed.

## Implementation inventory and next tasks

All four commits exist, and none is yet an ancestor of the published Android head. Their actual source diffs were inspected.

| Item | State and required work |
|---|---|
| F-MW1, `20bfa8ee` | Local fix prepared. Marks submissions while their journal is being written so recovery does not create a second optimistic row before enqueue. Integrate and prove real taps online/offline. |
| Back hardening, `5099ed31` | Local fix prepared. Only finite router indices determine history position; otherwise use the existing history-length fallback. Integrate without changing native iOS navigation. |
| F-I1, `8ad79de30ff0fc5acd12b31798cf8462e72c435c` | iPhone-proven shared fix. Keep re-pick input attached until change/cancel and clean it up. Integrate into Android/web. |
| F-I2, `36ccf3dad07e7d80cb36e7433255cd744fad42c1` | iPhone-proven shared fix. Read current journal state before adopting a saved submission; do not resurrect completed sends. Overlaps F-MW1 in the same effect: both protections must survive. |
| Offline start recovery / 126 px Back offset | Reproduce with bounded, realistic navigation checks; repair if confirmed before freezing client C. Old injected `pushState({})` evidence is insufficient. |
| Inbox swipe | One untraced residual miss; bounded real-gesture recheck. No established new root cause. |
| F-MW2 | Server-owned: sender admission dropped by conversation reads. Client must continue distinguishing checking, real review and refusal according to the contract. |

Task list for the next implementation phase:

1. Integrate the four fixes in a controlled worktree, preserving existing unpublished branches and owner changes; investigate the scoped startup/reading-position residuals.
2. Run `test:account-state`, `test:mobile`, focused send/re-pick/history regressions, Chromium behavioral cases, legal guards and the mobile build/bundle checks. Record actual counts; Mac-only Swift checks remain iMac-owned. Existing reported test counts were read, not rerun during orientation.
3. Publish coherent guarded client C and `docs/mobile/product-readiness/c7-2026-10-08/android-client-ready.json` to the Android branch. Keep tested source SHA separate from its later docs receipt commit.
4. Read the current server candidate/revision from `origin/server/c7-main-media-closure`. Verify exact C frontend tree and full R, then build/install that R in place and publish `android-install.json`.
5. After C7 live receipt and the owner's `START C7-A`, obtain watcher readiness and run the agreed Android window. No sends are authorized merely by a commit, build or health response.
6. Reconcile the case ledger, preserve failed evidence, and report the precise remainder before any Main/media-ready claim. Prepare the existing Verse inventory for the later gate; do not begin broad Verse mutations now.

### Build tooling finding

Ordinary shell Node is now **24.21.0**, with Java resolving to **Corretto 25**. The existing isolated script correctly selects **Node 24.11.1 and Temurin JDK 21.0.12.1** in the command's process only. No global toolchain change is needed.

The existing `...-evidence/scripts/build.ps1` was inspected, not run: it hardcodes the main checkout and includes `adb install -r` automatically. Before using it for R from an isolated worktree, make its source selection explicit and allow signer inspection before installation. Otherwise invoking it from another worktree could silently build the wrong source. Check the next unused `pr-N` tag at build time; pr-10 is the brief's expectation.

## Acceptance ledger carried forward

| Area | Current classification |
|---|---|
| A1 old iPhone operation | Phone recovery/cancel passed; server confirmation of no committed message under the old operation still owed. Do not recreate it. |
| A2/A3/A5/A6 | Historical functional photo/video/playback/recovery passes exist. Combined C7 recovery still needs verification. Opening/cancelling Android's share sheet is not proof of an exported file. |
| A7 Android recipient | **Inconclusive**, not a pass or a push defect: both watchers saw zero notifications, and prior server evidence found no corresponding accepted website send. Begin the new test with accepted sender/message evidence. |
| A7 iPhone recipient | Phone observed one alert then a quiet update; server release/push correlation still pending. A quiet update within the existing 10-minute run is expected. |
| A4/A8/A9 | Server-controlled review/refusal/failure fixtures; authorized reviewer for held message 278; other media surfaces still incomplete. Android supplies only agreed device observations/actions. |
| Website playback | Existing Android media recipient checks as account 54 in thread 210; iPhone MOV 296/298 playback as participant mr.jj in thread 2, in the separate iMac window. |
| Remaining Main | Android TalkBack, intended call flow, camera return after process death, edit UI/down-button visual evidence, navigation/read-position and affected inbox checks; iOS W-I/W-S/W-M remain coordinated work. |
| Verse/store | Not started as an acceptance phase. Existing inventory covers creation, discovery, entry, roles, layouts, posting/chat, Resources and Command Panel. No readiness claim. |

Window identities: Android mr.jj 30; iPhone iamnaym0ri 28; normal website @rora 54. Thread 2 is 30↔28; 210 is 30↔54; group 209 includes all three. Account 78 stays untouched; server fixtures 50/64 and thread 208 are outside phone testing. Window cues are `START C7-A`, `START C7-I`, `START C7-S`; one controller/window at a time. No window was started here.

Owner/operator carry-over remains explicit: key rotation after tests, legal disclosure publication, upload-key backup, worker sleep/cost decision, O-WA4 scope/wording, specialist applications and media quality/HEIC limitations. These are not technical passes or reasons to stop independent client work.

## Audit mismatches resolved in this checkpoint

- The old handoff's Android `fd1aac72` and pre-C6 iPhone state are stale. Fresh refs and the iOS T2 install receipt govern. T2 includes F-I1/F-I2 and must be kept until its replacement.
- The Android status JSON mixes historical C0/C5 deployment, guard and pending-window claims with later C6 evidence. A current orientation section and task/window pointers were added; historical observations remain available and are not current gates.
- Both supposedly uncommitted zero-event A7 files, `10-a7-push-watch.json` and `12-a7-push-watch-retry.json`, are **already tracked at the current Android head**. Both contain zero events. No duplicate evidence files or false pass were created.
- Normal Git connectivity works today; no permanent DNS workaround was installed.
- Server Date at this checkpoint differs from older clock-offset reports. Future measurements must sample fresh offsets; this one public health response is not a calibrated latency measurement.

## Sources read and verification limits

Read the full current `docs/parking.md`, repo AGENTS.md (no applicable parent AGENTS.md found), Android handoff of 8 October, living report including §§7/9/10/11, Android status, the media-window server brief, and `docs/parking2.md` as historical context. Read the iOS C6 media-acceptance report including §§5c/7–9 and ios-status.json from the fetched iOS branch. Read the server's CLIENT-CONTRACT-C6, DEVICE-HANDOFF, COVERAGE-MATRIX and 7 October release report from its implementation branch. Reviewed the four fix diffs, existing build/CDP helpers, Verse inventory, and this project's prior Claude memory index plus harness, push, sync, UX and Main-content notes. Memory is historical guidance subordinate to the current brief.

Concrete checks for this checkpoint: successful fetch/ref/worktree inspection; guard ancestry and three config values; public API 200/release SHA; ADB authorization/package metadata; installed APK hash and signature; packaged web manifest; live CDP connection/evaluation/cleanup; documentation JSON parsing, `git diff --check`, and before/after owner-file hashes. Product test suites were not rerun because this checkpoint changes no runtime code. Integration and device acceptance remain pending rather than marked fixed.

Owner copy: `C:\Users\Joshua\Downloads\roraDev\2026-10-08-codex-c7-android\`.
