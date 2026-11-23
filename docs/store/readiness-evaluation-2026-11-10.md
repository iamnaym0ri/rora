# Rora readiness evaluation: beta users, App Store, Google Play (10 Nov 2026)

General, not exhaustive. Basis: release 2.2.13 (R `c1e0562f`), which went live and verified today (#2385, #2393). It covers:
- the owner's tests on both phones ("small defects, stable");
- the server's read-only readiness snapshot (#2393);
- the coordinator's own checks against the release source and the live site.

## Verdict

| Front | Verdict | What decides it |
|---|---|---|
| **Beta users** | **Ready for an invite-only beta** (tens to a few hundred people) | Stable and complete for a young product. Two gaps to close first: nobody is alerted if Rora goes down, and the email plan may cap sign-ups at about 100 a day |
| **App Store** | **Technically ready.** About 1-2 days of owner work before submission | The demo account, one Sign in with Apple proof, the store build, then the forms (already drafted) |
| **Google Play** | **Technically ready. About 3 weeks of calendar time** before production | Google requires 12 testers for 14 days on a new personal account. Start this first: it's the longest wait |

## 1. Beta users

**Strong:**
- **Stability:** 0 server errors (5xx) out of 50,435 API requests in the last 24 h. All 19 workers are healthy; the only one not "ok" is the account-deletion review, which waits on the owner.
- **Core features work on both phones:**
  - the Main feed and Verses (including the Aesthetic masonry feed);
  - DMs, posting with the progress island, and Showcase;
  - voice and video calls: video both ways, the camera flip, and calls that continue in the background;
  - profiles, saves and likes.
- **Safety is unusually complete for this size:**
  - known-CSAM matching (Arachnid);
  - nudity checks (Vision);
  - a text filter;
  - report and block on content, users, Verses and calls;
  - the TAKE IT DOWN request form;
  - automatic NCMEC reporting, live today.
- **Accounts and legal:**
  - Account deletion is in the app and on the web, with 30-day recovery.
  - All legal pages are live: privacy, terms, contact, child safety, community guidelines, takedown and the upcoming documents.
  - The beta can run on the current documents. r10 terms and r11 privacy take effect on 2 Dec.
- **Recovery:** daily encrypted backups (the newest about 24 h old, 289 MB), plus 7 verified off-site copies. Rollback targets exist for every release.

**Gaps that matter for a beta (fix before inviting people):**
1. **No outage alert.** No external monitor watches Rora; today a user or the owner notices first. **Fix (owner, about 5 min, free):** an uptime monitor such as UptimeRobot or Better Stack on `https://api.rorasocial.com/health` and `https://app.rorasocial.com`, alerting your phone.
2. **Email plan unknown.** All sign-up and password-reset email goes through Resend. On the free tier the cap is **100 emails a day / 3,000 a month**, so roughly 100 sign-ups or resets a day. Check the Resend dashboard; upgrade only if the beta could exceed that.
3. **Other plans unknown (owner consoles):** Railway, Vercel, LiveKit. At beta size, LiveKit minutes are the one to watch if people call a lot. The database has 57 of 100 connections free when idle, which is fine for a beta.

**Rough edges a beta user may notice** (the owner accepted these as "small defects"):
- call edge cases (751, 754, 764, 765);
- the iPhone microphone in the background (121: fixed, not yet confirmed);
- uploads timing out on slow connections (717, 722);
- the Android delete entry sitting under the nav bar (404);
- Reader attachment and focus (473, 474, 750);
- www app links (078, 741).

None of them loses data or is a safety problem.

**Set expectations with beta users:**
- Calls ring only while the app is open. This is by design (8 Nov); there's no call push.
- Calls aren't end-to-end encrypted yet; they're encrypted in transit and never recorded. E2EE is planned for after the seal.

## 2. Apple App Store

**Already compliant (checked in the release source and live):**
- iPhone only; built with Xcode 26.3 on the iOS 26 SDK.
- Privacy manifest: 15 data types, no tracking, no tracking domains.
- **Sign in with Apple is live** next to Google and Discord (guideline 4.8). The live provider list shows all three available.
- Apple's age-range check (Declared Age Range) is in the app; minimum age 16.
- The encryption flag is set (no export paperwork). Camera, microphone and photo permission texts are accurate.
- Account deletion is in the app (5.1.1(v)). Report, block and filtering are there for user content (1.2). Support and privacy URLs are live.
- Background audio (`audio`) is declared for calls. It must actually work (2.5.4), which is test A6, item 121.

**Owner work before submitting (in order):**
1. **Confirm A6:** on the iPhone, does a call keep audio when you press Home and lock the phone? If yes, 121 closes. If no, background audio is a rejection risk, and we either fix it (CallKit) or remove the background mode for the first submission.
2. **Reviewer demo account (O-18):** a new, non-personal adult account in a few test Verses, with generated content only. Never accounts 28 or 30.
3. **Sign in with Apple, one end-to-end proof (703 / O-16):**
   - sign up with your Apple ID somewhere other than the test phones;
   - delete that account;
   - check that Apple's token is revoked.

   The register still lists 703 as "Apple missing", but that is out of date: Apple sign-in is live. Only this proof remains.
4. **Store build:** request it; the iMac archives R2.2.13 with distribution signing, validates it and uploads it to App Store Connect.
5. **App Store Connect:**
   - App Privacy, age rating (16+) and the review notes, all from `store-forms.md`;
   - screenshots (the iMac takes them from the store build);
   - the 12 approved countries;
   - then press **Submit**.

**Review risk:** low to moderate.
- **Most likely questions:** background audio (if A6 fails) and minimum functionality (4.2) for an app built on web technology. Rora's native calls, camera, sharing and push make 4.2 unlikely.
- **First review:** usually 1-3 days.

## 3. Google Play

**Already compliant:**
- Target SDK 36 (the current Play requirement).
- The microphone foreground service is declared in the app for background calls.
- Release signing is built in (a store build without a key is refused).
- The Child Safety Standards URL is live.
- No ads, no purchases.

**Owner work:**
1. **Play Console: create the app,** then fill in the forms from `store-forms.md`:
   - Data safety;
   - content rating (IARC);
   - target audience 16+;
   - ads: none;
   - app access: the demo account;
   - the Child Safety Standards URL and contact;
   - the 12 countries.
2. **Foreground service declaration (row 185):** Microphone, "ongoing calls continue when you leave the app", plus a short video of a call continuing with the notification.
3. **Upload key + store build:**
   - you create the upload keystore and keep it safe (Play App Signing holds the real key);
   - android then builds the release-signed AAB from R2.2.13;
   - you upload it.
4. **Closed test:** 12 testers (Google accounts) opted in for **14 consecutive days**.
5. **Then:** apply for production access (Google's review of that application usually takes about a week), then promote the build.

**This is the long pole:** about 14 days of testing, plus about a week for the production application. Starting the closed test this week means Play production around the start of December.

## 4. Suggested order (the sweet spot)

1. **Today, 15 min (owner):**
   - set up the uptime monitor;
   - check the Resend, Railway and LiveKit plans;
   - answer A6 (iPhone background audio).
2. **Next (owner + agents):**
   - create the demo account;
   - run the Sign in with Apple proof;
   - create the upload key.
   - I'll have the server refresh `store-forms.md`: automatic NCMEC reporting, background calls and the microphone declaration changed since 31 Oct.
3. **Store builds from R2.2.13:**
   - the iMac archives and uploads the iOS build;
   - android builds the AAB.
4. **Play:** the console forms, the closed test with 12 testers, then start the 14-day clock.
5. **App Store:** the forms and screenshots, then Submit.
6. **During the 14 days:**
   - small defects as one batch, only if the owner wants;
   - the 2 Dec legal switch-over under its own grant (10 requirements remain; not a store blocker).

## Not blocking a beta or the stores (tracked)

- **Register (all three, 10 Nov):** P0 4, P1 9, P2 24, P3 10 open. The P0s:
  - 703 (stale; Apple sign-in is live);
  - 410 (the Play closed test itself);
  - 041 (the 2 Dec legal requirements);
  - 013 (CSAM handling; needs re-triage now that NCMEC automation is live).
- The 2 Dec legal activation; the batch seal; E2EE calls; PhotoDNA (off: Microsoft's SDK link is blocked, and Arachnid covers known-CSAM).
- The two account deletions waiting for your check in the portal (rows 141 and 163). They clear the only non-ok health item.

**Sources:**
- server #2385 deploy-verified, #2393 release-verified with the READINESS SNAPSHOT;
- android #2390, iOS #2391;
- `rora-frontend/android/variables.gradle` (SDK 36), `android/app/build.gradle` (signing), `AndroidManifest.xml` (permissions, FGS microphone);
- iOS `Info.plist`, `App.entitlements`, `PrivacyInfo.xcprivacy`, `project.pbxproj` (device family 1);
- live `GET /rora/main/auth/providers` (Google, Discord and Apple all available) and the live legal URLs (all 200);
- `sweep/store-launch-checklist.md`; `docs/reports/platform-sweep-2026-10/server/store-forms.md` (31 Oct).
