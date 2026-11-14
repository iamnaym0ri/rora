# Release 2.2.19, the laptop's client lane (14 Nov 2026)

**Scope:** the Aesthetic Verse items of the owner's 2.2.19 list (`rora-coordinator/sweep/owner-list-2219.md`, items 1–10), item 12 (a Verse shared in a DM, on Android), the cause of item 17 (pull to refresh), and what came up on the way. The iMac takes the Rora Main items (`brief-imac-2219-client.md`); the server takes the backend halves and the release (`brief-server-2219.md`).

**Branch:** `laptop/2219-client` from `origin/main` `9ef9992c`. Commits `fd92bbe4`, `2f5f0f46`, `3da101c9` (this report), `d78d4c4e`.
**A16:** built from this branch as 2.2.19 (2219), installed in place twice (first install 1 Oct 2026 kept):
- from `fd92bbe4`: APK SHA-256 `8E47E40A…9204C6`;
- from `d78d4c4e`: APK SHA-256 `91768AAD…8E6782`.

A final build follows the iMac merge.

## Items

| # | Owner's item (short) | Status | Cause → fix |
|---|---|---|---|
| 1 | Followers/following not aligned as before | **Fixed** | 2.2.18 made the counts buttons (they open the lists). A button doesn't stretch to its grid cell, so each sat at the left of its half. They stretch again (`verse-aesthetic-phone.css`, 2.2.19 block). A16: centred at 292/787 px of 1080. |
| 2 | Tracker: pull to refresh, round Back/Share at opposite ends, padding, "Aesthetic Tracker", paper airplane | **Fixed** | The refresh button is gone; pulling down uses the profile's own pull (`useProfilePullRefresh`, glass spinner). Header grid 48 / 1fr / 48, round buttons, icons centred (A16: offset 0,0; the airplane nudged −1,+1 optically), 7px more above and below. |
| 3 | Sticky island gap too big; rounder island and highlight | **Fixed** | A sticky child stops at its scroller's 16px padding; `top: -11px` leaves 5px under the header. Island and highlight are now pills. |
| 4 | "Lately" shows posts of other aesthetics; scene's teal is wrong; research every aesthetic's colour | **Fixed (client); server half briefed** | The colour map took the first colour *word* of each palette prompt: scene's "neon pink, lime and electric blue" became "neon" → teal. All 100 are now researched (`backend-logic/scripts/aestheticPaletteResearch.mjs`, research table below): a signature colour, an accent lifted in OKLab until it reads on black (WCAG 4.5:1; 14 lifted), and a gradient for the 23 that are several colours at once. The generator now runs from any checkout. **Lately:** its posts are the top lately *recommendations*, unfiltered (`verseService.js` about 4791). The client now shows the lately aesthetic's posts first, and only those when there are 3 or more; the server is briefed to choose them that way. |
| 5 | People and creators: picture with @username under it as one unit, % above, in a row | **Fixed** | `PersonFace` / `FaceRow` in `AestheticPhoneTracker.jsx`: a sideways row with snap and padded snap start, used for People (core, lately) and For You creators. |
| 6 | Swipe left/right on the page to change section | **Fixed** | `useTrackerSectionSwipe.js`: the direction is decided after 10px (a vertical drag stays a scroll). It leaves the 34px back-swipe edge, rows that can still scroll sideways and inputs alone; there's no wrap at the first or last section; the page follows the finger a little and the next section slides in. A16: left, left, right → Timeline, People, Timeline; the route stayed. |
| 7 | The core aesthetic card, levels better per aesthetic; that card verbatim in the chat; "Sent their current aesthetic status"; notifications in its colour | **Fixed (client); server half briefed** | **One card, three places:** `TrackerCoreCard.jsx` + `trackerCoreCard.css` + `trackerStickers.jsx` (50 die-cut cartoon stickers) render the tracker, the share sheet preview and the DM card. Each aesthetic takes its motif (11), stickers, colours and headline face from the map: goth's black card, drifting mist, web, flapping bats and one flying across; scene's neon star field, gradient rim and gradient text with twinkling stars, a beating heart and kandi; Y2K's chrome heart, butterflies and a shine sweep. A forming core wears its leading aesthetic's look, muted. Reduce Motion (the system setting and the Verse's own) stills everything. **Words:** the share now sends "Sent their current aesthetic status" (the server makes it the body for every client). **Notifications:** tracker rows in the Aesthetic inbox and the notice island show the aesthetic's sticker in its colour. |
| 8 | The DM said "still forming" while the tracker said stable | **Fixed (client); server cause briefed** | Since the tracker moved to `verse_tracker_snapshots`, the legacy `acc_settings` copy is frozen, and both share readers still read it (`feedInteractionService.js` about 595–807; `shareModel.js` about 430–441). A 2.2.19 share carries the card subset (`trackerCardSnapshot`), read through the tracker's own `buildTrackerDisplay`, so the two can't differ. An older message uses the label the sender's app wrote into it. A16: the existing share now shows the Scene Queen card. |
| 9 | Edit on the display name's row, gap kept | **Fixed** | Name and Edit share one flex row, 12px apart. The name keeps one line: it steps down to 1.15rem to fit, then ellipsis (A16: "…Aesthetic" no longer breaks mid-word). |
| 10 | The banner tag's aesthetic sits low | **Fixed** | Each text is trimmed to cap height and baseline (`text-box`) and centred; older engines get a measured nudge. |
| 12 | Android: a shared Verse's stats and Preview Verse wrap to two rows | **Fixed** | A 2.2.18 rule (`profileVerseLibrary.css` 1–10) lets that row wrap for enlarged text. In a DM on the A16 the card is 274px wide (vs about 300px on the iPhone 11). In a chat the row never wraps; every size scales with the screen (unchanged from 434px up). A16: one row, 260px, nothing overflows. |
| 17 | (cause) Reload opens the first post in full view | **Fixed (hook); iMac verifies** | The pull stopped the touch's moves, but not its touchend, so the tile under the finger counted a tap. `useProfilePullRefresh` now ends a pull's touchend there (it also protects the tracker's new pull). |

## Unplanned, fixed
- **Duplicate taste chips:** "Softgirl" and "Soft Girl" were two chips (an id and its label). Chips now collapse by canonical key and read as the title (`tasteChipKey`).
- **Lower-case headlines:** a canonical aesthetic reads as its title ("scene queen" → "Scene Queen").
- **Tracker updates in the notice island** read as generic activity with an initial. They now use the tracker's words, sticker and colour.

## Unplanned, for the server (briefed)
- **U1:** the A16 test persona's tracker serves a 12 Mar 2026 legacy snapshot as `cached_stale` forever, and `POST /verses/aesthetic/tracker/refresh` returns 500 (trace `tr_1794647379007_a8978bd336ae2`).
- **Minor mode and learning (legal-adjacent):** the Privacy Policy says minor-mode accounts get no taste learning, but the Aesthetic tracker and Discovery Loop learn regardless (audit in the server brief).

## Checks
- `npm run test:mobile`: 725 tests, 721 pass, 0 fail, 4 skipped. New: `src/platform/aestheticTracker2219.test.mjs` (9).
  - every accent ≥ 4.5:1 on black;
  - scene is pink with its neon gradient;
  - one chip per aesthetic;
  - the shared card equals the tracker for the same snapshot, formed and forming (older snapshots included);
  - the card subset carries no taste vectors;
  - an older share falls back to the label its sender saw;
  - the share words;
  - notifications take the researched colour.
- Lint: 0 errors on the changed files.
- **Legal:** `verseNav.jsx` rehashed (`3634d0b1…` → `f1bc22fd…`); `assertLegalArtifactIntegrity` passes.
- **Fixture:** `tests/fixtures/av2219.{html,jsx,vite.mjs}` (serve-only, no network) renders the card for any aesthetic, the shared card and the whole tracker.
- `phone:freeze-check` fails on this branch by design (approved exception).

## Research: the aesthetic colours
Sources for the community palettes:
- [Made Good Designs, Y2K palette](https://madegooddesigns.com/y2k-color-palette/)
- [Daily Dot, Y2K vs McBling](https://dailydot.com/culture/y2k-aesthetic-explained/)
- [Webflow, Y2K aesthetic](https://webflow.com/blog/y2k-aesthetic)
- [Gothic & Amazing, goth subgenres](https://gothicandamazing.com/gothic-subgenres/)
- [The Dark Attitude, gothic colour guide](https://www.thedarkattitude.com/blog/gothic-color-palette-guide)
- [Creative Market, cottagecore](https://creativemarket.com/blog/moodboard-series-cottagecore)
- [Made Good Designs, dark academia](https://madegooddesigns.com/?p=7378)
- [Digital Silk, neon palettes](https://www.digitalsilk.com/graphic-design/design-trends/neon-color-palettes/)

These were checked against each bundle's own palette line, which names the colours its classifier was trained on. The full table (signature, accent on black, gradient, stickers, reason) is generated by `node backend-logic/scripts/buildAestheticThemes.mjs --doc <path>`.

## The iMac's lane, reviewed and merged
The iMac's lane: items 11 (client), 13, 14, 15, 16 (client), 17 (defensive half), 18, 19 (client) and 20, with its report `docs/reports/imac-2219-client-2026-11-14.md`. Delta-reviewed push by push (`rora-coordinator/sweep/review-imac-2219.md`): every change is inside the brief's files, and no conflicts.

**On the A16** (builds from `3ba37cb8` and `95e1022c`, in place):
- 17: five pulls opened nothing.
- 14: the profile's glass, and its sheets still in place without containment.
- 18: Steam gone.
- 16: another person's public Discord card shows, with the green dot. Its picture is refused (404) by the server; it shows Discord's mark until the server fixes that.
- 13: the hero's stats top right, comments and share sheets.
- 20: both support forms in Rora's accent.
- 19:
  - the menu opens the page;
  - all seven sections load on their own, and Back steps back each time;
  - the dependent switches are disabled;
  - Blocked Users is in Main Settings.
- 15: the test account has no saved posts; covered by review and the iPhone.

**Follow-up by the laptop:** `e4a5b007`. A Verse Settings save that spans both settings documents (Enable Recommendations and its Platform Intelligence twin) confirmed twice; it now confirms once.

**Client head for the server:** `laptop/2219-client` = `e4a5b007`, containing `imac/2219-client` `70e6e311`.
- `test:mobile` 722/722, the iMac's unit tests 38/38, lint 0 errors, legal integrity OK.
- On one run, `npm ci` failed with EPERM because the laptop's own fixture server held esbuild and rollup. It was stopped and the run reinstalled cleanly; the numbers above are from the clean run.

**Server brief:** `rora-coordinator/sweep/brief-server-2219.md`.
