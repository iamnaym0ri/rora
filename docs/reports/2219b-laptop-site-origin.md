# Release 2.2.19b, the app's site origin (laptop, 14 Nov 2026)

**Owner, 14 Nov 2026:** "Website use rorasocial.com and the app use app.rorasocial.com, simple enough". Then: "Lets finish this work now befroe i do my test walk again".

This closes 2.2.18 follow-up 2: the two phone release profiles disagreed on the mobile site origin.

**Base:** `origin/main` `8cff5091` (= `release/2.2.19a` + its freeze record + the 2.2.19a receipt). **Branch:** `laptop/2219b-site-origin`.

## The change (two lines)

| File | Before | After |
|---|---|---|
| `rora-frontend/ios/rora-build.sh` line 34 | `export VITE_MOBILE_SITE_ORIGIN=https://rorasocial.com` | `export VITE_MOBILE_SITE_ORIGIN=https://app.rorasocial.com` |
| `docs/mobile/phase8b-android-laptop-handoff.md` line 161 | `$env:VITE_MOBILE_SITE_ORIGIN="https://rorasocial.com"` | `$env:VITE_MOBILE_SITE_ORIGIN="https://app.rorasocial.com"` |

**Already `https://app.rorasocial.com`:**
- `phone-freeze.json` APP_PROFILE;
- `scripts/mobile/phoneFreeze.mjs`;
- the laptop's A16 build;
- the laptop's toolchain `rora-release-profile.ps1`, fixed today.

**Changed outside the repo:** the iMac's local iOS profile (the iMac brief).

## What it affects
- **Changes:** the value baked into the iPhone's web bundle as `import.meta.env.VITE_MOBILE_SITE_ORIGIN`.
- **Unchanged, so nothing users see changes:**
  - `appLinkOrigins()` treats `https://rorasocial.com`, `https://app.rorasocial.com` and `https://www.rorasocial.com` as Rora's own on both platforms.
  - The iOS associated domains are fixed in `ios/App/App/App.entitlements` (`app.`, the root and `www.`), and `rora-build.sh` checks them as a set.
  - Mobile sign-in opens the API's `/rora/main/auth/<provider>/start` and returns through `roratrial://`. The origin only parses the `next` destination.
  - `RORA_LINK_HOST` is unchanged (`app.rorasocial.com`).
- **What the origin decides:** which *absolute* links in notification and sign-in destinations count as internal. Relative paths, which are the norm, are unaffected.
- **The benefit:** the mobile web build has no per-platform values (`vite.mobile.config.mjs` defines only the API origin, site origin, link host, configured flag, version and build). With one profile, the iPhone's web bundle equals the A16's for the same commit. For 2.2.19a they differed (iPhone `index-DKmjzcn_.js`, A16 `index-DhcQSQHi.js`), and the site origin was the only differing input.

## Phone freeze
- `rora-frontend/ios` is in `NATIVE_PATHS` (`scripts/mobile/phoneFreeze.mjs`), so this change needs a recorded phone release: `release/2.2.19b`.
- Nothing else under the frozen paths changes: `git diff --name-only origin/main -- rora-frontend/android rora-frontend/ios rora-frontend/capacitor.config.ts rora-frontend/src` lists only `rora-frontend/ios/rora-build.sh`.
- The web-phone target and the website are untouched.
- **The A16 needs no rebuild.** No Android or web input changes, so its installed 2.2.19a APK (`6192503C…3F37D0`) is the 2.2.19b Android app.

## Checks
- The diff is exactly the two lines above: one insertion and one deletion per file, no mode or line-ending change.
- `rora-build.sh` is a zsh script; only a string literal changed.
- No test reads `rora-build.sh`. `releaseProfile.test.mjs` uses `https://rorasocial.com` only as an input to the resolver, which accepts either host.
- The freeze check, the gate and CI run on the server's release head.
