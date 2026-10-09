# C7 Android takeover and Main/media closure — 8 October 2026

**Status: C7_ANDROID_INSTALLED. Exact R revision 1 built, installed in place and preflight passed; `android-install.json` is the current Android handoff. C remains pinned. Not ANDROID_MAIN_MEDIA_READY.**

The sections below through “Sources read and verification limits” retain the earlier orientation checkpoint. The implementation receipt at the end supersedes its pending integration statements.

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

## C7 implementation receipt

Source C: `f489267a4a880f18618bd6e473f41e50339fa352`. Frontend tree: `14320df2d48c44f0146a0b50c8f455eda3e13c1e`. Product source was tested at `d027602926cd4e0e378eb6b74635aa2eca6b71c9`; the final commit repairs only the build helper and its checks, with identical frontend/backend/shared trees.
Integration worktree: `C:/rw/c7client`, branch `android/c7-client`; publication target remains `android/phase8b-device-testing`.

### Fixed and verified

| Item | Source and change | Verification |
|---|---|---|
| F-MW1 | Original `20bfa8ee84015f12acb9e9d12c5463cedadefbb4` retained through merge `6bc44fcf`; preparation scopes protect the interval between journal write and queue ownership, including fresh retries. | Replay contracts plus real Playwright Send clicks online and offline, one optimistic row, one accepted send and the same operation at settlement. |
| Back hardening | Original `5099ed3117d63ce134b01a2e9e20557b58fcc37a` retained through the merge. Finite router index required; existing fallback preserved. | History contract and browser navigation/history/pagination cases. No injected router state. |
| F-I1 | `8ad79de30ff0fc5acd12b31798cf8462e72c435c` mapped to `56f7d3628913eec0e0607893861afc0d0c9b6441`. File input stays attached until change/cancel, then is removed. | Re-pick attached-input contracts; real chooser tests retain the same operation for the same file and refuse a different file. iMac owns focused WebKit/phone verification of C. |
| F-I2 | `36ccf3dad07e7d80cb36e7433255cd744fad42c1` mapped to `5ccc719f0240235c1ae0224c004bc6d3cf019723`. Recovery re-reads each journal row and skips absent/changed state or attempt count. | Live-journal replay and delivered re-pick tests. The overlap was manually resolved: this check precedes, and preserves, F-MW1's preparation-scope and existing queue/failed/kept ownership checks. |
| Cold offline start | Confirmed before editing: reconnect made no new `/me` request because the listener covered only a quiet warm-session banner. `Protect` now includes the cold offline gate in the same coalesced retry path. | Negative browser reproduction retained. Active, banned and signed-out replies exercised after reconnect; no content displayed before the authoritative response, repeated online events coalesce. |
| Build source/install coupling | `build.ps1` requires source root, exact full SHA, tag and artifact directory. Verifies clean runtime source and guards before/after build. Builds and signs locally, copies an immutable output and records APK/web provenance. `install.ps1` defaults to verification and requires explicit `-Install`; pins a serial, checks source receipt, artifact and existing signer, uses `install -r`, then re-reads installed bytes. | Eleven helper checks (including rejected wrong SHA, nested root, dirty runtime and wrong installation receipt) pass. No phone installation during client preparation. |

Only three runtime client files differ from C6: `MessagesSection.jsx`, `protect.jsx`, `historyBack.js`. Android native, iOS/NSE, backend, shared legal source and policy text are unchanged. Operation-based reconciliation and admission labels retain their contracts. No server fix was merged into C.

### Bounded residuals and audit corrections

- **Shared-Verse return: not reproduced locally.** A real shared-card click, Verse confirmation and browser Back retain the exact message anchor, pixel offset, row count and scroll position in the 120-row fixture. No speculative scroll change was made. The historical 182-row A16 126 px result remains a native R recheck, not a claimed fix.
- **Inbox swipe: local bounded check passed.** Real Chromium touch input traversed empty All, delayed first-load Unread, Requests, back through Unread/All and the first-section boundary. A late response did not move selection. The prior untraced device miss still merits one bounded R observation.
- **Browser harness corrected.** An initial run connected to an unrelated process on port 4173 because the shared config reused any listener. C7 config uses a strict dedicated port and refuses reuse. Existing history tests also set `scrollTop` during an opening smooth scroll; real mouse wheel input now cancels that scroll, as a reader does. Playwright mock fulfill bypasses browser offline mode; the offline send fixture explicitly aborts its mocked transport until reconnection. Original logs remain in local evidence; these failures are not hidden product regressions.
- **A7 zero-event files** were already committed at the starting Android head. They remain inconclusive; no accepted corresponding sender message means no push conclusion.
- **Server F-MW2** report `e8eccd0c05ce3e03b7c220bf63dc4dc4261840f3`, implementation `fd5c45e621f82acac5ffdfed45b37f28cbd1c1d2`, was read. It is tested and undeployed. The current combined release protocol supersedes older standalone deployment wording in that report. No live label pass is claimed.
- **iMac** documentation head `b3406d0285e609379c8b64f65da92d1d7592183c` was fetched at the integration boundary. Its preparation adds no runtime change or new candidate blocker. No rebuild is owed for that documentation update.

### Tests and handoff

Required source suites passed: account-state **274/274**, mobile **203 passed / 3 skipped**, focused send/re-pick/history **72/72**, legal guard **2/2**, actual legal source bindings **306/306** (activation remains false), scoped ESLint clean, Chromium **16/16**. The three mobile skips are Mac-only Swift checks, owned by iMac. Full build totals and artifact provenance are recorded in `android-client-ready.json` and adjacent verification evidence after completion.

The first isolated build successfully assembled an APK, then its source check correctly refused a receipt because Capacitor had expanded the dependency junction into physical paths in `capacitor.settings.gradle`. The repaired helper proves each generated path resolves to the same directory as the committed path, verifies the entire remaining generated text, then uses the committed spelling before Gradle. Different targets or other content are rejected without overwriting them. All **11 helper checks** pass. The failed run is retained; it was never installed or published as a verified artifact. This repair changes build tooling only.

Server candidate branch/receipt was absent at the integration-boundary remote check. The next device source is the server's receipted R, never this local verification APK. Validate full R/C, current revision, non-superseded status, frontend-tree equality and guards before building/installing. Revisions with changed runtime require new verification; an old installation receipt never approves changed source. Existing pr-9, signer and data remain preserved. Live message/account tests still require `C7_LIVE` and owner `START C7-A`.

Final local build completed **2026-10-08T21:49:48Z**, source C above, tag `c7-client-verify-2`, using Node 24.11.1 / JDK 21.0.12.1. `build:mobile`, the private-data-plane assertion (67 text assets, zero findings), Capacitor sync and Gradle `clean assembleDebug` passed. Existing build warnings remain: large JS chunk, font stylesheet resolved at runtime, flatDir and Gradle deprecations. No dependency upgrade was made in this scope.

- APK: `C:/rw/c7-artifacts/c7-client-verify-2/app-debug.apk`, **25,051,334 bytes**, SHA-256 **`230d1254205e632bf208b43250e8f4bce3ade3024583fc8a40cf747a275ab4b8`**.
- Package/version: `com.rorasocial.app`, `1.0.0 (2)`, debuggable; existing signer **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`** verified.
- APK and synced web manifests agree: **159 files**, **`027a2a4465dfd5ca573bc3ad01b8c0870cd31bc0d8703dd1d2f8ab2bb71b0ee7`**.
- Provenance: adjacent `client-build.json`, `verification.json`, `legal-bindings.json`, `build-helper-checks.json`, and final test logs. No install command was issued.
- All five preserved owner files retain their orientation hashes; the original C7, C6-return and accessibility worktrees remain clean. Guard ancestry and all three deployment settings verified. No production environment, migration or deployment change.

## Post-publication preparation and current dependency

The initial client receipt was published at `5e8071dc915855af7c50b0af9423fe82ab9a29dd`. Subsequent preparation changes collector tooling/documentation only; C and its frontend tree remain unchanged. The next documentation/tooling head is read from the Android branch, not embedded into its own commit.

- Prepared adjacent `owner-cue-sheet.md` covering exact-R installation, watcher-ready/accepted-message sequencing, the combined recovery cases, F-MW2 labels, bounded startup/navigation/swipe residuals, TalkBack/calls/camera/export and server-owned A4/A8/A9 steps. No live window started.
- Audited existing collector/navigation/CDP helpers. `mw-push-watch.mjs` now pins a serial and window, defaults to 10 minutes, rejects invalid/over-90-minute runs, has per-ADB timeouts, excludes notification baseline, publishes readiness, and saves a final receipt on deadline/signal/stop-file/error. Syntax and dry-run plus five invalid-limit cases passed without device access; actual live collection remains unexecuted. Legacy CDP forwarding/launch behavior and synthetic scrolling limitations are named in the cue sheet.
- Refreshed the existing Verse inventory against C, including C6 design-image admission UI and its canonical restoration/visibility cases. No broad Verse mutation or acceptance claim.
- Normalized published test logs to LF without terminal control codes/trailing whitespace; verification hashes now describe those published bytes. Original capture bytes remain in `C:/rw/c7-artifacts/raw-client-logs/`. The original expected startup failure and refused first build are retained as evidence.
- Read-only ADB forward listing was empty; no matching live push/navigation collectors were running at the handoff boundary.

**Bounded receipt check at 2026-10-08T21:54:23Z:** fetched once. Server branch now exists at `3b67b05ef3e5eb3594b8e59f48c89601d169df59`, with `server-prepared.json` only: `SERVER_C7_PREPARED`, candidate not assembled, R/C/revision null. `server-candidate.json` and `server-live.json` remain absent. iOS remains documentation head `b3406d02`, with no candidate-blocker receipt. No additional fetch loop was started.

Read the server's preparation, correlation and A9 runbook. Its additional exhausted-screening read-state repair is `cbac8e1b28b888930687a1b87c811b4bb328695f` (113 unit, 19 isolated decision, 24 API and 20 parser/boundary checks per that track); it remains undeployed and is not merged into C. **A1 server correlation is now closed**: cancellation tombstone, zero message/receipt and serialized commit guards. **iPhone A7 server correlation is now closed**, with one release/inbox/push each and APNs acceptance after release; historical native presentation evidence remains separate. Android A7 remains inconclusive until an accepted 54→30 send. Group 209 has no supported empty-avatar restoration route, so it is excluded from A9 avatar replacement; controlled board/member/channel/group contexts and current reviewer authority remain server-window inputs.

**Remaining external dependency:** the server must publish current `C7_RELEASE_CANDIDATE_READY` with full R/C and revision. Android can then independently build/install/preflight exact R in place and publish `android-install.json`. It does not need a deployment to install. Live F-MW2/message/account acceptance subsequently requires the combined release receipt and owner `START C7-A`. No Main/media or beta-ready status is claimed.

### Coordinator-requested candidate check — 9 October, 00:05:56 UTC

Fetched the agreed server ref once after the coordinator accepted C. Head remains 3b67b05ef3e5eb3594b8e59f48c89601d169df59. Only SERVER_C7_PREPARED is available; server-candidate.json is absent and R/revision are null. C remains pinned unchanged. No rebuild, installation, repeated preparation, account action or live window. The sole next dependency is the current C7_RELEASE_CANDIDATE_READY receipt. Evidence: server-candidate-check-2026-10-09.json beside this report. This read-only checkpoint is recorded locally; no additional publication or polling.

### iMac review accepted; bounded R check — 9 October, 00:16:02 UTC

The coordinator confirms exact C passed iMac recovery, offline-startup, WebKit and Mac Swift checks, with no shared/native change or blocker. C remains pinned. One fresh fetch of the agreed server ref still returns 3b67b05ef3e5eb3594b8e59f48c89601d169df59 and only SERVER_C7_PREPARED; server-candidate.json remains absent, R/revision null. No reintegration, repeat build, installation or live window. The sole dependency remains current R. Existing candidate-check evidence records this follow-up; no polling loop or additional publication.

## Exact R revision 1 installed — 9 October 2026

**C7_ANDROID_INSTALLED.** Receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`. Evidence: adjacent `install-r1/` directory. This section supersedes the earlier absent-R and pr-9 installation checkpoints; their observations are retained as history.

| Identity | Verified value |
|---|---|
| Candidate revision/status | **1**, current, non-superseded, `C7_RELEASE_CANDIDATE_READY` |
| Tested/build source R | **`b4642c052118e47f296f9373b494e0deb673d1ae`** |
| Shared client C | **`f489267a4a880f18618bd6e473f41e50339fa352`**, unchanged |
| Frontend tree | **`14320df2d48c44f0146a0b50c8f455eda3e13c1e`**, R equals C |
| Server receipt ref/head | `origin/server/c7-main-media-closure`, `64b98f8d1aaa9bc59257a5473eb38c6aae56f2b5` |
| Android publication base | `8ecf8ffd54064883f20f510f358a992a05bf997a`; this install receipt is a later documentation/tooling commit |
| Build worktree/tag | `C:/rw/c7r1`, detached exact R; **pr-10**, `C:/rw/c7-artifacts/pr-10/` |

### Source and build proof

The receipt was fetched and validated at entry, before installation (00:30:37Z), and at the publication boundary (00:33:54Z). R/C/revision/tree/status remained identical. The later server branch tip changes documentation only; it was not used as build source. R contains accepted F-MW2 (`e8eccd0c`, implementation `fd5c45e6`), the exhausted-retry correction `cbac8e1b28b888930687a1b87c811b4bb328695f`, all four client fix commits and guard ancestor `80daac4b`. R's backend and shared trees equal the tested server source. All three Vercel Git guards remain false.

Used the repaired build helper with explicit source root, full expected R, pr-10 tag and artifact directory. Existing dependency junctions and ignored Google-services configuration were used without modifying runtime source. Build began **00:25:41Z**, completed **00:29:23Z**. Node **24.11.1**, JDK **21.0.12.1**, build number **2**. Command Panel **18/18** and freeze **9526/9526**, mobile Vite build, bundle exposure check (**67 text assets / 7,791,722 bytes / zero findings**), Capacitor sync and Gradle `clean assembleDebug` all passed. Gradle: **287 actionable tasks, 284 executed, 3 up-to-date**. Exact-R worktree remains clean. Existing large-chunk/font/Gradle advisories remain, with no new runtime blocker.

No completed client suite was repeated. Exact C already has Android and iMac verification, and the server receipt records its merged-R tests. No backend fix was independently integrated into C; the Android publication lane retains its later collectors/docs.

### In-place installation and byte verification

First ran `install.ps1` in verification-only mode. It pulled the existing pr-9 APK, verified its signature and SHA `d883440282962233bc5c802b70df10d7108f29085da9aa3eeea484bd6a0c873f`, and confirmed the target has the same signer. The explicit installation then used only `adb -s R5GL54K932P install -r`, completing **00:31:05Z**. No uninstall, data clear or signing change.

- Installed package **com.rorasocial.app**, activity **com.rorasocial.trial.MainActivity**, version **1.0.0 (2)**, debuggable, Galaxy A16 **SM-A166U / Android 16 / API 36**.
- APK **25,051,334 bytes**, SHA-256 **`230d1254205e632bf208b43250e8f4bce3ade3024583fc8a40cf747a275ab4b8`**.
- Existing signer **`2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`** matched before installation. The installed APK was pulled again and its full hash matched the built artifact.
- Web manifest **159 files**, **`027a2a4465dfd5ca573bc3ad01b8c0870cd31bc0d8703dd1d2f8ab2bb71b0ee7`**, equals exact-R synced web assets. Installed full-APK byte equality establishes the same packaged manifest.
- This freshly built pr-10 APK happens to equal the earlier C verification APK byte for byte because the frontend/native tree and build profile match. It was independently rebuilt from R; the earlier verification artifact was not substituted. `build-receipt.json` and build-log hashes record the exact source and execution.

### Authorized preflight results

Before installation, the existing app was open in a conversation. Direct probes read only `/me`, local asset/recovery metadata and audited notification-enabled state. Existing **account 30**, one secure HttpOnly session-cookie fingerprint, and **two draft values** were recorded as hashes; no credentials, draft text, message bodies or full operation IDs were exported. There were no action rows in the recovery journal. Normal UI Back and Verse Hub navigation closed the already-open conversation before installing. An initial parking selector used an incorrect accessible label and did no navigation; it was corrected using the actual source's stable dock attribute. That harness failure is retained and was not a product defect.

Cold launch after installation returned **Status ok / LaunchState COLD / TotalTime 1303 ms**. This Android activity timing is not a claim of fully rendered-screen latency. At **00:31:44Z**, the native Android WebView showed a complete, visible Main shell at the account's own profile, online, `/me` **200/account 30**, and no open conversation.

- The session-cookie fingerprint is identical before/after: **session retained without login or account switch**.
- First installation time is unchanged; **both draft values and their hashes match**. No saved recovery action rows appeared.
- Loaded module `/assets/index-iwvtDW51.js` hashes to **`175cee4e64232d43af591df0f87dfe71b96d9fd2213479818da33f72683c9337`**, independently matched to that entry inside the APK.
- Notifications are enabled. A startup push-lifecycle POST was observed; its registration outcome and push delivery acceptance are not asserted by this preflight. Both Android and iOS binding-status probes can mutate state; the Android preflight deliberately did not invoke one.
- No scripted thread/inbox fetch, test send, account switch or moderation action. No message-send or individual thread request was observed during the bounded post-launch capture. Normal application startup/navigation traffic occurred; this is not a claim of network silence.
- Temporary CDP sockets/ADB forwards were removed; the final forward listing is empty. No live collector or device window was started.

Public API health at server Date **00:31:20Z** is **200 / ok**, dependencies healthy, deployed SHA **`ae7211531cbbd0205b60b13a9c6245eec07c8f5f`**. R is installed locally; **C7 is not claimed deployed and F-MW2 live acceptance is NOT RUN**.

### Handoff and remaining acceptance

Android's exact-R installation/preflight gate is satisfied independently of iMac installation and deployment. C remains pinned; no replacement candidate or runtime change is needed. Preserve this install until the coordinator's release and named window.

Next: `C7_LIVE` plus owner `START C7-A`, then Android watcher readiness followed by a confirmed accepted **54→30 / thread 210** send before measuring release, delivery and presentation. Historical A1 and iPhone A7 server correlations remain closed. Combined recovery, live F-MW2 labels, scoped device navigation/startup/swipe residuals, camera return, actual export, accessibility/calls and the other coordinated Main/media cases remain pending. This receipt establishes installation readiness, not Main/media or beta readiness.

## C7-A opened; first bounded A7 capture — 9 October, 02:26–02:36 UTC

The owner explicitly supplied **START C7-A** and coordinator-verified **C7_LIVE revision 1**. This supersedes the earlier pending-release state. Entry and handoff-boundary fetches both identify server documentation head `5444be0d7e90c73eae5df18fc12ded1098f0d204`; its live receipt remains current, non-superseded, with exact R `b4642c052118e47f296f9373b494e0deb673d1ae`, C `f489267a4a880f18618bd6e473f41e50339fa352` and frontend tree `14320df2d48c44f0146a0b50c8f455eda3e13c1e`. API, dispatcher and website run R; the worker is the unchanged baseline.

**Entry checks PASS:** fresh health 200/ok/R with healthy dependencies; installed pr-10 APK hash unchanged; native `/me` 200/account 30; notifications enabled; own profile with no conversation open. Session fingerprint and both draft-value hashes equal the accepted installation evidence. Clock samples, including one-second clock resolution, are recorded. No rebuild, installation or repeated completed baseline suite.

**A7 collector operation PASS; delivery INCONCLUSIVE.** The native watcher sent Home and confirmed readiness at **02:26:34.020Z**, with Launcher topmost and zero baseline notification records. The owner received one instruction: website @rora/account 54 sends the agreed harmless photo to mr.jj/account 30/thread 210, keeping that recipient conversation closed elsewhere and leaving the A16 untouched. Accepted message ID, operation prefix and UTC acceptance/release correlation were requested through the owner/server observer.

No confirmation or accepted identifier arrived during the bounded capture. The watcher stopped at **02:36:34.164Z**, deadline, **827 polls**, zero events. This does **not** establish a delivery failure or establish that no website send occurred. No accepted message/operation/time is invented. The photo cue has expired; no automatic restart or replay. First confirm whether the website already sent it. If accepted, correlate that existing message without repeating it; if unsent, use a fresh watcher-ready cue before sending.

| C7-A case | Result at this handoff |
|---|---|
| Android A7 photo/video delivery, presentation and tap | **NOT RUN**; capture inconclusive without confirmed accepted 54→30 send |
| Live checking/review labels after refresh | **NOT RUN** |
| Combined real-tap send/recovery and text alongside pending media | **NOT RUN** |
| Cold offline startup; Back/shared-Verse return; inbox swipe | **NOT RUN** |
| Camera return, TalkBack, coordinated call, actual private-video export, edit UI/down button | **NOT RUN** |
| Historical A1 and iPhone A7 | Closed proofs preserved; not repeated |
| Privileged moderation, exact-session changes, A4/A8/A9 | **NOT RUN**, reserved for C7-S |

The remaining phone actions were held at the requested first step to preserve A7's background-recipient condition. No runtime blocker was observed in the fresh checks. The genuine current dependency is the owner website send/acceptance correlation. Main/media and beta readiness remain open.

**Scoped evidence-helper fix:** request paths in `mw-common.mjs` now redact full operation IDs, retaining the eight-character correlation prefix. Syntax and an in-memory operation/cancel-event check pass. This is tooling only, with no change to installed/live R. Two initial harness errors (Android `~~` package-path validation and one-level-too-high relative import) were corrected and verified; neither is a product defect.

**Cleanup PASS:** collector exited; no ADB forwards remain; Launcher still topmost; Wi-Fi/mobile data remain enabled and airplane mode off, matching entry. No temporary setting was changed. Existing signer/account/data/install were retained. No Android-driven send, account switch, force-stop, call, camera or moderation action occurred. C7-A authorization remains recorded; the collector deadline is not an owner PAUSE/END.

Receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-c7-a.json`. Detailed ordered ledger and sanitized evidence: adjacent `c7-a-20261009/run.md`, `fresh-check.json`, `identity.json`, `server-live-snapshot.json`, `a7-native-watch.json`, `helper-check.json` and `checkpoint.json`.

## C7-A continuation: independent checks and server correlation — 9 October, 03:10 UTC

The coordinator clarified that **C7-A remains authorized** and the deadline ended only its capture. Safe independent work continued while protecting thread 210 and notification evidence. pr-10 / exact R revision1, signer, account30 and app data remain unchanged; no build, install, production change or baseline suite was repeated.

| Independent check | Result and limit |
|---|---|
| Installed profile layout, default font scale1.0 / 384×832 | **PASS:** no body overflow; stats, tabs and action labels fit |
| Accessible-name/focus metadata | **PASS:** all 30 rendered buttons and 34 accessibility-tree controls named; inspected navigation controls focusable. Physical TalkBack remains **NOT RUN** |
| Installed edit/down-button CSS | **PASS:** black field, green Save, red Cancel, inline edited marker, 40px centered down-button rule. Actual foreground form and scroll action remain **NOT RUN** |
| Flagged geometry triage | No confirmed defect: header icons fit; profile panels use a horizontal scroll track; Verse Hub artwork intentionally crops |
| Background attempt to inspect old thread2 edit UI | **NOT RUN:** entry unavailable while hidden; no conversation opened. Profile restored, drafts unchanged; no product failure inferred |
| Evidence preservation | **PASS:** zero thread210/read requests, zero prohibited requests attempted, no foreground or notification-clear action; temporary forwards removed |

Foregrounding this app invokes native notification reconciliation. The A16 therefore stayed on Home throughout. Read-only native notification metadata was unchanged; final notification keys empty. No setting was changed, and current profile/session context was retained. The failed background inspection is recorded explicitly in `edit-ui-background.json`; it is not presented as an edit-flow pass. Other acceptance requiring foreground interaction remains deferred until A7 is resolved.

One server fetch at the completed inspection boundary reached **`78461e2a0e8bed39f22d27dadb0ef74ed4d971e4`**. Its scoped correlation receipt, with matching full R/C/frontend tree/revision1, reports **NO_ACCEPTED_SEND_FOUND** for **54→30/thread210** from **02:15:42.289Z through 02:59:22.710016Z**. The server watcher ended at 02:45:42.290Z and has no remaining process/database connections. This is bounded retained-record evidence, not proof that no send was ever attempted or accepted later. Earlier inconclusive Android capture and historical A1/iPhone A7 proofs are preserved.

**Current dependency:** the owner was asked to prepare the website as @rora54 with mr.jj/thread210 and one harmless photo **without sending**, then reply exactly **“At the composer, ready.”** If a later send already exists, correlate it instead. After composer readiness, arrange fresh bounded server and Android watchers through the owner. Require **both** ready before **“Send the photo once now.”** Establish accepted ID/time immediately, or diagnose the send. No watcher was restarted during this continuation. No general reauthorization is needed for remaining C7-A cases.

## C7-A continuation: photo acceptance and independent device cases — 9 October UTC

The preceding photo dependency is resolved. Owner supplied composer readiness and server watcher readiness04:11:30.034–04:41:30.034Z. Native watcher ready04:13:48.125Z; one explicit photo send cue followed. Installed **pr-10 / R b4642c052118e47f296f9373b494e0deb673d1ae / revision1** remains unchanged, with accepted C and frontend tree unchanged. No rebuild, install, account switch or production change occurred.

**A7 photo PASS:** accepted message **312**, sender54→recipient30/thread210, operation prefix **7cd04a94**, inbox event **1917**. Server acceptance-receipt creation04:14:39.370641Z; released04:14:44.581303Z; one FCM attempt accepted04:14:51.048290Z. Native notification first observed04:14:52.505Z, with expected event1917 matched in native extras without serializing notification text. Owner saw one Rora notification and, after one tap, confirmed the correct conversation and photo. The tap observer recorded thread210 and a decoded736×736 image by04:25:46.852Z. Banner, sound and vibration were not separately reported. Cross-device clocks were not calibrated for latency certification.

The watcher ended at its own deadline **04:33:47.936Z**,1641 successful polls, one new notification and its tap removal. This did not end C7-A. At the result boundary, one fetch identified server docs head **43304f70e7f547d16312eb2c91dcbb75b9e575bf**; live R/C/tree/revision remain current and non-superseded. Its published photo correlation matches the owner-provided JSON in `docs/parking.md`. That owner file is preserved.

| Case | Result on installed R |
|---|---|
| Android recipient photo A7 | **PASS**,312/event1917/native presentation/tap/image |
| Android recipient short video A7 | **NOT RUN**, owner prepared-unsent video response pending; original server deadline has passed, so both watchers must be current before a cue |
| Real-tap online text | **PASS**,313/op5af85c66, created04:36:53.199Z; one row and one server copy |
| Real-tap offline text, reconnect | **PASS**,314/op43d93161, created04:37:20.069Z; one row and one server copy; network restored |
| Text alongside pending media | **PASS**,315 video/op7a348977 and316 text/opd01b9ddb; one row/copy each; text accepted while video was checking |
| Checking label after refresh | **PASS**, thread GET04:43:30.515Z retained `checking`; UI “Checking media…”04:43:31.595Z; release04:43:33.612605Z and ready media04:43:35.846Z |
| True human-review label | **NOT RUN yet**; no privileged moderation action taken |
| Empty inbox native swipe and Back | **PASS**, All→Unread with real swipe; Back closes overlay; zero inbox writes |
| Cold offline launch | **PASS** unavailable screen without sign-out |
| Automatic reconnect from that cold screen | **FAIL**, remained unavailable30 seconds after online; foreground recovered account30 without manual Retry |
| Attachment restart/re-pick | **IN PROGRESS**, evidence and harness interruptions preserved; see below |
| Remaining Back/Verse, edit/down, playback/export and physical cases | **NOT RUN at this checkpoint**, continuing within C7-A |

### Reconnect fix prepared separately

Isolated guarded branch **android/c7-reconnect-fix** starts at accepted C. Runtime follow-up commit **7bfe9a49847c4446a9a671d3a91b59442e507cde** adds at most three delayed retries after an online event, retaining the existing coalesced `/me` authority, restriction/sign-out handling and offline/unmount cleanup. Browser negative proof failed before the patch; six focused active/banned/anonymous cases and the bounded four-attempt failure case pass afterward. Changed-file ESLint passes. Evidence docs head `bbb6fa65` adds logs only. No phone or production received this code; it requires coordinator integration into a revised candidate and affected physical verification.

Report: `C:/rw/c7reconnect/docs/reports/codex-c7-reconnect-followup-2026-10-09.md`.

### Recovery investigation, without inventing acceptance

The first capture helper looked for snapshot `body`, but saved submissions use `text`. It aborted before restart and restored connectivity; the existing operation **457914af** then accepted **317** at04:48:09.411Z, released04:48:11.988743Z. Its server copy was identified before another case. This is an additional controlled Android test photo, not an A7 resend and not restart proof.

A fresh operation **0947aa67** with cue `[8B test] C7-A repick 045007` was recorded in the offline journal at04:50:08.893Z, with original JPEG86239 bytes and SHA25692dd8d68ad4d6ec6171d804d88497f3aa52f43826e7eb0c03a80c545f27890bb. Force-stop occurred04:50:09.116Z. After restart, neither a pending journal row nor a server copy remained. **The caption and attachment reminder did survive as a draft.** This is loss of queued recovery state, not demonstrated loss of the caption. A bounded longer save-to-stop interval is being checked to isolate persistence timing. No app data was cleared. Helper interruptions are retained and are not marked product failures by themselves.

Detailed ordered log and sanitized device evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/c7-a-20261009-r2/`. Receipt `android-c7-a.json` records the active checkpoint; C7-A is not ended and Main/media or beta readiness is not claimed.

The sections above are chronological checkpoints. The reconciliation below supersedes their pending-case and current-status statements; their original observations and failed/inconclusive captures remain preserved.

## C7-A reconciled handoff — 9 October 2026 UTC

**Status: C7_A_AWAITING_OWNER_ACTIONS_AND_REVISED_CANDIDATE.** C7-A remains authorized; no owner PAUSE/END was received. Independent scoped checks are recorded below. No collector remains active and no further send cue has been given. Main/media and beta readiness are **not established**.

### Exact installed and proposed sources

| Identity | Value |
|---|---|
| Installed/live R, revision1 | `b4642c052118e47f296f9373b494e0deb673d1ae` |
| Accepted C | `f489267a4a880f18618bd6e473f41e50339fa352` |
| Installed frontend tree | `14320df2d48c44f0146a0b50c8f455eda3e13c1e` |
| Android artifact | pr-10; APK SHA256 `230d1254205e632bf208b43250e8f4bce3ade3024583fc8a40cf747a275ab4b8` |
| Preserved signer | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Proposed follow-up source S | `304b9d1422a7702080cb77315198cd1f681a56d1` on guarded `android/c7-reconnect-fix` |
| Proposed frontend tree | `18912a892af9fc0433164c8a7371fbb54f845fdd` |

S starts at accepted C and contains four scoped fixes. It is **not installed, deployed, or certified as a replacement C/R**. Both protections in the overlapping recovery effect remain unchanged. The main Android publication branch retains its collector/docs work; all existing worktrees and owner edits are preserved.

One fetch at this handoff boundary still identifies server documentation head `43304f70e7f547d16312eb2c91dcbb75b9e575bf`. Candidate/live receipts remain current, non-superseded, revision1 with the full R/C/tree above. The tested R frontend tree was independently compared. This was a receipt check, not a repeat health or baseline suite. The prior server watcher deadline04:41:30.034Z has elapsed; that startup receipt is not current watcher readiness. See `c7-a-20261009-r2/handoff-boundary.json` for the check time.

### Results on unchanged pr-10

| Case | Result | Evidence and practical limit |
|---|---|---|
| A7 incoming photo | **PASS** |312/op7cd04a94/event1917; accepted receipt04:14:39.370641Z, released04:14:44.581303Z, FCM accepted04:14:51.048290Z, native firstSeen04:14:52.505Z. Owner saw one notification and tapped once; correct thread/photo decoded04:25:46.852Z. Banner/sound/vibration not separately reported; no clock-calibrated latency claim. |
| A7 incoming short video | **NOT RUN** | Owner prepared-unsent response pending; renew both watcher readiness records before one explicit send cue. Do not repeat photo312. |
| Online/offline real-tap text | **PASS** |313/op5af85c66 at04:36:53.199Z;314/op43d93161 at04:37:20.069Z. One row and server copy per operation. |
| Text alongside pending media | **PASS** |315 video/op7a348977 at04:43:28.981Z;316 text/opd01b9ddb at04:43:29.896Z. Text accepted while video checked; one row/copy each. |
| Checking label after refresh | **PASS** |315 thread GET04:43:30.515Z retains checking; visible label04:43:31.595Z; released04:43:33.612605Z and ready04:43:35.846Z. |
| Existing review label | **PASS within observed scope** |278 displays “Awaiting review” after conversation load. It is a legacy quarantined/under_review_notice row with admission:null; fresh human-hold transitions and reviewer outcomes remain C7-S. |
| Cold offline launch | **PASS** | Unavailable screen without login or sign-out. |
| Automatic reconnect | **FAIL** | Screen remains unavailable30s after online; foreground recovers account30, without Retry. Source fix tested; physical correction not yet verified. |
| Wrong-file refusal and retry | **FAIL overall** | Different file correctly refused without acceptance; next Retry fails to reopen picker. Source fix tested. Attached-input lifetime protection passed. |
| Same operation recovery workaround | **PASS** | Restart reconstituted20dcb1ce; original file accepted as318 at04:57:51.851Z, released04:57:55.689449Z, one copy, zero final actions. This does not certify the uninstalled fix. |
| Abrupt-stop journal durability | **FAIL / unresolved** |0947aa67 disappeared from queued recovery after rapid force-stop; caption and attachment reminder survived as draft, no server copy. Longer-wait case survived. |
| Shared Verse/Back route and loaded history | **PASS** | Correct thread2 and196 loaded rows; no fabricated navigation history. |
| Shared Verse/Back reading position | **FAIL** |126px drift: anchor22/−275 to23/−81. Late row height growth traced; source fix tested. Older-history setup used programmatic pagination before actual card tap and hardware Back. |
| Empty inbox swipe/Back | **PASS** | Native All→Unread swipe; hardware Back closes overlay; zero inbox writes. Loading-state swipe not separately run. |
| Down button | **PASS** |40px wide, centered at192px in384px viewport; real tap reaches within0.6px of bottom. |
| Inline edit function | **PASS** | Real text entry and Save on own313; edited marker and server editedAt05:06:45.351910Z. |
| Inline edit layout | **FAIL** | Screenshot shows floating down arrow overlapping Cancel with keyboard open. `edit-native.json` PASS covers functional save, not this visual defect. Source fix tested. |
| Private video315 playback/seek | **PASS** |6.48s,720×1560, advancing time/seek,206 and valid Content-Range. |
| Export panel to Android chooser | **PASS** | Chooser opened then closed with Back; no external recipient selected. |
| Actual exported file existence/opening | **NOT RUN** | Owner action required. Chooser cancellation is not export proof. |
| Physical camera/process-death return and permission variants | **NOT RUN** | Owner and harmless subject needed; picker reselection above does not substitute for these cases. |
| Actual TalkBack focus/speech/activation | **NOT RUN** | Earlier accessible-name metadata passed; physical behavior remains owner dependent. |
| Coordinated iPhone call answer/audio/end | **NOT RUN** | Counterpart requested only through owner; no call initiated. |
| Historical A1/iPhone A7 | **Preserved** | Closed evidence not repeated. |
| A4/A8/A9, privileged moderation and session changes | **NOT RUN** | Reserved for separately cued C7-S. |

### Recovery evidence and harness limits

The initial recovery helper filtered `body` instead of the saved `text` field and stopped before restart. Its operation457914af completed as317 at04:48:09.411Z, release04:48:11.988743Z, exactly one copy. That is a controlled Android photo, not an A7 replay or successful restart proof. A second helper later tried Messages before startup navigation existed. Both interruptions and corrected continuations remain in the evidence; neither alone is an additional product defect.

For unresolved operation0947aa67, the journal read at04:50:08.893Z contained the action, original JPEG86239bytes and its hash. Force-stop followed at04:50:09.116Z. After restart the queued action and server copy were absent, while the caption/reminder draft remained. The explicitly identified synthetic draft was cleared before the next independent case. New operation20dcb1ce stayed visible through an additional six-second interval, survived restart, refused the wrong file04:54:50.946Z and eventually completed as318 using the original file after the restart workaround. The server's processed JPEG is77878bytes; that is not a mismatch with the86239byte original descriptor.

The store currently uses synchronous `localStorage.setItem` plus readback; it has no native durable-write acknowledgement. WebView persistence timing is a plausible explanation for the abrupt-stop gap, not a fully proved root cause. No broad storage redesign or arbitrary delay is presented as a fix. This shared/native recovery issue remains open for coordinated resolution; the four source fixes below do not close it.

### Published fixes and verification

| Fix | Source change | Verification |
|---|---|---|
| C7-A-RECONNECT | Bounded sequential retries after online, preserving authoritative account states and cleanup | Negative reproduction; six active/banned/anonymous reconnect cases plus one bounded-failure case PASS; ESLint PASS |
| C7-A-REPICK | Set needsFiles again on attachment_reselect, so Retry reopens attached picker for same saved operation | Negative reproduction; four affected picker/cardinality cases PASS; ESLint PASS |
| C7-A-VERSE-ANCHOR | Retain saved anchor through existing2s media layout settling; temporary row ResizeObserver; real gesture takeover | Negative reproduction; six focused history cases PASS. Final remount-timed late-height regression passes twice, including wheel takeover; ESLint PASS |
| C7-A-EDIT-OVERLAP | Hide jump control during inline edit and restore afterward | Native screenshot; regression fails before fix, passes after at reduced viewport; ESLint PASS |

These are focused checks across separate runs, not a repeated baseline suite or phone build. Early Verse test fixtures either raced route settlement or missed the partial-row geometry. One driver-timed run remained flaky; the final fixture schedules growth from actual DOM remount within the bounded settling interval. Those logs remain distinguishable from the passing final evidence. Versioned test-log copies normalize trailing whitespace only.

Full source report and evidence are on `android/c7-reconnect-fix` under `docs/reports/codex-c7-reconnect-followup-2026-10-09*`, local worktree `C:/rw/c7reconnect`. Machine handoff `android-followup.json` names full source S/tree and unresolved durability. Coordinator integration/revision, focused iMac/WebKit review and affected physical reruns remain. No old install receipt certifies S; accepted C and `android-install.json` remain unchanged.

### Cleanup and remaining owner actions

Native watcher ended04:33:47.936Z after1641 polls, two events (appearance/removal). Tap observer completed. Final cleanup **05:14:27.012–05:14:31.472Z PASS**: account30 `/me`200; session fingerprint identical; installed entry/lastUpdateTime unchanged; two draft rows and zero action rows; own profile then Home, WebView hidden/Launcher topmost; no task ADB forwards or native Rora notifications. Wi-Fi1, mobile data1, airplane0, DND0, font scale1.0 and touch exploration0. No remaining task collector process.

Final draft-value hash `a31224c3d0f8e3ad72e46fce2b283019776fd3eba451f0ffaa8215f1a2d3e09a` differs from entry `9f9d99a0774a089fbe783bda1910f6c5fdba0ef3e129e3727a942a721cc9844d` following authorized composer cases. Do not claim draft hashes unchanged. No app data clear, uninstall, account switch, new installation, signer change, production change or backend modification occurred.

The outstanding owner request groups website video readiness, A16/harmless-camera-subject readiness and iPhone counterpart availability. Next actions stay within the existing authorization: prepared **unsent** video, fresh server/native watchers through owner, one send cue, accepted ID/time, then notification observation/tap; grouped camera/permission, TalkBack, actual saved-file export and call observations. No extra general coordinator permission is needed for those cases. Revised source installation still requires an explicitly agreed replacement candidate. Until those dependencies and recovery findings close, no Main/media-ready or beta-ready claim is made.

Current receipts: `docs/mobile/product-readiness/c7-2026-10-08/android-c7-a.json`, `android-followup.json` and `docs/mobile/product-readiness/android-status.json`. Ordered original and continuation evidence is preserved under the adjacent `c7-a-20261009/` and `c7-a-20261009-r2/` folders.

## 9 October repair investigation and final source handoff

**This update supersedes the earlier unresolved source diagnosis, not the installed R1 FAIL or unrun physical cases.** Final repair source is **fbcc339470634ec16e63d8c65810fe6a70dbcc69**, frontend tree **0af69dc6af60398303c65d80261fd666a7bc848e**, published on guarded `android/c7-reconnect-fix`. Documentation head `b217a27f` adds the exact-source receipt. It supersedes proposal304b9d14 for review and keeps all four accepted fixes; it does not supersede installed/live R1 or authorize a new installation/deployment.

The A16 now reproduced the durability mechanism on unchanged pr-10. A separate synthetic localStorage value was read back, then force-stop followed186ms later; restart recovered the old localStorage value while the paired strict IndexedDB transaction-complete checkpoint survived. Acknowledgement17:33:55.893Z, stop17:33:56.079Z, cleanup complete17:34:03.694Z. Real journal/session hashes, account30, two drafts/zero actions and installed entry matched before/after; temporary probe data removed, Home restored, no task forwards. Original0947aa67 and longer-wait20dcb1ce evidence is preserved and neither operation was replayed. Server supportc3afd465 confirms no retained acceptance for0947 and one acceptance318 for20dcb1ce; that correlation is separate from the controlled storage proof.

The native-only repair serializes strict IndexedDB checkpoints and hydrates before journal readers. Preparation, attempts and removal await transaction completion; unsupported/failed storage prevents dispatch and retains the draft. Existing operation IDs, file descriptors, account boundaries and both Main recovery protections remain. A checkpoint cancellation race is guarded against late dispatch/resurrection. IOS-REVIEW-EARLY-JUMP is also corrected: an explicit jump cancels anchor restoration before normal or reduced motion, while initial/late-media anchoring and user takeover remain.

Focused results: **63/63 contracts;13 distinct journal browser cases;8 affected UI cases;4 final-source process-kill modes**, with earlier12/12 crash repetitions and3/3 localStorage loss versus3/3 strict controls. Changed-file lint, bundled frontend compile and306 legal bindings pass. Harness failures remain documented. iMac update006 supplied independent strict WebKit feasibility evidence; final review of this source and physical iOS app-origin durability are pending. No native bridge, backend change, APK, installation, production change, account switch or live send was made for this investigation.

Coordinator primary repair report: **`C:/rw/c7reconnect/docs/reports/codex-c7-journal-durability-2026-10-09.md`**. Its exact affected rerun list covers native hydration/migration, immediate-stop preparation/dispatch, lost-response reconciliation/deletion, file reselection and concurrent text/media, offline reconnect, Back/late-media/immediate jump in both motion modes, and edit controls. Scope explicitly excludes certification of website durability and the separate Channel Hub synchronous send controller. Strict acknowledgement does not certify power-loss/eviction survival.

Machine handoff copied here: `docs/mobile/product-readiness/c7-2026-10-08/android-repair-source.json`; updated followup/window/status receipts distinguish repaired source from installed failures. Photo312 remains closed; no repeat. Owner confirms phone/camera, iPhone counterpart and unsent website video availability. Fresh server watcher-ready relay is pending before the bounded Android watcher/send cue; camera/permission, TalkBack, actual saved-file export and coordinated call remain NOT RUN. Existing C7-A authorization continues; no collector is active. Revised-candidate assembly follows final iOS review through the coordinator. No old installation receipt certifies new code.

### Coordinator receipt acknowledged: physical rerun preparation

Coordinator has received sourcefbcc3394, sent it for final iMac review and asked the server to prepare integration. The ten-case affected rerun plan is now **PREPARED, NOT EXECUTED** at `docs/reports/codex-c7-android-repair-rerun-plan-2026-10-09.md`, with machine checklist `docs/mobile/product-readiness/c7-2026-10-08/android-repair-rerun-plan.json`. It specifies the agreed-candidate/install gates, exact checkpoint/stop evidence, grouped owner actions and cleanup. All27 published evidence hashes match; the source worktree remains clean with no runtime difference from the pinned repair source. No device command, build, repeated test suite, watcher or send was run for this preparation. Keep pr-10/R1 installed. This coordinator update starts **no incoming-video send or watcher**. Historical0947aa67/20dcb1ce and photo312 remain excluded from replay. Concrete review findings will be handled through the owner in the same batch; the next install uses the agreed combined candidate.
