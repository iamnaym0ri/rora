# Release 2.2.19z.7: A16 install and short smoke (android, 24–25 Nov 2026, #2820)

**Result: PASS.** Installed in place, entry `index-CD6VQJ1y.js`, account 28. This is the build the Play AAB comes from.
- **Feed:** the Joined feed loads with 0 broken images.
- **DM:** a DM thread opens.
- **Legal:** Settings › Legal › Upcoming shows terms r13 and privacy r20 for 2026-12-02.
- **Push:** `/push/state` has `available.android: true`.

Android behaves as on 2.2.19z.5. The only phone change since then is the iOS call-audio fix.

## 1. Build and install
| Item | Result |
|---|---|
| Source | `release/2.2.19z.7` = `8e4a50098`, built from main `865fab0b6`. `git diff 8e4a50098 865fab0b6` touches only `rora-frontend/phone-freeze.json` (the freeze record `192b4315e`) and the release receipt. The worktree was `android/refine` with `origin/main` merged in (`7aa2cfe7e`). It differs from main only by my earlier receipt documents. |
| Build | `build-android.ps1 -Tree C:/rw/refine -Version 2.2.19 -Build 2219` (release profile): **`PHONE UI FREEZE: PASS against release/2.2.19z.7 (8e4a50098b8c)`**, Gradle BUILD SUCCESSFUL. |
| APK | sha256 `C94EC10616B7C0750617C5052C40FB1C8D6BBE620845A61A3E98C01117CAA261` |
| Entry | `index-CD6VQJ1y.js` in dist-mobile, in `assets/public` and inside the APK |
| Install | `adb install -r`: Success, 22:17:09 local (24 Nov). versionName 2.2.19, versionCode 2219, **firstInstallTime 2026-10-01 kept** (in place, data kept). |
| Running | `index-CD6VQJ1y.js` after launch |
| Account | **28**, both before the smoke and again after it: the active account's own profile shows 28's own "Smoke 2219z" Verse, the check used at every earlier release. The device still has 2 accounts. No sign-in, switch or sign-out. |

## 2. Short smoke (reading only; `smoke.json`, `feed-images.json`)
| Check | Result |
|---|---|
| Joined feed | `/main/feed` loads, 74 post elements. **On screen, across 6 screens of scrolling: 28 images visible, 28 loaded, 0 broken, 0 pending.** Overall: 0 broken. 41 lazy images elsewhere in the page are off screen and not yet requested. No media request failed. |
| DM thread | Messages: a thread that isn't account 30's and has no unread messages opened (its "Back to conversations" is on top), showing 6 messages. One Back key press closed it. The thread made two `GET …/shared-post` requests that returned **404**: two shared posts in that thread no longer exist on the server. This is server data, not a phone change. |
| Legal | Settings › Legal › Terms › Upcoming: **Terms of Service, version 2026-11-24.r13** and **Privacy Policy, version 2026-11-24.r20**, take effect on **2026-12-02**. The documents in force are still terms 2026-03-12 and privacy 2026-09-05. One Back from it went to `/settings` on Legal (the #2761 one-step Back). |
| Push | `GET /rora/main/push/state`: 200, **`available: { android: true, ios: true }`**, `enabled: true`. |
| Errors | 140 requests; no 409. The only 4xx/5xx were the two shared-post 404s above. |

## 3. Notes (no defect)
- **Changes to account 28 made elsewhere:**
  - 28's notifications show **66** unread; the inbox badge showed 12 at 2.2.19z.5.
  - 28's own profile picture is now the star image: the dock image loads (625 px), not a fallback.
  - Both changed outside this run. 28 is also the active account on the owner's iPhone, where the call tests ran. This build changes no Android code.
- **Who touched the phone:** the A16 recorded user input at about 22:18:57 local, inside my own script's run (its key presses). There was no input afterwards; I watched for 3 minutes before going on.
- **"Account 28" is not user id 28.** `GET /me` reports another id. The account is identified by its own "Smoke 2219z" Verse, as at every earlier release.

## 4. Phone
- **Left on:** installed `index-CD6VQJ1y.js`, account 28, Joined feed (`/main/feed`) at the top (scrollTop 0), nothing open.
- **Device:** stay-awake on (`stay_on_while_plugged_in` = 2, USB), Rora in front, lock released.
- **Conduct:** Rora was checked in front before every tap and key press. Nothing was sent, posted or changed.

## Evidence
`C:\rw\refine\docs\reports\release-2219z7-android-smoke-evidence\`:
- `smoke.json`
- `feed-images.json`
- `upcoming.png`
- `z7smoke.mjs`, `z7imgs.mjs`, `z7who.mjs` (the scripts)
