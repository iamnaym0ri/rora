# Phase 8B: Android laptop handoff

For a **fresh Claude Code session on the owner's physical Windows laptop** that has the Android phone attached by USB. It has no earlier chat history. Read `AGENTS.md`, then this file, then follow its references. Gather context before editing, and keep going through routine problems on your own: reproduce, fix, re-check.

Written September 30, 2026 (America/Chicago) by the remote-server session.

---

## Launch instruction (paste into the new session)

> Read `AGENTS.md` and `docs/mobile/phase8b-android-laptop-handoff.md` completely. Inspect this laptop: OS, whether WSL exists, installed Node/Java/Android SDK/adb, and the Git state. Prepare only the missing tooling (section 5). Import and verify the transfer package (section 9). Confirm `adb devices` lists the authorized phone. Then run the first controlled device tests (section 6) and continue through the matrix, fixing and re-testing defects. Work on your own device branch, never `main`. Ask the owner only for physical phone interaction, logins, or a genuine decision.

---

## 1. What Rora is doing and what already exists

Rora is a React web app shipped as **Capacitor** iOS and Android clients: a bundled web client, native plugins, and the production backend at `https://api.rorasocial.com`. Server-side production integration is **done and live**. What remains is **physical-device testing, fixing and re-testing**.

Reuse these owners; don't add parallel ones.

| System | Source | Notes |
| --- | --- | --- |
| Native lifecycle, deep links, notification taps | `rora-frontend/src/platform/NativePlatformBridge.jsx` | The **only** owner of app-state, link and `pushNotificationActionPerformed` handling. The tap journal is persisted (`pushTap.js`). |
| Session isolation | `sessionBoundary.js`, `NativeAccountScope.jsx` | Every async step captures the session boundary and re-checks it after each await. An account switch must never leak drafts, media or push attachments across accounts. |
| Push registration | `pushController.js`, `pushReconciler.js`; UI `src/main/settings/components/SettingsPush.jsx` | Permission is asked **only** from the Settings control. Creates channel `rora_notifications`, registers, then `POST /rora/main/push/installations`. `syncPush` renews on foreground. The old `pushProof.js` / `VITE_MOBILE_PUSH_PROOF` trial path stays **off**. |
| Reliability and recovery | `lifecycleRecovery.js`, `reliableActions.js`, `recoveryStore.js`, `useDurableDraft.js` | Durable drafts and reliable sends; see `docs/mobile/phase6-reliability-contract.md` and `phase6-surface-matrix.md`. |
| Links and URL policy | `linkDelivery.js`, `urlPolicy.js`; manifest intent filters | App links for `app.rorasocial.com` and the website's app paths (`/app`, `/s/`, `/p/`, `/verse/`, `/join/`, `/profile/`, `/main/`, `/showcase/`). |
| Media, files, calls | `nativeMedia.js`, `attachmentTransfer.js`, `devicePicker.js`, `callLifetime.js`, `backStack.js`, `mobileOAuth.js` | Protected video uses Range requests; exports go through a deliberate share/save step. |
| Push server | `backend-logic/pushArch/` (`pushRegistrationService.js`, `pushDispatchService.js`, `pushEligibility.js`, `dmNotificationProducer.js`, `providers/`), `backend-logic/scripts/runPushDispatcher.mjs` | FCM HTTP v1 via a service account; the resident `push dispatcher` Railway service. Contracts: `docs/mobile/phase5-push-contract.md`, `phase5-push-configuration.md`, `phase6-push-closure.md`. |
| Moderation | `backend-logic/moderationArch/moderation/publicationGate.js`, `embed-worker/rora_embed_worker.py` | Image posts are held, screened privately and auto-released (proven live 2026-09-30, about 2 minutes); older uploads go to human review. |

Device test plan and evidence fields: **`docs/mobile/device-evidence.md`**. Open items: `docs/mobile/deferred-evidence.md` (top table). Latest reports: `docs/reports/mobile-phase-08b-android-firebase-setup.md` and `docs/reports/phase8a-technical-rollout-and-imac-handoff.md`.

## 2. Machines, ownership and boundaries

| Machine | Owns | Must not |
| --- | --- | --- |
| **Remote Rora server** (`rora-server.tail3e8e6b.ts.net`, WSL user `iamnaym0ri`; the owner reaches it over SSH on port 4367) | Production backend and deploys (Railway/Vercel), database access, FCM/APNs/Vision secrets, **the Android upload signing key**, signed release builds, association files, integration into `main` | Claim anything about the laptop's USB phone |
| **This laptop** | The Android phone over USB, the local adb server, local debug builds, Android/shared-frontend **fixes on a device branch**, on-device evidence | Hold production secrets, push to `main`, deploy, or change production data outside the controlled test accounts |
| **Borrowed iMac** | iOS: Xcode project, Apple team signing, Push capability, Associated Domains, the APNs key | Its native iOS files are edited only there |

**Shared-file boundaries:**
- `rora-frontend/src/**` and backend code are shared by web, Android and iOS, so a fix there affects all three.
- Android-only files: `rora-frontend/android/**` and `rora-frontend/scripts/mobile/*` (Android parts).
- iOS-only files: `rora-frontend/ios/**`.
- The laptop and the iMac coordinate through **branches on GitHub plus sanitized report files**, relayed by the owner. The remote server integrates into `main`.

## 3. Source anchors

| Anchor | Value | Meaning |
| --- | --- | --- |
| Android app build source | `86bc71b7309031c06ee778c586f02be5bf946fe0` | The code inside the transferred **build 2** release APK/AAB (2026-10-01). It includes the iMac's app-host link fix `c1cea129`; the earlier build 1 from `6e32766e` predates it. |
| Later commits | Check `git log 86bc71b7..origin/main -- rora-frontend/src rora-frontend/android shared` | Anything listed there is not in the transferred APK. |
| Deployed backend | The server session's closing receipt names the exact `deployedSha` (check `https://api.rorasocial.com/health` → `deployedSha`) | Deployed ≠ build source ≠ docs tip. Always compare. |
| Your starting point | `origin/main` at clone time | Branch from it. |

## 4. What is proven, and what is not

**Proven in production (server side):**
- Native CORS for `https://localhost` (Android WebView) and `capacitor://localhost` (iOS).
- Scheduler jobs; private-media screening with automated pass and release; human approve/remove.
- Late automated results can no longer override a human approval.
- Minor (16–17) and private-access restrictions; audit rows for moderation and child-safety actions.
- A DM creates its notification job and the recipient's inbox event.

**Configuration or provider evidence only, not phone delivery:**
- Firebase client identity, packaged in the APK:
  - Project `project-4a46ffd6-fff3-469e-8c0`, sender `683861559332`.
  - App `1:683861559332:android:22e6f7937762de976b70b1`.
  - Package `com.rorasocial.app`.
- FCM sender `rora-push-sender@project-4a46ffd6-fff3-469e-8c0.iam.gserviceaccount.com`:
  - An OAuth token was minted.
  - A `validate_only` send to a **deliberately fake token** returned 400 "not a valid FCM registration token".
  - That proves the credential, the API and the permission. It is **not** real-token acceptance or delivery.
- `RORA_PUSH_ENABLED=true` on the API and dispatcher, which report `providers {android: true, ios: true}` (APNs sandbox configured 2026-10-01), with `RORA_PUSH_ENVIRONMENT` unset (so `development`).
- `assetlinks.json` is published on `rorasocial.com` and `app.rorasocial.com` with the **upload** certificate; Google's `assetlinks:check` returned `linked: true`.

**Not yet executed on any phone:** everything in section 6. Record provider acceptance, visible notification and correct tap destination as **separate** results. Don't mark anything passed without device evidence.

## 5. Laptop prerequisites

Check what's installed first; don't assume paths from the server. The laptop's user and paths are its own.

- **Git + GitHub access.** Clone `https://github.com/iamnaym0ri/rora` (HTTPS with the owner's GitHub login, or SSH with a key registered on the `iamnaym0ri` account). Commit with an identity verified on that GitHub account: Vercel blocks deployments whose head commit author it can't match.
- **Claude Code:** install and log in per the official setup docs (https://docs.claude.com/en/docs/claude-code/setup).
- **Node:** `.nvmrc` says **24.11.1** (the server builds with 24.14.1; `backend-logic` declares 22.x for its own runtime). Install Node 24 LTS. Then `npm ci`, `npm --prefix backend-logic ci`, `npm --prefix rora-frontend ci`.
- **Android tooling:** JDK **21**, Android SDK platform **36** and build-tools **36.0.0**, platform-tools. The Gradle wrapper (8.14.3) downloads itself. The simplest source is **Android Studio**: its bundled JBR 21 goes in `JAVA_HOME` and its SDK in `ANDROID_HOME`.
- **adb: exactly one server, on Windows**, because the phone is attached to Windows.
  - Use Windows platform-tools `adb.exe`.
  - If you work inside WSL, call the Windows `adb.exe` (e.g. `/mnt/c/Users/<you>/AppData/Local/Android/Sdk/platform-tools/adb.exe`) and don't start a Linux adb server.
  - `usbipd` is only needed if you insist on a Linux adb.
- **USB driver:** Pixel phones need Google's USB driver on Windows. Samsung and most other brands need their OEM driver only if `adb devices` shows nothing or `unauthorized` never resolves. Install it only then.
- **Phone:**
  - Record model, Android version, security patch and Android System WebView/Chrome versions (`adb shell getprop ro.product.model`, `ro.build.version.release`, `adb shell dumpsys package com.google.android.webview | findstr versionName`).
  - Turn on Developer options and USB debugging, and accept the computer's RSA prompt on the phone.
  - Don't change Google account age settings to get past Play checks; that is the owner's account task.

## 6. First tests, in order

1. `adb devices` shows the phone as `device`, not `unauthorized`.
2. Verify the package APK before installing: SHA-256 `0fa6459a6c28c1ae16f50425ca404a3732e86c992e822a1f7b116c48478a8131`, package `com.rorasocial.app` 1.0.0 (build **2**). Signer: `CN=Rora Social Upload Key` / SHA-256 `4B:7C:F5:6F:16:6D:D5:DD:68:50:21:73:FD:F0:5C:06:C3:B9:A9:8C:6B:5F:EB:42:00:D3:1F:10:D7:C8:4C:A6` (use `apksigner verify --print-certs`).
3. `adb install -r rora-1.0.0-b2-release-uploadsigned.apk`. Launch; the owner logs in as **`mr.test`**.
4. Open Settings → Notifications and use the **explicit control** to enable. Record the permission prompt, allow/deny, and returning from system settings.
5. **Fresh installation binding:** the app registers; settings should list this device. Server evidence comes from the remote session (see the pairing rule below).
6. **Controlled DM:** the owner, logged in as **`test`** on another client (web is fine), sends `mr.test` a harmless DM through the product. Record each stage separately:
   1. The job and inbox event exist (server).
   2. An outbox/delivery row exists and FCM **accepted** the real token (server: delivery state and provider result class).
   3. The notification **appears** on the phone.
   4. Tapping it opens **that thread**, while logged in as the right account.
7. Repeat the delivery in the foreground, in the background, after swipe-away and from cold start. Then notification replay, and an account switch between the two test accounts (the other account must never see the first account's notifications). **Force-stop is a separate case:** Android withholds FCM from a force-stopped app until the user opens it again. That's an OS rule; record it, don't "fix" it.
8. Then the rest of the matrix, per `docs/mobile/device-evidence.md`:
   - App links opened from outside Rora (`https://app.rorasocial.com/...` and `https://rorasocial.com/s/...`). Unauthorized destinations must not reveal anything.
   - Runtime permissions; camera and photo/file pickers; uploads and cancellation.
   - Sensitive-content posting (with the visible Create control); protected video seeking; share and export.
   - Keyboard, safe areas and accessibility; drafts and ambiguous retries; offline/reconnect; calls.
   - Wi-Fi/cellular switching only with an active SIM.

**Pairing with server evidence.** This laptop has no production access. For each server-side check, write the account, the action and the UTC time into your branch's evidence notes and ask the owner to relay it to the remote session. That session returns sanitized facts only: row states, timestamps, provider result class. **Never** tokens, other members' data or message bodies.

## 7. Test accounts

No passwords are stored anywhere in the repo or package. The owner signs in on the phone; if a password is unknown, use the product's normal password-reset flow with the owner.

| Account | ID | Purpose |
| --- | --- | --- |
| `mr.test` | 50 | Adult, the primary phone account. Friends with `test` (DMs allowed). Has accepted current legal documents; adult birthday declared. |
| `test` | 64 | Adult, the DM sender/recipient pair for `mr.test`. |
| `testing` | 78 | **Declared 16–17** on purpose, to check that mature content is withheld. Don't change its age or use any bypass. |

Only these accounts receive test content or notifications. **Never** message or notify ordinary members. Keep test content harmless and remove test posts afterwards through the normal delete.

## 8. Working rules

- Create a device branch from `origin/main` (e.g. `android/device-testing-<date>`) and push it. **Never push to `main`**: it auto-deploys the backend and website. The remote session integrates and deploys.
- Run focused checks that fit each change: `npm --prefix rora-frontend run test:mobile` (**70/70 on 2026-09-30**) and, for push server code, `npm --prefix backend-logic run test:push` (85/85). Then build, install and re-test the journey on the phone. Finish fixes; don't hand routine bugs back.
- Keep the existing owners from section 1. No second Firebase SDK, token listener, notification service or tap router, and no unrequested large refactors.
- Some files are hash-bound in `shared/legal/release.json`. If you edit one, the frontend build stops with `source_mismatch:<file>`. Mention it in your handback, and the remote session re-records the binding.
- Shared frontend edits affect iOS: note them in your handback so the iMac can re-test.
- Report sanitization: no tokens, keys, passwords, `.env` values, member content, or private portal URLs.

## 9. Transfer package, builds and handback

**Retrieve** the package on the laptop, in PowerShell:

```powershell
New-Item -ItemType Directory -Force "$env:USERPROFILE\Downloads\roraDev" | Out-Null
scp -P 4367 iamnaym0ri@rora-server.tail3e8e6b.ts.net:rora-transfer/phase8b-android-2026-10-01.zip "$env:USERPROFILE\Downloads\roraDev\"
```

If MagicDNS doesn't resolve, use the server's Tailscale IP `100.70.158.44`. The zip holds `MANIFEST.json`, `SHA256SUMS.txt`, `README.txt`, the release APK, the AAB (Play only) and the Firebase **client** `google-services.json`. Verify each file with `Get-FileHash -Algorithm SHA256` against `SHA256SUMS.txt`.

**Cloning brings source only.** Ignored files don't come with it: `google-services.json`, APKs/AABs and signing material.

**Local debug build** (debug-signed with the laptop's own debug key):
1. Copy `google-services.json` to `rora-frontend\android\app\google-services.json` and check SHA-256 `7be0d743d16366f7bada5fae3025376cbf9fee5e55381c341471e83067edefba`.
2. Set the public profile in PowerShell (only public values):

   ```powershell
   $env:RORA_RELEASE_CHANNEL="release"; $env:RORA_APP_ID="com.rorasocial.app"; $env:RORA_APP_NAME="Rora"
   $env:RORA_APP_VERSION="1.0.0"; $env:RORA_APP_BUILD="1"; $env:RORA_LINK_HOST="app.rorasocial.com"
   $env:VITE_BACKEND_URL="https://api.rorasocial.com"; $env:VITE_MOBILE_SITE_ORIGIN="https://app.rorasocial.com"
   ```
3. Build from `rora-frontend`: `npm run build:mobile`, `npx cap sync android`, then `cd android; .\gradlew.bat assembleDebug`. On native Windows use `gradlew.bat`: the `mobile:android` npm script's `./gradlew` only works in a Unix shell. `build.mjs` was made Windows-safe on 2026-09-30 but **not yet run on native Windows**; confirm it first.
4. Output: `android\app\build\outputs\apk\debug\app-debug.apk`. Check that `aapt2 dump resources` shows `google_app_id` = the app ID above. Push works on debug builds, because FCM doesn't check the signing certificate by default.
5. If registration fails **only** on your debug build with an "Android client application blocked" error, the Firebase API key has Android-app restrictions. Ask the owner to add your debug certificate's SHA-1 in Google Cloud → Credentials. Don't turn restrictions off.

**Don't run the whole production backend locally.** The app talks to the deployed HTTPS API; no server secrets are needed.

**Installing, and what gets wiped:**
- An AAB can't be installed.
- APKs with the same package but different certificates can't update each other. Switching between the upload-signed release APK and your own debug APK means `adb uninstall com.rorasocial.app` first, which **erases local app data** (drafts, the recovery journal, the login). Finish any draft/recovery evidence before switching, and say so in your notes.
- App links only auto-verify on the **upload-signed** release APK; debug builds won't open links automatically. Keep link and final-behaviour checks on the release path.

**Signed release builds stay on the remote server** (it holds the upload key). Each one gets a higher build number; build 2 is the current one. To get one: push your branch, then ask the owner to relay "build a signed release from `<branch>@<sha>`". The server runs `node scripts/mobile/release.mjs --android-bundle --android-apk` with signing required, verifies the result, and puts it in `~/rora-transfer/` for `scp` as above. If the owner ever chooses to sign on the laptop, that needs a deliberate, separate key transfer and backup, never this package.

**Play:**
- The owner is resolving a Google age-confirmation error during Play device verification. That's their account task; don't touch age records.
- Play-installed builds are signed with Google's **app-signing** certificate, not the upload key. Once Play Console shows it (App integrity), the remote session adds it to `assetlinks.json`. Link checks on Play installs need that certificate.

**Handback:**
- Push your device branch.
- Write `docs/reports/mobile-phase-08b-android-device-testing.md` on the branch. For each journey include: device/OS/WebView, build SHA and APK hash, steps, result, evidence, fixes and re-test.
- Save the owner copy to `%USERPROFILE%\Downloads\roraDev\` **on the laptop**. That's a different folder from the server's.
- The owner relays the branch name to the remote session for review, integration and deployment.

---

## 10. Status the laptop doesn't need to act on (tracked by the remote server)

- **APNs / iOS push (remote server + iMac):**
  - **Configured 2026-10-01**: APNs sandbox, team `9W8CN9V8NR`, key `UBY895JY5H`, topic `com.rorasocial.app`, held as `RORA_PUSH_APNS_CONFIG_JSON`. Receipt: `docs/mobile/phase8b-apns-server-handoff.md` §6. The iPhone tests run in parallel with yours; keep test content between the controlled accounts so the two devices don't trip over each other's fixtures.
  - **`RORA_PUSH_ENVIRONMENT` is one server-wide value.** It's stamped on every new registration, and dispatch permanently suppresses rows stamped differently. APNs sends `development` rows to the sandbox host and `production` rows to the production host.
  - So Xcode-installed iOS builds (development entitlement) need `development`, and TestFlight/App Store builds need `production`; one server can't serve both at once. Android is indifferent, but switching the value strands existing registrations until each app re-registers on its next foreground sync.
  - Keep `development` for current device testing.
- **Apple association:** live on both hosts (`9W8CN9V8NR.com.rorasocial.app`); Android fingerprints unchanged.
- **Apple token-storage migration** (`TRACK_B_2026-09-22_apple_revocation_token.sql`): unapplied. It needs its own shared-auth review and approval; it isn't part of push setup.
- **Owner tasks:**
  - Encrypted backup of the upload key (on the server).
  - Play device/age verification, then Play App Signing and the app-signing fingerprint.
  - A named child-safety owner.
