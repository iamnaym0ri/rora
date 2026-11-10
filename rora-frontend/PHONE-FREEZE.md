# Phone UI freeze

**Owner decision, 10 Nov 2026:** the phone apps (Android and iPhone) are frozen at release 2.2.13. Website and desktop work must not move a single phone pixel. This is enforced, not a convention.

## What is frozen

The check (`npm run phone:freeze-check`, about 20–30 s) fails if any of these change compared with the reference in `phone-freeze.json` (`release/2.2.13`, `c1e0562f`):

1. **The phone bundle, byte for byte.** It's built from your working tree exactly as `scripts/mobile/build.mjs` builds it (`vite.mobile.config.mjs`, mode `native-trial`), with a fixed reference profile and no `.env` files. Every one of its 152 files must hash the same. If the bytes the phones load are the same, the phones can't render differently.
2. **The native shells:** `rora-frontend/android/`, `rora-frontend/ios/` and `capacitor.config.ts`.
3. **Every dependency locked at the reference:** same version and integrity in `package-lock.json`. New packages, for example a desktop-only library, are allowed.

**Run it before every commit that goes to `main`.** The pre-push hook runs it automatically when you push `main`. Enable it once per clone:

```bash
git config core.hooksPath .githooks
```

## How to build desktop UI without touching the phones

The phone build defines `import.meta.env.VITE_MOBILE_BUNDLED` as `'1'`. The website build doesn't. Code behind `import.meta.env.VITE_MOBILE_BUNDLED !== '1'` is deleted from the phone bundle at build time, together with everything it imports, JS and CSS.

1. **Put all desktop UI under `src/desktop/`:** components, CSS, images and fonts, all imported from there.
2. **Enter it only through a gated dynamic import,** written inline, exactly like this:
   ```js
   if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') import('./desktop/installDesktop.js');
   // or, for a component:
   const DesktopShell = import.meta.env.VITE_MOBILE_BUNDLED !== '1' ? lazy(() => import('./desktop/DesktopShell.jsx')) : null;
   ```
   Measured on 10 Nov: one such line appended to `src/App.jsx`, loading a desktop module with its own CSS, left the phone bundle byte-identical, and the desktop code was present in the website build.
3. **Desktop code may import shared modules,** but it must not edit them. If desktop needs a different version of a shared component, make the desktop version under `src/desktop/`. Editing a shared file is allowed only when the check still passes.
4. **Never put desktop files in `public/`.** The phone build copies `public/` into the phone bundle. Import desktop assets from `src/desktop/` instead.
5. **Don't use legally sealed files as the hook.** `shared/legal/release.json` binds 74 frontend files by hash, including `main.jsx`, `MainShell.jsx`, `verseNav.jsx`, the auth pages and the legal pages. Editing one without a legal binding update stops every build. `src/App.jsx` is not sealed.
6. **The website on a phone browser is the web build,** not the app. Desktop layouts must switch on only on large screens (a runtime width check, for example at 1024 px or wider), so `rorasocial.com` on a phone keeps today's layout. The byte freeze guarantees the apps. For the website at phone width, compare screenshots before merging.

**Reference for the Aesthetic desktop/tablet layout** (12 Oct, never shipped, 4 weeks stale; a guide, not something to merge): tag `archive/2026-11-10/server/c7-website-r7-aesthetic`.

## When the check fails

It lists the phone files, native files or dependencies that changed. Move the change behind the gate into `src/desktop/`, or undo it. To see which shared files you touched:

```bash
git diff --stat c1e0562f6075 -- rora-frontend/src rora-frontend/public ':!rora-frontend/src/desktop'
```

## Changing the phones on purpose (a phone release)

Only with the owner's approval:
1. Make the change.
2. Retest both phones.
3. Release it.
4. On the release commit, re-record and commit the manifest:
   ```bash
   npm run phone:freeze-record -- --approved-phone-release release/x.y.z
   ```

Dependency upgrades that touch locked packages, such as React or Capacitor, are phone changes too.
