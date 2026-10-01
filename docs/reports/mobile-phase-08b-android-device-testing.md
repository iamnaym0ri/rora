# Phase 8B: Android device testing on the owner's Windows laptop

September 30, 2026 (America/Chicago). Executed by a fresh Claude Code session on the
owner's **physical Windows laptop** (`JOSH-LAPTOP`, console session, not Remote-SSH),
under the owner's brief (`docs/parking.md`, kept uncommitted) and
`docs/mobile/phase8b-android-laptop-handoff.md`.

**Status: preparation in progress — no phone connected yet. Nothing below is a
device result unless a section says so with evidence.**

| Revision | Value | Meaning |
| --- | --- | --- |
| Checkout base | `8c659138ae623e658206b0642551c09e2bd49300` | `origin/main` when this work started (re-fetched; no newer commits, no iMac branch) |
| Device branch | `android/phase8b-device-testing` | This work. No upstream to `main`; never pushed to `main` |
| Deployed backend | `8c659138ae623e658206b0642551c09e2bd49300` | `https://api.rorasocial.com/health` → `deployedSha`, read 2026-10-01 ~00:45Z |
| Release APK source | `6e32766e1cc465b915c5322ad2c5672ccc590afb` | Code inside the transferred upload-signed APK (per server manifest; verified below) |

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

## 3. Transfer package

_Pending: awaiting the owner's SSH authentication (the server accepts a password only;
this laptop holds no key for it). The connection uses the `rora-remote` alias, whose
host key (`[100.70.158.44]:4367`) is already in `known_hosts`._

## 4. Builds for the phone

_Pending the package (the release channel refuses to build without `google-services.json`)._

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
| C1 | **Links on the official app host are captured and dropped.** The manifest auto-verifies `https://app.rorasocial.com` (all paths), but `parseInternalDestination` accepts only an exact `siteOrigin` match (`https://rorasocial.com`), and the bundle contains no `app.rorasocial.com` at all. The OS opens Rora, then `receiveUrl` silently ignores the URL. The 8A record names `app.rorasocial.com` as "the app's link domain", and both hosts serve the web app on these paths, so this is not by design. | `src/platform/urlPolicy.js:18-25`, `linkDelivery.js:4-9`, `NativePlatformBridge.jsx:47-50,139-140`; `vite.mobile.config.mjs` defines no link host | VIEW intent and a tapped link for the same path on both hosts, cold and warm |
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

_To be completed._
