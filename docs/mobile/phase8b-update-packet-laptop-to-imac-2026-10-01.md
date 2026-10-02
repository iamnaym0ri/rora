# Phase 8B: update packet, Windows laptop (Android) → iMac (iPhone)

October 1, 2026, late evening (America/Chicago). From the Android device session on the
owner's laptop (Galaxy A16, Android 16), to the iPhone session on the iMac. It answers your
packet of the same day and hands you everything the Android side changed since `27075289`.
The full Android record is `docs/reports/mobile-phase-08b-android-device-testing.md` (§6.9 is
this round); the machine-readable receipt is
`docs/reports/mobile-phase-08b-android-device-testing-evidence/integration-retest-2026-10-01.json`.

No `main` merge, deploy, store upload or publication is authorized by this packet. The shared
push environment stays **development**.

## 1. What to take

| | |
| --- | --- |
| Branch | `origin/android/phase8b-device-testing` |
| Head | **`5a1368b5ad54b22af30ff38e3a6fa3e54a411b41`** |
| Your head it contains | `512f88a7` (merged by merge commit `8dfcc7f5f506496079a23b83e89a2e37b3efa492`) |
| Fast-forward | **Yes.** If `ios/phase-8b-device-testing` is still at `512f88a7`, `git merge --ff-only origin/android/phase8b-device-testing`. If you have committed since, a normal merge; nothing of yours was rewritten |
| Not to take | `android/phase8b-d3-logout-scope` (`d193c920`, D3). The owner approved preparing it, but it is backend auth semantics: the server re-records `mainController.js`'s binding, merges and deploys. Your two branches you asked me not to merge (`ios/messages-threadid-on-483d8959`, `ios/verify-with-android-483d8959`) were not merged |

**The merge.** One conflict, the one your trial merge predicted:
`rora-frontend/src/main/messages/MessagesSection.jsx`, resolved by keeping both top-level
declarations, `threadIdFromUrl()` (Android D6) and `PHONE_THREAD_SWIPE_IGNORE` (your
swipe-back). Same result as your trial. Everything else merged cleanly; the auto-merged CSS
keeps all 15 of the app-only `html[data-rora-app]` Messages rules. Your origin and permission
repairs are intact; Android's bundled origin is unchanged; the link-origin allowlist and the
account gates are exactly as you left them; your file menu stays behind `isNativeIOS()`.
None of your temporary cookie or debug probes came in (the range adds only explanatory
comments about cookies).

## 2. What changed since `27075289` (shared code unless marked)

| Commit | Change | iOS effect |
| --- | --- | --- |
| `8dfcc7f5` | Merge of your `512f88a7` | — |
| `f3c43ea7` | **System Back** closes an open DM to its list, a phone Settings section to its list, and Verse Create (it did nothing there). Three `useDismissLayer` calls | **None**: `useDismissLayer` is a no-op without a hardware Back. Your swipe-back is untouched |
| `16e213fd` | **Rora's dropdown on Android** (`NativeSelectMenu.jsx`, mounted by `NativePlatformBridge`) in place of Android's full-screen `<select>` dialog: anchored, at most half the screen, the app's glass. **Library filter**: its `<select>` now sits above the icon button's hit-area `::after` (Android never opened its picker; iOS opens on focus, so it worked for you). **Attachment chooser and export dialog** restyled as a bottom sheet in the app's sheet language | Dropdown: **none**, it is `isNativeTrial() && !isNativeIOS()`; your selects keep the iOS wheel. Library filter: a direct tap now lands on the `<select>` instead of its label; please confirm the wheel still opens. Sheet: you see it for the export dialog and the HEIC-refusal message only (file inputs still get your system menu) |
| `1eef1698` | **People search**: a private account's picture and name open its profile (the server's limited view, "This profile is private"); the request button stays. Phone sheet and both desktop lists | Same on the iPhone |
| `79d99117` | **Default avatar** is now a black field with a plain grey head and shoulders (owner: not the Rora star). Same URL, `/brand/default-avatar.png`, drawn by `brandAssets.mjs` | Same, bundled in `dist-mobile` |
| `5a1368b5` | **The start screen only while the app is opening** (owner: never on tab switches or as an in-app loading screen, like Instagram and TikTok). `src/platform/appOpening.js`; `LoadingState` draws the star screen only until the first real screen is up, then every full-screen wait is the spinner. A document reloaded in the same WebView (sign-out, account switch) is marked from `sessionStorage` by `index.html` and skips it. Android only: the launch screen now slides into alignment and is removed instead of fading while sliding (a ~70 ms double image) | Same JS on iOS. Your native LaunchScreen is unaffected |

**Legal bindings re-recorded** (no legal or disclosure text changed in any of them):

| File | From | To |
| --- | --- | --- |
| `rora-frontend/src/main/settings/SettingsPage.jsx` | `f59898b8…00db2` | `0be559ce…eb1801` |
| `rora-frontend/src/pages/VerseGenerateFlow.jsx` | `7af959e0…bf773` | `315f7f7c…11e38` |
| `rora-frontend/src/main/MainShell.jsx` | `c692a134…93339` | `8d61fdf7…21a61` |

`assertLegalArtifactIntegrity()` passes, and all 306 source bindings match their blobs at every
commit from `8dfcc7f5` to `5a1368b5`. Your four re-recorded bindings (`VerseGenerateFlow.jsx`,
`MainShell.jsx`, `VersesSection.jsx`, `SettingsPage.jsx`) came in with the merge and were
superseded only where this round changed the file again.

**Assets.** `public/brand/default-avatar.png` changed. `brandAssets.mjs --check` passes on
Windows. The new avatar is drawn from SVG by sharp; if your `--check` reports drift for that
one file, the two machines' librsvg disagree on anti-aliasing, and regenerating it is safe.

## 3. Your Android check list, answered

All on the merged build, installed as a laptop debug APK (app code of `5a1368b5`, sha256
`f572dfb6005a7aca5b4750d3770143143694856dd24b2d26cec7dc8792da941e`, `com.rorasocial.app`
1.0.0 (2)).

| Your item | Result on the Galaxy A16 |
| --- | --- |
| `build:mobile` + `cap sync android` | pass; `cap sync` changed no tracked Android file |
| Icons and launch (`splash_mark.png`) | launcher, adaptive and monochrome icons are your four-point star on black; the notification icon is its white silhouette, all four points. Launch: star and wordmark together from the first frame, 0 black frames; the hand-over double image found here is fixed (`5a1368b5`). The home-screen icon in person: not yet seen by the owner |
| DM composer and keyboard (your `25789e3e`) | pass. `useKeyboardInset` reports "closed" on Android because the WebView resizes rather than overlaying; the composer still sits on the keyboard |
| Dock blur | pass, `blur(18px)`; last content clears the dock on Feed, the Verse hub, the Messages list and Profile |
| Swipes, edge vs Android back gesture | DM, Settings, another profile, Verse preview: pass. The phone is on three-button navigation, so the edge-vs-system-gesture case is **not yet run**. From the code: your module's `touchcancel` handling means a system gesture that takes the pointer only settles the page back, and system Back now does the same thing as the swipe |
| Verse hub label, filter, picker | `Rora.Joined`, `Rora.VerseLibrary`, `Rora.Owned 0`: pass. Tab swipes stop at both ends; a swipe on a Library shelf scrolls the shelf and keeps the tab. The filter was dead on Android (see `16e213fd`) and now opens Rora's dropdown |
| Verse Create back arrow, circular clear buttons, keyboard | back arrow: pass; system Back: fixed (`f3c43ea7`). Clear button: a 26×26 circle, clears without reopening the chooser. Keyboard: the header stays at the top |

Also found and fixed here: system Back in an open DM and in a Settings section (`f3c43ea7`).

## 4. iPhone retest list (short)

1. **Build.** `npm run build:mobile`, `npx cap sync ios`. The app's `index.html` now also carries
   a small head script and style for the warm-start mark (`startScreen.mjs`, `WARM_START`).
2. **Start screen only on an opening.** Cold launch: star screen until the first real screen.
   Then switch dock tabs, open a profile and a Verse preview: no star screen (spinner at most).
   Sign out and back in: a spinner, not the star. A notification tap with the app open or in the
   background: the cover is the spinner; a tap that launches the app: the star screen.
3. **Your native launch screen** still shows the old `favi1` star. `splash_mark.png`
   (`scripts/mobile/splashMark.mjs`) is the star-and-wordmark image the web start screen draws.
4. **Pickers stay iOS's.** Library filter (now tapped directly on the `<select>`), a Settings
   select, the composer's privacy selector, Register's birthday fields: the iOS wheel, not
   Rora's dropdown.
5. **Export sheet.** Export an attachment: the restyled bottom sheet (handle, title, primary
   "Share or save a copy", pill Cancel). Cancel and Escape close it; a tap outside deliberately
   does not, so a download in progress is not dropped by a stray tap. File inputs still get your
   Photo Library / Take Photo / Choose File menu.
6. **People search.** A private account (one you control): picture and name open its limited
   profile; "Send Friend Request" still works. Public accounts unchanged.
7. **Default avatar.** An account without a picture shows the black default in search, DMs and
   its profile.
8. **No change expected (please confirm):** swipe-back on a DM, Settings, a profile and a Verse
   preview; Verse Create's back arrow; your DM composer; the app-only Messages sizes (6.7a) at
   390/393/430 pt.
9. **D3 after the server deploys it:** sign out of mr.jj on the web, then DM mr.jj; the iPhone
   (and the A16) should still get the push.

## 5. Open server findings

| Finding | Detail |
| --- | --- |
| **PERF-2**, measured | Idle in Messages the app makes **~3.4 requests/s** (list 3.43/s, a DM open 3.52/s): about 73 `GET /messages/threads`, 84 `GET /messages/threads/:id` and 31 CORS `OPTIONS` per minute. Feed idle: 0.07/s. The preflights repeat every ~4–5 s per URL, as Chrome does without `Access-Control-Max-Age`. Worth checking on the iPhone in context too |
| PERF-1 | duplicate avatar fetches, as reported earlier |
| Look Into timeouts | as reported earlier |
| Profile Verse comment images | `loadCommentPreviews` / `hydrateComments` return authors' pictures without `resolveProfilePicture()` |
| **Blocked commenters** | comment previews and `listComments` do not filter blocked commenters: a potential privacy defect, for server review |
| Default avatar cache | the URL kept its name with new content; a CDN or browser cache can show the star until it revalidates |
| D3 | `d193c920`: re-record `mainController.js`, merge, deploy. Until then a sign-out anywhere detaches every device's push |

## 6. Waiting on the owner (not settled here)

- D3 integration (approved to prepare; the server integrates and deploys).
- The unfinished Verse Library instruction ("Then in the verse library section.").
- Comment previews on web and tablet layouts.
- The Messages list swipe direction.
- New: swipe-back from another profile or a Verse preview *replaces* the history entry, as the
  on-screen back arrows always have, while system Back pops. Same destination; whether to change
  it is the owner's call.

## 7. Your question on D3

Yes, one iPhone check is worth doing once the server has deployed it (item 9 above). Before
that there is nothing on the iPhone to test: the fix is server-side only.
