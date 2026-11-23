# Store forms for release 2.2.19y: Play Console and App Store Connect answers

Server refresh, 23 Nov 2026 (request #2651). It replaces `store-forms-2213.md` (the coordinator's 11 Nov refresh)
for the first store submission. **Only what changed since 2.2.13 is changed;** every other answer is carried word for
word. The assessment behind it is `assessment-2219y-2026-11-23.md` (same folder).

**These are proposed answers.** The owner fills the consoles and owns every answer. A fact no agent can read is marked
**UNKNOWN (owner supplies)**. A decision only the owner can make is marked **OWNER QUESTION**.

**Basis:**
- `main` `35235b601e3bfcfc521562b6f7d78cbaf4c1f4d8`: tag `release/2.2.19y` = `2491e30ba` + the phone freeze record
  (`801a428aa`) + the release receipt. The API runs `801a428aa` (= `prod-pin`); the website is
  `dpl_7HhVJeyACBgg1QwMGZUbHLAP1jTQ`.
- The store builds are version **2.2.19, build 2219**, built from that tag. The phones run the same bytes (phone
  freeze: app `43d7fb695b3292ed`, phone entry `index-DOIzq0Cz.js`).
- **R** below means `release/2.2.19y` = `2491e30ba` (the store builds' source).
- App id on both stores: **`com.rorasocial.app`**. The Play package name can never change after the first upload.
- Privacy texts (live `GET /rora/main/legal/catalog`, 23 Nov):
  - **Served today at `/privacy`:** `privacy:2026-09-05` plus seven notices: safety checks, further changes before
    2 Dec, backups, picker GIFs, account deletion, Cloudflare's check and PhotoDNA. **It names no
    AI provider** (see §8, item 1).
  - **Announced for 2 Dec** (readable at `/legal/upcoming`): privacy **r18**, `privacy:2026-11-22.r18:16df9baed99b52cd`,
    and terms **r11**, `terms:2026-11-14.r11:b2559880b4ee2b0c`. r18 keeps the section ids p1–p20 of r11; the section
    references below are to r18. **The 2 Dec activation is not yet allowed** (10 of 14 requirements open; assessment
    A4), so until it happens the served text above is what a reviewer reads.

## What changed since 2.2.13

1. **AI-assisted Verse setup moved from OpenAI to Anthropic** (release 2.2.19g, 16 Nov).
   - The description and the setup drafts go to **Anthropic** (Claude). No form answer needs a model name, and the model can change with routing.
     Anthropic doesn't train on them and deletes them within 30 days, unless its usage rules or the law require
     longer (r18 p8).
   - OpenAI received them until 16 Nov 2026 (last call 20:42Z) and receives nothing now. The code admits only
     Anthropic for this workload (`legalInputBoundary.mjs`).
   - The Verse's name, account details, private messages and uploaded images are still not sent. Image inputs and the
     optional AI workloads (aesthetic naming, incident analysis) stay paused.
   - "About AI setup" in Create Verse names Anthropic. **There is still no explicit consent step** (Apple 5.1.2(i),
     §8 item 1).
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
| Updated documents (announced for 2 Dec: privacy r18, terms r11) | `https://rorasocial.com/legal/upcoming` (earlier versions: `/legal/history`) |
| Account deletion, web (Play's "delete account URL") | `https://rorasocial.com/delete-account` (in the app: Settings → Delete account) |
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
| Messages / Other in-app messages | Yes, O | AF, SP | DMs, groups and channels. Stored encrypted, but **readable by Rora** for reports, held text and child-safety preservation (p17) |
| Photos and videos | Yes, O | AF, SP | Checked by Arachnid Shield (known CSAM) and Google Cloud Vision (p15). A match is preserved and reported to NCMEC with the file (p16): a legal disclosure |
| Audio / Voice or sound recordings | Yes, O, **E** | AF | Calls relayed live by LiveKit, not recorded (p17) |
| Audio / Music, other audio files | Yes, O | AF, SP | Audio uploads where accepted; cover art checked (p15) |
| Files and docs | Yes, O | AF, SP | PDF, text, Markdown, CSV, JSON; PDF images and pages checked (p15) |
| Calendar | No | | |
| Contacts | Yes, O | AF | Rora's social graph (friends, follows, memberships, blocks), not the address book |
| App activity / App interactions | Yes, O | AF, PE | Impressions, clicks, joins, likes, saves, time spent; presence and last-seen; learning off in minor mode (p3, p7) |
| App activity / In-app search history | Yes, O | AF, PE | p3 |
| App activity / Other user-generated content | Yes, O | AF, SP | Posts, comments, bios, Verse text, reports, takedown requests. The **Verse setup description goes to Anthropic (Claude)** as a service provider (p8); until 16 Nov it went to OpenAI. Text is screened before delivery (p15) |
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

`PrivacyInfo.xcprivacy` at `35235b601` (unchanged since 2.2.13) declares **exactly 15 types**. Every one is **linked to the user** and **not used for tracking**. The labels must match:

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

**Sign in with Apple (4.8):** live in R, together with Google, Discord and email. Erasure revokes the Apple authorization before the identity row is deleted, and a failed revocation blocks the purge (`accountDeletionService.js:287-288`; r18 p10; terms r11 t16). **The end-to-end proof (703 / O-16: sign up with Apple, delete the account, check the token is revoked) has still not been run (assessment F4): run it before submitting.**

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

`UIBackgroundModes = [audio]` is in the build for calls (no VoIP push, no PushKit).
- **If A6 passes** (audio continues after Home and lock): keep it, and say so in the review notes (§5).
- **If A6 fails:** fix it (CallKit) or drop the background mode before submitting.

**UNKNOWN (owner supplies):** the A6 result.

## 4. Age ratings

### 4.1 Apple (the age-rating questionnaire)

| Question family | Answer |
|---|---|
| User-generated content | **Yes** |
| Messaging and chat | **Yes**: direct, group and channel messages; voice and video calls |
| Advertising | **No** |
| Unrestricted web access | **Proposed: No.** External links open in the system browser sheet (`@capacitor/browser`: SFSafariViewController / Custom Tabs), where the user can't type an address. Owner confirms on the store build |
| Parental controls | **Yes, Texas only:** a linked parent's tools (p18). Claim nothing more |
| Age assurance | **Yes, limited:** a self-declared birthday plus Apple's Declared Age Range; the lower age wins. Not identity verification (p13) |
| Mature themes, profanity, horror, alcohol/tobacco/drugs, medical, gambling, contests, violence | Rora's own content has none. In UGC: ordinary swearing isn't filtered, so profanity is **infrequent/mild**. Slurs and threats are refused. Images clearly violent are refused |
| Sexual content or nudity | **None permitted.** Clearly explicit images are refused at upload |
| Resulting rating | **16+** (the product's minimum age; 18 in MS, TN, TX, UT and LA is enforced in the product). If Apple calculates lower, choose the higher rating |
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

**The demo account (O-18): account 30** (owner, 23 Nov, #2668), once its cleanup plan is approved and done
(inventory and plan: `docs/reports/refine-2219z-18plus-backer-demo30-server-2026-11-23.md` on `server/refine`):
- an adult account (18–24 band), no second factor; after the cleanup it shows only generated content;
- the password goes only into each Console's app-access field;
- never account 28; while a store review runs, no agent uses 30 for tests.

**OWNER QUESTION: a second reviewer account for calls.** A reviewer can't test a call alone.
- **Option 1:** name a second demo account in the notes, as the call partner (the owner answers on request).
- **Option 2:** attach the §2.4 recording and say calls need two accounts.

The recording is the lighter path.

**Draft text for both stores.** Finalize after the 703 proof and A6.

> Rora is a 16+ community social app. Sign-up asks for a birthday, checked with the app store's age signal; accounts aged 16–17 are in a protected minor mode. Sign-in options: email, Google, Discord and Sign in with Apple.
>
> **Availability:** new accounts can be created only from 12 countries (US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH); in Mississippi, Tennessee, Texas, Utah and Louisiana only from age 18. **Please use the demo account provided:** existing accounts can sign in from any country.
>
> **User-generated content safety:** open a Verse from the Verses tab, then a post. Use "…" → Report (posts, comments, messages, users, Verses, and from inside a call). Block is in a profile's menu. Text with slurs or threats is refused ("This message can't be sent"); borderline text is held for review. Every uploaded image and video is checked against known child sexual abuse material (Arachnid Shield) before it is stored; a match is blocked, the account suspended and the match reported to NCMEC automatically. Images are also screened by Google Cloud Vision, and clearly explicit or violent ones are refused.
>
> **Creating a Verse** (Verses → create): the description the user writes is sent to Anthropic (Claude) to plan the Verse; the creator's "About AI setup" sheet explains this. The Verse's name, account details, messages and images are not sent.
>
> **Calls:** voice and video calls between accounts. A call continues if the user switches apps (iPhone: background audio; Android: an ongoing-call notification). Calls ring only while Rora is open. Calls are encrypted in transit and not recorded.
>
> **Account deletion:** Settings → Delete account (a 30-day recovery period, then automatic erasure), or https://rorasocial.com/delete-account.
>
> **Contact:** rora-contact@rorasocial.com and https://rorasocial.com/contact. Child safety: https://rorasocial.com/child-safety.
>
> Direct messages are stored encrypted and can be reviewed by the operator for safety reports. Rora has no ads and no purchases.

Keep the "Sign in with Apple" mention only once 703 passes. Keep the "background audio" sentence only once A6 passes.

## 6. UGC and child-safety answers (Apple 1.2, Play UGC and Child Safety)

| Requirement | Answer |
|---|---|
| Filtering objectionable material | Text: refuse or hold before delivery on DMs, chat, comments, discussion posts, bios and Verse profiles, in 7 languages (p15). Images and video: known-CSAM matching first, then Vision; VERY_LIKELY adult or violent is refused. PDFs, audio artwork and video covers and frames are included |
| Reporting, with timely responses | In-app reports on content, users, Verses and calls. Child-safety reports go to a restricted queue with conversation preservation. TAKE IT DOWN with a 48-hour clock. The operator checks the queue and inbox daily |
| Blocking abusive users | Block on profiles and DMs; a block always wins, including for calls |
| Published contact | `rora-contact@rorasocial.com`; `/contact` |
| CSAM: report and preserve | A match is refused, the account suspended and the evidence sealed for at least 1 year. **Reported to NCMEC automatically** (account ID, username, upload IP and time, original file name, the matched file). Other confirmed material is reported by the operator (p16; `/child-safety`) |

## 7. Accounts, assets and builds checklist

| Item | Who |
|---|---|
| Play developer account (personal), identity verified | owner, UNKNOWN |
| App Store Connect record `com.rorasocial.app`. App name **"Rora"**; if it's taken, e.g. "Rora Social" (≤30 characters) | owner |
| Store builds 2.2.19 (2219) from `release/2.2.19y` | android (AAB), iMac (archive) |
| Play: 512×512 icon (android exports it), 1024×500 feature graphic, at least 2 phone screenshots | android / coordinator / owner |
| Apple: iPhone 6.9-inch screenshots (1320×2868 or 1290×2796). iPhone only, no iPad set | iMac / owner |
| Screenshots show only the demo account (30, after its cleanup) and generated content, never account 28 | everyone |
| FGS video (§2.4) | owner, with two test accounts |
| A6, 703 proof, demo account | owner |

## 8. Open items and review risks (none blocks building)

| Item | Note |
|---|---|
| **1. OWNER QUESTION, Apple 5.1.2(i)** (third-party AI) | Apple asks apps to disclose sharing personal data with third-party AI **and get explicit permission**. Rora discloses **Anthropic** in the creator's "About AI setup" sheet (behind the ⋮ menu), but Assemble has no explicit consent step. The description is creative text, not requested personal data, so the risk is moderate (one extra review cycle). **Options:** submit as is and answer if asked, or add a one-line consent before the first Assemble. That is a UI change, so under the freeze it is an owner-approved phone release |
| **2. The policy at `/privacy` doesn't name the AI provider** (assessment F2) | The served policy (`2026-09-05` + 7 notices) lists hosting, email and OAuth providers only, and doesn't mention AI at all. Anthropic is named in the Assemble info sheet, at `/legal/upcoming` and in r18 p8, but r18's 2 Dec activation is not yet allowed. **Proposal:** a website-only interim notice "AI-assisted Verse setup" on the current policy (the r18 p8 wording), like `backups-interim`. Play's form doesn't ask for provider names |
| r18 p15 (like r11) says uploads are shown "only after the checks have passed" | Since 8 Nov, an image Vision couldn't check is published once the known-CSAM check passed. That is close to the text, but not exact. Not a store-form answer; noted for the next policy revision |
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

**Full description**, the same for Play (≤4000) and the App Store (≤4000). It is 1,947 characters:

```
Rora is a social app built around Verses: community spaces, each with its own look and tools, for the things people care about.

Verses
• Browse Verses and join the ones that fit you.
• Post images, videos and text into a Verse, and like, save and comment on what others share.
• Aesthetic is a visual Verse with an image feed. Its starter images are curated by Rora from Pexels, with the photographer credited.
• Create your own Verse. Describe what it is for and Rora plans its layout and tools. To do this, the description you write is sent to Anthropic's Claude.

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

If the A6 check fails and background audio is dropped on the iPhone, remove "A call keeps going if you switch to another app" from the App Store copy.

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
