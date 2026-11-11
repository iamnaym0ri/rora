# Phone UI freeze and web-phone parity (10 Nov 2026)

**Owner decisions, 10 Nov 2026:**
- The phone apps are frozen.
- The website on a phone must match the app UI completely ("the same thing but on different environments").
- Tablets are a separate, later phase.
- Website work is desktop-only.
- At no point does the phone app UI or backend logic change.

**Status:** done on branch `web-phone-parity` (built on `phone-ui-freeze`). Verified on Windows. To merge after a Linux re-check (see the end of this report).

## What is guaranteed, and how it was proven

| Guarantee | How it is enforced | Result |
|---|---|---|
| Phone apps unchanged | `phone:freeze-check`: the app bundle built exactly as `build:mobile` builds it (including the start screen step) must equal `release/2.2.13` (`c1e0562f`) byte for byte; native shells and locked dependencies unchanged | **PASS: 152 files, `cacdad7a943aa6d5`**, identical before and after every parity edit |
| Backend unchanged | No file outside `rora-frontend/` was edited (diff below) | **none touched** |
| Website on phones/tablets frozen after parity | Website built with desktop compiled out, byte-identical to the recorded reference | **PASS: 192 files, `ee650808577419f7`** (owner-approved parity recorded with `record-web-phone`, which refuses if the app changed) |
| Desktop code never reaches phones/tablets | `phone:freeze-gate`: Chromium at 390×844, 412×915, 820×1180, 1180×820 and 1366×1024 (touch) must not request any `src/desktop/` file; 1440×900 loads them | **PASS**. Re-proved with a throwaway desktop module through the documented gate: not requested at the 5 phone/tablet sizes, loaded on desktop |

**The freeze catches mistakes.** Each was measured on a throwaway edit:
- an ungated shared CSS edit;
- an `AndroidManifest.xml` edit;
- a locked React version change;
- a desktop gate without `VITE_RORA_DESKTOP` (caught by bytes);
- a desktop gate without the screen test (caught by the browser on all 5 sizes);
- an edit to a legally sealed file (the build stops; the check names the likely cause).

## Web-phone parity: what changed (website below 600 px only)

| # | Before (live 2.2.13 website on a phone) | After (same as the app) | Where |
|---|---|---|---|
| 1 | The 22 app-only CSS rules didn't apply | The document is marked as the app marks it (`data-rora-app`, `data-rora-platform` ios/android/web), so they apply: single-column sign-in without the Log in / Explore switch, phone thread layout, Android tap highlight | `src/webPhone/zone.js` |
| 2 | Website viewport (zoomable, not under the notch) | The app's viewport: no zoom, `viewport-fit=cover`, safe-area insets apply | `zone.js` |
| 3 | react-hot-toast toasts | The app's notices (`AppNoticeHost`, own root, same store and 4 s duration); the website toaster `#_rht_toaster` hidden | `src/webPhone/WebPhoneNotices.jsx`, `zone.js` |
| 4 | Opened at the profile or the hub | Opens at Feed with the loading screen covering the redirect | `src/main/components/MainFrontDoor.jsx` |
| 5 | "Save to device" | "Save to phone" | `src/components/media/ImageSaveAction.jsx` |
| 6 | A refused message's reason on the row **and** in a toast | On the row only | `src/main/messages/MessagesSection.jsx` |
| 7 | The browser's own select list on Android | Rora's select menu, like the Android app; iPhone keeps the system picker, like the iPhone app | `src/platform/NativeSelectMenu.jsx`, `NativePlatformBridge.jsx` |

**How the shared files keep the app identical:** each edit is
```js
import.meta.env.VITE_MOBILE_BUNDLED === '1' ? <the app's expression, unchanged> : <website expression>
```
or the startup line `if (import.meta.env.VITE_MOBILE_BUNDLED !== '1') installWebPhoneZone();` in `src/App.jsx`. The phone build defines `VITE_MOBILE_BUNDLED='1'`, so it keeps exactly the app's code. Proven by the byte check.

**Browser check** (`web-phone-parity-2026-11-10-evidence/parity-verify.mjs`). The built website ran locally with read-only GET pass-through to the public API, against the live website as "before":

| Size | App styling | Viewport | Toasts | Login switch |
|---|---|---|---|---|
| iPhone 390 | yes, ios | app | app notices (toaster hidden) | hidden |
| Android 412 | yes, android | app | app notices (toaster hidden) | hidden |
| Tablet 820 | no (unchanged) | website (unchanged) | website (unchanged) | shown (unchanged) |
| Desktop 1440 | no (unchanged) | website (unchanged) | website (unchanged) | unchanged |
| Live website today, iPhone 390 | no | website | website toasts | shown |

Tablet and desktop get nothing added. The notices root is created only the first time a window is phone-sized.

Screenshots in `web-phone-parity-2026-11-10-evidence/`:
- `before-live-iphone-390-login.png`
- `after-iphone-390-login.png`
- `after-android-412-login.png`
- `after-tablet-820-login.png` (unchanged)

## Not matched, and why

**Belongs to each environment:**
- the browser's back-swipe edge, address bar and toolbars;
- sign-in through the browser;
- file pickers;
- no Settings shortcut, vibration, push or background calls in a browser;
- the website-only "Open in Rora" link on shared content (it hands a browser visitor to the app).

**Owner decision: the app's star start screen.** It's written into the app's `index.html` by the phone build after building. Putting it on the website means changing the shared `index.html` (an app build input) or the legally sealed `vite.config.js`.

**Not yet seen signed in on a real phone browser.** This session had no web login. Signed-in screens get the same markers, so the app's rules apply to them; the owner should look on a phone.

## Tests

- `npm run test:mobile`: 618 tests, 614 pass, 0 fail.
- `npm run test:account-state`: 406 tests, 406 pass.
- All 23 test files that read the edited files pass.
- `MainFrontDoor.test.mjs`: 3 of 3 pass. It has a new case: "the website on a phone opens like the app". The flag moved to module scope, so the source harness can bind it.
- eslint is clean on every touched file.

## Files

**New:**
- `rora-frontend/src/webPhone/zone.js`
- `rora-frontend/src/webPhone/WebPhoneNotices.jsx`
- `rora-frontend/scripts/mobile/phoneFreeze.mjs`
- `rora-frontend/phone-freeze.json`
- `rora-frontend/PHONE-FREEZE.md`
- `.githooks/pre-push`

**Edited:**
- `AGENTS.md` (phone freeze rules);
- `rora-frontend/package.json` (`phone:freeze-check`, `-gate`, `-record`, `-record-web-phone`);
- `src/App.jsx`, `MainFrontDoor.jsx` (+ its test), `ImageSaveAction.jsx`, `MessagesSection.jsx`, `NativeSelectMenu.jsx`, `NativePlatformBridge.jsx`.

No file in `backend-logic/`, `shared/`, `rora-frontend/android/`, `rora-frontend/ios/`, `index.html` or `vite*.config` was changed.

## To merge (Codex, on rora-Server)

1. `git fetch origin && git switch web-phone-parity`, then `npm --prefix rora-frontend ci`.
2. `npm --prefix rora-frontend run phone:freeze-check` and `npm --prefix rora-frontend run phone:freeze-gate`. Both must PASS on Linux. If either fails on a clean checkout, stop and report; don't re-record.
3. `git config core.hooksPath .githooks`
4. Fast-forward `main` to `web-phone-parity` (`[skip ci]`), then delete `phone-ui-freeze` and `web-phone-parity`.
5. All website work follows `rora-frontend/PHONE-FREEZE.md`: desktop only, in `src/desktop/`, behind the gate.
