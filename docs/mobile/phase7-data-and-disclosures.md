# Data, SDKs and store disclosures

Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.

This is the inventory the store forms are filled in from, reconciled against
actual source rather than against the previous inventory. Every row names where
the behaviour lives, so a reviewer can disagree with a specific line instead of
with the document.

Apple and Google define their terms differently and the two drafts below are
written separately on purpose. Google: **"'Collect' means transmitting data from
your app off a user's device"**, and transport encryption does not change that
answer — only end-to-end encryption does, and Rora has none. Apple's "linked"
turns on whether identifiers were stripped before collection, and its "tracking"
is specifically about third-party data for advertising or a data broker. A
service-provider transfer is neither automatically sharing nor automatically
tracking.

## 1. What leaves the device, and where it goes

| Data | Purpose | Where it goes | Linked to account | Retention and deletion | Where in source |
| --- | --- | --- | --- | --- | --- |
| Email address | Sign-in, account recovery, deletion reauthentication for provider-only accounts | Rora backend | Yes | Held with the account; purged on deletion | `rora` table; `DELETION_MANIFEST` |
| Display name, username, profile picture | The profile other people see | Rora backend | Yes | Same | `rora`, `profiledata` |
| Date of birth | Enforce the 16+ minimum; derive the age band that sets protective defaults for minors | Rora backend | Yes | Same; the derived band is re-checked daily | `shared/auth/birthdayPolicy.js`, `ageDerivativeRecheck.js` |
| Provider identifier (Google, Discord, Apple) | Sign-in | Rora backend; the system browser reaches the provider directly | Yes | Purged on deletion. The Apple refresh token, once its migration is applied, is sealed and used once at purge to call Apple's revoke endpoint | `oauth_identities`, `appleRevocationService.js` |
| Posts, comments, messages | The product | Rora backend | Yes | Purged on deletion; a message purge removes the sender's side of a thread | `rora_posts`, `rora_comments`, `main_messages` |
| Photos and videos the person chooses to share | The product | Rora backend and its media plane | Yes | Purged on deletion | Phase 4 transport |
| Call audio and video | Real-time calls | **A LiveKit SFU, directly from the device**, not through the Rora backend | Yes, by room | Relayed; Rora stores none. The deployment's own retention is a configuration fact this app cannot see | `useLiveKitRoom.js`; server `LIVEKIT_URL` |
| Verse impression and interaction events | Platform growth figures, rolled up nightly | Rora backend | Yes | Existing telemetry retention | `verseEvents.js` → `/rora/main/verses/event` |
| Push installation id and provider token | Deliver notifications | Installation id to the Rora backend; **the provider token never leaves the backend** — it is sealed at rest and Rora, not the device, talks to APNs and FCM | Yes, while attached | 90-day attachment TTL; detached when deletion is requested; purged at deletion | `pushInstallationModel.js`, `DELETION_MANIFEST` |
| Reports about other people | Safety | Rora backend | Kept with the reporter's identity removed after their account is deleted | Moderation retention | `content_reports`, `DISPOSITION.ANONYMISE` |
| GIF browsing and selection | Sending a GIF in a message | **Giphy's CDN, directly from the device.** The search itself is proxied by the Rora backend (`gifProxyService.js`), but the picker renders `<img src={gif.previewUrl}>` straight from `media*.giphy.com`, and choosing one fetches the bytes from Giphy in the browser before uploading them to Rora | Not linked by Rora; Giphy sees the device | Giphy's own | `GifPickerModal.jsx:184`, `gifProviderClient.js`, `mediaContract.js:272-278` |
| IP address and User-Agent | Unavoidable consequence of making requests | Rora backend; **and Google, on every cold launch**, because the app loads ten font families from `fonts.googleapis.com`/`fonts.gstatic.com`; **and Giphy, whenever the GIF picker is opened or a GIF renders**; and Pinterest's CDN for the default profile image | Not linked by Rora | Operational logs | `index.html`; `GifPickerModal.jsx`; `profileDefaults.js` |

### Stays on the device

None of these is transmitted. They are listed because a data inventory that
only lists transmissions cannot answer "what is on my phone".

| Store | Holds | Bounds and clearing |
| --- | --- | --- |
| `rora.recovery.v1` | Authored draft text, submission intents, attachment *descriptors* (name, type, size, digest) — never file bytes, credentials, signed URLs, conversations or feed caches | 7 days since last save, 50 rows, 768 KiB; cleared on logout and account change |
| `rora.push.taps.v1` | Opaque event and binding ids with a processing status | 50 rows; 24h pending, 5 min completed. Not a read receipt |
| `rora.push.installation.v1` | The server-minted installation UUID only. **No device token is ever stored client-side** | Cleared on account reset |
| `rora.theme`, `rora.displayScale` | Appearance choices | Per device |
| `rora.main.recent-searches.v1:<userId>` | Recent search strings | Per device, per account |
| `rora:signup:register:draft*` | An in-progress signup form, including registration details | Cleared when signup completes |
| Camera captures and exported attachments | Files the person chose to capture or export | App cache namespace, wiped on init and on account reset; an exported copy handed to the OS is outside Rora's reach |

There is no IndexedDB, no `document.cookie` writing, and no Capacitor
Preferences plugin. Everything above is Web Storage inside the WebView origin.

## 2. SDKs, and what they actually do

Runtime dependencies only; dev dependencies do not ship.

| Package | Version | What it does here | Data behaviour |
| --- | --- | --- | --- |
| `@capacitor/core`, `/android`, `/ios` | 8.5.2 | The native shell | No collection of its own |
| `@capacitor/app` | 8.1.1 | Lifecycle and `appUrlOpen` | None |
| `@capacitor/browser` | 8.0.4 | System browser for OAuth and external links | The browser reaches the provider with the device's IP and existing cookies |
| `@capacitor/camera` | 8.0.2 | Capture, `saveToGallery: false` | Image stays in the app cache until sent or cleaned |
| `@capacitor/filesystem` | 8.1.3 | Staging explicit exports | Writes only under the app's own cache namespace |
| `@capacitor/push-notifications` | 8.1.2 | Registers for APNs/FCM | Yields the provider token, which goes to the Rora backend and no further |
| `@capacitor/share` | 8.0.2 | OS share sheet | Hands a validated canonical link, or a file the person downloaded, to an app they choose |
| `axios` | 1.18.0 | HTTP to the Rora backend | — |
| `livekit-client` | 2.17.2 | WebRTC calls, in the WebView | Opens a WebSocket and a media session **directly to the SFU** |
| `react`, `react-dom`, `react-router`, `lucide-react`, `ogl`, `react-hot-toast` | — | UI | No network |

**There is no analytics, crash-reporting, advertising or attribution SDK.** A
scan of the whole lockfile for the usual names returns nothing. None was added
to make a disclosure form easier to fill in.

**Native libraries that ship:** exactly one — `libdatastore_shared_counter.so`,
in four ABIs, pulled in transitively by `firebase-messaging` →
`androidx.datastore`. Verified 16 KB-aligned in the built artifact.

**Apple's listed SDKs:** Capacitor and Cordova are both on Apple's mandatory
privacy-manifest list. `@capacitor/ios` ships `PrivacyInfo.xcprivacy` for both.
The six plugins are not listed SDKs and correctly ship none. `IONFilesystemLib`
resolves at SPM install time and cannot be inspected from this tree — check it
when the archive is built.

## 3. Permissions, and when they are asked for

| Permission | Asked when | Never asked |
| --- | --- | --- |
| Notifications | Only from the explicit control in Settings (`SettingsPush.jsx`). `syncPush()` never prompts | At launch |
| Camera | The person taps Camera in the attachment sheet, or enables video in a call | — |
| Microphone | Joining a call. Video is off by default | — |
| Photos and files | **Never requested.** The OS document/photo picker grants access per selection; the app neither copies nor deletes the original | — |

`READ_MEDIA_*`, `WRITE_EXTERNAL_STORAGE`, location, contacts and calendar are
absent from the manifest and from the plist.

**Two iOS purpose strings are declared for an API the app never calls.**
`NSPhotoLibraryUsageDescription` and `NSPhotoLibraryAddUsageDescription` are in
`Info.plist`, but `devicePicker.js` calls `Camera.getPhoto` only with
`CameraSource.Camera` and `saveToGallery: false`, and file selection goes
through the document picker, which needs no purpose string. Nothing reads or
writes the Photos library. Apple does not reject for an unused string, but a
purpose string for a permission that is never requested is the kind of thing a
reviewer asks about. Either remove them, or keep them deliberately for a
planned Photos path and say which — an owner decision, not a build one.

---

## 4. Draft — Apple App Privacy

Enter in App Store Connect. **Data Used to Track You: none.** There is no
advertising, attribution or data-broker flow.

| Category / type | Linked | Purposes | Basis |
| --- | --- | --- | --- |
| Contact Info → Email Address | Yes | App Functionality | Account identity |
| Contact Info → Name | Yes | App Functionality | Display name |
| Identifiers → User ID | Yes | App Functionality | The account |
| Identifiers → Device ID | Yes | App Functionality | The push installation and its provider token |
| User Content → Photos or Videos | Yes | App Functionality | Uploaded media |
| User Content → Audio Data | Yes | App Functionality | Call media relayed via the SFU. Declared because this app cannot prove that deployment's retention |
| User Content → Other User Content | Yes | App Functionality | Posts, comments, messages, profile |
| Usage Data → Product Interaction | Yes | Analytics, App Functionality | Verse impression and interaction events |
| Other Data → Other Data Types | Yes | App Functionality | Date of birth, for the age minimum and minor defaults |

**Not declared, and why.** Location, Contacts, Health, Financial, Purchases,
Browsing History, Diagnostics, Surroundings, Body, Search History: no code
collects them. Search strings are sent to answer a search and the history is
kept only on the device. Sensitive Info: Rora does not solicit it, and with no
content-marking mechanism (see `phase7-store-readiness.md`, D-2) there is no
sensitivity signal to report.

The bundled `PrivacyInfo.xcprivacy` carries the same set, plus
`NSPrivacyTracking false`, an empty `NSPrivacyTrackingDomains`, and the single
required-reason declaration `NSPrivacyAccessedAPICategoryFileTimestamp` /
`C617.1`. The App Privacy form and the manifest must keep saying the same
thing; if the archive's aggregated report adds a category, update both.

## 5. Draft — Google Play Data safety

Google's definitions, not Apple's. Everything below is **collected** because it
is transmitted off the device. Nothing is **shared** with a third party in
Google's sense except where marked: a service provider acting on Rora's
instructions is exempt from "shared", and the font CDN receives no user data
Rora collected — it receives a request.

| Category → type | Collected | Shared | Optional | Purposes |
| --- | --- | --- | --- | --- |
| Personal info → Name | Yes | No | Required | App functionality |
| Personal info → Email address | Yes | No | Required | App functionality, Account management |
| Personal info → User IDs | Yes | No | Required | App functionality |
| Personal info → Other info (date of birth) | Yes | No | Required | App functionality, Fraud prevention and compliance |
| Photos and videos → Photos, Videos | Yes | No | Optional | App functionality |
| Audio → Voice or sound recordings | Yes | **Yes** — relayed by the LiveKit SFU | Optional | App functionality |
| Messages → Other in-app messages | Yes | No | Optional | App functionality |
| App activity → Other user-generated content | Yes | No | Optional | App functionality |
| App activity → App interactions | Yes | No | Required | Analytics, App functionality |
| Device or other IDs → Device or other IDs | Yes | **Yes** — the push token reaches Apple or Google as the delivery provider | Required | App functionality |

No row is added for Giphy, Google Fonts or the Pinterest CDN: those receive a
request from the device, not user data Rora collected and passed on. They are
disclosed in §1 and in the privacy policy because the device contacts them, and
they are the reason D-5, D-6 and D-9 exist.

**Security section:** data is encrypted in transit; users can request deletion
both in-app and at the public web resource; Rora follows the Families policy
where applicable. **Do not tick "data is not collected" on the strength of TLS** —
Google is explicit that only end-to-end encryption exempts, and Rora has none.

**Data deletion URL for the form:** the `/delete-account` route, on the
production domain the owner chooses.

**Audio, stated carefully.** Call media is relayed in real time and Rora
retains none of it. Google's ephemeral-processing exemption is narrow — in
memory, no longer than needed to service the request — and it is the SFU
deployment, not this app, that determines whether it applies. Declaring it is
the honest answer until the deployment's retention is confirmed. If it is
confirmed to retain nothing, the owner may revisit this row citing the specific
configuration.

## 6. What changed since the Phase 6 inventory

Phase 6 added seven stores and described them in its handoff. This phase
reconciled that list against source and found three things the earlier
inventory did not say:

1. **Google Fonts.** Ten stylesheet loads from `fonts.googleapis.com` on every
   cold launch, in the native bundle. It is a third-party disclosure and a
   startup dependency; see D-5.
2. **The Pinterest CDN default avatar.** A per-render third-party request from
   `profileDefaults.js`; see D-6.
3. **Verse impression events are transmitted**, not merely buffered locally.
   `rora.main.verses.impressions.v1` is a dedupe cache in front of a POST to
   `/rora/main/verses/event`. That is why Product Interaction / App interactions
   appears in both drafts above.
4. **Giphy.** The GIF search is proxied server-side, which is easy to mistake
   for the whole story — but the picker's thumbnails and the chosen GIF's bytes
   come straight from `media*.giphy.com` to the device. Found while drafting the
   listing, not while drafting this inventory, which is its own lesson about
   where an omission hides.

No policy text, legal selection or activation flag was changed. If the owner
accepts D-5 and D-6, the disclosures above lose two third-party rows.
