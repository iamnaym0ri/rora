# Release 2.2.9 — Android installation

Exact release **4b679c6d2d87ff67f0890fc0ebfed2393c2fe747** was built and installed once, in place, on the A16. Rora opened at `/main/feed`, signed in as account 30, without an observed crash. The Aesthetic feed subsequently loaded. No social controls were exercised. This is installation and launch evidence, not owner acceptance or phone feature certification.

Task android-release, execution android-mw8y0ldg-uigwt; release-source #2334, deploy-verified #2337, phones-available #2122. The coordinator restricted this turn to installation and launch/feed loading. The owner tests likes, comments, saves and the report sheet. No upload or older SWEEP-SOCIAL proof was repeated.

## Source and build

- Fetched exact R from origin. Its frontend tree `dcfc48bc2b689d986f40aa7154277842472622e8` equals client-source2537407b8d0573a6d02376ddb93d2c96f0bdfb76.
- Built at HEAD exactly R on temporary local android/platform-sweep-229-install, in the same managed worktree. Restored android/platform-sweep-226 at e85897ac afterward. No product code authored/merged; inherited untracked state retained.
- Both check_go(android-build) and check_go(android-install) allowed their actions. Vercel deployment remains disabled; legal activation remains false.
- Exact-lock npm ci succeeded for backend301/frontend287 packages. Ordinary build:mobile passed:18/18 operation checks,9813/9813freeze, legal integrity, private-data bundle69textassets/0forbidden. No lock change. The inherited backend Node22.x declaration emitted its existing warning under the approved laptop Node24.11.1 toolchain.
- Capacitor copy and assembleDebug passed:277tasks,177executed/100up-to-date. Four optional preview files moved within the verified workspace cache for packaging and restored byte-for-byte; no preview paths in the artifact.
- All154packaged web assets match the fresh mobile bundle. Artifact verification:0issues/0forbidden findings; native16KB alignment passed.

APK SHA256: **8a93984241afe4d49236b8b494ebd8863cca93d4fca6104b4785f04e73c2cdb7**;25,116,760bytes. Package com.rorasocial.app, version1.0.0/code2, activity com.rorasocial.trial.MainActivity. Ordinary development certificate SHA256 **2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556**, identical to the prior installed certificate. API https://api.rorasocial.com; site https://app.rorasocial.com. This is not a Play release-signed AAB.

The build reproduces the earlier candidate APK hash, but the previously installed phone APK differed:0da9fbd88310e396c51c24125e6c986a83d3e322795813bf297c886ef3ecebf4. Therefore an upgrade was needed. adb install -r succeeded; pulling the installed APK afterward yielded the exact newly built hash above.

## Preservation and observations

Fresh prebuild and immediate preinstall inspection:account30,8drafts,1savedaction,0mutations. Journal and every row hash stayed identical throughout the build. Phone unlocked, no keyboard/call/permission screen, stationary Aesthetic feed. Exclusive lock held for every change.

**Preservation exception:** startup reduced draft records8->6. No retained row changed; the saved action stayed byte-identical. The two removed full-row hashes exactly match historical snapshots from **2026-11-02 05:54:51Z and05:58:35Z**. They were already more than7days old at launch. The unchanged recoveryStore.js filters drafts at7days, and retainAccount persists that filtered set during startup. This explains the automatic expiry; this is NOT an all-counts-equal preservation pass. No agent storage write, clear, reset, restore or replay occurred. The comparison records hashes, not draft content. No retention-policy change was attempted.

Main launch observed /main/feed and account30. Native navigation only:Verse Hub -> Enter for the already joined Aesthetic Verse. Feed loaded24cards,18imageelements already loaded at the sample, and visible Curated by Rora/Pexels attribution. No post was opened or acted on. Normal passive feed/entry telemetry can occur during requested page loads; there were no intentional social mutations.

Same PID25869 remained alive throughout the bounded observation; process-scoped crash buffer0entries/0fatalmarkers. Final surface Aesthetic feed, matching initial app surface. Final journal equals post-launch journal:6drafts,1savedaction,0mutations. Lock released; no ADB forwards. No account switch/logout/data clear/uninstall/network/device-setting changes. Screenshots stay in local output, not git.

## State and limits

- PS-3.11:Android install facet complete for exact R; server release reconciliation remains.
- PS-FUNC-WEB-497/498:installed; owner functional phone observation remains. Existing source/fixture proof carries.
- PS-FUNC-WEB-499:prior fold verification carries. PS-OPS-CI-500:verified closed by owner attempt2 reruns, all10jobs green on2537407b, published#2323. Prior CI receipt now archived with this checkpoint.
- PS-4.03 unchanged:development signing is not store signing. No owner acceptance claimed.
- Existing portal/provider/store decisions and backlog unchanged. Draft expiry explicitly reported for reconciliation; no new product defect or altered retention rule inferred from existing expected expiry behavior.

MAIN UI TOUCHED:none. BOUND FILES FINAL:yes. SWEEP-SOCIAL ledger delta0. Skill:rora-android-phone. No production deploy,SQL,production environment change,useremail or main push.

Evidence/evidence labels:source-identity.json, build/profile/locks, pre/post js-inspection preservation, preservation-expiry.json, artifact-verification.json, observation launch-stability.json, install-receipt.json. Raw APK/screenshots in output/release229-install. Server reconciles both phone receipts bound to R; owner performs feature checks.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release229-android-install.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release229-install/install-receipt.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
