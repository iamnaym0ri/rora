# Mobile construction and release preparation

September 27, 2026 continuation: the [8A prerequisite audit](../reports/mobile-phase-08a-prerequisite-audit.md)
keeps device testing gated. Committed source `e3fa8c09421572f90b2a4c96c5779ec6dd5dfdfe`
passes the actual disposable PostgreSQL/PostgREST media, retention and safety-handoff proof.
Deployment, native CORS, connected providers/hosting and authenticated operational journeys
remain in the [single operator packet](phase8a-operator-actions.md).

Group the complete output set from each user task/run in one uniquely named folder directly under `/Users/josh/Downloads/roraDev`: all reports, status files, operator packets, handoffs, evidence and source bundles from that task stay together. The next user task starts a new folder, even if it continues the same phase. Updates and organizational corrections to the current task's package stay with that package. Preserve prior task folders and the owner's input briefs.

The owner selected `com.rorasocial.app`, display name `Rora`, API
`https://api.rorasocial.com`, official website `https://rorasocial.com` and official
app host `app.rorasocial.com`. Existing website share links also receive association
coverage. These are explicit release-channel inputs; no final association identity
or native signature was invented. The trial channel remains separate.

Construction uses the selected bundled Capacitor architecture. Start with the
[Phase 1 report](../reports/mobile-construction-phase-01.md), [Phase 2 handoff](phase2-handoff.md),
and the single [deferred evidence register](deferred-evidence.md). The
[B2 report](../reports/track-b-b2-device-trial-2026-09-21.md) is retained provenance.
`com.rorasocial.trial` remains the isolated trial identity. Signing-account
identities are distinct from the owner's approved release application ID.

Version and build are no longer hard-coded: `scripts/mobile/releaseProfile.mjs`
resolves the whole identity and hands the same values to Vite, Gradle and
Capacitor. The trial defaults to `1.0` / build `1`; a release channel must
supply its own and is refused without them. For distribution see the
[release manifest, Part III](../reports/mobile-construction-phase-07.md#part-iii--release-manifest-and-deployment-contract), the
[store readiness matrix, Part V](../reports/mobile-construction-phase-07.md#part-v--store-readiness-requirements-evidence-and-owner-decisions) and the
[Phase 8 handoff, Part VII](../reports/mobile-construction-phase-07.md#part-vii--phase-8-handoff-external-validation-signing-and-submission).

## Reproduce builds

Use Node 22.x (the backend's declared engine) and the committed lockfiles. In a fresh checkout, install root,
backend and frontend dependencies with `npm ci` in each directory. Phase 1
verified all three final lockfiles with independent installations; no dependency
symlinks are required.

```sh
npm ci
npm --prefix backend-logic ci
npm --prefix rora-frontend ci
```

For the connected release profile, supply only public build configuration in
the local shell. Version `1.0.0` / build `1` reproduces the 8A identity; choose
a monotonically valid build number before any store upload.

```sh
export RORA_RELEASE_CHANNEL=release
export RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora
export RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1
export RORA_LINK_HOST=app.rorasocial.com
export VITE_BACKEND_URL=https://api.rorasocial.com
export VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
npm --prefix rora-frontend run mobile:release:plan
npm --prefix rora-frontend run build:mobile
```

Keep that same profile exported for Capacitor sync and platform builds. The
September 27 audit verified the web build only; no signed/native artifact was
produced. The backend operator must configure the exact existing allowlist,
`RORA_NATIVE_APP_ORIGINS=https://localhost,capacitor://localhost`, before the
bundled app can consume credentialed API responses. Follow the audit's
operator handoff; an executor does not change production variables or deploy.

The remaining preparation commands and isolated hostnames below describe the
historical trial workflow. Do not mix its profile with the release inputs.

From `rora-frontend/`:

```sh
npm ci
npm run test:mobile
npm run build
npm run mobile:prepare
npx cap sync
```

`build` remains the ordinary web target and runs its existing prebuild contracts
and postbuild private-data guard. `mobile:prepare` permits reserved `.invalid`
hosts and shows a setup-only page; that build cannot establish product behavior.
For the actual isolated environment:

```sh
VITE_BACKEND_URL=https://api.rora-trial.test:8443 \
VITE_MOBILE_SITE_ORIGIN=https://rora-trial.test:8443 npm run build:mobile
npx cap sync
```

Alternatively copy `.env.native-trial.example` to `.env.native-trial.local` and
replace its two origins. Only public origins go there. The guard refuses the
known production hosts, insecure origins and missing configuration. No
`server.url`, wildcard navigation, native HTTP patch, cookie export or service
credential is packaged. The native target excludes the unreferenced postponed
avatar folder, leaving the ordinary web assets intact.

## Android

The earlier Linux builder's toolchain was under `~/.cache/rora-b2-toolchain/`: Temurin JDK 21,
Android API 36, build-tools 36.0.0, platform-tools and command-line tools.
The wrapper uses Gradle 8.14.3. `JAVA_HOME` must point at the extracted JDK;
`ANDROID_HOME` must point at `android-sdk`. Put `$JAVA_HOME/bin` first on `PATH` too, including for `apksigner`. Android Studio is optional for this
command-line build; the supported IDE baseline is Android Studio 2025.2.1+.
The provisional minimum is API 24, not a tested support promise.

```sh
cd rora-frontend/android
RORA_TRIAL_LINK_HOST=rora-trial.test ./gradlew assembleDebug --no-daemon
adb devices
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

For a release artifact use the release runner rather than calling Gradle
directly — it resolves the profile once, builds the web bundle through the legal
and private-data-plane guards, syncs, bundles, then opens the archive and checks
it against the profile:

```sh
export JAVA_HOME=<Temurin JDK 21>  ANDROID_HOME=<SDK with API 36>
npm --prefix rora-frontend run mobile:release:plan     # resolve and stop
npm --prefix rora-frontend run mobile:release          # AAB, verified and hashed
```

`assembleRelease` and `bundleRelease` produce an **unsigned** artifact unless
all four `RORA_ANDROID_*` keystore variables are supplied; there is deliberately
no fall back to the debug key, and `RORA_REQUIRE_SIGNING=1` makes an unsigned
artifact a build failure. A debug-signed copy of the
optimized release variant may be used for profiling after networking works;
it is not a store artifact. Never put release keystores in Git. Android backup
and cleartext traffic are disabled. Only debug builds honor a tester-installed
CA, through `debug-overrides`; release builds trust system roots. FileProvider is limited to cache `shared/` for explicit attachment export and
app-specific external `Pictures/` for camera output. Share sends a validated
canonical HTTPS product link or a deliberately downloaded temporary file URI;
never a protected API URL or credential.

## iOS

Use a Mac or hosted Mac with Xcode 26+; buying a Mac is not required. The
provisional deployment floor is iOS 15. Open `ios/App/App.xcodeproj`, resolve the
pinned Swift packages, select the App target, set the actual development team,
use the approved release bundle ID `com.rorasocial.app`, and select the
connected trusted iPhone with Developer Mode enabled. Select automatic signing
for the development target and Run. A personal development team can cover
limited on-device preparation; push/associated-domain capabilities need the
appropriate account/profile. The original Linux construction did not compile
iOS; the Mac's installation does not establish compilation or signing either.

On a provisioned builder:

```sh
xcodebuild -project ios/App/App.xcodeproj -scheme App \
  -configuration Debug -destination 'platform=iOS,id=DEVICE_UDID' \
  DEVELOPMENT_TEAM=ACTUAL_TEAM_ID -allowProvisioningUpdates build
```

The iOS trial uses `ASWebAuthenticationSession` with an ephemeral browser
session; Android uses the Browser plugin's system tab. Swift code remains
uncompiled in this Linux environment. Camera/microphone descriptions and APNs
registration forwarding are prepared. A FileTimestamp privacy manifest is included for app-owned temporary files.
Final icons/splash, full SDK privacy review, App Store archives and signing
automation belong to subsequent release work.

## Local environment and access

See [staging setup](staging/README.md). It is running on loopback HTTPS, with
fresh keys and synthetic accounts. Device networking is **not ready**: a phone's
localhost is not this machine. Before installation testing, provide a private
LAN/VPN route and DNS mapping for both trial hosts to this machine, expose only
the TLS gateway on that private interface, and trust the local CA on the test
phone. Never publish Postgres, Redis, PostgREST or Storage to obtain connectivity.
A publicly trusted, owner-controlled test hostname is needed for representative
release networking and provider/HTTPS association proof. Update both build origins,
backend origins, gateway hosts and link host together.

## Provider handoff

Configure exactly one provider in the isolated backend's restricted env file:

- Google: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
  `GOOGLE_CALLBACK_URL=https://ACTUAL_TEST_API/rora/main/auth/google/callback`.
- Or Discord: `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET`,
  `DISCORD_CALLBACK_URL=https://ACTUAL_TEST_API/rora/main/auth/discord/callback`.

The provider returns to the existing **HTTPS backend** callback. After the
existing account exchange succeeds, the backend returns only the short-lived
attempt/state/one-use code to `roratrial://oauth/return`. That URI is a development
callback, not verified HTTPS app links and not the provider's redirect URI.
Phase 2/3 implemented login, signup, linking and 2FA handoff; real provider/device
coverage remains outstanding. The Phase 3 Apple storage readiness guard remains
active; its migration and provider activation have not been performed. Prepare an authorized existing provider-linked test
account once provider access exists. Never seed a fictitious provider success.

The app retains a verifier only in memory; redemption also requires its original
HttpOnly session cookie. Redis transitions are atomic; attempts expire after
5 minutes, codes and the temporary browser login after at most 2 minutes.
Redemption revalidates the source account, destroys the temporary browser session,
rotates the independent app session, and never copies cookies to JS. Process
death abandons the attempt and requires a new login. API writes, SSE and media
all use the WebView cookie jar. Phase 4 adds credentialed CORS video/Range
and bounded attachment exports; native cookie/media behavior remains unproved
on devices (Chromium HTTP/streamer proof is available). Leaving an established account reloads the trusted bundled
document to retire module-scoped recipe drafts as well as React state; login to
the first account and same-account refresh do not reload. Unsaved in-memory drafts
are discarded at logout/account switch. Persistent native files still need device
cleanup verification.

## HTTPS links and push

[Links and push setup](links-and-push.md) supplies exact resources and the
server-only test command. [Device evidence plan](device-evidence.md) defines the
remaining acceptance journeys. Do not treat an APK, simulator or browser viewport
as physical-device acceptance.


## Phase 4 continuation (September 23, 2026)

The current implementation is `track-b/p4-device-integration` in
`/home/iamnaym0ri/projects/rora-p4-device-integration`. Start with the
[Phase 4 report](../reports/mobile-construction-phase-04.md),
[capability inventory](phase4-capabilities.md), [transport decision](phase4-transport.md)
and [Phase 5 handoff](phase5-handoff.md). Both platform sources and Android
debug/unsigned-release compilation are complete; iOS Swift compilation and all
physical-device acceptance remain in the single deferred register.

`npm run test:mobile` includes device adapter/transport/link checks.
`node tests/helpers/phase4-browser-proof.mjs` from the frontend runs isolated
Chromium HTTPS media proof using synthetic access/storage, the actual production
streamer and real product components. It needs the already-installed Playwright
Chromium/ffmpeg cache and OpenSSL; it does not contact staging/production.

The delivered native build leaves `VITE_MOBILE_PUSH_PROOF` unset. No notification
permission or registration starts automatically; production push belongs to Phase 5.
The association generator still requires actual team/fingerprint/approved test
host. Replace the explicit empty `ios/App/App/App.entitlements` with its generated
output only when preparing authorized signed association evidence.

Current Docker binds still serve **Phase 2**, as inspected during Phase 4.
No service rebind, deployment, migration or data-volume reset was performed.
Do not present its responses as Phase 4 results.

/Users/josh/Downloads/roraDev/2026-09-27-phase8a-continuation/mobile-README.md
/Users/josh/Projects/rora/docs/mobile/README.md
