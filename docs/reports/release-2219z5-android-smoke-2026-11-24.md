# Release 2.2.19z.5: A16 install and smoke (android, 24 Nov 2026, #2785)

**Result: PASS.** Installed in place, entry `index-BkBkgVSv.js`, account 28. The legal readers' one-step Back (#2761) works on the release build: 6 of 6 with the Back key and the in-app edge swipe, plus one Back from an upcoming document and from Privacy. Legal content: /legal/upcoming lists terms r13 and privacy r20 for 2026-12-02. /terms and /privacy are unchanged. There were no 409s.

## 1. Build and install
| Item | Result |
|---|---|
| Source | `release/2.2.19z.5` = `26ab88a36`, built from main `4673b5ca7`. `git diff 26ab88a36 4673b5ca7` touches only `rora-frontend/phone-freeze.json` (the freeze record `8530521f0`) and the release receipt. The tag itself predates its own freeze record. |
| Build | `build-android.ps1 -Tree C:/rw/refine -Version 2.2.19 -Build 2219` (release profile): **`PHONE UI FREEZE: PASS against release/2.2.19z.5 (26ab88a361d9)`**, Gradle BUILD SUCCESSFUL. |
| APK | sha256 `8B03C40AAE05F3CDF87199B9E1B26072B77CC6A8B6FD8F0AF72297DE6BC62BA5` |
| Entry | `index-BkBkgVSv.js` in dist-mobile, in `assets/public` and inside the APK |
| Install | `adb install -r`: Success, 15:36:22 local. versionName 2.2.19, versionCode 2219, **firstInstallTime 2026-10-01 kept** (in place, data kept). |
| Running | `index-BkBkgVSv.js` after launch |
| Account | **28**. The device still has 2 accounts and the active one is the first. The active account's own profile shows 28's own "Smoke 2219z" Verse. No sign-in or account switch. |

## 2. Legal Back (#2761), the installed release
Method: navigation taps, the real Back key (`input keyevent 4`) and the in-app edge swipe (`input swipe 20 Y 900 Y 260`, starting 7 CSS px from the edge); nothing typed or accepted. Each reader was opened from Settings › Legal, then one Back was used. Upcoming was reached through the Terms reader's Upcoming tab. Results are in `legal-back.json`, recorded by `C:\rw\refine\docs\reports\refine-2761-legal-back-android-evidence\legalback.mjs`.

| Reader | Back key | Edge swipe |
|---|---|---|
| /terms | one step to `/settings` on **Legal**, same history index | the same |
| /privacy | the same | the same |
| /legal/upcoming | the same | the same |

- **Next Backs:** from Settings › Legal, Back goes to the Settings rail, which is Settings' own section step. The next Back leaves Settings, to `/main/feed`.
- **From a document page:** one Back from an upcoming document (`/legal/upcoming?document=privacy:…r20…`) returns to Settings › Legal as well. So does one Back from /privacy (`legal.json`). All links inside a reader replace the page, so the reader stays one step deep.
- **Gesture:** the A16 uses 3-button navigation. Android's back gesture is the same `backButton` event as the key.

## 3. Legal content, read only (`legal.json`, screenshots)
| Page | Result |
|---|---|
| /terms (in force) | "Terms of Service", **Last updated 2026-03-12**, 14 sections (unchanged from 2.2.19z.3). It notes the updated terms and privacy take effect on 2026-12-02. Tabs: Terms of Service, Privacy Policy, Upcoming, History, Contact us. |
| /legal/upcoming | "Upcoming updates", take effect on **2026-12-02**. Links: **Terms of Service — version 2026-11-24.r13**, **Privacy Policy — version 2026-11-24.r20**. Documents in force: Terms 2026-03-12, Privacy 2026-09-05. |
| Upcoming Terms | `?document=terms:2026-11-24.r13:83469c3a9122a890`: "Version 2026-11-24.r13. Not in effect. … take effect on 2026-12-02", 27 sections. |
| Upcoming Privacy | `?document=privacy:2026-11-24.r20:11fe6c6431bf82a6`: "Version 2026-11-24.r20. Not in effect.", 25 sections. |
| /privacy (in force) | "Privacy Policy", **Last updated 2026-09-05**, 19 sections (unchanged from 2.2.19z.3). |
| Network | 71 requests: `GET /rora/main/legal/catalog` **200** (x2), **no 409, no 4xx/5xx**. |

## 4. Phone
- **Left on:** installed `index-BkBkgVSv.js`, account 28, Joined feed (`/main/feed`), at the top (feed list scrollTop 0), nothing open.
- **Device:** stay-awake on (`stay_on_while_plugged_in` = 2, USB), Rora in front, lock released.
- **Conduct:** Rora was checked in front before every key, swipe and tap. Nothing was sent, accepted or changed.

## Evidence
`C:\rw\refine\docs\reports\release-2219z5-android-smoke-evidence\`:
- `legal-back.json` (Back matrix)
- `legal.json` (content, account, network summary)
- `terms.png`, `upcoming.png`, `upcomingPrivacy.png`, `privacy.png`
- `z5legal.mjs` (the content and account script)
