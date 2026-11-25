# Google Play upload key + AAB helpers (android, 25 Nov 2026, #2831)

**Result: the helpers are READY and proven end to end with a throwaway key; the throwaway key and its AAB are deleted.**

There is one finding the owner needs to decide on before running them (§1): an upload key from 28 Oct already exists, and its password is stored in the Windows user environment.

Device: no device work. The A16 was not touched; it stays on account 28 and the Joined feed.

## 1. Finding: an upload key already exists, and its password sits in the user environment
- **Variables:** the Windows **user** environment on this laptop holds `RORA_ANDROID_KEYSTORE`, `RORA_ANDROID_KEYSTORE_PASSWORD`, `RORA_ANDROID_KEY_ALIAS` (= `rora-upload`) and `RORA_ANDROID_KEY_PASSWORD`. I checked only that they are present; I never read or printed a value.
- **The keystore they point to:** `%USERPROFILE%\.rora-signing\rora-upload.jks`, created 2026-10-28 19:20Z, not in a repository.
- **Where it came from:** owner action G7 (`rora-coordinator/sweep/owner-actions.md` row 12, "DONE 29 Oct"). It was backed up offline on 10 Nov (row 198).
- **Never uploaded:** no record shows an AAB signed with it going to Play. Every earlier store AAB was a local, unsigned build.
- **The risk:** a user-scope variable is inherited by every process the owner's account starts, agents included. So this password has been visible to agent processes since 28 Oct. That is exactly what #2831's "the password never reaches an agent" rules out.
- **No effect on the build:** `build-play-aab.ps1` doesn't depend on these variables. It clears every `RORA_*` variable in its own process before building, signs only with the key it is given, and removes the signing variables at the end.

**Owner decision (the coordinator asks):**
- **(Recommended) a new key, as #2831 planned.** Run both helpers (§5, path B). Then delete the four user variables (§5, step 3).
  - The new password never exists in any environment except the helper's own process, for the length of one build.
  - The 28 Oct keystore can stay as it is; it was never registered with Play.
- **Or keep the 28 Oct key** (already backed up). Skip helper 1 and run the build helper with `-KeyStore C:\Users\Joshua\.rora-signing\rora-upload.jks`, typing that key's password (§5, path A). Then delete the four user variables as well.

## 2. The build worktree
- **Path:** `C:\rw\play-2219`, detached at **main `865fab0b6`**.
  - That is `release/2.2.19z.7` = `8e4a50098` plus only its freeze record (`192b4315e`, `rora-frontend/phone-freeze.json`) and the release receipt doc.
  - `git diff 8e4a50098 865fab0b6` over `rora-frontend/src`, `public`, `android`, `ios`, `package*.json` and `shared` is empty: the app is byte for byte the tag's.
- **Why not the bare tag:** checked out at the tag itself, `phone:freeze-check` **FAILS**, because the tag still carries the 2.2.19z.5 record. At `865fab0b6` it **PASSES**: `PHONE UI FREEZE: PASS against release/2.2.19z.7 (8e4a50098b8c)`.
- **Set-up:** `rora-frontend/node_modules` is a junction to `C:\rw\main-b4\rora-frontend\node_modules`. The ignored `android/app/google-services.json` (FCM) was copied from `C:\rw\refine`.
- **State now:** clean (`git status` empty), with no `.aab` left in it.

## 3. The helpers (outside every repository; copies in the evidence folder)
| Helper | sha256 |
|---|---|
| `C:\Users\Joshua\rora-coordinator\refine\tools\make-upload-key.ps1` | `5cd50708f416ac059fa53830f2f16b4537d687efa95c91d30b8eac5e7effb739` |
| `C:\Users\Joshua\rora-coordinator\refine\tools\build-play-aab.ps1` | `9bcc90bfe36c667339d17f9e3f8b4e356c84b847de00303b3974d8728bc760f5` |

Both helpers run in PowerShell 7 (`pwsh`) and Windows PowerShell 5.1; both parse cleanly in each.

**`make-upload-key.ps1`**
- Writes `C:\Users\Joshua\rora-keys\rora-upload.jks` and creates the folder if it is missing.
- **Refuses to overwrite** an existing file, and refuses a folder inside a git repository.
- keytool from Corretto (`jdk25.0.3_9`, else the newest Corretto, the Rora JDK 21, then PATH).
- PKCS12, alias `rora-upload`, RSA 4096, 10000 days, `-dname "CN=Rora"`.
- Asks for the password twice (`Read-Host -AsSecureString`). It requires the two to be identical (case-sensitive) and at least 8 characters.
- Hands the password to keytool through a variable in its own process (`-storepass:env`), never on a command line. It removes that variable, zeroes the plain-text copy and clears memory at the end.
- Prints only the path, the alias and the upload certificate's SHA-256, then "Back up this file and its password (USB or a password manager)."

**`build-play-aab.ps1`**
- **Before asking for the password, it checks:**
  - the worktree exists and its path has no spaces;
  - it is at `865fab0b6` and clean;
  - the keystore exists;
  - Android Studio isn't running;
  - bundletool is available (from the Gradle cache).
- **The password:** asked once. It is checked against the keystore (keytool) before the long build.
- **The build:** the steps of `release.mjs --android-bundle`, run directly. On Windows, `release.mjs` calls `gradlew` without `.bat`, so it can't run there as is.
  - `phone:freeze-check`, `scripts/mobile/build.mjs` (release profile 2.2.19 / 2219, placeholders off), Capacitor sync (checking the synced entry is the fresh one), then `gradlew.bat bundleRelease --no-daemon --no-configuration-cache -Pkotlin.compiler.execution.strategy=in-process`.
  - `RORA_ANDROID_KEYSTORE` / `_KEYSTORE_PASSWORD` / `_KEY_ALIAS` / `_KEY_PASSWORD` and `RORA_REQUIRE_SIGNING=1` exist only around the Gradle run, in its own process. No Gradle or Kotlin daemon is left holding them, and `gradlew --stop` runs at the end anyway.
- **All build output goes to a log beside the AAB**, never to the screen.
- **Checks on the AAB itself:**
  - signed by the upload key (`jarsigner -verify`, and the signer certificate's SHA-256 equals the keystore's);
  - package `com.rorasocial.app`, versionCode 2219, versionName 2.2.19;
  - minSdk 24, targetSdk 36;
  - no `com.google.android.gms.permission.AD_ID`;
  - `FOREGROUND_SERVICE_MICROPHONE` present;
  - phone entry `index-CD6VQJ1y.js` packaged;
  - the repo's artifact inspector (`verifyArtifact.mjs`: 16 KB-aligned native libraries, web assets equal to the built bundle, no forbidden data).
- **Only if every check passes**, it copies the AAB to `C:\Users\Joshua\rora-keys\play-upload\rora-2.2.19-2219.aab` and prints the path, size, SHA-256 and the PASS lines. Otherwise nothing is copied and it exits 1.

## 4. Dry run with a throwaway key (my own process; never the owner's)
Method: a harness (`dryrun.ps1`, copy in the evidence with the test password masked) ran the two real helpers unchanged. A test function answered `Read-Host` with a throwaway password, and every path was under `C:\rw\play-dry`. `C:\Users\Joshua\rora-keys` was never created or touched.

| Case | pwsh 7 | Windows PowerShell 5.1 |
|---|---|---|
| Key: the two passwords differ | exit 4, no file | exit 4, no file |
| Key: shorter than 8 | exit 4, no file | exit 4, no file |
| Key: create | exit 0; prints path, alias, SHA-256 `54:54:1E:…:CC:9A` | exit 0 (second throwaway key) |
| Key: exists already | exit 2, file unchanged (same hash), no password asked | the same |
| Key: path inside a repo (`C:\rw\refine\…`) | exit 2, nothing written | the same |
| AAB: wrong password | exit 4 before any build; no signing variables left | the same |
| AAB: full build | **exit 0, all 8 checks PASS** (below) | not run (the same code path as 7 up to the build) |

**Full build** (`dryrun-full-build.out`):
- The phone freeze check passed against release/2.2.19z.7.
- Gradle: `BUILD SUCCESSFUL in 3m 4s`; the whole run took about 6 minutes.
- The AAB was 15,944,115 bytes, sha256 `47FEE0F8…FA20EB` (a throwaway-signed artifact, now deleted).
- All 8 checks PASS: signer, package and version, SDK levels, no AD_ID, FOREGROUND_SERVICE_MICROPHONE, entry `index-CD6VQJ1y.js`, and the inspector (4 native libraries 16 KB aligned, 0 issues).

**Independent re-check** (outside the helper):
- `keytool -printcert -jarfile`: owner `CN=Rora`, RSA 4096, SHA384withRSA, valid until 2054, SHA-256 equal to the throwaway keystore's.
- bundletool `dump manifest`: versionCode 2219, versionName 2.2.19, minSdk 24, targetSdk 36. Permissions: ACCESS_NETWORK_STATE, BLUETOOTH, CAMERA, FOREGROUND_SERVICE, FOREGROUND_SERVICE_MICROPHONE, INTERNET, MODIFY_AUDIO_SETTINGS, POST_NOTIFICATIONS, RECORD_AUDIO, VIBRATE, WAKE_LOCK, c2dm RECEIVE: 12 listed by my case-sensitive grep, against 13 counted by the helper. **No AD_ID.**
- After each helper returned, the harness process held **0** signing or password variables. The 4 seen during the key cases are the user-scope ones from §1, which that helper doesn't touch.
- **Was the password written anywhere?** I searched for the throwaway password with plain `grep`, ignored files included.
  - **0 hits** in `C:\rw\play-2219\rora-frontend\android` (all build output and `.gradle`), `dist-mobile`, `.cache`, the dry-run folder (log included), `~\.gradle\daemon` and `~\.android`.
  - A sweep of the whole `%TEMP%` was **not completed**: it is too large; the search was stopped after 15 minutes.
- **No Java process left by the build:** the only Java process running started on 22 Nov.

**Cleanup:**
- Deleted: both throwaway keystores, the AAB, the log and the harness folder.
- Also deleted: `app-release.aab` and `intermediary-bundle.aab` in the worktree's build folder.
- The worktree is clean.

## 5. The owner's commands
Type these in your own PowerShell window, not through Claude Code: no `!` prefix, nothing pasted into an agent.

**Path B (recommended: a new upload key)**
1. `pwsh -File C:\Users\Joshua\rora-coordinator\refine\tools\make-upload-key.ps1`
   - Choose and type a password twice. Note the printed upload certificate SHA-256.
   - **Back up** `C:\Users\Joshua\rora-keys\rora-upload.jks` and its password before going on.
2. `pwsh -File C:\Users\Joshua\rora-coordinator\refine\tools\build-play-aab.ps1`
   - Type the same password once. It takes about 6–10 minutes; leave the laptop awake and plugged in.
   - When every line says PASS, upload `C:\Users\Joshua\rora-keys\play-upload\rora-2.2.19-2219.aab` to the closed-testing track.
3. Remove the old plain-text variables. This is your laptop's own setting; no agent changes it:
   `foreach ($n in 'RORA_ANDROID_KEYSTORE','RORA_ANDROID_KEYSTORE_PASSWORD','RORA_ANDROID_KEY_ALIAS','RORA_ANDROID_KEY_PASSWORD') { [Environment]::SetEnvironmentVariable($n, $null, 'User') }`
   Windows opened after this no longer have them.

**Path A (keep the 28 Oct key)**
- Skip step 1.
- In step 2 run: `pwsh -File C:\Users\Joshua\rora-coordinator\refine\tools\build-play-aab.ps1 -KeyStore C:\Users\Joshua\.rora-signing\rora-upload.jks`, with that key's password.
- Then run step 3.

**Between and around the helpers:**
- **Android Studio:** close it before step 2; the helper stops if it's running.
- **The worktree:** don't edit or switch `C:\rw\play-2219`; the helper refuses any commit other than `865fab0b6` and any local change. No agent builds there.
- **If a check FAILS:** nothing is copied for upload. The screen names the check, and the log is `C:\Users\Joshua\rora-keys\play-upload\build-2.2.19-2219.log` (no secrets in it). Send the coordinator the check name, not the log.
- **Play Console:**
  - Keep Play App Signing (Google-managed app signing key, the default for a new app).
  - The first upload registers this upload key. Play Console › App integrity › App signing shows the upload certificate SHA-256, which should equal the one helper 1 printed.
  - A lost upload key can be reset there; the app signing key stays with Google.
- **If `pwsh` isn't available:** use `powershell -ExecutionPolicy Bypass -File <same path>` (Windows PowerShell 5.1, tested).

## Evidence
`C:\rw\refine\docs\reports\play-upload-helpers-2026-11-25-evidence\`:
- `make-upload-key.ps1` and `build-play-aab.ps1` (copies, hashes above)
- `dryrun.ps1` (the harness, test password masked)
- `dryrun-full-build.out` (the full-build run's screen output)
