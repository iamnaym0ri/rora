# Verse shared mobile shell — findings (agent A)

Checkout: C:\rw\verse-reader @ ce477fc694f2805db541b2a8eec67dae869cd584 (read-only). All paths are relative to
`C:\rw\verse-reader\rora-frontend\` unless stated. No files edited, no device touched.

Labels: **[SRC]** = proven by source. **[HYP]** = source-traced but needs a device to confirm.

---

## 1. How a Verse opens and what wraps a recipe

- Main to Verse is a push navigation: `navigate('/verse/<key>')` (src/main/MainShell.jsx:1540, 1551; VersesSection.jsx:1401; VersePreviewPage.jsx:373).
- Routing: `/verse/:verseName/*` renders `<Protect><VerseNav/></Protect>` (src/main.jsx:133). It sits **outside** the `<Route element={<App/>}>` block (main.jsx:134-143) that mounts MainShell.
  - So MainShell unmounts on entry. Its top bar, dock, `.main-shell-root`, the `--mobile-safe-*` tokens and `data-mobile-keyboard` are all gone inside a Verse.
  - Main's cleanup removes `main-shell-viewport-lock` from html, body and #root (MainShell.jsx:931-947).
- Wrapper tree on a phone:
  `html > body > #root > [RecoveryStorageGate/BrowserRouter/AuthProvider/NativePlatformBridge/NativeAccountScope/UserModerationProvider/InfoRouteHost]`
  `> div.rora-verse-runtime.is-phone` (verseNav.jsx:5986-5991; class from verseNav.jsx:623-631)
  `> VerseContext.Provider > <Routes>` (verseNav.jsx:6008-6050) `> routeEl(...) > <Verse payload>` (Verse.jsx)
  `> [OverlayNode div.v-overlay-root]` (Verse.jsx:559-587, a sibling of the surface)
  `+ div.verse-surface` (Verse.jsx:699-726) `> layout (Reader: .layout-stack)` `> BlockShell (bleed: chrome none)` (Verse.jsx:84-110) `> recipe root (.rd)`
  `+ SelfVerseCommandLauncher` (Verse.jsx:725).
- `.rora-verse-runtime` is `display:contents` except below 600px, where it becomes `display:block` and gets `--verse-safe-top/bottom` and `--mobile-keyboard-inset:0` (verse.css:18310-18320).
- Phone detection: `useMobileViewport` uses `(max-width: 599.98px)` (src/main/mobile/useMobileViewport.js:3). verseNav.jsx:615-617 calls it, then `useKeyboardInset({enabled:isVersePhone, targetRef:verseRuntimeRef})`.
- Viewport meta:
  - The source index.html has `width=device-width, initial-scale=1.0` (index.html:6).
  - The native build rewrites it to add `minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover` (vite.mobile.config.mjs:42-46).
  - capacitor.config.ts sets `zoomEnabled:false`, `ios.contentInset:'never'` and `SystemBars.insetsHandling:'disable'` (capacitor.config.ts:18-33).

## 2. Scroll ownership

### Main
- html, body and #root get `main-shell-viewport-lock`: height 100%, `overflow:hidden`, `overscroll-behavior:none` (src/main/main.css:55-65).
- body is also `position:fixed; inset:0` (main.css:67-74). The comment explains why: "Hidden overflow alone still permits focus-driven document panning on iOS."
- `.main-shell-root` is 100dvh with `overflow:hidden` (main.css:105-121). On phones, `.main-shell-stage` is 100dvh, `overflow:hidden`, padded by the safe-area, top-bar and dock tokens (main.css:1166-1176). Sections own their scrolling.
- iOS native: the outer WKWebView `scrollView.isScrollEnabled=false`, plus a contentOffset hold, **only when the URL path is `/main` or `/main/*`** (ios/App/App/SceneDelegate.swift:67-89, 104-113).

### Verse
- index.css:85-92: `html:has(.rora-verse-runtime.is-phone), body:has(...), #root:has(...)` get `height:100%; overflow:hidden; overscroll-behavior:none`.
  - There is **no `position:fixed` on body**.
  - The lock only applies below 600px.
- `.verse-surface`: `width:100vw; height:100dvh; overflow:hidden; overflow-y:auto` (verse.css:1-16). The surface itself is a scroller.
- Generic self-verse stack below 900px: `height:auto; min-height:100dvh; overflow-y:auto` (verse.css:16446-16454). Effect: the outer `.verse-surface` scrolls and drags any recipe chrome with it.
- Reader overrides this with `.verse-surface:has(.rd){overflow:hidden}` and a pinned stack (verse-reader.css:59-69). `.rd-scroll` is the single scroller, with `overscroll-behavior:contain` (verse-reader.css:358-370). So the Reader matches Main's single-inner-scroller model.
- Showcase, Collection Atlas and Discovery Loop each re-pin the same chain with their own `:has()` overrides (verse-showcase.css:28-35, verse-collection-atlas.css:31-38, verse-discovery-loop.css:28-35). There is no shared shell contract; each recipe solves this by hand.
- iOS: on `/verse/*` the outer scroll view is re-enabled (SceneDelegate.swift:84-88).

### Modal isolation
- Verse.jsx overlays call `useBodyScrollLock(overlayIsModal)` (Verse.jsx:445) and put `inert` and `aria-hidden` on `.verse-surface` (Verse.jsx:640-641, 706-707).
- `useBodyScrollLock` sets `body.style.touchAction='none'` unless body has `main-shell-viewport-lock` (src/main/mobile/useBodyScrollLock.js:23-25). In a Verse it never has it, so touch-action is always set there. Main's comment there warns that its internal scrollers and text selection must keep native gestures.
- ReaderDialog uses its own inert-siblings logic plus `useDismissLayer` (blocks/features/reader/ReaderDialog.jsx:63, 69-85).

### Android
- MainActivity has no overScrollMode handling. It only takes over the window insets (keyboard: MainActivity.java:134-160).
- WebView ≥140 is drawn edge to edge, with padding 0 and bars passed through as env() (MainActivity.java:128-147). Older WebViews get window padding instead.

### Horizontal
- App.css:1-21 sets html/body/#root to `width:100vw` with `overflow-x:hidden`. The `.verse-surface` overflow also clips x.
- Effect: oversized content is **silently clipped**, never scrolled. That matches the owner's "clip" symptom; which element is too wide is a recipe question.
- `.rd-scroll` would scroll horizontally, since overflow-y:auto computes overflow-x:auto (verse-reader.css:355-357).

## 3. Viewport, safe area, keyboard

### Keyboard, Android
- MainActivity never resizes or pans the WebView. It reports how much of the page the keyboard covers through `window.__roraKeyboardCover` and the `rora:keyboard` event (MainActivity.java:134-173).
- nativeKeyboard.js sets `--rora-keyboard-cover` and `data-rora-keyboard` on html (src/platform/nativeKeyboard.js:167-178). It then reveals the focused field via `scrollableAncestor()`:
  - it stops at body;
  - it requires `scrollHeight > clientHeight` (nativeKeyboard.js:105-111);
  - otherwise it only shifts `.auth-shell` (nativeKeyboard.js:154-163).
- So a field in a fixed sheet or footer with no overflowing scroller is left under the keyboard.

### Keyboard, iOS
- iOS relies on visualViewport (src/main/mobile/useKeyboardInset.js:114-136).

### What the Verse root publishes
- The Verse root gets `--mobile-keyboard-inset`, `--mobile-visible-top` and `--mobile-visible-height` (useKeyboardInset.js:98-131), but only below 600px.
- The Verse root does **not** get `data-mobile-keyboard`. Main sets it at MainShell.jsx:2216; the Verse root at verseNav.jsx:5986-5991 does not.
- Consumers that key on `[data-mobile-keyboard]` see nothing in a Verse:
  - MobileOverlayPrimitives.jsx:105, 133
  - feedBatch.css:206
  - useComposerReveal.js:45 (it observes attribute changes on the root; it still works through the style mutation).

### Safe area
- Main defines `--mobile-safe-top/bottom/left/right` only on `.main-shell-root.is-phone` (main.css:1131-1135).
- The Verse defines `--verse-safe-top/bottom` (verse.css:18317-18318) but applies them only to the loading screen and Verse.jsx overlays (verse.css:18323-18412).
- `.verse-surface` has padding 0. Nothing in the shell pads recipe chrome for the status bar or home indicator.
- Recipe usage of env(safe-area):

  | Recipe CSS | env(safe-area) uses |
  |---|---|
  | verse-reader.css | 2: focus-mode top (1478), note bottom (1891) |
  | ink-archive, reading-room, broadsheet | 0 |
  | verse-showcase*.css | 0 |
  | Switchboard CSS | 0 |

- Reader chrome is `position:sticky; top:0; padding:14px …` (verse-reader-ink-archive.css:42-47) with no inset.
- The share sheet inside a Verse reads `var(--mobile-safe-top, 0px)`, which is undefined in a Verse, so it gets 0 (src/main/feed/feedBatch.css:204).

### Larger text
- Android's WebView scales text by the system font scale on its own. iOS gets text-size-adjust from SceneDelegate.swift:123-131, 208-212. textScale.js marks `html[data-rora-text-scale]` (src/platform/textScale.js:57-68).
- main.css has 38 rules keyed on it. verse.css and every recipe CSS have 0.

### Display scale
- Inert at phone sizes: the factor is exactly 1 unless the viewport exceeds 1920×1080 in **both** dimensions (src/displayScale/displayScale.js:28-36; displayScale.css:60-77).
- The viewport-units plugin is the identity at scale 1 (scripts/viewportUnitsPlugin.mjs:1-24).
- No transform scaling and no fixed design width at the shell level.

## 4. Navigation and Back

### Android hardware Back
NativePlatformBridge.jsx:304-316 runs these steps in order:
1. fullscreen exit;
2. `dismissNativeTop()` (backStack.js:24-29);
3. `escapeTopModal()`: Escape on the topmost visible `aria-modal` (backStack.js:51-64);
4. `historyBackAction` (historyBack.js:21-25), then `navigate(-1)` or minimize.

Verse layers on the stack:
- Verse.jsx overlay (Verse.jsx:509)
- ReaderDialog (ReaderDialog.jsx:63)
- ShowcaseDialog
- channel-hub useModalSurface
- ShareSheetModal
- ConfirmDestructiveDialog

ReaderView focus mode is `role=dialog aria-modal` (ReaderView.jsx:391) and does not register; it falls back to escapeTopModal.

### Self-verse seal
- verseNav.jsx:991-1033 raw-pushes `{__verseGuard:true}` with no `idx` and re-parks it on every unstamped popstate.
- Entries stamped by Hub, Reader or Showcase pass through (verseNav.jsx:1009-1019). Reader stamps with `READER_HISTORY_STATE_KEY` (readerRuntimeModel.js:155-170; useReaderRuntime.js:191-195).
- An unstamped Back returns to the Main origin through `returnToDeepLinkOrigin()` (verseNav.jsx:574-587). That origin is captured by MainShell on every handoff (MainShell.jsx:985-995), has a 10-minute TTL (deepLinkReturn.js:5, 41) and is navigated with `replace:true`.

### Exit
- EXIT_VERSE goes through the Command Panel (verseNav.jsx:2289-2333). It then does `navigate(origin or '/main/verses', {replace:true})`.
- The launcher puck is the only exit (Verse.jsx:622-624, 725).

### Swipe and navigation chrome
- iOS edge swipe: Main uses a JS `useSwipeBack` (src/main/mobile/swipeGestures.js:352). Its users are MainShell, Messages, Settings and VersePreviewPage only. No Verse code uses it, and neither native project enables `allowsBackForwardNavigationGestures`. So a Verse has no swipe-back.
- Main's top bar and dock are not shown over a Verse because MainShell is unmounted. There is no duplicate Main navigation. The Verse's only shell-level chrome is the floating launcher.
  - It is `position:fixed; top:safe+64px; right:12px` on phones (selfVerseCommandLauncher.css:240-256).
  - It runs a continuous drift animation (selfVerseCommandLauncher.css:21-23).
  - The Reader permanently reserves 72px (62px at ≤380px) of right padding for it (verse-reader-ink-archive.css:36-42, 309).

## 5. Breakpoints
- Shell phone mode is <600px. Self-verse reflow is ≤900px (verse.css:16426). Reader steps are 1024, 900, 760, 680 and 380px. Showcase uses container queries.
- Phones at 360-430 CSS px land in "phone".
- Landscape phones (about 740-930px) and foldables are **not** phone. In that range there is no html lock, no keyboard inset, no overlay-as-sheet treatment, and the runtime is `display:contents`. The tablet treatment exists only for the Aesthetics Verse.
- Global leak: verse.css:375-377 is an unscoped `button { width: fit-content; }`, loaded app-wide. It stops buttons stretching in flex or grid stretch layouts.

## 6. Ranked shared defects and risks

1. **[SRC→HYP visual] No safe-area contract for recipe chrome.**
   - Cause: the native build uses viewport-fit=cover (vite.mobile.config.mjs:45); iOS uses contentInset never; Android WebView ≥140 is edge to edge (MainActivity.java:143-145). `.verse-surface` pads nothing, and `--verse-safe-*` is only applied to overlays and the loading screen.
   - Effect: Reader, Showcase and Switchboard top chrome sits under the status bar or notch, and bottom content under the gesture bar.
   - Affects: Reader (all three roots), Showcase, Channel Hub Switchboard.
   - Device check: WebView major version on the A16.
2. **[SRC] iOS outer-scroll hold is gated to `/main` paths only** (SceneDelegate.swift:70-74, 84-88), and the Verse lock has no `body{position:fixed}` (index.css:85-92 vs main.css:67-74).
   - Effect: the focus-driven whole-page pan (B4-R-IOS-01: page moved 0→388 including header) and outer rubber-band come back inside every Verse.
   - [HYP] the exact bounce and pan behaviour needs an iPhone.
   - Affects: all recipes.
3. **[SRC] Android keyboard reveal is incomplete for Verse surfaces.**
   - Cause: nativeKeyboard only pads an overflowing scroll ancestor or `.auth-shell` (nativeKeyboard.js:105-111, 144-163). The Verse root lacks `data-mobile-keyboard`, and Reader CSS has 0 uses of the keyboard variables.
   - Effect: inputs in fixed sheets, dialogs or footers can stay under the IME.
   - [HYP] reproduce on the A16 with a Reader sheet input.
4. **[SRC] No shared phone scroll shell.** The default chain is a nested `.verse-surface` scroller plus document-flow stack at ≤900px (verse.css:1-16, 16446-16454). Each recipe must re-pin it with `:has()` overrides. This is fragile and causes duplicated effort; the Reader currently does it correctly.
5. **[SRC→HYP] Back history after leaving a Verse.**
   - Cause: Exit and the origin-return use `replace:true` on top of an un-indexed guard (verseNav.jsx:1001, 581-584, 2319-2333).
   - [HYP] Back from Main after Exit re-enters the Verse. Back after leaving via Back lands on a duplicate of the same Main page. Entries after the guard carry idx null or NaN, so `historyBackAction` falls back to history.length (historyBack.js:21-25), which counts forward entries. Back at the first Main page may then stop minimizing.
   - Verify on the A16.
6. **[SRC] No larger-text adaptation in any Verse CSS.**
   - Cause: textScale.js marks html; only main.css (38 rules) reacts.
   - [HYP] clipping when the system font scale is ≥1.12. Check the A16 font scale.
7. **[SRC] No edge-swipe back inside a Verse** (no `useSwipeBack`, no native gesture). An iOS user's only exits are the puck or recipe buttons.
8. **[SRC] Phone mode is width-gated at 600px.** Landscape phones and foldables get the desktop runtime: no lock, no keyboard inset, no sheet overlays.
9. **[SRC] The global launcher steals width and overlaps chrome.** The Reader reserves 72px of a 360px chrome row. The puck animates continuously.
10. **[SRC] Global `button{width:fit-content}`** (verse.css:375-377) cramps stretch layouts in any recipe.
11. **[SRC, minor] Overlay touch-action.**
    - `useBodyScrollLock` puts `touch-action:none` on body in Verse modals.
    - Verse.jsx overlays (panel defaults 560px/90vh, Verse.jsx:534-543) have no drag-to-dismiss and no handle, unlike Main sheets.
    - Hover rules are unguarded (verse.css 136 hovers / 0 `(hover:hover)`; verse-reader.css 31/0; main.css 301/6), so sticky hover appears on tap. That is a desktop-feel contributor.

## Shared primitives a recipe can reuse (owner)

| Primitive | Path | Owner |
|---|---|---|
| `useDismissLayer`, `registerNativeDismiss`, `escapeTopModal` | src/platform/useDismissLayer.js, backStack.js | platform (shared) |
| `useKeyboardInset` | src/main/mobile/useKeyboardInset.js | B5 |
| Android keyboard cover (`onNativeKeyboard`, `--rora-keyboard-cover`) | src/platform/nativeKeyboard.js | platform |
| `useMobileViewport` | src/main/mobile/useMobileViewport.js | B5 |
| `useBodyScrollLock` | src/main/mobile/useBodyScrollLock.js | B5 |
| `useSwipeBack`, `trackSidewaysSwipe`, `startsOnSideways`, `overlayOpen` | src/main/mobile/swipeGestures.js:25-57, 352 | B5 |
| `useSwipeDownToClose` (shell-agnostic sheet drag) | src/platform/useSwipeDownToClose.js:14 | platform |
| `useSheetHandle`, `sheetRelease` | src/main/mobile/useSheetHandle.js, sheetGesture.js | B5 |
| `useModalFocus`, `focusReturnPath`, `restoreFocusAlong` | src/main/mobile/useModalFocus.js | B5 |
| `useFormFieldReveal` | src/main/mobile/useFormFieldReveal.js:9 | B5 |
| `useComposerReveal` (already Verse-aware: `.rora-verse-runtime`) | src/components/discussion/useComposerReveal.js:16 | B5 |
| `NativeWorkDiscussion` (Reader already uses it) | src/components/discussion | B5 |
| `MobileBottomSheet`, `MobileDrawer`, `MobileActionSheet` | src/main/mobile/MobileOverlayPrimitives.jsx | B5 |
| `NativeSelectMenu` (global, works in a Verse already) | src/platform/NativeSelectMenu.jsx | platform |
| Text-scale marker `html[data-rora-text-scale]`, `--rora-text-scale` | src/platform/textScale.js | platform |
| `--rora-keyboard-cover` and `data-rora-keyboard` on html | nativeKeyboard.js | platform |
| `.rora-verse-runtime.is-phone` root, `--verse-safe-*`, html lock | verse.css:18310-18320; index.css:85-92 | shared meet point |

Notes on the table:
- `MobileOverlayPrimitives` portals into `.main-shell-root.is-phone` (MobileOverlayPrimitives.jsx:28) and its CSS is scoped to `.main-shell-root.is-phone` (main.css:1530ff). It is **not usable inside a Verse** without a B5 change.
- Main-only tokens a recipe lacks: `--mobile-safe-*`, `--mobile-topbar-height`, `--mobile-dock-height`, `--mobile-overlay-z` (main.css:1131-1143) and `data-mobile-keyboard` (MainShell.jsx:2216).
- Shared meet points: verseNav.jsx, Verse.jsx, layout.jsx, verse.css shell blocks, index.css:85-92, src/verses/**, and the Main→Verse route in main.jsx:133.
- B5 territory: src/main/**, src/components/**, android/, ios/ (MainActivity, SceneDelegate).
