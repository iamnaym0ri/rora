# Android R6 installation and preflight

**PASS: pr-17 installed in place at 2026-10-12T19:02:32.3855830Z.** Physical acceptance is recorded separately and was not inferred from this preflight.

## Identity

- R: `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7`
- C: `83cbad5a703c9b3f9600df0d21e36af24e942f06`
- Combined frontend: `98fae4b653b36f9c7a0b3886e22a026306d190ba`
- Root: `a97ac162fb932e3b850bc2cf71cd26cfadcd4589`
- Matching iMac review: `467d26e690a02f9f0de75a17d6afdc10ba056133`
- Current server publication: `a392ee021974c84f5fd2e289bee01677ac8a9739`
- Complete isolated checkout: C:/rw/c7r6; clean exact HEAD before/after build. The sole frontend difference from C is savedSubmissionsLive.test.mjs.
- APK: C:/rw/c7-artifacts/pr-17/app-debug.apk (25056750 bytes)
- APK SHA-256: `cd87bb06d493f1b35ee8c275756ceb476e2a6cf7ef29c170a42fb150ccb7603b`
- Signer SHA-256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`
- Loaded entry: `/assets/index-BWqkr7Q2.js`; SHA-256 `9afac1f5ad4b286b666c125e6874e2319dea5601e6549fc38f07527e2fb92d4c`.

## Safe boundary and preservation

The parked background WebView did not answer the bounded initial attach. Before resuming, a read-only native copy of its existing journal was parsed using [CCL Chromium Reader](https://github.com/cclgroupltd/ccl_chromium_reader) at ef840de30221c4d65bc96d2f4d9057e9ef2f526d. Only manifest-current tables/logs and the latest sequence for each key, including tombstones, were considered. Per-file repeats plus a whole-copy reread matched; the same background process stayed on Home. A subsequent live read confirmed account, zero pending operations and clean instrumentation. The private temporary copies were removed. This is fresh stored-state inspection, not a new durability stress proof.

Fresh disk state, live IDB reads before replacement and post-install hydration agree: account30, three original draft key/value hashes, zero actions. The session fingerprint and first-install time match. No historical operation or migration fixture was manufactured. No uninstall, storage clear, account switch or draft deletion occurred.

## Verification

- Repaired build helper used explicit SourceRoot/ExpectedSha and built only. Separate install helper verified artifact and installed signer, then used adb install -r.
- Pulled installed APK matches the artifact byte-for-byte, covering native and packaged web bytes. All 159 packaged web files match synced assets (manifest 4187cc35b90eb642921698cfa7a52ca63c6e4c3ad32e3116c53a8234d63c1729). Loaded entry matches this build.
- Main shell, account30 /me200, durable journal hydration and all3 drafts PASS. No observed send/action request or runtime exception. Ordinary authenticated lifecycle traffic occurred; this is not zero-network-write proof.
- Original settings preserved; no hooks installed; temporary CDP connections/forwards removed. At this preflight checkpoint the device was in the clean Main shell for the authorized physical sequence.
- Development debug signing is retained; distribution readiness is not certified.

## Authorization and next scope

Published assembly control holds device work pending a coordinator cue. The current explicit GO supplies that cue; it does not authorize production release, collectors or fresh traffic. Only the cued fullscreen Back/rapid Back and Look Into return journeys follow separately. No historical checklist restart. Initial pr-16 Gradle evaluation lacked the ignored local Firebase configuration and produced no installed artifact; the unchanged R5 configuration was copied before successful pr-17. Broader accessibility remains deferred. Photo312, Video323/event1928 and closed correlations remain carried without replay.

## Records

- Current receipt: docs/mobile/product-readiness/c7-2026-10-08/android-install.json
- Archived R5 receipt: docs/mobile/product-readiness/c7-2026-10-08/history/android-install-revision-5.json
- Evidence/scripts/build logs: docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r6
- Source verification, background-disk-boundary, before-install, immediate-before-install, after-install, install-receipt and preflight-verification JSON provide the independent checkpoints.

The subsequent corrected journeys and final safe handoff are recorded separately in `codex-c7-android-r6-journeys-2026-10-12.md` and `android-r6-journeys.json`. They do not change this artifact/source identity or promote preflight into overall acceptance.
