# Owner's direct fixes, 2026-10-20 (iMac, iPhone)

The owner asked for this directly, not through the relay. The laptop made seven shared-client fixes on `android/b5-owner-fixes` and checked them on Android ([laptop report](../../android/owner-fixes-2026-10-20.md)). This report matches that build on the iPhone and checks the same seven things there.

| Item | Value |
|---|---|
| Built | `ceadd08d5bd11f43848965b92cfd3e30c5eefe48` (head of `origin/android/b5-owner-fixes`; code commit `f22ac037`, then docs) |
| Base | R4 `55a42b25` (installed before this, ZIP `049c713a…`, #560) |
| ZIP | `Rora-B5-owner-fixes-ceadd08d.app.zip`, sha256 **`116b8b13df8a37a2e3e4dc422b99e4eff066a9204d1a8b10ab6f2739d56d53b8`** |
| Certificate | sha256 **`f71de1dfe647d06427af07b9539859dfbfe73f1a5f98ba142ff9f476ff37edc4`** (unchanged from R4) |
| Install | Once, in place, 2026-10-20 18:50:08Z |
| Account 28 | **30 drafts + 3 failed actions** before and after; journal, rows, durable store and push unchanged |
| Native change | **None.** No commit outside `docs/` on `ios/b5-owner-fixes` |
| Relay, production, website, env, SQL | None |

## Results

| # | Check | Result | Screenshots (`evidence/`) |
|---|---|---|---|
| 1 | Activity dots | **Deck tabs pass. Friends Activity rows fail the rule**: green for a friend who is online but was last in a verse yesterday to 3 days ago | `installed-profile-deck.jpg`, `1-friends-activity.jpg`, `1-dots-crop.jpg` |
| 2 | Profile Verse cards use each Verse's own name and font | **Pass** | `2-profile-verse-cards.jpg` |
| 3 | Card tap: hero above description, then buttons, no counts | **Pass** | `3-card-tap-sheet.jpg` |
| 4 | Pull to refresh on the profile | **Pass**, with an iOS refinement (below) | `4-pull-1-dragging.jpg`, `4-pull-2-refreshing.jpg`, `4-pull-3-done.jpg`, `4-pull-long-strip.jpg` |
| 5 | One comment section open at a time | **Pass**, with an iOS note (below) | `5-comments-first-open.jpg`, `5-comments-second-open.jpg`, `5-close-self-strip.jpg`, `5-close-by-other-strip.jpg` |
| 6 | "Aesthetic Verse" in its native font | **Fail on the loading name**: it reads "Entering The *Aesthetic Verse* Verse". Card, comments title and preview sparkles pass | `6-loading-name-crop.jpg`, `6-enter-strip.jpg`, `7-hub-real-heroes.jpg`, `6-comments-title.jpg`, `6-preview-sparkles.jpg` |
| 7 | Fast switch to the Verse Hub never shows a stand-in hero | **Pass**. Related finding: after a metadata timeout the heroes stay black until you leave the hub | `7-switch-strip.jpg`, `7-hub-real-heroes.jpg`, `7-hub-black-after-metadata-timeout.jpg` |

### 1. Activity dots

- **Deck tabs (pass).** Verse Activity is amber (`is-recent`, last session 13 h ago), Connections is grey (`is-quiet`) and Friends Activity is amber (`is-recent`). Colours: amber `rgb(245,177,76)`, grey `rgba(148,163,184,.5)`. The Verse Activity "Last in MyArchive" row is amber too. Nobody was in a verse at the time, so no green appeared. [`checks/1-dots-verse-tab.json`](evidence/checks/1-dots-verse-tab.json)
- **Friends Activity rows (fail).** All four rows are @mr.jj, "Was in MY LIBLARY" yesterday, 2d, 2d and 3d. Each shows a **green** dot (`profile-friends-presence is-active`, `rgb(70,212,111)`) beside "Online now". [`checks/1-dots-friends-tab.json`](evidence/checks/1-dots-friends-tab.json)
  - The row dot is the friend's online presence (`FriendsActivityCard.jsx:173`, green from `main.css:37836`), not verse activity.
  - The laptop's fix applies the "live = online and verse activity in the last 5 minutes" rule only to the tab dot (`ProfileActivityBar.jsx` `deriveFriendsPanelStatus`).
  - Android saw only "Away" friends (amber), so it never met this case.
  - Under the owner's rule ("green only when someone is in a verse right now"), these rows should be amber.

### 2. Profile Verse cards

Checked on @iamnaym0ri's own profile (account 28): all 24 cards.
- Every card shows its own name: "Artwork", "MY LIBLARY", "MY HANGOUT SPOT", "HANGOUT", "just chilling" and so on. None reads "Aesthetic".
- Each card uses its own Verse's font: Source Serif Pro for some, Inter for others.
- Every comments title is "*same name* comments" in the same font.

[`checks/2-titles.json`](evidence/checks/2-titles.json)

### 3. Card-tap sheet

Joined → Aesthetic Verse → tap the card picture. The sheet shows:
1. the title;
2. the card's **hero**: the server image `api.rorasocial.com/media/v1/o/…`, 388×168, radius 18;
3. then the description;
4. then Enter, Preview, Remove favourite and Unlike.

Hero above description above buttons is confirmed by position. There are no numbers in the sheet. [`checks/3-sheet-aesthetic.json`](evidence/checks/3-sheet-aesthetic.json)

### 4. Pull to refresh (iOS details)

All of these were real touches (WebDriverAgent drags from a non-interactive point in the profile heading), with the page sampled every frame. [Traces](evidence/checks/)

| Pull | Result |
|---|---|
| Long, from the top (300 pt drag), twice | The profile follows the finger with the spinner above it. On release it holds a 52 px gap with the spinner turning (about 2.1 s, including the refresh). Then the spinner fades and the profile springs back with a 0.5 px overshoot. **Pass** |
| Short (70 pt) | Peaks at 28.8 px, no spinner, springs back. **Pass** |
| While scrolled down (scrollTop 554) | The content just scrolls (554 → 344). No pull class, transform or spinner. **Pass** |
| Bounce fighting the pull | **No double bounce and no jump**: after release the profile's top falls in one smooth movement (320 → 158). But WKWebView's own rubber band **does join long pulls**: the scroller reached `scrollTop −130` both times. So the profile travels 214 pt for a 300 pt drag instead of stopping at the hook's 84 px cap. The short pull had none |

**Cause.** The hook doesn't `preventDefault` the first 8 px of a drag, and iOS starts its scroll-view bounce there. Cancelling later moves does not stop it.

**Tested refinement (shared CSS, for the laptop).** I set `overscroll-behavior-y: none` on `.main-profile-section` in memory and repeated the long pull. Result: no native overscroll (`scrollTop` stayed 0), the profile stopped at 84 px, and the refresh still triggered. I removed the style afterwards (`checks/4d-*`). One line would make the pull identical to the design:

```css
.main-shell-root.is-phone .main-profile-section.is-phone-profile { overscroll-behavior-y: none; }
```

The trade-off is that the profile also loses its rubber band at the bottom.

### 5. One comment section at a time

1. Opened Artwork's comments (253 px panel).
2. Closed them myself while recording: this is the reference close.
3. Reopened them, scrolled to MY LIBLARY and opened its comments while recording.

Result: Artwork closed and MY LIBLARY opened, with exactly one section open. The close is the same collapse as the self-close (compare the two strips). No keyboard opened, and nothing was typed.

**iOS note.** As Artwork's panel collapses above, the MY LIBLARY card I tapped **moves up by 253 px**, the closed panel's height: its toggle went from y 713 to 460 (`checks/5-shift.json`). The laptop saw the card stay in place on Android. If the owner wants it to stay still on iPhone too, the shared code would need to compensate the profile scroller by the height lost above the tapped card.

### 6. "Aesthetic Verse"

| Where | Result |
|---|---|
| Joined card | "Aesthetic Verse", `verse-font-aesthetics` (Playwrite IS). **Pass** |
| Card sheet title | Same. **Pass** |
| Comments title | "*Aesthetic Verse* comments": the name in `verse-font-aesthetics`, then "comments". **Pass** |
| Preview page | "✨ Aesthetic Verse ✨" in the native font: the sparkles are kept. **Pass** |
| Loading name on entry | **"ENTERING THE *AESTHETIC VERSE* VERSE"**. The name is in the native face (`verse-nav-loading-native is-aesthetics`, Edu AU VIC WA NT Pre), but "Verse" appears twice. **Fail** |

Cause: `verseNav.jsx:5932–5937` renders `Entering The <name> Verse`, and this branch changed `VERSE_LOADING_NAME_MAP.aesthetics` (line 476) from "Aesthetic" to "Aesthetic Verse". This is shared code, so Android will show the same. Also minor: in that script face the space inside "AESTHETIC VERSE" is very narrow, so it reads almost as one word (`6-loading-name-crop.jpg`).

I left the Verse with its own Exit button. Entering recorded a normal visit; no social action was taken.

### 7. Fast switch to the Verse Hub

I switched Verse Hub → Feed → Verse Hub while recording frames and logging every hero image URL drawn each frame. [`checks/7e-hero-trace.json`](evidence/checks/7e-hero-trace.json)
- The cards appeared at once with **black** heroes.
- 0.5 s later the real server heroes loaded (Car, then Aesthetic).
- Cast and Weld, which has no hero, stayed black.
- **No stand-in image** appeared in any trace (`standIns: []`), and the 8 built-in images are gone from the bundle (`manifest-vs-r4.json`). **Pass.**

**Related finding: heroes stay black after a metadata timeout.** On my first visit the hub's requests timed out ("Can't reach Rora", `7-timeout-dialog-1.jpg`). Retry loaded the cards, but **every hero stayed black** (`7-hub-black-after-metadata-timeout.jpg`), even though the hub response carried hero URLs for Aesthetic, Car, Anime and Tech (`checks/7-hub-heroes.json`). Leaving and re-entering fixed it.
- Cause: the card hero comes only from `GET /rora/main/verses/metadata` (`VersesSection.jsx:654–661`). On failure it falls back to the built-in metadata, whose heroes are now `null`, and nothing retries it; the hub's Retry reloads only `/verses/hub`.
- Before this branch the stand-in pictures hid this; now it shows as black.
- Shared fix options: retry `loadMetadata` with the hub Retry (or after a failure), and/or use the hub row's own `heroImageUrl` (the same image) as a second source: `heroImage: meta?.heroImageUrl || row.heroImageUrl || row.image || null` at line 2088, and the same with `verse` at line 2136.

## For the laptop (shared client)

Fixes needed to meet the owner's words:
1. **Friends Activity row dots**: colour them by the same live rule as the tab (green only for online plus verse activity within 5 minutes, amber otherwise for active or idle, grey for offline), keeping the "Online now" text. (Item 1)
2. **Loading name**: don't add " Verse" when the name already ends in "Verse" (`verseNav.jsx:5932–5937`). (Item 6)

Recommended:
3. **Hero after a metadata failure**: retry the metadata, or fall back to `row.heroImageUrl`. (Item 7)
4. **iOS pull**: `overscroll-behavior-y: none` on the phone profile scroller, verified above. (Item 4)
5. Optional: keep the tapped card in place when another card's comments close above it. (Item 5)

When a new commit exists, the iMac will match it again.

## Matching the build

- `git diff --stat 55a42b25 origin/android/b5-owner-fixes -- . ':!docs'` gives exactly the stated scope: 12 files under `rora-frontend/src`, plus `shared/legal/release.json` (bindings for `VersesSection.jsx` and `verseNav.jsx`). Nothing in native, backend or SQL; `f22ac037` and the head are identical outside `docs/`.
- `rora-frontend/vercel.json` keeps `git.deploymentEnabled: false`.
- **Checkout:** a linked worktree of the managed clone, `.b5-builds/owner-fixes-ceadd08d`, on local branch `ios/b5-owner-fixes`, created from `origin/android/b5-owner-fixes` with no upstream. The managed checkout (`ios/main-batch5` and its untracked readiness note) was not touched. The relay runner was idle; no relay command or post.
- **Build:** R4's exact script and environment (`evidence/build.sh`, same as R4's `build.sh` apart from paths):
  - site origin `https://rorasocial.com`, API `https://api.rorasocial.com`, link host `app.rorasocial.com`, release channel, 1.0.0 (1);
  - `npm ci`, `npm run build:mobile`, fixture-absence check (`fixtureAbsent: true`), `cap sync ios`, Xcode Debug iPhoneOS.
  - No fixture configuration. The private-data-plane assertion passed (67 text assets, 0 findings).
- **Signature:** `codesign --verify --deep --strict` passed. Entitlements are unchanged: associated domains, `aps-environment development`, both keychain groups, and the notification extension's group. [`build.json`](evidence/build.json)
- **Against R4 (native):** the Swift symbol set of `App.debug.dylib` is identical, as are the non-web file list, the app Info.plist and the extension's Info.plist.
- **Against R4 (web):** 152 files against 160.
  - The 8 fallback hero images are gone.
  - 94 files are byte-identical.
  - The entry JS/CSS changed, and the lazy chunks were renamed because they import the entry.

  [`manifest-vs-r4.json`](evidence/manifest-vs-r4.json)

## Install and preservation

**Readiness:**
- USB (usbmux `ConnectionType: USB`), unlocked (`passcodeRequired: false`).
- 20 s of recorded frames showed the home screen unchanged, so the phone was not in use. Rora was suspended in the background; I brought it to the front.
- Before the install, the installed assets matched R4 160/160.

**Pre-install gate** (`install.sh`), checked again immediately before the one install. It confirmed account 28, 30 drafts + 3 failed, identical row/journal/durable hashes, Rora in front, no dialog and no editor. Its first run stopped *before* installing: the optional push hint `rora.push.installation.v1` had reappeared when Rora resumed (R4 documents the same thing; its hash equals R4's recorded value and the three persistent push keys were unchanged). I changed the gate to allow exactly that and reran the whole gate fresh, so **one** install happened.

| Check | Before | Pre-install | After install | Final (Feed) |
|---|---:|---:|---:|---:|
| Account | 28 | 28 | 28 | 28 |
| Drafts | 30 | 30 | 30 | 30 |
| Failed actions | 3 | 3 | 3 | 3 |
| Mutation rows | 0 | 0 | 0 | 0 |
| `/rora/main/me` | 200 | 200 | 200 | 200 |

- **Hashes:** journal `f65667464a0f03c3712abd86d0a59a95c3ae26abcc017e58aa73f28bd040c437` (the same as R4's receipt), every row hash and the durable IndexedDB copy are identical at all four checkpoints. Persistent push keys (binding, notification owner, taps) are unchanged throughout; the optional installation hint equals R4's hash.
- **Drafts:** no draft expired.
- **Installed build:** new bundle container `F37A4C9E…`, `com.rorasocial.app` 1.0.0 (1). Installed asset hashes match the build **152/152**; the entry is `index-vdMb3lGG.js`.
- **No** uninstall, data clear, logout, account switch or network-setting change.

## Phone safety (incident #531 rule)

- Every tap went through `evidence/tap.py`. Before each tap it took a fresh screenshot and accessibility tree, re-resolved the target in the live DOM (a unique label, and the card title where labels repeat), and refused disabled or inert targets or any label matching call, video, send, join, request, follow, like, favourite, share, report, block, delete, message or edit. It also required the tap point and a margin around it to hit only the target. Coordinates were never reused.
- It refused one tap: Feed, while a timeout dialog made the dock inert. I closed the dialog first.
- Never touched: DM/Messages, call, video, send, join, request, follow, like/unlike, favourite, share, report or block. The Aesthetic Verse is still liked ("Unlike Verse, 1 likes"). Nothing was typed.
- The temporary page samplers (pull, hero, name) lived only in page memory and were removed. Leftover helper results were deleted (`final-diagnostics.json`: no leftovers, no inline overscroll style).
- **The phone is left on Main Feed**, with no dialog, layer, inert content or keyboard, and the device lock released. WebDriverAgent is still running; it wasn't when I started, and `iphone stop` ends it.

## Also seen

**Intermittent API timeouts, not caused by this branch.** Twice in about 12 minutes on the Verse Hub the app showed "Can't reach Rora: The connection timed out" (`7-timeout-dialog-1.jpg`, `9-timeout-dialog-2.jpg`), and one hub Retry ended in "Failed to load Verse Hub" (`7-hub-failed-after-retry.jpg`). Meanwhile the same requests from the phone took 0.4–1.7 s (`checks/7-hub-endpoint-timing.json`, `7-metadata-timing.json`). The app's request timeout (12 s, `src/axios.jsx`) and the backend are unchanged by this branch. This looks like the carried "timeout cause" item.

**The iPhone now runs this dev build, not R4.** Any later reconciliation against R4 should allow for it.

## Evidence

- [`evidence/`](evidence/) holds the screenshots, frame strips, preservation snapshots, build and install records, the tap helper and every probe script and trace.
- [`evidence/manifest.json`](evidence/manifest.json) hashes all 1,130 local files, including those not published: raw frame folders, accessibility trees, the as-found home-screen captures and the signed ZIP. They live in `/Users/josh/Projects/rora-main-b4/.b5-builds/owner-fixes-ceadd08d-evidence/`.

VERSE-LANE FILES TOUCHED: none.
VERSE-LANE CONTACT: none.
