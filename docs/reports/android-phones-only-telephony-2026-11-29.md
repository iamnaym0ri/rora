# Android: phones only on Google Play (telephony required), ready for the next Android build

Request #2911 (owner, 29 Nov 2026: "yes add it to the next build"; D1 in the Play assessment). Android agent, laptop + A16.
Source only: no store build, upload, tag or release. versionName/versionCode untouched in source (the helper sets them at build time).

**Branch `android/refine`** (merged with `origin/main` 6c0ea6a9b = release 2.2.19z.15 first):
- `91c7899f5` the manifest change;
- `f57dae3cc` the phone freeze record for it;
- the receipt commit after these (this file + evidence).

Status: **FIXED (source)**, waiting for the next Android build. Nothing deferred. One out-of-scope observation (§6).

## 1. The change

`rora-frontend/android/app/src/main/AndroidManifest.xml:184-185`:

```diff
     <uses-feature android:name="android.hardware.camera" android:required="false" />
+    <!-- Phones only until the large-screen UI ships (owner, 29 Nov 2026): Play filters out devices without telephony. -->
+    <uses-feature android:name="android.hardware.telephony" android:required="true" />
 </manifest>
```

Nothing else in the repo changed apart from the freeze record (§4). iOS project, web bundle and version numbers are untouched. The file is not bound in `shared/legal/release.json`.

## 2. The merged release manifest: features before and after

- **Before:** the uploaded Play bundle `rora-1.0.0-2220.aab` (sha256 487ab343…7bbe).
- **After:** a local release-config bundle from `f57dae3cc`.
  - Script `C:/rw/tmp-scripts/build-aab-tel.ps1`: the helper's env (RORA_RELEASE_CHANNEL=release, the API/site/app ids, `RORA_MOBILE_ALLOW_PLACEHOLDERS=0`), version 1.0.0 (2221), `bundleRelease`, **unsigned**, never uploaded.
  - AAB sha256 9390A188…B7D9; entry `index-CAyH5qIR.js`.
- **How:**
  - declared features: `bundletool dump manifest`;
  - declared **and implied** features: `bundletool build-apks --mode=universal` (debug keystore), then `aapt2 dump badging` (build-tools 36.0.0).

| | before (2220, uploaded) | after (2221, local) |
|---|---|---|
| declared | camera `required=false` | camera `required=false`, **telephony `required=true`** |
| aapt2 `uses-feature-not-required` | camera | camera |
| aapt2 `uses-feature` (required) | bluetooth*, faketouch*, microphone*, screen.portrait* | **telephony**, bluetooth*, faketouch*, microphone*, screen.portrait* |
| permissions | 13 (as #2911 lists) | the same 13 |

\* implied: bluetooth from the BLUETOOTH permission (targetSdk > 4); faketouch by default; microphone from RECORD_AUDIO; screen.portrait from MainActivity's portrait orientation.

**The whole diff**, before → after (`evidence/before-after.diff`):
- the manifest dump: `versionCode 2220 → 2221` (a build-time value), plus the one `uses-feature telephony required=true` element and two blank lines where the comment was stripped;
- the badging: `versionCode`, plus one line, `uses-feature: name='android.hardware.telephony'`.

No other element, attribute, permission or feature changed.

**It survives the merge.** The release manifest-merger report has exactly one source for `uses-feature#android.hardware.telephony`: `ADDED from …/app/src/main/AndroidManifest.xml:185` (`evidence/merger-report-uses-feature.txt`). No library declares telephony, so nothing can make it `required=false`. The only other `uses-feature` is the app's own camera.

## 3. The A16 still qualifies; install and smoke

- **Feature:** `adb shell pm list features` includes `feature:android.hardware.telephony` (and .calling, .data, .gsm, .ims, .messaging, .radio.access, .subscription, …). Play will keep offering Rora to the A16.
- **Build:** `build-android.ps1 -Tree C:/rw/refine -Version 2.2.19 -Build 2219`. That is the same version as the installed build, so the install stays in place.
  - Its own freeze check passed (§4). It is a debug-signed assembleDebug with the release profile.
  - APK sha256 EB2B939D…4985; entry `index-CD6VQJ1y.js`, the same web bundle the A16 already ran (2.2.19z.7).
  - aapt2 on the APK: telephony required.
- **Install:**
  - `check_go android-install` was go; `adb install -r` gave Success at 2026-11-30T02:51:27Z (20:51 local, 29 Nov);
  - same signature (c786ac4e) and versionCode 2219;
  - the APK pulled back from the device has the same sha256, with telephony required.
- **Smoke:** script `evidence/telsmoke.mjs`; results in `evidence/smoke.json` and `evidence/smoke-followup.json`. GET reads only.
  - **Cold open:** Rora relaunched itself after the update, so I force-stopped it first (no data clear). Then `am start -W` gave LaunchState COLD, TotalTime 1247 ms. Main (`/main/feed`) showed 30 posts and the 5-button dock 3.5 s after launch.
  - **DM:** one thread opened, with 45 messages rendered.
    - The script picked a thread with no unread and without account 30; the 2 threads that include account 30 were excluded by their participant ids.
    - Back closed it. The app posted its usual `POST …/threads/<n>/read` (200) for a thread that had no unread.
  - **Account 28 is active and signed in.** The device's second account is also signed in (`signInRequired=false`). No switch, sign-out or other write: the only POSTs were the app's own heartbeats, realtime subscriptions, the push installation refresh, age-signal and that read marker.
  - **API errors:** none. 0 responses ≥ 400 out of 97 API requests.
  - **Left:** the Joined feed (`/main/feed`) at the top, no dialog open, the phone lock released.
- **Correction to my context notes:** on 25 Nov the active A16 account was the other entry. Today 28 is active, as found; I did not switch it.

## 4. The phone UI freeze: which record and why

- **Why one is needed.** `phone:freeze-check` compares the native shells (`android/`, `ios/`, `capacitor.config.ts`) with git against the reference commit. Any manifest edit fails it, even with zero UI bytes:
  - before the record: `PHONE UI FREEZE: FAIL … app: native shell changed: rora-frontend/android/app/src/main/AndroidManifest.xml`, the only finding (`evidence/freeze-before-record.txt`);
  - without a record, a merge into `main` would fail the pre-push hook, and the Play helper's check 1 would fail.
- **Which record.**
  - The command: `node scripts/mobile/phoneFreeze.mjs record --approved-phone-release 91c7899f51c88b5d48357dfc90d49a9ba9ec9009` (= `npm run phone:freeze-record`). Run from a tree equal to `91c7899f5`, as the tool requires. Committed as `f57dae3cc`.
  - `record-web-phone` is not usable here: it refuses any native change.
  - Why the full record is right: the owner approved this native change and the request asks for its record. The only phone that changes is Android, retested in §3. The app and web-phone bytes are re-recorded unchanged, so iPhone and phone browsers need no retest.
- **What moved** (`evidence/phone-freeze.json.diff`):
  - `reference`: `release/2.2.19z.7` (8e4a50098) → `91c7899f5…` (ref = commit);
  - `recordedWith`: linux, node 24.14 → win32, node 24.21.
- **What did not move:**
  - the app bundle: 151 files, 59f3e3c688cdcc3b, byte-identical;
  - the web-phone bundle: 206 files, 4a546cf3fda02ed4, byte-identical;
  - both profiles.
- **What dropped:** the `webPhone.approvedChange` note from #2909. A full record always writes webPhone without that note; the bytes it recorded stay identical, and the note is in git history (e3c74173a).
- **After the record:**
  - `phone:freeze-check` gave `PASS against 91c7899f51c88b5d48357dfc90d49a9ba9ec9009`;
  - `phone:freeze-gate` gave PASS (5 desktop files, none at phone or tablet sizes);
  - `build-android.ps1`'s own freeze check passed again.

**For the next Play build (`build-play-aab.ps1`).** Check 1 needs the line `PHONE UI FREEZE: PASS against <ExpectFreeze> …`:
- **If main carries this record as-is:** `-ExpectFreeze 91c7899f51c88b5d48357dfc90d49a9ba9ec9009`.
- **If the release re-records on its tag** (the server's usual `phone:freeze-record --approved-phone-release release/<v>`): `-ExpectFreeze release/<v>`.
- **The other two:** `-ExpectCommit <that main head>`, and `-ExpectEntry index-CAyH5qIR.js` for 1.0.0 (2221). That entry is from this local build with the helper's env; a later web change would change it.

## 5. Tests and checks run

- `npm --prefix rora-frontend run phone:freeze-check`: FAIL before the record (1 finding, expected), then PASS after it.
- `npm --prefix rora-frontend run phone:freeze-gate`: PASS.
- **AAB:** bundleRelease built; `bundletool dump manifest` and `aapt2 dump badging` before/after, diff above.
- **APK:** assembleDebug (release profile) built; installed; aapt2 on the installed base.apk.
- **A16:** `pm list features` and the smoke above.
- No JS tests: no JS changed.

## 6. Unresolved / out of scope (not changed)

- **Implied bluetooth requirement, already in 2220:** `BLUETOOTH` (maxSdkVersion 30) makes aapt imply `android.hardware.bluetooth` **required**, so Play already hides Rora from devices without Bluetooth. Nearly every phone has it, so phones only is unaffected.
  - If the owner ever wants it optional: `<uses-feature android:name="android.hardware.bluetooth" android:required="false"/>`. That is a product decision, not made here.
- **Telephony is a Play filter only.** A device without telephony can still sideload the APK: Android's installer does not enforce `uses-feature`. This is expected.

## Evidence

`docs/reports/android-phones-only-telephony-2026-11-29-evidence/`:
- **Manifests:** `manifest-before-2220-uploaded.xml`, `manifest-after-2221-local.xml`.
- **Badging:** `badging-before-2220-uploaded.txt`, `badging-after-2221-local.txt`.
- **Diffs and merge:** `before-after.diff`, `merger-report-uses-feature.txt` (home path masked).
- **Freeze:** `phone-freeze.json.diff`, `freeze-before-record.txt`, `freeze-record.txt`, `freeze-after-record.txt`, `freeze-gate.txt`.
- **Smoke:** `telsmoke.mjs`, `smoke.json`, `smoke-followup.json`.
