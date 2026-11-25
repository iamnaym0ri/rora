# Store forms for 2.2.19z.7: Play Console and App Store Connect answers (copy from this file)

**This is the file the owner copies from for the first store submission:** store builds 2.2.19 (2219) from
**`release/2.2.19z.7`**, with the server as of 2.2.19z.6. It keeps its old file name (`store-forms-2219y.md`) because
other documents link to it; every answer below is the 2.2.19z.7 answer.

Server refresh, 25 Nov 2026 (request #2821):
- the store builds' source is now `release/2.2.19z.7` (both the AAB and the iOS archive);
- legal: the 2 Dec switch is **armed** (14 of 14) and switches by itself at 2026-12-02 00:00Z (§10);
- A6 / U7: **PASS** on 2.2.19z.7, so the background-audio sentences stay (§3.3, §5, §9);
- the APNs production key is done; B1 (demo account 30, "Alex") is resolved; the owner enters 30's sign-in in the
  consoles;
- the owner checklist below now lists only what is still the owner's, and where an agent takes over.

Server refresh, 25 Nov 2026 (#2828): `/privacy` now names the AI provider (2.2.19z.8, the "AI-assisted Verse setup"
notice); §8 item 2 is closed and left the OWNER QUESTIONs.

Earlier refreshes: 24 Nov (#2740: the iMac's 10 corrections, `appstore-assets-2219z/forms-check-2219z.md`, and what
2.2.19z.2 settled); 2.2.19y (23 Nov, #2651), which replaced `store-forms-2213.md`. Every answer not named here is
carried word for word. The assessment behind it is `assessment-2219y-2026-11-23.md` (same folder).

**These are proposed answers.** The owner fills the consoles and owns every answer. A fact no agent can read is marked
**UNKNOWN (owner supplies)**. A decision only the owner can make is marked **OWNER QUESTION**.

**Basis:**
- **Phones:** tag **`release/2.2.19z.7` = `8e4a50098`**; `main` `192b4315e` = the tag + the phone freeze record
  (receipt `865fab0b6`). Phone freeze: app `59f3e3c688cdcc3b`, phone entry **`index-CD6VQJ1y.js`**. The store builds
  are version **2.2.19, build 2219**, built from that tag, for **both the AAB and the iOS archive**. The A16 and the
  iPhone run the same entry. Since `release/2.2.19z`, no native shell, privacy manifest, `Info.plist`,
  `AndroidManifest.xml` or locked dependency changed (`git diff 9fb0619a4 8e4a50098` over `ios/`, `android/` and the
  package files is empty).
- **Server:** the API runs `bc89cedac` (2.2.19z.8, = `prod-pin`; the 2.2.19z.6 arming unchanged); the website is
  `dpl_FkKWxQdModWKrawFH26YjSy7EAkE` (2.2.19z.7). Production all-clear 25 Nov: `docs/reports/refine-2821-store-allclear-server-2026-11-25.md` on
  `server/refine`.
- **R** below means `release/2.2.19z.7` = `8e4a50098` (the store builds' source). Native facts checked at an older
  commit (`35235b601`, `e4008d609`) hold in R: the only native change since `35235b601` is 2.2.19z's Android
  tablet-orientation property (no permission or data change), and nothing native changed after `release/2.2.19z`.
- App id on both stores: **`com.rorasocial.app`**. The Play package name can never change after the first upload.
- Privacy texts (live `GET /rora/main/legal/catalog`, 25 Nov):
  - **Served today at `/privacy`:** `privacy:2026-09-05` plus nine notices: backups, Cloudflare's check, account
    deletion, PhotoDNA, picker GIFs (two), release-2, safety checks and, since 2.2.19z.8, **"AI-assisted Verse
    setup"** (r20 p8's own sentences: it names Anthropic, and OpenAI until November 2026; §8 item 2, closed).
  - **Announced for 2 Dec** (readable at `/legal/upcoming`): privacy **r20**, `privacy:2026-11-24.r20:11fe6c6431bf82a6`,
    and terms **r13**, `terms:2026-11-24.r13:83469c3a9122a890`. r20 keeps r18's section ids p1–p20, so the section
    references below (written against r18) point to the same sections in r20; r20 p8 names Anthropic.
  - **The 2 Dec switch is armed** (2.2.19z.6): 14 of 14 requirements, `activationAllowed: true`. At 2026-12-02 00:00Z
    the server selects r20 + r13 by itself (§10). Until then the served text above is what a reviewer reads.

## Owner checklist (fill the consoles in this order)

Each line is a console field and the section of this file that answers it. **Everything here is still yours,
except the lines marked → agent**, where you hand over and an agent does the step (the list at the end of this
checklist). What is still unknown to agents appears once, as **U1–U9**. Fields this file doesn't cover are named, with
the console's default.

### A. Google Play Console (Play first)

1. **Create app:** app name **Rora**; default language English (United States); App; Free; tick the developer
   program policy and US export declarations.
2. **App content → Privacy policy:** `https://rorasocial.com/privacy` (§1).
3. **App access:** "All or some functionality is restricted". Add the demo account **30** and **type its sign-in
   yourself** (user name and password, **U3**), with the §5 instructions (§2.3, §5).
4. **Ads:** No ads (§2.3).
5. **Content rating (IARC questionnaire):** §4.2.
6. **Target audience and content:** 16–17 and 18+; "Appeals to children": No (§2.3).
7. **News apps:** No (§2.3).
8. **Data safety:** the overview in §2.1, then every data type in §2.2. The delete-account URL is
   `https://rorasocial.com/delete-account` (§1).
9. **Government apps:** No. **Financial features:** none. **Health:** No (§2.3).
10. **Advertising ID:** No. Android confirms it from the AAB's merged manifest (§2.3).
11. **Photo and video permissions:** Not applicable (§2.3).
12. **Foreground service permissions:** microphone. The declaration text is in §2.4; the video is **U9**.
13. **Full-screen intent / exact alarms:** not used (§2.3).
14. **Child Safety Standards:** §2.3 (published standards, in-app reporting, CSAM, compliance). Point of contact:
    **U1**.
15. **Store settings:** category Social; contact email `rora-contact@rorasocial.com`; website
    `https://rorasocial.com`; phone optional (§1, §2.3).
16. **Main store listing:**
    - name Rora; short description and full description (§9);
    - icon `play-assets-2219z/play-icon-512.png` and feature graphic `play-assets-2219z/play-feature-1024x500.png`;
    - at least 2 phone screenshots of account 30 (`play-assets-2219z/README.md`). They need 30 signed in on the A16;
      agents never switch accounts on the phones, so that sign-in is yours.
17. **Countries / regions:** exactly the 12 (§2.3).
18. **Production release:** turn on Play App Signing (§2.3, §7), then upload the AAB 2.2.19 (2219).
    **→ agent:** android builds the AAB from `release/2.2.19z.7` and signs it with the upload key (on the laptop);
    you upload the file it hands over. Release notes, proposed: "First release of Rora."
19. **Setup → App signing:** copy the **app signing key certificate SHA-256** and pass it to the coordinator.
    **→ agent:** the server adds it to `https://rorasocial.com/.well-known/assetlinks.json` (a website deploy), so
    Rora's links open the Play-installed app. Today's file has 3 fingerprints for `com.rorasocial.app`, none from
    Play's signing key yet.

### B. App Store Connect

1. **New app:**
   - platform iOS; name **Rora** (if it's taken, "Rora Social", §7);
   - primary language English (U.S.); bundle ID `com.rorasocial.app`;
   - SKU: **U4**.
2. **App Information:**
   - subtitle (§9);
   - category **Social Networking** (proposed);
   - Content Rights (§3.2, OWNER QUESTION);
   - Age Rating (§4.1, including the three new questions and the override to **16+**);
   - license agreement: Apple's standard (not covered here).
3. **Pricing and Availability:**
   - Free;
   - the same 12 countries (§2.3);
   - **untick Apple silicon Mac and Apple Vision Pro** (§7).
4. **App Privacy:** privacy policy URL (§1); data collection: the 15 types in §3.1; tracking: No.
5. **Version 2.2.19 page:**
   - 6.9-inch screenshots of account 30 (`appstore-assets-2219z/README.md`). They need 30 signed in on the
     Simulator; that sign-in is yours;
   - promotional text, description and keywords (§9);
   - support URL `https://rorasocial.com/contact`; marketing URL `https://rorasocial.com`;
   - copyright: **U5**;
   - build: the 2.2.19 (2219) archive. **→ agent:** the iMac archives `release/2.2.19z.7` and uploads it to App
     Store Connect; you pick the build here once it has processed. Export compliance is exempt (§3.1; `Info.plist`
     answers it).
6. **App Review Information:**
   - sign-in required: demo account 30; **type its sign-in yourself (U3)**;
   - contact name, phone and email: **U6**;
   - notes: the §5 draft;
   - attachment: the §2.4 recording if you take that option (§5, OWNER QUESTION).
7. **Version release:** your choice (manual release lets you pick the day).
8. **Before "Submit for Review":** the Sign in with Apple proof (§3.1, **U8**). **→ agent:** agents run it (sign up
   with Apple, delete the account, the server confirms the token was revoked) and report PASS or FAIL; keep or drop
   the Sign in with Apple sentence in §5 on that result.

### Where an agent takes over

| Step | You | Agent |
|---|---|---|
| Play upload key → the AAB (A.18) | turn on Play App Signing; upload the file | android builds `release/2.2.19z.7` and signs it with the upload key |
| Play app-signing SHA-256 → assetlinks (A.19) | copy the SHA-256 from Setup → App signing to the coordinator | server adds it to `assetlinks.json` and deploys the website |
| App Store "upload" → the build (B.5) | create the app record (B.1); pick the build | the iMac archives `release/2.2.19z.7` and uploads it |
| Sign in with Apple proof (B.8, U8) | wait for PASS before Submit for Review | agents run the 703 proof and report |

### UNKNOWN (owner supplies): each once

| # | What | Where it goes |
|---|---|---|
| U1 | Play child-safety point of contact (a named person and email; suggested: the operator, `rora-contact@rorasocial.com`) | Play: Child Safety Standards (§2.3) |
| U2 | Play developer account (personal), identity verified | Play account (§7) |
| U3 | Account 30's sign-in: **you type it in both consoles**; agents never see it | Play App access; App Review sign-in; the 30 screenshots on the A16 and the Simulator |
| U4 | App Store SKU (any unique text, e.g. `rora-ios`) | App Store: New app |
| U5 | Copyright line (e.g. "2026 " followed by the operator's name) | App Store: version page |
| U6 | App Review contact: first and last name, phone, email | App Store: App Review Information |
| U9 | The foreground-service video (two test accounts, 30–60 s) | Play: Foreground service (§2.4); optional App Review attachment |

**Closed or with an agent:**
- **U7 (A6): PASS on 2.2.19z.7** (owner, 25 Nov: a call on the iPhone, then Home, then lock; the other side stayed
  audible throughout). The background-audio sentences stay (§3.3, §5, §9).
- **U8 (the 703 proof):** with the agents (table above).
- **B1 (demo account 30, "Alex"): resolved** (§5). Its sign-in is U3.

**OWNER QUESTIONs, each once:**
- Pexels credit and rights (§3.2);
- a second reviewer account for calls, or the recording (§5);
- "unrestricted web access" on the store build (§4.1, §4.2).

**Outside the consoles: nothing left for you.** The APNs production key is in (the old key revoked), and the 2 Dec
switch is armed (14 of 14).

## What changed in 2.2.19z.3 to 2.2.19z.8 (since the 24 Nov refresh)

No form answer changes. In order:
1. **The phones** (in R): Back no longer loops between Forgot password and Log in (2.2.19z.3); one Back leaves a legal
   page opened from Settings (2.2.19z.5); the bundled legal catalog carries r20 and r13 (2.2.19z.5); **iPhone calls
   keep their audio in the background** (2.2.19z.7, A6 PASS, §3.3).
2. **Legal:** privacy r20 and terms r13 replace r18 and r11 as the 2 Dec texts, with no notice to users (2.2.19z.3 and
   2.2.19z.5); **the switch is armed**, 14 of 14 (2.2.19z.6, §10).
3. **Server:** an automatic check verifies each completed erasure and the copies held elsewhere (2.2.19z.4 and
   2.2.19z.5); the admin portal's sidebar lists Takedown requests and Held text (2.2.19z.6).
4. **Pushes:** the APNs production key is in (verified 24 Nov) and the old key is revoked, so TestFlight and App Store
   installs can get pushes.
5. **`/privacy` names the AI provider now** (2.2.19z.8, owner 25 Nov): the interim notice "AI-assisted Verse setup",
   r20 p8's own sentences, on the policy in force only. Served by the API, so no build changed; it retires itself at
   the 2 Dec switch (§8 item 2, closed).

## What changed in 2.2.19z, 2.2.19z.1 and 2.2.19z.2 (since the 2.2.19y refresh)

1. **A one-time AI consent sheet before the first Assemble, per account** ("Your Verse is built with AI"). It names
   Anthropic, says only the description is shared and Anthropic doesn't train on it, and links About AI setup. "Not
   now" sends nothing. The answer is kept on the server, per account, on any device. Apple 5.1.2(i) is closed (§5,
   §8 item 1).
2. **Phones only** (owner #2671): iPhone only, with Mac and Vision Pro availability unticked (§7).
3. **18+ in Mississippi, Tennessee, Texas, Utah and Louisiana.** The Texas parent tools stay only for Texas accounts
   aged 16–17 that existed before 23 Nov (§4.1).
4. **The backer badge and code are gone.** "No ads and no purchases" holds (§5, §9).
5. **The demo account 30 cleanup is done** (24 Nov, §5).
6. **Pushes:** allowing notifications on the phone turns Rora's push switch on once, at device registration, and
   notifies nobody. The APNs host is learned per install. (The APNs key was sandbox-only then; the production key is
   in since 24 Nov.)
7. **Legal (2.2.19z.2):** 7 of 14 requirements then (14 of 14 and armed since 2.2.19z.6); no notices to dormant
   users; what returning users see after 2 Dec (§10).

## What changed since 2.2.13

1. **AI-assisted Verse setup moved from OpenAI to Anthropic** (release 2.2.19g, 16 Nov).
   - The description and the setup drafts go to **Anthropic** (Claude). No form answer needs a model name, and the model can change with routing.
     Anthropic doesn't train on them and deletes them within 30 days, unless its usage rules or the law require
     longer (r18 p8).
   - OpenAI received them until 16 Nov 2026 (last call 20:42Z) and receives nothing now. The code admits only
     Anthropic for this workload (`legalInputBoundary.mjs`).
   - The Verse's name, account details, private messages and uploaded images are still not sent. Image inputs and the
     optional AI workloads (aesthetic naming, incident analysis) stay paused.
   - "About AI setup" in Create Verse names Anthropic. **2.2.19z adds the one-time consent sheet** before the first
     Assemble (§5, "Creating a Verse"; Apple 5.1.2(i) closed, §8 item 1).
   - Data safety stays "not shared": Anthropic is a service provider. No data type changes.
2. **On-device history** (r18 p9): the phones keep, per account and until sign-out, a copy of the newest 50 messages
   of the 30 most recent conversations and of pictures and videos already opened, so they show fast and offline.
   **This is not "collected"** in either store's sense: the copy never leaves the device, and the messages and media
   themselves are already declared as collected on the server. No form answer changes; say so if asked.
3. **Presence and Redis.**
   - The "online" beat is held in Redis; Postgres keeps presence and last-seen (written at most once per 10 minutes
     per account). Sessions are cached in Redis too. Redis is hosted by Railway, the API's existing host: **no new
     recipient**.
   - Presence and last-seen are app activity (r18 p3), already declared (Play: App interactions; Apple: Product
     Interaction). No change.
4. **Third parties.** Anthropic is the **only new external recipient of user data** since 2.2.13 (backend code diff
   `c1e0562f..35235b601`, external hosts). Two related additions don't change a data type:
   - **Google People API**: with Google sign-in, Rora can read the account's birthday to skip the birthday selector
     (`user.birthday.read`, owner switch `RORA_GOOGLE_BIRTHDAY_ENABLED`). Date of birth is already declared; the source
     can now be Google, with the person's consent on Google's screen.
   - **Discord avatar import** (user-directed, from the app): only the avatar hash is kept; the image is fetched,
     scanned and stored by Rora. Already covered by "Discord import, optional and user-directed".
   - `@capacitor/haptics` (no data) and Rora's own short-link hosts (`post.`, `invite.`, `profile.rorasocial.com`)
     are not third parties.
5. **Account switching** (2.2.19k): up to 5 accounts per device. A device cookie (up to 400 days) remembers which were
   signed in (r18 p9); the server binds them to the push device. Device ID is already declared. No change.
6. **Review notes:** the AI sentence now names Anthropic. Calls still ring **only while Rora is open** (no VoIP push,
   no PushKit, no full-screen intent; checked in `Info.plist` and `AndroidManifest.xml` at `35235b601`). The Sign in
   with Apple sentence still waits for the 703 / O-16 proof, which hasn't run (§5).
7. **Short links open the app** (Android app links and iOS universal links on `post.`, `invite.` and
   `profile.rorasocial.com`). All three hosts serve both association files (live, 23 Nov). Nothing for the forms.
8. **Build:** 2.2.19 (2219). minSdk 24, targetSdk 36 and the iOS privacy manifest (15 types) are unchanged since
   2.2.13.
9. **URLs** live-checked 23 Nov 19:2xZ: §1.

## 1. Public URLs

All are served by the web app on `rorasocial.com` (also `app.` and `www.`). Every route below exists at `35235b601` (`rora-frontend/src/main.jsx`) and **answered 200 on 23 Nov 2026 (19:2xZ)**, on the live entry `index-Cqvfbln5.js`; `app.` and `www.` serve `/privacy` too.

| Use | URL |
|---|---|
| Privacy policy (both stores) | `https://rorasocial.com/privacy` |
| Terms | `https://rorasocial.com/terms` |
| Updated documents (in force from 2 Dec, armed: privacy r20, terms r13) | `https://rorasocial.com/legal/upcoming` (earlier versions: `/legal/history`) |
| Account deletion, web (Play's "delete account URL") | `https://rorasocial.com/delete-account` (in the app: Settings → Account Lifecycle → Delete account) |
| Child safety standards | `https://rorasocial.com/child-safety` (names the operator, prohibitions, reporting, automatic NCMEC reporting, contact) |
| Community guidelines | `https://rorasocial.com/community-guidelines` |
| TAKE IT DOWN request | `https://rorasocial.com/takedown-request` |
| Contact / support | `https://rorasocial.com/contact` and `rora-contact@rorasocial.com` |
| Marketing / website | `https://rorasocial.com` |

## 2. Google Play

### 2.1 Data safety: overview

| Question | Answer | Basis |
|---|---|---|
| Collects or shares required user data? | **Yes** (collects) | §2.2 |
| All collected data encrypted in transit? | **Yes** | HTTPS behind Cloudflare; LiveKit calls are encrypted in transit; FCM over TLS; cleartext off |
| Users can request deletion? | **Yes** | In-app Settings → Delete account, plus `/delete-account`. Erasure runs automatically after the 30-day recovery period (r18 p10) |
| Independent security review | **No** | |
| Data shared with third parties | **No** | Every recipient is a named service provider (r18 p8) or a legal disclosure (NCMEC, r18 p16). Spotify and Discord import are optional and user-directed |

### 2.2 Data types

Keys: R = required, O = optional, E = ephemeral (processed in memory only). Purposes: AF = app functionality, AM = account management, SP = fraud prevention, security and compliance, PE = personalization, DC = developer communications.

| Category / type | Collected | Purposes | Basis (r18) |
|---|---|---|---|
| Location / Approximate | **Yes, E** | SP | Cloudflare's country and US-state headers apply the sign-up and age rules. Not stored at sign-up or sign-in (p3, p19) |
| Location / Precise | No | | No location permission; "we never collect precise location" (p3) |
| Personal info / Name | Yes: R (username), O (display name) | AF, AM | p2 |
| Personal info / Email address | Yes, R | AM, SP, DC | p2, p14 |
| Personal info / User IDs | Yes, R | AF, AM, SP | p4 |
| Personal info / Phone number | Yes, O | SP | Only the optional contact phone on the TAKE IT DOWN form (p2, p20) |
| Personal info / Other info | Yes, R (date of birth, typed or, with Google sign-in, read from Google with consent; the store age signal) | AM, SP | p2, p13 |
| Personal info / Race, beliefs, orientation, address | No | | |
| Financial info | No | | No purchases (p2, p8) |
| Health and fitness | No | | |
| Messages / Emails, SMS | No | | |
| Messages / Other in-app messages | Yes, O | AF, SP | DMs, groups and channels. Stored encrypted, but **readable by Rora** for reports, held text and child-safety preservation (p17). **Live since 2.2.19z.9 (25 Nov):** DM text is not checked at all, so no DM is ever held; Rora reads a DM only for a report or a child-safety preservation. The answer (Yes, O; AF, SP) does not change |
| Photos and videos | Yes, O | AF, SP | Checked by Arachnid Shield (known CSAM) and Google Cloud Vision (p15). A match is preserved and reported to NCMEC with the file (p16): a legal disclosure. **Live since 2.2.19z.9 (25 Nov):** Arachnid Shield still checks every upload, DMs included; Vision checks public uploads (nudity and violence) and, for nudity only, DMs with a 16-17 (or unknown-age) account; not DMs between adults; no violence screening in any DM. The answer does not change |
| Audio / Voice or sound recordings | Yes, O, **E** | AF | Calls relayed live by LiveKit, not recorded (p17) |
| Audio / Music, other audio files | Yes, O | AF, SP | Audio uploads where accepted; cover art checked (p15) |
| Files and docs | Yes, O | AF, SP | PDF, text, Markdown, CSV, JSON; PDF images and pages checked (p15) |
| Calendar | No | | |
| Contacts | Yes, O | AF | Rora's social graph (friends, follows, memberships, blocks), not the address book |
| App activity / App interactions | Yes, O | AF, PE | Impressions, clicks, joins, likes, saves, time spent; presence and last-seen; learning off in minor mode (p3, p7) |
| App activity / In-app search history | Yes, O | AF, PE | p3 |
| App activity / Other user-generated content | Yes, O | AF, SP | Posts, comments, bios, Verse text, reports, takedown requests. The **Verse setup description goes to Anthropic (Claude)** as a service provider (p8); until 16 Nov it went to OpenAI. Text is screened before delivery (p15). **Live since 2.2.19z.9 (25 Nov):** only public text is screened (the extreme list: slurs, hate speech, threats, self-harm incitement, child-exploitation solicitation; plus insults aimed at someone, graphic sexual language and texts made mostly of swear words), including public names and Verse identity text (no swear-density rule for a name); invite-only Verses are not screened. The answer does not change |
| App activity / Other actions | Yes, O | AF, PE, SP | Reactions, saves, follows, memberships, reports, blocks |
| App activity / Installed apps | No | | |
| Web browsing | No | | |
| App info / Crash logs | No | | The apps have no crash SDK; Sentry gets **server** errors only (p3) |
| App info / Diagnostics | Yes, O | AF | Optional bug reports: route, viewport, platform, language, time zone, offline state |
| Device or other IDs | Yes: R (Firebase installation), O (push token) | AF, SP | Push token and time zone (p3). Play install IDs, used only to match withdrawn parental approvals (p10, p13) |

**On-device copies, answered honestly:** the apps keep recent conversations and opened pictures and videos on the device, per account, until sign-out (r18 p9). That copy is not "collected" (it never leaves the device); the server-side messages and media it mirrors are declared above. No answer changes.

**IP addresses, answered honestly:**
- Rora keeps three kinds of IP:
  - a shortened IP on each session (p3);
  - the sign-up IP as a rate-limit key for 15–60 minutes;
  - on a known-CSAM match only, the full upload IP, sealed and sent to NCMEC (p16).
- Neither Play nor Apple has an IP data type, and Rora never derives location from the IP. Location comes from Cloudflare's country header, already declared above as ephemeral.
- **So nothing changes in either form.** If a reviewer asks, point to r18 p3 and p16.

**Retention notes** (r18 p10):
- erasure within 30 days after the 30-day recovery deadline;
- child-safety holds at least one year;
- expired push registrations deleted after 90 days;
- call records (no audio or video) 90 days;
- encrypted recovery copies about 7 days (`backups-interim`).

### 2.3 Other Play declarations

| Declaration | Answer | Basis |
|---|---|---|
| App category | Social | |
| Target audience | **16–17 and 18+** (not under 16). "Appeals to children": **No** | Minimum age 16 (18 in MS, TN, TX, UT and LA). Teens get minor mode. Families policy doesn't apply |
| Ads | **No ads** | p8 |
| Advertising ID | **No** | No ads or analytics SDK. **Android confirms in the store build** that the merged manifest has no `com.google.android.gms.permission.AD_ID`; if it does, answer for that SDK instead |
| App access | "All or some functionality is restricted": the demo account (O-18) plus the §5 instructions | |
| Content rating | §4.2 | |
| Government, financial features, health, news | No / none / no / no | |
| Photo and video permissions | **Not applicable.** R's manifest has no `READ_MEDIA_*`; photos are picked with the system picker | `AndroidManifest.xml` at R |
| Foreground service | **Yes: microphone**, §2.4 | |
| Full-screen intent, exact alarms | Not used | |
| UGC | Terms prohibit objectionable content. In-app report and block. Text filter (refuse or hold). Known-CSAM matching, then nudity and violence screening | §6 |
| Child Safety Standards | See below | |
| Data deletion | In-app + `/delete-account` | |
| Countries | Exactly the 12: US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH | p19 |

**Child Safety Standards declaration:**
- **Published standards:** `https://rorasocial.com/child-safety`.
- **In-app feedback and reporting:** report on posts, comments, messages, users, Verses and from inside a call, with child-safety reasons including "A child is being groomed or exploited". Also Settings → Support → Send feedback.
- **Addressing CSAM:**
  - Arachnid Shield checks every image and video before it is stored.
  - A match is refused, the account suspended, and the evidence sealed under a hold of at least one year.
  - **The match is reported to NCMEC automatically through the CyberTipline reporting service.**
  - Cloudflare's CSAM Scanning Tool also checks public cached images.
- **Compliance with child safety laws:** reporting under 18 U.S.C. § 2258A. Rora is registered with NCMEC as an electronic service provider.
- **Child safety point of contact:** UNKNOWN (owner supplies). The Console asks for a named person and email; it isn't published. Suggested: the operator, with `rora-contact@rorasocial.com`.

**Play listing technical facts:**
- package `com.rorasocial.app`;
- minSdk 24, targetSdk 36;
- version 2.2.19 (2219);
- Play App Signing, with the upload key on the laptop.

### 2.4 Foreground service declaration (microphone)

**In R:** `CallService` with `foregroundServiceType="microphone"`, plus `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_MICROPHONE`.
- It starts only for an ongoing call.
- It shows the notification **"Rora call — Tap to return to the call"** on the "Ongoing calls" channel.
- It stops when the call ends or the app is swiped away (`onTaskRemoved`).

**Declaration text** (the Console's "describe the feature"):

> Rora has voice and video calls. When the user leaves the app during an ongoing call they started or answered, a microphone foreground service keeps the call's audio running, so the other participants can still hear them. A persistent "Rora call — Tap to return to the call" notification is shown for as long as the service runs. The service stops when the call ends or the app is removed from recents. It never starts without an active call.

- **User impact if deferred or interrupted:** the call would drop, or the other people would stop hearing the user, as soon as the user switches apps.
- **Video** (an unlisted link is fine), about 30–60 s:
  1. Start a call between two test accounts.
  2. Press Home or open another app.
  3. Show the "Rora call" notification and that the other phone still hears you.
  4. Tap the notification to return.
  5. End the call, and show that the notification is gone.

  Use only test accounts and generated content. The same recording can also answer Apple's 2.5.4 if asked.

## 3. App Store

### 3.1 App Privacy ("nutrition labels")

Apple's rules:
- "Collected" means stored beyond real-time serving. So the country header and live call audio are **not collected**.
- **Tracking: No.** `NSPrivacyTracking = false`, no tracking domains, no ads.

`PrivacyInfo.xcprivacy` at `35235b601`, and still at `e4008d609` (2.2.19z) and at R `8e4a50098` (sha256 `2d81a646…`; unchanged since
2.2.13), declares **exactly 15 types**. Every one is **linked to the user** and **not used for tracking**. The labels must match:

| ASC category / type | Purposes | Manifest key |
|---|---|---|
| Contact Info / Name | App Functionality | `Name` |
| Contact Info / Email Address | App Functionality | `EmailAddress` |
| Contact Info / Phone Number (optional TAKE IT DOWN contact) | App Functionality | `PhoneNumber` |
| User Content / Emails or Text Messages | App Functionality | `EmailsOrTextMessages` |
| User Content / Photos or Videos | App Functionality | `PhotosorVideos` |
| User Content / Audio Data | App Functionality | `AudioData` |
| User Content / Customer Support | App Functionality | `CustomerSupport` |
| User Content / Other User Content | App Functionality | `OtherUserContent` |
| Contacts (social graph) | App Functionality | `Contacts` |
| Search History | App Functionality, Product Personalization | `SearchHistory` |
| Identifiers / User ID | App Functionality | `UserID` |
| Identifiers / Device ID (push registration) | App Functionality | `DeviceID` |
| Usage Data / Product Interaction | App Functionality, Analytics, Product Personalization | `ProductInteraction` |
| Diagnostics / Other Diagnostic Data (optional bug reports) | App Functionality | `OtherDiagnosticData` |
| Other Data (date of birth; store age range and consent status) | App Functionality | `OtherDataTypes` |

**Answer No** for:
- Location (precise or coarse);
- Health, Fitness, Financial, Purchases, Sensitive Info;
- Browsing History, Crash Data, Performance Data, Advertising Data.

NCMEC reporting and the Anthropic Verse setup add no new type: the data involved (photos, user ID, name, user content) is already declared. On-device copies (r18 p9) are not collected.

**Export compliance:** "Uses only exempt encryption" (`ITSAppUsesNonExemptEncryption = false`: platform TLS and WebRTC transport, no custom cryptography). This changes only when the app ships its own end-to-end encryption.

**Sign in with Apple (4.8):** live in R, together with Google, Discord and email. Erasure revokes the Apple authorization before the identity row is deleted, and a failed revocation blocks the purge (`accountDeletionService.js:287-288`; r18 p10; terms r11 t16). **The end-to-end proof (703 / O-16: sign up with Apple, delete the account, check the token is revoked) has still not been run (assessment F4): agents run it before you submit (owner checklist B.8).**

### 3.2 Content Rights (third-party content)

**Proposed:** "Yes, it contains, shows or accesses third-party content, and I have the necessary rights."

**What is third-party content:**
- **Aesthetic's starter images ("Curated by Rora").** They come from the **Pexels API** (`licensedAssetFetcher.js`, source platform `pexels` only). They are posted by the official @rora account. Each carries its credit (photographer, Pexels page and license) in the post's … → Info.
- **GIFs** from the GIPHY picker, under GIPHY's API terms.
- **User content**, under the Terms' license.

**OWNER QUESTION:**
- Confirm every curated post in production came through the Pexels importer. The code ingests only Pexels; the database wasn't read.
- The Pexels API guidelines ask for a visible link to Pexels and photographer credit. Rora's credit sits in the Info item. Is that enough for you, or should the credit be more visible? That would be a UI change, so it falls under the freeze.

### 3.3 Background audio (2.5.4)

`UIBackgroundModes = [audio]` is in the build for calls (no VoIP push, no PushKit; `voip` isn't needed).
- **A6 PASS on 2.2.19z.7** (owner, 25 Nov): a call on the iPhone, then Home, then lock; the other side stayed audible
  throughout. 2.2.19z.7 holds the page's audio session as play-and-record while a call is active (iOS only), so WebKit
  keeps the call audio running in the background; hang-up returns it to automatic. On 2.2.19z.5 the far side went
  silent in the background.
- **Keep the background mode**, and say so in the review notes (§5). Background audio is used only for live calls.

## 4. Age ratings

### 4.1 Apple (the age-rating questionnaire)

| Question family | Answer |
|---|---|
| User-generated content | **Yes** |
| Messaging and chat | **Yes**: direct, group and channel messages; voice and video calls |
| Advertising | **No** |
| Unrestricted web access | **Proposed: No.** External links open in the system browser sheet (`@capacitor/browser`: SFSafariViewController / Custom Tabs), where the user can't type an address. Owner confirms on the store build |
| Parental controls | **Yes, Texas only:** a linked parent's tools (p18), for Texas accounts aged 16–17 that existed before 23 Nov. New Texas sign-ups are 18+. Claim nothing more |
| Age assurance | **Yes, limited:** a self-declared birthday plus Apple's Declared Age Range; the lower age wins. Not identity verification (p13) |
| Mature themes, profanity, horror, alcohol/tobacco/drugs, medical, gambling, contests, violence | Rora's own content has none. In UGC: ordinary swearing isn't filtered, so profanity is **infrequent/mild**. Slurs and threats are refused. Images clearly violent are refused |
| Sexual content or nudity | **None permitted.** Clearly explicit images are refused at upload |
| Social Media | **Yes**: feeds with stars, comments and shares |
| Shared Location | **No**: no location permission or feature |
| Dating and Relationships | **No** |
| Resulting rating | Apple will likely calculate **13+** (Social Media). Choose **Override to Higher Age Rating → 16+** (the product's minimum age; 18 in MS, TN, TX, UT and LA is enforced in the product) |
| Made for Kids | **No** |

### 4.2 Google Play (IARC)

| Question | Answer |
|---|---|
| Category | Social / communication (not a game) |
| Violence, fear, sexuality, gambling, controlled substances (the app's own content) | **No** |
| Crude humour / language | UGC may contain mild swearing; slurs and threats are refused |
| Users can interact or communicate | **Yes** |
| Users can share content | **Yes** |
| Shares the user's physical location | **No** |
| Digital purchases | **No** |
| Unrestricted internet access | **No**, same basis as Apple; owner confirms |
| Expected result | Set by IARC; target audience 16–17 and 18+ |

## 5. Review notes and the reviewer account

**The demo account (O-18): account 30** (owner, 23 Nov, #2668). **B1 is resolved:** its cleanup was **done 24 Nov**
(server #2731):
- display name Alex, generated picture and banner;
- 2 Aesthetic posts with generated pictures, and 1 Verse (Aesthetic);
- Messages: 1 muted group; 0 unread notifications.

The Tech and Car joins were refused (both are invite-only, and the owner's choice is pending), so the notes don't
promise those Verses. Report: `docs/reports/refine-2219z1-demo30-cleanup-server-2026-11-24.md` on `main`.
- an adult account (18–24 band), no second factor; after the cleanup it shows only generated content;
- **you type its sign-in yourself** in each Console (Play: App access; App Store: App Review Information); it goes
  nowhere else, and agents never see it;
- never account 28; while a store review runs, no agent uses 30 for tests.

**OWNER QUESTION: a second reviewer account for calls.** A reviewer can't test a call alone.
- **Option 1:** name a second demo account in the notes, as the call partner (the owner answers on request).
- **Option 2:** attach the §2.4 recording and say calls need two accounts.

The recording is the lighter path.

**Draft text for both stores.** Finalize after the 703 proof (A6 passed on 2.2.19z.7).

> Rora is a 16+ community social app. Sign-up asks for a birthday, checked with the app store's age signal; accounts aged 16–17 are in a protected minor mode. Sign-in options: email, Google, Discord and Sign in with Apple.
>
> **Availability:** new accounts can be created only from 12 countries (US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH); in Mississippi, Tennessee, Texas, Utah and Louisiana only from age 18. **Please use the demo account provided:** existing accounts can sign in from any country.
>
> **User-generated content safety:** open a Verse from the Verses tab, then a post. Use "…" → Report (posts, comments, messages, users, Verses, and from inside a call). Block is in a profile's menu. Text with slurs or threats is refused ("This message can't be sent"); borderline text is held for review. Every uploaded image and video is checked against known child sexual abuse material (Arachnid Shield) before it is stored; a match is blocked, the account suspended and the match reported to NCMEC automatically. Images are also screened by Google Cloud Vision, and clearly explicit or violent ones are refused.

**Live since 2.2.19z.9 (25 Nov; the owner approved the wording): use this paragraph instead of the one above:**

> **User-generated content safety:** open a Verse from the Verses tab, then a post. Use "…" → Report (posts, comments, messages, users, Verses, and from inside a call). Block is in a profile's menu. In public spaces (public Verses, comments, posts, profiles and names), text with slurs, hate speech, threats or harassment urging self-harm is refused ("This message can't be sent"), as are insults aimed at someone, graphic sexual language and texts made mostly of swear words; everyday swearing is allowed, and repeated or flooding posts are slowed down. Direct messages and invite-only Verses are private spaces: their text is not filtered, and Report and Block work there as everywhere. Every uploaded image and video, including in direct messages, is checked against known child sexual abuse material (Arachnid Shield) before it is stored; a match is blocked, the account suspended and the match reported to NCMEC automatically. Images in public spaces are also screened by Google Cloud Vision, and clearly explicit or violent ones are refused; in a conversation with a 16-17 account, clearly explicit images are refused (no other check in direct messages).
>
> **Creating a Verse** (Verses → create): the description the user writes is sent to Anthropic to plan the Verse. Before the first Assemble on an account, Rora asks once ("Your Verse is built with AI"): it names Anthropic, says only the description is shared and Anthropic doesn't train on it, and links About AI setup. "Not now" sends nothing. The answer is kept per account, on any device. The Verse's name, account details, messages and images are not sent.
>
> **Calls:** voice and video calls between accounts. A call continues if the user switches apps (iPhone: background audio; Android: an ongoing-call notification). Calls ring only while Rora is open. Calls are encrypted in transit and not recorded.
>
> **Account deletion:** Settings → Account Lifecycle → Delete account (a 30-day recovery period, then automatic erasure), or https://rorasocial.com/delete-account.
>
> **Contact:** rora-contact@rorasocial.com and https://rorasocial.com/contact. Child safety: https://rorasocial.com/child-safety.
>
> Direct messages are stored encrypted and can be reviewed by the operator for safety reports. Rora has no ads and no purchases.

Keep the "Sign in with Apple" mention only once 703 passes. **The "background audio" sentence stays:** A6 passed on
2.2.19z.7 (§3.3).

**The 2 Dec switch is armed (2.2.19z.6), so add:** "From 2 December 2026 the updated Terms and Privacy Policy apply; on
the first open after that date the app asks once to agree to them." (§10)

## 6. UGC and child-safety answers (Apple 1.2, Play UGC and Child Safety)

| Requirement | Answer |
|---|---|
| Filtering objectionable material | Text: refuse or hold before delivery on DMs, chat, comments, discussion posts, bios and Verse profiles, in 7 languages (p15). Images and video: known-CSAM matching first, then Vision; VERY_LIKELY adult or violent is refused. PDFs, audio artwork and video covers and frames are included. **Live since 2.2.19z.9 (25 Nov):** public text only (public Verses: posts, comments, chat, Channel Hub, discussions; Main comments, posts and bios; Verse profiles), refused before it is posted when it matches the extreme-only list (slurs, hate speech, threats, self-harm incitement, child-exploitation solicitation; 7 languages; no hold), or (#2836) is an insult aimed at someone (a vulgar word aimed at you / your / an @mention), graphic sexual language, or 3+ swear words making up over half its words; everyday swearing passes; public names and Verse identity text (names, taglines, descriptions, notes) get the same levels, a name without the swear-density rule; plus spam limits (a 4th identical text in 10 min refused; over 20 posts in 30 s slowed down). DMs and invite-only Verses: no text filter (private spaces; Report and Block). Media: known-CSAM matching on everything; Vision (nudity and violence) on public media; Vision nudity only on DMs with a 16-17 or unknown-age account; neither on DMs between adults (no violence screening in any DM) |
| Reporting, with timely responses | In-app reports on content, users, Verses and calls. Child-safety reports go to a restricted queue with conversation preservation. TAKE IT DOWN with a 48-hour clock. The operator checks the queue and inbox daily |
| Blocking abusive users | Block on profiles and DMs; a block always wins, including for calls |
| Published contact | `rora-contact@rorasocial.com`; `/contact` |
| CSAM: report and preserve | A match is refused, the account suspended and the evidence sealed for at least 1 year. **Reported to NCMEC automatically** (account ID, username, upload IP and time, original file name, the matched file). Other confirmed material is reported by the operator (p16; `/child-safety`) |

## 7. Accounts, assets and builds checklist

| Item | Who |
|---|---|
| Play developer account (personal), identity verified | owner, UNKNOWN |
| App Store Connect record `com.rorasocial.app`. App name **"Rora"**; if it's taken, e.g. "Rora Social" (≤30 characters) | owner |
| Store builds 2.2.19 (2219) from `release/2.2.19z.7` = `8e4a50098` | android (AAB, signed with the upload key), iMac (archive and upload) |
| Play app signing key SHA-256 into `assetlinks.json` | owner copies it from the Console; server adds it and deploys the website |
| Play: 512×512 icon (android exports it), 1024×500 feature graphic, at least 2 phone screenshots | android / coordinator / owner |
| Apple: iPhone 6.9-inch screenshots (1320×2868 or 1290×2796). iPhone only, no iPad set | iMac / owner |
| **Phones only** (owner #2671): App Store Connect → Pricing and Availability: untick **Apple silicon Mac** ("iPhone and iPad Apps on Apple Silicon Macs") and **Apple Vision Pro** availability; both are on by default for iPhone apps. iPads can still install it in iPhone compatibility mode, and Apple may review on an iPad (2.4.1). Excluding iPads would need a native device-capability requirement, which is a phone change (`Info.plist`: `UIDeviceFamily` [1], `UIRequiredDeviceCapabilities` [arm64] only) | owner |
| Screenshots show only the demo account (30, after its cleanup) and generated content, never account 28 | everyone |
| FGS video (§2.4) | owner, with two test accounts |
| A6 | done: PASS on 2.2.19z.7 (25 Nov) |
| 703 proof (Sign in with Apple) | agents, before Submit for Review |
| Demo account 30 (B1) | done (24 Nov); its sign-in in the consoles: owner |

## 8. Open items and review risks (none blocks building)

| Item | Note |
|---|---|
| **1. Apple 5.1.2(i)** (third-party AI): **closed in 2.2.19z** | A one-time consent sheet before the first Assemble, per account (§5, "Creating a Verse"): it names Anthropic, and "Not now" sends nothing |
| **2. The policy at `/privacy` names the AI provider: closed in 2.2.19z.8** (assessment F2; owner 25 Nov) | Live 25 Nov 06:47Z: `/privacy` = `privacy:2026-09-05` + 9 served notices, the new one "AI-assisted Verse setup" (`ai-setup-interim`): r20 p8's Anthropic bullet, OpenAI bullet and "AI-assisted Verse setup." paragraph, word for word. It lists only the policy in force, so it retires itself at 2026-12-02 00:00Z, when r20 (p8, the same sentences) takes effect. Seen on rorasocial.com/privacy at phone width and on desktop (section 09 of 20). No acceptance, email or push. Play's form doesn't ask for provider names |
| r18 p15 (like r11) says uploads are shown "only after the checks have passed" | Since 8 Nov, an image Vision couldn't check is published once the known-CSAM check passed. **r20 p15 (from 2 Dec) states exactly that:** if Google gives no answer, the nudity check counts as passed once the known-material check has passed, and the result is recorded as unchecked. Not a store-form answer |
| Pexels credit and rights | §3.2 |
| Second reviewer account vs the call recording | §5 |
| Advertising ID | Android confirms from the AAB's merged manifest |
| "Unrestricted web access" | Owner confirms on the store build |
| Significant-change notices (16-4) | Not needed for the first store version |

## 9. Store listing text (drafts; honest and proportionate)

Character counts were measured.

**Play short description** (78 / 80):
> Verses are community spaces for what you love. Post, message and call friends.

**App Store subtitle** (28 / 30):
> Communities, chats and calls

**App Store promotional text** (144 / 170):
> Find a Verse that fits your taste, post into it, and keep in touch with friends through messages and voice or video calls. No ads, no purchases.

**App Store keywords** (94 / 100; no spaces after commas):
> community,social,verse,aesthetic,moodboard,chat,messaging,video call,voice call,friends,groups

**Full description**, the same for Play (≤4000) and the App Store (≤4000). It is 1,998 characters (measured 24 Nov):

```
Rora is a social app built around Verses: community spaces, each with its own look and tools, for the things people care about.

Verses
• Browse Verses and join the ones that fit you.
• Post images, videos and text into a Verse, and like, save and comment on what others share.
• Aesthetic is a visual Verse with an image feed. Its starter images are curated by Rora from Pexels, with the photographer credited.
• Create your own Verse. Describe what it is for and Rora plans its layout and tools. To do this, Rora asks first, then sends the description you write to an AI tool from Anthropic.

Friends, messages and calls
• Add friends and send direct and group messages, with photos and files.
• Make voice and video calls. A call keeps going if you switch to another app. Calls ring only while Rora is open.

Safety
• Rora is for people aged 16 and over. Accounts aged 16 or 17 are in minor mode: direct messages and calls are limited to people they follow or have added as friends, and recommendations are not personalised.
• Report posts, comments, messages, accounts, Verses and calls, and block anyone.
• Uploads are checked against known child sexual abuse material, and images that are clearly explicit or violent are refused. Messages, comments and profiles are checked for slurs and threats.
• Delete your account at any time in Settings.

Good to know
• No ads and no purchases.
• Rora is small and new. New accounts can be created only from the United States, Canada, Argentina, Chile, Costa Rica, Trinidad and Tobago, Japan, South Korea, Hong Kong, Singapore, New Zealand and Switzerland. In Mississippi, Tennessee, Texas, Utah and Louisiana, Rora is available only to people aged 18 or older.
• Calls are encrypted in transit and never recorded, but they are not end-to-end encrypted. Messages are encrypted in transit and stored encrypted, and Rora's operator can read them when handling a report.

Privacy policy: https://rorasocial.com/privacy
Contact: rora-contact@rorasocial.com
```

A6 passed on 2.2.19z.7 (§3.3), so "A call keeps going if you switch to another app" stays in both stores' copy.

## 10. Legal state and notices: armed (2.2.19z.6; checked 25 Nov 2026)

Sources: `docs/reports/release-2219z6-2026-11-24.md` on `main` (the arming) and
`docs/reports/refine-2821-store-allclear-server-2026-11-25.md` on `server/refine` (the 25 Nov check). **No form answer
changes.**

- **The 2 Dec switch is armed:** privacy **r20** and terms **r13** take effect **by themselves at 00:00 UTC on
  2 December 2026**.
  - **14 of 14** requirements recorded, `activationAllowed: true`, effective date 2026-12-02 (API `cef38ab04`).
  - The job `essential.legal_activation` runs every minute with no error. Its inspection on 25 Nov: not due now; due at
    2026-12-02 00:00Z, selecting r13 + r20, **no issues**.
  - Until then `/privacy` stays the 2026-09-05 text with its 9 notices, including "AI-assisted Verse setup"
    (2.2.19z.8, §8 item 2).
- **No notices to dormant users (checked in code):**
  - the switch is one database update. It sends **no email and no push** to anyone;
  - the push switch that follows the phone's permission changes a setting only when a phone registers, and sends
    nothing;
  - nothing in 2.2.19z to 2.2.19z.7 emails or pushes users beyond normal activity. The new alerts (uptime, database
    outage, deletion verification) go to the operator only.
- **What returning users see after 2 Dec:** a one-time "agree to the updated Terms and Privacy Policy" screen at their
  next open. The server answers `legal_acceptance_required` until they agree; the app shows its legal consent screen.
  Someone who never opens Rora sees and receives nothing.
- **O2 closed (`origin_and_cdn`)**, live on 24 Nov with test account 28:
  - a public picture was served from Cloudflare's cache (MISS, then HIT);
  - after the post was deleted and the cache purged: 404, no-store, cache bypass, never an old copy or a 304.
  - This backs the §6 and Child Safety answers on removal.
- **O8 closed (`admin_data_handling`):** the TAKE IT DOWN test notice (`TD-93R7XSP9EZ`, account 28) came in through the
  website form on 24 Nov. It was recorded with its 48-hour deadline, alerted to the operator, listed in the portal, and
  decided there by the owner (24 Nov, 23:11Z). The §6 answer "TAKE IT DOWN with a 48-hour clock" is proven live.

**Sources (at `35235b601` unless stated; carried from the 2.2.13 list, plus the 2.2.19y checks):**
- `shared/legal/catalog.json` and `shared/legal/release.json`; live `GET /rora/main/legal/catalog` (23 Nov);
- `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy`, `Info.plist`, `App.entitlements` (unchanged privacy manifest);
- `rora-frontend/android/app/src/main/AndroidManifest.xml`, `app/build.gradle`, `variables.gradle`, `CallService.java`;
- `rora-frontend/src/pages/ChildSafety.jsx` and `VerseGenerateFlow.jsx` ("About AI setup": Anthropic);
- `rora-frontend/src/platform/native.js` (`openExternal` → `Browser.open`);
- `backend-logic/intelligenceArch/contract/legalInputBoundary.mjs` (Anthropic only for setup),
  `backend-logic/roraArch/services/passportSetup.js` + `contracts/providerSignup.js` (Google birthday),
  `backend-logic/roraArch/services/accountDeletionService.js` + `appleRevocationService.js` (Apple revocation),
  `backend-logic/verseArch/seedAssetPromotionService.js`, `backend-logic/scripts/licensedAssetFetcher.js`;
- `embed-worker/media_policy.py` (`sfw-2026-11-08.2`, deployed on the worker at `e5d64cf29`) and `media_assessment.py`;
- the production reads in `assessment-2219y-2026-11-23.md` (AI calls by provider, age signals, URLs, association files);
- `docs/reports/platform-sweep-2026-10/android/aab-audit.md`.
