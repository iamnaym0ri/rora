# Phone UI freeze

**Owner decisions, 10 Nov 2026:**
- **The phone apps (Android and iPhone) are frozen at release 2.2.13.** Not a single pixel moves.
- **The website on a phone mirrors the app.** It's the same product in a browser, so it is frozen with the app. It is not part of the desktop work.
- **Tablets are a separate matter, for later.** Until then, the website on tablets stays exactly as it is.
- **Website work is desktop-only.**

This is enforced by checks, not by convention.

**Narrow tablet exception approved by the owner, 10 Nov 2026:** the Aesthetic
website feed may use varied-height two-column masonry on iPad/tablet. This is an
isolated presentation wrapper in `src/tablet/aesthetic/`, sharing its layout
helper with desktop through `src/largeScreen/aesthetic/`. It uses the same
compile-time exclusions and an additional runtime phone-device guard in
`Verse.jsx` (phone UA, touch-screen short side, and viewport width). Phone
landscape and phones requesting a desktop site remain excluded. Other tablet
sections, including the single-post viewer, retain their current presentation.
The frozen reference and the existing checks are unchanged; the runtime tests
also assert that neither new module directory is requested by phones.

## The zones

| Zone | Who sees it | Status |
|---|---|---|
| **App** | the Android and iPhone apps | frozen at 2.2.13, byte for byte |
| **Web phone** | `rorasocial.com` narrower than 600 px | **mirrors the app** (web-phone parity, 10 Nov), then frozen byte for byte |
| **Web tablet** | `rorasocial.com` on a touch device, 600–1399 px | frozen as it is; a separate phase later |
| **Web desktop** | `rorasocial.com` on a mouse or trackpad device | **open for development** |

These are Rora's own breakpoints:
- **phone:** `useMobileViewport.js`, `(max-width: 599.98px)`;
- **tablet:** `tabletMedia.js` `MAIN_TABLET_MEDIA_QUERY` (600–1399 px with any coarse pointer or no hover);
- **desktop:** everything that is neither.

So an iPad with a trackpad still counts as a tablet, exactly as the layout treats it today. Changing these is an owner decision.

## Web-phone parity: the website on a phone is the app in a browser

Measured in Chromium at 390×844 (iPhone UA) and 412×915 (Android UA), against the live 2.2.13 website. Below 600 px wide the website now does the following; at 600 px and wider nothing changes:

- **App styling:** it marks the document as the app does (`data-rora-app`, `data-rora-platform` = ios/android/web), so all 22 app-only CSS rules apply:
  - the single-column sign-in, without the website's Log in / Explore switch;
  - the phone thread layout;
  - Android's tap highlight.
- **The app's viewport:** no zoom, drawn under the notch, so the app's safe-area insets apply.
- **The app's notices:** `AppNoticeHost` is mounted in its own root, and the website's toaster (`#_rht_toaster`) is hidden. Same store, same 4 s duration.
- **Opens at Feed** like the app (`MainFrontDoor`).
- **"Save to phone"**, as in the app (`ImageSaveAction`).
- **No duplicate toast** for a message refused in place (`MessagesSection`); the reason shows on the row, as in the app.
- **Rora's select menu in Android phone browsers**, like the Android app. iPhone keeps the system picker, like the iPhone app (`NativeSelectMenu`, mounted from `NativePlatformBridge`).

**Left as each environment needs:**
- the browser's own back-swipe edge, address bar and toolbars;
- sign-in through the browser;
- file pickers;
- no Settings shortcut, no vibration, no push, no background calls;
- the website-only "Open in Rora" link on shared content.

**The app's star start screen is not on the website.** The phone build writes it into the app's `index.html` after building. Adding it to the website means changing the shared `index.html` (an app input) or the sealed `vite.config.js`. That's an owner decision.

**Where the code lives:**
- `src/webPhone/zone.js` and `src/webPhone/WebPhoneNotices.jsx`, installed from `src/App.jsx` behind `VITE_MOBILE_BUNDLED !== '1'`;
- shared files use `import.meta.env.VITE_MOBILE_BUNDLED === '1' ? <app expression, unchanged> : <website expression>`, so the app bundle stays byte-identical. Measured: app PASS throughout.

**Changing the phone website is a phone change.** After the owner approves it, record it without touching the app reference (the command refuses if the app changed):

```bash
npm run phone:freeze-record-web-phone -- "what the owner approved"
```

## The checks

```bash
npm run phone:freeze-check   # app + web phone/tablet, byte for byte (about 1 min)
npm run phone:freeze-gate    # real browser: desktop code never loads on phones or tablets
```

`phone:freeze-check` compares against `phone-freeze.json` (`release/2.2.13`, `c1e0562f`):
1. **App:** the phone bundle, built exactly as `scripts/mobile/build.mjs` builds it, is byte-identical (152 files). The native shells (`android/`, `ios/`, `capacitor.config.ts`) and every dependency locked at the reference are unchanged. New packages are allowed.
2. **Web phone/tablet:** the website built with desktop compiled out (`VITE_RORA_DESKTOP='0'`) is byte-identical (192 files, including web-phone parity). That's everything a phone or tablet browser can run.

Both builds use fixed reference inputs and no `.env` files, so only source decides the result.

The website build sometimes prints a burst of `vite:dep-scan … The server is being restarted or closed` errors. They come from `scripts/publicDocumentsPlugin.mjs`, which starts a temporary Vite server to render the legal documents. They're harmless; only the final PASS/FAIL line and the exit code count.

`phone:freeze-gate` builds the real website, then loads `/` and `/login` in Chromium at:
- phone sizes: 390×844 and 412×915;
- tablet sizes (touch): 820×1180, 1180×820 and 1366×1024 (all tablet-like by `MAIN_TABLET_MEDIA_QUERY`);
- desktop size: 1440×900.

No file built from `src/desktop/` may be requested at a phone or tablet size. At desktop size they should load. Production is never contacted.

**Run both before every commit that goes to `main`.** The pre-push hook runs them when you push `main`. Enable it once per clone:

```bash
git config core.hooksPath .githooks
```

**Measured on 10 Nov:**
- PASS on a clean tree.
- PASS for desktop code (JS + CSS) entered through the gate below: both phone bundles were byte-identical, the desktop files were not requested on phones or tablets, and they did load on desktop.
- FAIL when the gate lacked `VITE_RORA_DESKTOP` (web-phone bytes changed).
- FAIL when the gate lacked the screen test (the browser saw the desktop files load on all 5 phone/tablet sizes).
- FAIL on an ungated shared CSS edit, on a native edit, and on a locked dependency change.

## How to build desktop UI

1. **All desktop UI goes in `src/desktop/`:** components, CSS, images and fonts, imported from there.
2. **Enter it only through this gate,** written inline, with all three conditions:
   ```js
   import { MAIN_TABLET_MEDIA_QUERY } from './main/utils/tabletMedia.js';
   if (import.meta.env.VITE_MOBILE_BUNDLED !== '1'
       && import.meta.env.VITE_RORA_DESKTOP !== '0'
       && !window.matchMedia('(max-width: 599.98px)').matches
       && !window.matchMedia(MAIN_TABLET_MEDIA_QUERY).matches) {
     import('./desktop/installDesktop.js');
   }
   ```
   - The first condition deletes it from the app.
   - The second deletes it from the phone/tablet website reference.
   - The third keeps it from ever loading on a phone or tablet browser.

   For a component, use the same condition around `lazy(() => import('./desktop/…'))`.
3. **Scope desktop CSS** under a root attribute the desktop module sets and removes as the window crosses the phone and tablet queries. That way a desktop window shrunk to phone size doesn't keep desktop styles.
4. **Don't edit shared components for desktop.** Make the desktop version under `src/desktop/` and let it import shared modules read-only.
5. **Never put desktop files in `public/`.** Both phone builds copy `public/`.
6. **Don't use legally sealed files as the hook.** `shared/legal/release.json` binds 74 frontend files by hash, including `main.jsx`, `MainShell.jsx`, `verseNav.jsx`, the auth pages and the legal pages. Editing one stops every build. `src/App.jsx` is not sealed. Measured: one gate line appended there works.

**Reference for the Aesthetic desktop/tablet layout** (12 Oct, never shipped, 4 weeks stale; a guide only): tag `archive/2026-11-10/server/c7-website-r7-aesthetic`.

## Changing what phones show (a phone release)

These are phone changes, and each needs the owner's approval:
- anything in the app;
- making the website on phones match the app ("web-phone parity");
- tablet work;
- dependency upgrades of locked packages.

Website-only changes are written behind `import.meta.env.VITE_MOBILE_BUNDLED === '1' ? <app expression unchanged> : <web expression>`, so the app bundle stays identical. Measured: the app passed and web-phone failed, as it should.

After the owner approves and the phones (app and browser) are retested, record the new reference on the release commit:

```bash
npm run phone:freeze-record -- --approved-phone-release release/x.y.z
```

## When a check fails

It lists what changed. Move desktop code behind the gate into `src/desktop/`, or undo the change. To see which shared files you touched:

```bash
git diff --stat c1e0562f6075 -- rora-frontend/src rora-frontend/public ':!rora-frontend/src/desktop'
```
