# App Store assessment before submission, release 2.2.19y (iMac, 23 Nov 2026)

Delta against the 10 Nov evaluation (`docs/store/readiness-evaluation-2026-11-10.md` §2) and the 2.2.13 forms
(`docs/store/store-forms-2213.md` §3–§5). Source, build and Apple's own pages only. No code change, no upload, no App
Store Connect change, no tap on the owner's iPhone.

## Verdict: ready with conditions

No store blocker was found in the binary or the source. Seven items must be closed before pressing Submit:

| # | Rating | Item | Owner of the fix |
|---|---|---|---|
| F1 | FIX-BEFORE-SUBMIT (high) | 5.1.2(i): Assemble sends the description to Anthropic with no consent step | phone UI change (owner approval, freeze) |
| F2 | FIX-BEFORE-SUBMIT (high) | 3.1.1: Settings → Backer Badge redeems "your unique backer code from your Kickstarter reward" | phone UI change (owner approval, freeze) |
| F3 | FIX-BEFORE-SUBMIT | 2.5.4: background call audio (A6 / 121) never confirmed | owner test; a failure makes it a STORE-BLOCKER |
| F4 | FIX-BEFORE-SUBMIT | Age-rating questionnaire: 3 new required questions not in the forms | forms (coordinator/server) |
| F5 | FIX-BEFORE-SUBMIT | Review notes and forms still say OpenAI; it has been Anthropic since 2.2.19g | forms |
| F6 | FIX-BEFORE-SUBMIT | 4.8: Sign in with Apple proof 703 / O-16: no record that it ever ran | owner (10 min) |
| F7 | FIX-BEFORE-SUBMIT (decision) | Texas SB 2420 (in force 4 Jun 2026), Utah, Louisiana: no consent-revocation notification, no Significant Change API | owner + server (legal, proportionate) |

The demo account (O-18) is still needed, as on 10 Nov.

F1 and F2 change the phone UI. Under the freeze they need the owner's approval and one phone release (2.2.19z) **before**
the store build. The store build must then come from that release.

## 1. Apple's current requirements (official pages, read 23 Nov 2026)

| Requirement | Apple's page and date | Rora 2.2.19y | Rating |
|---|---|---|---|
| Minimum Xcode/SDK | Upcoming Requirements, **28 Apr 2026**: "Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26". From **Apr 2027**, the iOS 27 SDK (news, 9 Sep 2026) | Xcode **26.3** (17C529), SDK **iphoneos26.2** (23C57), MinimumOSVersion 15.0 (≥ iOS 13, per the 9 Sep 2026 rule) | OK. AFTER-LAUNCH: the iOS 27 SDK by Apr 2027 |
| Age rating | Upcoming Requirements, **31 Jan 2026**: the new system (4+, 9+, 13+, 16+, 18+). News, **9 Jul 2026**: social media questions, required from Sep 2026. News, **2 Nov 2026**: "Starting November 16, 2026 … Shared Location … Dating and Relationships. You must provide these declarations when submitting an app update" | The forms (§4.1) lack Social Media, Shared Location, and Dating and Relationships | **F4** |
| Declared Age Range | Age ratings reference: Age Assurance "May include: declared age range API". News **24 Feb 2026** (Utah from 6 May, Louisiana from 1 Jul) and **3 Jun 2026** (Texas from 4 Jun: "Significant Change API under PermissionKit … App Store server notification … consent has been withdrawn") | `RoraAgeSignalsPlugin.swift:45` `requestAgeRange(ageGates: 16, 18)` (iOS 26+), entitlement present. No Significant Change API, no App Store Server Notification endpoint (grep of backend and iOS: 0 hits) | Age gate OK. **F7** for the state laws |
| 5.1.2(i) third-party AI | Guidelines 5.1.2(i): "You must clearly disclose where personal data will be shared with third parties, including with third-party AI, and obtain explicit permission before doing so." | The disclosure exists, but only behind "⋯ → About AI setup" (`VerseGenerateFlow.jsx:1316`, `:1326-1350`, names Claude/Anthropic). "Assemble my Verse" (`:1272`) sends the description with no notice and no consent | **F1** |
| 4.8 login services | Guidelines 4.8 (an equivalent private login next to Google/Discord) | Live `GET /rora/main/auth/providers`: google, discord and **apple** all `available: true`. SIWA entitlement `Default` | OK. **F6** for the proof |
| 5.1.1(v) deletion | "If your app supports account creation, you must also offer account deletion within the app." | Settings → Account Lifecycle (`SettingsPage.jsx:94-96`, `SettingsDangerZone.jsx`). Erasure revokes Apple (`accountDeletionService.js:287` → `appleRevocationService.js:37` `appleid.apple.com/auth/revoke`). `/delete-account` 200 | OK |
| 1.2 UGC | Guidelines 1.2, revised **16 Oct 2026** (NCII incl. AI imagery; Code of Conduct on failure to remediate) | Filter, report, block, contact as in forms §6. TAKE IT DOWN path (48 h). No AI image generation in the app | OK |
| 2.5.4 background | "Multitasking apps may only use background services for their intended purposes: VoIP, audio playback…" | `UIBackgroundModes = [audio]`. `RoraCallDevice.swift` holds `playAndRecord`/`voiceChat` for the call and keeps it in the background. Never proven on a device (§3) | **F3** |
| 4.2 minimum functionality | "…elevate it beyond a repackaged website" | Native: call audio routing and haptic ring, communication push with a Notification Service extension, native share, camera, 6 universal-link domains, SIWA, Declared Age Range | Low risk (see A2) |
| Export compliance | (ASC question; Info.plist key) | `ITSAppUsesNonExemptEncryption = false`. No client crypto library and no `crypto.subtle` encrypt/decrypt in the app source. OS TLS and WebKit WebRTC only | OK. It changes only with E2EE |

Also new and checked:
- **Sign in with Apple's new relay domain.** News, 24 Aug 2026: accept `private.icloud.com` "in addition to the
  existing privaterelay.appleid.com domain". The backend's `APPLE_PRIVATE_RELAY_DOMAIN`
  (`oauthContracts.js:66`) names only the old domain. The helper is not called anywhere, so nothing refuses the new
  domain. **AFTER-LAUNCH (A1).**
- 18+ download blocks in Australia, Singapore and Brazil (24 Feb 2026) don't apply at 16+. Singapore is among the 12
  countries.

## 2. Release archive of `release/2.2.19y`

Built on the iMac at main `35235b601` (the tag `2491e30ba` plus the freeze record; the app source is the tag's).
`phone:freeze-check` PASS. `xcodebuild archive -configuration Release`, development-signed, local only:
`~/Projects/rora-2219y-store-assess/build/Rora-2219-release.xcarchive`.

| Check | Archive | vs 10 Nov / forms |
|---|---|---|
| Version / build | **2.2.19 (2219)**; extension 2.2.19 (2219) | new version, as planned |
| Device family | `UIDeviceFamily = [1]` (iPhone only); iPhone orientation portrait | unchanged |
| Usage strings | Camera: "Use your camera when you take a photo to share, join a video call, or turn on your camera in a call." Microphone: "Use your microphone so others can hear you when you join a voice or video call or unmute." Photos: "Select a photo to share in Rora." Photos (add): "Save a photo only when you choose to export it." | accurate; no location, contacts or tracking prompt |
| Entitlements | SIWA `Default`; associated domains `app.`, apex, `www.`, `post.`, `invite.`, `profile.rorasocial.com` (the last 3 new since 2.2.13; all 6 live AASA files 200 with `9W8CN9V8NR.com.rorasocial.app`); `declared-age-range`; communication notifications; keychain groups; `aps-environment = development` | Push: the App Store export must turn this into `production`. Check the exported IPA before upload |
| `UIBackgroundModes` | `[audio]` | unchanged (F3) |
| Encryption | `ITSAppUsesNonExemptEncryption = false` | unchanged |
| Privacy manifest | App: 15 types, all linked, none tracking, `NSPrivacyTracking = false`, no domains; sha256 `2d81a646…` (= the source file) | **identical to forms §3.1**: same 15 types and purposes |
| Required-reason APIs | App declares `FileTimestamp` C617.1. The App binary imports `NSFileCreationDate` and `NSFileModificationDate` (covered). Capacitor and Cordova import none (their manifests are empty). The Notification Service extension imports none | matches. No UserDefaults, disk-space, keyboard or boot-time symbols (`DispatchTime.uptimeNanoseconds` only, not on Apple's list) |
| SDKs linked | Capacitor 8.5.2, Cordova, and plugins app, browser, camera, filesystem, **haptics (new)**, push-notifications, share | haptics adds no data type |

**Corrections to `store-forms-2213.md`:**
- §3: the App Privacy answers stay **exactly as they are**. Version and build become 2.2.19 (2219).
- §3.1 note, §5 review notes and §8: "OpenAI" → **"Anthropic (Claude)"**. That has been the provider since 2.2.19g (Privacy Policy
  r15; `VerseGenerateFlow.jsx:1331-1344`). (F5)
- §4.1 must add (F4):
  - Social Media: **Yes** (feeds with stars, comments and shares);
  - Shared Location: **No** (no location permission or feature);
  - Dating and Relationships: **No**;
  - Age Assurance: **Yes** (Declared Age Range plus birthday).

  Apple will likely calculate 13+ (Social Media is a 13+ descriptor). Use **Override to Higher Age Rating → 16+**, as
  the forms already intend.
- §5: a reviewer opening Settings will see **Backer Badge** next to Account Lifecycle (F2).

## 3. Background audio (A6 / item 121): never confirmed

My records:
- The 2.2.12d call check on the iPhone (relay #2378) recorded video only and said "No audible-audio/permission/background claim".
- Every later iPhone receipt records only `UIBackgroundModes = [audio]` in the installed app.
- No message or report on main has an A6 result.

So it stays an owner step.

**The exact test** (store build or 2.2.19y, two accounts, about 3 min):
1. Start a voice call from the iPhone to another account on the A16 or the web. Confirm you hear each other.
2. Swipe up to Home on the iPhone and keep talking for 30 s. Both sides must keep hearing each other: the iPhone's
   microphone **and** its speaker.
3. Lock the iPhone with the side button and talk for another 30 s, both directions again.
4. Unlock and return to Rora: the call is still connected, the mute button works, and hanging up ends it on both sides.

**Pass:** keep the background mode and the review-notes sentence. **Fail** (the usual failure is WebKit pausing the
microphone in the background): remove `audio` from `UIBackgroundModes` and drop the sentence before the store build.
That is a native change, so it needs a phone release. Otherwise it is a 2.5.4 rejection: **STORE-BLOCKER**.

## 4. Simulator review path: skipped

The iMac holds no sign-in for account 30. The only Rora Simulator is `Rora-R21-Signin` (iPhone 16, iOS 26.3), with an
older Rora build 1.0.0 (1) from 31 Oct and an unknown session. Using it would mean installing a new build over it and
reading its data, and creating nothing was a condition. Not done.

The camera and microphone prompt texts are verified from the archive (§2).

## 5. Other findings

| # | Rating | Finding | Evidence |
|---|---|---|---|
| A1 | AFTER-LAUNCH | Add `private.icloud.com` to the Apple relay constant (used only for copy) | `oauthContracts.js:66-78` |
| A2 | AFTER-LAUNCH | The call notice "Audio is blocked by your browser." / "Enable audio" can show in the native app. It was seen at call setup on the iPhone in 2.2.12d. Words like "browser" suggest a web wrapper (4.2) | `VcRoomOverlay.jsx:85` |
| A3 | AFTER-LAUNCH (with F2) | Backer Privileges → "Hide ads … Ad surfaces render normally", but Rora has no ad surfaces (grep: 0). Backers only. Contradicts "no ads" | `SettingsPage.jsx:1095-1115` |
| A4 | AFTER-LAUNCH | From Apr 2027: the iOS 27 SDK, and iPhone Duo screenshots (news, 5 Oct 2026) | Apple news |
| A5 | AFTER-LAUNCH | Korea: check the per-region rating App Store Connect shows after the questionnaire (KR changes, 12 Aug 2026) | Apple news |

**F1, proposed minimal fix:**
- one line above "Assemble my Verse": "Assemble sends your description to Claude (Anthropic) to plan your Verse. About AI setup";
- then tapping Assemble is the explicit action, or a one-time "Continue" sheet.

**F2, proposed minimal fix:** on the native iOS app, hide the Backer Badge **redeem** row and the "Kickstarter" wording.
Show an existing badge, but no way to redeem a code. 3.1.1: "Apps may not use their own mechanisms to unlock content or
functionality, such as license keys…". 3.1.3(b) allows features bought elsewhere only "provided those items are also
available as in-app purchases within the app".

## 6. Screenshot plan (6.9-inch)

- **Size:** 6.9-inch, 1320 × 2868 portrait. The `iPhone 17 Pro Max` Simulator (iOS 26) is on this iMac. iPhone only, so
  no iPad set. 3 to 6 screenshots (Apple accepts 1 to 10).
- **Build:** a Simulator build of the **exact store commit**. Its `index-*.js` must equal the store archive's entry. The
  device-signed store build itself cannot run in the Simulator.
- **Account:** the demo account (O-18) only, with generated content: its own Verses, posts and a demo-to-demo
  conversation. Never 28 or 30, and no real user's name, picture or content in any frame.
- **Status bar:** clean, with `simctl status_bar override` (9:41, full battery and signal).
- **Content:** appropriate for all audiences (2.3.8): no Aesthetic photos that aren't the demo account's own.
- **Screens, proposed:**
  1. Joined feed;
  2. a Showcase Verse;
  3. the Verse hub;
  4. a demo conversation;
  5. Create Verse, with its description (after F1);
  6. the demo profile.
- **Who does what:** the iMac takes them after the store build is approved; the owner picks.

## Sources

- Apple, Upcoming Requirements: https://developer.apple.com/news/upcoming-requirements/
- App Review Guidelines (1.2, 2.3.6, 2.3.8, 2.3.14, 2.5.4, 2.5.19, 3.1.1, 3.1.3(b), 4.2, 4.8, 5.1.1(v), 5.1.2(i)):
  https://developer.apple.com/app-store/review/guidelines/
- Updated guidelines, 16 Oct 2026: https://developer.apple.com/news/?id=92th7e5i
- Age ratings values and definitions:
  https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/
- Social media questions, 9 Jul 2026: https://developer.apple.com/news/?id=tlur8uvi
- New descriptors, 2 Nov 2026: https://developer.apple.com/news/?id=yxkh08us
- Age requirements in Brazil, Australia, Singapore, Utah and Louisiana, 24 Feb 2026: https://developer.apple.com/news/?id=f5zj08ey
- Texas, 3 Jun 2026: https://developer.apple.com/news/?id=sg176nne
- Sign in with Apple's new domain, 24 Aug 2026: https://developer.apple.com/news/?id=1ptvdtcm

## Evidence (iMac)

`/Users/josh/Projects/rora-2219y-store-assess/`:
- `build/archive.py` and the stage logs (mobile-build, cap-sync, archive: PASS);
- `build/Rora-2219-release.xcarchive`, local, development-signed, never uploaded.
