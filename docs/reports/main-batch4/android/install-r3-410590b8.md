# MAIN-B4 Android R3 — built; installation blocked

**Resolved on owner retry a2:** [R3 installed receipt and preservation evidence](install-r3-resume.md). The record below describes the first attempt only.

Exact combined R3 **410590b876cda4a004462c2a02d66b242d098b1c** built successfully on 2026-10-17. Installation could not start: fresh ADB checks at **17:54:58Z** and **17:59:23Z** returned no connected devices. No phone state, session or draft inspection was possible. No installation or device mutation occurred.

Task `android-release`, execution `android-mvcp4i78-6nb2r`, JOSH-LAPTOP. [Machine-readable receipt](install-r3-410590b8.json). Private build logs and device-status evidence: `C:/Users/Joshua/.local/state/rora-device/evidence/main-b4-r3-410590b8`.

## Source and build

- Consumed combined source #308, deployment verification #310 and standing phone terms #43. Fetched exact R3 from the remote. Root tree is `ee28bce29e254d4884c2a14409ed23bf0e7be947`; frontend tree is `ea6427d40a061ae759d03bc673d8c7cb20278d56`.
- Direct Git comparisons confirm R3's frontend source, Android tree, package/lock/Capacitor configuration, backend, shared, infra and worker match R2 `4bc50183`. The only runtime delta is iOS `SceneDelegate.swift`. An initial comparison used the nonexistent `capacitor.config.json`; the corrected `.ts` comparison passed.
- `check_go(android-build)` returned GO. Built in new clean detached checkout `C:/rw/main-b4-r3-410590b8`, using the established build/artifact helpers unchanged. Existing dependencies, ignored Firebase client configuration and signing/profile were reused. The build checkout remains clean. No runtime source was changed.
- Command Panel contract **18/18**, freeze **9526/9526**, Vite mobile build, private-data-plane bundle guard, Capacitor sync and Gradle `clean assembleDebug` passed. Gradle executed 284 of 287 tasks. Existing bundle/font/flatDir/SDK/deprecation and native-symbol stripping warnings did not fail the build.
- The helper verified package `com.rorasocial.app`, version 1.0.0/code 2, signature and all **159** packaged web assets against the freshly synced assets. Build completed at **17:59:51Z**.

APK: `C:/Users/Joshua/.local/state/rora-device/evidence/main-b4-r3-410590b8/b4-r3-410590b8/app-debug.apk`, **25,107,770 bytes**.

- SHA256: `f73bda837b86864bab74016656e4059c4bd6f3d7276dea2cf5fff08d022ab486`
- Signer SHA256: `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`
- Asset aggregate SHA256: `41f257c8fadc2bacf930dfd8f5e6b40fa68939fc554020afe879883979ee2303`

The newly built APK is byte-identical to the recorded R2 APK. This agrees with the unchanged Android/web inputs; it does not replace the required R3 delivery receipt or fresh device checks.

## Preservation, observations and remaining work

The Samsung A16 `R5GL54K932P` was absent from ADB at both checks. Account, session, signing on the currently connected device, all drafts, pending journals, unlock state and active owner use could therefore not be freshly inspected. No device lock or diagnostic forwarding was acquired, no phone files were created, and no install gate was requested. The phone helper started the absent local ADB daemon during its first status check; no shared Codex service was touched.

**B4-01.12:** R3 build and source-equivalence checks pass; physical regression remains pending. Prior R2 observations and preservation evidence remain historical evidence in [DI2](install-r2-4bc50183.md). No new per-section, Android installed, iPhone, owner-acceptance or social-mutation claim is made. Other pinboard states are unchanged.

Server #310 verifies the unchanged backend dependencies against deployed R2 and carries the operator's 50 MB prerequisites. This turn did not change or independently probe production. Reviewed iOS source `42b1dd56` and its device evidence remain attributed to #304/#307; Android cannot establish iPhone behavior.

**Required next action:** reconnect and unlock the Samsung A16, leave Rora out of active owner use, then retry `android-mvcp4i78-6nb2r`. The standing #43 terms already authorize the in-place upgrade. On retry, verify this existing artifact/source, take fresh account/session/draft/pending/signing snapshots, obtain `check_go(android-install)`, upgrade in place, compare preservation and installed assets, and complete the bounded R2 regression smoke. No rebuild is needed if artifact/source verification still passes. Nothing was uninstalled, cleared, logged out, sent or replayed.
