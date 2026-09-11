# Adaptive large-display scaling — implementation report

Date: 2026-09-11 · Repository: `/home/iamnaym0ri/projects/rora` · HEAD at start: `ebe23567` (main) · Pre-existing working-tree changes preserved and left unstaged: `docs/parking.md`, `docs/parking2.html`.

## 1. Result in one paragraph

Rora's existing desktop interface is now enlarged uniformly on browser viewports larger than 1920 × 1080 CSS pixels, with standardized CSS `zoom` on the document root as the single scaling mechanism. Every viewport up to and including 1920 × 1080 renders byte-for-byte as before (pixel-identical screenshots and identical element geometry at 1366 × 768, 1440 × 900, 1536 × 864 and 1920 × 1080). At 2560 × 1440 and 3840 × 2160 every measured element rectangle, divided by the applied factor, lands on the unscaled 1920 × 1080 reference within text-shaping tolerance. Phones and tablets are untouched. There is no new UI, no setting, and an internal disable path.

## 2. Reference, protected range, activation rule, formula

| Item | Value |
| --- | --- |
| Reference viewport | 1920 × 1080 CSS px (the repository's established upper desktop test size; `html` font-size 16px there) |
| Protected range | every viewport with width ≤ 1920 **or** height ≤ 1080 — includes all phones, tablets, 1366 × 768, 1440 × 900, 1536 × 864, 1920 × 1080, 1920 × 1200 and wide short windows such as 2560 × 1080 |
| Activation | `W > 1920 && H > 1080` (both strictly) |
| Scale | `s = floor(min(W / 1920, H / 1080) × 10⁴) / 10⁴` — a contain fit, floored so the layout viewport `W / s × H / s` is never narrower than the reference |
| Examples | 2560 × 1440 → 1.3333 · 3440 × 1440 → 1.3333 (height-bound) · 3840 × 2160 → 2 · 3840 × 2030 (4K with browser chrome) → 1.8796 · 7680 × 4320 → 4 |
| Aspect ratio | the composition and proportions are preserved; residual logical room on wider-than-16:9 displays is handled by the application's own existing fluid desktop rules, exactly as an unscaled window of that logical size is today (at 3440 × 1440 the logical viewport is 2580 × 1080 and `.main-section` keeps its existing 1880px cap, centred on the shell background) |
| Upper bound | none by design — an 8K display gets 4× |
| Density | `devicePixelRatio` never enters the formula; the same CSS viewport gives the same scale at DPR 1, 2 and 3 |

Why a contain fit with the reference height: a width-only fit would enlarge a 3840 × 1080 window 2× and push the composition off the bottom; bounding by height keeps every control reachable and never lets a wide, short window be over-enlarged (2560 × 1080 stays at exactly 1, as today).

## 3. Mechanism and why it passed

**Bounded proof first.** A standalone probe (`zoom-probe.html`, run in Chromium 1208 and Firefox 1509 at 3840 × 2160) established the semantics of standardized CSS zoom on the root:

| Under `html { zoom: 2 }` | Behaviour | Consequence for Rora |
| --- | --- | --- |
| `position: fixed / sticky`, internal scrollers, document scroll | positioned and scrolled in layout px, rendered ×2 | Main shell (viewport-locked box with internal scrollers) and Verse routes keep their scroll model unchanged |
| `<dialog>` top layer, `popover`, portals into `document.body` | zoomed with the root | every overlay implementation is scaled exactly once |
| `getBoundingClientRect()`, `MouseEvent.clientX/Y`, `innerWidth/innerHeight` | real viewport px | code that mixes them with style lengths must convert (section 5) |
| `offsetWidth`, `clientHeight`, `scrollTop`, `ResizeObserver`, computed styles | layout px | responsive measurements that use element sizes select the same composition as at 1920 |
| media queries, container queries | media queries see the real viewport; container queries see layout px | the only `min-width` rules above 1400px are the `html` font bumps in `index.css` (2240/2880/3440/3840px); they are pinned while active |
| `vw`, `vh`, `dvh`, … | **not** divided by zoom: `100vh` renders twice the screen | solved centrally by the viewport-unit adapter (section 4) |
| `devicePixelRatio`, `visualViewport.scale` | unchanged | density and pinch zoom are never confused with the fit |
| scroll offsets across a zoom *change* | Chromium keeps the layout offset; Gecko keeps the device offset (a 600px-scrolled list reads 300px after zoom 2) | the controller snapshots every scrolled element before writing a new factor and restores the layout offsets after, so content position is continuous in both engines |

A transformed stage was rejected: it has the same viewport-unit problem, makes the transformed element the containing block of every fixed/sticky descendant (headers would scroll away or need a new scroll root), and would have moved Rora's document scroll into a div. A `body { transform: scale() }` or font-size multiplier was never shipped.

**Selected mechanism.** `html[data-rora-display-scale] { zoom: var(--rora-display-scale) }` under `@media screen` (printing stays unscaled), written by one controller before the first React render. Text and SVG icons are rendered natively at the enlarged size (crisp); borders, radii, shadows, blur radii and scrollbars scale with the same factor.

## 4. What was built

New files (all under `rora-frontend/`):

| File | Role |
| --- | --- |
| `src/displayScale/displayScale.js` | reference, activation rule, `computeDisplayScale`, the shared current scale, and the helpers `toLayoutLength`, `toLayoutRect`, `readLayoutViewport` (identity at scale 1) |
| `src/displayScale/displayScaleController.js` | `installDisplayScale()`: feature detection (`CSS.supports("zoom","2")` + `currentCSSZoom`), synchronous first fit, rAF-coalesced `resize` handling, the browser-zoom rule, scroll-offset preservation across factor changes, the disable path, `window.__roraDisplayScale` diagnostics, full uninstall |
| `src/displayScale/installDisplayScale.js` | bootstrap entry that also loads the stylesheet (keeps the controller importable from Node for tests) |
| `src/displayScale/displayScale.css` | the scoped stylesheet: identity viewport-unit tokens on `:root`; under `html[data-rora-display-scale]`: the zoom, the 16px root font pin, and the tokens divided by the factor |
| `scripts/viewportUnitsPlugin.mjs` | the viewport-unit adapter: a PostCSS plugin (every stylesheet) and a Vite transform (string literals in `src/` that are unmistakably CSS length expressions) rewriting `<n><unit>` → `calc(<n> * var(--rora-<unit>, 1<unit>))` (the fallback carries the original unit, so a document that never loads the scaling stylesheet — the dev/test harness pages — renders exactly as written) |
| `tests/unit/displayScale.test.mjs` | 62 checks: the fit table, floor invariant, helpers, controller (activation, coalescing, zoom rule, density, disable, unsupported browser), adapter rewrite rules and false-positive guard |
| `tests/visual/large-display-capture.spec.ts` (+ `-snapshots/`) | evidence capture: before/after screenshots, pixel-exact comparison at protected sizes, geometry fingerprints |
| `tests/visual/large-display-scaling.spec.ts` | behaviour proof: activation table, density, emulated browser zoom, resize/fullscreen state continuity, 4K overlays/menus/typing, Verse runtime and Channel Hub at 4K, disable path |

**The viewport-unit adapter, and why it is central rather than per-component.** Rora uses viewport units 709 times across 41 stylesheets and 101 times in inline overlay styles (93 of them in `verseNav.jsx`), including deliberate `height: 100vh; height: 100dvh` fallback pairs. Under root zoom every one of them would double-size. The adapter keeps each rule's meaning: at scale 1 the token is literally the original unit (`--rora-vh: 1vh`), so computed values are unchanged — proven by the pixel-identical protected captures. The dynamic-unit tokens fall back to the classic units inside `@supports (height: 1dvh)`, so the source's fallback pairs still degrade the same way in old browsers. The inline transform only touches string literals whose every word is a CSS function, unit, keyword or a property name followed by `:`; a dry run over `src/` matched exactly the 101 known inline literals and nothing else.

## 5. Existing-file edits, each with its reason

| File | Edit | Why |
| --- | --- | --- |
| `vite.config.js` | register the PostCSS plugin (`css.postcss`) and the inline-literal transform | the only way to re-base viewport units centrally; both are identity for unscaled viewports |
| `src/main.jsx` | `installDisplayScale()` before `createRoot`, HMR-disposed like the existing media fallback | the fit must be written before the first frame so a 4K viewport never flashes the unscaled UI |
| `src/main/messages/components/ConversationMenu.jsx` | trigger rect and viewport converted to layout px before writing `top/left` | menu was placed 2× too far from its trigger under zoom |
| `src/main/components/MainInboxOverlay.jsx` | anchor rect and viewport in layout px (desktop and mobile branches) | inbox panel drifted off its trigger and its width/max-height were measured in real px |
| `src/Verse.jsx` | data-driven popover placement: anchor rect (from `navBarBlock`) and viewport in layout px | Verse overlays anchored to a control landed off-screen |
| `src/blocks/features/selfVerseCommandLauncher.jsx` | viewport clamp, drag origin and pointer deltas in layout px | the launcher moved 2× the pointer distance and clamped against the wrong edges |
| `src/verseNav.jsx` | tracker puck clamp and drag delta in layout px | same drag-distance error |
| `src/utils/verseTaskCelebration.js` | confetti origin from the layout viewport | burst originated outside the screen |
| `src/main/MainShell.jsx` | background contain/cover decision against the layout viewport | preserves the reference crop instead of switching to cover at 4K |
| `src/main/profileLibrary/SavedContentFocusOverlay.jsx` | media fit box from the layout viewport | fitted media size was written in real px |
| `src/main/sections/FeedSection.jsx` | carousel baseline height converted to layout px | multi-image packets grew to 1318px (measured 1160 real px, applied as layout px) — found by the 4K geometry comparison |
| `src/main/sections/ProfileSection.jsx` | sticky pin geometry and preview-return offset in layout px | pin boundary and scroll restoration mixed rect px with `scrollTop` |
| `src/main/profileLibrary/ProfileVerseLibrary.jsx` | recorded `cardOffset` in layout px | pairs with the return path above |
| `src/main/sections/VersesSection.jsx` | strip scroll target: rect difference converted before adding to `scrollLeft` | card snap scrolled 2× too far |
| `src/blocks/features/grunge/postFocusBlock.jsx` | board-picker reveal deltas converted before adding to `scrollTop` | same |
| `src/blocks/features/reader/presentation/readerLayoutBands.js`, `src/blocks/features/channel-hub/presentation/channelHubLayoutBands.js` | root width measured through `toLayoutLength` | band selectors compared a real-px rect with layout-px thresholds and would have chosen a wider band than at 1920 |
| `src/pages/auth/LoginLayout.jsx` | rects and heights converted before writing the login custom properties | the login grid wrote real-px heights as layout px |

Audited and deliberately left alone: rect-relative editors (`ImageEditor`, `TextOverlayLayer`, `commandPanelDesignSection`, `postCuration`, `Galaxy`, `MainSupportContext`, `StarRatingInput`) normalise pointer positions by the same rect and are self-consistent; swipe/long-press thresholds (`OverviewSection`, `ProfileSection`, `VersesSection`, `RecentSearches`, `SharedPost*`, `ReaderView`, `useSwipeNavigation`) compare real px with real px; carousel paging uses `clientWidth` with `scrollLeft` (both layout px); every `matchMedia` reader evaluates the real viewport exactly as the CSS media queries do, so tablet/phone branches cannot trigger; `StudioPlate` measures its own plate with a ResizeObserver (layout px); `useKeyboardInset` compares `visualViewport` with `innerHeight` (both real); the tablet-only settings drawer trigger runs at scale 1 by construction. No `documentElement.clientWidth` readers exist; no `srcset`/`sizes` is used; no `devicePixelRatio` reader exists (the login Galaxy canvas already renders at 1× by design).

## 6. Browser zoom, pinch zoom, accessibility

Page zoom shrinks the CSS viewport and raises `devicePixelRatio` in the same `resize`; a window resize never changes `devicePixelRatio`. The controller therefore treats a resize with a density change as zoom (or a move to a display of different density) and **keeps the last stable fit**, so the user's magnification multiplies the fit instead of being cancelled by an inverse re-fit; a plain resize re-fits from the CSS viewport. Pinch zoom moves only the visual viewport, which is never read. Nothing disables zoom, intercepts shortcuts or sets viewport zoom limits; `<meta viewport>` is unchanged. A zoom setting already applied when the page loads is simply part of the measured viewport (the fit is computed from it), which keeps the interface at or above the reference composition; the known trade-off is that a window resize *after* zooming re-fits from the zoomed viewport, and a move between displays of different density keeps the previous fit until the next resize or reload (documented, tested, chosen over heuristics that misread docked developer tools or side panels as zoom).

## 7. Disable / rollback

- Runtime, no UI: `localStorage.setItem("rora.displayScale", "off")` (honoured at install and live via the `storage` event) or `window.__roraDisplayScale.disable()`; `enable()` / `refit()` and `.state` (supported, disabled, scale, viewport, DPR, reason) exist for diagnosis.
- Disabling removes the root attribute and the custom property, so the zoom rule, the font pin and the token overrides all stop matching — no identity transform is left behind.
- Unsupported browsers (no standardized `zoom` / `currentCSSZoom`) keep the current UI at scale 1 and log one `console.info` line with the reason.
- Code rollback: remove the two `vite.config.js` registrations and the `main.jsx` bootstrap; the helper calls in the edited files are the identity at scale 1.

## 8. Verification

All browser evidence is emulated desktop Chromium 1208 (Playwright 1.58) plus Firefox 1509 for the non-CDP checks. No physical TV or projector was connected; nothing in this report claims one was tested. WebKit could not be launched on this host (missing GTK/GStreamer system libraries) and is untested.

### 8.1 Before/after captures (`tests/visual/large-display-capture.spec.ts`, deterministic mocked shell, fixed clock, GIF backgrounds served as one static frame)

Protected viewports — the "before" run on the unmodified checkout wrote the PNG baselines in `tests/visual/large-display-capture.spec.ts-snapshots/`; the "after" run compared against them with `maxDiffPixels: 0` and produced identical geometry fingerprints:

| Viewport | Feed | Feed scrolled | Settings drawer | Messages | Verse Hub | Profile | Scale attribute | `html` font |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1366 × 768 | identical | identical | identical | identical | identical | identical | none | 15px (unchanged) |
| 1440 × 900 | identical | identical | identical | identical | identical | identical | none | 16px |
| 1536 × 864 | identical | identical | identical | identical | identical | identical | none | 16px |
| 1920 × 1080 | identical | identical | identical | identical | identical | identical | none | 16px |

Large viewports — measured element rectangles divided by the applied factor against the unscaled 1920 × 1080 reference (`compare-geometry.mjs`, 21–28 elements per view plus the shell landmarks):

| Viewport | Measured scale | Logical viewport | Result |
| --- | --- | --- | --- |
| 2560 × 1440 | 1.3333 (`currentCSSZoom` 1.3333) | 1920 × 1080 | feed and drawer match the reference, max Δ 4.6 logical px (text shaping) |
| 3840 × 2160 | 2 | 1920 × 1080 | feed, drawer, messages, Verse Hub and profile match, max Δ 4.5 logical px |
| 3440 × 1440 (ultrawide) | 1.3333 (height-bound) | 2580 × 1080 | element paths identical to the reference; `.main-section` keeps its existing 1880px cap, centred; residual space is shell background |
| 2560 × 1080 (wide, short) | none | 2560 × 1080 | unchanged from before (existing 17px root font, existing fluid layout) |

Before this change, 3840 × 2160 rendered the 1880px-wide column with 75px chrome and 20px text in the middle of the screen (`before/feed-3840x2160.jpg`); after, it is the 1920 composition at exactly 2× (`after/feed-3840x2160.jpg`). Feed packets are 747 logical px tall at 4K against 746 at the reference — fractional pixel snapping at the enlarged size; the feed's scroll geometry (scrollHeight 4289 vs 4284) follows from it.

### 8.2 Behaviour and interaction (`tests/visual/large-display-scaling.spec.ts`)

| Check | Chromium | Firefox |
| --- | --- | --- |
| Activation table: phone, tablet, 1366/1440/1536/1920, 1920 × 1200, 2560 × 1080, 3840 × 1080 → none; 1921 × 1081 → 1.0005; 2560 × 1440, 2560 × 1600, 3440 × 1440 → 1.3333; 3840 × 2030 → 1.8796; 3840 × 2160 → 2; back to 1920 → none; no horizontal overflow at any step | pass | pass |
| Same CSS viewport at DPR 1, 2, 3 gives the same scale | pass | pass |
| Emulated browser zoom 125 / 150 / 200 % (CSS viewport shrinks, DPR rises): fit kept, the 76px dock grows by exactly the zoom factor in device pixels; a plain resize at 200 % re-fits; return to 100 % keeps the last fit until the next plain resize | pass | n/a (CDP) |
| Resize 1920 → 4K → 4K-with-chrome → fullscreen → back → 1440p → 1920: typed search draft, feed scroll position, route and mounted shell node all preserved; every override removed at the end | pass | pass (after scroll-offset preservation was added for Gecko) |
| 4K overlays: inbox panel's right edge on its trigger and 10 layout px below it; settings drawer inside the viewport; post viewer opens from packet media and fits; typing, caret focus, Escape | pass | pass |
| 4K messages: conversation menu hugs its trigger (7 layout px) inside the viewport; composer accepts text | pass | pass |
| Embedded Aesthetics Verse preview: 16 elements, 4K ÷ 2 = 1920 reference, max structural vertical Δ 0 | pass | pass |
| Channel Hub presentation (fixture harness, root zoom applied as the controller applies it): Switchboard (75 elements), Stage-forward Rail and Community Map layouts — identical element paths, structural heights within 5 px and widths within 5 %; monospace stamp widths drift up to ~10 % (glyph advances at 2×) and are logged | pass | pass (after the Gecko form-control pin, see 8.5) |
| Disable path: `__roraDisplayScale.disable()` removes the attribute and property live, survives reload via localStorage, `enable()` restores | pass | pass |

### 8.3 Existing checks

| Check | Result |
| --- | --- |
| `node --test tests/unit/displayScale.test.mjs` | 63 / 63 |
| `node --test tests/unit/passwordStrength.test.mjs` (existing) | 14 / 14 |
| `tests/visual/channel-hub-alt-layouts.spec.ts` (harness pages, which never load the scaling stylesheet — proves the adapter's original-unit fallback) | 84 / 84 |
| `tests/visual/joined-aesthetic-deep-link.spec.ts` (predefined Verse entry with the adapter and helper edits in place) | 7 / 7 |
| `tests/visual/channel-hub.spec.ts` "desktop default" | fails identically at HEAD in this environment ("Switchboard is temporarily unavailable"); not caused by this change — verified by stashing the tracked changes and re-running |
| `npx eslint` on every changed and new file | no new findings; the pre-existing `no-undef process` errors in `vite.config.js` and unused-variable errors in `FeedSection.jsx` are present at HEAD |
| `npm run build` (prebuild backend contract tests, Vite build, postbuild bundle guard) | see 8.6 |

### 8.4 Final run

Chromium: `large-display-scaling.spec.ts` 11 / 11; `large-display-capture.spec.ts` after phase 8 / 8 with every protected `toHaveScreenshot` at zero pixel tolerance; `compare-geometry.mjs` ALL COMPARISONS PASSED (the log is reproduced in 8.1). Firefox: 10 / 10 of the non-CDP tests. Evidence images were re-encoded to JPEG (quality 85) through Chromium to keep this directory at 9 MB; the pixel-exact PNG baselines remain in the snapshot directory.

### 8.5 Two engine differences found and handled

1. **Gecko scroll offsets.** Firefox keeps the device-pixel offset of a scroller when the root zoom changes (the feed's `scrollTop` read 300 after 600 → zoom 2), Chromium keeps the layout offset. The controller now snapshots every scrolled element (and the window) before writing a factor and restores the layout offsets after; the Firefox resize test passes and Chromium is unaffected.
2. **Gecko system fonts on form controls.** Firefox computes the system font of `<input>`, `<select>` and `<button>` (`font: -moz-button`, 13.3333px) in device pixels and divides it by the zoom, so a control still wearing the UA font would keep its unzoomed physical text size (computed 6.6667px at zoom 2; Chromium keeps 13.3333px). Rora's `index.css` already gives every button `font-size: 1em`, but inputs and selects without an author font-size would have shown half-size text in Firefox at 4K. The scoped stylesheet pins `13.3333px` on `:where(input, select, button)` while the layer is active, inside a cascade layer so every author rule, component stylesheet and inline style wins over it; in Chromium the value equals the UA value. Proven by the Channel Hub harness layouts (UA-font buttons) passing in Firefox after the pin, and by the standalone control probe (`controls-probe.html`).

### 8.6 Legal-release integrity guard

`npm run build` runs `assertLegalArtifactIntegrity()`, which binds the SHA-256 of 245 source files in `shared/legal/release.json`. Five of the files this change edits are bound (`src/main.jsx`, `src/main/sections/FeedSection.jsx`, `src/pages/auth/LoginLayout.jsx`, `src/verseNav.jsx`, `vite.config.js`), so the first build stopped with `source_mismatch` for exactly those five. Following the repository's established procedure (commit `716e05b8`, report `frontend-build-repair-2026-09-10`, and the guard's own test "a reviewed fingerprint repairs the build without activating policies"), the five diffs were reviewed (section 5) and their fingerprints refreshed in the ledger; nothing else in `release.json` changed, no policy content or activation state was touched, and the previous/reviewed hashes are recorded in `fingerprints.json` beside this report. The guard itself is untouched.

Build result: `npm run build` exit 0 — prebuild Command Panel contract tests all PASS, Vite build in 10.5s, postbuild private-data-plane bundle assertion passed (66 text assets, 0 forbidden findings); the production CSS carries the adapter tokens and the scoped zoom rule.


## 9. Limitations and untested surfaces

- **No physical display.** Everything above is emulated desktop Chromium and Firefox at the stated CSS viewports; no TV, projector or 4K monitor was connected. Native smart-TV browsers are not established by this work.
- **WebKit untested.** Playwright's WebKit cannot launch on this host (missing GTK 4 / GStreamer system libraries). Safari 17.4+ implements standardized `zoom` and `currentCSSZoom`; browsers without them keep scale 1 and log the reason.
- **Reader, Showcase, Collection Atlas and Discovery Loop were not rendered at 4K.** Their existing suites build fixtures through private helpers; the deterministic surfaces that could be reached — the Main shell and every overlay, the embedded predefined Verse preview, the aesthetic Verse runtime entry (via `joined-aesthetic-deep-link.spec.ts`, 7 / 7) and all three Channel Hub layouts — pass. Those four recipes are covered by the same global mechanism (the unit adapter over their stylesheets, the band selector fix in Reader, and the coordinate audit, which found no further mixed-pixel sites in them); the live Channel Hub route could not be confirmed because the repository's own hub spec fails at HEAD in this environment.
- **Browser zoom + later resize.** A window resize after zooming re-fits from the zoomed CSS viewport; a move to a display of different density keeps the previous fit until the next resize or reload (section 6).
- **Raster media.** Images render at the layout size × factor from the same source; nothing manufactures detail, and no asset was replaced. The login Galaxy canvas renders at 1× by its own design (`dpr: 1`, 1600px cap) and is softer at 4K exactly as it is on any high-density display today.
- **Fractional pixel snapping.** At non-integer factors, 1px hairlines and packet heights snap by ±1 layout px (packets 746 → 747); inherent to any enlarged rendering, including browser zoom.
- **Pre-existing failures, untouched:** `channel-hub.spec.ts` "desktop default" (identical at HEAD), the `no-undef process` lint errors in `vite.config.js` and the unused-variable lint errors in `FeedSection.jsx`.

## 10. How to re-verify

```bash
cd rora-frontend
node --test tests/unit/displayScale.test.mjs
npx playwright test tests/visual/large-display-scaling.spec.ts --workers=1
npx playwright test tests/visual/large-display-scaling.spec.ts --browser=firefox --workers=1 -g "activation|density|resizing|4K|predefined|Channel Hub|disable"
LD_PHASE=after npx playwright test tests/visual/large-display-capture.spec.ts --workers=1
node ../docs/reports/large-display-scaling-2026-09-11/compare-geometry.mjs
```

The "before" phase (`LD_PHASE=before … --update-snapshots`) must only be run on a checkout without the scaling layer; its PNG baselines are the protected-size proof.

## 11. Files in this directory

`report.md` (this file) · `fingerprints.json` (the five reviewed ledger entries) · `compare-geometry.mjs` · `before/` and `after/`: `feed`, `feed-scrolled`, `feed-drawer` at all eight viewports, `messages`, `verses`, `profile` at the four protected viewports and 3840 × 2160, plus `geometry-<viewport>.json` fingerprints for each phase (JPEG evidence; the pixel-exact PNG baselines are `rora-frontend/tests/visual/large-display-capture.spec.ts-snapshots/`).
