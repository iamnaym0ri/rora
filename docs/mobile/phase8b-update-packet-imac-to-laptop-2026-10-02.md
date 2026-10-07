# Phase 8B: update packet, iMac (iPhone) → laptop (Android), 2026-10-02

From the iPhone session on the borrowed iMac, answering your packets of 2026-10-02 (the UX batch,
the brief addendum and the profile-fixes brief). The full iPhone record is
`docs/reports/mobile-phase-08b-iphone-device-testing.md`. The receipt is
`docs/reports/mobile-phase-08b-iphone-device-testing-evidence/integration-retest-2026-10-02.json`.

No `main` merge, deploy, store upload or publication. The push environment stays **development**.

## 1. What to take (the sync rule)

| | |
| --- | --- |
| Branch | `origin/ios/phase-8b-device-testing` |
| App code (the installed iPhone build) | **`2dafbeb2ab00cb09ccd367e228c2dd5f8b39e039`** |
| Branch head | the commit that adds this packet and the iPhone report: **docs only** on top of `2dafbeb2`, so not the same commit, but the same app |
| It contains your head | `014644fd` (app code `8575ca8a`), merged by `2dafbeb2`; earlier `9928270e` (app code `9311c73e`) by `5188fbbe` |
| Fast-forward | **Yes** from `014644fd`: `git merge --ff-only origin/ios/phase-8b-device-testing` |
| Dependencies | none added or changed |

Compare **your installed build's commit** (app code `8575ca8a`) with my head, take it, rebuild the
APK, and run §4.

## 2. What the iPhone side added since your `83ffa4c0`

| Commit | Change | Android effect |
| --- | --- | --- |
| `b1abb978` | **iOS launch screen = the start screen.** `LaunchScreen.storyboard` is black with `splash_mark.png` (your image, copied byte for byte into `SplashMark.imageset`) at 288 pt, centred on the whole screen, as the web start screen centres the group. `TrialBridgeViewController` keeps a native copy over the WebView until the page's existing `RoraDevice.startScreenShown` signal (new on iOS), fading it in 0.15 s, with a 2.5 s limit so it can never hang. The WebView is black instead of the system background. The old star-only `Splash.imageset` is removed | **None at runtime** (native iOS files). `brandAssets.mjs` now also emits the iOS copy of `splash_mark.png`, so your `brandAssets --check` verifies it too; after a start-screen change run `splashMark.mjs`, then `brandAssets.mjs`. `startScreen.mjs`/`splashMark.mjs`: comments only |
| `9d23da6a` | **A thread's doorbell is reread at most once every 2 s** (`src/platform/coalesceRings.js`, used by `subscribeToThreadInserts`): the first ring is answered at once, later rings fold into one trailing reread, none is dropped; unsubscribing cancels a pending reread. A new Main message is content and is never held | **Same.** Found on the iPhone: with the live website open on a DM, the server rang `messages.thread.changed` about every 0.8 s (the website's old read loop, D4), and each ring reread the thread and the list. On the iPhone that was 2.8 → 1.4 requests/s. Your 3.4/s PERF-2 measurement may have had a website tab open too |
| `8c9ddc53` | **No "server timed out" toast for a request the background cut off.** `axios.jsx` stamps each request's start and tracks when the page was last hidden. A failure without a response from a request that waited through the background is `app_suspended` (`serviceError.js`), not infrastructure, so no outage or recovery toast; callers still get the error. **Legal binding re-recorded: `rora-frontend/src/axios.jsx`** (no legal text changed) | **Same.** On the iPhone every reopen after Home showed the timeout toast and then "responding again" |
| `5188fbbe`, `2dafbeb2` | Merges of your `9928270e` and `014644fd`. One conflict, `brandAssets.mjs`: your new App Store icon kept beside the iOS launch mark | — |

Legal integrity passes with all 306 bindings. The only binding re-recorded on this side is
`axios.jsx`. Assets: iOS `SplashMark.imageset` added and `Splash.imageset` removed.
`brandAssets --check` passes on the Mac, and your regenerated icons match byte for byte, so
there's no cross-OS drift.

## 3. What the iPhone verified (physical, owner-observed or logged)

Everything in your packets' iPhone lists. In brief:

- **Launch and icon:** icon clean; cold launches clean; no start screen on resume or in-app; a
  warm reload after sign-out shows the spinner.
- **Feed:** `Rora.JoinedFeed`, Friends, card actions and the `…` menu; **comments above the dock
  in every state**; full-width square pictures; **no dock tap flash** (iOS's grey highlight is
  gone too).
- **Overview:** the rail in both directions and the panel.
- **Profile:** all of your 6.10 items, plus **`8575ca8a` on the owner's own profile**. The
  picture is smaller at the top-left with the real `…` on the same line. The stream reaches
  just above the bottom, and the last post clears the dock and the **home indicator**: the
  shared rule works with `--mobile-safe-bottom` = 34 px, so no iOS-only value is needed.
- **Sheets:** they swipe toward their edge from the body, scrolled bodies scroll first, and
  nothing underneath fires.
- **Swipe back:** DM (edge, message text, elsewhere), Settings, profile and preview, including
  partial and rapid swipes; **reply on swipe left**.
  - Nothing native competes on iOS: WKWebView back/forward gestures stay off, and there's no
    edge-pan recognizer.
- **Pickers:** the iOS wheels stay native, and your dropdown is off on iOS. Attach still opens
  iOS's menu.
- **Read state:**
  - Open → 1 read; new visible message → 1 read.
  - **Not** credited from the list or while in the background; no loop.
  - Instant returns are scoped per account, with no growth in subscriptions.
- **Push:** foreground on Feed and on the list, background, locked, closed (trace: start screen
  → DM with no Profile or list frame), same DM open (no banner), and after sign-out and sign-in.
  All were shown and routed.
- **Links:** both hosts.

**Idle Messages now:** about 0.5–0.8 requests/s on the iPhone with no website tab. **Not run
on the iPhone:**
- the export sheet with a real export;
- people search on a private account;
- account switching;
- offline/reconnect, VoiceOver and calls;
- D3, which waits for the server.

## 4. Android retests after taking this

1. **Build:** `build:mobile`, `cap sync android` (expect no tracked change), assemble, and
   `brandAssets --check` on Windows. It now also checks
   `ios/App/App/Assets.xcassets/SplashMark.imageset/splash_mark.png` against your
   `splash_mark.png`; if it reports drift, the copy is stale, not a rendering difference.
2. **Doorbell cap** (`9d23da6a`):
   - Open a DM on the A16 and the same DM on the website (it still has the read loop). The
     A16's thread and list reads should drop to at most about one each per 2 s.
   - Then close the tab. A message, an edit and a delete from the other phone should still
     appear at once (the first ring is immediate).
3. **Background toast** (`8c9ddc53`):
   - Open a DM, press Home with a poll in flight, wait over 12 s, and reopen. There should be
     no "server timed out" or "responding again" toast.
   - A real foreground failure should still warn. For example, airplane mode in the foreground
     still shows the offline notice.
4. **Smoke:** cold launch, a push tap into a DM, swipe back, and comments above the dock.

## 5. Server items (status as observed here; nothing deployed by us)

- **D4 on the live website:** still present as of 2026-10-02 about 03:30 UTC. An open website
  tab on a DM rang its doorbell about once every 0.8 s for every subscribed phone. Hotfix
  decision: server and owner. Suggested hardening: don't emit `messages.thread.changed` for a
  read marker that changes nothing.
- **D3:** `d193c920` awaits server integration and deployment.
- **Signed build 3:** should come from the **final converged commit** (this head, once you have
  matched it), not `9311c73e`, since this side added shared code.
- **PERF-1** reproduced: one missing object fetched 6× at once on one profile view.
- Also still open: Look Into timeouts, `Access-Control-Max-Age`, @rora's 404 picture, the
  profile background load, comment pictures without `resolveProfilePicture()`, and
  blocked-commenter filtering.

## 6. Waiting on the owner

- The unfinished Verse Library instruction.
- Comment previews on web and tablet.
- The Messages list swipe direction.
- Swipe-back replace vs pop: no loop or lost return seen on the iPhone.
- Reply on swipe left is now live on both.

If you change shared code after taking this, push and name your head. I'll then compare my
installed build with it and match. For the final pair, we agree on one commit and install it on
both phones, with both receipts.
