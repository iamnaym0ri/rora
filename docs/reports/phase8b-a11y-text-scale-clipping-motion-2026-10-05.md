# Phase 8B: one text scale, larger-text clipping, reduced-motion sheets (2026-10-05)

Branch `helper/a11y-fixes`, based on `android/phase8b-device-testing` @ 32b75fb0.
Shared web code only (rora-frontend/src). No native, backend, env, deploy, or phone work.
`git merge-tree` onto the lead's current tip (53803f26) reports no conflicts.

| # | Item | Status | Commit |
|---|------|--------|--------|
| 1 | One text scale on both platforms | **Fixed** (Android device recipe below; iOS needs the iMac) | e0788937 |
| 2 | Clipping at larger text | **Fixed** for every element listed. Three further findings are **deferred** (below) | 8966699e |
| 3 | Reduced motion on phone sheets | **Fixed**. `.main-mobile-sheet` itself was an **audit mismatch**: it was already covered on this base | d953750c |
| 4 | Command Panel launcher click | **Dropped** by the coordinator. The lead fixed it in bc1d372e, and `selfVerseCommandLauncher.jsx` is untouched here | none |
| 5 | Other defects, with evidence | **Reported, not fixed**: they are default-size or layout decisions | none |

Legal: no bound file changed. `assertLegalArtifactIntegrity` gives 306 ok, and nothing was re-recorded.

## How it was verified

- **Unit and contract tests**
  - `npm run -s test:mobile`: 162 pass + 1 skipped. The baseline was 155 + 1; the 7 new tests are in textScale.
  - `npm run -s test:account-state`: 152/152. The baseline was 150; the 2 new tests are in the reducedMotion contract.
  - ESLint is clean on the changed JS.
  - `vite build` into a scratch dir succeeds. The container-unit rules survive minification.
- **Larger text in a browser.** Playwright Chromium in mobile emulation (`isMobile`), with `-webkit-text-size-adjust: 135% | 200%` set on `<html>` at document start.
  - This is the exact mechanism iOS uses (04ffe41f).
  - In mobile mode Chromium applies it as a font-size multiplier: rem text goes 16 → 32 px while rem padding stays 16 px. That matches Android's text zoom, where text grows and spacing does not.
  - The app ran on the worktree's Vite dev server, with the repo's `mockAuthenticatedApi` fixtures and a profile fixture showing Subaccounts 50 and Verse posts 36.
  - A clipped-text detector walked every visible text node's clipping ancestors. A clip counts only if no scrolling ancestor can reach the text.
  - Coverage: Profile, Verse Hub, Settings, Feed, Messages and Overview × 360, 384, 412 and 414 px wide × 100 / 135 / 200 %.
- **Reduced motion in a browser.** Playwright with `reducedMotion: 'reduce'`. Each overlay was opened and closed while recording `document.getAnimations()` and the sheet's computed transition and animation.

## 1. One text scale (fixed, e0788937)

**Root cause.** `rora-frontend/src/platform/textScale.js` @32b75fb0:
- It re-measured only on `resize`, on `visibilitychange`, and on a `rora:text-scale` event (line 75) that nothing sends.
- The iOS native side (SceneDelegate.swift `RoraTextSize`) sets `document.documentElement.style.webkitTextSizeAdjust` live and sends no event.
- So a live size change left `data-rora-text-scale` stale. Going back to the default size could even leave the larger-text rules applied at the design size.

**Fix.** `textScale.js`:
- `declaredTextSizeAdjust` / `textScaleFromAdjust` (lines 35-52) read the inline percentage.
- `readTextScale` (line 87) returns the declared percentage or, if there is none, the probe.
- A `MutationObserver` on `<html>`'s `style` attribute (line 108) reacts only when the declared value changes. Its own `--rora-text-scale` write therefore cannot loop.
- The first update runs at install (line 118), so the mark is there before the first paint where possible.
- The `rora:text-scale` listener is removed.
- Writes happen only on change, and only the attribute and the custom property are written. No font size is ever set.

**Counted once.** A declared percentage is the whole scale. The probe is not read on top of it: the probe sits under the same text-size-adjust, so it would already measure 1.35 and multiplying would give 1.82. Android declares nothing, so the probe alone decides; font scale 2.0 measured 2 on the A16 in 8B.

**Tests** (`textScale.test.mjs`, 11):
- Declared 135 % with the probe already at 21.6 px gives 1.35, and the probe is not read.
- Live 135 % → 200 % → default unmarks.
- An unchanged declared value schedules nothing.
- A cold-launch declaration is marked at install.
- Android probe at install, on resize and on return to the app.
- No event listener.
- Only the mark is written.

## 2. Larger-text clipping (fixed, 8966699e)

Every rule is in the main.css larger-text block (lines 37041-37184) and keyed on `html[data-rora-text-scale]`, so the default size is untouched. The detector's 100 % results are identical before and after the change.

| Element (selector @32b75fb0) | Cause | Fix | Before → after (largest clip, px) |
|---|---|---|---|
| Verse Hub tabs Joined/Library/Owned/Create, `.main-shell-root.is-phone .main-verses-mobile-tab span` (main.css:28783) | `nowrap` + ellipsis in a quarter of a `repeat(4, 1fr)` pill (28725), beside a 15 px icon | Icon above the label. The label takes `min(1em, (25cqi − 8px) / 3.9 / --rora-text-scale)`: full size at 412 px wide @200 % (21.8 px); 19.1 px at 360 | 360@200 x23.5 → 0 |
| Profile stats "SUBACCOUNTS 50", "VERSE POSTS 36", `.main-profile-count-row span` (30261) | 8.5 px uppercase `nowrap` + ellipsis in a quarter rail (≈73 px); "SUBACCOUNTS" is 8.5 em wide | 2 × 2 grid (dividers re-laid). Labels whole, with a fit cap `min(8.5px, (50cqi − 6px) / 8.6 / scale)` for very narrow phones | 135 %: x12 → 0; 200 %: x34.9 → 0 |
| Profile actions "Edit profile" / "Share", `.main-profile-mobile-action span` (37032, from 5899f2a0) | Already wrapped, but `overflow-wrap: anywhere` broke "Shar\|e" | `overflow-wrap: normal`, `min-width: auto` on the buttons and `flex-wrap` on the row: a squeezed button moves to the next line | Mid-word break gone (screenshot) |
| Profile deck tabs Verse/Connections/Friends, `.profile-activity-deck-tab-label` (30377) | Ellipsis in three equal `flex: 1 1 0; min-width: 0` tabs | `flex-wrap` on the row; tabs `flex: 1 1 auto; min-width: auto`; whole labels | 135 %: x37.4 → 0; 200 %: x87.4 → 0 |
| Profile stream tabs "name's verses" / "Saved", `.main-profile-tabs button` (30753) | `nowrap` + ellipsis | Wrap (`overflow-wrap: anywhere` only for a username longer than the tab); radii 20/16 px | x76.2 → 0 |
| Verse Hub card Enter / "Coming soon", `.main-verses-mobile-enter` (29212; list variant 29200) | Fixed 42/34 px height; the second line was cut by the card | `height: auto` with the old height as `min-height` | y16.6 → 0 |
| Verse Hub card title, `.main-verses-mobile-card-copy strong` (29098) | `nowrap` + ellipsis | Wraps | x38.8 → 0 |
| Settings rail "Platform Intelligence", "Connected Accounts", "Sessions & Password", "Account Lifecycle", `.main-settings-rail-label` (18187) plus the phone button `nowrap` (31728) | Ellipsis in the row | The row wraps between words; the icon and chevron stay centred | x86.5 → 0 |
| Settings index past the fold, `.main-settings-body` (31686) | `overflow: hidden`, and the rail wrapper is content-sized, so nothing scrolls: rows below the fold were unreachable | `overflow-y: auto` on the index body (index view only) | "Account Lifecycle" 360@200 y129 → reachable |
| Settings title vs Log out, `.main-settings-head` (31650) | One-word title wider than its shrunken column, so it ran under Log out (visible in screenshots) | `flex-wrap`: Log out goes to a second line | Overlap gone (screenshot) |

Feed and Messages showed no clipping at any width or scale, before or after. Overview holds at 412/414 px; see the deferred item below for 360/384 px.

Contract test (`reducedMotion.test.mjs`) checks the following, and fails on the previous main.css:
- The listed selectors are present.
- No ellipsis appears in the block.
- Words stay whole in the actions.
- Every fit size divides by `--rora-text-scale`.
- Every selector in a selector list is keyed on the attribute.

## 3. Reduced motion on phone sheets (fixed, d953750c)

**Audit mismatch.** The iPhone's `.main-mobile-sheet` reading (transform .28s, max-height .3s, `main-mobile-sheet-rise .32s`) is the default motion of common B (6397f654), which predates 5899f2a0. On this base, under reduce, the menu, search, profile-menu and composer sheets run opacity only. With motion allowed, the menu sheet still runs exactly those values.

**Real gaps** (both are not MobileBottomSheets):
- **Feed comments**, `.main-shell-root.is-phone .main-media-tile-comments` (main.css:840/855, inner 872): transform .24/.28s and a .26s drag settle, with no reduced-motion rule.
- **Inbox panel**, `.main-shell-root.is-phone .main-inbox-overlay.is-mobile-sheet` (2131): transform .34s. The reduced rule `.main-inbox-overlay { transition-duration: .01ms }` (5778) is less specific, so it never applied on a phone.

**Fix** (main.css 36998-37030, inside the reduced-motion block):
- Comments fade in (.16s), a released drag settles at once, and closing hides them at once. A drag-close therefore shows no jump back.
- The inbox panel fades (.16s), and its position and height change at once.
- Swipe-down drags still follow the finger, because transform is not forced.

**Evidence.**
- Under reduce, the menu sheet, composer, inbox panel, comments, search, Edit profile, Share and the profile menu move only opacity.
- With the two new rule groups deleted from the live stylesheet (that is, the base), the inbox ran transform 340 ms both ways and the comments ran transform 280 ms.
- A contract test covers both overlays and fails on the previous main.css.

## 5. Other findings (evidence; not fixed)

1. **Settings rows unreachable at the default size on short phones.** At 360×740 the last three rows sit below the fold of the `overflow: hidden` body:
   - "Connected Accounts" is cut by 9.5 px.
   - "Sessions & Password" and "Account Lifecycle" are fully below.
   - At 384×832, "Account Lifecycle" is 30 px below.

   This fix scrolls the index only under the scale attribute, because the default must not change. Making the same `overflow-y: auto` unconditional would be pixel-identical at rest. That is the owner's call; check the A16 with recipe C4.
2. **Default-size clipping on 360/384 px-wide phones.** These were left alone because the default rendering must not change:
   - Deck tab "Connections": 10.5 px at 360, 2.5 px at 384.
   - "Edit profile": 9.6 px at 360.
   - Overview's "Live structure and content" (`small`): 8-23 px at every width.
3. **Overview at 360/384 px and 200 %.** `.main-shell-root.is-phone .main-vmw-preview-hero` (main.css:33100, 33952) is a fixed-height hero with overflow hidden. It cuts "Verse membership", the role and the chips vertically: up to 160 px at 360, 59 px at 384. It holds at 412/414 px, as the iPhone saw. Fixing it needs a decision on the phone Overview layout.
4. **Not a defect.** The profile stream pane's reduced fade keeps a 4 px nudge (`main-profile-stream-fade-in`, an intentional rule at 16552). The pane is not remounted when a sheet opens.

## Device recipe (Android, CDP)

Same harness as `docs/reports/phase8b-main-acceptance-android-followup-2026-10-05-evidence/scripts/a11y-check.mjs`:
- Record the settings, relaunch after each change, attach to `webview_devtools_remote_<pid>`, and use `Runtime.evaluate` with `returnByValue` and `awaitPromise`.
- Navigate with `history.pushState({}, '', PATH); dispatchEvent(new PopStateEvent('popstate'))` and wait about 3 s.
- Restore `font_scale` and the three animation scales in `finally`.

**A. Scale state.** Run at `font_scale` 1.0, 1.3 and 2.0 (after a relaunch for each):
```js
JSON.stringify({ attr: document.documentElement.getAttribute('data-rora-text-scale'), cssVar: getComputedStyle(document.documentElement).getPropertyValue('--rora-text-scale').trim() || null, inline: document.documentElement.style.webkitTextSizeAdjust || '' })
```
Expected:
- 1.0 → `{"attr":null,"cssVar":null,"inline":""}`
- 1.3 → `"1.3"`
- 2.0 → `{"attr":"2","cssVar":"2","inline":""}`

**B. Live follow and counted once** (the iOS path, exercised on Android; it reverts itself):
```js
(async () => { const r = document.documentElement, f = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); const before = r.getAttribute('data-rora-text-scale'); r.style.webkitTextSizeAdjust = '150%'; await f(); const declared = r.getAttribute('data-rora-text-scale'); r.style.webkitTextSizeAdjust = ''; await f(); return JSON.stringify({ before, declared, after: r.getAttribute('data-rora-text-scale') }); })()
```
Expected:
- At 1.0 → `{"before":null,"declared":"1.5","after":null}`
- At 2.0 → `{"before":"2","declared":"1.5","after":"2"}` (never `"3"`)

**C. Clipping.** Run at `font_scale` 2.0, then again at 1.0 for the default comparison. `fits` is true when nothing is cut:
```js
(() => { const q = (s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 24), font: getComputedStyle(e).fontSize, fits: e.scrollWidth <= e.clientWidth + 1 })); return JSON.stringify({ attr: document.documentElement.getAttribute('data-rora-text-scale'), hubTabs: q('.main-verses-mobile-tab span'), tabDir: document.querySelector('.main-verses-mobile-tab') && getComputedStyle(document.querySelector('.main-verses-mobile-tab')).flexDirection, enter: q('.main-verses-mobile-enter'), stats: q('.main-profile-count-row span'), statCols: document.querySelector('.main-profile-count-row') && getComputedStyle(document.querySelector('.main-profile-count-row')).gridTemplateColumns.split(' ').length, deck: q('.profile-activity-deck-tab-label'), streamTabs: q('.main-profile-tabs button'), actions: q('.main-profile-mobile-action span'), rail: q('.main-settings-rail-label') }); })()
```
Run it on each page:

| Check | Page | Expected at 2.0 | Expected at 1.0 |
|---|---|---|---|
| C1 | `/main/verses` | Every `hubTabs[].fits` and `enter[].fits` is true; `tabDir` is `"column"`; tab font reads about 21.8 px at 412 wide (≥ 19 px at 360). If the WebView reports pre-zoom sizes it reads about 10.9 / 9.6 px instead; either way `fits` must be true | `tabDir` `"row"`, same as before |
| C2 | `/profile/<owner>` | `stats`, `deck` and `streamTabs` all `fits: true`; `statCols` is 2. "Share" on one line (screenshot) | `statCols` 4 |
| C3 | `/settings` | `rail` all `fits: true`; the long labels wrap | Unchanged |
| C4 | `/settings` (reachability, expression below) | `scrollable` true when the list is taller than the screen, and `lastBottom ≤ vh` | `overflowY` `"hidden"`. If `lastBottom > vh` at 1.0, finding 1 applies on the A16 |

C4 expression:
```js
(async () => { const b = document.querySelector('.main-settings-body'); const last = [...document.querySelectorAll('.main-settings-rail-btn')].pop(); const s = { overflowY: getComputedStyle(b).overflowY, scrollable: b.scrollHeight > b.clientHeight + 1 }; b.scrollTop = b.scrollHeight; await new Promise((r) => setTimeout(r, 200)); s.lastBottom = Math.round(last.getBoundingClientRect().bottom); s.vh = innerHeight; b.scrollTop = 0; return JSON.stringify(s); })()
```

**D. Reduced motion.** Set the three animation scales to 0 and relaunch, then run on `/main/feed`:
```js
(async () => { const run = () => document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.transitionProperty || a.animationName); const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const out = { reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; const ib = document.querySelector('[aria-label^="Open inbox"]'); ib.click(); await wait(30); let cs = getComputedStyle(document.querySelector('.main-inbox-overlay')); out.inboxOpen = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration }; ib.click(); await wait(30); out.inboxClose = run(); await wait(500); const c = document.querySelector('button[aria-label*="omment"]'); if (c) { c.click(); await wait(30); cs = getComputedStyle(document.querySelector('.main-media-tile-comments')); out.comments = { running: run(), transition: cs.transitionProperty + ' / ' + cs.transitionDuration, animation: cs.animationName + ' ' + cs.animationDuration }; } return JSON.stringify(out); })()
```
Expected:
- With Remove animations on:
  - `reduce: true`.
  - `inboxOpen.running` and `inboxClose` contain `opacity` only (no `transform`, no `height`).
  - `inboxOpen.transition` is `"opacity, visibility / 0.16s, 0s"`.
  - `comments.running` has no `transform`; `comments.transition` is `"none / 0s"`; `comments.animation` is `"main-reduced-motion-fade 0.16s"`.
- With motion allowed:
  - `inboxOpen.running` includes `transform`, and `transition` lists `transform` at `0.34s`.
  - `comments.running` includes `transform` (0.28s).
- Unchanged from the base: the existing `menuSheetMotion()` gives fades only under reduce, and `main-mobile-sheet-rise` with transform .28s / max-height .3s without it.

**iPhone (for the iMac, via Web Inspector).**
- At XXXL, `data-rora-text-scale` should read `"1.35"` from the first load.
- Changing the size in Control Center should update it live, with no relaunch: AX3 → `"2"`, back to default → `null`.
- Recipes C and D apply unchanged.
