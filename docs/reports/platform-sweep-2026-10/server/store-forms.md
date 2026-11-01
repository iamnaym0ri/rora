# Store forms for release 2: Play Data safety, App Store privacy labels, age ratings, UGC answers, review notes and URLs

PLATFORM-SWEEP r3, `server-assemble` (exec `server-mvws1y3e-oesuf`), 31 Oct 2026. This file is in R on `server/platform-sweep-r`.

**These are proposed answers, not submitted forms.** No Play app or App Store Connect record exists; the owner registers both at Round 3 (directive "STORE REGISTRATION"). The owner fills the consoles and owns every answer. **No agent claims owner acceptance.**

Criteria (pinned 28 Oct 2026):
- Google Play Developer Program Policies (User Data / Data safety, UGC, Child Safety Standards, Target audience);
- Apple App Review Guidelines 1.2, 4.8 and 5.1.1(v), the App Privacy definitions, and the age-rating questionnaire (new system).

## Sources

Every answer comes from release 2's source **R** (product commit `154619f04ea51290246eb5eff0d6ca9a7f8e81c2`) and the register:

- **Owner-approved texts.** The v2 Privacy Policy `privacy:2026-10-31.r9:9540fa379d3d13ba` (owner-approved 2026-10-31T16:20Z; effective 2026-12-02), sections p2–p20. Until 2 December, the served policy is `privacy:2026-09-05` plus the two interim notices `safety-checks-interim` and `release-2-interim`, which together cover the same practices.
- **Code.** In R:
  - `rora-frontend/ios/App/App/PrivacyInfo.xcprivacy` (14 data types, tracking false; the iMac's 701 correction);
  - `Info.plist` (`ITSAppUsesNonExemptEncryption=false`) and `TARGETED_DEVICE_FAMILY = 1` (700);
  - `backend-logic/mediaArch/knownContent/parts/scanPlan.js:21-36`, the accepted-type list;
  - the public routes in `rora-frontend/src`.
- **The register.** The three findings sets in R: server 61, android 23, iMac 19. Plus android `play-readiness.md` (the Data safety and IARC drafts, the AAB SDK inventory) and the iMac `store-drafts.md` (`ios/platform-sweep` `d093fd9f`: the export, age and reviewer drafts).

**A Console fact the agents cannot read is marked UNKNOWN (owner supplies).**

## 1. Public URLs (listing, Data safety, App Privacy, Child Safety)

All are served by the web app on `rorasocial.com` (also `app.` and `www.`).

| Use | URL | Note |
|---|---|---|
| Privacy policy (both stores) | `https://rorasocial.com/privacy` | Serves the current policy plus the interim notices. Prerendered, so a no-JavaScript fetch sees the text (030) |
| Terms | `https://rorasocial.com/terms` | Prerendered |
| Updated documents (effective 2 Dec) | `https://rorasocial.com/legal/upcoming` | `/legal/history` lists earlier versions |
| Account deletion, web (Play "delete account URL"; Apple 5.1.1(v) support) | `https://rorasocial.com/delete-account` | No sign-in needed; links to email deletion. In-app: Settings → Delete account |
| Child safety standards (Play Child Safety; Apple 1.2) | `https://rorasocial.com/child-safety` | Names Rora; the operator; prohibition; reporting; contact. Prerendered |
| Community guidelines (the L2 refusal links here) | `https://rorasocial.com/community-guidelines` | Prerendered (030) |
| TAKE IT DOWN request (no account needed) | `https://rorasocial.com/takedown-request` | 48-hour removal clock (012) |
| Contact / support | `https://rorasocial.com/contact` and **`rora-contact@rorasocial.com`** | The operator checks the inbox daily (v2 p14). Recorded owner fact (O-10) |
| Marketing / website | `https://rorasocial.com` | |

## 2. Google Play: Data safety (proposed)

Play rules applied:
- "Collected" means transmitted off the device.
- Transfers to **service providers** that process on Rora's behalf, and **legal disclosures** (NCMEC reporting under 18 U.S.C. § 2258A), are **not "sharing"**.
- Data processed only in memory may be marked **ephemeral**.

Rora shows no ads, has no purchases, collects no precise location, and sells nothing (v2 p8 "What we don't do").

### 2.1 Overview answers

| Question | Proposed answer | Basis |
|---|---|---|
| Does the app collect or share any of the required user data types? | **Yes** (collects) | §2.2 |
| Is all of the user data collected by the app encrypted in transit? | **Yes** | Every API, media and web path is HTTPS behind Cloudflare. Calls use WebRTC transport encryption via LiveKit. Push goes through FCM over TLS. Android cleartext is off (android Phase 1). Calls are encrypted in transit and not recorded |
| Do you provide a way for users to request that their data is deleted? | **Yes** | In-app Settings → Delete account and `https://rorasocial.com/delete-account`. Completion is release 2's 008 fix (root copy review); it is verified live only after the grant (requests 3 and 4, then the O-16 proof) |
| Independent security review | **No** | None done (brief §8) |
| Data shared with third parties | **No** | Every recipient is a named service provider (v2 p8) or a legal disclosure. Optional user-initiated connections (Spotify, Discord import) are user-directed, which Play also excludes |

### 2.2 Data types

Keys: R = required for an account, O = optional (user chooses the feature), E = ephemeral. Purposes: AF app functionality, AM account management, SP fraud prevention / security / compliance, PE personalization, DC developer communications.

| Play category / type | Collected | Purposes | Basis in R / v2 |
|---|---|---|---|
| Location / Approximate location | **Yes, E** | SP | Cloudflare's country and US-state headers apply the 12-country and state gates at sign-up, at a 16–17 sign-in from the US, and at a parent-link start. **Not stored** at sign-up or sign-in (v2 p3, p19). Declare it, marked ephemeral |
| Location / Precise location | No | | No geolocation API and no location permission (android AAB inventory). v2 p3 "We never collect precise location" |
| Personal info / Name | Yes, R (username) and O (display name) | AF, AM | Register flow and profile (v2 p2) |
| Personal info / Email address | Yes, R | AM, SP, DC | Registration, verification, security notices, legal-change notices (v2 p2, p14) |
| Personal info / User IDs | Yes, R | AF, AM, SP | Account, persona and provider-link identifiers (v2 p4) |
| Personal info / Phone number | Yes, O | SP | **Only** the optional contact phone on the TAKE IT DOWN form, which the app includes (v2 p2, p20). No phone is needed for an account |
| Personal info / Other info | Yes, R (date of birth) | AM, SP | Full birthday at sign-up, locked (v2 p2, p13). The store age signal (age range, source, consent status) is stored per platform (v2 p13) |
| Personal info / Race, political or religious beliefs, sexual orientation, address | No | | No field, no inference (android draft) |
| Financial info (all) | No | | Rora is free; no payment SDK (v2 p2, p8) |
| Health and fitness | No | | |
| Messages / Emails, SMS or MMS | No | | No mailbox or SMS access |
| Messages / Other in-app messages | Yes, O | AF, SP | DMs, group and channel messages. **Server-readable:** stored encrypted at rest with keys held apart from the database, and read for screening, reports, held text and child-safety preservation (v2 p17). Never described as private from Rora |
| Photos and videos | Yes, O | AF, SP | Uploads are checked by Arachnid Shield (known CSAM) and Google Cloud Vision (nudity) as service providers (v2 p15). Match evidence is preserved and reported to NCMEC (legal disclosure, v2 p16) |
| Audio / Voice or sound recordings | Yes, O, **E** | AF | Voice and video calls are relayed by LiveKit, encrypted in transit and **not recorded or stored** (v2 p17). Real-time only |
| Audio / Music files, Other audio files | Yes, O | AF, SP | Audio uploads `audio/mpeg`, `audio/wav`, `audio/ogg` where a surface accepts them (`scanPlan.js:29-31`). Embedded artwork is scanned (CS-1) |
| Files and docs | Yes, O | AF, SP | `application/pdf`, `text/plain`, `text/markdown`, `text/csv`, `application/json` (`scanPlan.js:32-36`). PDF images and pages are scanned (CS-1) |
| Calendar | No | | |
| Contacts | Yes, O | AF | Play's definition includes the social graph: friends, follows, memberships, blocks (v2 p2). Not the device address book |
| App activity / App interactions | Yes, O | AF, PE | Impressions, clicks, joins, likes, saves and time spent feed learning, which is **off in minor mode** (v2 p3, p7). Parent-link foreground time while a Texas link is active (v2 p18) |
| App activity / In-app search history | Yes, O | AF, PE | Search queries and saved history (v2 p3; the iMac 701 correction) |
| App activity / Other user-generated content | Yes, O | AF, SP | Posts, comments, bios, Verse text, reports, feedback, takedown requests (v2 p2, p20). Text is screened before it is delivered (011) |
| App activity / Other actions | Yes, O | AF, PE, SP | Reactions, saves, follows, memberships, reports, blocks |
| App activity / Installed apps | No | | Share targets are resolved locally (android inventory) |
| Web browsing | No | | |
| App info and performance / Crash logs | No | | The apps have no crash SDK. Sentry receives **server** error reports only ("the apps do not include Sentry", v2 p3) |
| App info and performance / Diagnostics | Yes, O | AF | Optional bug reports attach route shape, viewport, platform, language, time zone and offline state (`supportConfig.js`, android draft) |
| Device or other IDs | Yes, R (Firebase installation) and O (push) | AF, SP | The FCM token and time zone per device (v2 p3). The Play install ID, used only to match withdrawn parental approvals (v2 p13). Firebase Installations is present in the AAB (android SDK inventory) |

**Retention notes for the listing text** (v2 p10): account data is erased within 30 days after the 30-day recovery deadline. Child-safety holds last at least one year. Push registrations are deleted 90 days after expiry. Call records (no audio or video) are kept 90 days.

**UNRESOLVED (release-2 grant): backups.** v2 p10 says recovery copies stay on the database server for about seven days. The release-2 off-host copy (§3.8 of the proposal) adds a Cloudflare R2 copy kept at least 30 days. See LEGAL-SLIP-1 in the release proposal. **Play's form does not ask about backups, but the privacy policy it links must stay true.**

### 2.3 Other Play declarations (proposed)

| Declaration | Proposed | Basis |
|---|---|---|
| App category | Social | |
| Target audience | **16–17 and 18+** | Minimum age 16 (18 in MS and TN). Teens get minor mode. **Not** designed for children; Families policy does not apply |
| Ads | **No ads** | v2 p8 |
| App access (reviewer) | Instructions plus the O-18 reviewer account | §5 |
| Content rating (IARC) | §4.2 | |
| Government app, financial features, health | No | |
| UGC policy | Terms prohibit objectionable content. In-app reporting and blocking. Moderation by the operator. A text filter refuses or holds before delivery (011). Image matching (L1) and nudity screening (L2) run before publication | §6 |
| Child Safety Standards | **Standards URL** `https://rorasocial.com/child-safety`. **In-app feedback:** Settings → Support → Send feedback, and report on content, users, Verses and calls. **CSAM handling:** Arachnid Shield blocks known material before storage, and matches are preserved under a 1-year hold and reported to NCMEC (manual CyberTipline until CS-4). **Compliance:** NCMEC electronic service provider registration done by the owner (30 Oct, brief Part 5 §3). **Point of contact:** the owner (decision 8), name and email UNKNOWN (owner supplies) in the Console | |
| Data deletion | In-app plus web URL (§1) | 008 is verified live after the grant |
| Age Signals | Play Age Signals read at sign-up and each launch (405) | Release-signed verification at Round 3 (405 open) |
| Closed testing | Personal account: 12 testers opted in for 14 days (410, P0). Starts once a release-signed AAB of R exists | Owner (O-17) |

## 3. App Store: App Privacy ("privacy nutrition labels") (proposed)

Apple rules applied:
- "Collected" means stored off the device longer than needed to serve the request in real time. So the country and state header (not stored) and live call audio (not stored) are **not collected**.
- **Tracking: No.** No cross-app tracking, no data brokers, no ads (`NSPrivacyTracking=false`, no tracking domains).

The labels match the shipped `PrivacyInfo.xcprivacy` (**15 types since release 2.1**, iOS `35b27392`, manifest sha256 `2d81a646…`; every type **linked to the user**, none used for tracking). Declaring more is allowed; declaring less is not.

| ASC category / type | Collected | Linked | Purposes (ASC) | Manifest key |
|---|---|---|---|---|
| Contact Info / Name | Yes | Yes | App Functionality | `Name` |
| Contact Info / Email Address | Yes | Yes | App Functionality | `EmailAddress` |
| Contact Info / Phone Number | **Yes (optional TAKE IT DOWN contact)** | Yes | App Functionality | `PhoneNumber` (**resolved in release 2.1**, iOS `35b27392`, server ios-review PASS #1600) |
| User Content / Emails or Text Messages | Yes | Yes | App Functionality | `EmailsOrTextMessages` |
| User Content / Photos or Videos | Yes | Yes | App Functionality | `PhotosorVideos` |
| User Content / Audio Data | Yes (audio uploads) | Yes | App Functionality | `AudioData` |
| User Content / Customer Support | Yes | Yes | App Functionality | `CustomerSupport` |
| User Content / Other User Content | Yes | Yes | App Functionality | `OtherUserContent` |
| Contacts | Yes (social graph) | Yes | App Functionality | `Contacts` |
| Search History | Yes | Yes | App Functionality, Product Personalization | `SearchHistory` |
| Identifiers / User ID | Yes | Yes | App Functionality | `UserID` |
| Identifiers / Device ID | Yes (APNs registration) | Yes | App Functionality | `DeviceID` |
| Usage Data / Product Interaction | Yes | Yes | App Functionality, Analytics, Product Personalization | `ProductInteraction` |
| Diagnostics / Other Diagnostic Data | Yes (optional bug reports) | Yes | App Functionality | `OtherDiagnosticData` |
| Other Data | Yes (date of birth; the store age range and consent status) | Yes | App Functionality | `OtherDataTypes` |
| Location (Precise, Coarse) | **No** | | | not stored (v2 p3, p19) |
| Health, Fitness, Financial, Purchases, Sensitive Info, Browsing History, Crash Data, Performance Data, Advertising Data | **No** | | | |

**Resolved in release 2.1 (was a P3 for the iMac):** the TAKE IT DOWN form's optional phone number is reachable in the app (`/takedown-request`, v2 p20). iOS `35b27392` adds `NSPrivacyCollectedDataTypePhoneNumber` (linked, no tracking, App Functionality) to `PrivacyInfo.xcprivacy`; server ios-review PASS #1600; R2.1 carries `rora-frontend/ios` = `35b27392`. It is a native file only: no web byte and no legal binding changed.
- Declare it in ASC as in the table.
- The iMac's P3 note (#1442) on naming the store age range in the `OtherDataTypes` comment stands.

**Export compliance:**
- `ITSAppUsesNonExemptEncryption=false`. The answer is: **uses only exempt encryption.** Rora uses platform TLS and WebRTC's standard transport security, and has no custom cryptography in the app. The server-side at-rest encryption of DMs is not in the app.
- This changes only when the app ships its own E2EE (post-seal, brief Part 5 §2).
- The owner confirms at the archive (the iMac's draft).

**Sign in with Apple (4.8): PS-STORE-IOS-703 is open (P0).** The iOS submission waits for O-15 (the Apple Developer provider setup) and the iMac's full sign-in test, including token revocation on erasure (v2 p4, p10).

## 4. Age ratings (proposed answers; the owner answers the real questionnaires)

### 4.1 Apple (the age-rating questionnaire, new system)

| Question family | Proposed answer | Basis |
|---|---|---|
| User-generated content | **Yes** | Posts, comments, Verse works, profiles |
| Messaging and chat | **Yes**: direct, group and channel messages, plus voice and video calls | |
| Advertising | **No** | v2 p8 |
| Unrestricted web access | **Owner to confirm.** External links open in the system browser view (Capacitor Browser), with no in-app address bar for free browsing; the iMac's draft asks to confirm the final behaviour | |
| Parental controls | **Yes, Texas only**: a linked parent's tools (904; v2 p18). Do not claim more | |
| Age assurance | **Yes, limited:** a self-declared birthday plus the store's Declared Age Range, lowest age wins. Not identity verification (v2 p13) | |
| Mature or suggestive themes, profanity, horror, alcohol/tobacco/drugs, medical, gambling, contests, violence | **None / infrequent, as UGC only.** Rora's own content has none. Sexual content and nudity are prohibited and screened (L1, L2, 011). Ordinary swearing is not filtered (v2 p15), so answer profanity in UGC honestly as **infrequent/mild** | |
| Sexual content or nudity | **None** permitted. Prohibited and blocked at upload (L2) | |
| Resulting rating | Apple calculates it. **Set 16+** (the product's minimum age; 18+ in MS/TN is enforced in-product, not by the rating). If the calculated rating is lower, use the allowed higher-rating choice | the iMac's draft |

### 4.2 Google Play (IARC questionnaire)

| Question | Proposed answer |
|---|---|
| Category | Social / communication (not a game) |
| Violence, fear, sexuality, gambling, controlled substances (app's own content) | **No** |
| Crude humour / language | UGC may contain mild swearing (not filtered); slurs and threats are refused (011) |
| Users can interact or communicate with each other | **Yes** |
| Users can share content or information with others | **Yes** |
| Shares the user's current physical location with other users | **No** |
| Digital purchases | **No** |
| Unrestricted internet access | Same as Apple: external links open in the system browser; owner to confirm |
| Expected result | Determined by IARC. The Play target audience is 16–17 and 18+ (§2.3) |

## 5. Review notes and the reviewer account (owner supplies the account, O-18)

Draft text for both stores. Finalize it after release 2 is verified live and installed; every "works" claim waits for that evidence.

> Rora is a 16+ community social app. Sign up requires a self-declared birthday, checked with the app store's age signal; accounts aged 16–17 are in a protected minor mode.
>
> **Availability:** new accounts can be created only from 12 countries (US, CA, AR, CL, CR, TT, JP, KR, HK, SG, NZ, CH); in Mississippi and Tennessee only from age 18. **Please use the demo account provided:** existing accounts can sign in from any country.
>
> **To review user-generated content safety:** open a Verse from the Verses tab, then a post. Use "…" → Report (posts, comments, messages, users, Verses, and from inside a call). Block is in a profile's menu. Text with slurs or threats is refused with "This message can't be sent"; borderline text is held for review. Uploaded images and videos are checked against known child sexual abuse material (Arachnid Shield) and screened for nudity (Google Cloud Vision) before anyone else sees them.
>
> **Account deletion:** Settings → Delete account (a 30-day recovery period, then erasure), or https://rorasocial.com/delete-account.
>
> **Contact:** rora-contact@rorasocial.com and https://rorasocial.com/contact. Child safety: https://rorasocial.com/child-safety.
>
> Calls are encrypted in transit and not recorded. Direct messages are stored encrypted at rest and can be reviewed by the operator for safety reports. Rora has no ads and no purchases.

**Account plan (O-18):**
- The owner creates a dedicated, non-personal reviewer account: an adult birthday, a member of representative test Verses, and only owner-controlled and generated content.
- The credentials go only into each Console's app-access field, never git or the board.
- **Never accounts 28 or 30** (the owner's own); never the O-16 deletion account.

**Do not tell reviewers that Sign in with Apple works** until 703 closes.

## 6. UGC and child-safety answers (Apple 1.2, Play UGC and Child Safety)

| Requirement | Answer | Release-2 state |
|---|---|---|
| A method for filtering objectionable material | Text: refuse or hold before delivery on DMs, chat, comments, discussion posts, bios and Verse profiles (011). Images and video: L1 known-CSAM matching (live since release 1), then L2 nudity screening. PDFs, audio artwork and video covers are included (CS-1, 906) | 011, 906: fixed on source, verified live after the grant |
| A mechanism to report offensive content, with timely responses | In-app reports on content, users, Verses and calls (CS-2 in-call); the operator portal queue. Child-safety reports (`csam`, `child_grooming`) go to a restricted queue with conversation preservation (CS-3). TAKE IT DOWN: 48-hour clock (012) | Response time is the operator's daily inbox and queue check (O-10) |
| The ability to block abusive users | Block on profiles and DMs; a block always wins, including for calls (16-6b) | 413/716 (the Block sheet below the viewport) are fixed in the client, but **fixed-unverified** until installed |
| Published contact information | `rora-contact@rorasocial.com`; `/contact` | |
| Child Safety Standards | §2.3 | 030 (P2) |
| CSAM: report to NCMEC, preserve 1 year | L1 match handling: block, seal, suspend, alert, case `report_pending`; the owner files with NCMEC (manual until CS-4, 909) | PS-U.02 implemented; CS-4 waits for NCMEC's interface |

## 7. Open items for the store forms (none blocks the release-2 grant)

| Item | Owner of the answer |
|---|---|
| Console facts: account type, agreements, tax, the Child Safety contact, the app-signing certificate (G7), closed-test progress (410, 419, 420) | owner (UNKNOWN (owner supplies)) |
| 703 Sign in with Apple (P0) | owner O-15, then iMac |
| LEGAL-SLIP-1: the v2 backup text vs the release-2 off-host copy | coordinator/owner (release proposal §2.F) |
| ~~`PhoneNumber` in the iOS privacy manifest~~ **resolved in release 2.1** (`35b27392`) | done (iMac; in every iPhone build and the App Store archive from R2.1 on) |
| "Unrestricted web access" answer | owner, from the final build |
| 16-4: significant-change notices to both stores before a release that changes terms, privacy, age rating or core features | the coordinator's release checklist (the first store version needs none, per the iMac's checklist) |
| Screenshots from the final installed build (iPhone 6.9-inch set; Play phone set); generated content only | iMac, android |

/home/iamnaym0ri/projects/rora-main-b4/docs/reports/platform-sweep-2026-10/server/store-forms.md
