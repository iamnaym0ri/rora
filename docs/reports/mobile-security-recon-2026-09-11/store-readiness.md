# Store readiness — Apple App Store and Google Play matrices

Checked 2026-09-11 against the primary sources listed in `evidence/policy-sources.md`. "Evidence" cites repository files or live observations from this recon. Verdicts describe what the evidence supports; reviewer decisions remain Apple's and Google's. No native app exists today, so every row also assumes the recommended Capacitor build (report.md §5).

Column key — Type: policy | law | engineering | best practice · Stage: proof = first installable build, beta = tester beta, submit = submission, later = post-launch · Owner: eng (owner + agents) | owner-only | external.

## Apple (App Store Review Guidelines, Account deletion support page, SDK requirements, Upcoming requirements, App Privacy details)

| # | Requirement (source, section) | Type | Applies | Current evidence | Gap | Stage | Owner | Closure proof |
|---|---|---|---|---|---|---|---|---|
| A1 | 1.2 UGC: method for filtering objectionable material | policy | yes (social, UGC) | Reports + operator queue; media scan pipeline exists but dormant (`moderation_media_jobs` 0 rows); no text filter | **R-015**: enable upload scan + baseline keyword/URL screen | submit | eng | Synthetic upload produces a scan decision; review notes describe the mechanism |
| A2 | 1.2 UGC: report offensive content, timely responses | policy | yes | In-app reports for 7 subject types (`reportSchema.js`); no report route for Reader/Showcase works or Resources as first-class subjects | partial: add subject types or map to post/comment | submit | eng | Report entry on every content surface in the review build |
| A3 | 1.2 UGC: block abusive users | policy | yes | Blocks/restrict exist; not applied in Main feed or Verse chat/DM (**R-002**) | fix enforcement | submit | eng | Blocked pair cannot DM in any surface |
| A4 | 1.2 UGC: published contact information | policy | yes | /contact page with rora-contact@rorasocial.com; in Terms/Privacy | none | — | — | — |
| A5 | 1.1 Objectionable content scope / NSFW | policy | yes | Terms prohibit sexual content involving minors and non-consensual content; no explicit-content mode enabled; age rating must reflect UGC and unrestricted web access is absent | none beyond A1; answer the updated age-rating questions (since 2026-01-31) honestly (UGC, messaging) | submit | owner | Age rating saved in App Store Connect |
| A6 | 2.1 Completeness: demo account, tested on-device, working back end | policy | yes | No native build; no reviewer fixture documented | create a reviewer account fixture with seeded Verse membership; device testing | submit | eng + owner | Review notes with credentials; TestFlight build tested on device |
| A7 | 4.2 Minimum functionality (beyond a repackaged website) | policy | yes (Capacitor) | Web app is feature-rich; risk is perception | add native affordances: push, share sheet, camera/photos, deep links, haptics, offline resume; avoid a plain wrapper | beta | eng | Reviewer journey includes native features |
| A8 | 2.5.2 / 4.7 executable code and mini-apps | policy | assess only | Verses are configured content: `verses.compiled_payload` manifests rendered by React blocks compiled into the bundle; Design Studio values are validated CSS tokens (no JS/HTML); no remote code loading | none; document in review notes | submit | eng | Statement in review notes; no eval/remote script in bundle (verified) |
| A9 | 4.8 Login services: equivalent privacy-preserving login | policy | yes (Google/Discord offered) | Only Google + Discord + email/password (email signup collects birthday/name) | **R-016**: add Sign in with Apple (or drop social logins on iOS) | submit | eng + owner (enrollment) | Apple sign-in works; deletion revokes tokens |
| A10 | 5.1.1(v) In-app account deletion; revoke social credentials in-app | policy | yes | In-app path: Settings → Danger Zone → password → 30-day hold → explicit restore; Settings can disconnect providers (`/auth/connect/*`) | **R-003**: purge scheduler blocked, so deletion never completes automatically; confirmation of completion not sent | submit (and current beta) | eng | Purge completes on schedule; completion notice delivered |
| A11 | Account deletion page: delays acceptable if disclosed; deactivation-only insufficient | policy | yes | 30-day hold disclosed in UI; deactivation offered separately | none (once A10 fixed) | — | — | — |
| A12 | 5.1.2(i) Disclose third-party sharing incl. AI | policy | yes | In-effect Privacy Policy omits the AI/model provider transfer used by Verse generation (**R-014**) | update in-effect policy | submit (and current beta) | owner + eng | /privacy names the transfer |
| A13 | App Privacy details questionnaire | policy | yes | Data actually collected: email, name, username, DOB, user content (posts/messages/photos), identifiers (user id), usage/diagnostics logs, IP; no tracking, no ads SDK | complete truthfully; add diagnostics/crash if R-023 adopted | submit | owner | Nutrition labels saved |
| A14 | Third-party SDK privacy manifests/signatures (Capacitor is listed) | policy | yes (Capacitor) | none yet | include Capacitor's PrivacyInfo.xcprivacy and required-reason API declarations in the Xcode project | proof | eng | Archive validation passes |
| A15 | Build with Xcode 26 / iOS 26 SDK (since 2026-04-28) | policy | yes | No Mac/Xcode on the workstation (verified absent) | obtain macOS + Xcode 26 (local or cloud Mac) | proof | owner | Successful App Store Connect upload |
| A16 | EU DSA trader status (if distributing in the EU) | law | yes if EU | Free beta, worldwide intent; individual operator | declare trader/non-trader status in App Store Connect | submit | owner | Compliance info saved |
| A17 | Apple Developer Program enrollment (individual), seller identity, signing | policy | yes | not enrolled (no evidence) | enroll; create App ID, certificates, provisioning | proof | owner | Enrollment active |
| A18 | Sign in with Apple token revocation on deletion | policy | yes after A9 | none | call Apple REST revoke inside deletion purge | submit | eng | Revocation logged |
| A19 | Age rating and 16+ gate | policy | yes | Self-declared birthday, server-enforced; under-16 → hold + review | none; note that self-declaration is not verification | — | — | — |

Apple verdict today: **not submittable** — no binary, no Sign in with Apple, no filtering mechanism, AI disclosure missing from the in-effect policy, deletion purge blocked, no Mac toolchain. Strong: in-app deletion path, blocks/reports/contact, no remote code, no tracking.

## Google Play (UGC, Child Safety Standards, Account deletion, Data safety, Target API, 16 KB, Testing requirements, Account verification)

| # | Requirement (source) | Type | Applies | Current evidence | Gap | Stage | Owner | Closure proof |
|---|---|---|---|---|---|---|---|---|
| G1 | UGC: accept terms before creating UGC | policy | yes | Signup requires Terms + Privacy acknowledgment server-side; legal gate on every request | none | — | — | — |
| G2 | UGC: in-app reporting and blocking of content and users; DM apps must block | policy | yes | Report + block exist; block gaps (**R-002**) | fix enforcement | submit | eng | as A3 |
| G3 | UGC: act on violations; define objectionable content | policy | yes | Terms define prohibited conduct; admin queue + containment + bans exist; no real cases yet (**R-029**) | run a drill; keep policy text | submit | owner + eng | Drill receipt |
| G4 | Child Safety Standards (Social category; minors' presence irrelevant) | policy | yes | Terms prohibit CSAM; `csam` report reason; in-app feedback intake exists; **no published standards page, no designated contact** (**R-017**) | publish page; designate contact in Play Console | submit | owner + eng | Play Console declaration accepted |
| G5 | Account deletion: in-app path + web request link | policy | yes | In-app path exists; web: /contact "Privacy request" by email (**R-018**); purge blocked (**R-003**) | dedicated /account/delete page; fix purge | submit | eng | Data safety deletion URL accepted |
| G6 | Data safety form (collection, sharing, purposes, security, deletion) | policy | yes | Same data inventory as A13; encryption in transit yes; deletion mechanism yes | complete truthfully; reconcile with the in-effect Privacy Policy (R-014) | submit | owner | Form saved |
| G7 | Target API 36 (Android 16) from 2026-08-31; extension to 2026-11-01 | policy | yes | no Android project | set targetSdk 36 in the Capacitor Android project | proof | eng | Bundle analysis shows targetSdk 36 |
| G8 | 16 KB page size (native code, API 35+, deadline 2027-02-01) | policy | prospective | Capacitor Android has no custom native code; plugins may ship .so files | verify with APK Analyzer/zipalign -P 16 at packaging | submit | eng | zipalign check passes |
| G9 | Personal account closed test: 12 testers × 14 days before production | policy | yes if the account was created after 2023-11-13 (owner fact unknown) | none | recruit 12 testers; 14 continuous days; then apply for production access | submit (calendar) | owner | Production access granted |
| G10 | Developer account verification (legal name/address, public email) | policy | yes | not enrolled (no evidence) | enroll ($25), verify identity | proof | owner | Console active |
| G11 | Permissions and photo/file access | policy | yes | Web file inputs only; Capacitor uses system pickers (no READ_MEDIA_* needed for picker-based access) | keep picker-based access; declare camera only if the camera plugin is used | beta | eng | Manifest audit |
| G12 | Content rating questionnaire (UGC, user interaction, sharing location none) | policy | yes | UGC + messaging; no location | answer truthfully | submit | owner | Rating saved |
| G13 | App access instructions for reviewers | policy | yes | none | reviewer fixture credentials | submit | eng + owner | App access section filled |

Google verdict today: **not submittable** — no binary, child-safety declaration items missing, deletion web path and purge completion incomplete, block enforcement gaps, closed-test calendar likely applies. Strong: report/block/terms-acceptance flows, Data-safety facts are simple (no ads/tracking SDKs).

## Mobile data and SDK disclosure deltas (both stores)

| Data / SDK | Today (web) | Added by the app | Disclosure impact |
|---|---|---|---|
| Push tokens (APNs/FCM) | none | device token per install (R-024 push work) | Identifiers → app functionality; retention until logout/deletion |
| Device identifiers / crash logs | browser UA in logs | native crash logs (platform) and JS error intake with app version | Diagnostics; declare if collected |
| Photos / camera | file input | system picker / camera plugin | permission strings (NSPhotoLibraryUsageDescription, NSCameraUsageDescription) |
| Google/Discord OAuth | web redirect | system browser flow | unchanged sharing; add Apple |
| Capacitor SDK | — | listed SDK | privacy manifest + signature (Apple) |
| AI-assisted Verse setup | text sent to OpenAI/Anthropic | same | must be in the in-effect Privacy Policy (R-014) |
| Analytics/ads | none | none | keep none (simplest labels) |

## Operational requirements code cannot prove

- Reviewer/demo account fixture with seeded memberships, kept outside production moderation.
- A named child-safety contact and a published standards URL (Google).
- Response commitments for reports ("timely responses") — no support schedule is assumed; state what is true.
- DMCA designated agent (unverified per docs/reports/user-media-copyright-2026-09-10).
- Developer program enrollments, identity verification, Mac/Xcode 26 access, physical iOS and Android devices, 12 closed testers.
- Legal wording approvals (AI transfer, deletion path, mobile addendum) and the decision whether to activate Terms r5 / Privacy r6.
