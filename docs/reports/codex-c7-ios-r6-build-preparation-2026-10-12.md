# Update036 — exact R6 iPhone host builds PASS; device transition pending

R `e2f197d765429027857ca5ad7f6e08b3dc7d7ec7`; C `83cbad5a703c9b3f9600df0d21e36af24e942f06`; combined root `a97ac162fb932e3b850bc2cf71cd26cfadcd4589`; frontend `98fae4b653b36f9c7a0b3886e22a026306d190ba`. Matching final-source review `467d26e690a02f9f0de75a17d6afdc10ba056133` carries within its stated limits.

## Complete source and control

Current server candidate/control/handoff fetched from publication `a392ee021974c84f5fd2e289bee01677ac8a9739`, matching revision6/current/non-superseded. Their assembly-time awaiting-device-cue wording is superseded by the coordinator's explicit R6 GO in this session. Owner subsequently confirmed **Android still active — build only**. No iPhone inspection, launch, replacement or physical action was performed.

SSH fetch failed public-key authentication. Authorized GitHub connector supplied the published recursive tree, raw commit metadata and68 missing text blobs; existing hash-addressed objects were reused and every blob/tree/raw commit verified. Complete isolated checkout `/Users/josh/Projects/rora-ios-c7-r6` contains12,916 tracked paths, including historical binary documentation. Git-declared CRLF conversion for android/gradlew.bat was verified through Git's clean filter. This is a complete build checkout, not the earlier incomplete frontend review reconstruction or server cache; complete ancestor history is not claimed.

HEAD/root/frontend match all pins. Only frontend difference from reviewed C is retained `savedSubmissionsLive.test.mjs`; all3 contract tests pass. Backend, worker, shared legal tree, package lockfile and build helper equal R5. Sole native iOS source delta is reviewed Info.plist phone-qualified portrait declaration; all other prior plist values remain intact. Only generated SPM dependency paths changed during cap sync; all6 resolve to identical cached packages. No authored runtime modification.

## Artifacts and signing

Release archive and Debug app PASS with Node22.23.3 / Xcode26.3(17C529). Release used maintained rora-build.sh. The initial Debug attempt supplied the CoreDevice UUID to Xcode, which requires its destination UDID and rejected that destination. The already-synced exact web assets were then built successfully for generic/platform=iOS with the same Debug scheme, derived-data location and public release settings. This host-only invocation requires no device interaction; no source or signing correction was needed.

Debug zip SHA256 `8b487913f6d9880045ba675fc721bb83b647e816bf729f9d9119f7dd0e4f8a7e`. Debug native executable `c6ad9f142114c116fd78e4ecb68935c4b4b091914c08fe9c8742619e7a699dcc`; Release executable `a00b9ce6c3ba44e0f335135b96bbf4e7b9fb02f9900dd47004c8821340fd4894`. Full app/extension hashes and certificate/entitlement details are in evidence. Both web manifests match:159 files, `37f1c5c1515066920b551d64f17a2b52765e9fd45aa2bd5659acd00b238a1bdf`, entry `/assets/index-D-ENN-nJ.js`. Native app/extension signatures verify; leaf certificates, complete entitlements, bundle IDs, version/build, origin and Capacitor config match respective R5 artifacts. Packaged iPhone portrait key verified in both products. Release has no debug dylibs. Both are existing Apple Development signing; no distribution acceptance claimed.

Archive: `/Users/josh/Projects/rora-ios-c7-r6/rora-frontend/ios/build/c7-r6-e2f197d7-release.xcarchive/Products/Applications/App.app`.
Debug package: `/Users/josh/Projects/rora-ios-c7-r6/rora-frontend/ios/build/c7-r6-e2f197d7-debug.app.zip`.

## Device and corrected journeys — NOT_RUN

Installed state remains historical R5/account28; neither fresh zero pending actions nor current draft count is claimed. Existing ios-install.json stays R5, unchanged; it must be archived and replaced only after actual R6 installation/preflight. Host build receipt does not certify installation or preservation.

After Android's safe handoff and necessary connection/unlock: obtain fresh correct account, transaction-complete durable journal, working journal, draft identity/hash and instrumentation boundary. Reconcile legitimate UI-created state; stop on unsafe pending actions. Preserve private storage before replacement; install in place, verify actual loaded entry and packaged web files, signing/native correspondence limits, startup/hydration/account/drafts and cleanup. No uninstall/reset.

Then short coherent retries only: sideways cold-launch first frames; existing message309/thread2 fullscreen→rotate→close with watched position and smoothness; applicable already-read Look Into→Verse→return. Fold available anchor/late-layout/Jump/user-takeover observations into those journeys. Missing fixtures remain NOT_RUN. The documented1770px pre-entry displacement limitation stays visible; modeled after-entry success is not actual iOS27 initiating-order or transition proof. Capture bounded real event/geometry evidence if the phone still shifts, without silently patching or reinstalling.

No historical checklist restart, new send/upload/call/Edit Save/live inbox/shared-fixture mutation/recovery fault/persistent collector or deployment. Preserve Photo312/Video323 and no-replay operations. Restore original rotation setting at physical completion, preserve normal UI-created state and park safely. Website alignment remains a separate coordinated release. No extra readiness approval is needed; actual Android handoff/device prerequisites are the remaining dependency.
