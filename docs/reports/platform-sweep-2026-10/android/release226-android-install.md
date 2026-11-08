# Release 2.2.6 Android install receipt

Task `android-release` / `android-mw73mfym-gttii`, PLATFORM-SWEEP r4. Installed on 8 November 2026 UTC. Exact source **f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9** (#2198/#2201), whose client excluding iOS equals final client **6e479c01b10db7c0daae4db4b29c202fe7481ef8**. Owner phone terms #2122 and the coordinator's launch-only instruction apply. No owner acceptance or feature-test claim.

## Outcome

**Installed:** one successful `adb install -r`, ordinary development signing. The pulled installed APK exactly matches the built artifact. Main Feed was observed at `/main/feed`, signed in as account 30, with no crash observed; PID368 remained stable during the bounded observation.

**Launch limitation — PS-FUNC-ANDROID-485, open/P2:** the package update and launcher activation restored `/verse/broadr/feed` with “Not applied: That work is not available.” The preinstall route was `/main/feed`. Main Feed was reached by explicit safe navigation; a direct launch to Main Feed is **not verified**. Single installed observation; cause, reproducibility and whether this is inherited restored-intent behavior remain unknown. No speculative fix or repeat launch experiment. Coordinator source triage requested; the artifact installation is confirmed.

## Artifact and build

- APK: `C:/rw/main-b4/output/release226-install/rora-f8b758bf-debug.apk`, 25,116,760 bytes.
- SHA256: `7f8a198e3f3fcf7a96f052b5ac4c832e88c2a9b030f300b6327e3083ca0709da` (also the pulled installed APK).
- Package `com.rorasocial.app`; native version `1.0.0`, code `2`, the approved existing profile. Batch release label is 2.2.6.
- Android Debug signing, APK v2; certificate SHA256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`, matching the old installed app. This is not a Play upload-key build; PS-4.03 is unchanged.
- A16 SM-A166U, observed Android17; package update time `2026-11-07 18:45:58` device local.

Fetched R from origin and fast-forwarded the managed Android branch to R. Product input changes were absent; release client equality was verified. `check_go(android-build)` returned go. Exact-lock `npm ci`, process-local approved release profile, ordinary guarded `build:mobile`, `cap copy android`, `assembleDebug` all passed. No persisted or production environment change.

Command Panel isolation17/operations18/freeze9813 passed; legal357 bindings and activationAllowed=false; Vite/private-plane69textassets/9374443bytes/no forbidden references passed. Gradle277 tasks:180 executed97 up to date. Both lockfiles unchanged. Artifact verifier:154 embedded web assets match dist-mobile;4 aligned native libraries; no fixture/preview paths; issues empty. Pre-existing optional call-preview cache was moved aside for packaging and restored in finally; no old evidence was deleted. Nonfatal engine/deprecation build warnings remain in logs. Prior unit/browser/hosted source evidence carries without reruns.

`build-result.json` records the earlier build stage (`installed:false`). The subsequent authoritative result is `install-receipt.json`, `install.txt`, and the exact installed APK pull. The docs receipt commit is separate from installed R.

## Preservation and launch evidence

Initial USB unauthorized and a background WebView read timeout resolved before installation; preserved as historical evidence, not current blockers. Phone initially idle/unlocked at Android Home. Held exclusive lock `android PLATFORM-SWEEP android-mw73mfym-gttii`, foregrounded Rora and read account30 (`mr.jj`; historical `hack3r` label is stale). No account change.

Successful before read00:44:43Z and after read00:50:47Z: **7 drafts,1 saved action,0 mutations**, every row key/value hash identical. Durable and local working journal hash: `185333788d6a798ccd9999d22e8861261f9106613a42ae5aa583028fa2cfcc91`. Payloads/session/credentials were not recorded. Existing call-intent action dated `2026-11-07T04:39:59.194Z` was not replayed, opened, discarded or changed. `check_go(android-install)` returned go after fresh preservation; exactly one in-place upgrade succeeded. Old APK SHA256 `413d9412133e954bb06dc01d89df917f9e3734912f04c46b23a13b82419b6eb1`.

After the unexpected Reader restoration, Back did not exit. Open Verse menu, a menu swipe and Exit Verse returned to Main Verses; Feed reached Main Feed. One covered Exit tap was refused and caused no input; its owned forward was removed after verifying the PID mapping. Actual taps used fresh JS locations and native input. No call, permission or lock screen appeared. No call/post/send/upload, content mutation, destructive action, account switch, network change or feature test was attempted. No benign upload was performed because the coordinator explicitly limited this turn to launch.

Main Feed screenshot inspected locally; screenshots/APKs remain outside Git in output/release226-install. Receipt records the final screenshot hash. This certifies only signed-in preservation and bounded launch/navigation, not Feed/Verse/call/media feature correctness. At00:51:01Z restored initial Android Home and released lock. Final status: Rora process368 remains, no lock or adb forwards. Last observed Rora route Main Feed. No settings/diagnostics left altered.

## Register and handoff

PS-3.11 advances with the Android receipt and stays in_progress pending other phone/owner testing/reconciliation. New485 open as above. 472/473/476–481/750/754/755 retain source/fixture verdicts, not physical feature passes. Inherited fixture482/contrast483 remain carried. 484 correction passed exact combined CI at6e/#2185. No release-key/store/owner-acceptance claim.

MAIN UI TOUCHED:none. BOUND FILES FINAL:yes; no binding/product edit. SWEEP-SOCIAL delta0, no reversal owed. Skill:rora-android-phone (lock, preservation, native navigation, screenshots). No subagents. Three Vercel deployment guards false. No production action, migration, deploy, persisted environment change or user email.

Next: server consumes receipt bound to R; coordinator triages485 by source; owner tests both phones (calls each way, ring/vibration, permission prompts, speaker/headset). No agent repeats installation or starts feature tests. CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md at this containing docs receipt commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release226-android-install.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-install/install-receipt.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release226-install/
