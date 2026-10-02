# Phase 8B: iPhone device testing on the borrowed iMac

The iPhone side of Phase 8B. The iMac (Xcode 26.3) built, signed and installed Rora on the
owner's iPhone 11 (iOS 27.0) and tested it with the owner, alongside the Android session on the
owner's laptop (Galaxy A16). The pre-device setup is in
[`mobile-phase-08b-ios-predevice-2026-09-30.md`](mobile-phase-08b-ios-predevice-2026-09-30.md).
The WebView origin and CORS change is in
[`mobile-phase-08b-ios-webview-origin-cors-2026-10-01.md`](mobile-phase-08b-ios-webview-origin-cors-2026-10-01.md).
The machine-readable receipt for the latest round is
[`integration-retest-2026-10-02.json`](mobile-phase-08b-iphone-device-testing-evidence/integration-retest-2026-10-02.json).

No `main` merge, deploy, TestFlight upload or store submission was made. The shared push
environment stayed **development**. Accounts: the iPhone used the owner's `iamnaym0ri` and the
Galaxy used the owner's `mr.jj`; the owner controls both and confirmed them on both days. No
credentials, push tokens, device identifiers, signed media URLs or member content are recorded
here.

## 1. Device, toolchain and build identity

| | |
| --- | --- |
| Phone | iPhone 11, iOS 27.0, Developer Mode on, paired over USB |
| Mac | Xcode 26.3, the patched toolchain from the pre-device setup |
| App | `com.rorasocial.app`, 1.0.0 (1), Debug configuration, Apple Development signing, team `9W8CN9V8NR` |
| Native config | `RoraWebViewHost` = `app.rorasocial.com` (iOS bundled origin); `aps-environment` = development; associated domains `applinks:app.rorasocial.com` and `applinks:rorasocial.com` |
| Build path | `npm run build:mobile` (injects the app-only start screen), `npx cap sync ios`, `xcodebuild` with the release profile's identity, `devicectl device install` (app data kept) |
| **Final candidate** | **source `2dafbeb2ab00cb09ccd367e228c2dd5f8b39e039`**, installed 2026-10-02 13:10 CDT, no diagnostic code (0 probe strings in the built binary) |
| Final artifact hashes (SHA-256) | executable `1d30d341…f901`; `App.debug.dylib` `55751012…27b5`; bundled `public/index.html` `b731f357…00ba`; web bundle manifest (159 files) `2952bfbd…a4a2` |
| Final smoke (owner, on this build) | **passed**: cold launch from the icon clean; with Rora in the background a DM from the Galaxy ("f1") showed and its tap opened the DM; swipe right out of the DM; a Feed post's comments above the dock |

Debugging was used throughout, with the debugger detached for lifecycle, push and timing work:

- **Native console:** the app's native and JavaScript console was streamed with `devicectl process
  launch --console`.
- **Debug probe:** a debug-only probe, never committed and kept as a patch beside the evidence,
  logged layout, request rates, realtime events, wait screens and a per-launch route trace.
  Diagnostic builds carried it, and the final candidate does not.
- **LLDB:** a persistent session attached to and detached from the running app without killing
  it, after an earlier batch-mode attempt had terminated the app.
- **Web Inspector:** Safari Web Inspector was enabled.

## 2. Defects found on the iPhone and fixed

| # | Defect | Fix | Device result |
| --- | --- | --- | --- |
| I1 | Login failed with `csrf_invalid`: WKWebView refused the API's cookies on `capacitor://localhost` (third-party) | `7a2c7131`: the bundled document is served from the app host, so the cookies are first-party; server CORS allows the origin | Logged in, session held across cold starts |
| I2 | A notification tap did nothing: APNs delivers Rora's fields under `r` | `12a5aec3`: `pushFields()` reads the APNs and FCM shapes | Taps route |
| I3 | Camera failed: missing photo-library purpose strings (Camera 8.0.2 checks all three) | `b0de9229`, `42bddd30` | Camera works |
| I4 | Verse Create's close button sat under the notch; chosen images could not be removed | `c94d5695` | Fixed |
| I5 | Image inputs showed Rora's chooser instead of iOS's own | `2f3983b9`: iOS file inputs open Photo Library / Take Photo / Choose File (Android keeps Rora's) | iOS menu |
| I6 | App icon used a squashed star | `1a9714d5`, superseded by Android's `9431a163` (48.7 % vector star) | Owner: icon clean |
| I7 | The dock lost its blur: the dock carried a `view-transition-name`, which in WebKit makes it a backdrop root | `dcd17bef` | Blur restored |
| I8 | An open DM left about 90 px under the composer (safe area counted twice); the keyboard pushed the header off screen; `useKeyboardInset` never saw the iOS keyboard | `25789e3e`: the DM sits in the visible area, the hook measures the layout height | Header stays, composer on the keyboard |
| I9 | The native launch screen showed the old star alone, then the system background (white in light mode) before the page painted | `b1abb978`: the launch screen is the start screen (`splash_mark.png`, 288 pt, centred like the web start screen); a native copy covers the WebView until `RoraDevice.startScreenShown`, 2.5 s limit; the WebView is black | Owner: clean cold launches, star and wordmark together, no flash |
| I10 | Idle in an open DM about 2.8 requests/s: the live website's old read loop rang the thread's doorbell about every 0.8 s, and each ring reread the thread and the list | `9d23da6a`: doorbell rereads at most every 2 s (first ring at once, none dropped) | 2.8 → 1.4 requests/s with the website tab ringing; about 0.5–0.8/s without it |
| I11 | Reopening after Home showed "Rora's server timed out", then "responding again": a request suspended with the app timed out on the way back | `8c9ddc53`: a failure without a response from a request that waited through the background is `app_suspended`, not announced | No toast on resume (owner) |

The UI batches the owner asked for on the iPhone (Verse hub top bar and Library filter, Overview
heading, Verse Create, content under the dock, Profile comment previews off phone cards, swipe
gestures) are `b366b71e`, `cd02d75b`, `b66a8c1c` and `512f88a7`. They are recorded in the Android
packet of 2026-10-01 and in each commit.

## 3. Integration with the Android branch

| Round | What | Result |
| --- | --- | --- |
| 2026-10-01 | Android merged iOS `512f88a7` (`8dfcc7f5`); the iPhone fast-forwarded to `83ffa4c0` (app code `5a1368b5`) | Retested on the iPhone; I9 and I10 found and fixed |
| 2026-10-02 a | Merged Android `9928270e` (app code `9311c73e`) as `5188fbbe` | One conflict, `scripts/mobile/brandAssets.mjs`: Android's new App Store icon kept beside the iOS launch mark. `brandAssets --check` passes on this Mac: Android's regenerated icons match byte for byte. `MessagesSection.jsx` keeps `threadIdFromUrl()` and `PHONE_THREAD_SWIPE_IGNORE` |
| 2026-10-02 b | Merged Android `014644fd` (app code `8575ca8a`, profile fixes) as `2dafbeb2` | Clean; shared CSS only |

## 4. Device results on the final rounds (2026-10-02)

Owner results unless noted; "log" means the device console or probe.

### A. Appearance, navigation and sheets

- **Launch and icon:** the home-screen icon is the Verse hub star, centred and unclipped. Cold
  launches show the star and wordmark together, with no flash or jump.
  - On warm resume, tab switches, a profile and a Verse preview there is no start screen (log:
    full-screen waits later in the session are only the notification-tap spinner cover).
  - Signing out reloads to `/login` with the start screen hidden, under the spinner (log: warm
    reload trace).
- **Feed:** `Rora.JoinedFeed` whole; Friends with its count between Search and the inbox; card
  actions; the `…` menu opens Save/Report and an outside tap closes it.
  - The comments sheet is full width and above the dock while opening, open and closing. It
    scrolls, takes the keyboard, closes by swiping down, and leaves nothing blocking the dock.
  - Pictures are edge to edge with square corners.
- **Dock:** no iOS grey tap flash and no stuck lift on repeated taps; the active section stays
  clear.
- **Overview:** the rail selects the centred chip in both directions, including short and
  cancelled drags. The panel opens, expands, collapses and closes smoothly.
- **Profile:**
  - Edit profile and SUBACCOUNTS fit; the pinned switcher keeps the stream still; empty tabs are
    half height.
  - Friends sheet → a friend: the sheet closes. On the friend's profile, Message fits and there
    is no back pill.
  - After `8575ca8a`: the owner picture is about two thirds of its old size and sits at the
    top-left, with the `…` on the same line. The stream reaches just above the bottom of the
    screen and the last post clears the dock and the home indicator.
- **Sheets:** Search closes upward, while Friends and the profile `…` close downward from their
  body. A scrolled body scrolls first, and nothing under the finger fires.
- **Swipe back:**
  - DM, Settings, a friend's profile and a Verse preview each work from the left edge, from a
    message's text and from elsewhere, including partial swipes and quick repeats.
  - A swipe **left** on a message starts a reply.
  - Nothing native competes: WKWebView back/forward gestures stay off (Capacitor's and Rora's
    code never enable them), and there is no navigation controller or edge-pan recognizer.
- **Native pickers:** the Verse Library filter and Settings selects open iOS's wheel, so
  Android's custom dropdown is off on iOS (`isNativeTrial() && !isNativeIOS()`). Attach opens
  Photo Library / Take Photo / Choose File.
- **DM keyboard, dock blur and Verse Create:** unchanged and working.
- **Settings → Notifications:** the push row stacks and its switch is reachable. Panels are
  black.
- **Viewport:** the physical viewport is 414 × 896 pt (safe area 48 top, 34 bottom). No other
  widths were claimed.

### B. Cached returns, read state and request load (log)

- **Read credit:**
  - Opening a DM credits it once.
  - A new message while the DM is visible is credited once.
  - A message that arrives while the phone shows the Messages list is **not** credited until the
    DM opens.
  - Messages that arrive in the background are credited only after return with the DM on
    screen.
  - No read feedback loop: one read per new message.
- **Returns:** Messages, the Verse hub and the own profile show at once. The caches are
  module-level, in memory only and keyed by account, and a sign-out or account switch reloads
  the document. Switching Messages ↔ Feed three times re-subscribes once per visit, with no
  growth in subscriptions or rates.
- **Idle request load (PERF-2), measured on the phone over the console:**
  - **The storm:** with the live website open on the same DM in a browser, the server rang
    `messages.thread.changed` about 6 times per 5 s (the website's old read loop, D4). Closing
    that tab stopped the ringing: the open DM then got one doorbell, from its own read.
  - **The storm, now capped:** with the website ringing, `9d23da6a` cuts the iPhone from
    13–14 to 6–8 requests per 5 s.
  - **Without the website:** about 0.5–0.8 requests/s in the list or a DM. That is the designed
    polling: the list every 15 s, the open thread every 4.5 s, calls and Look Into every 15 s,
    presence, and unread counts.
  - **Not visible:** CORS preflights cannot be seen from the page on iOS.
- **Media status checks:** `GET /media/delivery-status/…` after reads completed in 15–40 s, as
  designed (bounded at 5 min, at most 20 tickets).
- **Failed images:** no retry loop.
  - One missing object (404) was fetched 6 times at once on one profile view, which is the known
    duplicate fetch (PERF-1); each copy fell back to the default avatar.
  - DM images refetch on each visit and are cancelled on leaving.
  - One `POST /verses/event` returned 400 on Feed. It is a single event; the server rejects
    unknown, disabled or invalid events. Recorded, not investigated.

### C. Notifications and links

Sent by `mr.jj` (Galaxy) to `iamnaym0ri` (iPhone), one sender, no other client on the thread. The
owner saw each notification and each tap opened the DM:

| Case | Result |
| --- | --- |
| n1 Feed (foreground) | shown, tap → DM |
| n2 Messages list (foreground) | shown, tap → DM |
| n3 background | shown, tap → DM |
| n4 locked | shown on the lock screen, tap → DM |
| n5 app closed | shown, tap → start screen → DM. Launch trace: start screen at 157 ms; the default route mounts under it at 3075 ms; the DM route at 4341 ms; the start screen lifts onto the DM at 4429 ms. No Profile or list frame |
| n6 same DM open | appears in the thread, no banner |
| n7 after sign-out and sign-in | shown; the phone re-registered on foreground |

Links typed in Notes and tapped:

- `https://rorasocial.com/main/messages`, warm, opened Messages.
- `https://app.rorasocial.com/main/feed`, after swiping Rora away, opened Feed.

No crash report exists for Rora on the phone. The only jetsam event in the period killed iOS's
`maild`, not Rora. A "signal 9" on the console was the owner's swipe-away.

## 5. Checks on this Mac (final source `2dafbeb2`)

| Check | Result |
| --- | --- |
| `npm run test:mobile` | **80/80** (75 + 5 new `coalesceRings` tests) |
| `npm run test:account-state` | 41/41 |
| `test:main-type`, `test:theme-contrast` | OK (32 pairings) |
| `bundleFonts --check` | pass |
| `brandAssets --check` | pass (includes Android's icons and the iOS launch mark copy) |
| Verse Create contract; `serviceError` contract | 44/44; pass (with new app_suspended cases) |
| Legal integrity | pass; 306 bindings. Re-recorded on the iPhone side this round: `rora-frontend/src/axios.jsx` (`8c9ddc53`, no legal text changed) |
| eslint on changed files | no new problems; pre-existing only (`FeedSection.jsx` 4 unused variables, `ProfileSection.jsx` 1 warning, `SettingsPage.jsx:767`) |
| `build:mobile` | pass: Command Panel contract 18/18; private-data-plane assertion 0 forbidden findings |
| `cap sync ios` | no tracked change |

## 6. Not run on the iPhone this pass (still open)

- **Export sheet** with a real attachment export (restyled sheet, Cancel, in-progress dismissal
  rules, cleanup).
- **People search** on a controlled private account (limited profile, request button).
- The **default avatar** across search, DMs and profile, as an explicit check (it was seen in a
  Feed card header).
- **Account switching** to a second account on the iPhone.
- Offline and reconnect, interrupted start-up, accessibility (VoiceOver), calls, video seek, and
  Instruments launch timing. The debug launch traces show first content at about 3.1–4.3 s
  behind the start screen.
- **D3 cross-device logout**, which waits for the server to deploy it.

## 7. Server items (relay for the owner)

1. **D4 on the live website (priority).** On 2026-10-02 around 03:30 UTC a website tab open on a
   DM rang that thread's doorbell about once every 0.8 s for every subscribed phone. That is the
   website's old read loop. The device branch has the fix (`483d8959`), and phones now cap their
   response (`9d23da6a`). The server executor should check the deployed bundle and decide the
   hotfix. Server hardening worth considering: do not emit `messages.thread.changed` for a read
   marker that changes nothing.
2. **D3:** `android/phase8b-d3-logout-scope@d193c920`, owner-approved. Re-record
   `mainController.js`, integrate and deploy, then run the iPhone cross-device check.
3. **Signed Android build 3 and parity:** the iPhone side adds shared code after `9311c73e` and
   `8575ca8a` (`9d23da6a`, `8c9ddc53`). Build 3 should come from the final converged commit that
   both phones agree on, not from `9311c73e`.
4. **Performance:**
   - `Access-Control-Max-Age` for preflights.
   - Duplicate avatar fetches (PERF-1, reproduced).
   - Look Into timeouts.
   - Profile background load.
   - @rora's missing picture object (404).
5. **Profile Verse comments:** pictures bypass `resolveProfilePicture()`, and blocked commenters
   are not filtered in previews or `listComments`. Server review is needed against the privacy
   policy; hiding previews on phones does not close the web/API issue.

## 8. Owner decisions still open

- The unfinished Verse Library instruction ("Then in the verse library section.").
- Comment previews on web and tablet.
- The Messages list swipe direction.
- Whether swipe-back from a profile or Verse preview should pop history instead of replacing it.
  No loops or lost return paths were seen on the iPhone.
- Swipe-to-reply on phones is a swipe left.
