# Google Play assessment, release 2.2.19y (android, 23 Nov 2026)

A delta against the 10 Nov evaluation (`readiness-evaluation-2026-11-10.md`), the 2.2.13 forms (`store-forms-2213.md` §2) and `store-launch-checklist.md`. Request #2652.
- **No code changed, nothing installed, nothing uploaded.**
- Google's pages were read on 23 Nov 2026.
- Evidence is in `android-play-2219y-evidence/`.

**What was inspected:** a local release AAB built from `android/refine@39dcc4e77`.
- That commit is main `35235b601`: tag `release/2.2.19y` (`2491e30ba`) plus the freeze record and receipts, so the app source is identical to the tag.
- Release profile: `com.rorasocial.app`, "Rora", 2.2.19 / 2219, web entry `index-DOIzq0Cz.js`.
- `app-release.aab`: SHA-256 `d1897f698a77e930252c39364c28a9ce2724f25db54c95f928e5f5a9f6735f1b`, 16 MB.
- **Unsigned on purpose:** the build process cleared the upload-key variables, so the AAB has no `META-INF`. It was never installed or uploaded.

## Verdict for Play: **ready with conditions**

The build meets every current Play technical requirement I could check: target SDK, 16 KB pages, media permissions, foreground-service types, exact alarms, full-screen intents, the advertising ID and account deletion.

**No STORE-BLOCKER was found in the build.**

The conditions are the FIX-BEFORE-SUBMIT items below. None of them is a code change:
- one is text in the forms;
- one is an assetlinks entry that can only be added once the app exists in Play Console;
- one is the reviewer path on the A16, which wasn't run because the A16 was disconnected;
- one is the foreground-service declaration (already planned);
- one is the versionCode plan.

Play's own long pole is unchanged from 10 Nov: **12 testers for 14 consecutive days** on a closed track, then the production application.

## Findings

| # | Rating | Finding | Evidence | What to do |
|---|---|---|---|---|
| F1 | **FIX-BEFORE-SUBMIT** | **The forms still name OpenAI for Verse setup. It is Anthropic (Claude) now.** The app's AI setup sheet says "The description is sent to Anthropic's Claude…" and "What Anthropic receives". The upcoming policy r18 (`privacy:2026-11-22.r18`) names Anthropic, and says OpenAI received it "until November 2026". `store-forms-2213.md` still says OpenAI in: "What changed" item 3, §2.2 "Other user-generated content", the §5 review note "Creating a Verse", and §8. | Bundle `index-DOIzq0Cz.js` (AI sheet strings); `shared/legal/catalog.json` (`upcoming.privacy` = r18). The OpenAI sentence exists only in the old r5–r8 drafts | Replace OpenAI with "Anthropic (Claude), a service provider" in all four places (server's `store-forms-2219y.md`). Data safety stays "not shared" |
| F2 | **FIX-BEFORE-SUBMIT** (before testers install) | **`assetlinks.json` lacks Play's app-signing key.** It lists 3 fingerprints for `com.rorasocial.app`: the earlier upload key `4B:7C:F5…4C:A6`, the current upload certificate `8A:CE:A3…23:72`, and the laptop debug key `28:83:AC…15:56`. Play re-signs the app with its own app-signing key. Without that key's SHA-256, `autoVerify` fails on Play installs, and Rora's links (`/s/`, `post.`/`invite.`/`profile.`, `/verse/` …) open in the browser. | `curl` of `/.well-known/assetlinks.json` on rorasocial.com, app., post., invite., profile. and www. (identical, 200); `scripts/mobile/associations.mjs` (fingerprint list) | After creating the app: Play Console → Test and release → App integrity → App signing → copy the app-signing SHA-256, plus the hybrid/ML-DSA one if shown (associations.mjs says to register every one). Then the server republishes assetlinks. Not a review blocker |
| F3 | **FIX-BEFORE-SUBMIT** (verification gap) | **The reviewer path on the A16 was NOT run.** The A16 was not connected: `adb devices` was empty at 19:25Z and 19:31Z (after an adb restart), and Windows listed no Samsung, ADB or MTP USB device. It was last seen at 10:33Z this morning. | §4 | **Owner:** plug the A16 into the laptop by USB and unlock it. Then android runs §4 (about 20 min, read-only), including the re-check of 10 Nov's item 404 (the delete entry under the nav bar) |
| F4 | **FIX-BEFORE-SUBMIT** (owner, as planned) | **Foreground-service declaration:** the only type is `microphone` (`CallService`, `foregroundServiceType` 0x80, plus `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MICROPHONE`). Play requires the App content declaration and a video. The type is the right one. Google's FGS doc gives `microphone` as "communication apps", while `phoneCall` is for `ConnectionService` (it needs `MANAGE_OWN_CALLS` or the dialer role; Rora has neither). | Merged manifest; `CallService.java:66`; quotes in §1 | Forms §2.4 text and video plan stand. Add one line if asked: "VoIP call over WebRTC, not ConnectionService, so the microphone type" |
| F5 | **FIX-BEFORE-SUBMIT** (process) | **versionCode plan.** The store build is 2219 / 2.2.19. That is higher than every code known on this laptop: the 29 Oct audit AAB (versionCode 2, never uploaded) and the 2.2.13 (2213) and 2.2.14 (2214) store builds. But every 2.2.19 letter build has used **2219**. Play accepts each versionCode once, and fixes during the 14-day test need new uploads. | Merged manifest (`versionCode="2219"`); `sweep/notes/sweep-store-android-2214.txt` | Upload 2219 once. Every later Play upload needs 2220 or higher (e.g. the build number follows the release, not the 2.2.19 family). The owner confirms in Play Console that nothing at or above 2219 was uploaded |
| D1 | **OWNER DECISION** (not a blocker) | **Tablets on Android 16.** For apps targeting API 36, Android 16 ignores `screenOrientation="portrait"` and resizability on screens of 600dp and wider. Rora will fill the window and rotate on tablets and foldables, where the web app switches to its tablet-like layout (frozen, a later phase). | Android 16 behavior changes, quoted in §1 | (a) Exclude tablets in Play Console → Device catalog (no code); or (b) accept; or (c) the temporary opt-out property `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`, which is a native change, so a phone release |
| A1 | AFTER-LAUNCH | Play Age Signals is at **0.0.4** (Jul 2026), and **0.0.6** (Nov 2026) is out. It adds `getApplicableAgeFeatures()` and the `DEVICE_NOT_SUPPORTED` error. 0.0.4 is supported, and Rora already uses its required two-call flow (`requestAgeSignalsAccess` then `checkAgeSignals`, `RoraAgeSignalsPlugin.java:37,43`). | Age Signals release notes | Upgrade with the next native release |
| A2 | AFTER-LAUNCH | **The one native library passes the 16 KB check in practice, but not Google's literal RELRO conditions.** `libdatastore_shared_counter.so` (androidx DataStore, pulled in by Firebase) has 16 KB LOAD alignment. Its RELRO ends on a 4 KB boundary (0x6000 or 0x5000), past its LOAD, so none of the three literal conditions holds. No writable non-RELRO byte sits in the 16 KB page made read-only, so the fault Google warns about can't happen. | `elf-alignment.txt` | After the first upload, check App bundle explorer, which should say it supports 16 KB. Re-check when androidx DataStore updates |
| A3 | AFTER-LAUNCH | Invisible leftovers from the trial identity: the resource strings `custom_url_scheme` and `package_name` read `com.rorasocial.trial`, and the OAuth return scheme is `roratrial://oauth/return`. No user or reviewer sees them. | `bundletool dump resources` | Tidy with the next native release, if ever |
| A4 | AFTER-LAUNCH | On an **Android 16** device, apps targeting 36 lose the edge-to-edge opt-out and `KEYCODE_BACK` dispatch, because predictive back takes over. Back worked on the A16 this morning (Back closed Art.my's full-screen viewer), but the A16's Android version wasn't recorded. | Android 16 behavior changes | Record the A16's OS version in the §4 run; test Back on an Android 16 phone if the A16 isn't one |

## 1. Play's current requirements (Google's pages, read 23 Nov 2026)

| Requirement | Google says (page) | Rora 2.2.19y | Status |
|---|---|---|---|
| **Target / compile SDK** | "Starting August 31 2026: New apps and app updates must target Android 16 (API level 36) or higher to be submitted to Google Play" (developer.android.com/google/play/requirements/target-sdk) | `targetSdkVersion="36"`, `compileSdkVersion="36"`, `minSdkVersion="24"` (merged manifest; `android/variables.gradle`) | **PASS** |
| **16 KB page size** | "all apps targeting Android 15 (API level 35) and higher must support 16 KB memory page sizes on 64-bit devices on Google Play. Starting February 1, 2027, if your app updates don't support 16 KB memory page sizes, you won't be able to release these updates." Plus the RELRO rule (developer.android.com/guide/practices/page-sizes) | One native library, in 4 ABIs: `libdatastore_shared_counter.so`. **LOAD align 0x4000 in every ABI**. The bundle requests `PAGE_ALIGNMENT_16K` (bundletool 1.18.1, `bundle-config.json`). The APKs bundletool generates from the AAB pass `zipalign -c -P 16 -v 4` with **"Verification successful"** for arm64-v8a, armeabi-v7a, x86 and x86_64 (each `.so` stored uncompressed at 16384). RELRO: no hazard (A2). **No library fails.** | **PASS** |
| **Photo and video permissions** | Apps "may only request the `READ_MEDIA_IMAGES` and `READ_MEDIA_VIDEO` permissions" when a picker isn't enough; full compliance since May 28, 2025 (support.google.com/googleplay/android-developer/answer/14115180) | The merged manifest has **no** `READ_MEDIA_*`, `READ_MEDIA_VISUAL_USER_SELECTED` or `READ/WRITE_EXTERNAL_STORAGE`. Photos come through the system picker; the camera is asked for only when the user takes a photo (`platform/devicePicker.js:30`) | **PASS**: the declaration doesn't apply |
| **Foreground service types** | Apps targeting 14+ "need to declare any foreground service types that you use" on App content, with "a link to a video demonstrating each foreground service feature" (answer/13392821). `microphone`: "Continue microphone capture from the background, such as voice recorders or communication apps"; `phoneCall`: "Continue an ongoing call using the ConnectionService APIs" (developer.android.com/develop/background-work/services/fgs/service-types) | One type, `microphone`, on `CallService`. It is started only for an ongoing call and stopped on `onTaskRemoved` | **Declaration + video due** (F4) |
| **Exact alarms** | Apps "must only declare this permission if their core functionality supports the need for an exact alarm" (answer/13161072) | No `SCHEDULE_EXACT_ALARM` or `USE_EXACT_ALARM`. The only alarm user is Google's datatransport scheduler (inexact) | **PASS** (not used) |
| **Full-screen intent** | `USE_FULL_SCREEN_INTENT` needs a declaration; from Jan 22, 2025 it is only on by default for calling or alarm apps (answer/13392821) | Not declared | **PASS** (not used) |
| **Notifications** | Android 13+ runtime permission | `POST_NOTIFICATIONS` declared. It is asked from an explicit Settings control, never at launch (manifest comment; `platform/pushProof.js:11`) | **PASS** |
| **Advertising ID** | Apps targeting 13+ that use the ad ID "must declare" `com.google.android.gms.permission.AD_ID`, and SDKs may merge it (answer/6048248) | **Not in the merged manifest.** No ads or analytics SDK | **PASS**: answer "No" |
| **Account deletion** | "provide users with an in-app path to delete their app accounts and associated data", plus a web link where users can request deletion "without being sent back to the app" (answer/13327111) | In the app: Settings → Delete account (on-device check pending, F3). Web: `https://rorasocial.com/delete-account` answers **200** with the title "Delete your Rora account · Rora" | **PASS** (in-app path to re-check in §4) |
| **Play Age Signals** | Beta. Use the data only "for the sole purpose of complying with" legal obligations, "such as providing age appropriate experiences"; no ads, analytics or profiling (answer/16585319). "No data is collected by the Play Age Signals client library" (developer.android.com/google/play/age-signals/overview) | `age-signals:0.0.4` with the 0.0.4 two-call flow. Used for the sign-up age check and minor mode only | **PASS** (A1: upgrade later) |
| **New personal account testing** | Accounts created after 13 Nov 2023: a closed test with "a minimum of 12 testers who have been opted in continuously for at least 14 days" (answer/14151465) | Not started (owner) | **Owner, unchanged from 10 Nov** |
| **Store listing assets** | 2–8 phone screenshots, PNG or JPEG, each side 320–3,840 px, 9:16 portrait, at most 2.3:1, 24-bit with no alpha. Icon 512×512 32-bit PNG. Feature graphic 1024×500 (answer/9866151) | See §6, the screenshot plan | To do |

## 2. The merged manifest and the SDKs (from the AAB)

**Identity:** `package="com.rorasocial.app"`, `versionCode="2219"`, `versionName="2.2.19"`, label "Rora". The Google Services task ran (`processReleaseGoogleServices`), so push is configured. No values are printed here.

**Permissions** (every `uses-permission` in the AAB):

| Permission | Kind | Why Rora needs it | Store-form answer it maps to |
|---|---|---|---|
| `INTERNET`, `ACCESS_NETWORK_STATE` | normal | Everything, plus the offline state | none |
| `CAMERA` | runtime | Photos the user takes; video calls (WebView `getUserMedia`, `RoraWebChromeClient.onPermissionRequest`) | Data safety: Photos and videos (O). Video in calls: see C2 |
| `RECORD_AUDIO` | runtime | Voice and video calls | Audio / voice (O, **ephemeral**) |
| `MODIFY_AUDIO_SETTINGS` | normal | Call audio routing between speaker, earpiece and headset (`CallAudioRouter`) | none |
| `BLUETOOTH` (maxSdk 30) | normal | Headset routing for calls on API 24–30; no discovery | none |
| `FOREGROUND_SERVICE`, `FOREGROUND_SERVICE_MICROPHONE` | normal | `CallService`: an ongoing call continues in the background | **FGS declaration** (forms §2.4) |
| `VIBRATE` | normal | Incoming-call ring | none |
| `POST_NOTIFICATIONS` | runtime | DM and activity push; the ongoing-call notification | Device or other IDs (push token) |
| `WAKE_LOCK`, `com.google.android.c2dm.permission.RECEIVE` | normal (added by Firebase) | FCM delivery | Device or other IDs |
| `com.rorasocial.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | signature (added by androidx.core) | Internal receivers | none |

**Not present:**
- `READ_MEDIA_*` and external storage;
- `AD_ID`;
- any location;
- exact alarms and `USE_FULL_SCREEN_INTENT`;
- `RECEIVE_BOOT_COMPLETED`, `SYSTEM_ALERT_WINDOW` and `QUERY_ALL_PACKAGES`;
- contacts, phone state and `MANAGE_OWN_CALLS`.

**Components:**
- **Activities:**
  - `MainActivity` (exported: launcher, OAuth return, App Links);
  - Play Age Signals' `AgeSharingConsentWrapperActivity`;
  - Capacitor's `BrowserControllerActivity` (OAuth);
  - `GoogleApiActivity` and `PlayCoreDialogWrapperActivity`.
- **Services:**
  - `RoraMessagingService` (FCM);
  - `ConversationEnrichJob` (a job);
  - **`CallService` (microphone FGS)**;
  - Firebase's `FirebaseMessagingService` and `ComponentDiscoveryService`;
  - Google datatransport's `TransportBackendDiscovery` and `JobInfoSchedulerService`.
- **Receivers:**
  - `FirebaseInstanceIdReceiver` (exported, guarded by the c2dm `SEND` permission);
  - datatransport's `AlarmManagerSchedulerBroadcastReceiver`;
  - `ProfileInstallReceiver` (`DUMP`).
- **Providers:** `FileProvider` (sharing), `FirebaseInitProvider`, androidx `InitializationProvider`.
- **`<queries>`:** five share-target packages (Instagram, TikTok ×2, X, Discord). It is not `QUERY_ALL_PACKAGES`.

**Third-party SDKs in the AAB, and what each sends** (from `BUNDLE-METADATA/…/dependencies.pb` and the web bundle):

| SDK | Sends | Form mapping |
|---|---|---|
| Firebase Cloud Messaging 25.0.1 + Firebase Installations (Google) | Firebase's disclosure says Messaging collects "the app's version for topic subscription" and the Firebase user agent, and Installations collects "a per-installation identifier (FID)". Delivery metrics go to BigQuery only if `setDeliveryMetricsExportToBigQuery` is set, and the app doesn't set it | Device or other IDs: R (FID), O (push token). Matches §2.2 |
| Google datatransport + Play services base, cloud-messaging, stats and tasks | FCM's plumbing; nothing beyond the above | none |
| Play Age Signals 0.0.4 + Play core-common | "No data is collected by the Play Age Signals client library". Rora's server receives the derived age range | Personal info / Other info (the store age signal). Matches §2.2 |
| Capacitor 8.5.2 (app, browser, camera, filesystem, haptics, push, share) + Cordova framework + Ionic filesystem | No network of their own | none |
| **Web layer (WebView JS):** livekit-client 2.17 | Call audio and video to Rora's LiveKit Cloud project (a service provider), relayed live and not recorded | Audio (E) / C2 |
| **Web layer:** GIPHY (via Rora) | GIF search goes through Rora's backend (`/rora/main/gifs/search`). The GIFs then load from GIPHY's CDN when shown (the `provider-gifs-privacy` notice) | no data type |
| **Not present** | No analytics, crash or ads SDK. The AAB has no firebase-analytics, Crashlytics or gms-ads. The web bundle has no GA/GTM, Sentry, PostHog, Mixpanel, Segment, Amplitude, Hotjar, Clarity or Vercel Insights (one "sentry" match was the word "Atla*sEntry*Card") | App info / Crash logs: **No**. Matches §2.2 |

**Exact corrections to `store-forms-2213.md` §2** (for the server's `store-forms-2219y.md`):
- **C1 (= F1):**
  - "What changed" item 3, §2.2 "Other user-generated content", §5 "Creating a Verse" and §8: **OpenAI → Anthropic (Claude)**, a service provider (r18 p8).
  - Drop §8's row "the policy … doesn't name OpenAI".
- **C2 (clarity):** §2.2 "Photos and videos": add "video in calls is relayed live by LiveKit and not recorded (ephemeral)". The answer stays "Yes, O".
- **C3:** §2.3 "Advertising ID": change "Android confirms in the store build" to **"No: confirmed, no AD_ID in the 2.2.19y merged manifest"**.
- **C4:** §2.3 "Photo and video permissions: Not applicable": **confirmed** for 2.2.19y.
- **C5:** §2.3 "Full-screen intent, exact alarms: Not used": **confirmed**.
- **C6:** §2.3 "Play listing technical facts": version **2.2.19 (2219)**, not 2.2.13 (2213). Add "app signing: Play App Signing; add the app-signing SHA-256 to assetlinks (F2)".
- **C7:** §2.4: still exactly one FGS, `microphone`. **Confirmed.**

Nothing else on Android's side changes a Data safety answer.

## 3. Version and signing

- **Version:** `versionCode="2219"`, `versionName="2.2.19"` (merged manifest), from `RORA_APP_BUILD` and `RORA_APP_VERSION`.
  - 2219 is higher than every code known here: 2 (the 29 Oct audit AAB, never uploaded), 2213 and 2214.
  - Whether anything was ever uploaded to Play is the owner's to confirm (F5).
- **Signing** (`android/app/build.gradle`):
  - The release signing config exists only when all four of `RORA_ANDROID_KEYSTORE`, `RORA_ANDROID_KEYSTORE_PASSWORD`, `RORA_ANDROID_KEY_ALIAS` and `RORA_ANDROID_KEY_PASSWORD` are set.
  - **Half a set is a build error.** A missing keystore file is a build error.
  - With none set, the AAB is **genuinely unsigned**: it never falls back to the debug key.
  - `RORA_REQUIRE_SIGNING=1` turns "unsigned" into a build error. **Use it for the store build.**
  - v1 and v2 signing are on.
  - On this laptop all four variables are present at user scope and the keystore file exists. Presence was checked only; no values were read.
  - This AAB was built with them cleared, so it is unsigned.
- **App signing:** Play App Signing. The upload certificate is `8A:CE:A3…23:72`; see F2 for assetlinks.

## 4. Reviewer path on the A16 as 28: NOT RUN (A16 disconnected)

At 19:25Z and 19:31Z the A16 was not attached: `adb devices` was empty after an adb restart, and no Samsung, ADB or MTP USB device was present. It was last attached at 10:33Z (2.2.19y smoke).

**Planned run** (read-only, account 28, about 20 min, as soon as it is back):
1. Cold start (force-stop, then launch): the start screen, time to the Joined feed.
2. Legal pages in the app (privacy, terms, community guidelines, child safety).
3. Report entry points: post "…" → Report, profile menu → Report, Verse → Report. Each sheet is opened and cancelled, never submitted.
4. Block entry on a profile that is not 30. The confirm is opened and cancelled.
5. Settings → Delete account. Opened and cancelled; check it isn't under the nav bar (10 Nov item 404).
6. Settings overall.
7. Permission prompts and their context.
8. The A16's Android version (A4).
9. A call screen opened and ended with nobody, only if no ring reaches anyone. The calls UI rings the other party, so this is likely skipped.

**What is already known:**
- The owner walked the app today ("fine, nothing out of place").
- This morning's 2.2.19y smoke covered the Joined feed, Verse Hub, a Showcase work, its full-screen viewer and Back, with no errors.

## 5. Crash and ANR

- **Today, 2.2.19y on the A16:** at 10:26:47Z, the events buffer (back to about 07:30Z) had **no `am_crash` and no `am_anr` for `com.rorasocial.app`**, and `logcat -b crash` was **empty**.
  - The only process deaths were `killDueToPackageUpdate`, at the 09:51Z in-place install, and **`remove task`** at 10:22:37Z (Rora swiped away by a person).
- **The full `ApplicationExitInfo` history** (`dumpsys activity exit-info`) and `dropbox` entries weren't read, because the A16 was disconnected. They are part of the §4 run.

## 6. Verdict and screenshot plan

**Verdict: ready with conditions.**

The 2.2.19y build itself is Play-ready. Before **submitting** (uploading to the closed track):
- fix the forms text (F1);
- plan versionCodes (F5);
- complete the FGS declaration and video (F4);
- run the A16 reviewer path (F3).

Right after creating the app and **before testers install**: the assetlinks app-signing fingerprint (F2).

Owner decision: tablets (D1).

**Screenshot plan** (Play: 2–8 phone screenshots):
- **Account:** the **demo account (O-18)** only, with generated content in a few test Verses. Never 28 or 30, never a real person's content or handle.
- **Device:** the A16 (1080×2340, which is 2.17:1 and within Play's 2.3:1). Crop each to **1080×1920 (9:16)** and save as JPEG or 24-bit PNG without alpha (adb captures are RGBA).
- **Clean status bar:** use Android's demo mode (`sysui_demo_allowed`), so there is no clock drift, no notification icons and full battery.
- **Six shots:**
  1. the Joined feed with an Aesthetic card;
  2. a Verse (Showcase wall or Reader);
  3. Verse Hub;
  4. a DM conversation (demo ↔ second demo account);
  5. the Create Verse flow (description screen);
  6. Profile.

  Optional: a call screen with the second demo account.
- **Also needed:**
  - the **512×512 icon**, exported from the existing launcher source without a redraw (32-bit PNG, ≤1 MB);
  - the **1024×500 feature graphic** (owner or coordinator; pure black with the Verse Hub star, per the owner's visual rules).
- android takes the shots on request, once the demo account exists.

## Sources

Google's pages, read 23 Nov 2026:
- developer.android.com/google/play/requirements/target-sdk
- developer.android.com/guide/practices/page-sizes
- developer.android.com/develop/background-work/services/fgs/service-types
- developer.android.com/about/versions/16/behavior-changes-16
- developer.android.com/google/play/age-signals/overview and /release-notes
- support.google.com/googleplay/android-developer/answer/14115180 (photo and video)
- /13392821 (FGS and full-screen intent)
- /13161072 (exact alarms)
- /13327111 (account deletion)
- /6048248 (advertising ID)
- /16585319 (Age Signals policy)
- /14151465 (testing for new personal accounts)
- /9866151 (store assets)
- firebase.google.com/docs/android/play-data-disclosure

Local evidence:
- `android-play-2219y-evidence/merged-manifest.xml` (`bundletool dump manifest`);
- `bundle-config.json`;
- `zipalign-P16.txt`;
- `elf-alignment.txt` and `elf16k.py`.
