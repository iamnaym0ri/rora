# Store readiness — what is required, what Rora does, what is left

Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.

Every requirement below was read from the official page on **September 23,
2026** and the source URL is given. Requirements move; re-read them before
submitting. Where a widely-repeated "requirement" turned out not to be in the
published text, it is marked — an unsourced rule is not a rule, and building to
one wastes effort that a real one needs.

**Evidence tiers.** `source` = the code exists and was read. `local` = exercised
on this host against real handlers or a browser. `artifact` = read out of the
built APK/AAB. `absent` = not implemented. `owner` = a decision or an account
action nobody but the account holder can take. Nothing here is device-verified;
that is Phase 8.

---

## 1. Apple

| # | Requirement | Source | Rora today | Evidence | Remaining |
| --- | --- | --- | --- | --- | --- |
| A1 | Built with Xcode 26+ / iOS 26 SDK. In force since 2026-04-28. | [upcoming-requirements](https://developer.apple.com/news/upcoming-requirements/) | iOS project targets iOS 15 deployment, SPM-pinned Capacitor 8.5.2. Never compiled. | source | **Mac + Xcode 26.** Phase 8. |
| A2 | iOS 13+ deployment target. In force since 2026-09-09. | same | `IPHONEOS_DEPLOYMENT_TARGET = 15.0`. | source | Satisfied. |
| A3 | Privacy manifest with `NSPrivacyTracking`, `NSPrivacyTrackingDomains`, `NSPrivacyCollectedDataTypes`, `NSPrivacyAccessedAPITypes`. | [app-privacy-configuration](https://developer.apple.com/documentation/bundleresources/app-privacy-configuration) | **Written this phase.** `ios/App/App/PrivacyInfo.xcprivacy` now declares all four keys, 8 collected data types and the FileTimestamp reason. | source | Xcode's aggregated privacy report at archive time is the only check that sees the compiled SPM dependency. Phase 8. |
| A4 | Required-reason APIs declared with an approved reason. | [required-reason-api](https://developer.apple.com/documentation/BundleResources/describing-use-of-required-reason-api) | `FileTimestamp` / `C617.1` only — `@capacitor/filesystem` reads modification dates for files the app wrote. UserDefaults, DiskSpace, SystemBootTime and ActiveKeyboards are **deliberately not declared**: a search of every shipped plugin's Swift source found no use. | source | If the archive's report names a category, add it **with the reason that matches the actual call**. Do not paste an approved code to clear a warning. |
| A5 | Listed third-party SDKs must ship a privacy manifest, and a signature when used as a binary dependency. | [third-party-SDK-requirements](https://developer.apple.com/support/third-party-SDK-requirements/) | **Capacitor and Cordova are both on Apple's list.** `@capacitor/ios` ships `PrivacyInfo.xcprivacy` for both `Capacitor` and `CapacitorCordova`. The six plugins are not listed SDKs and ship none, which is correct. | source | Verify the resolved SPM package's signature at archive time. Phase 8. |
| A6 | 5.1.1(v): account deletion offered **within the app**; deactivation alone is insufficient; covers shared UGC. | [offering-account-deletion](https://developer.apple.com/support/offering-account-deletion-in-your-app/) | Settings → Delete account. Reauthenticates by password, or by emailed code for provider-only accounts. 30-day recovery, then `purge_account_database_v2` walks a 102-entry manifest. Deactivation exists and is a separate, clearly-labelled thing. | local | **The purge cannot complete unattended** — see §3, D-1. |
| A7 | 1.2: filter objectionable material; report mechanism with timely responses; block abusive users; published contact. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) (§1.2, §1.5) | Report: profile, individual DM, Verse DM and Verse chat messages — all four already live — **and now Main posts, comments and replies**, which had no caller at all. Block and restrict via `user_blocks`. Contact published at `/contact`. Moderation queue and appeals in the admin portal. Hard-policy reasons escalate without a threshold. | source, local | Filtering — see §3, D-2. |
| A8 | The 24-hour action expectation and the EULA no-tolerance clause. | **Not in the published guideline.** Found only in App Review's rejection template, quoted in a developer post on Apple's forum. | Terms prohibit the conduct; no stated SLA. | — | Treat as real anyway: add the clause and an SLA the operator can meet. Owner. |
| A9 | 4.8 **Login Services** — a third-party login for the primary account requires an equivalent option limiting collection to name and email, allowing a private email, and not collecting interactions for ads. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) (§4.8) | Google and Discord are live. Apple's routes are fully written but **inert**: `appleStorageReady()` probes `oauth_identities.provider_refresh_token_enc`, the migration is unapplied, so `/auth/providers` answers `apple: false`. | source | **Blocking.** Apply `TRACK_B_2026-09-22_apple_revocation_token.sql`, register the Apple Services ID and key, set `VITE_AUTH_APPLE_ENABLED=1`. Owner + shared review. Note the exception is "**exclusively** your own systems" — email/password plus Google does not qualify. |
| A10 | Age rating questionnaire, new tiers, **social-media questions required from September 2026**. | [news/tlur8uvi](https://developer.apple.com/news/?id=tlur8uvi), [age-ratings](https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/) | Signup minimum is 16, enforced in `shared/auth/birthdayPolicy.js` and re-read on every authenticated request. | local | **Owner, and urgent.** Answer the social-media questions; expect the Social Media descriptor and the Time Allowance category. UGC alone does not calculate to 16+ — use *Override to Higher Age Rating*, which ASC makes mandatory when the EULA sets a higher minimum. |
| A11 | 5.1.4: an app that can share a minor's personal information needs a privacy policy and children's-privacy compliance. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) | 16- and 17-year-olds get protective defaults: friends-only profile and DMs, friends-of-friends requests, personalisation off (`agePrivacyDefaults.js`). Policy published at `/privacy`. | source | Confirm the in-effect policy text covers it — see §3, D-4. |
| A12 | `ITSAppUsesNonExemptEncryption`. | [complying-with-encryption-export-regulations](https://developer.apple.com/documentation/Security/complying-with-encryption-export-regulations) | **Set to `false` this phase**, on the evidence that the app links no proprietary crypto: platform TLS and WebRTC DTLS-SRTP only. | source | **Owner confirmation.** It is an export statement, and it is theirs to make. A BIS year-end self-classification report may still apply. |
| A13 | App Privacy disclosure. | [app-privacy-details](https://developer.apple.com/app-store/app-privacy-details/) | Drafted, evidence-linked, in [phase7-data-and-disclosures](phase7-data-and-disclosures.md). | source | Owner enters it in App Store Connect. |
| A14 | 1.3 Kids Category. | [review guidelines](https://developer.apple.com/app-store/review/guidelines/) | Not applicable and deliberately avoided; it is only offered at 4+/9+ and the selection cannot be undone after approval. | — | Do not select it. |

## 2. Google Play

| # | Requirement | Source | Rora today | Evidence | Remaining |
| --- | --- | --- | --- | --- | --- |
| G1 | Target API 36 for new submissions. Gate passed 2026-08-31. | [target-sdk](https://support.google.com/googleplay/android-developer/answer/11926878) | `targetSdkVersion = 36`, `compileSdk 36`, min 24, AGP 8.13.0, Gradle 8.14.3, JDK 21. | artifact | Satisfied. |
| G2 | 16 KB page size for any app shipping native code. | [page-sizes](https://developer.android.com/guide/practices/page-sizes) | **Verified, satisfied.** One `.so` ships — `libdatastore_shared_counter.so`, pulled in transitively by firebase-messaging → androidx.datastore — in four ABIs. Every PT_LOAD segment is `0x4000`, and each is stored uncompressed at a 16384-aligned offset in the APK. | artifact | Keep it verified: `scripts/mobile/verifyArtifact.mjs` asserts both on every release build. |
| G3 | Data safety form. | [data-safety](https://support.google.com/googleplay/android-developer/answer/10787469) | Drafted in [phase7-data-and-disclosures](phase7-data-and-disclosures.md), using Google's definitions rather than Apple's. TLS does **not** make data uncollected; only end-to-end encryption does, and Rora has none. | source | Owner enters it. |
| G4 | Account deletion: an in-app path **and** a web resource that is functional, prominent, names the app or developer, and does not send the user back to the app. | [account-deletion](https://support.google.com/googleplay/android-developer/answer/13327111) | In-app path in Settings. **`/delete-account` written this phase**: public, gate-exempt, names Joshua Nyamori and Rora, and gives an email request route for someone who cannot sign in. Deliberately no unauthenticated deletion endpoint — see §4. | local (rendered signed-out, 316 words, both routes present) | Publish the URL and enter it in the Data safety form. Owner. |
| G5 | Child Safety Standards: published standards, in-app mechanism, CSAM handling, NCMEC process, designated contact. Applies to every Social-category app. | [CSAE policy](https://support.google.com/googleplay/android-developer/answer/9878809) | **`/child-safety` written this phase**: prohibits CSAE explicitly, names the in-app report route, states the removal and NCMEC-reporting position, links cybertip.org, names Rora and the operator. | local | **Blocking, and owner-only.** Name the child safety point of contact in Play Console, and establish the NCMEC reporting process before certifying. The page deliberately does **not** name a contact, because inventing one would be a public commitment to a capability nobody has. |
| G6 | UGC: report content, report users, block users, all in-app; terms accepted before uploading. | [UGC policy](https://support.google.com/googleplay/android-developer/answer/9876937) | Report user ✔, block user ✔, report a message ✔ (already live for Main DM, Verse DM and Verse chat). **Report a post or a comment — added this phase**; those two subject types had no caller. Terms acceptance is a hard gate: `requireAuth` answers 403 `legal_acceptance_required` until both current documents are accepted. | source, local | Filtering — see §3, D-2. |
| G7 | Play App Signing; upload key is self-generated. | [play app signing](https://support.google.com/googleplay/android-developer/answer/9842756) | No keystore exists, by design. The release build produces a genuinely unsigned artifact and `RORA_REQUIRE_SIGNING=1` turns that into a build failure. | artifact | Owner generates an RSA 2048+ upload key valid past 2033-10-22. |
| G8 | Quantum-ready hybrid signing gives **three** key fingerprints, all of which must be registered with API providers and in `assetlinks.json`. | [play app signing](https://support.google.com/googleplay/android-developer/answer/9842756) | **`associations.mjs` now takes a list** of fingerprints and de-duplicates them; it took exactly one before. | source | Owner copies all three from Play Console. Registering one is the failure that looks like a routing bug: App Links stop verifying on whichever devices got the other signature. |
| G9 | Closed test: 12 testers, opted in continuously for 14 days, for personal accounts created after 2023-11-13. | [closed testing](https://support.google.com/googleplay/android-developer/answer/14151465) | Not started, and correctly not started here. | — | **This sets the earliest possible submission date.** 14 continuous days plus up to 7 days' review. No Google page affirmatively exempts organization accounts; an organization account needs a D-U-N-S number with its own lead time. Owner decides account type first. |
| G10 | App Links verification. | [page-sizes / app links](https://developer.android.com/training/app-links/verify-android-applinks) | `autoVerify="true"` on `${trialLinkHost}`, which defaults to the reserved `mobile-trial.invalid`. Verification cannot succeed until a real host serves `assetlinks.json`. | source | `RORA_LINK_HOST` at build time plus the served file. Owner. |

## 3. Decisions the owner has to make

Each of these is a real product or legal choice. Concrete options are given so
the decision can be made rather than researched again.

**D-1 — Account deletion cannot complete unattended.**
`accountCleanupService.js:19-30` refuses to purge until an `account_copy_reviews`
row records a completed copy inventory, and `assert_admin_erasure_ready_v1`
requires a staff-note and audit review. Both raise rather than proceed. After
day 30 the account stays hidden and the sweep retries indefinitely. Apple
accepts asynchronous deletion *if the timeline is stated and completion is
confirmed*, so this is not automatically a rejection — but "30 days" published
against an unbounded manual step is a promise the code cannot keep.
*Options:* (a) commit to performing the review inside a stated window and
publish that window; (b) automate the copy-inventory review for accounts with
no retained copies, leaving the manual path for the ones that have them;
(c) publish a longer, honest timeline. **(b) is the recommendation** — it makes
the common case complete on its own and keeps the gate where it matters.

**D-2 — There is no content-filtering mechanism.**
Both stores require filtering objectionable material from being posted. Rora's
enforcement is entirely reactive: report, review, remove. A `feed.showSensitive`
toggle and a blur renderer exist, but nothing ever marks anything sensitive —
`verseService.js:5278` hardcodes `sensitive: false`, there is no column, and no
composer control. The toggle is a control over a signal that does not exist.
*Options:* (a) ship an author-applied content warning: a `sensitive` column, a
composer control, and the existing blur — small, honest, and makes the existing
toggle mean something; (b) add automated screening on upload, which is a
provider decision with cost and accuracy trade-offs; (c) submit with reactive
moderation only and argue timeliness. **(a) is the recommendation**, and it is
the smallest thing that turns an existing dead control into a real one.

**D-3 — Mature content and the age rating.**
Rora has historically allowed marked mature content at a 16+ signup minimum.
With D-2 unresolved there is no marking, so there is nothing to gate and
nothing to disclose accurately. Apple's questionnaire and Play's content rating
both ask. Answering "no mature content" while permitting it in the Terms would
be false; answering "yes" without a filter invites a rejection under 1.2.
**Resolve D-2 first; the rating answer follows from it.** No reviewer-only
behaviour and no post-review content switch — both are grounds for removal.

**D-4 — The in-effect Privacy Policy does not mention OpenAI.**
Carried from earlier work: only the parked r6 revision discloses the AI
processing, and `activationAllowed` is `false` with 10 of 14 prerequisites
unmet, so the served pair remains 2026-03-12 / 2026-09-05. Both stores require
the disclosed policy to match actual behaviour.
*Options:* (a) close the remaining prerequisites and activate the reviewed
pair; (b) publish a narrower amendment covering the processing only.
Either way this is the legal owner's call, and **Phase 7 changed no policy
text, no selection and no activation flag.**

**D-5 — Google Fonts on every cold launch.**
`index.html` loads ten font families from `fonts.googleapis.com` /
`fonts.gstatic.com`, and the native build does not strip them. Every launch
discloses the device's IP and User-Agent to Google before the person has done
anything, it is a startup dependency on a network the app may not have, and it
is a known GDPR sore point. It must be disclosed if it stays.
*Recommendation:* self-host the font files in the bundle. It is a contained
build change, it removes a third-party disclosure entirely, and it makes cold
launch work offline. Not done here: it touches the shared web build and is not
a distribution-blocking defect.

**D-6 — `i.pinimg.com` as the default profile image.**
`profileDefaults.js` hotlinks Pinterest's CDN for the fallback avatar. Every
profile render without a picture is a request to a third party, and the asset is
not rights-cleared for this use. *Recommendation:* bundle a local default.
Small, and it removes both a disclosure and a dependency.

**D-7 — LiveKit has no client-side origin allow-list.**
`useLiveKitRoom.js` connects to whatever `wsUrl` the backend returns, validating
only that the string is non-empty. The backend is the authority and the value
comes from `LIVEKIT_URL`, so this is defence in depth rather than a live hole —
but the disclosure needs the actual production value named, and the client
should refuse an unexpected origin.

**D-8 — The Main composer is not mounted.**
`src/main/composer/` — the overlay, its steps, its hooks — has **zero inbound
references anywhere in `src/`**. `MainComposerOverlay` is the only consumer of
`useComposerState` and `useContentCreate`; nothing renders it. `composerOpen` is
set in `MainContext` and read by no renderer, and the "Create on Main" control
at `OverviewSection.jsx:4410` leads nowhere. It is tree-shaken out of the
shipped bundle entirely: `draft:main-composer:1` does not appear in
`dist-mobile`.

This matters twice over. A reviewer looking for "how do I post" on Main will not
find it, and Phase 6 reported the Main composer as a connected durable-draft
surface with a browser proof — that proof exercised the component, not the app.
*Options:* (a) mount it, if it is finished; (b) remove the dead control and the
dead directory, and say posting happens inside a Verse. **Decide before the
listing copy is finalised** — the draft already avoids claiming Main posting for
this reason.

**D-9 — Giphy is a direct third-party flow.**
The GIF search is proxied server-side, which makes it easy to assume the whole
feature is. It is not: the picker renders thumbnails straight from
`media*.giphy.com`, and choosing a GIF fetches its bytes from Giphy in the
browser. Giphy sees the device's IP and User-Agent whenever the picker is
opened. It is disclosed in the inventory; the in-effect Privacy Policy should
name it. *Recommendation:* proxy the media through the existing gateway as the
search already is, or disclose it explicitly. Same shape as D-5 and D-6.

**D-10 — iPad.**
`TARGETED_DEVICE_FAMILY = "1,2"` claims iPhone and iPad. Apple will require
iPad screenshots and will review the app on an iPad, and no layout work has been
done or tested for one. *Options:* (a) set it to `"1"` and ship iPhone-only;
(b) keep iPad and budget the layout and screenshot work. **(a) is the
recommendation** for a first submission.

**D-11 — Two unused iOS purpose strings.**
`NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription` are
declared, and nothing in the app reads or writes the Photos library — capture is
`CameraSource.Camera` with `saveToGallery: false`, and file selection uses the
document picker. Remove them, or keep them deliberately for a planned path.

**D-12 — Age assurance in regulated regions.**
Apple requires an age check in Texas, Brazil, Australia, Singapore, Utah and
Louisiana, through the Declared Age Range API. There is no web equivalent; it
needs a native plugin bridge. *Options:* (a) build the bridge; (b) exclude
those regions at launch. The launch region list is an owner decision and no
region has been selected.

## 4. What Phase 7 deliberately did not build

**An unauthenticated deletion endpoint.** The obvious reading of Play's web
requirement is a delete button on a web page. That is an endpoint that destroys
accounts with whatever check is bolted on afterwards. Google's own policy
accepts "a customer service email or a form they can submit a request through",
and Rora already has a deletion flow that reauthenticates properly. The page
uses the accepted mechanism and invents no new way to delete a stranger's
account.

**An appointed child safety contact.** Play requires a named individual.
Naming one is a decision about a real person with the authority to speak for
the operator. The page states what Rora does and does not name a contact.

**Any legal text, selection or activation change.** The catalog's `current`
pair, `intendedSelection`, `requirements` and `activationAllowed` are untouched.
`scripts/checkLegalRelease.mjs` still reports exactly the four known activation
issues and no `source_mismatch`.

**Monetization.** There is none in the codebase — no payment SDK, no IAP, no
entitlement check, no paid tier. The listing drafts say the app is free, because
it is. Nothing speculative was added to make a form easier to answer.
