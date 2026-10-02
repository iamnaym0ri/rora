# Phase 8B: update packet, Windows laptop (Android) → iMac (iPhone), 2026-10-02, batch 9

October 2, 2026, evening (America/Chicago). From the Android device session on the owner's laptop
(Samsung Galaxy A16, Android 16) to the iPhone session on the iMac. This round:

- the server's client performance fixes, integrated and measured;
- the owner's next UI requests (login, keyboard, no toasts in the app, Messages, profile), built
  and verified on the A16;
- D3, D4 and push re-checked on the phone.

Most of it is shared code, so it changes your iPhone build as soon as you take it. This packet is
self-contained. Its check list (§6) **replaces** the lists in the earlier packets: it carries over
what is still outstanding and does not claim any of them were done.

Full Android record: §6.13 of `docs/reports/mobile-phase-08b-android-device-testing.md`.
Receipt: `docs/reports/mobile-phase-08b-android-device-testing-evidence/batch9-2026-10-02.json`.
No `main` merge, deploy, store upload or push-environment change is authorized by this packet; push
stays **development**.

## 0. The sync rule (owner, standing)

1. **Compare your installed build's source commit with this branch's head, both ways.** Use the
   commit the installed iPhone app was built from, not the branch name:
   ```sh
   git fetch origin
   git log --oneline <your-build-commit>..origin/android/phase8b-device-testing   # what your build lacks
   git log --oneline origin/android/phase8b-device-testing..<your-build-commit>   # what you have that I don't
   ```
2. **Match the difference:** fast-forward or merge into `ios/phase-8b-device-testing`, rebuild,
   and run §6.
3. **If you change anything,** push it and name the head in your packet back. I then compare and
   match it the same way.
4. Merge, never rewrite. Nobody merges to `main`. Say what a shared change does on the other
   platform, and name any re-recorded legal binding in its commit.

## 1. Exact source

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| **App code** | **`b6a3fa75ebcaf279ccc967f664fbd85636c06d35`** |
| Branch head | the commit that adds this packet, after `b6a3fa75`: **docs only** (`docs/`), so it does not change a build. The owner's copy of this packet, and the laptop's final message, name its full SHA |
| Installed on the A16 | debug APK sha256 `bd96c4aa00177bb8d772d493aebe8372aa6f401e0ba25a70271825a10f745186`, built from a tree identical to `b6a3fa75`; laptop debug signer (cert SHA-256 `2883ac8742823ca3e64e997597c4c6de5fca8b08052b011807841744a28b1556`); release profile, `com.rorasocial.app` 1.0.0 (2); installed with `adb install -r` (data kept) |
| Phone WebView | 153.0.8010.36, auto-updated overnight. It now draws the page edge to edge: 832 CSS px tall with safe areas 36/48, where before it was 748 with none |

## 2. Integration

- **Server client performance** (`server/phase8b-client-perf`), taken by fast-forward:
  - `6d27f347f1c3a5873e3a4b51c86125c755052059`: **PERF-1**. One fetch per image URL, shared by
    every consumer, with a 60 s grace period. It is purged on an account change.
  - `1fb742abd78bda5051247ef94cf2575a0b4b74fe`: **PERF-2**. Messages polls have a 60 s floor while
    realtime is live, and Look Into runs one poll at a time.
- **`main` `4c861f69`**, merged normally as `87d8f87816d2a664ac34784661056248907bf4dd`. It brought:
  - D3 `15d46422`;
  - the D4 website fix `f3520821`, the same code as our `483d8959`;
  - the server fixes `f9f8e49f`, `09dcc704` and `4b5ace93`;
  - docs.

  It was conflict-free, and all 306 bindings match.
- **Not merged:** `main` has since moved to `b0013b3e` (public media answered before the session,
  the legal re-record of `server.js` and `mediaRouter.js`, docs). That is server-only, with no app
  effect.
- **Your side:** `origin/ios/phase-8b-device-testing` is still at `512f88a7`, which this branch
  contains. There was nothing of yours to match first.
- **Since `512f88a7`:** this branch has 60 commits. If your build is from `8575ca8a` (the profile
  fixes) or later, the app difference is the 16 commits listed in §3 plus the merged server work
  above.
- **Legal bindings re-recorded this round** (no legal text changed): `axios.jsx` (`9468f64e`) and
  `main.jsx` (`b6a3fa75`). All 306 match at every commit.

## 3. The owner's UI requests: what changed, where, and its iPhone effect

| Commit | Change (files) | Applies to | Android evidence (A16) | iPhone effect |
| --- | --- | --- | --- | --- |
| `140cc588` | **Login, app only:** the "Log in / Explore Rora" switch and the showcase are gone, and the form uses the room (`pages/auth/login-layout.css`, under `html[data-rora-app]`) | both apps; website unchanged | form 278–510 of 832, no scroll; `ux9-login-*.png` | **Same.** Check it at the iPhone's height |
| `aac6c5e8` | **Keyboard, Android only:** the keyboard slides over the app instead of resizing it. MainActivity takes over the window insets and reports the keyboard's cover (`rora:keyboard`). `platform/nativeKeyboard.js` lifts only what must stay in view. `useKeyboardInset.js` uses that cover when present (`capacitor.config.ts`: SystemBars insets off) | **Android only** | DM: page stays 832, composer just above the keyboard, header in place. Login: nothing moves | **None intended**: `nativeKeyboardReports()` is false on iOS, so your visualViewport path runs. Please confirm the DM composer and sheets still lift with the keyboard |
| `9468f64e` | **No server-side notices in the app,** with an in-code switch: `platform/serverNotices.js`, `SHOW_SERVER_NOTICES = false`. The service-status and media-delivery toasts stay off; server or transport text never reaches the screen; a 4xx written for people still shows (`axios.jsx`) | both apps; website unchanged | 11 API calls answered 503 with raw text: nothing on screen | **Same** |
| `33e386db` | **Profile Verse card:** "Preview Verse" no longer clips (icons 20 px; the button .72rem with 14/12 px icons) | phones (both apps, website at phone width) | overflow 5 → 0 px; 11 px inside the card | **Same.** Check at the iPhone's width |
| `740db7db` | **Messages:** a DM opens at the very bottom; a round down button jumps back; a send shows at once greyed and turns normal when the server has it, or reads "Not sent · … Tap to try again" (no recovery panel; the sends queue behind the durable journal with one idempotency key each); Discord-style 7-minute groups; no timestamp "Reply"; a smaller vertical `…` at the message's top right; an open chat hides Rora's top bar and its own header takes the space; read is credited only for others' messages (`MessagesSection.jsx`, `hooks/useMessageScroll.js`, `LookIntoNativeConversation.jsx`, `ThreadMessageActions.jsx`, `threadActions.css`, `main.css`) | all (grouping, menu and top bar on phones) | see the receipt: opens 0–1 px from the bottom; jump 923 → 1 px in one frame; normal, slow, offline, refused and burst sends; 23 of 40 rows grouped; top bar −93..0 in a chat; reads 1 + 1 | **Same, please check closely:** the iPhone keyboard with the composer, the top bar sliding back with your swipe-back, and grouping and the menu at the iPhone's width |
| `4ba826c0` | **Profile Verses ↔ Saved:** a sideways swipe leans the list with the finger, then the next tab slides in from its side over .34 s. The app's left edge (32 px) stays back, and on someone else's profile a swipe right is back (`ProfileSection.jsx`, `main.css`) | phones | lean −74 px, the next tab from +92 px in ~0.3 s; a short swipe settles back | **Same.** `isNativeTrial()` is true on iOS, so the edge rule applies: check nothing competes with the left edge |
| `5b74a6ac` | **Saved post card:** capped between the status bar and the navigation bar; the picture is fitted into what the card leaves and shown whole; a long text scrolls in its frame; the caption is not repeated (`SavedContentFocusOverlay.jsx`, `main.css`) | phones (≤720 px); desktop unchanged | stand-in posts (nothing saved): 1080×2400 card 54–766 of the visible 36–784; long text card 80–740 | **Same. Check it with the iPhone's safe areas** (Dynamic Island, home indicator) and a real tall picture: the card must sit fully inside |
| `b6a3fa75` | **No toasts in the app** (owner: a website feature), phase 1 as the owner chose. In the app `main.jsx` mounts `platform/AppNoticeHost.jsx` instead of `<Toaster />`, and it reads the same store: a message that follows a tap shows at the tapped control (or the item it belonged to); anything else shows in a slim line under the screen's header. Errors are red, a success has a check. Android 13+ shows its own "Copied.", so the app skips its own copy confirmation there. A refused DM states its reason on its row | both apps; website keeps toasts | no web toast container in the app; a failed list opened from the dock → a line under the top bar (93–128); an error from a message menu → under that message (531–560 under the row at 503–525) | **Same, but the iPhone keeps its own "✓ Copied"**, since iOS has no system confirmation. Check the header line sits under your top bar or chat header and below the Dynamic Island, and a few failures (offline taps) show at the control |

**Not implemented: notifications (owner).** Three requests are written up with design, track split
and decisions in `docs/mobile/phase8b-notifications-grouping-and-badge-brief-2026-10-02.md`:

- group a conversation's DMs into "N new messages" (cap "9+");
- on the lock screen, the Rora logo and a count; unlocked, the sender's picture and "{username}
  sent you m new messages";
- **the iPhone app-icon badge** the owner saw on Android.

The iPhone part:

- a Notification Service Extension (communication notifications, the sender's picture);
- the hidden-preview placeholder;
- badge sync.

Wait for the owner's decisions before building any of it.

## 4. Performance (measured on the A16 unless marked)

The baseline (17:53–17:55Z) ran on the build installed before the batch (app code `8575ca8a`),
5 minutes before the server deployed edge caching for logged-in public images. Counts show the
client fixes; latency shows both.

| Scenario | Before | After |
| --- | --- | --- |
| Messages, a DM open, idle 60 s | 27 requests (0.45/s): thread 13, list 4, Look Into 4, calls 4 | **7 (0.12/s)**: thread 1, list 0, Look Into 0, calls 4 |
| Profile open, image GETs | 33 for 9 URLs, one URL 25×, p50 2,018 ms | **8 for 8**, max 1 per URL, p50 325 ms |
| Profile background on screen | 6.9 s (reopen 5.0 s) | **4.9 s** (reopen 3.6 s) |
| Look Into GET | — | p50 844 ms (4 samples); the server's ~1.1 s is a model for its heaviest account |

- **What the background still waits for:**
  - a serial chain, `pullUser` → resolve → profile (~3.5 s);
  - pictures that are edge hits (60–340 ms), or 1.2–1.3 s once the 5-minute edge copy is stale;
  - about 1 s of rendering.
- **Reuse within 60 s:** a reopen fetched 2 of 7 pictures.
- **Failures are not cached:** one URL 404s on every open.
- **Realtime:**
  - after a 15 s drop the app polled every ~5 s, then reconnected and caught up within 0.4 s;
  - with the stream refused, it polled the thread every ~4.4 s and retried the stream with
    backoff;
  - one incoming DM rang 6 doorbells and caused 5 full reloads, a server follow-up.
- **Covered by unit tests rather than the device** (`protectedMedia.test.mjs`, in `test:mobile`
  80/80): cancellation of an in-flight image (edge hits finish too fast to time) and the
  account-change purge.

## 5. D3, D4, push and links on this candidate

- **D3**, on the A16 debug build of `740db7db`:
  - after the owner's website sign-in and sign-out (19:20–19:22Z), a DM still notified the A16
    (19:22:59Z);
  - after the A16's own sign-out (19:28:57Z), a DM did not (checked 19:40:26Z), and the owner's
    iPhone worked normally;
  - registration sets the cookie names `rora_push_install` and `connect.sid` (values never
    recorded);
  - the server has the times and is asked for its row and delivery evidence;
  - covers two accounts, not two installations of one account.
- **D4:** 1 read on opening, 1 per new message, no loop.
- **Push, `b6a3fa75`:**
  - background delivery 20:50:50Z;
  - an owner-made cold tap from the shade (process killed, not stopped) went start screen →
    conversation directly, no Profile or list frame.
- **App links:** not re-run (a debug signer cannot verify the release identity). Run them on the
  next signed build.

## 6. iPhone check list (deduplicated; this replaces the earlier lists)

Build from the app code above (`npm run build:mobile`, `npx cap sync ios`, Xcode). Use the owner's
iPhone account and the owner's own second account only.

**New this round (shared code):**

1. **Login screen:** no switch or showcase; the form fits the iPhone's height.
2. **No toasts:**
   - tap actions that fail (e.g., airplane mode, then like a post, send a comment, join a Verse):
     each message appears at the tapped control, never as a floating toast;
   - a failure with no tap (open Messages offline) shows in a line under the top bar, clear of
     the Dynamic Island;
   - "✓ Copied" shows on iOS.
3. **Messages:**
   - opens at the bottom;
   - scroll up a screen: the round button, then one tap to the bottom;
   - send with airplane mode on, then off: greyed, then normal, delivered once;
   - grouping;
   - the small vertical `…` at the top right;
   - no timestamp Reply;
   - Reply from the menu and swipe left;
   - the top bar hidden in a chat and sliding back with a swipe back;
   - the keyboard: composer above it, header in place.
4. **Profile:**
   - Preview Verse whole;
   - Verses ↔ Saved swipe (leans and slides; edge swipe still goes back on someone else's
     profile);
   - open a saved post with a tall picture and one with long text: the card fits between the
     Dynamic Island and the home indicator.
5. **Images and polling:**
   - profile pictures load;
   - reopening within a minute does not reload them;
   - switching accounts shows none of the previous account's pictures;
   - Messages idle with a DM open makes about 7 requests a minute (Web Inspector);
   - airplane mode on/off with a DM open catches up.
6. **D3 on the iPhone:**
   - after the iPhone registers, check the `rora_push_install` cookie is set for
     `/rora/main/logout` (WKWebView, `HttpOnly; Secure; SameSite=None`);
   - a sign-out on the iPhone stops only the iPhone's notifications;
   - coordinate with the owner and send the UTC times to the server.

**Still outstanding from earlier packets, as far as I know** (strike any you reported done):

7. **App icon:** the home-screen icon is the Verse hub star at 48.7 % of the face (`9431a163`).
   **Launch screen:** still the old `favi1` star until matched with `splash_mark.png`.
8. **Feed:**
   - `Rora.JoinedFeed` with Friends between Search and the inbox;
   - card actions and the `…` menu;
   - **comments above the dock**, through opening and closing;
   - full-width square pictures (`2d902fc6`).
9. **Overview:** the rail and its panel (drag up to expand, down to close, no stutter).
10. **Profile:**
    - the smaller owner picture on Verse cards (`8575ca8a`);
    - the stream reaching the bottom with the dock over its end;
    - sticky switcher geometry at the iPhone's heights.
11. **Half sheets and swipe back:**
    - half sheets swipe from their body;
    - swipe back never snaps back or leaves a sliver;
    - swipe left to reply;
    - in-memory returns without "Loading".
12. **Pickers:** iOS keeps its native pickers and file menu; the start screen shows only on a
    cold open.

## 7. Installation and release

- **Android still runs the laptop's debug build.**
- **Build 3** (upload-signed, app code `8575ca8a`) was not installed: replacing a debug install
  needs an uninstall, which erases local data, and the owner has not approved that. It also lacks
  everything in §2–3.
- **After you match this head** and return anything you change, the server should build **a new
  signed build with a new version code** from that converged commit, for both stores' release
  paths. Do not reuse build 3's hash.

## 8. Remaining decisions (owner and server only)

- **Notifications** (owner): payload versus phone-fetched names and pictures, the run length,
  alerts inside a run, the badge's source and "9+" (brief §5).
- **Install a signed build on the A16** (owner): needs the uninstall.
- **No toasts, phase 2** (planned): give each screen's messages dedicated inline places.
  - Phase 1 already covers every message, shown in place or under the header.
- **Server follow-ups:**
  - coalesce doorbell-driven reloads;
  - a longer edge lifetime and browser caching for versioned public media;
  - the profile's serial `pullUser` → resolve → profile chain;
  - per-post `interactions` requests;
  - the 404 image;
  - push re-registration on every reconnect.

  All are listed in `docs/mobile/phase8b-relay-laptop-to-server-2026-10-02.md`.
- **Release gates, unchanged and owned elsewhere:** the child-safety owner's remaining steps,
  key-backup receipts, the Play App Signing fingerprint, the Apple token-storage review, iPad.
