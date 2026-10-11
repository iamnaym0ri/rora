# C7 R5 — Android reconciliation and journey acceptance

**Android installation/preflight PASS is independently reconciled for exact R5/pr-15. Physical acceptance is partial:14 scoped PASS,2 FAIL,6 NOT_RUN groups. Overall affected acceptance is not PASS.** Both findings remain open without invalidating the unrelated passes. R5 remains the current candidate; no successor has been assembled.

Published Android source records were read at `b0e8b60aa9028d4bd4ba8a1e2f9c9e30e13ccc13` on `android/phase8b-device-testing`. Current server parent/control is `b789bd4fb3dee27d521d69ce8648deb0f139fb10`. Candidate R `73e1f01db954f3ff482d79ee545d76d8c688e412`, C `afe687f6a2f644bf8d8d277c134998f3ec97de11`, frontend `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a`, root `e5e09ad760ffc5973eda6542b2f5c6df4bce6743` all match. The earlier assembly-only note in the install evidence is historical; the subsequent coordinator GO and published current control authorized the transition. No identity/control mismatch was found.

## Installation and data preservation

pr-15 replaced pr-14/R4 in place at **2026-10-11T18:25:48.7506273Z**; preflight passed at **2026-10-11T18:27:17.553Z**. APK SHA-256 `af1e7e59651b5a946c01f0d9eef3dcda199e18ede7034993d897efa64cca71d6`; existing signer `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`. All159 packaged web files match the platform's synced assets; manifest `e11acdbd1a0707b881821afb13196dce720f00b52299249ba0a4812ceec05a52`. Loaded entry `/assets/index-a83THYVN.js` hashes to `9c730994253b39d733e6dbff9acb40eaa25bc0c602faf61dadfc2f6a2d0bf8bf` and matches its own package.

Stopped-app storage, live before replacement, immediate-before replacement and after-install checkpoints agree: account30, same session/first-install time, all **three** draft key/value hashes and **zero** action rows. Signer and prior APK identity match the retained R4 proof. No uninstall/data clear occurred. Android reports a complete pulled installed APK byte match, including native/web bytes; server reconciled the published evidence and did not access the phone, download/rehash the APK or independently verify native device bytes. Existing debug signing does not certify distribution. Bounded startup observed no unexpected recovery send/action or runtime exception; this is not a continuous server audit.

Original R4 receipts remain unchanged. Exact R5 installation and physical receipts are separately retained at `docs/mobile/product-readiness/c7-2026-10-08/android-install.json` and `android-r5-physical.json`, with archived copies. Last verified iPhone state remains R4/account28; no R5 installation or physical completion is inferred from Android.

## Physical scope and safe handoff

Android window **2026-10-11 20:02:52.979–20:23:41.069 UTC**. Actual fontScale1.0, accessibility off,384×832 CSS viewport,DPR2.8125 and auto-rotate1. Owner visual/rotation/pinch observations remain distinct from controller coordinate gestures, geometry, durable-read records and report transcription timestamps.

The compact [journey coverage map](../mobile/product-readiness/c7-2026-10-08/journey-coverage.md) retains all22 case groups and their boundaries. Confirmed passes include portrait/lifecycle and native cancellation returns, fullscreen portrait expansion, normal-size inbox/six filters/safe list interactions, existing-name Look Into/Info and composer focus, ordinary Main and legacy Look Into Edit-Cancel, actual-device pinch/double-tap and ordinary gesture interactions, offline/Retry recovery and cleanup.

Limits remain: native Look Into editor fixture and continuous-IME/tight-scroller path not run; normal action menus closed the IME before Edit. Existing name does not certify extreme names. No invitation/live nested-action proof. Actual font1.0 does not certify enlarged text/accessibility. File/photo commands resolved to Photo Picker; DocumentsUI was not separately certified. Fullscreen exit button/inline playback were not re-certified by the Back case. Source/mock503/rate-limit proof remains separate from phone behavior.

Cleanup independently matches the fresh resumed-window baseline: account30/session and three draft hashes preserved,0 actions,0 attachments/editors/hooks/fullscreen, empty forwards, network restored, phone Home and app last Main Feed. **Auto-rotate1 was the owner's fresh resumed-window choice**; the older installation/wait value0 is not the cleanup comparison baseline. Normal focus reordered rows without changing their contents. Safe handoff is accepted.

## Open findings and repair path

One [findings ledger](../mobile/product-readiness/c7-2026-10-08/findings-ledger.json) records expected behavior,reproduction,root-cause status,affected surfaces and required closure evidence for:

1. **ANDROID-R5-FULLSCREEN-BACK:** first system Back changes conversation thread→list while `fullscreenElement` stays VIDEO with0×0 bounds. Portrait expansion remains PASS. This is a dismissal-order/state-cleanup failure, not evidence that a visible fullscreen overlay remained stuck above the list. Published NativePlatformBridge inspection is a repair lead; complete native cause proof remains with Android. The relevant R4/R5 source is identical, so this is not established as an R5 regression.
2. **C7-R5-LOOKINTO-VERSE-RETURN:** settled Verse detail is history3; first Back reaches Verse inbox/history2, and subsequent Back reaches Main/history1 with `dms/list`, losing the starting `lookInto/thread` context. The generic RETURNS_LIST result label must not collapse those two Back steps. Missing return snapshot is a published source lead, not completed cause proof. Display names differ, but destination thread identity was not separately captured: **wrong-thread navigation is unproved** and must be distinguished from self/peer label mapping.

Android owns isolated cause/adjacent-behavior investigation and confirmed scoped corrections, preserving negative controls. iMac reviews the exact successor and checks applicable return/fullscreen paths. Server waits for a coherent reviewed repair batch; no runtime source, installed candidate or candidate revision changes in this reconciliation. Batch related fixes; do not create a candidate cycle for each cosmetic observation. Owner retries meaningful repaired journeys while agents perform deeper technical checks.

## iPhone and current authority

Android's accepted safe handoff satisfies only the ordering dependency. iMac may proceed under its existing exact-R5 authority once the owner confirms connected/unlocked and the fresh safe-boundary checks succeed, preserving account28/signing/session/both drafts. It publishes its own install/preflight and separate physical results. Start with actual iOS27 portrait behavior; source/typecheck proof does not close it. Unaffected iPhone checks need not wait for every Android failure to be repaired.

Current control preserves the already-authorized no-send subset. The journey method creates **no** new send,call,live inbox/shared-fixture mutation,recovery fault or measurement window. Watcher remains inactive; no SERVER_WATCH_READY. No provider diagnosis or repeated source/browser validation occurred. Main/production remain held; automatic deployments disabled. No deployment/configuration/migration/APNs change.

Photo312/event1917, Video323/event1928, all closed server correlations and earlier scoped core proof carry without replay. Never replay0947aa67 or20dcb1ce. Missing/deferred fixtures, broader accessibility, measured arrivals/recovery, calls, Edit Save/live inbox and server A4/A8/A9/account-session obligations retain their existing owners/authority. The audience-daily exception stays separate.

## Evidence verification

Server fetched and Git-blob/SHA-256 checked **47 published text records** (two receipts,two reports,43 supporting records). Independently matched **9** downloaded install-manifest entries and **34** physical-manifest entries. Counts, draft hashes, artifact/signing/source identities, preflight, cleanup and first/subsequent-Back fields were reconciled. Screenshots/APK and unselected large captures were not independently rehashed or physically observed here; original remote paths/publication are retained. Owner observations are relayed evidence, not server observations. No message bodies or credentials are added to the reconciliation summary.

Evidence: [reconciliation.json](codex-c7-server-android-r5-reconciliation-2026-10-11-evidence/reconciliation.json), [published-evidence-verification.json](codex-c7-server-android-r5-reconciliation-2026-10-11-evidence/published-evidence-verification.json). Canonical current results: `docs/mobile/product-readiness/c7-2026-10-08/server-acceptance-status.json`; control and per-device state are adjacent. R5 ready receipt, server-live R1, prior core record and inactive recovery plan remain byte-for-byte unchanged.
