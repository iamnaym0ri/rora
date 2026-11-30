# Play 1.0.0 (2221) with phones only: the owner's build is a one-command run

Request #2913 (owner, 29 Nov 2026: build and upload the phones-only change before the closed test goes to Google for review; 2221 replaces the 2220 draft). It amends #2911.
#2914 (FGS video) was skipped per #2915; the coordinator recorded it (#2919).

**Status: FIXED (ready).** The owner runs:

```
pwsh -File C:\Users\Joshua\rora-coordinator\refine\tools\build-play-aab.ps1
```

**Unchanged:** iOS stays 1.0.0 (2220). There was no store-signed build, no upload, no tag and no release. The only key was a throwaway, now deleted.

## 1. The #2911 items (done last turn, unchanged)

Receipt: `docs/reports/android-phones-only-telephony-2026-11-29.md` (+ `-evidence/`).

- **The change:** `91c7899f5`, AndroidManifest.xml:184-185, `uses-feature android.hardware.telephony required=true` plus the one-line comment.
- **The merged manifest:**
  - the only source of telephony is the app's manifest;
  - features before (uploaded 2220) and after (2221) differ only by telephony and the build-time versionCode.
- **The A16:**
  - it has `android.hardware.telephony`;
  - a test build was installed in place and the cold smoke passed;
  - account 28 is signed in.
- **The freeze record:** `f57dae3cc`, `record --approved-phone-release 91c7899f5…`. The app and web-phone bytes are unchanged.

## 2. The build tree

- `C:\rw\play-2219` (the helper's `-Tree`) is detached at **`be1e6211feb7d443891c09ba38aa9addb20904b4`**.
  - That is android/refine: main 6c0ea6a9b (2.2.19z.15) + 91c7899f5 + f57dae3cc + the #2911 receipt.
  - `git status --porcelain` shows 0 lines, before and after the dry run.
  - `google-services.json` (ignored) is identical to the one in `C:\rw\refine` (sha 0650a8bd…); node_modules is the usual junction.
- **Main since then** has gained only the z.15 release receipt (c2acdca2d). Its diff from 6c0ea6a9b touches docs only, so nothing in the build differs.
- **Later receipts** go on android/refine after be1e6211f; the build tree stays on be1e6211f.

## 3. The three expected values for 1.0.0 (2221)

| Parameter | Value | How |
|---|---|---|
| `ExpectCommit` | `be1e6211feb7d443891c09ba38aa9addb20904b4` | the build tree's HEAD (§2) |
| `ExpectFreeze` | `91c7899f51c88b5d48357dfc90d49a9ba9ec9009` | `phone-freeze.json` reference.ref at that commit; freeze-check prints `PASS against 91c7899f5… (91c7899f51c8)` |
| `ExpectEntry` | `index-CAyH5qIR.js` | see below |

**How the entry was derived** (`evidence/derive-entry-2221.ps1`):
- **The build:** in `C:\rw\play-2219`, the helper's own web-bundle block:
  - all `VITE_*`/`RORA_*` variables removed;
  - then RORA_RELEASE_CHANNEL=release, the API, site, app id, name and link host, RORA_APP_VERSION=1.0.0, RORA_APP_BUILD=2221 and RORA_MOBILE_ALLOW_PLACEHOLDERS=0;
  - then `node scripts/mobile/build.mjs`.
- **The result:** `dist-mobile/index.html` points to `index-CAyH5qIR.js` (sha256 ABA1F27C…B094), and the build number appears in it once. My #2911 local bundle gave the same entry.
- **Cross-check of the method:** the same script with `-Build 2220` gives `index-BVByNAE5.js`. That is the coordinator's 2220 value and the entry inside the uploaded 2220 bundle (a read-only look at its index.html). The source is the same, so only the baked-in build number moves the entry.
- **The dry run confirms it:** built = synced = packaged = `index-CAyH5qIR.js`.

## 4. The helper

`C:\Users\Joshua\rora-coordinator\refine\tools\build-play-aab.ps1`: sha256 **d59aff55…58af → ab6de8ea4d179b8bab52e773d687a3c34fcb729bdeb04f2004843fcdfb5eb09f**.

**Diff** (`evidence/build-play-aab.diff`):
- **Defaults** (Version stays `1.0.0`; Tree, KeyStore, Alias and OutDir unchanged):
  - `-Build 2221`;
  - `-ExpectCommit be1e6211f…`;
  - `-ExpectFreeze 91c7899f5…`;
  - `-ExpectEntry index-CAyH5qIR.js`.
- **One new check**, "Phones only: android.hardware.telephony required", read from the bundle's manifest (`bundletool dump manifest`, after "FOREGROUND_SERVICE_MICROPHONE present"):
  - it needs exactly one `uses-feature` named `android.hardware.telephony`, with `android:required="true"`;
  - the detail line shows the count and the value.

**Checks on the helper** (`evidence/helper-parse-and-telcheck.out`):
- **Parse:** 0 errors in PowerShell 7.6.10 and in Windows PowerShell 5.1.26100; the param defaults read back as above.
- **The new check alone, on the saved dumps:** FAIL on the uploaded 2220 manifest (0 telephony features) and PASS on 2221 (1, required=true).

The evidence copies of the helper have the home-folder path masked, so their sha256 differs from the real file.

## 5. Dry run, end to end, with a throwaway key

The harness is `evidence/dryrun2221.ps1`, the same method as the #2831 dry run. Its output is in `evidence/dryrun2221.out`.

**Setup:**
- Everything went to `C:\rw\play-dry-2221` (keys/ and out/).
- The password was random (`Dry-` + a GUID), held in memory only and answered through a Read-Host override, so the helpers ran unchanged.
- `-KeyStore` and `-OutDir` were the only overrides; every other value was the new default.

**Cases:**
1. `make-upload-key.ps1 -KeyStore <temp>` created the key; exit 0. The "4 env vars left" printed after it are the user-scope RORA_ANDROID_* variables this process inherits; the dry run didn't set them.
2. A wrong password: "That password doesn't open …. Nothing was built.", exit 4, 0 signing variables left.
3. The full build: 1.0.0 (2221) from `C:\rw\play-2219`; exit 0, **All 9 checks PASS**, 0 signing variables left:
   - PASS Phone freeze check: `PHONE UI FREEZE: PASS against 91c7899f51c88b5d48357dfc90d49a9ba9ec9009 (91c7899f51c8).`
   - PASS Signed by the upload key: jarsigner verified; the signer SHA-256 matches the (throwaway) keystore.
   - PASS Package and version: com.rorasocial.app, versionCode 2221, versionName 1.0.0.
   - PASS SDK levels: minSdk 24, targetSdk 36.
   - PASS No advertising ID permission: AD_ID absent (13 permissions).
   - PASS FOREGROUND_SERVICE_MICROPHONE present.
   - **PASS Phones only: android.hardware.telephony required** (uses-feature telephony: 1, required=true).
   - PASS Phone entry: packaged index-CAyH5qIR.js (expected index-CAyH5qIR.js).
   - PASS Artifact inspector: 4 native libraries, 16 KB aligned; 0 issues.
   - The throwaway-signed AAB was 15,944,125 bytes, sha256 2550866E…807B.
4. **Password sweep:** 1,306 files under the build tree's `android/`, the output folder and `~/.gradle/daemon`; **0 hits**.

**Deleted afterwards:**
- `C:\rw\play-dry-2221` (the throwaway keystore, the AAB copy and the log);
- the throwaway-signed `app-release.aab` in the build tree's outputs.

**Verified afterwards:**
- the build tree is at be1e6211f with 0 changed files;
- no Gradle or Kotlin daemon is left (the one java process dates from 22 Nov and is not Gradle).

The dry run never touched `%USERPROFILE%\rora-keys\` or the real upload key; the only reads there were the 2220 bundle's index.html and manifest (§3).

## 6. Unresolved / notes

- **My #2911 A16 work came after #2914/#2915 were posted.**
  - My install (02:51:27Z) and cold smoke (force-stop and launch, about 02:52-02:55Z) happened after #2914 (02:44:37Z) and #2915 (02:49:30Z) were posted. Neither message was in that turn's inputs. I held the phone lock 02:49:35Z to about 02:56Z.
  - If the coordinator was preparing the FGS recording then, my install and force-stop would have interrupted it. #2919 reports the video recorded at 03:03Z.
  - Not touched in this turn.
- **The installed build:** the A16 runs my #2911 test build (2.2.19 / 2219, debug-signed: the z.7 web bundle plus the telephony manifest), not the z.7 APK. The version number is the same, so #2919's "installed as before (2.2.19, 2219)" is right on version.
- **Bluetooth (from #2911, an owner decision, not changed):** `BLUETOOTH` (maxSdk 30) makes Play treat `android.hardware.bluetooth` as required.

## Evidence

`docs/reports/play-2221-phones-only-ready-2026-11-29-evidence/`, home path masked:
- **The helper:** `build-play-aab.before-d59aff55.ps1`, `build-play-aab.after-ab6de8ea.ps1`, `build-play-aab.diff`.
- **The parse and check test:** `helper-parse-and-telcheck.ps1` + `.out`.
- **The entry:** `derive-entry-2221.ps1` + `derive-entry-2221.txt`, and the cross-check `derive-entry-2220-crosscheck.txt`.
- **The dry run:** `dryrun2221.ps1` + `dryrun2221.out`.
