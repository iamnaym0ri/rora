# Android R5 installation and preflight

**PASS: pr-15 installed in place at 2026-10-11T18:25:48.7506273Z.** Physical acceptance is recorded separately and was not inferred from this preflight.

## Identity

- R: `73e1f01db954f3ff482d79ee545d76d8c688e412`
- C: `afe687f6a2f644bf8d8d277c134998f3ec97de11`
- Combined frontend: `6c1ef2825fad1a171e7ba5045f145ecfc80eb62a`
- Root: `e5e09ad760ffc5973eda6542b2f5c6df4bce6743`
- Matching iMac review: `df84b5df1fe92b206a8ed593990f905a09188851`
- Current server publication: `a3e7e448829c73b51cfb1d7961e1b1b0cd182ee2`
- Complete isolated checkout: C:/rw/c7r5; clean exact HEAD before/after build. The sole frontend difference from C is savedSubmissionsLive.test.mjs.
- APK: C:/rw/c7-artifacts/pr-15/app-debug.apk (25055914 bytes)
- APK SHA-256: `af1e7e59651b5a946c01f0d9eef3dcda199e18ede7034993d897efa64cca71d6`
- Signer SHA-256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`
- Loaded entry: `/assets/index-a83THYVN.js`; SHA-256 `9c730994253b39d733e6dbff9acb40eaa25bc0c602faf61dadfc2f6a2d0bf8bf`.

## Safe boundary and preservation

The app was already stopped. Before launching, a read-only native copy of its existing journal was parsed using [CCL Chromium Reader](https://github.com/cclgroupltd/ccl_chromium_reader) at ef840de30221c4d65bc96d2f4d9057e9ef2f526d. Only manifest-current tables/logs and the latest sequence for each key, including tombstones, were considered. Each file was read twice and matched; the app remained stopped. The private temporary copies were removed. This is fresh stored-state inspection, not a new durability stress proof.

Fresh disk state, live IDB reads before replacement and post-install hydration agree: account30, three original draft key/value hashes, zero actions. The session fingerprint and first-install time match. No historical operation or migration fixture was manufactured. No uninstall, storage clear, account switch or draft deletion occurred.

## Verification

- Repaired build helper used explicit SourceRoot/ExpectedSha and built only. Separate install helper verified artifact and installed signer, then used adb install -r.
- Pulled installed APK matches the artifact byte-for-byte, covering native and packaged web bytes. All 159 packaged web files match synced assets (manifest e11acdbd1a0707b881821afb13196dce720f00b52299249ba0a4812ceec05a52). Loaded entry matches this build.
- Main shell, account30 /me200, durable journal hydration and all3 drafts PASS. No observed send/action request or runtime exception. Ordinary authenticated lifecycle traffic occurred; this is not zero-network-write proof.
- Original settings preserved; no hooks installed; temporary CDP connections/forwards removed. Device remains in the clean Main shell for the authorized physical sequence.
- Development debug signing is retained; distribution readiness is not certified.

## Authorization and next scope

Published assembly control holds device work pending a coordinator cue. The current explicit GO supplies that cue; it does not authorize production release, collectors or fresh traffic. Bounded portrait/native presentation, changed inbox/Look Into/zoom and cold-offline Retry checks follow separately. Broader accessibility remains deferred. Photo312, Video323/event1928 and closed correlations remain carried without replay.

## Records

- Current receipt: docs/mobile/product-readiness/c7-2026-10-08/android-install.json
- Archived R4 receipt: docs/mobile/product-readiness/c7-2026-10-08/history/android-install-revision-4.json
- Evidence/scripts/build logs: docs/reports/codex-c7-android-main-media-closure-2026-10-08-evidence/install-r5
- Source verification, stopped-app-boundary, before-install, immediate-before-install, after-install, install-receipt and preflight-verification JSON provide the independent checkpoints.
