# Store forms for release 2.2.13: Play Console and App Store Connect answers

Coordinator refresh, 11 Nov 2026. It replaces the 31 Oct draft (`docs/reports/platform-sweep-2026-10/server/store-forms.md`) for the first store submission.

**These are proposed answers.** The owner fills the consoles and owns every answer. A fact no agent can read is marked **UNKNOWN (owner supplies)**. A decision only the owner can make is marked **OWNER QUESTION**.

**Basis:**
- Release 2.2.13, R = `c1e0562f607591bb36cc0bd63363f01a8894f86e` (= prod-pin, live on the API).
- The store builds are version **2.2.13, build 2213**, built from R exactly. The phones run the same bytes (phone freeze).
- App id on both stores: **`com.rorasocial.app`**. The Play package name can never change after the first upload.
- Privacy texts:
  - **Served today at `/privacy`:** `privacy:2026-09-05` plus six notices: safety checks, further changes before 2 Dec, backups, picker GIFs, account deletion and Cloudflare's check.
  - **From 2 Dec** (already readable at `/legal/upcoming`): the owner-approved **r11**, `privacy:2026-11-10.r11:d28d9ff3fd6170fe`. Its sections are p1–p20, the same ids as v2. The section references below are to r11.

## What changed since 31 Oct

1. **NCMEC reporting is automatic** (2.2.13). A known-CSAM match is reported to NCMEC's CyberTipline automatically. The report carries the uploader's account ID and username, the upload IP and time, the original file name and the matched file (r11 p16). `/child-safety` already says so. This is a **legal disclosure, not "sharing"**, and it changes no data-type answer (§2.2 note).
2. **Background calls.**
   - **Android:** a microphone foreground service (`CallService`, type `microphone`) keeps a call going outside the app. Play needs the **foreground service declaration** and a video (§2.4).
   - **iPhone:** declares `UIBackgroundModes = audio`. It must really work (Apple 2.5.4), which depends on the owner's **A6** check.
3. **Verse creation sends the user's description to OpenAI** as a service provider.
   - It goes on the Assemble action (AI-assisted setup). The Verse's name, account details, messages and images are **not** sent.
   - r11 p8 names OpenAI, and so does the "About AI setup" sheet in the creator. The policy served before 2 Dec doesn't name it (§8).
   - Data safety stays "not shared".
4. **Sign in with Apple is live** next to Google and Discord, plus email. Only the end-to-end proof (703 / O-16) is left before saying it in review notes.
5. **Nudity and violence rule (8 Nov):**
   - an upload is refused only when Google Cloud Vision rates it VERY_LIKELY adult or violent;
   - an image Vision couldn't check is published, after the known-CSAM check has passed.

   The wording of the review notes is adjusted to stay true.
6. **Calls ring only while Rora is open** (no call push). Calls are encrypted in transit, not recorded and **not end-to-end encrypted**.
7. **Backups (the old LEGAL-SLIP-1) are resolved.** The `backups-interim` notice describes the encrypted Cloudflare R2 copy, kept about 7 days, on both the current policy and r11.
8. **Play Age Signals is now in the Android build** (`com.google.android.play:age-signals:0.0.4`).
9. **New §9: store listing text drafts.**
10. **New: Apple's Content Rights answer** (§3.2). Aesthetic's starter images are Pexels photos.

## 1. Public URLs

All are served by the web app on `rorasocial.com` (also `app.` and `www.`). Every route below exists in R.

| Use | URL |
|---|---|
| Privacy policy (both stores) | `https://rorasocial.com/privacy` |
| Terms | `https://rorasocial.com/terms` |
| Updated documents (effective 2 Dec) | `https://rorasocial.com/legal/upcoming` (earlier versions: `/legal/history`) |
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
| Users can request deletion? | **Yes** | In-app Settings → Delete account, plus `/delete-account`. Erasure runs automatically after the 30-day recovery period (r11 p10) |
| Independent security review | **No** | |
| Data shared with third parties | **No** | Every recipient is a named service provider (r11 p8) or a legal disclosure (NCMEC, r11 p16). Spotify and Discord import are optional and user-directed |

### 2.2 Data types

Keys: R = required, O = optional, E = ephemeral (processed in memory only). Purposes: AF = app functionality, AM = account management, SP = fraud prevention, security and compliance, PE = personalization, DC = developer communications.

| Category / type | Collected | Purposes | Basis (r11) |
|---|---|---|---|
| Location / Approximate | **Yes, E** | SP | Cloudflare's country and US-state headers apply the sign-up and age rules. Not stored at sign-up or sign-in (p3, p19) |
| Location / Precise | No | | No location permission; "we never collect precise location" (p3) |
| Personal info / Name | Yes: R (username), O (display name) | AF, AM | p2 |
| Personal info / Email address | Yes, R | AM, SP, DC | p2, p14 |
| Personal info / User IDs | Yes, R | AF, AM, SP | p4 |
| Personal info / Phone number | Yes, O | SP | Only the optional contact phone on the TAKE IT DOWN form (p2, p20) |
| Personal info / Other info | Yes, R (date of birth; the store age signal) | AM, SP | p2, p13 |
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
| App activity / App interactions | Yes, O | AF, PE | Impressions, clicks, joins, likes, saves, time spent; learning off in minor mode (p3, p7) |
| App activity / In-app search history | Yes, O | AF, PE | p3 |
| App activity / Other user-generated content | Yes, O | AF, SP | Posts, comments, bios, Verse text, reports, takedown requests. The **Verse setup description goes to OpenAI** as a service provider (p8). Text is screened before delivery (p15) |
| App activity / Other actions | Yes, O | AF, PE, SP | Reactions, saves, follows, memberships, reports, blocks |
| App activity / Installed apps | No | | |
| Web browsing | No | | |
| App info / Crash logs | No | | The apps have no crash SDK; Sentry gets **server** errors only (p3) |
| App info / Diagnostics | Yes, O | AF | Optional bug reports: route, viewport, platform, language, time zone, offline state |
| Device or other IDs | Yes: R (Firebase installation), O (push token) | AF, SP | Push token and time zone (p3). Play install IDs, used only to match withdrawn parental approvals (p10, p13) |

**IP addresses, answered honestly:**
- Rora keeps three kinds of IP:
  - a shortened IP on each session (p3);
  - the sign-up IP as a rate-limit key for 15–60 minutes;
  - on a known-CSAM match only, the full upload IP, sealed and sent to NCMEC (p16).
- Neither Play nor Apple has an IP data type, and Rora never derives location from the IP. Location comes from Cloudflare's country header, already declared above as ephemeral.
- **So nothing changes in either form.** If a reviewer asks, point to r11 p3 and p16.

**Retention notes** (r11 p10):
- erasure within 30 days after the 30-day recovery deadline;
- child-safety holds at least one year;
- expired push registrations deleted after 90 days;
- call records (no audio or video) 90 days;
- encrypted recovery copies about 7 days (`backups-interim`).

### 2.3 Other Play declarations

| Declaration | Answer | Basis |
|---|---|---|
| App category | Social | |
| Target audience | **16–17 and 18+** (not under 16). "Appeals to children": **No** | Minimum age 16 (18 in MS and TN). Teens get minor mode. Families policy doesn't apply |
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
- version 2.2.13 (2213);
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

R's `PrivacyInfo.xcprivacy` declares **exactly 15 types**. Every one is **linked to the user** and **not used for tracking**. The labels must match:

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

NCMEC reporting and the OpenAI Verse setup add no new type: the data involved (photos, user ID, name, user content) is already declared.

**Export compliance:** "Uses only exempt encryption" (`ITSAppUsesNonExemptEncryption = false`: platform TLS and WebRTC transport, no custom cryptography). This changes only when the app ships its own end-to-end encryption.

**Sign in with Apple (4.8):** live in R, together with Google, Discord and email. Run the end-to-end proof (703 / O-16: sign up with Apple, delete the account, check the token is revoked) **before submitting**. Erasure revokes the Apple authorization (r11 p10).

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

`UIBackgroundModes = [audio]` is in R for calls.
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
| Resulting rating | **16+** (the product's minimum age; 18 in MS/TN is enforced in the product). If Apple calculates lower, choose the higher rating |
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

**The demo account (O-18), UNKNOWN (owner supplies):**
- a new, non-personal adult account, a member of a few test Verses, with generated content only;
- the password goes only into each Console's app-access field;
- never accounts 28 or 30.

**OWNER QUESTION: a second reviewer account for calls.** A reviewer can't test a call alone.
- **Option 1:** name a second demo account in the notes, as the call partner (the owner answers on request).
- **Option 2:** attach the §2.4 recording and say calls need two accounts.

The recording is the lighter path.

**Draft text for both stores.** Finalize after the 703 proof and A6.

> Rora is a 16+ community social app. Sign-up asks for a birthday, checked with the app store's age signal; accounts aged 16–17 are in a protected minor mode. Sign-in options: email, Google, Discord and Sign in with Apple.
>
> **Availability:** new accounts can be created only from 12 countries (US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH); in Mississippi and Tennessee only from age 18. **Please use the demo account provided:** existing accounts can sign in from any country.
>
> **User-generated content safety:** open a Verse from the Verses tab, then a post. Use "…" → Report (posts, comments, messages, users, Verses, and from inside a call). Block is in a profile's menu. Text with slurs or threats is refused ("This message can't be sent"); borderline text is held for review. Every uploaded image and video is checked against known child sexual abuse material (Arachnid Shield) before it is stored; a match is blocked, the account suspended and the match reported to NCMEC automatically. Images are also screened by Google Cloud Vision, and clearly explicit or violent ones are refused.
>
> **Creating a Verse** (Verses → create): the description the user writes is sent to OpenAI to plan the Verse; the creator's "About AI setup" sheet explains this. The Verse's name, account details, messages and images are not sent.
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
| Store builds 2.2.13 (2213) from R | android (AAB), iMac (archive) |
| Play: 512×512 icon (android exports it), 1024×500 feature graphic, at least 2 phone screenshots | android / coordinator / owner |
| Apple: iPhone 6.9-inch screenshots (1320×2868 or 1290×2796). iPhone only, no iPad set | iMac / owner |
| Screenshots show only the demo account and generated content, never accounts 28 or 30 | everyone |
| FGS video (§2.4) | owner, with two test accounts |
| A6, 703 proof, demo account | owner |

## 8. Open items and review risks (none blocks building)

| Item | Note |
|---|---|
| **OWNER QUESTION, Apple 5.1.2(i)** (third-party AI) | Apple asks apps to disclose sharing personal data with third-party AI **and get explicit permission**. Rora discloses OpenAI in the creator's info sheet, but Assemble has no explicit consent step. The description is creative text, not requested personal data, so the risk is low to moderate. **Options:** submit as is and answer if asked, or add a one-line consent before Assemble. That is a UI change, so under the freeze it would be phone release 2.2.14 |
| The policy at `/privacy` until 2 Dec doesn't name OpenAI | The current policy lists provider categories only. OpenAI is named in the Assemble info sheet, at `/legal/upcoming` and in r11 p8 from 2 Dec. It's low risk; Play's form doesn't ask for provider names |
| r11 p15 says uploads are shown "only after the checks have passed" | Since 8 Nov, an image Vision couldn't check is published once the known-CSAM check passed. That is close to the text, but not exact. Not a store-form answer; noted for the next policy revision |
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

**Full description**, the same for Play (≤4000) and the App Store (≤4000). It is 1,935 characters:

```
Rora is a social app built around Verses: community spaces, each with its own look and tools, for the things people care about.

Verses
• Browse Verses and join the ones that fit you.
• Post images, videos and text into a Verse, and like, save and comment on what others share.
• Aesthetic is a visual Verse with an image feed. Its starter images are curated by Rora from Pexels, with the photographer credited.
• Create your own Verse. Describe what it is for and Rora plans its layout and tools. To do this, the description you write is sent to OpenAI.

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
• Rora is small and new. New accounts can be created only from the United States, Canada, Argentina, Chile, Costa Rica, Trinidad and Tobago, Japan, South Korea, Hong Kong, Singapore, New Zealand and Switzerland. In Mississippi and Tennessee, Rora is available only to people aged 18 or older.
• Calls are encrypted in transit and never recorded, but they are not end-to-end encrypted. Messages are encrypted in transit and stored encrypted, and Rora's operator can read them when handling a report.

Privacy policy: https://rorasocial.com/privacy
Contact: rora-contact@rorasocial.com
```

If the A6 check fails and background audio is dropped on the iPhone, remove "A call keeps going if you switch to another app" from the App Store copy.

**Sources (all at R `c1e0562f`):**
- `shared/legal/catalog.json` (current, upcoming r11, interim notices) and `shared/legal/release.json`;
- `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` and `Info.plist`;
- `rora-frontend/android/app/src/main/AndroidManifest.xml`, `app/build.gradle`, `variables.gradle`, `CallService.java`;
- `rora-frontend/src/pages/ChildSafety.jsx` and `VerseGenerateFlow.jsx` (`AISetupInfo`);
- `rora-frontend/src/platform/native.js` (`openExternal` → `Browser.open`);
- `backend-logic/intelligenceArch/contract/legalInputBoundary.mjs`, `backend-logic/verseArch/seedAssetPromotionService.js`, `backend-logic/scripts/licensedAssetFetcher.js`;
- `embed-worker/media_policy.py` and `media_assessment.py`;
- `docs/reports/platform-sweep-2026-10/android/aab-audit.md`.
