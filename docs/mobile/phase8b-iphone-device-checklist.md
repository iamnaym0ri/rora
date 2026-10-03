# Phase 8B: iPhone device checklist

**Status, October 2, 2026:** the phone has been connected since October 1 and most rows have run. The living matrix (IP01–IP17), with source, UTC and evidence for each row, is in [the iOS parity and notifications report](../reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md) §8. Earlier rounds are in [the device testing report](../reports/mobile-phase-08b-iphone-device-testing.md). Corrections to the text below:

- **Accounts:** the controlled pair is the iPhone's `iamnaym0ri` and the Galaxy's `mr.jj`, owner-confirmed; the table in §2 is the September plan.
- **Screen:** the iPhone 11 has a **notch** (safe area 48 pt top, 34 pt bottom), not a Dynamic Island.
- **Screenshots:** debug-only test builds can drive and snapshot the WebView from the Mac through a harness that is never committed; system surfaces (Home Screen, banners, lock screen) still need the owner.
- **Notifications v2:** the iOS native side (contract r3/r4) is installed. The server deployed and migrated v2 on 2026-10-02 (`ff126043`); its rows wait for the owner's cohort activation (report §5).

Prepared September 30, 2026 (America/Chicago) on the borrowed iMac, before the iPhone was connected. The original status line read: nothing below has run on a phone. A row passes only with an observation from this device (or a clearly attributed owner observation), never from a simulator, browser, bundle inspection or provider response alone.

Companion documents: the [pre-device report](../reports/mobile-phase-08b-ios-predevice-2026-09-30.md) (build, signing and APNs state), the [APNs server handoff](phase8b-apns-server-handoff.md), the [device evidence plan](device-evidence.md) and the [deferred register](deferred-evidence.md). Android runs the same journeys from the [laptop handoff](phase8b-android-laptop-handoff.md).

## 1. Who does what

| Step kind | Done by |
| --- | --- |
| Build, sync, compile, sign, install, launch, terminate, console capture (`xcodebuild`, `xcrun devicectl`), Instruments (`xctrace`), source fixes and re-tests | iMac Claude, from the command line |
| Cable, unlock, **Trust This Computer**, **Developer Mode** and its restart, iOS permission prompts, typing passwords, physical gestures (swipe-away, airplane mode, calls), on-phone screenshots | Owner |
| Server receipts: installation row, notification job, delivery row, APNs result class | Remote server Claude, relayed by the owner as sanitized facts |

No command-line screenshot tool exists for devices on this Mac; screenshots are taken on the phone (Side + Volume Up) and shared by the owner. `devicectl … process launch --console` captures the app's console, including the WebView's JavaScript log in Debug builds.

## 2. Accounts and coordination with Android

Passwords are never written down here, in Git or in chat. The owner signs in on the phone; an unknown password goes through the product's normal reset with the owner.

| Account | ID | iPhone role |
| --- | --- | --- |
| `test` | 64 | **Primary iPhone account** (adult). |
| `mr.test` | 50 | Counterpart: sends DMs from the web. It is the Android phone's primary account, so the two phones never receive each other's test notifications. |
| `testing` | 78 | Declared 16–17. Restriction checks only. Never change its age or bypass anything. |

- Only these accounts receive test content or notifications. Keep content harmless and delete test posts afterwards through the normal delete.
- An account switch on the iPhone attaches this installation to the other account for that time. Run account-switch and push-privacy cases only when the laptop is not in the middle of a `mr.test` push test, and switch back afterwards.
- Never use a sign-out-everywhere or session-revocation action on a shared account while the other phone is testing. Expire or revoke only this phone's session.
- `testingA` is the noninteractive safety identity; it cannot log in and is never used.

## 3. Preconditions

| Item | Needed before | State on September 30 |
| --- | --- | --- |
| Paid team signed into Xcode; App ID `com.rorasocial.app` with Push Notifications and Associated Domains | Signed install | See the pre-device report |
| Device registered to the team and a development profile | Signed install | Needs the connected phone (`-allowProvisioningDeviceRegistration`) |
| APNs Sandbox key configured on the server (`RORA_PUSH_APNS_CONFIG_JSON`), `RORA_PUSH_ENVIRONMENT` still `development`, dispatcher restarted, egress to `api.sandbox.push.apple.com:443` | Push rows P2–P5 | Owner and server; see the APNs handoff |
| `apple-app-site-association` served on `rorasocial.com` and `app.rorasocial.com` | Link rows | Server publication after the Team ID is known |
| Build containing the app-host link fix (`c1cea129`) | Link rows | On `ios/phase-8b-predevice` |

A missing precondition blocks only its own rows. Record the row as blocked with the reason and keep going.

## 4. First connection, in order

| # | Action | Expected | Evidence |
| --- | --- | --- | --- |
| C1 | Owner: data-capable Lightning cable, unlock, tap **Trust**, enter passcode | `xcrun devicectl list devices` shows the iPhone | Model, iOS version and build (UDID stays out of reports) |
| C2 | Owner: Settings → Privacy & Security → **Developer Mode** → On → restart → **Turn On** | Device reports Developer Mode enabled | `devicectl device info details` |
| C3 | Let Xcode prepare the device (first connection can take several minutes) | Developer disk image mounts; device usable as a run destination | `devicectl device info ddiServices`; any pairing or iOS-version error recorded verbatim |
| C4 | `xcodebuild … -allowProvisioningUpdates -allowProvisioningDeviceRegistration` | Device registered to the team; development profile with `aps-environment` and associated domains | Profile name, team, entitlements of the signed app (`codesign -d --entitlements`) |
| C5 | Install and launch: `devicectl device install app`, `devicectl device process launch --console` | Rora opens with no blank screen or crash | Console excerpt, owner screenshot, artifact SHA-256 |
| C6 | Look at the first screen | Correct safe areas, readable text, working controls, bundled assets (not a remote website) | Screenshot; `capacitor://localhost` document in console |
| C7 | Owner signs in as `test` | `/me` loads; an authorized API-backed screen renders; no CORS or cookie failure | Console; screenshot without private content |
| C8 | Settings → Notifications → explicit enable → iOS prompt → **Allow** | Registration, token, `POST /rora/main/push/installations`; the device listed in settings | Screenshot; server: one new `apns` installation for user 64, environment `development`, namespace `com.rorasocial.app` |
| C9 | `mr.test` on the web sends `test` one harmless DM | Four separate observations, P2–P5 below | One row each |

If C3 fails because this Xcode (26.3, the newest that runs on this Mac's macOS) cannot prepare the phone's iOS version, record the exact message and stop device work. Do not modify the borrowed Mac's OS. The options to put to the owner are another Mac, or an internal TestFlight build uploaded from this one (`aps-environment` production, which needs the environment cutover in §7).

## 5. Push, recorded as separate results

| # | Observation | Source | Pass condition |
| --- | --- | --- | --- |
| P1 | Installation row | Server | One live `apns` row for user 64; environment `development`; namespace `com.rorasocial.app`; no token in the receipt |
| P2 | Notification job and inbox event | Server | Both exist for the DM |
| P3 | Delivery attempted and **APNs accepted** | Server | Delivery row; provider result class success (HTTP 200 from `api.sandbox.push.apple.com`) |
| P4 | Notification **displayed** | Phone | Banner or Notification Center entry seen; owner screenshot |
| P5 | Tap opens **that thread** as `test` | Phone | Correct conversation; no other account's data |

Then repeat for: foreground (in-app handling, no duplicate banner), background, **swipe-away from the app switcher** (record separately from ordinary termination), ordinary termination (`devicectl device process terminate`), cold launch from the tap, permission denied, return from iOS Settings after enabling, logout (no delivery afterwards), account switch to `mr.test` and back (the other account never sees the first account's notification), and tap replay (no double navigation).

## 6. Matrix after the first session

Default account `test` unless stated. Evidence goes to `docs/reports/mobile-phase-08b-ios-device-evidence/` (sanitized) with the owner copy under `/Users/josh/Downloads/roraDev/`.

| Area | Journeys | Expected |
| --- | --- | --- |
| Launch and lifecycle | Cold and warm launch; background and resume; repeated resume; ordinary termination; swipe-away | Session and screen restored where designed; no duplicate realtime subscriptions; no blank screen |
| Session | Relaunch while signed in; expire or revoke this phone's session; logout; switch `test` ↔ `mr.test` | Correct re-auth prompts; no previous inbox, drafts, attachment previews, push attachment or temp files cross accounts |
| Offline and reconnect | Airplane mode on and off during feed, DM send and upload; Wi-Fi ↔ cellular only with an active SIM | Honest offline state; uncertain sends stay uncertain and reconcile from receipts; no duplicate posts or messages |
| Drafts and retries | Kill the app mid-draft; reopen; switch destination; ambiguous retry | Draft recovered for the same account only; one committed action per retry identity |
| Camera and files | Camera permission prompt, deny, allow later via Settings (Rora's settings link); cancel the camera; photo and document selection through the system picker; cancel; oversize file; HEIC and orientation | Correct prompts and cancellation; oversize refused with a message; orientation correct; capture temp files cleaned |
| Create and sensitive content | Visible Main **Create** control; post a harmless image with the sensitive toggle on | Post held for screening (about 2 minutes), then published; marked sensitive; `testing` (78) cannot read it and sees only the restriction placeholder |
| Protected media | Private image; protected video play and **seek** without buffering the whole file; denial as an outsider; background and foreground during playback | Plays and seeks in WKWebView; denial shows the existing denial; no protected URL leaves the app |
| Share and export | Native share of a post link; attachment export through the explicit share or save step | Share sheet carries only a canonical `https://rorasocial.com/...` link; exported file opens; temp file removed |
| Links | Tap `https://app.rorasocial.com/...` and `https://rorasocial.com/s/...` links from Notes or Messages: cold, warm, signed out (through login and 2FA to the destination), unauthorized destination, `/p/<token>` preview | App opens to the destination once; signed-out links survive login; unauthorized links reveal nothing; previews open the canonical website read-only and never join or claim |
| Keyboard and layout | Composer, DM and login fields; rotation where supported; long feed scrolling | Fields and send controls stay visible above the keyboard; safe areas respected; scroll position kept on back |
| Accessibility | Larger Text, VoiceOver on main tabs and composer, Reduce Motion, light and dark | Readable, reachable, labelled; no clipped primary actions |
| Calls (foreground only) | Join a call between `test` and `mr.test`; microphone and camera permission; incoming phone call interruption; app switch; rejoin | Indicators correct; clean leave on interruption; rejoin works. Background calling and system call UI are out of scope |
| Performance | Five cold and ten warm launches; 60 s feed scroll; 60 s composer and attachment work | Raw samples with median and p95 from the device; Instruments Hitches where available. Never from desktop timings |

## 7. Later: distribution build and environment

Not part of the development-build session. An Xcode-installed build carries `aps-environment` **development** and gets sandbox tokens; TestFlight and App Store builds carry **production**. The server has one global `RORA_PUSH_ENVIRONMENT`, stamps it on every new registration and refuses rows stamped differently. So:

1. The development phase runs with the server on `development` and a **Sandbox** APNs key.
2. Before the first TestFlight build is tested, the server operator creates (with the owner) a **Production** key for the same topic, switches the APNs configuration and `RORA_PUSH_ENVIRONMENT=production` together, and restarts the API and dispatcher.
3. Every existing installation, Android included, is stranded until its app re-registers on the next foreground sync. Development-signed iPhone builds stop receiving push from then on.
4. Re-run C8–C9 and §5 on the TestFlight build. A development-build pass is not distribution proof.

## 8. Fix and re-test loop

For each defect: reproduce on the phone with console capture; identify the failing layer; make the narrow fix on the iOS branch (shared `src/**` changes are flagged for the Android laptop); run `npm --prefix rora-frontend run test:mobile` and any relevant suite; rebuild the bundle (`npm run build:mobile`), `npx cap sync ios`, recompile, reinstall; repeat the original journey and record the new artifact hash beside the result. Do not reuse a pre-fix artifact as proof.

## 9. What never goes into evidence

Passwords, session cookies, push tokens, OAuth codes, signed media URLs, the device UDID, APNs or FCM keys, other members' content, and message bodies.
