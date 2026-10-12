# Android R6 — installation and corrected-journey handoff

**Installation/preflight PASS. The bounded Android corrected journeys PASS in the scopes below. Safe handoff to iPhone is complete.** No new application defect was confirmed. This is not overall beta acceptance, website alignment, or physical iOS approval.

## Exact installed candidate

| Item | Identity |
|---|---|
| Batch / revision / build | RORA-C7-20261008 / 6 / **pr-17** |
| Combined R | `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7` |
| Client C | `83cbad5a703c9b3f9600df0d21e36af24e942f06` |
| Combined root | `a97ac162fb932e3b850bc2cf71cd26cfadcd4589` |
| Combined frontend | `98fae4b653b36f9c7a0b3886e22a026306d190ba` |
| Matching iMac review | `467d26e690a02f9f0de75a17d6afdc10ba056133` |
| Ready publication | `a392ee021974c84f5fd2e289bee01677ac8a9739` |
| Handoff control checked afterward | `4e092331e3644bed96f8250c5e4e8c52366f7d51` — same current, non-superseded R6; device transition authorized |
| APK SHA256 | `cd87bb06d493f1b35ee8c275756ceb476e2a6cf7ef29c170a42fb150ccb7603b` |
| Existing debug signer SHA256 | `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556` |
| Loaded entry | `/assets/index-BWqkr7Q2.js`, SHA256 `9afac1f5ad4b286b666c125e6874e2319dea5601e6549fc38f07527e2fb92d4c` |
| Phone | Samsung A16 SM-A166U, Android16/API36, account30 |

Complete detached checkout `C:/rw/c7r6` materialized all12916 tracked paths, with sparse checkout disabled and clean tracked source. HEAD/root/frontend match the pins. Runtime equals reviewed C; the only frontend difference is retained `savedSubmissionsLive.test.mjs`. This was fetched from the published repository. No historical server cache, frontend reconstruction or documentation tip was built.

Separate installation record: `docs/reports/codex-c7-android-install-r6-2026-10-12.md`; current receipt `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`. Archived R5 receipt: `history/android-install-revision-5.json`. R5 physical evidence remains unchanged.

## Installation and preservation

The first attempt, pr-16, stopped during Gradle evaluation because the new isolated checkout lacked the ignored local Firebase file. It produced no installed artifact. The unchanged R5 Firebase configuration was copied with matching SHA256; successful pr-17 used the repaired build-only helper and explicit R. No runtime/configuration policy was changed to bypass the guard.

Initial background CDP attachment did not respond; **that failure was not counted as zero pending actions**. A fresh read-only disk inspection selected manifest-current LevelDB records, checked repeated file reads and the complete copy, and found matching current/legacy journals: three account30 drafts, zero actions. Private copies were removed. After resuming, fresh live IndexedDB completion, account30 `/me200`, session hash and instrumentation checks passed. Another live checkpoint immediately preceded replacement.

Installed in place at **2026-10-12T19:02:32.3855830Z**, replacing pr-15. No uninstall or storage clear. Pulled installed APK exactly matches the built artifact, including native bytes; all159 packaged web assets match synced assets. Post-install preflight completed **19:02:51.083 UTC**, confirming loaded entry, shell, account30, unchanged session/first-install time, identical three draft hashes, zero durable actions, no editor/attachment/hooks and no observed recovery send/action request. Existing debug signing is preserved; distribution signing remains uncertified.

## Corrected journeys

Device work used real ADB touch/key events, existing UI controls, read-only CDP geometry/state and bounded event capture. No new owner visual confirmation was requested or inferred; these are controller-observed device results. Main thread210 and the existing Look Into summary both reported unreadCount0 before opening. Existing video323 was reused for presentation only; its closed delivery/playback evidence was not replayed.

| Case | Result and exact scope | Evidence in `r6-journeys-20261012/` |
|---|---|---|
| Fullscreen → one system Back | **PASS.** Video323 exits actual DOM fullscreen; Main conversation stays open. VideoY206.055557px and scrollTop4272.355469 remain unchanged through another2.2s. Video was paused, readyState4. | `fullscreen-journey.json`, inline/entered/single-back PNGs |
| Rapid Back / subsequent navigation | **PASS, bounded observation.** Two sequential Android Back key events exit fullscreen and reach the conversation list. No trace sample shows list view while fullscreenElement remains set. | Same JSON, `trace` |
| Look Into → fully rendered Verse → explicit exit | **PASS.** Close the Verse conversation with its visible Back to Messages control, then Exit Aesthetic verse. Returns to the same Main Look Into conversation, target1 and reading anchor. | `lookinto-final-journey.json`, `explicitExit` |
| Look Into → fully rendered Verse → system Back | **PASS.** First Back closes the Verse DM detail; second returns to Main Look Into with conversation/target/reading position retained. | Same JSON, `verseBeforeBack`, `backSteps`, `systemBack` |
| Anchor and natural late layout | **PASS.** Anchor `41b63677-a0e9-43ef-b40f-81958e7519f4` stays at−85.299999px. On explicit return, content grows naturally from2392px to2601px while this offset remains identical. No injected media/height change. | Same JSON, after/settled captures |
| Jump / user takeover | **PASS.** Real Jump button reaches0.333374px from bottom. Subsequent real swipe moves away by322.466675px and is not pulled back after2.2s. | Same JSON, `jump`, `takeover`, `takeoverSettled` |
| Native Look Into channel/work renderers | **NOT_RUN.** Available device fixture is legacy Aesthetics; no replacement fixture created. These results do not certify native renderer coverage. | `fixture-check.json` |
| Fresh arrivals, actual OS reduced motion, iOS native presentation/pre-entry behavior | **NOT_RUN in this Android retry.** No fresh traffic or OS preference substitution. iPhone and future coordinated scopes remain separate. | Scope limitation |
| Cleanup and data/settings | **PASS.** Account30, same three draft key/value hashes, zero durable actions, no editor/attachment/fullscreen/hooks; original settings unchanged; Main Feed then Android Home. | `cleanup-final.json` |

Fullscreen case host window: **19:05:25.435–19:05:36.136 UTC**. Final settled Look Into case: **19:11:20.207–19:11:39.110 UTC**. Cleanup: **19:12:50.051–19:12:54.906 UTC**. Top-level boundaries use host time; page snapshots/event UTC use the phone's clock. They are not interchangeable submillisecond timing measurements. Rapid-Back trace reports the cleared DOM fullscreen state before list navigation was observed; the fullscreenchange callback follows the list mutation callback by0.4ms. This does not measure completion of the OS animation or independently prove every pending-promise timing branch.

### Identity and destination

Rendered Verse detail props independently identify thread `50a596f5-9edb-40b9-8550-f450a7908417`; the header shows `missMakim4`. Returned Main Look Into shows `iamnaym0ri`, active target key `target-aesthetics-1`. This agrees with the verified server mapping to counterpart subaccount1/account28 and self subaccount12. Different name precedence remains a separate UX finding. No wrong-thread or identity mutation is claimed.

### Retained incomplete probes and corrected setup

The initial Main return snapshot sampled the loading shell300ms after navigation and lacked rows; its settled snapshot already restored the expected anchor within0.36px. A subsequent probe wrongly required the transient thread query to remain in the URL; the actual Verse consumes it after resolving `/verse/aesthetics/messages`. Read-only rendered thread props verified the intended destination. These are measurement/setup assumptions, not confirmed runtime failures.

The Verse DM detail covers the topbar Exit control; the ordinary path is Back to Messages, then visible Exit. An attempted tap was refused by hit testing; no force-click bypass was used. A Main-only inspector also timed out on the Verse surface; its own temporary Node connection was stopped. Final retry waited for actual rendered content and used visible controls. A cleanup attempt similarly refused Feed behind the conversation; closing the conversation exposed the dock and final cleanup passed. Initial JSONs/scripts are retained, not rewritten as originally passing executions.

## Boundaries and remaining work

No sends, calls, uploads, Edit Save, inbox mutation controls, recovery faults, app source patches or extra installation occurred during these journeys. Ordinary authorized lifecycle and already-read conversation traffic did occur: presence, realtime subscription, Verse entry/event and read acknowledgements. No claim of zero HTTP writes is made. No persistent collector was started. The brief fullscreen event observer was removed; CDP sockets/forwards and temporary UI files were cleaned up. No screenshot of unrelated conversation content is included in the publication; a broader diagnostic screenshot is retained privately under the local artifact directory.

**Pre-entry displacement remains an explicit limit:** R6's source review and this Android DOM-fullscreen pass do not prove actual iOS27 native event ordering, launch appearance, video309 position retention or transition quality. iPhone must perform its own cued checks. If position shifts there, preserve the actual sequence and narrow defect; do not infer closure from these Android results.

Carry valid unchanged R5 and earlier proof, including Photo312, Video323/event1928 and recovery/correlation results. Never replay0947aa67 or20dcb1ce. Missing native renderers, other unrun acceptance and deferred accessibility remain explicit. No historical checklist restart.

**Coordinator next step:** reconcile Android's independent R6 install and scoped journey receipt, then continue iPhone's authorized turn. Android has no new blocker in this subset and needs no further owner phone action now. Main, production, website alignment and automatic-deployment settings remain held. Later owner-led Main/all-three-Recipe/Command Panel/website exploration follows its coordinated scope.

## Records

- Installation receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-install.json`
- Journey receipt: `docs/mobile/product-readiness/c7-2026-10-08/android-r6-journeys.json`
- Installation evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r6/`
- Journey evidence: `docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/r6-journeys-20261012/`
- Local APK: `C:/rw/c7-artifacts/pr-17/app-debug.apk`
- Publication branch: `android/phase8b-device-testing`; source R/C remain separate from the documentation head.
