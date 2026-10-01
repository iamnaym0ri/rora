# Phase 8B: Android device testing on the owner's Windows laptop

September 30, 2026 (America/Chicago). Executed by a fresh Claude Code session on the
owner's **physical Windows laptop** (`JOSH-LAPTOP`, console session, not Remote-SSH),
under the owner's brief (`docs/parking.md`, kept uncommitted) and
`docs/mobile/phase8b-android-laptop-handoff.md`.

**Status: build 2 verified and ready to install; waiting for the phone. Nothing below is
a device result unless a section says so with evidence.** Machine-readable receipt:
[`preparation-receipt.json`](mobile-phase-08b-android-device-testing-evidence/preparation-receipt.json).

| Revision | Value | Meaning |
| --- | --- | --- |
| Checkout base | `637f7fe20d5f527765583dc18201f5a00e4db374` | `origin/main` on 2026-10-01 ~02:20Z. The branch started on `8c659138` and was **rebased** (nothing had been pushed): `cfa38c70`→`d758e819`, `f704f2ce`→`9417609e`, `33d0e9df`→`edb0f977` |
| Device branch | `android/phase8b-device-testing` | This work. No upstream to `main`; never pushed to `main` |
| Deployed backend | `72f6ba7a3a57f3ddbda33f2877341f0608dbf938` | `https://api.rorasocial.com/health` → `deployedSha`, read 2026-10-01 02:30Z (`main`'s two later commits are docs) |
| **Installed-build source (build 2)** | `86bc71b7309031c06ee778c586f02be5bf946fe0` | Code inside the build-2 upload-signed APK; includes the iMac's app-host link fix `c1cea129`. `git log 86bc71b7..origin/main` touches no app path |
| Build 1 source (superseded) | `6e32766e1cc465b915c5322ad2c5672ccc590afb` | The first package, verified in §3–4.1 and never installed |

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
| C3 | **A DM notification tapped while Messages is already open may not switch thread.** `threadId` is read from the URL only in a mount-time effect (`MessagesSection.jsx:925-936`). Tap navigation uses `replace` onto the same mounted route. | as cited | Tap while Messages shows another thread or the list |
| C4 | **A tap made after an explicit Log out does not survive signing back in.** Logout detaches on the server; re-attaching bumps the revision, which changes the tap tag (`pushTap.js:44,74-76`; `pushArch/pushIdentity.js`). This fails closed, so it may be intended. To record, not to "fix". | as cited | Tap while signed out after Log out, then sign in |

Also noted for the test steps: the **Phone Notifications** switch only edits the settings
draft, so the server queues nothing until **"Save changes"** is tapped
(`SettingsPage.jsx:664-671`, `pushDispatchService.js:79-81`). A DM read by the recipient
on any client is suppressed (`message_read`), so the thread must stay closed during
delivery tests.

## 6. Device session

_Not started — the phone has not been connected. Plan:
`%USERPROFILE%\Downloads\roraDev\2026-09-30-phase8b-android-device-testing\DEVICE-SESSION-1-PLAN.md`._

## 7. Open items

| Item | Status | Owner |
| --- | --- | --- |
| Connect the phone (USB debugging, RSA prompt `3D:17:…:0D:4D`) | **next** | Owner (physical) |
| Device journeys §6 and the full matrix | not started | This laptop + owner |
| C1–C4 candidates | reproduce on the phone first, then fix if confirmed | This laptop |
| Commit identity for this branch (`iamnaym0ri <rora.socials77@gmail.com>`, set locally per the handoff's Vercel rule) and the first push | awaiting the owner's word before the first push, because force-push is off-limits afterwards | Owner |
| Optional SSH key for later server-built APK transfers (adds a line to the server's `authorized_keys`) | offered, not done | Owner decision |
| Committed `.gitattributes` for Windows checkouts (§2.1); `distributionSha256Sum` pin for the Gradle wrapper | recommended, not changed here | Server/integration |
| Other `backend-logic/tests` files with Windows-incompatible dynamic imports (§2.2) | listed, not on the build path | Server/integration |
| Play device verification → Play App Signing → app-signing fingerprint into `assetlinks.json` | owner reports age confirmation done; device verification not confirmed here | Owner, then server |
| Upload-key encrypted backup; child-safety owner; APNs/iOS | unchanged, separately owned | Owner / iMac / server |

Not claimed: any device behaviour, iOS anything, Play or store readiness.
