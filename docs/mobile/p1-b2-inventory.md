# B2 retained/change/defer inventory

Every path in the complete B2 delta is listed below. No B2 addition was discarded. Binary launcher/splash assets are generated placeholders, not final branding. Historical evidence stays immutable. The B2 source diff was reviewed at its recorded tip; iOS source inspection is not compilation.

| B2 change/path | Classification | Phase 1 disposition / owner |
| --- | --- | --- |
| `A backend-logic/mobileArch/handoffStore.js` | Development-only tooling | Retained disabled-by-default existing-login/push trial; Phase 2/5 expansion remains separate. |
| `A backend-logic/mobileArch/mobileTrial.js` | Development-only tooling | Corrected: require successful matching OAuth marker and finite source-session expiry. |
| `A backend-logic/mobileArch/pushProof.js` | Development-only tooling | Retained disabled-by-default existing-login/push trial; Phase 2/5 expansion remains separate. |
| `A backend-logic/mobileArch/sendPushProof.mjs` | Development-only tooling | Retained disabled-by-default existing-login/push trial; Phase 2/5 expansion remains separate. |
| `A backend-logic/mobileArch/tests/handoff.test.mjs` | Development-only tooling | Retained disabled-by-default existing-login/push trial; Phase 2/5 expansion remains separate. |
| `A backend-logic/mobileArch/trialConfig.js` | Development-only tooling | Retained disabled-by-default existing-login/push trial; Phase 2/5 expansion remains separate. |
| `M backend-logic/roraArch/mainController.js` | Reusable foundation | Retained mobile trial routes; bounded Main audience count/cache repair; Track A reconciliation required. |
| `A docs/mobile/README.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/b2-coordination.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/device-evidence.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/links-and-push.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/.gitignore` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/Caddyfile` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/README.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/compose.yml` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/prepare.mjs` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/reader-config.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/restore.py` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/seed.mjs` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/mobile/staging/smoke.mjs` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-device-trial-2026-09-21.md` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/android-certificate.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/artifacts.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/audit-native.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/audit-web-baseline.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/baseline-failures.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/builds.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/changed-files.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/current-restoration.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/devices.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/final-auth-contract.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/fixtures.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/frontend-tests.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/handoff-test.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/health.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/http-evidence.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/inputs.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/legal-artifact.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/legal-auth.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/lint.txt` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/private-post-defect.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A docs/reports/track-b-b2-evidence-2026-09-21/verification.json` | Development-only tooling/evidence | Retained history or local setup; current report supersedes B2 construction stop. |
| `A rora-frontend/.env.native-trial.example` | Development-only tooling | Retained explicit-origin build/association guards; production values absent. |
| `M rora-frontend/.gitignore` | Reusable foundation | Retained; reviewed against B2 diff. |
| `A rora-frontend/android/.gitignore` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/.gitignore` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/build.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/capacitor.build.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/proguard-rules.pro` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/AndroidManifest.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/java/com/rorasocial/trial/MainActivity.java` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/res/drawable-land-hdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-land-mdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-land-xhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-land-xxhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-land-xxxhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-port-hdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-port-mdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-port-xhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-port-xxhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-port-xxxhdpi/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable/ic_launcher_background.xml` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/drawable/splash.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/layout/activity_main.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-hdpi/ic_launcher.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-hdpi/ic_launcher_foreground.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-hdpi/ic_launcher_round.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-mdpi/ic_launcher.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-mdpi/ic_launcher_foreground.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-mdpi/ic_launcher_round.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xhdpi/ic_launcher.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xhdpi/ic_launcher_foreground.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xhdpi/ic_launcher_round.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxhdpi/ic_launcher.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxhdpi/ic_launcher_foreground.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxhdpi/ic_launcher_round.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/values/ic_launcher_background.xml` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/android/app/src/main/res/values/strings.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/res/values/styles.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/res/xml/file_paths.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/app/src/main/res/xml/network_security_config.xml` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/build.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/capacitor.settings.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/gradle.properties` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/gradle/wrapper/gradle-wrapper.jar` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/gradle/wrapper/gradle-wrapper.properties` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/gradlew` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/gradlew.bat` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/settings.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/android/variables.gradle` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/capacitor.config.ts` | Reusable foundation | Retained; reviewed against B2 diff. |
| `A rora-frontend/ios/.gitignore` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App.xcodeproj/project.pbxproj` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App.xcodeproj/project.xcworkspace/xcshareddata/IDEWorkspaceChecks.plist` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/AppDelegate.swift` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Assets.xcassets/Contents.json` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/Assets.xcassets/Splash.imageset/Contents.json` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-1.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732-2.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Assets.xcassets/Splash.imageset/splash-2732x2732.png` | Later-phase work | Retain generated placeholder until Phase 7 branding; no store-ready claim. |
| `A rora-frontend/ios/App/App/Base.lproj/LaunchScreen.storyboard` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/Base.lproj/Main.storyboard` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/Info.plist` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/App/SceneDelegate.swift` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/CapApp-SPM/.gitignore` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/CapApp-SPM/Package.swift` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/CapApp-SPM/README.md` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/App/CapApp-SPM/Sources/CapApp-SPM/CapApp-SPM.swift` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `A rora-frontend/ios/debug.xcconfig` | Reusable foundation | Retained provisional native shell; Android rebuilt, iOS compilation deferred. |
| `M rora-frontend/package-lock.json` | Reusable foundation | Compatible advisory fixes only; no forced Capacitor downgrade/major upgrade. |
| `M rora-frontend/package.json` | Reusable foundation | Retained; reviewed against B2 diff. |
| `A rora-frontend/scripts/mobile/associations.mjs` | Development-only tooling | Retained explicit-origin build/association guards; production values absent. |
| `A rora-frontend/scripts/mobile/build.mjs` | Development-only tooling | Retained explicit-origin build/association guards; production values absent. |
| `A rora-frontend/scripts/mobile/config.mjs` | Development-only tooling | Retained explicit-origin build/association guards; production values absent. |
| `A rora-frontend/scripts/mobile/config.test.mjs` | Development-only tooling | Retained explicit-origin build/association guards; production values absent. |
| `M rora-frontend/src/Auth.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/main.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/main/components/ShareSheetModal.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/main/lib/roraRealtimeClient.js` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/pages/Login.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M rora-frontend/src/pages/Register.jsx` | Reusable foundation | Retained; reviewed against B2 diff. |
| `A rora-frontend/src/platform/NativeAccountScope.jsx` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/NativePlatformBridge.jsx` | Reusable foundation | Corrected direct realtime-client import to shared adapter; lifecycle behavior retained. |
| `A rora-frontend/src/platform/NativeTrialControls.jsx` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/accountRequests.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/backStack.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/mobileOAuth.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/native.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/nativeBoundaries.test.mjs` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/pushProof.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/sessionBoundary.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/src/platform/urlPolicy.js` | Reusable foundation | Retained small adapters; provider/device execution pending. Trial controls remain development-only. |
| `A rora-frontend/vite.mobile.config.mjs` | Reusable foundation | Retained; reviewed against B2 diff. |
| `M shared/legal/release.json` | Reusable foundation | Retained B2 bindings; refreshed authorized Phase 1 source hashes only; activation stays false. |

Trial shortcuts needing correction: B2 dependency symlinks were not copied; all three final lockfiles get fresh `npm ci`. The local namespace/project name is retained for volume continuity. Temporary push registration, login-only OAuth, full-document account reset, trial IDs, empty association files, and placeholder branding remain explicit limits assigned in the handoff/register.
