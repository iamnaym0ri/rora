# Phase 8B: Android device testing on the owner's Windows laptop

September 30, 2026 (America/Chicago). Executed by a fresh Claude Code session on the
owner's **physical Windows laptop** (`JOSH-LAPTOP`, console session, not Remote-SSH),
under the owner's brief (`docs/parking.md`, kept uncommitted) and
`docs/mobile/phase8b-android-laptop-handoff.md`.

**Status (updated 2026-10-02): device testing in progress on a Samsung Galaxy A16
(Android 16).** Build 2 was installed, signed in and tested (6.2–6.5). Since then the phone
runs laptop debug builds of this branch. Push delivery, notification taps and the start
screen were tested on the device (6.6–6.7). Fixed and device-verified on the branch: D1, O1,
D2, D4–D7, and the start screen and launch screen the owner asked for. **The iOS branch
(`512f88a7`) is merged in and retested on the phone (6.9)**: three system-Back defects, a dead
Library filter and a launch hand-over double image were found and fixed, and five more owner
requests were built and verified. **The owner's UX batch and the new app icon (6.10)** are
built and verified on the phone: Feed, Overview, Profile, half sheets, swipe back, and
returns without a loading screen; then **the last Feed tweaks (6.11)**: comments above the
dock, full-width pictures, no tap flash on the dock; then **the profile fixes (6.12)**: a smaller
owner picture on Verse cards and the stream reaching the bottom again; then **batch 9 (6.13)**: the
server's client performance fixes integrated and re-measured, the owner's next requests (login,
keyboard, no toasts in the app, Messages, profile) built and verified, and D3 proven on the phone
(live on the server since 16:13Z). Nothing below is a device result unless a section says so with evidence.
Machine-readable receipts:
[`preparation-receipt.json`](mobile-phase-08b-android-device-testing-evidence/preparation-receipt.json),
[`start-screen-and-cold-tap.json`](mobile-phase-08b-android-device-testing-evidence/start-screen-and-cold-tap.json),
[`integration-retest-2026-10-01.json`](mobile-phase-08b-android-device-testing-evidence/integration-retest-2026-10-01.json),
[`ux-batch-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/ux-batch-2026-10-02.json),
[`feed-tweaks-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/feed-tweaks-2026-10-02.json),
[`profile-fixes-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/profile-fixes-2026-10-02.json),
[`batch9-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/batch9-2026-10-02.json).
The current update packet for the iPhone session is
[`docs/mobile/phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md`](../mobile/phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md);
it supersedes the check lists of the earlier packets.

| Revision | Value | Meaning |
| --- | --- | --- |
| Checkout base | `637f7fe20d5f527765583dc18201f5a00e4db374` | `origin/main` on 2026-10-01 ~02:20Z. The branch started on `8c659138` and was **rebased** (nothing had been pushed): `cfa38c70`→`d758e819`, `f704f2ce`→`9417609e`, `33d0e9df`→`edb0f977` |
| Device branch | `android/phase8b-device-testing` | This work. No upstream to `main`; never pushed to `main` |
| Deployed backend | `72f6ba7a3a57f3ddbda33f2877341f0608dbf938` | `https://api.rorasocial.com/health` → `deployedSha`, read 2026-10-01 02:30Z (`main`'s two later commits are docs) |
| **Installed-build source (build 2)** | `86bc71b7309031c06ee778c586f02be5bf946fe0` | Code inside the build-2 upload-signed APK; includes the iMac's app-host link fix `c1cea129`. `git log 86bc71b7..origin/main` touches no app path |
| Build 1 source (superseded) | `6e32766e1cc465b915c5322ad2c5672ccc590afb` | The first package, verified in §3–4.1 and never installed |
| Integrated iOS head | `512f88a7` | `origin/ios/phase-8b-device-testing`, merged by merge commit `8dfcc7f5f506496079a23b83e89a2e37b3efa492` (no rebase, no force-push). `512f88a7` is an ancestor of the branch head, so the iOS branch can fast-forward |
| Deployed backend (now) | `5f4a57a2e5e33bdd44b8fafc72bb288c4e8111a9` | `/health` → `deployedSha`, read 2026-10-02 ~21:10Z. `main` is at `b0013b3e` (docs after it) |
| Integrated server work (batch 9) | `1fb742abd78bda5051247ef94cf2575a0b4b74fe`, `4c861f69` | `server/phase8b-client-perf` by fast-forward (`6d27f347`, `1fb742ab`); `main` `4c861f69` by merge `87d8f87816d2a664ac34784661056248907bf4dd` |
| **Device branch app head** | `b6a3fa75ebcaf279ccc967f664fbd85636c06d35` | §6.13 (eight commits from `140cc588` on top of the merge). Later commits on the branch touch only reports, evidence and packets |
| Previous app heads | `8575ca8a`, `9311c73e`, `9431a163`, `5a1368b5`, `3f1b46e2` | `8575ca8a`: §6.12 (debug APK `b7ce0bad…474e`; also the source of the server's signed build 3). `9311c73e`: §6.11 (debug APK `0342f909…aa93`). `9431a163`: §6.10 (debug APK `5a9a5eb1…bf9c`). `5a1368b5`: the merge and §6.9 (debug APK `f572dfb6…941e`). `3f1b46e2`: before the merge (debug APK `a94f5ba1…6e86`) |
| **Installed on the phone now** | debug APK from the app code of `b6a3fa75`, sha256 `bd96c4aa00177bb8d772d493aebe8372aa6f401e0ba25a70271825a10f745186` | Laptop debug signer (cert SHA-256 `2883ac87…1556`), release profile, build number 2, `com.rorasocial.app` 1.0.0 (2). The installed `base.apk` was pulled back and matches. Installed with `adb install -r`, so app data was kept |
| D3 branch | `android/phase8b-d3-logout-scope` @ `d193c920` | Superseded: the server integrated and hardened it as `15d46422` on `main`, live since 16:13Z. Do not merge the old branch |

---

## 1. Laptop and toolchain

| Item | Found / installed | Notes |
| --- | --- | --- |
| OS | Windows 11 Home 10.0.26200, x64, i5-1155G7, 64 GB | Physical console session |
| WSL | **Not installed** | So there is exactly one adb server (Windows). No `usbipd` |
| Git | 2.48.1.windows.1 | System `core.autocrlf=true` (Git for Windows default) — see §2.1 |
| Claude Code | 2.1.286 | Existing install reused |
| Node (system) | 22.16.0 at `C:\Program Files\nodejs` | **Left unchanged** for other projects |
| Node (this work) | **24.11.1** (`.nvmrc`), portable zip, SHA-256 verified against nodejs.org `SHASUMS256.txt` | `%LOCALAPPDATA%\Programs\rora-toolchain\node-v24.11.1-win-x64`; npm 11.6.2 |
| Java (system) | Corretto 25 (machine `JAVA_HOME`) | **Left unchanged.** Gradle 8.14.3 cannot run on Java 25 |
| JDK (this work) | **Temurin 21.0.12.1+1**, SHA-256 verified against the Adoptium API | Same JDK line the server used |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk`: cmdline-tools 23.0 (SHA-1 verified against Google's repository index), platform-tools **37.0.1**, platform **36** r2, build-tools **36.0.0**, Google USB driver 13.0.0 (files staged only, not installed into Windows) | Android SDK license accepted via `sdkmanager` as part of the owner-directed install. cmdline-tools 23 also installed the new `android-cli` under `~/.android/bin`; its analytics file says `hasOptedIn: false` |
| Gradle | Wrapper 8.14.3; `gradle-wrapper.jar` matches Gradle's published SHA-256 | The repo pins no `distributionSha256Sum`; the distribution came over HTTPS from services.gradle.org (recommend pinning) |
| adb | `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe` 37.0.1 — the only adb on the machine | Host RSA key fingerprint (MD5, as shown in the phone's prompt): `3D:17:92:49:64:23:6A:E1:08:DB:6B:D6:2E:4D:0D:4D` |

Nothing was installed system-wide and no admin prompt was needed. The session
environment comes from `%LOCALAPPDATA%\Programs\rora-toolchain\rora-android-env.ps1`
(JDK 21, Node 24.11.1, SDK on `PATH` for that shell only) and
`rora-release-profile.ps1` (the public release-profile values from the handoff §9).

Dependencies: `npm ci` (root 93, `backend-logic` 294, `rora-frontend` 287 packages)
under Node 24.11.1. Only the expected `EBADENGINE` warning (`backend-logic` declares 22.x).

## 2. Native-Windows build path: defects found and fixed

The server's 2026-09-30 Windows fix (`build.mjs` starting `npm` through the shell) was
never run on native Windows. Running it here exposed two further problems, both now
resolved. **Neither changes app code**, so the transferred release APK is unaffected.

### 2.1 Checkout line endings broke every legal source binding (setup defect — fixed locally)

Git for Windows' default `core.autocrlf=true` checks text files out with CRLF.
`shared/legal/releaseGuard.mjs` hashes the raw bytes of 306 bound source files, so
**305/306 bindings mismatched** (each matched once CRLF→LF normalised) and every
frontend build would stop with `source_mismatch:<file>`.

Fix (this checkout only, nothing committed): `git config --local core.autocrlf false`,
`.git/info/attributes` keeps `*.bat`/`*.cmd` CRLF for `cmd.exe`, and the tracked files
were re-materialised from the index (the owner's uncommitted `docs/parking.md` was
excluded and verified byte-identical before/after). Result: **306/306 bindings verify.**

**Recommendation for the server/integration owner:** any future Windows checkout hits
this. A committed `.gitattributes` (`* text=auto eol=lf`, with `*.bat eol=crlf`) would
prevent it, but seven files are committed with CRLF in the index today, so that change
renormalises them and should be made deliberately by the integrating session.

### 2.2 The build gate's dynamic imports failed on Windows (code defect — fixed, commit `cfa38c70`)

`build:mobile` runs `backend-logic`'s `test:command-panel-phase2` first. Three of its
files passed absolute paths to `import()`, which Node refuses on Windows
(`ERR_UNSUPPORTED_ESM_URL_SCHEME … protocol 'c:'`). They now import through
`pathToFileURL(…).href` (same module on Linux/macOS):
`tests/commandPanelOperationsContract.mjs`, `tests/commandPanelFreeze/contexts.mjs`,
`tests/commandPanelFreeze/inventory.mjs`. Test-only files; none is hash-bound.

Other `backend-logic/tests/*` files use the same pattern but are **not** on the mobile
build path (`commandPanelExecution`, `commandPanelPhase4/6/8`, `confirmationBoundary`,
`deletionWorkerRun.pgproof`, `intelligenceCertification`). Not changed here.

### 2.3 Verified on this laptop

| Check | Result |
| --- | --- |
| `npm --prefix rora-frontend run test:mobile` | **70/70** |
| Build gate: operations isolation / operations contract / freeze | clean / **18/18** / **9526/9526** |
| `npm run build:mobile` (release profile), run 1 and an immediate run 2 | both succeed (43 s / 17 s); `dist-mobile` intact after run 2 (157 files) — the junction removal in `build.mjs` does not follow into the target on Windows |
| Private-data-plane bundle guard | 67 text assets, **0 forbidden findings** (same as the server's artifact) |
| `npx cap sync android` | succeeds; 6 plugins; no tracked file changed |
| Legal integrity | 306/306 bindings (§2.1); the mobile Vite config extends the base config that runs `assertLegalArtifactIntegrity` |

Known and left alone: `npm run mobile:android` uses `./gradlew` (Unix shell only) —
use `gradlew.bat` as the handoff says. `release.mjs` also spawns `gradlew` without a
shell, so the signed release runner is Linux/macOS-only; signed releases stay on the
server anyway.

## 3. Transfer package — verified

Retrieved by the owner over SSH with password authentication (this laptop holds no key
for the server). The `rora-remote` alias resolves to `100.70.158.44:4367`, whose host key
was already in `known_hosts`, so host identity was checked and never bypassed. Password
prompts cannot be answered through Claude Code's `!` prefix (three empty attempts were
refused), so a small script ran `ssh`/`scp` in a separate console window
(`tools\get-transfer-package.ps1` in the owner folder).

| Check | Result |
| --- | --- |
| Package `phase8b-android-2026-09-30.zip` | **SHA-256 `869b49cc7a1c0858cece1cde42fd262542bee039c0c6f922648ebeada1cf0745`**, 42,758,365 bytes — equal to `sha256sum` read on the server over the same authenticated SSH session, and to the report's shortened `869b49cc…0745` |
| `SHA256SUMS.txt` (4 entries) | all **OK**: APK `0558d0a2…1cd3cc`, AAB `94d9396c…3cde`, `google-services.json` `7be0d743…efba`, `release-provenance.json` `9ebf5b1e…0aa0` |
| `MANIFEST.json` / `release-provenance.json` | build source `6e32766e…` (clean tree), release profile, Node 24.14.1 + JDK 21.0.12.1 on the server; 159 web assets matched to source; 0 forbidden; 0 issues. Excludes keystore, provider keys, `.env`, passwords and the server's debug APK |
| `google-services.json` | project `project-4a46ffd6-fff3-469e-8c0` (number `683861559332`), one client: package **`com.rorasocial.app`**, app ID `1:683861559332:android:22e6f7937762de976b70b1`; 1 OAuth client, 1 API key (not printed); no private-key material. Placed at `rora-frontend/android/app/google-services.json` (gitignored; hash re-checked after copy) |

## 4. Builds for the phone

### 4.1 Release APK (install first) — `rora-1.0.0-b1-release-uploadsigned.apk`

| Check (on this laptop) | Result |
| --- | --- |
| SHA-256 | **`0558d0a286af6b6bee28027a577eebf736f54bc37ad47b5ae251442bbb1cd3cc`** (22,725,227 bytes) — equals the handoff, manifest and `SHA256SUMS.txt` |
| `apksigner verify --print-certs` | Verifies, **v2** scheme, 1 signer `CN=Rora Social Upload Key, O=Rora Social, C=US`, SHA-256 `4b7cf56f166dd5dd68502173fdf05c06c3b9a98c6b5feb4200d31f10d7c84ca6` (= published `4B:7C:…:A6`), SHA-1 `b8ed9912…12d2`. apksigner reports v1 as not used for verification (min SDK 24 does not need it) |
| `aapt2 dump badging` | `com.rorasocial.app` versionCode 1 / versionName 1.0.0, min 24, target/compile 36, **not debuggable**, launcher `com.rorasocial.trial.MainActivity`, 4 ABIs. Permissions: INTERNET, CAMERA, RECORD_AUDIO, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS, plus FCM's merged ACCESS_NETWORK_STATE, WAKE_LOCK, c2dm RECEIVE, DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION |
| Firebase resources | `google_app_id` `1:683861559332:android:22e6f7937762de976b70b1`, sender `683861559332`, project `project-4a46ffd6-fff3-469e-8c0` |
| `zipalign -c -P 16 -v 4` | native libraries 16 KB-aligned on all four ABIs; verification successful |
| **Web layer vs this laptop's build** | All **161** synced assets (`public/**`, `capacitor.config.json`, `capacitor.plugins.json`) are **byte-identical** to this laptop's `build:mobile` + `cap sync` output from `8c659138` + `cfa38c70`, including `index-CQQ1Mm9K.js`. The APK's three extra entries are native-build outputs (`dexopt/baseline.prof`, `.profm`, `native-bridge.js`). This independently confirms that no app-affecting change landed after `6e32766e` and that the line-ending fix in §2.1 produces the server's bytes |

The AAB (`94d9396c…3cde`) is Play-only and was hash-verified, not used.

### 4.2 Local debug APK (held in reserve) — `rora-1.0.0-b1-debug-laptopsigned-f704f2ce.apk`

Built here with the full release profile and the verified `google-services.json`
(`processDebugGoogleServices` ran; 14 s incremental). SHA-256
**`9d296bdaa7f5edcb75d3ea5736871e1db2feb2a0bcf289de86eebe0c815f0458`**, 24,968,105 bytes,
signer `CN=Android Debug` SHA-256 `2883ac87…1556` (this laptop's key), **debuggable**
(WebView inspectable via `chrome://inspect`), same Firebase identity. App links will not
auto-verify with it. Installing it over the release build needs an uninstall, so it is only
used when a fix needs testing, after the release-path evidence is captured and with the
owner's OK.

### 4.3 Build 2 — the build installed on the phone (supersedes build 1)

On 2026-10-01 the server produced build 2 from `86bc71b7`, which contains the iMac's
app-host link fix `c1cea129` (candidate C1 below). It was fetched the same way as
build 1, through the owner's password window.

| Check (on this laptop) | Result |
| --- | --- |
| Package `phase8b-android-2026-10-01.zip` | **SHA-256 `efff9cd4fc3954a045815d022eb0cfdd419f277b142cd4c47a93a8590a44cd85`**, 42,758,409 bytes — equal to `sha256sum` read on the server over SSH |
| `SHA256SUMS.txt` | all 4 **OK**: APK `0fa6459a…8131`, AAB `12827567…3d2e`, `google-services.json` `7be0d743…efba` (identical to build 1's, already in place), `release-provenance.json` `e2a0bdf8…42c8` |
| Manifest / provenance | source `86bc71b7` (clean), supersedes build 1; profile build **2**; Node 24.14.1, JDK 21.0.12.1; 159 web assets matched to source; 0 forbidden; 0 issues; native libraries 16 KB-aligned |
| **APK `rora-1.0.0-b2-release-uploadsigned.apk`** | **SHA-256 `0fa6459a6c28c1ae16f50425ca404a3732e86c992e822a1f7b116c48478a8131`**, 22,725,328 bytes (= handoff). `apksigner`: v2, one signer `CN=Rora Social Upload Key`, SHA-256 `4b7cf56f…4ca6`. `aapt2`: `com.rorasocial.app` **versionCode 2** / 1.0.0, target 36, not debuggable. Firebase app `1:683861559332:android:22e6f7937762de976b70b1`. zipalign 16 KB OK |
| Web layer vs this laptop's build of `edb0f977` (build-2 profile) | **161/161 byte-identical** (main bundle `index-DctFNg_F.js`; the bundle contains `https://app.rorasocial.com`). Same three native-build-only extras as build 1 |
| Local checks on `edb0f977` | `test:mobile` **72/72** (the link fix added two); `build:mobile` passes; bundle guard 67 assets / 0 findings; legal bindings 306/306 |

Same upload signer as build 1, so build 2 installs over build 1 in place (`adb install -r`)
with data kept. The reserve debug APK was rebuilt as build 2:
`rora-1.0.0-b2-debug-laptopsigned-edb0f977.apk`, SHA-256
`f1815bbf67bc64c59cf3766f68cefa1f84a2d138c69068f5a2ed039e81a24a3a`, versionCode 2, debuggable.

Gradle itself is proven on this laptop: a warm-up `assembleDebug` without the release
channel (so without push) succeeded in 4 min 51 s on JDK 21. That APK was deleted unused
(sha256 `ca509707…4ce0`), so it cannot be installed by mistake. Gradle created this
laptop's debug key at `%USERPROFILE%\.android\debug.keystore`:

| Debug certificate (this laptop) | Value |
| --- | --- |
| DN | `C=US, O=Android, CN=Android Debug` |
| SHA-1 | `29:23:39:F2:B7:C2:C6:AE:FF:A4:15:34:C2:33:A1:94:67:C5:5B:A6` |
| SHA-256 | `28:83:AC:87:42:82:3C:A3:E6:4E:99:75:97:C4:C6:DE:5F:CA:8B:08:05:2B:01:18:07:84:17:44:A2:8B:15:56` |

It differs from the server's debug key (`57:9E:59:…:1D`), so a laptop debug APK cannot
update a server debug APK or the upload-signed release in place. Debug and release share
the package `com.rorasocial.app` (no `applicationIdSuffix`), so switching means
`adb uninstall`, which erases app data. That is never done without the owner's OK.

## 5. Source findings to confirm on the phone (candidates, not device results)

Found by reading the code that ships in the APK. Each will be reproduced on the device
before any fix, and recorded there as pass/fail with evidence.

| # | Candidate | Source evidence | Planned device check |
| --- | --- | --- | --- |
| C1 | **Fixed upstream before device testing** by the iMac session (`c1cea129`, in build 2): the bundle now defines `VITE_MOBILE_LINK_ORIGIN` and the link policy accepts it as one more exact HTTPS origin. That is the fix this laptop had planned, so no duplicate change was made here. Device opening of app-host links is still to be proven on build 2. Original finding: **links on the official app host are captured and dropped.** The manifest auto-verifies `https://app.rorasocial.com` (all paths), but `parseInternalDestination` accepts only an exact `siteOrigin` match (`https://rorasocial.com`), and the bundle contains no `app.rorasocial.com` at all. The OS opens Rora, then `receiveUrl` silently ignores the URL. The 8A record names `app.rorasocial.com` as "the app's link domain", and both hosts serve the web app on these paths, so this is not by design. | `src/platform/urlPolicy.js:18-25`, `linkDelivery.js:4-9`, `NativePlatformBridge.jsx:47-50,139-140`; `vite.mobile.config.mjs` defines no link host | VIEW intent and a tapped link for the same path on both hosts, cold and warm |
| C2 | **A DM with 4 attachments is refused.** The composer allows 4 (`MessagesSection.jsx:1968-1969`) and the route allows 4 (`mainController.js:1322`, `uploadChat.array("attachments", 4)`), but multer's `limits.files` is 3 (`middlewares/multer.js:159-160`). The server's 3 × 12 MB was a deliberate tightening in `de02d0e8` (previously 4 × 50 MB); the client's 4 arrived later (`4d7f0798`). Affects web too, and `/messages/look-into/send` (`mainController.js:1535`) has the same 4-versus-3 mismatch. | as cited | Send 3, then 4 attachments in the mr.test ↔ test thread |
| C3 | **Confirmed on the device as D6 and fixed in `31a24913` (§6.4).** Original finding: **a DM notification tapped while Messages is already open may not switch thread.** `threadId` is read from the URL only in a mount-time effect (`MessagesSection.jsx:925-936`). Tap navigation uses `replace` onto the same mounted route. | as cited | Tap while Messages shows another thread or the list |
| C4 | **A tap made after an explicit Log out does not survive signing back in.** Logout detaches on the server; re-attaching bumps the revision, which changes the tap tag (`pushTap.js:44,74-76`; `pushArch/pushIdentity.js`). This fails closed, so it may be intended. To record, not to "fix". | as cited | Tap while signed out after Log out, then sign in |

Also noted for the test steps: the **Phone Notifications** switch only edits the settings
draft, so the server queues nothing until **"Save changes"** is tapped
(`SettingsPage.jsx:664-671`, `pushDispatchService.js:79-81`). A DM read by the recipient
on any client is suppressed (`message_read`), so the thread must stay closed during
delivery tests.

## 6. Device session (2026-10-01)

Plan: `%USERPROFILE%\Downloads\roraDev\2026-09-30-phase8b-android-device-testing\DEVICE-SESSION-1-PLAN.md`.
Sanitized raw evidence: the same folder's `evidence\`.

### 6.1 Device and connection

| Field | Value |
| --- | --- |
| Device | Samsung Galaxy A16 5G, **SM-A166U** (`a16x`, product `a16xsq`), arm64-v8a |
| OS | **Android 16** (SDK 36), One UI 8.0, build `BP2A.250605.031.A3`, security patch **2026-04-05** |
| WebView at connection | `com.google.android.webview` **134.0.6998.135**, roughly 20 releases behind the installed Chrome **154.0.8037.92**. The owner was asked to update it before the first launch (6.2) |
| Google Play services / Play Store | 26.34.36 / 53.3.21 |
| Display | 1080×2340, 450 dpi; refresh rates 60/90/120 Hz |
| Network | Wi-Fi; SIM slot 1 active, slot 2 empty, so cellular transitions are testable |
| USB / adb | Windows' in-box **"ADB Interface"** driver bound to the phone's ADB function; no OEM driver needed. RSA authorization accepted on the phone. One adb server (Windows platform-tools 37.0.1) |

USB setup notes: the phone first appeared only as MTP plus a Samsung modem port, because
USB debugging was still off. Once the owner enabled it (Developer options; the Samsung
**Auto Blocker** guidance was given), the ADB interface appeared and adb showed
`unauthorized` until the prompt was accepted. "USB controlled by" must stay **Connected device**.

### 6.2 Install

| Step (UTC) | Result |
| --- | --- |
| Before install | `com.rorasocial.app` and `com.rorasocial.trial` **not installed**, so nothing to preserve and no uninstall needed |
| 18:10:39 `adb install -r rora-1.0.0-b2-release-uploadsigned.apk` (re-hashed first: `0fa6459a…8131`) | **Success** |
| Installed package | versionCode **2** / 1.0.0. The installed `base.apk`, pulled back from the phone, hashes to **`0fa6459a6c28c1ae16f50425ca404a3732e86c992e822a1f7b116c48478a8131`**, so it is the verified artifact. Signer `CN=Rora Social Upload Key`, `4b7cf56f…4ca6` |
| **OS app-link verification** (`pm get-app-links`, right after install) | **`app.rorasocial.com: verified`**, **`rorasocial.com: verified`**, signature `4B:7C:…:A6`. Android fetched both hosts' `assetlinks.json` and accepted the upload certificate. On its own this proves the association; routing is proven in 6.5 |

**WebView decision.** The phone's WebView is the factory build in the system image
(`/product/app/WebViewGoogle`, 134.0.6998.135, never updated, no installer). The Play Store
does not list "Android System WebView" for this device. The owner installed **WebView Dev
156.0.8072.0** looking for it, but did **not** switch providers. Current and preferred
provider stay `com.google.android.webview` 134, so every result below is on **WebView 134**,
the configuration this phone actually ships. The Dev channel is installed but inactive.

**Accounts (owner decision, 2026-10-01).** The handoff's test accounts are inaccessible. The
phone uses **mr.jj**, the owner's real account (1 friend, 3 subaccounts, 3 Verses).
Consequences: test DMs only with another owner-controlled account; test posts get the
narrowest audience and are deleted at once; evidence never shows other members' content
(full screenshots stay private and are deleted; only header crops and system UI are kept).
The 16–17 checks (`testing`) are deferred: no accessible underage account.

### 6.3 Launch, login and session persistence — build 2

| Step (UTC) | Result |
| --- | --- |
| First launch 18:29:56 | **Pass.** `am start -W`: COLD, activity displayed in 1,124 ms. The login screen renders fully on WebView 134 (header tabs, form, Google/Discord, footer), between the status and navigation bars. No crash and no WebView errors in the log |
| No permission prompt at launch | **Pass.** After launch and login, `POST_NOTIFICATIONS`, `CAMERA` and `RECORD_AUDIO` are all `granted=false` with no user decision recorded, and app notifications are blocked (`importance=NONE`) until the Settings control asks |
| Password login as mr.jj (owner typed) | **Pass.** It lands on the user's own profile (Rora.Profile, @mr.jj), with the unread count loaded from the API |
| Warm resume 18:35:26 (Home, then reopen) | **Pass.** HOT, 162 ms, same process; still signed in |
| Background **process death** 18:35:43 (`am kill`, then reopen) | **Pass.** Process gone, then COLD at 751 ms; **still signed in** (header and live unread count) |
| **Force-stop** 18:35:55, then reopen | **Pass.** COLD at 587 ms; **still signed in** |

Evidence: `session-persistence.json`, `*-persist-*-top.png` (header crops only).

### 6.4 Defects found on the device

| # | Defect | Status |
| --- | --- | --- |
| **D1** | **The Phone Notifications switch is unreachable on this phone.** Settings → Notifications → Phone Notifications: the description collapses to one word per line, and the control (switch plus "Rora will ask your phone for permission…") overflows past the right edge. The switch is not visible, so **push cannot be turned on in build 2 on a 384 px-wide phone**. Cause: on the phone settings screen every switch row is one line with a non-shrinking control, and this is the only switch row carrying a hint, a device list and an action under the switch, so the control took the hint's unwrapped width. Browsers never showed it: off-device the control renders a note and no switch. Evidence: `20261001-133726-D1-phone-notifications-squeezed.png` (settings screen only) | **Fixed in `25d2fbfb`, device-confirmed** on the laptop debug build: on phones the push row stacks (copy above, control full width below), the switch is reachable, and push was turned on with it for 6.6. The CSS harness at 384 px reproduced the device before the fix (`D1-css-harness-BEFORE/AFTER-not-device.png`, labelled not-device). Shared UI: the iPhone uses the same layout |
| **O1** (owner request) | **Settings detail panels have a blue tint.** Measured on the device: page `#000000`, grouped panel `#0B0B0F` (blue channel raised), which reads as a tinted slab on the A16's OLED panel | **Changed in `f1c01579`, device-confirmed** (panel and page both `#000000` in dark mode): the new token `--rora-grouped-panel` is the page black in dark mode; light keeps its exact previous value. It applies to the phone settings card, the premium card's base and the Verse settings card. `verifyDarkUnchanged.mjs` already fails on an untouched `HEAD` (checked in a clean worktree), and this adds one intentional dark difference |
| **D2** | **A conversation opened at its oldest message on phones.** A notification tap or a list tap opened the right thread but about 3,900 px from the newest message. The scroll ran while the chat body was still empty, because the list renders only after loading clears and, on a phone, only while the panel is open | **Fixed in `8f26dfaa`, device-verified**: notification, deep link and reopen all land at the bottom (3910 of 3923) |
| **D3** | **Signing out anywhere detached push on every device.** `POST /logout` called `detachAllForUser`. The owner's web sign-out of mr.jj, made to switch accounts, silently cut the phone off twice. The phone still showed "On", and DMs got no push (DM-2, 6.6) until the app re-registered on a later foreground | **Fixed on `android/phase8b-d3-logout-scope` (`d193c920`)**, owner-approved: `/logout` detaches only the installation its own session registered. Revoke-all, password change or reset and account deletion still detach every device. Push suite 89/89. **Not merged or deployed**: `mainController.js` is hash-bound, so the server session must re-record the release binding, then deploy. Backend auth semantics, so it was kept off the device branch |
| **D4** | **A request storm in Messages** (confirmed on the iPhone too). Reading emits a thread-changed doorbell to every seat, the client answered with a full reload, and every full load posted `/read` again. Measured: **266 `POST /threads/2/read` in 57 s** plus hundreds of reloads, until the API returned 503/500 and the "server connection" toast flapped. The live website's bundle also enables realtime, so **the web is exposed too** | **Fixed in `483d8959`, device-verified**: opening a thread posts read once, and three genuine read doorbells with it open produce 0 further posts. Hotfix to `main` is a server/owner decision (§7) |
| **D5** | **A DM was marked read on a phone showing only the conversation list**, so the server rightly suppressed its push (`message_read`) | **Fixed with D4 in `483d8959`**: read is credited once per newest message, only while that conversation is on screen |
| **D6** | **A notification tap or thread link did nothing when Messages was already showing.** The URL changed and the tap was journaled as handled, but the list stayed. Messages read the thread id only at mount. This is candidate C3, confirmed | **Fixed in `31a24913`, device-verified**: list → link opens the thread at the newest message; back stays on the list; the identical link opens it again |
| **D7** (owner) | **A notification tap went Profile → Messages list → conversation**, "page by page" | **`f645a325`**: a cover while the tap resolves, and Messages paints a URL thread first. It was verified for a cold start by link (straight to the conversation). **A cold notification tap still showed Profile and the list** (owner: "still going through"), for reasons found on the device. Fixed in **`afe6c3ee`** and device-verified (6.7) |

### 6.5 App links — build 2 (release, upload-signed)

Each link was opened as an external app would (`am start -a VIEW -c BROWSABLE -d <url>`).
"Landed on" comes from the app header crop. Destinations were chosen to differ from both
the screen before and the cold-start default (Profile), so a dropped link cannot pass.

| Test | URL | Mode | Android routed to | Landed on | Result |
| --- | --- | --- | --- | --- | --- |
| L4 | `https://rorasocial.com/main/messages` | cold | Rora | **Rora.Messages** | **Pass** |
| L5 | `https://app.rorasocial.com/settings` | warm, from Messages | Rora (HOT) | **Settings** | **Pass** |
| L6 | `https://app.rorasocial.com/main/messages` | cold | Rora (COLD) | **Rora.Messages** | **Pass** |
| L7 | `https://app.rorasocial.com/profile/mr.jj` | warm, from Messages | Rora (HOT) | **Rora.Profile** | **Pass** |
| L8 | `https://app.rorasocial.com/main/feed` | warm, from Profile | Rora (HOT) | **Rora.Feed** | **Pass** |
| L1 | `https://rorasocial.com/settings` | warm | **Chrome** | — | **As designed**: on the website host the manifest claims only the app paths, and `/settings` is not one |
| L2, L3 | app host `/settings` (warm, already on Settings), `/profile/mr.jj` (cold, the default screen) | — | Rora | — | Inconclusive by design; superseded by L5 and L7 |

**C1 (app-host links) is confirmed fixed on the device** in the release build (`c1cea129`,
build 2). Still to do: signed-out link → login → destination, a destination mr.jj may not
see, and the same links tapped by the owner in a messaging app.

### 6.6 Push delivery and notification taps (laptop debug builds)

Sender: **iamnaym0ri** (the owner's other account, on the iPhone). Recipient: **mr.jj** on the
A16, conversation closed. A delivery counts only when Android posted the notification (read from
`dumpsys notification`, text redacted by the OS). Shared push environment: **development**,
unchanged.

| Test | App state on the phone | Result (UTC) |
| --- | --- | --- |
| DM-1 | background | **Pass**: posted 19:03:03Z with tag `e1711`, 1.4 s after the message was created. Server-side row evidence requested (`SERVER-EVIDENCE-REQUESTS.md`) |
| DM-2 | background | **Fail, explained by D3**: no notification. The phone's server-side device list was empty, because the owner's web sign-out of mr.jj had detached it |
| DM-3 | foreground, Messages list, conversation closed | **Pass**: posted 20:08:25Z, `e1720` |
| DM-4 | after background process death (`am kill`) | **Pass**: posted 20:16:05Z, `e1722` |
| DM-5 | after swipe-away from Recents (`stopped=false`) | **Pass**: posted 20:22:30Z, `e1724`; the process was started for it |
| DM-6 / DM-7 | app not running / background | **Pass for background** (DM-7): posted 20:46:35Z, `e1730`. Both watchers saw that same notification, so "not running" is covered by DM-4 and DM-5 rather than separately |
| **DM-8** | **force-stopped** (`am force-stop`, `stopped=true`), DM sent 23:14Z, then reopened from the icon | **As Android designs it, nothing lost.** Google Play services received the push at 23:14:01Z, and Android cancelled the hand-off to the stopped app (`result=CANCELLED`). It retried at 23:14:52Z and 23:16:01Z, still cancelled. The owner opened Rora at 23:17:03Z: the stopped state cleared, and the launch went straight to the start screen. The next retry delivered, and the notification posted at 23:20:02Z (`e1734`). The message was already in the conversation. **Observation (minor):** the notification can therefore arrive minutes after the message was read in the app. A possible improvement is to clear a conversation's delivered notifications when it is opened. Evidence: `dm8-force-stopped.json` |
| Warm tap | the DM-8 notification, tapped from the shade while Rora was open on Profile | **Pass** (owner: "worked cleanly"): straight to the conversation. The 3-minute screen recording was stopped by its tool time limit before decoding, so this rests on the owner's observation |

Notification taps from these opened the right conversation as the right account. Before D2
and D7 were fixed, they landed at the oldest message and passed through Profile and the list.
The owner also observed that the message appears in the thread a moment before the
notification, which is expected: the push is sent after the message is stored. Lock-screen
content is `vis=PRIVATE`, so the content is hidden on a secure lock screen. The channel's own
lock-screen setting is system-managed. **Not yet run:** the lock screen in person, permission
denial and the return from Settings, and an account switch.

### 6.7 Start screen, launch screen and cold notification tap (owner requests)

The owner asked for the start screen of social apps: on a fresh start, the logo centred with
"Rora" beneath it in its own font. Then: "just the star on the black background … no circles
or white squares", "like the star on the versehub button", "center the logo and the title
below it … then increase title size just a bit", and for a cold tap, "as instant as possible
to the thread not going through anything".

**What a cold start looked like before** (frames from the phone):

1. Android's launch screen: the launcher star at about 172dp, on the system's grey `#17171A`.
2. About **0.8 s of black** (measured 744 and 823 ms): Android removes its launch screen at the
   WebView's first frame, which is empty.
3. The web start screen, then about a second of black more: the front door's bare
   `<Navigate>` painted nothing until the profile rendered.
4. A spinner and "LOADING" inside the profile.

**Now** (`e757e9af`, `b87a2bfd`). Verified by screen recording decoded per frame; method and
numbers in the receipt:

| Part | Change | Device result |
| --- | --- | --- |
| The mark | The Verse Hub star (`src/assets/star.png`, 100 px across) traced as a vector: outline and four-stop gradient fitted to the image | Rendered back at the source's scale: inside the shape it differs by 0.43 levels on average (max 4 of 255); only edge anti-aliasing differs (`start-screen-star-vector-vs-verse-hub.png`). Sharp at any size |
| App start screen | The app's `index.html` paints it before the bundle. `scripts/mobile/build.mjs` adds it at build time from `startScreen.mjs`, so the website's `index.html` does not have it. `LoadingState`'s full-screen wait draws the same pixels in the app, so React taking over is invisible. Black, star 96px centred, "Rora" in Pacifico 38px beneath it on its own `font-display: block` face. The front door keeps it up while redirecting | `start-screen-device-a16.png` |
| Wordmark centring | Centred by its box it read "a tad to the right" (owner): the star's right arm fades almost to black, so the eye places the star left of its geometric centre. Nudged 0.08em left | Word centre 189.5 vs the star's visible centre 188.1 (was 192.5); gap from the star's point to the word 18px (`start-screen-wordmark-centring.png`) |
| Android launch screen | Black. `MainActivity` takes the launch screen over and fades it (180 ms) only when the page reports its start screen drawn, wordmark included (`RoraDevice.startScreenShown`; 2.5 s limit). It holds the mark where Android drew it, then lets it settle onto the web one | **0 black frames** from the launch animation to the app. Log: "web start screen drawn" 231–750 ms after the handover, never the limit |
| Star and "Rora" together (owner: "both appear at the exact same time", `3f1b46e2`) | The first launch screen showed the star alone (Android shows one drawable), so "Rora" arrived about a second later. Now the launch screen shows the start screen itself: `splash_mark.png` (288dp at xxxhdpi), rendered by Chrome from `startScreen.mjs` with `splashMark.mjs`. Android crops that icon to a 192dp circle, so star and word are centred as one group everywhere (launch screen, pre-boot paint, `LoadingState`). The generator rejects any image whose visible pixels leave the circle; the farthest is 81.9dp out | **The first frame with the star (74 ms into the launch animation) already has the wordmark; no frame has one without the other.** They hold through the launch screen (star centre 46.9–47.1% of the height) and glide 6dp onto the start screen (46.1%) at identical sizes |
| System bars | In dark mode, black instead of AppCompat's `#303030`; light keeps `#FAFAFA` | Bars black around the start screen and the app |

A first attempt held Android's first draw until the page reported. That still left 79–338 ms
of black, because the WebView cannot render while the window does not draw. It was replaced by
the handover above before committing.

**Cold notification tap** (`afe6c3ee`). Simulated with an FCM-style intent for push event 1730,
recorded:

- *Before:* start screen → **Profile** (0.6 s) → **Messages list** → conversation.
- *After:* start screen → **conversation**, with no Profile or list frame. The tap journal shows
  `e1730 handled`.
- Three causes, all in `NativePlatformBridge` (`pushTap.js` untouched):
  1. The tap arrives while auth loads, and `AuthProvider` remounts the bridge during the
     legal-status check, so the tap is now journaled as pending and replayed when auth settles.
  2. The replay waited for push re-registration to learn the binding tag. The last confirmed
     binding is now remembered and cleared on any account change. `/push/resolve` still
     verifies owner, device and tag.
  3. The cover lifted early. The recovery replay got `duplicate` and uncovered the app anyway,
     and the cover lifted at navigation dispatch, before the route committed. It now waits for
     every delivery in flight and for the destination to be painted.

A replay of the same event within 5 minutes of handling is ignored by design. One run hit
this and was discarded.

**App only (owner decision, `4970f034`).** The start screen is an app feature. The website
loads exactly as before, at every layout.

- `index.html` is back to `origin/main`'s exact version. `scripts/mobile/build.mjs`, which
  every app build goes through (`release.mjs` included), adds the start screen to the app's
  built HTML alone.
- `LoadingState` draws the star only when `isNativeTrial()`; otherwise it renders `main`'s
  spinner and classes.
- The front door's start-screen hold applies only in the app.
- Proof:
  - The website build's `index.html` matches `origin/main`'s apart from hashed asset names,
    and contains no start screen.
  - Rendered against an `origin/main` build in headless Chrome at phone (390×844 @3),
    tablet (820×1180 @2) and desktop (1440×900), the login page and the signed-in loading
    spinner are **pixel-identical: 0 differing pixels in all 6 pairs**. API calls were held
    and animations paused (`website-loading-unchanged.png`).
  - The app build carries each start-screen piece exactly once. On the phone the cold start
    still has 0 black frames, and the launch-screen signal still arrives.

A first try put the injection in `vite.config.js` as a mode-gated plugin, but that file is
bound by the legal release, and both builds stopped with `source_mismatch`. It was reverted;
re-recording bindings is the server's job. The iPhone app gets the start screen too: it is
built from the same `dist-mobile`. Its native launch screen is unchanged (§7).

### 6.7a Messages, app-only adjustments (owner requests, `cb1090ea`)

All of these are scoped to `html[data-rora-app]`. `NativePlatformBridge` sets that marker
before the first render, in the app only, so the website's Messages are unchanged. Measured on
the device over DevTools:

| Request | Before | After |
| --- | --- | --- |
| Conversation header: the name as close to the photo as possible | name 18px from the photo (8px margin + 10px gap) | **6px** |
| Message rows: bigger photo and name, slightly smaller message text, so who wrote reads before what | photo 38px, name 15.8px, text 14.4px (ratio 1.10) | photo **44px**, name **17px**, text **13.6px** (ratio 1.25); emoji-only messages keep their 2rem |
| Info sheet (the button beside call and video): everything fits, no scroll | a DM's details ran 27px past the 413px body and scrolled | content 381px, **scrolls 0px**, 32px to spare before it would. Detail text about 11.5px, rows 4px apart, cards 9px apart, action buttons 36px (were 43). Nothing removed |

### 6.7b Launch performance (debug build `4970f034`; baseline, re-measure on signed build 3)

The phone was cool (thermal status 0), charging at 100%, 30.8°C.

| Measure | Result |
| --- | --- |
| Cold start: process killed (not force-stopped), launcher-style, ×5 | Android's first frame: median **974 ms** (964–1200). Start screen drawn: median **1641 ms** (1588–1736). Never hit the 2.5 s limit. Memory after launch 323–340 MB PSS |
| Warm resume (Home, then reopen) ×10 | **HOT**, median **101 ms** (94–118) |

Raw numbers: `evidence/performance-debug-4970f034.json` in the Downloads evidence folder.

### 6.8 Checks run on this laptop (on `4970f034` unless noted)

| Check | Result |
| --- | --- |
| `npm run test:mobile` | **72/72** |
| eslint on every changed frontend file | clean. `vite.config.js` (unchanged, equal to `main`) has 5 pre-existing `'process' is not defined` errors, the same on `main` |
| `bundleFonts.mjs --check`, `brandAssets.mjs --check`, `checkThemeContrast.mjs` (on `afe6c3ee`) | pass. The new font guard was shown to fail on a renamed face; it now reads `startScreen.mjs` |
| `startScreen.mjs` injector | adds each piece exactly once and leaves the rest of the HTML byte-identical; refuses an `index.html` whose `</head>` or empty `#root` moved |
| Website parity with `origin/main` (6.7) | built HTML equal apart from asset hashes; 6/6 screenshot pairs pixel-identical |
| `src/main/tutorial/__tests__/tutorial.contract.mjs` | **56/57, a pre-existing audit mismatch**: it asserts that `index.html` contains `Cormorant+Garamond`, a Google Fonts URL. The fonts were bundled in `0a9cf8a3`, so it fails identically at `HEAD` and on `main`. Not changed here |
| Mobile build (`build:mobile`, private-data-plane assertion, legal source bindings) and `assembleDebug` | pass; no hash-bound file changed on this branch |

### 6.9 Integration retest: iOS `512f88a7` merged (2026-10-01, evening)

Under the integration brief and the iMac's update packet. Machine-readable:
[`integration-retest-2026-10-01.json`](mobile-phase-08b-android-device-testing-evidence/integration-retest-2026-10-01.json).

**Merge.** `origin/ios/phase-8b-device-testing` (`512f88a7`, 14 commits) was merged into this
branch with a merge commit, `8dfcc7f5`. One conflict, as the iMac's trial merge predicted:
`MessagesSection.jsx`, where both top-level declarations were kept, `threadIdFromUrl()` (D6)
and `PHONE_THREAD_SWIPE_IGNORE` (iOS swipe-back). The auto-merged CSS was reviewed: all 15
`html[data-rora-app]` rules from 6.7a survived. Kept as required: Android's bundled origin, the
exact link origins and auth gates (`safeNavigation` only adds the iOS `capacitor:` host),
iOS's file menu gated by `isNativeIOS()` while Android keeps Rora's chooser, and none of the
iMac's cookie or debug probes, which were never on the iOS branch head. The not-to-merge
branches (`ios/messages-threadid-on-483d8959`, `ios/verify-with-android-483d8959`) were left
out. The regenerated icons and splash images were inspected: the launcher icon, the adaptive
foreground and the monochrome icon are the four-point Verse hub star on black, the
notification icon is a white silhouette of the same star (all four points, 4 px padding at
96 px), and the legacy `splash.png` (Android 11 and older) is the star alone. Android 12+
uses `splash_mark.png`, unchanged.

**Five commits after the merge** (all pushed; legal bindings in the receipt):

| Commit | What |
| --- | --- |
| `f3c43ea7` | **System Back defects** (found here, below). Bindings re-recorded: `SettingsPage.jsx`, `VerseGenerateFlow.jsx` |
| `16e213fd` | **Owner:** Rora's own dropdown in place of Android's full-screen `<select>` dialog, and the attachment chooser redesigned. Also fixes the dead Library filter |
| `1eef1698` | **Owner:** a private account in people search opens its (limited) profile. Binding re-recorded: `MainShell.jsx` |
| `79d99117` | **Owner:** accounts without a picture show a black default, not the Rora star |
| `5a1368b5` | **Owner:** the start screen only while the app is opening; the launch hand-over double image fixed |

**Defects found in the retest**

| # | Defect | Fix, device result |
| --- | --- | --- |
| R1 | **System Back in an open DM left Messages.** Feed → Messages → a DM → Back landed on Feed (from a notification tap it minimised the app): opening a conversation adds no history entry. The new swipe-back closed to the list correctly | `useDismissLayer` (`f3c43ea7`). DM → Back → list, → Back → Feed |
| R2 | **System Back in a Settings section skipped the section list** | Same. Section → list → Profile; the swipe does the same |
| R3 | **System Back did nothing in Verse Create.** The dialog handles no Escape, so `escapeTopModal` addressed it and stopped | Same. One Back closes it (after the keyboard, if up); the back arrow too |
| R4 | **The Verse Library filter never opened a picker on Android.** The icon button's hit-area `::after` covered the invisible `<select>`; a tap focused it and nothing more (iOS opens its picker on focus) | The `<select>` sits above it (`16e213fd`). Picker, filtering (34 → 1 card) and reset verified |
| R5 | **The launch screen double-imaged for ~70 ms.** Android centres its launch image on the screen, the web start screen centres below the status bar, about 13 px higher; the hand-over faded while sliding, so both showed (`retest-launch-handover-double-image-BEFORE.png`) | The launch image now slides into alignment and is then removed (`5a1368b5`). The recording shows a constant star and wordmark through the hand-over |

**Owner requests built in this retest** (quotes from the owner)

| Request | Built | Device result |
| --- | --- | --- |
| "native dropdowns … should have size limits and shouldnt be covering the entire screen" | `NativeSelectMenu`: in the Android app a tap on a single-choice `<select>` opens Rora's menu, anchored to the control, at most half the visible height, scrolling inside, glass with the accent check. The `<select>` stays the source of truth (`input`/`change` as a system pick), so all ~80 selects keep their handlers. Back, a tap outside and Escape close it. Website and iOS unchanged | System dialog suppressed (0 rows). Library filter: 220×360 px, 48% of the screen, 5 px under the control (`retest-android-dropdown-library-filter.png`). Settings Appearance: matches the select's 319 px width. Pick, outside tap, Back (closes only the menu) and focus return verified |
| "redesign the attach image overlay … match roras theme and UI/UX design" | The chooser (and the export dialog sharing its styles) is a bottom sheet in the app's sheet language: handle, title, icon rows with a line of detail, pill Cancel. A tap outside closes the chooser (not the export dialog, so a download is not dropped by a stray tap). Same choices and handlers | `retest-attachment-chooser-sheet.png`. Back closes only the sheet; the photo picker opens and cancels; Remove still works |
| "for accounts with no pfp … the black pfp image not the rora star symbol" | `/brand/default-avatar.png` is now drawn by `brandAssets.mjs`: black field, plain grey head and shoulders (original artwork). Same URL the server falls back to and rows store, so nothing else changes | A no-picture account in search renders it (512×512, black corner, grey figure); the bundled file's hash matches |
| "when searching for users i should be able to click the user and then it will navigate me to their profile" | Public accounts already opened. Private accounts offered only "Send Friend Request"; their picture and name now open the profile, which is the server's limited view ("This profile is private"). Phone sheet and both desktop lists | With the search response rewritten in flight so that only the owner's own test account was involved: the row keeps its request button, and the 175 px picture-and-name target opens the profile and closes search |
| "The rora logo and title screen should only ever [show] when the app is opened after being closed completely … in app loading is handled by spinner loading states" | `appOpening.js`: `LoadingState` draws the start screen only while the app is opening, until the first real screen is up (it ends 400 ms after the last start screen unmounts). Later full-screen waits are the spinner. A document loaded again in the same WebView (sign-out, account switch) is marked by `index.html` from `sessionStorage` and skips it | Cold open, and reopen after swiping Rora out of Recents: start screen from the first frame until the app. Moving through the 5 dock tabs, a DM, another profile and a Verse preview: no start screen. Same-session reload: spinner. Notification tap with the app in the foreground or background: spinner cover. Back at the Feed only minimises (as Instagram does), so reopening resumes without it |

**The brief's Android checks on the merged build**

| Area | Result |
| --- | --- |
| 1. Launch and icons | **Pass**: star and wordmark together from the first frame; 0 black frames; R5 fixed. Home-screen icon in person: **not run** (owner) |
| 2. Login and links | **Pass**: L1–L6 from both hosts on the merged build, a foreign host refused. App links show state 1024 on a debug build; OS verification needs signed build 3 |
| 3. Push and threads | **Pass** with simulated FCM taps (flat data, `pushFields()`): cold, background, Messages open, duplicate refused, stale binding refused, account isolation by tag. A real DM from the iPhone on this build: **not run** (owner) |
| 4. DM keyboard | **Pass**. `useKeyboardInset` reports "closed" on Android because the WebView resizes instead; harmless in a DM, and Verse Create's header stays at the top with the keyboard up |
| 5. Dock and scrolling | **Pass**: Feed, Verse hub, Messages list, Profile; blur 18 px; the last content clears the dock |
| 6. Back gestures | Swipe: DM, Settings, another profile (from the header; the activity deck scrolls sideways and is ignored by design) and Verse preview **pass**. System Back: R1–R3 **fixed**, preview **pass**. Gesture-navigation mode: **not run**, the phone is on three-button navigation (owner to switch, then restore) |
| 7. Gesture conflicts | **Pass**: a swipe from the composer or a message carousel stays in the DM; a mostly vertical drag scrolls; with the details sheet open a swipe does nothing and Back closes only the sheet; at the Feed root a swipe does nothing and Back minimises. No range input sits inside a swipe-back page (only in the composer's editors, which are overlays). No blanket gesture capture added |
| 8. Verse hub and Create | Tab title **pass** (`Rora.Joined`, `Rora.VerseLibrary`, `Rora.Owned 0`); tab swipes **pass**, stopping at both ends; a swipe on a Library shelf scrolls it (0 → 373 px) and keeps the tab; filter R4 **fixed**; Create back R3 **fixed**; image slots **pass** (chooser, photo picker, 26×26 circular Remove); keyboard **pass** |
| 9. Profile and wider layouts | Phone Verse cards: code-verified that phones get no rotating comment preview; the owner's profile showed no Verse cards to observe. The new phone CSS is inside the phone media query or `html[data-rora-app]`; the desktop search rows changed only for private accounts (CSS reviewed, not rendered) |

**Measured** (no debugger attached for the timings):

- **PERF-2 in context.** Idle in Messages: **3.43 requests/s** on the list and **3.52/s** with a DM
  open. Per minute: about 73 `GET /messages/threads`, 84 `GET /messages/threads/:id` and 31 CORS
  `OPTIONS`. On Feed: 0.07/s. The preflights repeat every ~4–5 s per URL, which is Chrome's
  behaviour without `Access-Control-Max-Age`. For the server (§7).
- **Cold open to first content:** about 4–5 s on this debug build; the start screen covers it.

**Observations, not changed:**

- Swiping back from another profile or from a Verse preview *replaces* the history entry (index
  unchanged), exactly as their on-screen back arrows always have (`returnFromProfile`,
  `resolveVersePreviewReturn`). System Back pops instead. Same destination either way.
- On an empty Owned tab the hub swipe works on the tabs and the content, not on the blank space
  below, which is outside the hub element.
- A full document load of a path whose last segment contains a dot (`/profile/mr.jj`) shows the
  WebView's "Webpage not available": Capacitor's local server treats it as a file. Only a test's
  `location.assign` did this; in-app navigation never loads a document, and the app's own
  reloads go to `/app` or `/login`.
- The Settings Appearance `<select>` has no accessible name (pre-existing); the dropdown reads
  "Choose an option" for it.

**Checks on this laptop (at `5a1368b5`):** `test:mobile` 75/75; Verse Create contract 44/44;
eslint 0 errors (one pre-existing warning, `SettingsPage.jsx:767`); `brandAssets --check`,
`bundleFonts --check` and the private-data-plane assertion pass; legal integrity passes, and
all 306 source bindings match their blobs at every commit from `8dfcc7f5` to `5a1368b5`.

### 6.10 Owner's UX batch and the app icon (2026-10-01 night – 10-02)

The owner's batch of UI requests for Feed, Overview, Profile, swipe back and half sheets,
"improve the overall UX", and then, last, the app icon. Built and verified on the A16 with the
owner's account. DM and profile checks used only the owner's second account; the one non-friend
view rewrote that account's profile response in flight, and nothing was sent. Machine-readable:
[`ux-batch-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/ux-batch-2026-10-02.json).
Final build: app code `9431a163`, debug APK `5a9a5eb1…e3bf9c`, installed and hash-matched.

| Commit | What | Bindings re-recorded (no legal text changed) |
| --- | --- | --- |
| `b878f1ee` | **Feed**: `Rora.JoinedFeed`; Friends between Search and the inbox; verse post actions; the `…` menu | `FeedSection.jsx`, `MainShell.jsx` (title hunks) |
| `08cf8a94` | **Avatar fallback**: a profile picture that fails to load shows the default avatar | `mediaFallback.js` |
| `9e9e374c` | **Overview**: Unread untinted; the card follows the rail; the panel without backdrop blur | — |
| `6d7ba090` | **Profile**: buttons and stats fit; friend request beside Share; the stream stays put; half-height empty tabs; your own profile at once | — |
| `0f5116f6` | **Half sheets** swipe away toward their edge | — |
| `fa08cff3` | **Swipe back** reworked; **Messages and the Verse hub** at once on return | `MainShell.jsx`, `SettingsPage.jsx`, `VersesSection.jsx` |
| `9431a163` | **App icon**: the vector Verse hub star at the hub button's size, centred | — |

**Owner requests, built and device result**

| Request (owner's words, shortened) | Built | Device result |
| --- | --- | --- |
| "the joined verse feed title and the friends button row need to go … Rora.JoinedFeed … friends button … in between the search and inbox buttons" | Phone only: the top bar's suffix is `JoinedFeed`; the Feed's title row is not rendered; Friends (with its unseen count) is portalled into the top bar | `ux-feed-topbar-joinedfeed-friends.png` |
| "like comment and share will stay on the left … enter … by itself … save and report … in a new ellipsis button … where that 'Aesthetic Verse' tag exist … a small black clean overlay" | `PostMoreMenu`: `…` in the card corner, a small black menu with Save/Unsave and Report; Back, a tap outside and Escape close it. Actions row: like, comment, share left; Enter right | `ux-feed-post-more-menu.png`, `ux-feed-card-actions.png`; outside tap and Back close only the menu |
| "the rora account pfp is missing … the default pfp should be showing … why the rora … subaccount pfp is missing" | Cause: the @rora account's picture object returns **404** from the media gateway, and its Aesthetics subaccount references the same object, so this is **server data** (§7). The app: a failed image that is a profile picture (an avatar/pfp class or container, or `pfp/` in a Media Gateway v1 key) falls back to the black default avatar | `ux-feed-card-header-default-avatar.png` |
| "refine the swipe right UX … rough and inconsistent … overall" | Recorded on the phone, causes found: the page snapped back for a frame before the next screen drew; black behind it; destinations sat on "Loading" (Messages ~2 s, hub ~1 s, own profile ~2 s); a DM's swipe right also armed a reply. Now: the page leaves at the release speed with a shadow, all the way off screen, and stays there until React has swapped it out; the screen it returns to slides in; an open DM uncovers its own list; an edge start is always back; on phones swipe-to-reply is a swipe **left**; a page that stays (Settings section → list, a profile back to a profile) says so (`stays`) and returns from the left. Messages, the Verse hub and your own profile are remembered in memory for the signed-in account and refresh quietly | Held mid-swipe: list underneath at x −45 px for progress 0.463 (as computed). Per-frame timelines: profile → DM, no loading frame, page never back on screen; preview → hub tiles at once; Settings section → list and friend → own profile reuse the page; Settings → profile, no loading frame. Swipe left on a message replies; a short drag settles back |
| "any half overlay … swiped down (if its opening from the bottom) or swiped up (… the search overlay) to close" | `MobileBottomSheet` follows a drag from anywhere on the sheet, the body once it is scrolled to that edge; fields and sideways drags are left alone; release closes from the finger (or collapses an expanded sheet first). The attachment chooser and export sheet: `useSwipeDownToClose` | Search (drag up), Friends Corner, attachment chooser, profile actions (drag down), each from the body: closed; no row or option under the finger fired |
| Overview: "remove [the unread highlight] and improve the switch animation when swiping the carousel or opening and closing the panel" | Unread untinted. The rail selects the chip that settles in the centre and the card slides in from that side. The panel drops its backdrop blur: it was 92 % opaque, and re-blurring every frame made it stutter | Rail left/right: next/previous with the matching slide; panel open (419 px) → expand (740) → collapse → close from its body |
| Profile: "edit profile is clipped … reduce it", "subaccount title … clipped … reduce", sticky header "should not be moving after the stickiness activates … gap … remain", empty states "half", "send friend request … left side of the share button", "message … doest clip", "mutual friends overlay auto opens … remove" | Smaller action type and padding; the stats label fits; the stream's height is measured from what follows it (the dock clearance was left to scroll, so the stream slid under the pinned switcher); empty tabs at half height; Add friend / Requested / Accept beside Share, unsend and reject in `…`; the back pill above the header removed (top bar back and swipe remain); a friend opened from the Friends sheet closes the sheet; tab switches slide from their side without scrolling the page | `ux-profile-*-before/after.png`: Edit profile, Message and Add friend whole at 105 px; SUBACCOUNTS whole; gap 12 px under the pinned switcher, inner scroll; empty tab 276 px; no sheet after opening a friend |
| "re do the app logo … the star is still too big … clipping … the size of the one used in verse hub only cleaner, and at the center … look at how the iphone build did it" | The iPhone used the same generator (`brandAssets.mjs`, the mark lifted from `favi1.png`) at 70 % of its icon; Android's adaptive icon had it at 90 % of the visible face. Both now draw the start screen's vector star (fitted to the hub button's image) at **48.7 %**, the hub button's own proportion (`starr.png`'s star is 32.4 % of its height, ×1.5 in the dock), centred to the pixel at every density. Notification icon and splash images unchanged | `launcher-icon-sizes-before.png`, `launcher-icon-new-vs-verse-hub.png`, `launcher-icon-themed-monochrome.png`; on the phone (One UI 8 app drawer, `launcher-icon-a16-app-drawer.png`) the star is 49.7 % of the face, centred |

**Defects found while verifying, fixed before the commits**

| # | Defect | Fix |
| --- | --- | --- |
| U1 | The Overview card collapsed to 1 px inside its new slide wrapper (the card is `flex: 1 1 0`) | The wrapper is `flex: 1 1 0; min-height: 0` (369 px = card) |
| U2 | The Verse hub's account-reset effect also ran on mount and wiped its remembered state, so "loading verse hub" still showed for ~1 s | The reset runs only when the account changes |
| U3 | A swiped page stopped at its own width: 8 px of a profile (inset 8 px) and its shadow stayed at the right edge for ~340 ms | It moves past the screen by its shadow's reach |
| U4 | The return slide was cut off by a fixed 460 ms timer when the destination mounted late (~340 ms) | The class stays until the slide has run |
| U5 | Returning from a friend's profile to Messages, the profile slid back in before Messages replaced it: `returnFromProfile` re-renders the profile (owner's id) before the navigation lands, so "content changed" cannot mean "reused" | Only the page knows: `useSwipeBack({ stays })`, set by Settings (section open) and the profile (no captured return, so history goes back to a profile) |

**Checks on this laptop (at `9431a163`):** `test:mobile` 75/75; `test:account-state` 41/41;
`test:main-type` and `test:theme-contrast` OK; `brandAssets --check` and `bundleFonts --check`
pass; legal integrity passes, and all 306 source bindings match their blobs at each of the 7
commits; eslint: nothing new in the changed files (pre-existing only: `FeedSection.jsx` 4 unused
variables, `ProfileSection.jsx` 1 warning, `SettingsPage.jsx:767`).

**Not verified here:** the Requested and Accept states on a device (same button; labels no
longer than "Add friend"); gesture-navigation mode; the home-screen icon in person (Rora is not
on home pages 1–2; checked in the app drawer); anything on the iPhone.

**Observations, not changed:** a friend's profile background arrived ~6 s after the profile
opened (fetched as a blob); the swipe-to-reply direction change is shared code, so it applies on
the iPhone too.

### 6.11 Last Feed tweaks (2026-10-02)

Owner, scoped to the Joined Verse Feed: the comments overlay must always sit above the section
nav island; post pictures without rounded corners and at full width; no tap indicator on the
section nav's buttons. Built, installed (debug APK `0342f909…aa93`, app code `9311c73e`) and
verified on the A16. Receipt:
[`feed-tweaks-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/feed-tweaks-2026-10-02.json).

| Commit | Change | Device result |
| --- | --- | --- |
| `2d902fc6` | **Comments above the dock.** Cause measured: every phone section has `contain: layout paint` and a `view-transition-name` (the section cross-fade), and each makes the section the stacking context of the fixed comments sheet, so it was laid out inside the Feed (8 px in from each side) and painted under the dock (z 180). With only `contain` lifted the dock stayed on top; with both lifted the sheet was on top. The sheet now mounts at the shell root (`MobileOverlayLayer`, next to `renderInMobileOverlayRoot`, which `MobileBottomSheet` already uses); desktop renders it in place. **Back closes the comments** (found while verifying: Back left the Feed for the previous section with them open). **Pictures** run the card's full width, square, unframed. Binding re-recorded: `FeedSection.jsx` | Topmost at the dock's centre: the sheet (was the dock); sheet 0–384 px (was 8–376); a recording shows it above the dock while opening, open and closing (`ux-feed-comments-sheet-over-dock.png`). Back: comments close, Feed stays. Picture wrapper 337.2 px = the card's width inside its borders (was 317.2, inset 10), radius 0 (was 14) |
| `9311c73e` | **No tap flash on the dock.** It was Android's default tap highlight, a blue box over the tapped button for ~100 ms. The dock buttons set `-webkit-tap-highlight-color: transparent`; on phones they also no longer lift a pixel on the `:hover` a touch leaves behind | Recorded before: the box in two frames (`ux-dock-tap-before.png`); after: none (`ux-dock-tap-after.png`); computed highlight transparent |

**Checks:** `test:mobile` 75/75, `test:main-type` and `test:theme-contrast` OK, `brandAssets
--check` and legal integrity pass, all 306 bindings match at both commits, eslint nothing new.
Not run: the iPhone (both changes are shared code).

### 6.12 Profile fixes: Verse card header and the stream's height (2026-10-02)

Owner: on a profile's Verse post cards, the owner picture 35 % smaller and further into the
top-left corner with the username, and the `…` moved to match; and the container holding the
Verse posts extended so it "comes from the bottom of the screen like it did before". One CSS
commit, `8575ca8a`; installed (debug APK `b7ce0bad…474e`) and measured on the A16 on the owner's
second account's profile (36 posts). Receipt:
[`profile-fixes-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/profile-fixes-2026-10-02.json).
The brief for the iPhone session is
[`phase8b-imac-brief-profile-fixes-2026-10-02.md`](../mobile/phase8b-imac-brief-profile-fixes-2026-10-02.md).

| | Before | After |
| --- | --- | --- |
| Owner picture | 64 px at (12.7, 11.7) | **41.6 px** (−35 %) at (8.7, 8.7) |
| Username | x 86.7 | x 59.3 (same 18.4 px type) |
| `…` (manage) | 36 px, 13.7 px from the right | 36 px, **8.7 px** from the right |
| Row centre (picture, name, `…`) | y 43.7, centred in the 86 px header | y **29.5**, the row at the top; the header keeps its 86 px shade |
| Stream when pinned | 111–665 px (554 px), 84 px of empty page below it | **111–737 px (626 px)**, 11 px above the screen's bottom edge, the dock floating over its end |
| Last post at the stream's end | — | ends 13 px above the dock (684) |

How: the dock clearance moved from below the stream (the content panel's 84 px bottom padding,
now 12 px when the panel holds the stream) to inside it (the stream's bottom padding,
`dock + safe area + 6px`). `measureProfileStreamLayout` sizes the stream from what follows it, so
it grew to 626 px with no script change and the profile still cannot scroll past the pin (the
stream's top stays at 111 to the end). Found while verifying: a pinned-only rule cut the
stream's bottom padding to 8 px, so the last post ended at 728, 44 px under the dock; it is
removed. Empty tabs keep half the stream's height (313 px). The `…` is drawn only on one's own
posts; the owner's Android account has none, so its geometry was measured with a stand-in of the
same class (`ux-profile-verse-card-header-after.png`, the owner's second account).

**Checks:** `test:mobile` 75/75, `test:main-type` and `test:theme-contrast` OK, legal integrity
passes, 306 bindings match. Not run: the real `…` on a device, the iPhone (shared CSS).

### 6.13 Batch 9: client performance, owner UI requests, re-measure, D3/D4/push (2026-10-02)

Brief: the server's relay of 2026-10-02 (integrate `server/phase8b-client-perf`, apply the owner's
UI requests, build and test on the A16, return one iMac packet). App code **`b6a3fa75`**; installed
debug APK **`bd96c4aa…5186`** (laptop debug signer, release profile, 1.0.0 (2)), built from a tree
identical to `b6a3fa75`, data kept throughout. Receipt with full SHAs and every measurement:
[`batch9-2026-10-02.json`](mobile-phase-08b-android-device-testing-evidence/batch9-2026-10-02.json).
Packet for the iMac:
[`phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md`](../mobile/phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md).

**The WebView updated itself** to 153.0.8010.36 overnight and now draws the page edge to edge
(innerHeight 832 CSS px with safe areas 36/48; before, 748 with none). Device coordinates no
longer carry the 99 px status-bar offset; the tap helpers now read it and check Rora is in front
before every tap, after one tap reached the Home button and another opened Chrome. Before the
baseline the phone had dropped to LTE without connectivity; Wi-Fi was reconnected.

**Integration.** `server/phase8b-client-perf` was taken by fast-forward (`6d27f347` PERF-1,
`1fb742ab` PERF-2), then `main` `4c861f69` by a normal merge, `87d8f878`: conflict-free, 306
bindings match. `main` has since moved to `b0013b3e` (public media answered before the session,
the legal re-record of `server.js` and `mediaRouter.js`, docs): server-only, not merged, no app
effect. The iMac has pushed nothing since `512f88a7`, which this branch contains.

| Owner request | Commit | Where it applies | A16 result |
| --- | --- | --- | --- |
| Login: no "Log in / Explore Rora" switch in the app; use the room | `140cc588` | both apps; website unchanged | switch and showcase gone, form 278–510 of 832, no scroll (`ux9-login-before.png`, `ux9-login-after.png`) |
| The keyboard must not compress the screen or push it up | `aac6c5e8` | **Android only** (MainActivity, `nativeKeyboard.js`); the iPhone keeps its path | DM: page stays 832, keyboard covers 358, composer 405–474 just above it, header 36–100, dock hidden. Login: nothing moves; both fields above the keyboard; "Log in" sits behind it (`ux9-login-keyboard-after.png`) |
| No server-side toasts in the app; an in-code switch | `9468f64e` | both apps; website unchanged | 11 API calls answered 503 with raw server text: nothing on screen. Switch: `platform/serverNotices.js`, `SHOW_SERVER_NOTICES = false`. `axios.jsx` binding re-recorded |
| Profile Verse card "Preview" clipping | `33e386db` | phones (both apps, website at phone width) | row overflow 5 → 0 px; the button's right edge −4 → 11 px inside the card (`ux9-profile-verse-preview-after.png`) |
| A DM opens at the very bottom; a down button jumps back | `740db7db` | all | 0–1 px from the bottom from the first frame to 2.5 s; 40 px round button 26 px above the composer once more than a screen up; one tap 923 → 1 px in one frame |
| Sending: no loading panel; greyed until sent | `740db7db` | all | normal, slow (2.5 s latency), offline (delivered once on reconnect), refused (retry from the row), burst of 3 (in order): greyed then normal, composer free at once, no panel (`ux9-dm-grouping-after.png`, `ux9-dm-not-sent-after.png`) |
| No timestamp "Reply"; smaller vertical `…` at the top right | `740db7db` | phones | 0 timestamp Replies; trigger 24×24 at 0/2 px, vertical; Reply in the menu and on a swipe left |
| Discord-style grouping | `740db7db` | phones | 7-minute groups: 40 rows → 23 grouped; a tapped line shows its time |
| An open chat hides Rora's top bar; it returns with the list | `740db7db` | phones | top bar −93..0 in a chat, 0..93 in the list; a swipe back slides it in with the progress and the list does not jump |
| Found while verifying: read credited for one's own sends | `740db7db` | all | opening: 1 read; a send: 0 (was 2 per message, each ringing every seat's doorbell) |
| Profile Verses ↔ Saved too instant when swiping | `4ba826c0` | phones; the app's left edge stays back | the list leans with the finger (−74 px), the next tab slides in from +92 px in ~0.3 s; a short swipe settles back |
| Saved post: tall pictures / long posts clip the card | `5b74a6ac` | phones (≤720 px); desktop unchanged | stand-ins added to the profile response on the device (nothing saved): a 1080×2400 picture → card 54–766 of the visible 36–784, picture whole; a long text → card 80–740, text scrolls in its frame (`ux9-saved-card-*.png`) |
| No toasts in the app at all; errors shown in place | `b6a3fa75` | both apps; website keeps toasts | phase 1 (owner's choice): no toast container in the app; a failed list opened from the dock → a line under the top bar; an error from a message's menu → under that message; a refused DM → its reason on its row. `main.jsx` binding re-recorded |
| Group DM notifications; logo + "n messages" on the lock screen, the sender's picture and "{username} sent you m new messages" when unlocked; the iPhone app-icon badge | — | server + both apps | **not implemented**: needs the push dispatcher (one push per message today, fixed copy, no names or pictures by contract) and each app's notification display. Design and decisions: [`phase8b-notifications-grouping-and-badge-brief-2026-10-02.md`](../mobile/phase8b-notifications-grouping-and-badge-brief-2026-10-02.md) |

**Performance**, same scenarios as the 17:53–17:55Z baseline (the build installed before the
batch, app code `8575ca8a`). The server deployed edge caching for logged-in public images at
17:59–18:03Z, between the two runs: request counts show the client fixes, image latency shows
both.

| Scenario | Before | After |
| --- | --- | --- |
| Messages, a DM open, idle 60 s | 27 requests (0.45/s): thread 13, list 4, Look Into 4, calls 4 | **7 (0.12/s)**: thread 1, list 0, Look Into 0, calls 4 |
| Profile open: image GETs | 33 for 9 URLs, one URL 25 times, p50 2,018 ms | **8 for 8 URLs**, max 1 per URL, p50 325 ms (6 edge hits) |
| Profile background on screen | 6.9 s (reopen 5.0 s) | **4.9 s** (reopen 3.6 s) |

The background now waits on a serial chain, not on pictures: `pullUser` 0–1.0 s → username
resolve 1.1–2.1 s → profile 2.1–3.5 s → pictures 3.6–4.1 s (edge hits) → about 1 s of main-thread
work (long tasks of 358 and 258 ms) → 4.9 s. Media headers are `public, max-age=0, s-maxage=300`:
the edge keeps a picture 5 minutes, then revalidates it (1.2–1.3 s, as slow as a miss), and the
WebView never caches. One profile image answers 404 (`no-store`) on every open. A reopen within
60 s fetched 2 of 7 pictures (the 404 and one other). Look Into: p50 844 ms (4 samples, after the
16:39Z deploy). Realtime: after a 15 s drop the app polled every ~5 s, then reconnected and
caught up within 0.4 s of coming back; with the stream refused for 70 s it polled the thread every
~4.4 s and retried the stream with backoff, then went quiet when allowed back. **One incoming DM
rang 6 doorbells and caused 5 full thread reloads in about 1 s** (no coalescing), plus one more for
the read credit's own doorbell. Cancellation of an in-flight image could not be timed (edge hits
finish in 100–300 ms); the unit tests cover it, and the account-change purge.

**D3, D4 and push on this candidate** (A16 = mr.jj, iPhone = iamnaym0ri, desktop = mr.jj):

| Check | UTC | Result |
| --- | --- | --- |
| Registration | 17:57–17:58Z; again 19:41Z | `POST /login` 200, `/me` 200, `POST /push/installations` 201 setting the cookie names `rora_push_install` and `connect.sid` |
| Web sign-in and sign-out, then a DM | owner, 19:20–19:22Z | **delivered**: notification posted 19:22:59Z |
| D4 | 19:25:03Z open, 19:27:04Z new message | 1 read on open, 1 for the new message, no loop; the message on screen ~0.7 s after its doorbell |
| A16 signs out, then a DM | out 19:28:46–57Z; DM 19:30–19:40Z | **no notification** at 19:40:26Z; the iPhone kept working (owner) |
| Sign back in | 19:41:07–40Z | as Registration |
| Background delivery | 20:50:50Z | posted (with the app on the list in the foreground) |
| Cold tap (owner, from the shade, process killed, `stopped=false`) | 20:53:07Z | start screen ~4.4 s, then the conversation directly; no Profile or list frame; tap handed to the page 1.25 s after process start |

Coverage: different accounts on two phones and the website; it does not prove two installations
of the same account are isolated, and a missing notification is not proof of detachment by
itself. The server's row and delivery evidence for these times is requested
([`phase8b-relay-laptop-to-server-2026-10-02.md`](../mobile/phase8b-relay-laptop-to-server-2026-10-02.md)).
App links were not re-run: the debug signer cannot verify the release identity's links.

**Corrections to earlier findings** (from the server's continuation report):

- **@rora's picture was not missing** (6.10, §7). The object exists; @rora's Main profile was
  friends-only, so the gateway's refusal to non-friends was intentional, and the subaccount falls
  back to the Main image rather than referencing the object itself, as 6.10 inferred. The
  default-avatar fallback stays. The owner made @rora public at 17:58Z; its picture now loads on
  the A16 (gateway bytes, no default avatar).
- **The slow profile background** (6.10) was origin latency plus queuing behind repeated avatar
  loads; re-measured above.
- **DM-1 / event 1711** (6.6): server event 2026-10-01 19:03:01.588Z; FCM accepted it at
  19:03:04.059Z, about 2.47 s later; the phone posted it at about 19:03:03Z by its own clock. The
  inversion is clock skew and response order. FCM acceptance is not display proof; the phone's
  observation is.
- **D3 history** (6.4, 6.6): mr.jj's detachments at ≈19:26:29Z and ≈20:35:04Z were inferred by the
  server from revisions, logout logs and missing deliveries; later registrations cleared the row's
  detached fields, so they were not read from a retained record.
- **The default avatar's cache**: `/brand/default-avatar.png` keeps its URL with new bytes on the
  device branch, an integration concern for when it reaches `main`.

**Checks:** `test:mobile` 80/80, `test:account-state` 41/41, the backend push contract 17/17,
`test:main-type` and `test:theme-contrast` OK; `test:theme-dark-parity` reports the same 3 of 9
files on a clean `HEAD` from before the batch (its baseline is pinned before the theme work);
eslint clean on every changed source file (the whole-tree count is build output and untouched
files); 306 bindings match at every commit, re-recorded: `axios.jsx`, `main.jsx` (no legal text).

**Test traffic:** 8 messages marked `[8B test]` from mr.jj to iamnaym0ri reached the server (4 more
were blocked on the device and never sent); the owner's DMs for D3, D4 and the list check; two
sign-out/sign-in cycles on the A16. No saves, relationship or setting changes. The password was
read inside the sign-in process only and never printed or stored.

## 7. Open items

| Item | Status | Owner |
| --- | --- | --- |
| Phone connected and authorized | **done** (Galaxy A16, Android 16) | — |
| Push permission, registration, DM delivery and taps | **done on laptop debug builds** (6.6), and on the batch 9 candidate: background delivery and a cold tap from the shade straight to the conversation (6.13). Still to run: lock screen in person, permission denial and the Settings return, account switch | This laptop + owner |
| Signed build for the release-path re-check | build 3 (app code `8575ca8a`, upload-signed) was issued and is **not installed**: replacing the debug install needs an uninstall, which erases the app's local data (owner decision). Next: a **fresh signed build with a new version code** from the converged head, once the iMac has matched app code `b6a3fa75` and returned anything it changes; not build 3's hash | Owner, then server |
| Owner-present checks on the merged build (6.9, 6.10) | gesture-navigation mode (switch to swipe gestures, try edge swipes in a DM, Settings, a profile and Create, then switch back to buttons); a real DM from the iPhone with the app in the background, tapped from the shade (and the notification icon's look); **the new app icon on the home screen** (star at the Verse hub button's size, 6.10); the swipe-back and sheet feel in the hand | Owner + this laptop |
| @rora's picture (6.10) | **corrected (6.13)**: friends-only, not missing; the owner made it public at 17:58Z and it loads on the A16 | — |
| Profile background (6.13) | 4.9 s after the client fixes (was 6.9 s). What remains is the serial `pullUser` → resolve → profile chain (~3.5 s), the edge keeping public pictures only 5 minutes with no WebView caching, and ~1 s of rendering | Server / API |
| PERF-2 | **re-measured (6.13)**: 0.12 requests/s idle with a DM open (0.45 before; the earlier 3.4 was partly D4). Open: one incoming DM causes 6 doorbells and 5 full thread reloads (no coalescing) | Server (PERF-2 follow-up) |
| PERF-1, Look Into | **re-measured (6.13)**: one fetch per picture URL (25 → 1); Look Into p50 844 ms on mr.jj | — |
| Profile Verse comment images | **fixed on the server** (`f9f8e49f`, live) | — |
| Blocked-commenter filtering in comment previews | **fixed on the server** (`f9f8e49f`); the block scenarios are test-only so far | Server |
| Default avatar caching | `/brand/default-avatar.png` keeps its URL with new bytes on the device branch (79d99117): an integration concern when the device branches reach `main` | Integration |
| Owner decisions | **new (6.13):** the notification grouping, lock-screen and badge design ([brief](../mobile/phase8b-notifications-grouping-and-badge-brief-2026-10-02.md)); installing a signed build (uninstall). Earlier: the unfinished Verse Library instruction ("Then in the verse library section."); comment previews on web/tablet; the Messages list swipe direction; whether swipe-back from a profile or Verse preview should pop history instead of replacing it (6.9 observation); swipe-to-reply on phones is a swipe **left** so it never competes with swipe back (6.10; shared with the iPhone) | Owner |
| D3 | **live on the server** (`15d46422`, from `d193c920` with the cookie hardening); proven on the A16 (6.13): a web sign-out kept the phone, the phone's own sign-out stopped its notifications. Server to read the row and delivery evidence for the 6.13 times | Server |
| D4 on the website | **hotfixed and live** (`f3520821` = `483d8959`) | — |
| Notification grouping, lock-screen/unlocked presentation, iPhone badge (owner, 6.13) | not implemented; needs the push dispatcher and both apps. Design, track split and decisions in the [brief](../mobile/phase8b-notifications-grouping-and-badge-brief-2026-10-02.md) | Owner decisions, then server + both device sessions |
| No toasts in the app, phase 2 (6.13) | phase 1 shows every message in place or under the header; phase 2 gives each screen's messages dedicated inline places (forms, lists, cards), screen by screen | This laptop + iMac |
| Server follow-ups from 6.13 | coalesce doorbell-driven thread reloads; a longer edge lifetime and browser caching for versioned public media; the profile's serial `pullUser` → resolve → profile chain; 24 per-post `interactions` requests per profile; one image URL that 404s (`no-store`) on every open; push re-registration on every reconnect | Server |
| iPhone parity for this branch | **current packet:** [`phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md`](../mobile/phase8b-update-packet-laptop-to-imac-2026-10-02-batch9.md) (6.13, app code `b6a3fa75`): it deduplicates the earlier lists ([`…-2026-10-02.md`](../mobile/phase8b-update-packet-laptop-to-imac-2026-10-02.md), [`…addendum`](../mobile/phase8b-brief-addendum-2026-10-02.md), [`…profile-fixes`](../mobile/phase8b-imac-brief-profile-fixes-2026-10-02.md), [`…-2026-10-01.md`](../mobile/phase8b-update-packet-laptop-to-imac-2026-10-01.md)) into one check list. The standing sync rule applies. The iOS launch screen still shows the old `favi1` star until matched with `splash_mark.png` | iMac, via owner |
| C2 (4 attachments refused), C4 (tap after Log out) | to reproduce on the phone | This laptop |
| Rest of the checklist | uploads, camera and pickers, a sensitive post (narrowest audience, deleted at once), protected media, share and export, drafts and retries, offline and reconnect, calls, accessibility, performance (5 cold / 10 warm), signed-out link → login | This laptop + owner |
| Tutorial contract's stale font assertion (6.8) | fails on `main` too; recommend checking the bundled stylesheet instead | Integration |
| Commit identity / first push | **owner approved** `iamnaym0ri <rora.socials77@gmail.com>` and the push of this branch (never `main`) | — |
| Shared-UI changes D1/O1 | device-confirmed on Android; the iPhone uses the same phone settings layout, so the iMac should re-check Settings → Notifications | iMac, via owner |
| Optional SSH key for later server-built APK transfers (adds a line to the server's `authorized_keys`) | offered, not done | Owner decision |
| Committed `.gitattributes` for Windows checkouts (§2.1); `distributionSha256Sum` pin for the Gradle wrapper | recommended, not changed here | Server/integration |
| Other `backend-logic/tests` files with Windows-incompatible dynamic imports (§2.2) | listed, not on the build path | Server/integration |
| Play device verification → Play App Signing → app-signing fingerprint into `assetlinks.json` | owner reports age confirmation done; device verification not confirmed here | Owner, then server |
| Upload-key encrypted backup; child-safety owner; APNs/iOS | unchanged, separately owned | Owner / iMac / server |

Not claimed: device behaviour beyond what §6 records with evidence, iOS anything, Play or
store readiness.
