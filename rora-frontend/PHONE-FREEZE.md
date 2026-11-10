# Phone UI freeze

**Owner decisions, 10 Nov 2026:**
- **The phone apps (Android and iPhone) are frozen at release 2.2.13.** Not a single pixel moves.
- **The website on a phone mirrors the app.** It's the same product in a browser, so it is frozen with the app. It is not part of the desktop work.
- **Tablets are a separate matter, for later.** Until then, the website on tablets stays exactly as it is.
- **Website work is desktop-only.**

This is enforced by checks, not by convention.

## The three zones

| Zone | Who sees it | Status |
|---|---|---|
| **App** | the Android and iPhone apps | frozen, byte for byte |
| **Web phone/tablet** | `rorasocial.com` on a phone or tablet browser | frozen, byte for byte |
| **Web desktop** | `rorasocial.com` at least 1024 px wide with a mouse or trackpad | **open for development** |

Desktop means `DESKTOP_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)'`. Touch tablets never qualify, even an iPad Pro in landscape. Changing this query is an owner decision.

## The checks

```bash
npm run phone:freeze-check   # app + web phone/tablet, byte for byte (about 1 min)
npm run phone:freeze-gate    # real browser: desktop code never loads on phones or tablets
```

`phone:freeze-check` compares against `phone-freeze.json` (`release/2.2.13`, `c1e0562f`):
1. **App:** the phone bundle, built exactly as `scripts/mobile/build.mjs` builds it, is byte-identical (152 files). The native shells (`android/`, `ios/`, `capacitor.config.ts`) and every dependency locked at the reference are unchanged. New packages are allowed.
2. **Web phone/tablet:** the website built with desktop compiled out (`VITE_RORA_DESKTOP='0'`) is byte-identical (191 files). That's everything a phone or tablet browser can run.

Both builds use fixed reference inputs and no `.env` files, so only source decides the result.

`phone:freeze-gate` builds the real website, then loads `/` and `/login` in Chromium at:
- phone sizes: 390×844 and 412×915;
- tablet sizes (touch): 820×1180, 1180×820 and 1366×1024;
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
   if (import.meta.env.VITE_MOBILE_BUNDLED !== '1'
       && import.meta.env.VITE_RORA_DESKTOP !== '0'
       && window.matchMedia('(min-width: 1024px) and (hover: hover) and (pointer: fine)').matches) {
     import('./desktop/installDesktop.js');
   }
   ```
   - The first condition deletes it from the app.
   - The second deletes it from the phone/tablet website reference.
   - The third keeps it from ever loading on a phone or tablet browser.

   For a component, use the same condition around `lazy(() => import('./desktop/…'))`.
3. **Scope desktop CSS** under `@media (min-width: 1024px) and (hover: hover) and (pointer: fine)`, or under a root attribute the desktop module sets and removes as the media query changes. That way a desktop window shrunk below 1024 px doesn't keep desktop styles.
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
