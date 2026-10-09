# C7 Android revision 2 — installation and preflight

## Owner/coordinator result

**C7_ANDROID_INSTALLED: pr-12, exact R revision 2. Installation and non-interfering preflight PASS.** Account 30, the session, both existing drafts and the debug signer were retained. Installed APK bytes match the built artifact. First launch initialized the durable journal with the same draft data and no unexpected recovery send. The ten affected physical reruns have measurement methods prepared; they have not been certified by this installation.

Authoritative receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-install.json` on guarded branch `android/phase8b-device-testing`. Evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r2/`. This report supplements the earlier C7 report and preserves its R1 installation and live-case evidence.

## Exact source and artifact

| Identity | Value |
| --- | --- |
| Candidate revision | 2, current and non-superseded at build/install/publication checks |
| Built R | `1605270d40847ee95a9d9c869b7c0fa3496cd683` |
| Client C | `caf423b2f4fd4d6ab202467500c793b26f311a9c` |
| Combined frontend tree | `21f1ab9f43597c8418f3456e8425e307145f4cd1` |
| Client frontend tree | `c43f4b6af183179ccd8f2703d412b3c85bf73e14` |
| Matching iMac review | PASS at `fa7ffa1ba6f0d05cfb294c2de3771b2703b07ca3` |
| Build identifier | `pr-12` |
| APK | `C:/rw/c7-artifacts/pr-12/app-debug.apk` (25,054,814 bytes) |
| APK SHA-256 | `2662c7b8ef3f7987fdd8ab810c8c43ec9ea2fe2005b1ec480d582800c4747173` |
| Debug signer SHA-256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Package/version | `com.rorasocial.app`, 1.0.0 (2), debuggable |
| Worktree | `C:/rw/c7r2`, detached at exact R, tracked files clean |

The current server receipt was fetched at meaningful handoffs, rather than polled. Its full identities, revision, current/non-superseded flags and iOS review were verified. The later receipt branch tip was never used as build source. `current-before-install.json` and `current-before-publication.json` identify those documentation heads.

The sole frontend difference between C and R is the documented `src/main/contracts/savedSubmissionsLive.test.mjs` correction. Application runtime is identical to reviewed C; the receipt nevertheless records R's actual combined tree. Both accepted backend fixes are retained. The backend tree equals the deployed R1 backend. All three Vercel Git deployment guards remain false. This publication changes documentation and preparation tools only.

## Build and in-place installation

The repaired, separate build and install helpers were used with explicit source root, full expected SHA, artifact root and build identifier. Node 24.11.1, JDK 21.0.12.1+1 and Android SDK 36 were used with the established release origins/debug signing profile. No production configuration was changed.

- The initial `pr-11` build stopped because the fresh worktree lacked the ignored local `android/app/google-services.json`. The exact existing local configuration was copied from `C:/rw/c7r1`; equality was checked without exporting its contents. No tracked file changed. `pr11-gradle-failure.log` preserves this routine build failure. Nothing from pr-11 was installed.
- A new identifier, **pr-12**, was used for the successful build: `21:01:39.3123570Z` through `21:03:36.3077204Z` on 2026-10-09. Mobile compilation, private-data-plane bundle checks and Gradle debug assembly passed. The bundle check inspected 67 text assets with no forbidden findings. Existing size/deprecation warnings remain in the logs.
- Artifact verification found all 159 packaged web files identical to exact-R synced files. Their manifest digest is `9716e16b0ac2b0771bb7fbdd1c4d6736c530c49f0b2e6685d5431c49ddc432ad`.
- Before installation, the helper pulled the installed pr-10 APK, confirmed its expected hash `230d1254205e632bf208b43250e8f4bce3ade3024583fc8a40cf747a275ab4b8`, and verified the same signer as pr-12.
- At **2026-10-09T21:04:20.8765018Z**, separate install mode completed `adb -s R5GL54K932P install -r`. It then pulled the installed APK and verified its full bytes against pr-12. No uninstall or data clear occurred.

Evidence: `build-receipt.json`, `install-receipt.json`, `signer-precheck.json`, successful build logs and `preflight-verification.json`. Existing worktrees and the owner's uncommitted parking/settings work were preserved.

## Data preservation and actual migration

The preinstall probe recorded counts, hashed keys/values and session fingerprints, without exporting credentials or draft contents. Two asynchronous attempts while the WebView was backgrounded timed out; those incomplete captures are retained as `before-install.json` and `before-storage.json`, and are not used as passes. A synchronous background snapshot established a closed conversation and zero actions before safely foregrounding the profile for the identity/database read. The working probe is `preflight.mjs`.

| Check | Before pr-12 | After first launch | Result |
| --- | --- | --- | --- |
| Account | 30 | 30, `/me` HTTP 200 | PASS |
| Session | Hashed cookie fingerprint | Same fingerprint | PASS |
| Draft rows | 2 | 2, same per-row values | PASS |
| Action rows | 0 | 0 | PASS for actual existing data |
| First install time | 2026-10-01 13:54:26, device time | Unchanged | PASS |
| Durable recovery DB | Absent | Present with committed `journal/current` | PASS |
| Committed journal contents | Legacy journal | Exact same raw and draft hashes | PASS |

Legacy journal SHA-256: `0ad28b2fb9d061124578b87ae3145e089523bfed1e247851dbf2826498a1abf4`.

Draft-values SHA-256: `a31224c3d0f8e3ad72e46fce2b283019776fd3eba451f0ffaa8215f1a2d3e09a`.

**Coverage limit:** no pending action existed. Pending-operation migration is **NOT RUN**, and no historical or synthetic pending operation was manufactured on the phone. The actual migration transaction's completion time was not instrumented; this preflight proves committed matching contents and startup/hydration, not a timed force-stop boundary. Account reset/switch behavior is also outside this installation scope.

## First-launch preflight

Normal launch was requested at **21:04:32.410Z**. Android reported a 1,314 ms cold launch and 1,322 ms wait. The scoped observer attached at **21:04:34.141Z**, while the document was still loading with zero recorded resources; verification finished at **21:04:41.030Z**.

- Native Android shell loaded at `/profile/mr.jj`, online, with conversation closed and account 30 retained.
- Loaded entry `/assets/index-B8u4Z57v.js` has SHA-256 `ff3a2910dd2b10e5e0ed7115cd7a58fe8dd664feb3f139f75c8ddbda3ea9501a`, equal to that entry in the installed APK.
- Legacy data migrated into `rora.recovery.durable.v1`; committed raw journal and row hashes matched. No action appeared.
- No message-send, operation or thread request was observed in the bounded startup network/resource evidence. No runtime error was observed. Ordinary lifecycle traffic, including push registration, occurred; this is not a claim of zero network writes.
- Temporary DevTools forwards were removed, and the phone was returned to Home. Final read-only cleanup check found the Samsung launcher resumed and no ADB forwards. No live watcher or checkpoint instrument was left running.
- A fresh API health check at **21:11:54.2048873Z** returned HTTP 200, status `ok`, deployed R1 `b4642c052118e47f296f9373b494e0deb673d1ae`; Supabase, session store and Redis were healthy. This is compatible backend health, not an R2 website release or new live media acceptance.

## Prepared measurement methods

The companion [measurement guide](codex-c7-android-r2-measurement-2026-10-09.md) defines all ten affected reruns and their evidence boundaries. `checkpoint-observer.mjs` is inactive unless explicitly called. Its optional gate pauses the application callback **after a real strict transaction completes**; it never treats put success or localStorage readback as acknowledgement. It records original operation identity, state, attempts, snapshot hash and browser/controller timing. Historical operations are excluded.

Preparation was verified with actual R2 recovery/action modules in a disposable persistent Chromium profile, on localhost with external traffic blocked. No phone or production traffic was used. `measurement-proof-final.json` records:

- Strict preparation commit at **21:08:25.439Z**, controller receipt and process-stop request at **21:08:25.445Z**, process-stop command exit at **21:08:25.758Z**. Controller acknowledgement to stop request was 0 ms; request to command exit was 313 ms. There was no deliberate persistence wait.
- Reopen recovered the exact synthetic operation ID and snapshot hash, pending with zero attempts; zero POSTs occurred.
- Aborting after successful put produced an abort observation and failed flush, without a false commit acknowledgement.
- Real removal subsequently produced a strict committed-absence observation and no remaining row. This isolated preparation check does not certify Android deletion across restart.

This proves the prepared measurement seam and its failure classification in desktop Chromium. Native instrumentation compatibility, Android force-stop timing and revised-phone recovery/duplicate prevention remain physical reruns. Gated measurements will explicitly state that the application continuation was held. A delayed observation will not be described as an immediate stop at the database boundary. No baseline suites were repeated for this installation.

## Remaining scope and handoff

**Completed:** exact-R build, current receipt checks, signer/artifact verification, data-preserving installation, existing-data migration/hydration, account/shell preflight, isolated measurement preparation and guarded receipt publication.

**Partially covered:** R-MIG — startup and the two real draft rows passed. Pending-action migration and any account boundary/abrupt-reopen component remain unrun.

**NOT RUN on pr-12:** R-PREP, R-ATTEMPT, R-REPLY, R-REMOVE, R-OWN, R-COLD, R-BACK, R-JUMP and R-EDIT. Carry earlier source/iMac passes as source evidence only. Physical certification of the revised runtime remains pending.

Photo312 / operation7cd04a94 / event1917 remains closed using its original native notification, observation and tap proof. Banner/sound/vibration were not separately certified. Operations0947aa67 and20dcb1ce will not be replayed. Incoming video and remaining camera/accessibility/call/export checks stay queued for the coordinated window; counterpart actions go through the owner. A4/A8/A9, privileged moderation and exact-session/account changes remain C7-S scope.

No runtime correction, replacement candidate, new backend deployment or external blocker was needed for this installation. No new message, account switch, moderation action, live collector or production fault injection occurred. The next dependency is the coordinator's revised-candidate test-window cue. Android is installation-ready; Main/media and beta acceptance are not yet complete.
