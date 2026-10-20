# Owner's direct fixes, 2026-10-20 (laptop, Android)

The owner asked for these directly (not through the relay), after round 4 was batch-verified. The laptop Claude session made them on its own branch and checked them on the Android phone. The iMac checks them on the iPhone from the brief beside this report.

| Item | Value |
|---|---|
| Branch | `android/b5-owner-fixes` (new; `rora-frontend/vercel.json` keeps `git.deploymentEnabled: false`) |
| Base | `server/main-batch5-r` `7ef27377` = R4 `55a42b25` (deployed and installed) plus docs |
| Code commit | `f22ac037` (12 `rora-frontend/src` files and `shared/legal/release.json`) |
| Backend, native, SQL | **Unchanged.** No server work is needed for these fixes |
| Website | Not deployed. The owner will have the website updated separately later |

## Results

| # | Owner's request | Cause found | Change | Result |
|---|---|---|---|---|
| 1 | Activity dots are always green; they should be grey (no verse activity), amber (was active or idle), green (active in a verse now). Same for Friends Activity | Round 3's "one green" rule (`main.css`) also painted the deck's `is-recent` state green, so any activity today looked live | Only `is-live` is green (`#46d46f`); `is-recent` is amber (`#f5b14c`); `is-quiet` stays grey. The Verse Activity row's `away` and `recent` dots are amber. The Friends tab is live only for a friend who is online (`presenceStatus` active) with verse activity in the last 5 minutes | **Fixed.** Phone: Verse Activity and Connections grey (`is-quiet`), Friends Activity amber (`is-recent`, `rgb(245,177,76)`); friend rows amber ("Away", 12 h) |
| 2 | Verse posts in the profile all say "Aesthetic" | Created verses share the `aesthetic_club` template key. The profile card's packet uses `verseKey: verse.verseKey \|\| verse.templateKey`, and `verseDisplayName` (round 3) returned "Aesthetic" for that key, which `NativeVerseTitle` then showed | `verseDisplayName` renames only Rora's own Aesthetic (`isRoraAestheticVerse`: not a self-verse, an Aesthetic key, and no own name other than "Aesthetic(s)"); every other verse keeps its own name. `RendererFamilies`' label helper no longer collapses any name containing "aesthetic" | **Fixed.** Phone: @iamnaym0ri's 24 cards show their own names ("Artwork", "MY LIBLARY", "MY HANGOUT SPOT"…) in their native fonts; the comments title reads "HANGOUT comments" |
| 3 | The card-tap overlay lost its hero image; it sat above the description | Round 3 (B5-3.03.3) removed the hero block with the counts | The sheet shows the card's hero (168 px, radius 18, black when the verse has no picture) above the description; still no counts or chips | **Fixed.** Phone: Anime Verse sheet: hero (server image) above the description, then Preview and Like |
| 4 | Pull to refresh: the profile itself should pull down and spring back (that is the trigger), with a spinner above it until it springs back | The hook moved only the spinner; the content stayed put | `useProfilePullRefresh` moves `.main-profile-grid` with the finger. Releasing past the threshold holds it 52 px down with the spinner (at least 600 ms); then the spinner fades and the profile springs back. Below the threshold it just springs back. The transform exists only during a pull | **Fixed.** Phone (native `motionevent` drag): profile pulled down with the spinner above; after release `is-pull-active`, `--profile-pull: 52px`, spinner `is-refreshing`; under 1 s later back to 0 with no transform |
| 5 | Only one comment section open at a time in the profile | Each card kept its own open state | `ProfileVerseLibrary` keeps one open card id; opening another closes the first through its normal close transition | **Fixed.** Phone: card 1 open → tapped card 3 → card 1 `aria-expanded=false`, card 3 open, 1 section open; card 3 stayed in place |
| 6 | The Aesthetic verse's full title is "Aesthetic Verse" | Round 3 shortened it to "Aesthetic" in several helpers | "Aesthetic Verse" in `verseDisplay.js`, the Look Into and Messages labels, Overview and the verse loading name (`verseNav.jsx`). The preview page keeps its sparkles around it | **Fixed.** Phone: Joined card reads "Aesthetic Verse" in its native font |
| 7 | Switching quickly to the Verse section briefly shows other hero pictures for Car and Aesthetic | `verseVisuals.js` shipped built-in fallback heroes (`grunge`, `tech`, `anime`, `car` JPG/GIF) used until the server's verse metadata arrives | Fallback heroes removed (the 8 images, about 7 MB, are gone from the bundle); a hero without its own picture is black, including the phone card's no-image style | **Fixed.** APK has none of the 8 images; a fast switch shows the black loading hub, then the real heroes. All four Rora Verses have server heroes (`api.rorasocial.com/media/…`) |

**Also:**
- Legal source bindings refreshed for `VersesSection.jsx` and `verseNav.jsx` (`shared/legal/release.json`), the same routine as earlier client changes. `checkLegalRelease` shows only the four inherited readiness issues.
- Unrelated to these fixes and not run: the Playwright visual spec `tests/visual/mobile-verses-phase4.spec.ts` still expects "Aesthetics Verse" from its fixtures (it already disagreed with round 3's "Aesthetic").

## Build and install (Android)

- `npm run build:mobile` with the installed build's release profile (API `https://api.rorasocial.com`, site origin `https://app.rorasocial.com`, link host `rorasocial.com`, 1.0.0 build 2). The bundle's origins and build number match R4's installed bundle. Private-data-plane check: 67 assets, 0 findings.
- `npx cap sync android`, then Gradle `assembleDebug` with JDK 21: 277 tasks.
- APK `6386ba8cb367cca4aff043d12eb908db82a80ebd0c3c8f197672d35ca6bcf25e`:
  - signer `2883ac87…` (unchanged);
  - `com.rorasocial.app`, version 1.0.0, code 2;
  - App Link hosts equal to R4's.
- One `adb install -r` at 18:10:43Z. The pulled installed `base.apk` has the same sha256.

**Preservation** (`evidence/before-install.json`, `after-install.json`, `final.json`; hashes only):
- account 30, **12 drafts, 0 actions**, journal `6bbde245…` identical in all three snapshots;
- `connect.sid` and `rora_push_install` unchanged;
- localStorage unchanged;
- only the session-scoped `XSRF-TOKEN` and a Pexels `_cfuvid` were reissued or cleared by the app restart.

**Phone safety:** no uninstall, data clear, logout, account switch, network toggle, typed text or social action. Taps were on navigation, tabs, card media, comment toggles and Back only; each target was re-read before tapping. The device lock was released with no forwards left.

## Evidence

`docs/reports/main-batch5/android/owner-fixes-2026-10-20/evidence/`:

| File | Shows |
|---|---|
| `before-install.png` | The phone as found |
| `profile-1.png` | Item 1, the deck dots |
| `friends-activity.png` | Item 1, Friends Activity |
| `friend-profile-verse-titles.png` | Item 2 |
| `comments-first-open.png`, `comments-second-open.png` | Item 5 |
| `pull-1-dragging.png`, `pull-2-refreshing.png`, `pull-3-done.png`, `pull-refresh.mp4` | Item 4 |
| `switch-1-loading-black.png`, `switch-2-real-heroes.png`, `library-heroes.png` | Items 6 and 7 |
| `card-tap-sheet.png` | Item 3 |
| `final.png` | The phone as left |
| `preserve.mjs`, `*.json` | Preservation snapshots |

## For the iMac and the server

- **iMac:** see `owner-fixes-2026-10-20-imac-brief.md`. The iPhone needs a dev build of `f22ac037` (or the branch head) in place and the same seven checks, with extra care on iOS for item 4 (WKWebView's own bounce).
- **Server (later, when the owner asks):** a website-only release of this branch, like round 4. No backend, SQL or env change.
- **VERSE-LANE FILES TOUCHED:** entry-point files only, each minimal:
  - `main/sections/VersesSection.jsx` (items 3 and 7);
  - `main/messages/MessagesSection.jsx` and `main/messages/components/LookIntoRail.jsx` (item 6 label);
  - `verseNav.jsx` (item 6, the loading name).

  Nothing under `blocks/features/**` or `verses/**`.
- **VERSE-LANE CONTACT:** none.

## Pass 2: the iPhone's findings (code `7e5e51fa`)

The iMac checked `ceadd08d` on the iPhone (`origin/ios/b5-owner-fixes` `aaf0bd2a`, ZIP `116b8b13…`, account 28 at 30 + 3 kept): 5 pass, 2 fail, plus 3 notes. Everything it raised is in the shared client, and nothing native changed.

| Finding | Change | Android result |
|---|---|---|
| **Item 1 (fail):** Friends Activity **row** dots were the online dot ("Online now" green for a friend last in a verse days ago) | Row dots use the tab's rule: green = online and in a verse in the last 5 min; amber = online or idle; grey = offline or hidden | **Fixed.** Friend "Online now", last verse visit hours ago: `is-recent`, `rgb(245,177,76)` (it was green) |
| **Item 6 (fail):** loading text "Entering The Aesthetic Verse Verse" | A name that already ends in "Verse" gets no second "Verse". The name's words keep the line's gap (`word-spacing: .28em`; the cursive font's own space is narrow) | **Fixed.** "ENTERING THE AESTHETIC VERSE" (`evidence-pass2/loading-name.png`; before the spacing fix: `loading-before-spacing.png`) |
| **iOS note:** a long pull travels about 214 pt because iOS's rubber band joins in | `overscroll-behavior-y: none` only while the profile is at its top (`is-pull-ready`, set from the profile's own scroll position), so the bottom keeps its bounce | At the top: `is-pull-ready` and `overscroll-behavior-y: none`. Scrolled down: removed, `auto`. A pull still holds at 52 px with the spinner and returns to 0. **iPhone recheck needed** |
| **iOS note:** when the first card's comments close, the tapped card slides up 253 px (WebKit has no scroll anchoring) | The tapped card is held in place for the collapse (0.62 s): the scroller follows its drift. A new touch or wheel stops the hold. Where the browser anchors, the drift is 0 and nothing moves | No double correction: card 4 stayed at 279 px while card 2 collapsed (`comments-anchor.png`). **iPhone recheck needed** |
| **iMac finding:** after a metadata timeout the heroes stay black until you leave the hub. The stand-in images used to hide this | A failed `GET /rora/main/verses/metadata` no longer replaces good data with the empty built-in set, and it is retried by the next successful hub load. Cards also fall back to the hub row's own `heroImageUrl`, the same image. The Library card's no-image fallback is plain black | **Fixed**, proven on this dev build by failing only that request through the WebView DevTools `Fetch` domain (no phone setting changed; `metadata-timeout-probe.mjs/.json`). With metadata failing, the Aesthetic card still shows its hero, and the failed read was retried after the hub loaded; after the next refresh metadata loaded. Verses without their own hero stay black in both states. The probe also showed round 4's modal on the phone: black, thin white border, pink Wi-Fi (`hub-metadata-failing.png`) |

**Carried, not caused by this branch:** the iPhone's intermittent "Can't reach Rora" on the Verse Hub, twice in about 12 minutes (the second closed at 19:23:33Z). The same requests take 0.4–1.7 s, and the failing request isn't in the iPhone's resource timing, so it is undiagnosed. Only the server's logs can show whether a request reached the API and took more than the app's 12 s, or never arrived. That decides whether the backend needs a change.

**Pass-2 Android installs** (`evidence-pass2/`): three dev APKs, each installed once in place: `cea9d6b9…`, `fcf25092…`, then `398947a5…`, which is the installed one and matches the pulled `base.apk`. Every snapshot shows account 30, 12 drafts, 0 actions, journal `6bbde245…`, with `connect.sid` and `rora_push_install` unchanged. The lock was released with no forwards.
