# Phase 8B: Android Firebase, signing and device preparation

September 30, 2026 (America/Chicago). Executed on the Windows laptop's WSL environment under the owner's briefs `docs/parking.md` (Android Firebase, signing and device preparation) and `docs/parking2.md` (Firebase project consolidation).

**Verdict: Android is ready to install and test.**
- Firebase is connected in Rora's existing Google Cloud project.
- The backend sends through FCM with a dedicated, narrowly scoped sender.
- Production push is enabled for Android only; iOS stays refused until APNs exists.
- The app is upload-signed, and its Android app links are published and confirmed by Google's verifier.

Nothing has been installed on a phone yet (it hasn't arrived). **Provider acceptance of a real token, a visible notification and tap routing are unproven** until then.

---

## 1. What was verified first, and what was reused

- **Repository:** `main` was `74719ccd`, with no iMac pushes since the 8A report. Work ran in an isolated worktree, `rora-p8b-android`, on branch `android/phase-8b-firebase`. The owner's dirty checkout was left alone apart from swapping the ignored Firebase file inside it.
- **Reused as-is** (no second Firebase SDK, listener, notification service or tap router was added):
  - The Capacitor push plugin (`@capacitor/push-notifications` 8.1.2) and Google Services Gradle plugin 4.4.4.
  - The existing manifest notification metadata: channel `rora_notifications`, small icon `ic_stat_rora`, accent colour, `POST_NOTIFICATIONS`.
  - The client push controller/reconciler. Permission is asked only from the Settings control, with session-boundary checks throughout.
  - `NativePlatformBridge` as the only tap owner.
  - The backend FCM HTTP v1 adapter.
  - The release runner (`release.mjs`), the artifact verifier and the Phase 7.5 packaged checks.
  - The trial push-proof path stays disabled.
- **Toolchain reused:** Temurin JDK 21.0.12.1, Android SDK platform 36 and build-tools 36.0.0 (`~/.cache/rora-b2-toolchain/`), Gradle wrapper 8.14.3, Node 24.14.1.
- **Firebase project consolidation.** The first download named a stand-alone project, `rora-4d56e`. It was never placed in a build tree, **nothing referenced it** (repo, local configuration and every Railway service were searched), and it has been deleted locally. The owner reports the project itself is gone; that is **not independently verified**.

## 2. Firebase client identity and backend status

| Item | Value |
| --- | --- |
| Project ID | `project-4a46ffd6-fff3-469e-8c0` ("Rora", the same project as Vision) |
| Project number / FCM sender | `683861559332` |
| Android app ID | `1:683861559332:android:22e6f7937762de976b70b1` |
| Package | `com.rorasocial.app` |
| `google-services.json` SHA-256 | `7be0d743d16366f7bada5fae3025376cbf9fee5e55381c341471e83067edefba` (1 OAuth client, 1 API key, no private key) |
| Where it lives | Gitignored by repo policy. The builder keeps the canonical copy at `~/.config/rora-android/google-services.json` (mode 600) and copies it to `rora-frontend/android/app/google-services.json` before a build. |

**Packaged output checked:** `google_app_id`, `gcm_defaultSenderId`, `project_id` and the storage bucket in the APK name the new project. **No old-project value appears** in the APK or AAB, there are **no Analytics/Measurement classes**, and there is no advertising-ID permission.

**Backend sender (from source, `pushArch/providers/providerConfig.js`, `fcmAdapter.js`):**
- **How it sends:** FCM HTTP v1 (`messages:send`), using a signed service-account JWT exchanged for an OAuth token with scope `firebase.messaging`. No legacy server key is involved.
- **Variables:**
  - `RORA_PUSH_ENABLED`, the master switch for registration and dispatch.
  - `RORA_PUSH_ANDROID_PACKAGE`.
  - The service-account JSON, as `RORA_PUSH_FCM_SERVICE_ACCOUNT_FILE` or, new, `RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON`.
  - `RORA_PUSH_ENVIRONMENT` (unset means `development`).
- **Which services need it:** the **API** (`rora`), because device registration is refused unless the provider is ready, and the **`push dispatcher`**. The embed worker doesn't send push and has no credential.
- **Sender identity:** `rora-push-sender@project-4a46ffd6-fff3-469e-8c0.iam.gserviceaccount.com`, created by the owner with **only** *Firebase Cloud Messaging API Admin*. Key ID prefix `833042ce`.
- **Provider check without a device:** the OAuth token minted (200). A `validate_only` send to a deliberately fake token returned **400 INVALID_ARGUMENT "not a valid FCM registration token"**. That proves the FCM API is enabled and the account may send. Nothing was delivered.
- **Storage:** the key is held inline on the `rora` service as `RORA_PUSH_FCM_SERVICE_ACCOUNT_JSON`, and the dispatcher references it. Equality was verified by comparison, never printed. The local copy was deleted afterwards; a new key can always be created in the console.
- **Deployed:** code `6e32766e` on the API, dispatcher and cron jobs; the worker was correctly skipped by its watch path.
- **Variables set 19:09Z:**
  - API: credential, `RORA_PUSH_ANDROID_PACKAGE=com.rorasocial.app` and `RORA_PUSH_ENABLED=true` (previously unset).
  - Dispatcher: the two references and `RORA_PUSH_ENABLED=true` (previously `false`).
  - `RORA_PUSH_ENVIRONMENT` was left unset on both (`development`), and APNs is untouched.
  - Each service redeployed once, and both succeeded.
- **Resulting state:**
  - The dispatcher logs `enabled: true, providers { android: true, ios: false }`.
  - The API's `/push/state` for `mr.test` returns `available { android: true, ios: false }`, with the account preference still off and no devices.
  - Before enabling, the queue held 0 installations, 0 deliveries, no open DM jobs and no recent inbox events, so nothing old could be sent to anyone.

## 3. Signing identities and app links

| Certificate | Use | SHA-256 | SHA-1 |
| --- | --- | --- | --- |
| **Upload key** `CN=Rora Social Upload Key, O=Rora Social, C=US` (RSA 4096, PKCS12, valid to 2054; generated here because none existed anywhere) | Signs the release APK/AAB; Play will accept uploads with it | `4B:7C:F5:6F:16:6D:D5:DD:68:50:21:73:FD:F0:5C:06:C3:B9:A9:8C:6B:5F:EB:42:00:D3:1F:10:D7:C8:4C:A6` | `B8:ED:99:12:F4:F1:7D:F3:D3:52:AD:C6:80:02:B4:EB:52:F1:12:D2` |
| Android debug key (`~/.android/debug.keystore`) | Debuggable diagnostic APK only; **not** published in app links | `57:9E:59:92:25:47:34:99:C3:49:59:C7:C6:D8:F6:2F:F3:BF:14:54:01:BD:B4:5E:78:03:6C:69:8F:8A:87:1D` | n/a |
| Google Play app-signing key | Signs Play-distributed builds | **Not yet available.** Play Console is awaiting device verification. Add it (and any further Play-listed fingerprints) to `assetlinks.json` once shown in Play Console → App integrity. | n/a |

- **Key storage:** the keystore and its password file live in `~/.config/rora-android/` (mode 700/600), outside Git.
- **Backup outstanding:** the owner still needs to copy both files to encrypted storage they control.
- **App links:**
  - `assetlinks.json` names `com.rorasocial.app` with the **upload** fingerprint, generated by the new `associations.mjs --android-only`.
  - It's served on **rorasocial.com and app.rorasocial.com**: 200, `application/json`, `nosniff`, byte-identical to the committed file.
  - Google's Digital Asset Links API lists the statement on both hosts, and `assetlinks:check` returns **`linked: true`**.
  - The Apple association is still 404, pending the Team ID.
- **adb:** one server, on Windows. Official platform-tools 37.0.1 (verified against Google's repository checksum) is at `C:\Users\roras\AppData\Local\Android\platform-tools\adb.exe`, driven from WSL. The WSL adb server is stopped.

## 4. Artifacts

Built from **`6e32766e1cc465b915c5322ad2c5672ccc590afb`** with a clean tree, release profile (`com.rorasocial.app`, Rora 1.0.0 build 1, API `https://api.rorasocial.com`, site `https://rorasocial.com`, link host `app.rorasocial.com`). Copied to `C:\Users\roras\Downloads\roraDev\android-6e32766e\`.

| File | SHA-256 | Bytes | Signing | Use |
| --- | --- | --- | --- | --- |
| `rora-1.0.0-b1-release-uploadsigned.apk` | `0558d0a286af6b6bee28027a577eebf736f54bc37ad47b5ae251442bbb1cd3cc` | 22,725,227 | upload key, APK v2 | **Install this on the phone** (app links verify with it) |
| `rora-1.0.0-b1-release-uploadsigned.aab` | `94d9396c2c6a7faef97cea147290f825f8a7593874e827fcfa0bfd23746b3cde` | 21,721,695 | upload key (jar-signed) | Play upload only; not installable directly |
| `rora-1.0.0-b1-debug-debugsigned.apk` | `365d6b171a712acf9335ee11eb1002d9b695590beba9cda2041ebd7bdccb5b43` | 24,968,105 | debug key, debuggable | WebView inspection while fixing. It replaces the release build (different signature), and links won't auto-verify with it. |

**Checks passed on these exact files:**
- Release runner and artifact verifier: no issues; 159 web assets; 0 forbidden findings; native library 16 KB-aligned on all ABIs.
- Private-data-plane bundle guard: 67 assets, 0 findings.
- Legal integrity check.
- Package, version, target SDK 36 and permissions inspected.
- Phase 7.5 packaged regression **6/6**.
- Firebase resources show the new project and nothing stale.
- Signers verified.

**Code changes (commit `6e32766e`):**
- Gradle applies Google Services only when the JSON names the build's `applicationId`. The trial identity still builds, without push, with a warning; a release-channel build without it fails.
- Inline service-account JSON support in `providerConfig.js`.
- `associations.mjs --android-only`.
- The mobile bundle no longer copies the website's `.well-known` directory; the verifier had caught it.
- The push configuration doc was updated.

**Tests:**
- Push `test:push` 85/85; eligibility plus the new credential-loader test 10/10.
- Mobile config and release profile 14/14, including a new association test.
- A trial-identity build succeeds with the new file present.

## 5. Checklist

**Done:**
- Firebase client connected (new project).
- Sender created and validated.
- Push enabled for Android on the API and dispatcher.
- Upload key generated.
- Signed APK/AAB and a debuggable APK built and verified.
- App links published and verified by Google.
- Windows adb installed.
- Old project removed from every Rora path.

**Needs the phone:**
1. Update the phone; enable Developer options and USB debugging; plug into the laptop; accept the computer's authorization prompt. Then from WSL: `/mnt/c/Users/roras/AppData/Local/Android/platform-tools/adb.exe devices`.
2. Install the release APK; confirm app links open `/s/…` and `/p/…` from outside Rora.
3. Log in as `mr.test`. Allow notifications from Settings (and try deny, then return from Settings). A fresh device registration should appear under the account.
4. Controlled DM from `test` → the existing job/inbox/outbox → FCM → **visible notification** → tap opens the right thread. Record provider acceptance, display and navigation separately.
5. Foreground, background, swiped-away and cold start; account switch; notification replay. Force-stop is a separate case: Android withholds FCM from force-stopped apps until relaunch, which is an OS rule, not a bug.
6. The rest of the 8B matrix: camera/picker, uploads and cancellation, sensitive-content posting, protected video, share/downloads, keyboard/safe areas, drafts/retry, calls, offline/reconnect. Cellular transitions need a SIM.

**Owner-only:**
1. **Back up the upload key**: `\\wsl.localhost\Ubuntu\home\iamnaym0ri\.config\rora-android\rora-upload.jks` and `upload-keystore.env`, into encrypted storage you control.
2. Play Console: finish device verification. Then create the app and enrol in Play App Signing (uploading the AAB above), and send me the app-signing fingerprint(s) from App integrity so `assetlinks.json` covers Play-installed builds.
3. Apple enrollment → Team ID and APNs key (iMac).
4. Name the child-safety owner (still open from 8A).

**Unchanged and still tracked:** the Apple token-storage migration (needs its own shared-auth review and approval), Vision billing (working, verified 2026-09-30 03:09Z), and store publication (not authorized).

## 6. Git state and iMac handoff

- `main` = `6e32766e`, plus the documentation commit carrying this report. Published as fast-forwards after confirming `main` hadn't moved; no force push. Branch `android/phase-8b-firebase` is pushed and equal to `main`.
- **Production effects of that push:** Railway redeployed the API, dispatcher and crons; Vercel published `assetlinks.json`. Both are treated as deployments and verified above.
- **For the iMac:** fetch `main`. No iOS source changed.
  - `RORA_PUSH_ENABLED` is now **on** in production, so iOS registration answers `provider_not_configured` until APNs is configured. That is intended.
  - When the APNs key exists, APNs config is still file-based (`RORA_PUSH_APNS_CONFIG_FILE` plus a key file). Giving it the same inline-variable option as FCM, or adding a Railway volume, is the iMac/backend follow-up.
  - `RORA_PUSH_ENVIRONMENT` must match the signed iOS build's `aps-environment`. Android doesn't care.
  - The Apple association file still needs the Team ID: run `associations.mjs` without `--android-only` once it exists, and keep the Android fingerprints.
- **Commit identity:** keep committing with the GitHub-linked identity so Vercel builds (8A trap).
