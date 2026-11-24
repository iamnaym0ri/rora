# Release 2.2.19z: A16 install and smoke, account 28 (#2718), android receipt

24 Nov 2026, 01:48–02:09Z. Samsung A16 (Android 17), on USB. The phone lock was held for the whole run and released at
the end. Evidence: `docs/reports/release-2219z-android-smoke-evidence/` (`results.json` plus 5 screenshots without
handles).

## 1. Build and install

| Step | Result |
|---|---|
| Source | `release/2.2.19z` = `9fb0619a4`. Built from main `e4008d609` = the tag + `74fec2bb8` (the 2.2.19z freeze record) + the receipt (docs). `git diff 9fb0619a4 e4008d609` touches only `rora-frontend/phone-freeze.json` and `docs/reports/release-2219z-2026-11-24.md`, so the app is identical. |
| Freeze check | **PASS** against release/2.2.19z (9fb0619a4cd4). At the tag itself the check fails, because the tag still carries the 2.2.19y record; the record is the next commit. |
| Build | `build-android.ps1 -Tree C:/rw/refine -Version 2.2.19 -Build 2219` (release profile). Entry **`index-DhS6XUMK.js`**: `dist-mobile`, `assets/public` and `index.html` all agree. APK SHA-256 `304D70FB8876583E3E822C97D2BDAFFD3EAC66B30E67157C0E2586330E762D81`. |
| Install | `adb install -r`: Success, in place (versionName 2.2.19, versionCode 2219). |
| On the phone | The WebView loads `https://localhost/assets/index-DhS6XUMK.js`. `/rora/main/me` = **account 28**. |

## 2. The AI sheet, on the device (network log from CDP, saved on every request)

Before the run, 28's server answer was `consented: false` and the device cache was empty.

| Step | Result |
|---|---|
| Create (Verse Hub › Create), name "Smoke 2219z", a 125-character description, **Assemble** | One `GET /rora/main/verse-create/ai-consent` 200 (answer: no), then **the sheet**. |
| The copy | Title "Your Verse is built with AI". Paragraph 1 "To build your Verse, Rora uses an AI tool from Anthropic to match your description to the right blocks, layout and design." Paragraph 2 "Only what you describe here is shared. Your name, messages and photos aren’t sent to it, and Anthropic doesn’t use your words to train its AI." Then "To learn more, read [About AI setup]." Buttons "Not now" and "Build my Verse". This is the owner's copy, exactly (`ai-sheet.png`). |
| About AI setup | The inline link (`aria-haspopup="dialog"`) opens "About AI setup" (`about-ai-setup.png`); its X returns to the sheet. |
| **Not now** | The sheet closes. **No requests at all** in the next 4 s: no consent POST and no Assemble. Nothing is cached. |
| Assemble again, then **Build my Verse** | **`POST /rora/main/verse-create/ai-consent` 200** (`{"copyVersion":"ai-setup-2026-11-23"}`) at 01:56:10.687Z, then **`POST /verses/generate` 201** at 01:56:10.688Z. The consent goes first, and Assemble doesn't wait for it, as designed. 18 progress polls followed, and "Assembly complete" came at 01:56:33Z (`assembled.png`). The cache holds `["28"]` and nothing is pending. **One test Verse for 28: "Smoke 2219z", invite-only (the form's default), Verse id 348.** |
| Create again, Assemble (device cache present) | **No sheet and no GET.** `POST /verses/generate` was intercepted on the phone (CDP Fetch) and aborted (`net::ERR_ABORTED`), so it never reached the server. The app's own follow-up check got `GET /verses/resolve/smoke-2219z-cache` **404**: no second Verse. |
| Only `rora.aiSetupConsent.v1` removed, Rora restarted (so the in-memory copy is gone too), Create, Assemble | `GET /rora/main/verse-create/ai-consent` **200 `{"consented":true,"consentedAt":"2026-11-24T01:56:12.739Z","copyVersion":"ai-setup-2026-11-23"}`**, then **no sheet**. The generate POST was intercepted and aborted again; `GET /verses/resolve/smoke-2219z-server` **404**: no second Verse. |
| Delete the test Verse | **The app has no Verse deletion.** Verse Settings › Your Verses offers only **Archive**, which is reversible. I didn't archive it, because the request said delete. "Smoke 2219z" (id 348, invite-only) is still owned by 28. |

One note on method: the first restart brought the key back. The WebView hadn't yet written the removal to disk when
the app was force-stopped. A 12 s wait before the restart fixed it; the run above is that second attempt.

## 3. Backer: gone

| Where | Result |
|---|---|
| The phone menu | Settings, Verse Settings, Take the tour, Send feedback, Report a bug, Cancel. No backer entry (and no Log out). |
| Settings | 14 sections: Account, Appearance, Privacy, Blocked Users, Notifications, Social & Feed, Platform, Parent links, Support, Legal, Connected Accounts, Sessions & Password, Account Lifecycle, Status. **No Backer Badge section.** I opened all 12 others and scrolled each to the end: **no "backer" and no "Hide ads"** anywhere. Blocked Users and Status were not opened (my script filters out anything named block, and Status has no section page). |
| Verse Settings | 7 sections (Data & Learning, Recommendations, Default & Favourites, Join Manager, Your Verses, Owner Notifications, Rora Support Access), each opened: no backer and no badge switch. |
| Profiles | 28's own profile and another account's profile (opened from a Joined feed post's author): no backer text and no badge element. |
| Add account | Profile › account switcher › "Create or log into existing account" › Log in (`?account=add`) › Create account (`/register?account=add`). Fields: "Back to @…", "Sign up with Apple/Google/Discord", "Show password", "Continue". **No backer key** anywhere. Nothing was typed or submitted. Back, Back returned to 28's profile, and **28 was still signed in** (`/me` = 28). |

## 4. Legal

| Page | Result |
|---|---|
| /terms (Settings › Legal › Open Terms) | "Terms of Service", "Last updated 2026-03-12", 14 sections. "An updated Terms of Service and Privacy Policy take effect on 2026-12-02. Read the updated Terms of Service (last updated 2026-11-14) …". Tabs include Upcoming. **`GET /rora/main/legal/catalog` 200** twice (the selection, plus the interim notices; as designed). |
| /privacy | "Privacy Policy", "Last updated 2026-09-05", 19 sections, "take effect on 2026-12-02 … (last updated 2026-11-22)". The selection was already read on this page load, so no new request. |
| 409 | **None** in any network log of the run. The only 4xx were the two expected 404s from the address checks above. |

These are the documents in force today. The 2 Dec switch is not armed in this release.

## 5. Push

- `GET /rora/main/push/state`: `enabled: true`, `environment: "development"`, one device: `platform: "android"`,
  `notificationsEnabled: true`, `unavailable: false`, `lastSeenAt` 01:58:43Z (after the restart).
- That device's `installationId` is this install's own (`rora.push.binding.v1` on the phone): **the A16 install is
  registered**.
- **Lock test not done.** The A16's keyguard is a PIN I can't enter, so locking it would leave it locked for the owner.
  No Rora notification was in the shade (`dumpsys notification`: 0 Rora records), and none was requested.

## 6. The phone, left

- Joined feed, at the top (scroll 0), nothing open: no dialog, sheet or creator.
- Unread badges unchanged (4 and 12): no thread or notification was opened.
- Stay-awake on (`stay_on_while_plugged_in` 2, `mStayOn=true`). No adb forwards. Phone lock released.
- 28 was never signed out, and no one was blocked.

## Writes made (allowed by #2718)

- The consent POST (28 said yes, on the server).
- One Verse, "Smoke 2219z" (id 348, invite-only); not deleted, since the app has no deletion.
- The device cache key was removed once and set again by the app.

Nothing else: the two later generate requests never left the phone.

## Unresolved

- **The test Verse stays.** Archive exists and is reversible; the coordinator decides whether to archive it. Real
  deletion is server-side only.
- **"About AI setup" still names Claude** ("it uses Claude, an AI made by Anthropic… Claude reads…"). On #2677 the owner
  dropped the product name from the consent sheet. This older About sheet copy (7 Nov) was outside that request and is
  unchanged. It is the owner's call whether it follows.
- **The push lock test** needs the owner, or a phone without a PIN.
