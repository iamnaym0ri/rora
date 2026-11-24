# Release 2.2.19z.3: A16 install and smoke (android, 24 Nov 2026, #2755)

**Result: PASS.** Installed in place, entry `index-VhDUqwm2.js`, account 28. The back loop is fixed on the release build (4 of 4 ways back). Legal: the upcoming pair is r12 + r19 for 2026-12-02, the pair in force is unchanged, and there were no 409s.

## 1. Build and install
| Item | Result |
|---|---|
| Source | `release/2.2.19z.3` = `76ed9e1f6`, built from main `558f6cc68`. `git diff 76ed9e1f6 558f6cc68` touches only `rora-frontend/phone-freeze.json` (the freeze record) and the release receipt. The tag itself predates its own freeze record. |
| Build | `build-android.ps1 -Tree C:/rw/refine -Version 2.2.19 -Build 2219` (release profile): **`PHONE UI FREEZE: PASS against release/2.2.19z.3 (76ed9e1f67d2)`**, Gradle BUILD SUCCESSFUL. |
| APK | sha256 `70F7B237763966477DF043CB99502AC6F9F58EF5E762186E43CC146C2DDD613A` |
| Entry | `index-VhDUqwm2.js` in dist-mobile, in `assets/public` and inside the APK |
| Install | `adb install -r`: Success, 13:14:47 local. versionName 2.2.19, versionCode 2219, **firstInstallTime 2026-10-01 kept** (in place, data kept). |
| Running | `index-VhDUqwm2.js` after launch |
| Account | **28**: device accounts 2 (unchanged); the active one opens its own profile, which shows 28's own "Smoke 2219z" Verse. No sign-in or switch. |

## 2. Back loop (#2744), the installed release
Navigation taps, the real Back key (`input keyevent 4`) and real swipes (`input swipe`); nothing typed or submitted (`backloop.json`). Each run went Profile (index 1) › Add account › Log in (2) › Forgot password (3, **with the flow's arrow**), then two steps back:

| Way back | 1st step | 2nd step | History length |
|---|---|---|---|
| Back key | /login?account=add at 2 | /profile/&lt;own&gt; at 1 | 4 → 4 |
| Swipe to the right | /login?account=add at 2 | /profile/&lt;own&gt; at 1 | 4 → 4 |
| The arrow | /login?account=add at 2 | /profile/&lt;own&gt; at 1 | 4 → 4 |
| "Back to log in" link, then Back key | /login?account=add at 2 | /profile/&lt;own&gt; at 1 | 4 → 4 |

28 stayed signed in throughout (2 accounts, the same active account).

## 3. Legal (Settings › Legal), read only
| Page | Result |
|---|---|
| /terms (in force) | "Terms of Service", **Last updated 2026-03-12**, 14 sections. "An updated Terms of Service and Privacy Policy take effect on 2026-12-02. Read the updated Terms of Service (last updated 2026-11-24) …". Tabs: Terms of Service, Privacy Policy, Upcoming, History, Contact us. |
| /legal/upcoming | "Upcoming updates", "take effect on **2026-12-02**". Links: **Terms of Service — version 2026-11-24.r12**, **Privacy Policy — version 2026-11-24.r19**. "The documents that apply to you right now are Terms of Service (version 2026-03-12) and Privacy Policy (version 2026-09-05)." |
| Upcoming Terms | `?document=terms:2026-11-24.r12:bcec3e71092667af`: "Version 2026-11-24.r12. Not in effect. … take effect on 2026-12-02", 27 sections. |
| Upcoming Privacy | `?document=privacy:2026-11-24.r19:4dc0b774ac8195d3`: "Version 2026-11-24.r19. Not in effect.", 25 sections. |
| /privacy (in force) | "Privacy Policy", **Last updated 2026-09-05**, 19 sections, "… Read the updated Privacy Policy (last updated 2026-11-24) …". |
| Network | 62 API requests over the three runs: `GET /rora/main/legal/catalog` **200** (x2), **no 409, no 4xx/5xx**. The only failures were `ERR_ABORTED` reads that route changes cancelled (threads, settings, realtime). |

## 4. Phone
- Left on: installed `index-VhDUqwm2.js`, account 28, Joined feed (`/main/feed`) at scroll 0, nothing open, stay-awake 2 (USB), Rora in front, lock released.

## Notes and unresolved
1. **A Google sign-in prompt was in front before the install.** "Are you trying to sign in?" for Rora's Google account, device "iOS", raised over Rora at 12:38 and 12:40 local, still unanswered at 13:13.
   - I didn't touch it (no answer, no dismissal, no screenshot kept). Launching Rora covered it; it stays in its own task in recents.
   - The owner should check whether that sign-in was theirs.
2. **Someone used the A16 during the run.** Recents, ChatGPT, then back to Rora at 13:15:04–13:15:20, right after the launch.
   - I paused all taps until the phone had been idle for 2 minutes with Rora in front (`lastUserActivityTime`), then ran the smoke.
3. **Pre-existing, not from this release: the first Back on a legal reader page does nothing.** It happens when the page is opened from Settings › Legal (`/terms`, `/legal/upcoming`, `/privacy`).
   - The second Back leaves to Settings, which then shows the rail instead of the Legal section (`legal3.json`: 2 presses on each page).
   - The 2.2.19z smoke run hit the same thing (its log failed at the same step).
   - Likely cause: the Settings phone section's `useDismissLayer` (`SettingsPage.jsx:822`) stays registered under the reader, so the first Back closes the hidden section. Not fixed here (an install and smoke turn).
4. In the legal reader, pages replace each other (`InfoLink` `replace={alreadyReading}`), so Back from an upcoming document leaves the reader instead of returning to the Upcoming summary. This is existing design, noted only.

## Evidence
`docs/reports/release-2219z3-android-smoke-evidence/`:
- `backloop.json`, with the own profile path scrubbed;
- `legal.json`, `legal2.json` and `legal3.json`;
- `terms.png`, `upcoming.png`, `upcomingPrivacy.png` and `privacy.png`;
- `z3legal*.mjs`.

The back-loop runner is `docs/reports/refine-2744-auth-back-loop-android-evidence/fp2.mjs` (mode `installed`).
