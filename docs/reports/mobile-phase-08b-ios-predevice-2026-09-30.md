# Phase 8B: iOS preparation before the iPhone is connected

September 30, 2026 (America/Chicago). Claude Code (Claude Opus 5.5) on the borrowed iMac, executing the owner's `Rora-Phase-8B-iMac-Predevice-Setup-Brief.md`. **No iPhone was connected. Nothing in this report is a device result.**

## Summary

| Outcome | Verdict |
| --- | --- |
| Source | Current `main` `8c659138ae623e658206b0642551c09e2bd49300`, identical to the deployed backend's `deployedSha`. Branch `ios/phase-8b-predevice`; app source at `b90158fe`. |
| Toolchain | Verified. Xcode 26.3 (17C529), iPhoneOS 26.2 SDK, Node 22.23.3, committed lockfiles. |
| Team and identity | Team `9W8CN9V8NR`, individual membership, read by the owner from Xcode (no Personal Team). Bundle `com.rorasocial.app`, display name `Rora`, `1.0.0` (`1`). App ID registered by the owner in the portal (owner-reported; implied by the topic-specific APNs key, which can only name a registered App ID). Prefix and capabilities are confirmed by the development profile at connection. |
| Signing | Automatic signing configured. The development profile **needs the iPhone registered**: Apple answered "Your team has no devices from which to generate a provisioning profile." Two valid **Apple Development** identities for team `9W8CN9V8NR` in the login keychain after installing Apple's missing WWDR G3 intermediate (§5); a test signature carries `TeamIdentifier=9W8CN9V8NR` with no keychain prompt. |
| Native builds | **Unsigned** generic-iOS Debug compile and **unsigned** Release archive both succeeded from current source. Neither is installable. No signed artifact exists. |
| APNs | Key ID `UBY895JY5H` created by the owner (owner-reported: topic-specific `com.rorasocial.app`, Sandbox; the portal screen was not observed by this session). The `.p8` was placed by the owner in `/Users/josh/Downloads/roraDev/` on this borrowed Mac at 20:29; this session never opened, copied or moved it (§6). Backend already accepts inline configuration; **server configuration not yet done**. Environment stays `development` for device testing. |
| Apple association | Generated for `9W8CN9V8NR.com.rorasocial.app` and committed on the branch. **Not yet published** (both hosts still 404 until the server integrates and Vercel deploys). Android `assetlinks.json` unchanged, byte-identical to both live hosts. |
| Defect fixed | Links on `app.rorasocial.com` were refused by the app's URL policy on both platforms. Fixed and unit-tested; device re-test pending. |
| Compatibility | Xcode 26.3 is the newest Xcode for this Mac's macOS. Apple lists its device support as iOS 15 or later; whether it prepares this iPhone's iOS 27 build is known only at connection. |

## 1. Context reused

Read: the brief, the September 28 iMac brief and progress report, the Phase 8A packets in `/Users/josh/Downloads/roraDev/`, `AGENTS.md`, `docs/mobile/README.md`, `deferred-evidence.md`, `device-evidence.md`, `phase5-push-configuration.md`, `phase8b-android-laptop-handoff.md`, `docs/reports/mobile-phase-08b-android-firebase-setup.md`, the push provider and registration code, the association generator, the release profile, the Vite mobile config and the native project. Historical parking files on the remote server and coordination documents outside Git are not on this Mac; none was needed.

The September 28 session on this Mac stopped at `git fetch` (passphrase-protected key not loaded). Its report was untracked in the original checkout and is now committed unchanged beside this one: [mobile-phase-08b-imac-execution-2026-09-28.md](mobile-phase-08b-imac-execution-2026-09-28.md). Its repository-local Git identity (`iamnaym0ri` / `rora.socials77@gmail.com`) was kept. The original checkout `/Users/josh/Projects/rora` was not modified apart from its local `core.sshCommand` (§3).

## 2. Machine and toolchain

| Item | Observation |
| --- | --- |
| Hardware | `iMac18,3` (2017), Intel Core i5-7500, 24 GB |
| macOS | 15.7.9 (`24G830`) through **OpenCore Legacy Patcher 2.5.0**; SIP in a custom configuration set by the patcher. Apple does not support Sequoia on this model. Left unchanged |
| Xcode | `/Applications/Xcode.app`, 26.3 (`17C529`); first launch done; license accepted |
| SDKs and runtimes | iPhoneOS 26.2, iOS Simulator 26.2 SDK, iOS 26.3 simulator runtime; iOS developer disk image `17C529` usable (CoreDevice 506.7) |
| Node | 22.23.3 / npm 10.9.9 in `~/.cache/rora-audit-toolchain` (not on the default PATH). Matches `backend-logic`'s `22.x` engine; Vite 6.4.3 and Capacitor CLI 8.5.2 (`>=22`) are satisfied. `.nvmrc` names 24.11.1, which no package requires, so no second Node was installed |
| Native dependencies | Capacitor 8.5.2 through Swift Package Manager (`ios/App/CapApp-SPM`); CocoaPods not used or installed |
| Device automation | `xcrun devicectl` (device details, install, launch with console, terminate, files, reboot, sysdiagnose), `xctrace` (Instruments), `simctl`. No command-line device screenshot tool; screenshots come from the owner |

**Compatibility.** Apple's [system requirements](https://developer.apple.com/xcode/system-requirements/) list Xcode 26.3 for macOS Sequoia 15.6 through Tahoe 26.x with iOS device support "iOS 15 or later". Xcode 26.4 and later need macOS Tahoe 26.2+, and Xcode 27 needs Tahoe 26.6+, so 26.3 is the newest Xcode this Mac runs. Uploads currently require Xcode 26 and an iOS 26 SDK ([upcoming requirements](https://developer.apple.com/news/upcoming-requirements/)); no iOS 27 SDK requirement is published. If Apple follows its usual spring schedule, a later requirement would need Xcode 27, which this Mac cannot run. The owner reports an iPhone 11 on iOS 27; that is unverified until the cable is connected (checklist C1–C3).

Evidence: [toolchain preflight](mobile-phase-08b-ios-predevice-evidence/toolchain-preflight.json), [toolchain smoke compile](mobile-phase-08b-ios-predevice-evidence/toolchain-smoke-compile.json).

## 3. Repository

| Item | Value |
| --- | --- |
| Remote | `git@github.com:iamnaym0ri/rora.git` |
| Base | `origin/main` `8c659138ae623e658206b0642551c09e2bd49300` (fetched 2026-09-30). Anchors resolved and ancestors of it: `fd68b2c09ba28c1ad86adc9256014c6803218c25`, `6616ddb79c398c761ceebbd262caeccb93baa7c1`, `6e32766e1cc465b915c5322ad2c5672ccc590afb`, `336e6f8c…`, `e3fa8c09…` |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-predevice` (created with `--no-track`) |
| Commit identity | `iamnaym0ri <rora.socials77@gmail.com>`, the GitHub-linked identity |
| GitHub access | The old `rora_imac` key could not be unlocked; the owner created `~/.ssh/rora_imac_20260930` (ED25519, `SHA256:LCCWCk+4jSB2VidDHDnxyEz/BG380k0ClUzJtsqyWcs`) and added it to the `iamnaym0ri` account. The original checkout's local `core.sshCommand` now names the new key (was `rora_imac`). **When the iMac is returned, remove both `rora-borrowed-imac` and `Rora iMac GitHub` from GitHub → Settings → SSH keys** |

Commits on the branch:

| Commit | Change |
| --- | --- |
| `c1cea129` | fix(mobile-links): route links on the app host like website links (shared frontend, §7) |
| `ab1e2f26` | feat(ios): app identity from the release profile; `Package.resolved` pinned |
| `b90158fe` | feat(ios): Apple team, link association and push entitlements |
| documentation | this report, the checklist, the APNs handoff, the September 28 report, register/README updates |

## 4. Builds

All builds used the release profile with public values only:

```sh
RORA_RELEASE_CHANNEL=release RORA_APP_ID=com.rorasocial.app RORA_APP_NAME=Rora \
RORA_APP_VERSION=1.0.0 RORA_APP_BUILD=1 RORA_LINK_HOST=app.rorasocial.com \
VITE_BACKEND_URL=https://api.rorasocial.com VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com
```

`npm run mobile:release:plan` resolved `release` / `com.rorasocial.app` / `Rora` / `1.0.0` / `1` / `app.rorasocial.com`, not provisional. (`signing absent` there refers to the Android keystore.) `VITE_MOBILE_PUSH_PROOF` was unset.

| Step | Result |
| --- | --- |
| `npm ci` (root, backend, frontend) | Passed from committed lockfiles |
| `npm run build:mobile` | Command Panel 18/18 and freeze 9526/9526; Vite 2670 modules; coordinated legal check passes (terms r5, privacy r6); private-data-plane assertion: 67 text assets, 0 forbidden findings; 157 files. Production API and site origins embedded; no trial placeholders, `localhost`, Supabase hosts or service-role strings |
| `npx cap sync ios` | 6 plugins (app, browser, camera, filesystem, push-notifications, share); `capacitor.config.json` `appId com.rorasocial.app`; no tracked file changed; Android untouched |
| Unsigned Debug compile, `generic/platform=iOS`, `CODE_SIGNING_ALLOWED=NO` | `BUILD SUCCEEDED`. Built `Info.plist`: `com.rorasocial.app`, `Rora`, `1.0.0`, `1`, minimum iOS 15.0, `iphoneos26.2`; arm64; bundled `public/` identical to the synced bundle |
| Unsigned Release archive, signing disabled | `ARCHIVE SUCCEEDED`; same identity; dSYMs for App, Capacitor and Cordova |
| Signed build (`-allowProvisioningUpdates`) | Stopped at the development profile: "Your team has no devices from which to generate a provisioning profile." |

| Artifact | Location | SHA-256 |
| --- | --- | --- |
| Unsigned Release archive (**not installable, not uploadable**) | `rora-frontend/ios/build/archives/Rora-1.0.0-b1-UNSIGNED.xcarchive` | executable `c090d232fdaaa39f359400fec63ac41090212b58653cc3404e59d8c69d917110`; `App.app` content manifest `e2235107f5e835c472bdf63e105155140e469dadb9da9f2705b82b50d276c6d5` (180 files) |
| Unsigned Debug app (**not installable**) | `rora-frontend/ios/DerivedData/Build/Products/Debug-iphoneos/App.app` | executable `0e5d8a66343c077e2851469ce0e34add2440149a8380fee3e2b824e6269d23a9` |
| Web bundle | `rora-frontend/dist-mobile` | content manifest `50cefc1dffa05dcfc7cbd07cb4c0f0491adc3725f0a3a2fd448406cab1695c63` |

A content manifest is the SHA-256 of the sorted per-file SHA-256 list (`find . -type f | sort | xargs shasum -a 256 | shasum -a 256`). Paths are inside the worktree and ignored by Git.

**Native identity design.** The App target hard-coded `com.rorasocial.trial`. It now reads `RORA_APP_ID`, `RORA_APP_NAME`, `RORA_APP_VERSION` and `RORA_APP_BUILD`, with the trial values as project-level defaults, mirroring `android/app/build.gradle`. A release build passes the profile on the `xcodebuild` command line. Custom names were used because a command-line `PRODUCT_BUNDLE_IDENTIFIER` would also rename every Swift package target. Verified with `-showBuildSettings` both ways and in the built `Info.plist`. Consequence: building from the Xcode GUI without those settings produces the trial identity, so device builds are driven from the command line.

## 5. Team, App ID and signing

- Team `9W8CN9V8NR`, individual membership; no Personal Team in Xcode (owner observation). `DEVELOPMENT_TEAM` set on both App configurations; `CODE_SIGN_STYLE = Automatic` kept. For an individual membership the store's seller name is the owner's legal name; that is an owner store decision, not a build blocker.
- App ID `com.rorasocial.app`: registered by the owner with Push Notifications and Associated Domains (owner-reported). Automatic signing adds any capability the entitlements need when it generates the profile, so the profile created at connection is the verification; its `application-identifier` must read `9W8CN9V8NR.com.rorasocial.app`, or the Apple association is regenerated with the actual prefix.
- **Fixed: signing identities were invalid.** The certificates were present but `find-identity -v` found 0 valid: the only Worldwide Developer Relations intermediate on this Mac was the G1 that expired on 2023-02-07, and the new certificates are issued by G3. `AppleWWDRCAG3.cer` was downloaded from `https://www.apple.com/certificateauthority/`, verified with `openssl verify` against the Apple roots in macOS's `SystemRootCertificates.keychain` (SHA-256 `DC:F2:18:78:…:60:1F`, valid 2020-02-19 to 2030-02-20), and imported into the **login** keychain (no admin rights, no trust-setting change). Result: two valid identities (`11E33CAE…`, `F55D1B5A…`), both `OU=9W8CN9V8NR`, valid to 2027-10-01; one was likely created by Xcode at sign-in and one through Manage Certificates. Both are kept. Their private keys exist only on this borrowed Mac: **revoke both in the portal when the iMac is returned**, not before, since revoking can stop development builds signed with them.
- `codesign` signed a test binary with the first identity, with no keychain prompt; the signature reports `TeamIdentifier=9W8CN9V8NR`.
- Capabilities used: Push Notifications (`aps-environment`) and Associated Domains only. Sign in with Apple is **not** a native capability here: the app's Apple login is the backend's web OAuth through `ASWebAuthenticationSession`, and it stays dark pending the token-storage migration. No background modes: alert pushes do not need one, and background calling is out of scope.
- Permission declarations checked against actual consumers: camera (`Camera.getPhoto` with `source: Camera`, `saveToGallery: false`; `requestPermissions(['camera'])` only) and microphone (WebView calls) have usage strings; photo and document picking goes through the system file input and needs no photo-library permission. `ITSAppUsesNonExemptEncryption` is false. The privacy manifest declares the file-timestamp reason `C617.1`.
- Development provisioning needs the device registered. At connection, `xcodebuild -allowProvisioningUpdates -allowProvisioningDeviceRegistration` registers it and creates the development profile.
- A distribution-signed archive was **not** produced. The automatic archive path signs for development first, which needs the device; forcing distribution signing now would create an Apple Distribution certificate with its private key on a borrowed Mac. That is an owner decision for TestFlight time, not needed for device testing.

## 6. APNs and the server

The backend's contract (`providerConfig.js`): `RORA_PUSH_APNS_CONFIG_JSON` (inline, added in `6196da4e`) or `RORA_PUSH_APNS_CONFIG_FILE`, carrying `teamId`, `keyId`, `topic` and the `.p8` as `privateKey` (or `privateKeyFile`). `RORA_PUSH_ENVIRONMENT` is one server-wide value, stamped on every registration (`pushRegistrationService.js`) and required to match before every send (`assertSendableBinding`); APNs sends `development` rows to `api.sandbox.push.apple.com`. Production currently reports `providers {android: true, ios: false}` with the environment unset (`development`).

| Item | State |
| --- | --- |
| Key | Key ID `UBY895JY5H`, created by the owner (owner-reported: Topic Specific `com.rorasocial.app`, Sandbox). No existing APNs key was reported. **Correction:** an earlier name-only search for `AuthKey_*.p8` reported nothing, but that pattern cannot match the actual file, whose name ends with a space, so it was not a reliable all-clear. A looser name-only search found exactly one copy: `AuthKey_UBY895JY5H.p8` (mode `0644`, dated 20:29) in `/Users/josh/Downloads/roraDev/`, the folder that holds reports and handoffs. This session did not read, copy or move it. It must be backed up privately, delivered to the server operator by the owner, and then removed from the borrowed Mac (including Trash). It must never be bundled with a report package |
| Scope chosen | Topic Specific, `com.rorasocial.app`; Sandbox only, matching the development build. A Production related key comes at the TestFlight cutover |
| Server configuration | Not done by this Mac (no production access). Owner delivers the `.p8` privately; server operator sets `RORA_PUSH_APNS_CONFIG_JSON` on the API and dispatcher, keeps `RORA_PUSH_ENVIRONMENT` at `development`, restarts both. Exact steps: [APNs server handoff](../mobile/phase8b-apns-server-handoff.md) |
| Environment plan | Development builds now with server `development`. TestFlight later: Production key plus `RORA_PUSH_ENVIRONMENT=production` together; all existing installations (Android included) re-register on their next foreground sync, and development-signed iPhone builds stop receiving push |
| Delivery | Unproved. Configuration loading is not delivery; the first real token comes at checklist C8 |

## 7. Links

- Generated with `scripts/mobile/associations.mjs` (release channel, Team ID `9W8CN9V8NR`, link host `app.rorasocial.com`, website `rorasocial.com`, `RORA_APS_ENVIRONMENT=development`, Android fingerprint read from the committed `assetlinks.json`).
- `rora-frontend/public/.well-known/apple-app-site-association`: `applinks.details[0].appIDs = ["9W8CN9V8NR.com.rorasocial.app"]` for `/app`, `/s/*`, `/verse/*`, `/join/*`, `/profile/*`, `/main/*`, `/showcase/*`, `/p/*`. `rora-frontend/vercel.json` already serves it as `application/json` with `nosniff`. The App ID prefix is taken to equal the Team ID, as for App IDs created since 2011; the development profile confirms it at connection (§5).
- `ios/App/App/App.entitlements`: `applinks:app.rorasocial.com`, `applinks:rorasocial.com`, `aps-environment development`.
- Android: the regenerated `assetlinks.json` is byte-identical to the committed file and to both live hosts (upload-key fingerprint `4B:7C:…:4C:A6`). Play's app-signing fingerprint is still to be added by the server when Play Console shows it.
- Publication: both hosts still answer 404 for the Apple file. It goes live when the server integrates this branch into `main` and Vercel deploys; the server then checks status, `Content-Type` and content on both hosts. A served file is not proof that iOS opens links; Apple's CDN can be checked at `https://app-site-association.cdn-apple.com/a/v1/<host>`.

### Defect fixed: app-host links were dropped (both platforms)

| | |
| --- | --- |
| Symptom (predicted on device) | Tapping `https://app.rorasocial.com/...` opens Rora and then nothing happens |
| Cause | `parseInternalDestination` accepted only the exact website origin (`VITE_MOBILE_SITE_ORIGIN`); the bundle never knew the link host. Android's `${trialLinkHost}` filter and the new Apple file both claim `app.rorasocial.com`, and both hosts serve the same routes |
| Reproduction | Against `HEAD`: app-host `/main/feed`, `/s/post/123` and `/verse/abc` all returned `null`; website links passed |
| Fix (`c1cea129`) | The mobile build defines `VITE_MOBILE_LINK_ORIGIN` from the profile's link host; OS delivery, in-app anchors and `window.open` accept it as one more exact HTTPS origin. Without it the policy is unchanged; the API host and other hosts stay refused; links Rora creates still use the website; `/p/` previews still open the canonical website |
| Verification | `test:mobile` 72/72 (two new tests); eslint clean; private-data-plane assertion passes; bundle rebuilt and recompiled. Status: **fixed in software, device re-test pending** on both phones |
| Coordination | Shared frontend. The Android laptop's transferred APK (`6e32766e`) predates it, so its app-host link tests will fail until it is rebuilt from a `main` that contains `c1cea129` |

## 8. Audit mismatches and corrections

- `docs/mobile/phase5-push-configuration.md` said one APNs key "serves both environments". Corrected: new keys carry an environment configuration and a scope.
- `docs/mobile/device-evidence.md` still describes the earlier local-stack fixture. For 8B, the iPhone journeys are in [the iPhone checklist](../mobile/phase8b-iphone-device-checklist.md), which uses the controlled production accounts.
- `README.md`'s instruction to replace the empty entitlements file is now done.

## 9. Owned elsewhere, status unchanged

- Apple token-storage migration (`TRACK_B_2026-09-22_apple_revocation_token.sql`): unapplied, awaiting its own shared-auth approval. Unaffected by APNs.
- Named child-safety owner: still the owner's to name.
- Play device/age verification and upload-key backup: owner and server.

## 10. Next physical steps

Short form; the full sequence with evidence fields is §4 of the [iPhone checklist](../mobile/phase8b-iphone-device-checklist.md).

1. Connect the iPhone with a data cable; unlock; **Trust This Computer**.
2. Settings → Privacy & Security → **Developer Mode** → On → restart → **Turn On**.
3. Let Xcode prepare the device; any iOS-version incompatibility appears here and is recorded verbatim.
4. iMac: register the device, create the development profile, build, install and launch.
5. Owner signs in as `test`; Settings → Notifications → enable → **Allow**.
6. `mr.test` sends `test` a harmless DM; record server job, APNs acceptance, display and tap separately.
7. Links once the Apple file is live; then the matrix.

Server preconditions for steps 5–7: APNs configuration loaded with `development`, and the Apple file published.

## 11. Remaining actions

| Owner of the action | Action |
| --- | --- |
| Owner | Deliver the `.p8` to the server operator privately (or enter it in Railway directly); relay the APNs handoff and this branch name. Connect the iPhone when the server side is ready, or earlier for install and login checks |
| Remote server Claude | Review and integrate `ios/phase-8b-predevice` (shared link fix `c1cea129`, Apple association file); deploy; verify `/.well-known/apple-app-site-association` on both hosts (status 200, `application/json`, content). Configure `RORA_PUSH_APNS_CONFIG_JSON` on the API and dispatcher, keep `development`, restart, confirm `providers {ios: true}`. Tell the Android laptop that app-host links need a rebuild from that `main` |
| iMac Claude | At connection: device registration, development profile, prefix and entitlement check, signed install, checklist §4–§6, fix and re-test |
| Owner, now | Move `AuthKey_UBY895JY5H.p8` out of `/Users/josh/Downloads/roraDev/` into a password manager or encrypted backup; deliver it to the server privately; then delete it from this Mac and empty the Trash |
| Owner, when the iMac is returned | Remove the `rora-borrowed-imac` and `Rora iMac GitHub` SSH keys from GitHub; revoke the two Apple Development certificates created on this Mac; confirm no `.p8` copy remains on it |

## 12. Evidence

- `docs/reports/mobile-phase-08b-ios-predevice-evidence/` (copied to `/Users/josh/Downloads/roraDev/2026-09-30-phase8b-ios-predevice/evidence/`): toolchain preflight, smoke compile, build and artifact receipts.
- No secrets, tokens, passwords, UDIDs or private keys appear in any report or commit.
