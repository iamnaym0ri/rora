# Android release 2.2.13 install receipt

Execution `android-mwa3wxqr-unuiw`, task `android-release`, completed 2026-11-10 UTC. Release **c1e0562f607591bb36cc0bd63363f01a8894f86e** was fetched from `origin/server/platform-sweep-2213-r`, built at that exact HEAD, and installed once in place on the A16. Authorization: release-source #2382, deploy-verified #2385, standing phone terms #2122 and this turn's launch-only coordinator note.

## Outcome and identity

- `com.rorasocial.app`, version `1.0.0`, code `2`, ordinary development signing. Both relay build/install gates allowed the actions. No Play artifact or store-signing claim.
- APK: `C:/rw/main-b4/output/release2213-install/rora-c1e0562f-debug.apk`, 25,116,760 bytes; SHA-256 **0e647eb490f7f0023a772de4d7c06eb007e92685de1a29f21d713ba718d54d13**. The APK pulled from the phone after installation has the same hash.
- Certificate SHA-256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, identical to the previously installed owner-direct build.
- Exact release frontend tree `6fd85b5415ff7676d08da61e682a1f1444a005bf`. It carries the owner-direct 2.2.10–2.2.12 fixes and the approved r11 test pin. No product changes were authored in this turn.
- Previously installed APK `8f9e115def18f892b28e7ed90a31ec48efc7e9c27ad947d38e3934ed307c1d97` matched the coordinator's stated build. Its entry `index-DVpn6WuL.js` contained Privacy r10 and no r11. The release changes shared legal build inputs, so the existing artifact could not stand as the exact release artifact. The new installed entry is `index-DzlDWcR1.js`, matching the built bundle with Privacy r11.

## Build and packaged-manifest evidence

Exact-lock dependency installation succeeded: backend 301 packages and frontend 287 packages. The ordinary guarded mobile build passed operations 18/18, freeze 9813/9813, legal integrity and the private-data guard (69 text assets, zero forbidden findings). `assembleDebug` passed 277 tasks: 187 executed, 90 up-to-date. All 154 packaged web assets match the fresh `dist-mobile` output. Artifact inspection found zero issues; native libraries pass 16 KB alignment checks. Four ignored preview files were temporarily moved within the workspace cache, then restored byte-for-byte; no preview/harness entries entered the APK. Product files and lockfiles stayed unchanged.

`aapt2 dump xmltree` on the **built APK** confirms `com.rorasocial.trial.CallService`, `exported=false`, and `foregroundServiceType=0x00000080` (microphone), plus `android.permission.FOREGROUND_SERVICE_MICROPHONE`. This establishes packaging, not operation of a live foreground call. The installed APK equals this inspected artifact.

Two tooling corrections are recorded without attributing them to the product: the first Windows PowerShell 5 wrapper treated npm's existing Node-engine warning as a terminating error before compilation; PowerShell 7 completed the pipeline. The initial evidence parser expected unpadded hex, then was corrected to read aapt2's numeric `0x00000080` and literal `false`. No APK rebuild was needed for that parser correction. Existing deprecation/chunk-size/font warnings remain warnings; no guard was disabled.

## Preservation and launch observations

The phone was freshly inspected unlocked, idle on Main, with no keyboard, call screen or prompt. The exclusive holder was `android-managed PLATFORM-SWEEP android-mwa3wxqr-unuiw`.

All five reads—before build, immediately before install, after launch, after Aesthetic, and after return to Main—show account **30**, **5 drafts, 1 saved action, 0 mutations**. Every row hash and the working/durable journal hash are identical: `3422afa424fda76c8d1b298d65dd4e6ce559bc82b1beb72d0615cfda44ff4c9b`. No saved action was replayed. No storage mutation, uninstall, clear, logout, account switch, network or device-setting change occurred. The earlier 2.2.9 draft-expiry observation is historical; this turn has full before/after equality.

One `adb install -r` succeeded at 03:14:58Z. Launcher intent opened Main feed as account 30. Four freshly located native navigation taps opened Verse Hub, entered the already-joined Aesthetic Verse, exited it and returned to Main. Aesthetic loaded 24 cards and 24 image elements at the recorded sample. No post focus, social action, upload, report or call was performed. Normal passive entry/view telemetry may run during these requested loads.

Rora PID 9202 remained stable during the launch check; its crash buffer contained zero lines/fatal entries. Final surface is `/main/feed`, account 30, no dialog. Lock released at 03:16Z; final status has no ADB forwards. Screenshots remain local under `output/release2213-install/` and are not published.

## Status and limits

PS-3.11 gains the exact-release Android install/launch receipt and remains in_progress pending reconciliation. PS-3.25 gains the packaged CallService evidence; calls are owner-tested, and no audio, camera, permission or background-call proof is claimed here. PS-REL-2213 belongs to the server for reconciliation. PS-4.03 stays separate: this is an ordinary development APK. Play's foreground-service microphone declaration remains owner work. Prior iMac 781/782/783 review and owner-call observations carry with their original limits; they were not repeated.

MAIN UI TOUCHED: none authored; the approved release client was installed unchanged. BOUND FILES FINAL: yes. SWEEP-SOCIAL ledger delta: zero. Skills used: `rora-android-phone` at `C:/Users/Joshua/.codex/skills/rora-android-phone/SKILL.md`. No production action, deploy, environment change, migration or user email. No owner acceptance is inferred.

The managed worktree returned to `android/platform-sweep-226` after building on a local `android/platform-sweep-2213-install` branch at exact R. All 40 inherited untracked status rows were preserved. This documentation checkpoint is over `bba29c3a`; it does not incorporate the newer release product tree into the working branch. Future product work must consume the current release first.

Evidence: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release2213-install/install-receipt.json`, `artifact-verification.json`, `manifest.txt`, preservation snapshots, build summary, and source/workspace identity receipts. Raw build logs and screenshots remain local. Context: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md` at this containing checkpoint.
