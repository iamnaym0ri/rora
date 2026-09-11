# Store policy sources (fetched 2026-09-11, UTC)

Each entry records the primary source, the sections used, and the sentences relied on. Recheck before submission; reviewer decisions remain Apple's/Google's.

## Apple

- **App Store Review Guidelines** — https://developer.apple.com/app-store/review/guidelines/ (no "last updated" date shown on the page).
  - 1.1 Objectionable Content (1.1.1–1.1.7).
  - 1.2 User-Generated Content: "must include: a method for filtering objectionable material from being posted; a mechanism to report offensive content and timely responses to concerns; the ability to block abusive users from the service; published contact information so users can easily reach you."
  - 2.1(a) App Completeness: final versions, tested on-device, "include demo account info and enabled back-end services".
  - 2.5.2: apps "may not download, install, or execute code which introduces or changes features or functionality".
  - 4.2 Minimum Functionality: "elevate it beyond a repackaged website".
  - 4.7 Mini apps/plug-ins: HTML5/JS mini apps allowed with filtering/reporting (4.7.1), no native API exposure without permission (4.7.2), consent per instance (4.7.3), index with universal links (4.7.4), age identification (4.7.5).
  - 4.8 Login Services: apps using third-party/social login for primary account setup "must also offer" an equivalent option that limits data collection to name and email, allows keeping the email private and does not collect interactions for advertising without consent; exception when the app exclusively uses its own account system.
  - 5.1.1(v): "you must also offer account deletion within the app"; mechanism to revoke social network credentials from within the app.
  - 5.1.2(i): disclose sharing with third parties "including third-party AI".
- **Offering account deletion in your app** — https://developer.apple.com/support/offering-account-deletion-in-your-app/ — effective June 30, 2022; deactivation-only insufficient; delays acceptable if the user is told how long and receives confirmation; identity verification steps acceptable; if a website is needed, link directly to it; Sign in with Apple token revocation via REST API.
- **Third-party SDK requirements** — https://developer.apple.com/support/third-party-SDK-requirements/ — privacy manifests and signatures required for listed SDKs; **Capacitor and Cordova are on the list**; React Native, axios, livekit, ogl, lucide, react-router are not.
- **Upcoming requirements** — https://developer.apple.com/news/upcoming-requirements/ — "Since April 28, 2026 — Apps uploaded to App Store Connect must be built with Xcode 26 or later using an SDK for iOS 26…"; updated age-rating questions since January 31, 2026; EU DSA trader status required for EU distribution.
- **App privacy details** — https://developer.apple.com/app-store/app-privacy-details/ — 14 data categories; "collect" = transmitted off device and accessible longer than needed for the request; SDK data must be declared; "Data collected via web traffic must be declared, unless you are enabling the user to navigate the open web."

## Google Play

- **User Generated Content** — https://support.google.com/googleplay/android-developer/answer/9876937 — require accepting terms before creating UGC; define objectionable content; "in-app system for reporting and blocking objectionable UGC and users"; act on violations; DM apps must provide in-app blocking; incidental sexual content only behind filters requiring two user actions with children excluded.
- **Child Safety Standards (Social/Dating)** — https://support.google.com/googleplay/android-developer/answer/14747720 — applies to the Social category; "The presence or absence of child users in your app is irrelevant to this policy." Requirements: published child safety standards (globally accessible, mentions CSAE, references the app/developer), in-app feedback mechanism, CSAE standards, CSAM handling per law, designated child safety point of contact in Play Console.
- **Account deletion** — https://support.google.com/googleplay/android-developer/answer/13327111 — prominent in-app path; a web link where users can request deletion "without sending the user back to the app"; delete data declared in Data safety; retention allowed for security/fraud/regulatory reasons if disclosed; declared in the Data safety form.
- **Target API level** — https://developer.android.com/google/play/requirements/target-sdk — "Starting August 31 2026: New apps and app updates must target Android 16 (API level 36) or higher"; extension to November 1, 2026 on request.
- **16 KB page sizes** — https://developer.android.com/guide/practices/page-sizes — applies to apps with native code targeting API 35+; "Starting February 1, 2027, if your app updates don't support 16 KB memory page sizes, you won't be able to release these updates"; Java/Kotlin-only apps already compatible.
- **App testing requirements (personal accounts)** — https://support.google.com/googleplay/android-developer/answer/14151465 — personal accounts created after November 13, 2023 must run a closed test with "a minimum of 12 testers who have been opted in continuously for at least 14 days" before applying for production access.
- **Developer account verification** — https://support.google.com/googleplay/android-developer/answer/13634888 — legal name/address kept current; developer email shown publicly (phone only for organizations/Korea); identity documents; applies to accounts created from August 31, 2023.
- **Data safety** — https://support.google.com/googleplay/android-developer/answer/10787469 — declare collection/sharing across categories including via SDKs and webviews; security practices (encryption in transit, deletion request mechanism); "You alone are responsible for making complete and accurate declarations."

## Security references pinned

- OWASP ASVS 5.0.0 — V3 (web frontend/CSP), V6 (authentication), V7 (session management), V8 (authorization), V12 (secure communication), V16 (security logging), V17 (WebRTC) used as the control vocabulary.
- OWASP API Security Top 10 (2023) — API1 BOLA, API2 broken authentication, API3 property-level authorization, API4 unrestricted resource consumption, API5 function-level authorization, API8 security misconfiguration, API10 unsafe consumption of APIs.
- OWASP MASVS 2.x / MASTG — MASVS-STORAGE, MASVS-AUTH, MASVS-NETWORK, MASVS-PLATFORM applied prospectively to the Capacitor route (no native binary exists today).
