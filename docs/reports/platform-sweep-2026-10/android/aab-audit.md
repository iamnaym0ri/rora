# Phase 1 signed AAB and portal-report prerequisite — checkpoint5

Checkpoint8 runtime supplement: `final-audit-readiness.md` and `evidence/final-checks/emulator16k-result.json` now prove successful installation and unauthenticated login startup of this AAB's derived validation APK on API36 x86_64 with PAGE_SIZE16384 and pageSizeCompat0. This supersedes the earlier missing16KB runtime sample only. The signed AAB, fingerprint and all-library alignment evidence below are unchanged; no A16 or release-signed installation, authenticated workflow or arm64 runtime claim.

Task android-audit-continue, execution android-mvssu8kc-kzn0b. Continued fetched #1076, f13b4f1c485aa4ae6fecab0a69c87b8edb6385db, from base ca86a9e12a9b201c861f00a720cb6d5dedc5e991. Product ccee4b3f49c8df3767257d44e2a45bd81913d373, frontend tree d41216028d5c9331694ea911e73a62e1c191ccd7. Product source is unchanged. This is a local Phase1 audit artifact, not combined R, an install receipt, a store submission or owner acceptance. MAIN UI TOUCHED: none.

## Signed artifact

All four correct RORA_ANDROID_* names were present at User scope at00:24:51Z, absent in the existing runner Process scope. Imported only into the child build process; no User/Machine/production environment write, secret value output or credential copy into git. An initial presence probe used the wrong name RORA_ANDROID_KEYSTORE_PATH; it was corrected against app/build.gradle:53 before building. The corrected receipt is evidence/social/signing-presence.json. G7's missing-key prerequisite is superseded by the successful build. Play App Signing enrollment, Console state and the owner-selected A16 installation method remain UNKNOWN (owner supplies).

| Field | Verified value |
|---|---|
| AAB path | C:/rw/main-b4/output/platform-sweep-aab/rora-f13b4f1c-audit.aab |
| SHA256 / bytes | 8991631048469a905ca4889846cc4721e78d132d61a5e17b4a0022f12a0a767d / 15,035,979 |
| Upload signing certificate SHA256 | 8acea3d4e80e7b7288ca833f503fb9afe132f08231eae7bcae5b2ba7e5802372 |
| Signature | SHA384withRSA, 4096-bit RSA public key; JarFile verifies all1,180 payload entries,0 unsigned, exactly one signer |
| Identity | com.rorasocial.app, Rora,1.0.0/build2; audit identity retained, not a promise that this versionCode is acceptable to Console |
| Release profile | API https://api.rorasocial.com; site https://app.rorasocial.com; link host rorasocial.com; HTTPS localhost bundled document |
| Android manifest | min24/target36; debuggable/testOnly not true; allowBackup=false; usesCleartextTraffic=false |
| Web resources | 152 packaged assets exactly match this build's dist-mobile; no missing/changed assets; no source maps |

check_go(android-build) returned go=true before the release build, derived APK generation and Java source signature checker. No install/deploy check or action was requested. build-aab.ps1 runs the existing mobile build, Capacitor Android sync and Windows gradlew.bat bundleRelease with signing required. Only Android sync ran; no iOS project writes. The unsigned fallback was not used. Existing ignored google-services.json was present. Existing12 untracked entries were preserved.

Required build checks passed:17-file Command Panel operations isolation,18/18 operations contracts,9,813/9,813 freeze assertions; production bundle guard67 text assets/8,456,858 bytes/0 forbidden markers. Build warnings include the runtime-resolved font path, large chunks, existing filesystem deprecations/Kotlin nullability and Gradle deprecations. They did not fail this build; no product edits were made to suppress them.

## Alignment and artifact verification

Bundletool1.18.1 from Google's official release, downloaded JAR SHA256 675786493983787ffa11550bdb7c0715679a44e1643f3ff980a529e9c822595c. Bundle validation succeeds; dump config records PAGE_ALIGNMENT_16K. All four libdatastore_shared_counter.so entries—arm64-v8a, armeabi-v7a, x86, x86_64—have PT_LOAD alignment0x4000. This follows the [Android alignment procedure](https://developer.android.com/guide/practices/page-sizes) and [official bundletool documentation](https://developer.android.com/tools/bundletool).

Generated a universal validation APK from this AAB with bundletool's default debug signer, **not installed**. SHA256729151fda458b21d9b59e08a3adb8b612961dfdfbdfc2eb28af851282e27b2b8;15,984,277 bytes. Every one of the four native libraries is uncompressed and16KB ZIP-aligned; zipalign -c -P16 -v4 succeeds. apksigner verification succeeds with the debug fingerprint2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556. This APK tests packaging, not Play's final app-signing certificate. It must not be confused with the signed upload AAB or used to evade G7's installation gate. A16 still runs s2-ux2r, unchanged. Runtime16KB emulator behavior remains unverified.

jarsigner -verify exits0 and says jar verified. It warns about self-signed trust/no timestamp, ignored POSIX metadata and JarInputStream entry-order inconsistency (manifest is appended). These warnings are retained in the summary with raw-log hash. To resolve signature coverage rather than silently ignoring the warning, VerifyBundle.java consumes every payload byte through verifying JarFile:1,180 entries,0 unsigned, one exact certificate above. Bundletool validate/build-apks and apksigner succeed. No Play upload/acceptance was performed; no broad claim that all consumers ignore the stream-order warning.

Bounded scan of789 text/DEX entries finds0 hits in five known-secret/named-literal pattern families,0 hits in four enumerated dev-fixture markers, and0 private-data-plane markers. This is not a universal absence proof. FCM/Installations class markers are present; exact Analytics/Crashlytics/AdvertisingId/AgeSignals markers are absent. These confirm the prior SDK mapping's scoped observations on the new AAB; they do not establish every provider's collection or retention. Full receipts: evidence/social/aab-audit.json, derived-apk-audit.json, bundle-config.json, bundle-manifest.xml, signature-coverage.json and artifact-receipt.json. No provider disclosure is upgraded from UNKNOWN solely by these checks.

## Phone and ledger

Fresh A16 status: launcher, unlocked, no forward/lock; acquired own lock00:23:49Z. Account30,5 draft rows/0 actions/0 mutations; current installed APK SHA25646caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b matches s2-ux2r. Thread2 read-only props verify sole counterparty28 and unread0. No peer tagged content was observed. One new tagged message336 sent00:25:22Z, persisted after reopening00:25:53Z. Its purpose is the required iMac neutral report and server portal pass; earlier sender send/edit/unsend335 proof is carried, not rerun.

**336 remains intentionally present.** iMac should report336 once using spam or other and hand the report ID to server. Android still needs account28's tagged test target for its own one report. After portal closure, Android must unsend336 and prove absence before android-findings. No report, block, follow, reaction, media upload, call or video occurred. Conversation details opened/closed only. No other account/content touched; no Main post. Ledger delta and exact text are in social-ledger.md.

Final foreground preservation00:39:21Z confirms account30, the same four original rows byte-for-byte, zero actions/mutations. Only the pre-existing draft:message:main:2 row changed; it contains empty text/reply/files, selection0, gifHintfalse. No added/removed draft keys. Its journal/localStorage mirror changed together. Session, push and CSRF-cookie hashes match. Original journal is therefore not byte-identical; no direct storage mutation. The earlier background read timed out without leaving a forward and is not used as proof. Two short lock sequences both ended at launcher, keyboard hidden, forwards empty. No accessibility/network/account settings changed; owner-approved TalkBack deferral carries.

## Legacy R-022 and remaining scope

New PS-COMPAT-ANDROID-409, P2/open, supersedes R-022. Header/capability/update guidance exists, so its September assertion of total absence is stale. Seven existing contract tests and two isolated old/current-version cases pass. Both versions allow a known recipe and refuse an unknown recipe. Minimum-version policy/forced-update handling is absent in the bounded client trace; current server contract blob is identical at fetched31fbf8c41362a87ef545b81643f10788c0821d5a. This is source/fixture evidence, not a live enforcement probe. [MASVS-CODE-2](https://mas.owasp.org/MASVS/controls/MASVS-CODE-2/) informs the update-control gap. No current exploit or broken live contract is demonstrated. Owner triage decides the policy and fix scope; no implementation now.

Register10 open:0P0/4P1/6P2. PS-1.08/.09/.11 remain in_progress with this chunk; PS-1.10 gets required source-contract evidence only, no physical partial-row upgrades. PS-1.07's prior evidence carries. Remaining: own peer report and portal cleanup; whole A16/media/profile/social flows; authenticated web; accessibility samples (TalkBack deferred); CP18 qualified rows and legacy closures; emulator/tablet/offline/16KB runtime; Console/provider facts; final crosschecks. The signed build removes one prerequisite, not these limits. No final Phase1 findings, independent review, installed release or owner acceptance claim.

Skills used: rora-android-phone; prior security review method carried; official Android/bundletool/MASVS documentation. No subagents, production writes, deploys, environment changes, parking-content reads, new product features or legal activation.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/aab-audit.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/social/
