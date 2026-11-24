# #2761: one Back leaves a legal reader opened from Settings (android, 24 Nov 2026)

**Request:** owner #2761. On /terms, /privacy and /legal/upcoming opened from Settings › Legal, the first Back did
nothing and the second left to the Settings rail. Expected: one Back (the key, Android's gesture, the iOS edge swipe, or
the page's own arrow) returns to Settings › Legal; the next Back is Settings' own.

**Status: FIXED** (source, tests, A16 proof on an unreleased served bundle). No install: it rides the next phone release.

## Cause
- A reader opened from inside Rora shows **over** the screen it came from. `InfoRouteHost.jsx` keeps that screen
  mounted, `hidden` and `inert`, and renders the reader beside it.
- The hidden screen's layers stay on the native back stack (`platform/backStack.js`). Settings registers one while a
  phone section is open (`SettingsPage.jsx:822`, `useDismissLayer(isPhone && Boolean(phoneSectionKey), goBackInSettings)`).
- The reader registered no layer of its own. So Android's Back (`NativePlatformBridge.jsx:403`, `dismissNativeTop()`)
  closed Settings' Legal section out of sight. The second Back was one step of history, to Settings with no section
  open: the rail.
- The edge swipe did nothing on a reader. The top swipe page (`swipeGestures.js`) was the hidden Settings page, whose
  rect is 0 wide, so no swipe could start. iOS has no Back key, so on an iPhone the arrow was the only way out.
- `escapeTopModal` already skips layers behind `inert`; dismiss layers and swipe pages had no such rule.

## Fix: `rora-frontend/src/pages/legal/InfoPageFrame.jsx`
This follows the app's back pattern for full pages (Settings, a profile, a DM): `useSwipeBack` plus `useDismissLayer`.
- `useDismissLayer(Boolean(origin), back)`. A reader opened from inside Rora (it has an `infoOrigin`) is a back layer.
  It mounts after the screen behind it, so it is on top, and one Back runs the reader's own `back()`. That is the
  arrow's step: `navigate(-distance)` to the screen it came from, which still has its section open.
  - Readers opened straight from a link (no origin) keep their old Back. Nothing changes for them.
- `useSwipeBack({ enabled: isPhone, element: page, onBack: back })`, with `ref={page}` on the `.info-page` root. On a
  phone the reader is the top swipe page, so the edge swipe takes the same step.
- The arrows (header and footer) are unchanged (`onClick={back}`). The key and the arrow go back at once, as the arrow
  did before. The swipe follows the finger.
- One frame covers all nine reader routes: /terms, /privacy, /legal/upcoming, /legal/history, /contact,
  /community-guidelines, /child-safety, /takedown-request and /delete-account. Each renders `InfoPageFrame` directly or
  through `LegalDocument`/`CurrentPolicy`, and the test walks the imports to prove it.
- Side effect, in the same direction: a reader opened over a Verse home is no longer absorbed by the home's layer.

**Other Settings readers (asked in item 1):** Settings' Support section opens no reader. The other Settings links are
Contact (`/contact#privacy-requests`, "Request a birthday correction") and the reader's own tabs and footer (Upcoming,
History, Contact us, Community guidelines, Child safety standards, Request intimate image removal). Those links replace
the reader, keep the Settings origin and had the same double Back. All of them now take one Back (A16 table below).

## Bindings
`InfoPageFrame.jsx` is bound: re-recorded in `shared/legal/release.json`.
`node C:/Users/Joshua/rora-coordinator/refine/tools/checkBindingsAtRef.mjs C:/rw/refine HEAD` = **356 bound files, 0 problems**.

## Tests
- `node --test src/pages/legal/infoBack2761.test.mjs src/platform/dismissLayer.test.mjs src/pages/legal/CurrentPolicy.test.mjs src/pages/legal/UpcomingPolicy.test.mjs src/pages/legal/currentLegal2219z.test.mjs`
  (from `rora-frontend`) = **38/38**.
- New: `infoBack2761.test.mjs` (5 tests). It covers the following:
  - the old double Back, modelled on the real back stack;
  - the fixed order (reader, then Settings' section, then the rail);
  - a reader over a Verse home;
  - the wiring in `InfoPageFrame`;
  - every `InfoRouteHost` route renders `InfoPageFrame`.
- `eslint` on both files: clean.
- Web bundle compile (release env, `vite.mobile.config.mjs --mode native-trial`): OK, entry `index-FElQaEvt.js` (the
  `--base https://l04.invalid/` serving build; the release build's entry hash will differ).

## A16 proof (account 28; Back key, edge swipe and arrow; reading only)
The script is `refine-2761-legal-back-android-evidence/legalback.mjs`. It opens Settings › Legal from the Joined feed's
menu, then each reader, goes back once, and records the route, the history index, whether a reader shows and Settings'
header (its open section, or "Settings").
- The A16 is on 3-button navigation (`settings get secure navigation_mode` = 0), so there is no system gesture to send.
  Android's back gesture arrives as the same `backButton` event as the key (one path, `NativePlatformBridge`). The swipe
  tested is the in-app edge swipe, which is the iPhone's way back: `adb input swipe 20 Y 900 Y 260`, which starts 7 CSS px
  from the edge.

**Before: installed 2.2.19z.3 (`index-VhDUqwm2.js`), `before-installed.json`**

| Reader | 1st Back | 2nd Back |
|---|---|---|
| Terms, key | still /terms; hidden Settings went Legal → Settings | /settings **rail** |
| Terms, edge swipe | nothing (still /terms, section still Legal) | nothing |
| Privacy, key | still /privacy; hidden section closed | /settings **rail** |

**After: the fixed bundle served into the installed app (`index-FElQaEvt.js`, no install), `after-served.json`**

All 19 cases took **one** step to `/settings`, at the same history index as before the reader opened, with no reader
showing and Settings on **Legal**:

| Reader | Back key | Edge swipe | Arrow |
|---|---|---|---|
| /terms | ✓ | ✓ | ✓ |
| /privacy | ✓ | ✓ | ✓ |
| /legal/upcoming (Terms › Upcoming tab) | ✓ | ✓ | ✓ |
| /legal/history (tab) | ✓ | ✓ | — |
| /contact (tab) | ✓ | ✓ | — |
| /community-guidelines (footer) | ✓ | ✓ | — |
| /child-safety (footer) | ✓ | ✓ | — |
| /takedown-request (footer) | ✓ | ✓ | — |

- **Next Backs:** from Settings › Legal, Back goes to the Settings rail (Settings' existing behaviour), and the next Back
  leaves Settings, to `/main/feed`.
- **Phone left:** force-stop and launch returned it to the installed 2.2.19z.3 (`index-VhDUqwm2.js`), on the Joined
  feed (`/main/feed`, scroll 0), with no dialogs open. Lock released. Nothing was typed, accepted, sent or changed;
  Rora was checked in front before every key, swipe and tap.

## Not done / notes
- **iOS edge swipe:** not run on an iPhone here (the iMac's device). It is the same shared code path that the A16's
  in-app edge swipe proved.
- **No slide animation:** the key and the arrow do not slide the reader away. The Settings header button does
  (`animateSwipeBack`). The reader keeps its arrow's old instant step; wiring `goBack` instead would add the slide if
  the owner wants it.
- **What the swipe uncovers:** the screen behind is hidden while the reader shows, so the swipe uncovers pure black,
  and Settings appears when the reader leaves.
- **Phone change:** this changes the phone app and the website on phones (shared `InfoPageFrame`). It rides the next
  phone release (the freeze gets recorded there).
