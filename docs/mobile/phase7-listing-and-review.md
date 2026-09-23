# Store listing and reviewer access — draft for the owner

**This is a DRAFT.** Nothing here has been submitted, and nothing here should be
submitted unchanged. Every string is a proposal the owner edits, approves or
replaces; every identifier in it is provisional; several fields are deliberately
left blank because only the account holder can fill them.

Phase 7, September 23, 2026. Branch `track-b/p7-distribution-preparation`.
Written against source in this worktree. Read
[phase7-store-readiness.md](phase7-store-readiness.md) first — it states what is
and is not implemented, and this document is only as true as that one.
Companion: [phase7-data-and-disclosures.md](phase7-data-and-disclosures.md) for
the privacy forms.

---

## 1. Status, and how to use this draft

### What this is

Listing copy, category and keyword proposals, URL field values, reviewer notes,
a screenshot plan and a reviewer-access plan. It is the text side of
submission. It is not a submission checklist — the requirement tables live in
`phase7-store-readiness.md`, and the blocking items there (A9 Apple login
services, A10 age rating, G5 child safety contact, G7 upload key, G9 closed
testing) are not restated as if this document could close them.

### The rule every line here follows

Only behaviour that exists in this repository is described. Where a claim would
have been attractive but unprovable, it was dropped rather than softened.
Specifically, this draft does **not** say that Rora works offline, that calls
continue in the background, that anything is end-to-end encrypted, that the app
is fast on any device, or that anything is powered by AI. It does not describe
Sign in with Apple, because that route is inert. It does not describe content
filtering or sensitivity controls, because there is no mechanism that marks
anything as sensitive.

### What the owner must change before anything is entered

| Field | Draft value | Why it cannot stand |
| --- | --- | --- |
| Bundle / application ID | `com.rorasocial.trial` | **Provisional.** `capacitor.config.ts:15`, `android/app/build.gradle:20`. A store ID is permanent once registered; choose it deliberately. |
| Display name on the device | `Rora Trial` | **Provisional.** `capacitor.config.ts:16`, `ios/App/App/Info.plist:16` (`CFBundleDisplayName`). It is the name under the icon, and it is not the store listing name. |
| Version / build | `1.0` / `1` | `android/app/build.gradle:23-24`, iOS `MARKETING_VERSION` / `CURRENT_PROJECT_VERSION`. Bind real numbers to the release artifact. |
| Domain for every URL field | none chosen | §6. No production host is named anywhere in this document, because none has been selected. |
| App icon and splash | Capacitor defaults still in the projects | `docs/mobile/README.md` records final icons and splash as later release work. Store assets (Apple 1024×1024, Play 512×512 and the 1024×500 feature graphic) do not exist. |
| Store listing name and subtitle | §2 options | Pick one. |
| Age rating answers | not entered | A10 in the readiness doc. The social-media questions are now required, and the 16+ minimum in the EULA forces *Override to Higher Age Rating*. |
| Child safety point of contact | deliberately absent | G5. `/child-safety` names no contact on purpose; Play Console demands one. |

### Things in this draft that are true but not yet device-verified

The listing describes voice calls in a message thread, which exist in source
(`rora-frontend/src/main/messages/components/MessageView.jsx:248-258`,
`main/messages/vc/`). No call has ever run on a phone —
`docs/mobile/device-evidence.md` lists it as an outstanding journey. If Phase 8
finds calls unusable, delete that sentence from both descriptions before
submitting. The same applies to push notifications: the code is complete, no
Firebase project or APNs key exists, and the descriptions therefore do not
promise notifications at all.

---

## 2. App name, subtitle, short description

Apple: name 30 characters, subtitle 30 characters. Play: title 30 characters,
short description 80 characters. Counts below are exact, measured on the strings
as written (an em dash is one character).

### Apple — app name (max 30)

| # | String | Chars | Note |
| --- | --- | --- | --- |
| A | `Rora` | 4 | Cleanest. Search visibility rests entirely on the subtitle and keywords. |
| B | `Rora: Communities` | 17 | Says what it is at a glance. Recommended if the name has no recognition yet. |
| C | `Rora — Your Communities` | 23 | Same idea, warmer, uses more of the budget than it earns. |

### Apple — subtitle (max 30)

| # | String | Chars | Note |
| --- | --- | --- | --- |
| A | `Communities, each its own` | 25 | Closest to the product's actual difference. |
| B | `A profile for every place` | 25 | Leads on subaccounts, the second real difference. |
| C | `Make yourself at home` | 21 | The approved landing narrative's own words ("Find it. Make it. Make yourself at home."). Warm, less informative. |

Recommended pairing: name **B**, subtitle **A**. Between them they say
"communities" once and "each its own" once, which is the whole pitch.

### Play — title (max 30)

| # | String | Chars |
| --- | --- | --- |
| A | `Rora` | 4 |
| B | `Rora: Communities` | 17 |
| C | `Rora — Communities & Verses` | 27 |

C uses a word ("Verses") nobody searching Play knows yet. Prefer B.

### Play — short description (max 80)

| # | String | Chars |
| --- | --- | --- |
| A | `Communities that each look their own way, and a profile for each one.` | 69 |
| B | `A social app made of Verses: communities with their own look and layout.` | 72 |
| C | `Join a community, start one, and be someone different in each of them.` | 70 |

A is recommended: it is the only one that needs no vocabulary the reader does
not already have.

---

## 3. Full description

Both stores allow 4000 characters. Both drafts are well inside that, on purpose
— a description nobody finishes is not longer, it is shorter.

### Apple — App Store description (2543 characters)

```
Rora is a social app made of Verses.

A Verse is a community, like a Discord server or a subreddit. The difference: each one gets its own look and layout, built for what it is about. A photo community can be a gallery wall. A writing group, a reading room. A friend group, a set of chat rooms.

THREE KINDS OF VERSE OPEN IN THIS APP
- Reader, for writing. Long pieces and chapters, in one of three reading layouts: Ink Archive, Reading Room or Broadsheet.
- Showcase, for finished visual work: Home Rail, Exhibition Promenade or Catalogue Cabinet.
- Channel Hub, for conversation in rooms and channels: Switchboard, Stage Forward Rail or Community Map.

A PROFILE FOR EACH PLACE
Joining a Verse gives you a subaccount there: a profile just for that community, with its own name, picture and bio. One Rora account holds them all. Overview lays them side by side, so you can see who you are in each place and jump straight in.

THE REST OF RORA
- Feed. New posts from every Verse you joined arrive in one stream. One tap takes you back inside.
- Messages. Direct messages and group threads, with photos, videos, GIFs and replies. Look Into collects the conversations inside your Verses. A thread can also start a voice call, with video you turn on yourself.
- Verse Hub. Every Verse you are in, and a library of public ones you can look inside before joining. Invite-only Verses need an invite from a member.
- Profile. Your subaccounts, your Verses, and what you have posted in them.
- Search for people and Verses, an inbox of what happened while you were away, and settings for who can reach you.

POSTING
Write up to 280 characters, or post up to six photos or videos. Choose who can see it and who can reply, add hashtags and mention people.

SAFETY AND CONTROL
Report an account, a post, a comment or a message, and say why. Block or restrict someone. Set your profile to public, friends or private, and choose who can message you and who can send friend requests. Accounts under 18 start with restricted audiences. Delete your account from Settings, with 30 days to change your mind.

WHERE RORA IS EARLY
Some Verses are built on layouts this version of the app cannot show. It tells you so and offers to open them on the web instead of guessing. Rora needs an internet connection; there is no offline mode. You need an account, and you must be 16 or older to make one.

Free, with no ads, no in-app purchases and no subscriptions. No advertising, analytics or attribution SDKs are built into the app.

Rora is operated by Joshua Nyamori.
```

### Play — full description (2581 characters)

```
Rora is a social app made of Verses.

A Verse is a community, like a Discord server or a subreddit. The difference: each one gets its own look and layout, built for what it is about. A photo community can be a gallery wall. A writing group, a reading room. A friend group, a set of chat rooms.

Three kinds of Verse open in this app:

- Reader, for writing. Long pieces and chapters, in one of three reading layouts: Ink Archive, Reading Room or Broadsheet.
- Showcase, for finished visual work: Home Rail, Exhibition Promenade or Catalogue Cabinet.
- Channel Hub, for conversation in rooms and channels: Switchboard, Stage Forward Rail or Community Map.

A profile for each place

Joining a Verse gives you a subaccount there: a profile just for that community, with its own name, picture and bio. One Rora account holds them all, and the Overview screen lays them side by side.

The rest of Rora

- Feed. New posts from every Verse you joined arrive in one stream.
- Messages. Direct messages and group threads, with photos, videos, GIFs and replies. Look Into collects the conversations inside your Verses. A thread can also start a voice call, with video you turn on yourself.
- Verse Hub. Every Verse you are in, and a library of public ones you can look inside before joining. Invite-only Verses need an invite from a member.
- Profile. Your subaccounts, your Verses, and what you have posted in them.
- Search for people and Verses, an inbox of what happened while you were away, and settings for who can reach you.

Posting

Write up to 280 characters, or post up to six photos or videos. Choose who can see it and who can reply, add hashtags and mention people.

Safety and control

Report an account, a post, a comment or a message, and say why. Blocking and restricting are in the app. Set your profile to public, friends or private, and choose who can message you and who can send friend requests. Accounts under 18 start with restricted audiences. You can delete your account from Settings, with 30 days to change your mind, and there is a public page explaining both routes for anyone who can no longer sign in.

Where Rora is early

Some Verses are built on layouts this version of the app cannot show. It tells you so and offers to open them on the web instead of guessing. Rora needs an internet connection; there is no offline mode. You need an account, and you must be 16 or older to make one.

Free, with no ads, no in-app purchases and no subscriptions. No advertising, analytics or attribution SDKs are built into the app.

Rora is operated by Joshua Nyamori.
```

### Where each claim comes from

| Claim | Evidence |
| --- | --- |
| "A Verse is a community, like a Discord server or a subreddit…" | Verbatim product copy, `rora-frontend/src/main/tutorial/tutorialStory.js:119`. One named comparison, by deliberate house rule in that file's header. |
| Gallery wall / reading room / chat rooms | `tutorialStory.js:134` |
| Three kinds of Verse open in the app | `rora-frontend/src/main/contracts/installedClient.js:27-31` — the bundled build declares exactly `editorial_journal`, `gallery_showcase`, `chat_community`. |
| Reader layout names | `rora-frontend/src/blocks/features/reader/presentation/readerLayoutCatalog.js:38,54,70` |
| Showcase layout names | `rora-frontend/src/blocks/features/showcase/presentation/showcaseLayoutCatalog.js:17,33,49` |
| Channel Hub layout names | `rora-frontend/src/blocks/features/channel-hub/presentation/channelHubLayoutCatalog.js:33,41,47` |
| Subaccount per Verse | `tutorialStory.js:202` |
| Feed collects joined Verses | `tutorialStory.js:248` |
| Look Into | `tutorialStory.js:272`; `main/messages/components/MessageView.jsx` |
| Voice call in a thread | `main/messages/components/MessageView.jsx:248-258`; `main/messages/vc/`, `livekit-client` 2.17.2 |
| Library, invite-only Verses | `tutorialStory.js:166,172` |
| 280 characters, six media files | `main/composer/lib/composerContracts.js:12-18` (`tweetMaxChars: 280`, `maxMediaFiles: 6`, `maxMediaBytes: 8 MiB`) |
| Visibility, reply permissions, hashtags, mentions | `composerContracts.js:19-26`, `MENTION_REGEX`, `maxHashtags: 16` |
| Report reasons and subjects | `main/moderation/reportCatalog.js:17-25, 27-98` — 7 subject types, 13 reasons |
| Block / restrict | `main/moderation/BlockUserModal.jsx`; `user_blocks` |
| Profile / DM / friend-request policies | `main/settings/settingsRegistry.js:82-130` |
| "Accounts under 18 start with restricted audiences" | `settingsRegistry.js:80` — the shipped section description, quoted almost exactly |
| 16 minimum | `shared/auth/birthdayPolicy.js:2` (`MINIMUM_AGE = 16`) |
| 30-day deletion window | `main/settings/components/SettingsDangerZone.jsx:399`; `rora-frontend/src/pages/DeleteAccount.jsx` |
| Update-required behaviour | `rora-frontend/src/verses/VerseUpdateRequired.jsx` |
| No ads / IAP / analytics SDK | `phase7-data-and-disclosures.md` §2 — no analytics, crash-reporting, advertising or attribution SDK in the lockfile; `phase7-store-readiness.md` §4 — no payment code of any kind |
| Operator name | `rora-frontend/src/pages/Contact.jsx` |

### Claims deliberately left out

- **Describe-first Verse creation.** It is the only mounted creation flow
  (`rora-frontend/src/pages/VerseGenerateFlow.jsx:19-20`) and it sends the
  person's description to a third-party model provider (`translation` workload,
  `backend-logic/intelligenceArch/contract/legalInputBoundary.mjs:21`). The
  in-effect Privacy Policy does not disclose that processing — readiness D-4.
  Advertising it would market undisclosed processing. Both descriptions
  therefore say what a Verse is and never how one is made. **Close D-4 before
  adding a creation line to either description.**
- **Verse recommendations.** `settingsRegistry.js:534-553` exposes a
  recommendation toggle, but the Discovery Loop ranker is deliberately off and
  the telemetry it would read is empty. No claim is made.
- **Notifications.** Implemented end to end, but no APNs key and no Firebase
  project exist (`links-and-push.md`). Nothing in the copy promises a push.
- **Performance, reliability, "smooth", "fast".** No device has ever run this
  app; `device-evidence.md` is entirely unfilled.
- **Security wording of any kind beyond the implemented controls.** There is no
  end-to-end encryption (`phase7-data-and-disclosures.md`, opening note), so no
  "private" or "secure" adjective appears.

---

## 4. Keywords and category

### Apple keywords (max 100 characters)

Comma-separated, no spaces after commas. Do not repeat the app name, the
subtitle or the category name — Apple already indexes those.

| # | String | Chars |
| --- | --- | --- |
| A | `community,communities,forum,rooms,chat,groups,friends,journal,gallery,portfolio,writing,profile` | 95 |
| B | `communities,forum,rooms,chat,groups,friends,journal,gallery,portfolio,writing,profiles,invite` | 93 |

A is recommended. Note what is absent and why: no "private", "secure",
"encrypted" (unsupportable), no "AI" (§3), no competitor names (Apple removes
them and it is a rejection risk under 5.2.1).

### Apple category

**Primary: Social Networking.** It is what the app is — accounts, profiles,
friends, messages, communities. A secondary category is optional; leave it
empty rather than choosing one that invites a second policy surface.

Consequences of that choice, all of which apply regardless:

- §1.2 user-generated content: filtering, reporting, blocking, published
  contact. Reporting, blocking and the published contact exist. **Filtering does
  not** — readiness D-2. This is the single most likely rejection.
- §4.8 Login Services: Google and Discord are live third-party logins, so the
  equivalent-option requirement is engaged and Apple's route is inert (A9).
- Age rating: the social-media questions became required in September 2026, and
  the 16+ EULA minimum makes *Override to Higher Age Rating* mandatory (A10).
- **Do not select the Kids Category** (A14): it is offered only at 4+/9+ and
  cannot be undone after approval.

### Play category

**Application type: Applications. Category: Social.**

Declaring Social triggers Google Play's **Child Safety Standards (CSAE)
policy**, and this is the part worth stating plainly: that policy applies to
every app in the Social category and says in terms that *"the presence or
absence of child users in your app is irrelevant to this policy"* (quoted in
`rora-frontend/src/pages/ChildSafety.jsx`, checked against Google's policy on
September 23, 2026). It requires all five of:

1. Published standards that explicitly prohibit child sexual abuse and
   exploitation — **exists**, `/child-safety`.
2. An in-app mechanism for users to raise it — **exists**; `csam` is one of the
   thirteen report reasons and escalates immediately rather than on a threshold
   (`main/moderation/reportCatalog.js`).
3. A process for acting on CSAM — stated on the page.
4. A process for reporting confirmed CSAM to NCMEC or the regional authority —
   **owner action, not established.**
5. A designated child safety point of contact — **owner action, and the page
   deliberately names nobody**, because naming a contact is a public commitment
   about a real person.

Choosing "Communication" instead to avoid this would be a misdeclaration of
what the app is, and the standards page exists either way. Declare Social and
close items 4 and 5.

Play's separate **content rating questionnaire** (IARC) is a different form from
Apple's age rating and must be answered on its own terms. Both are blocked
behind the same product question: readiness D-3 cannot be answered honestly
until D-2 is resolved.

---

## 5. Initial release notes

### Apple — "What's New in This Version" (version 1.0)

```
First release.

Rora on your phone: the Verses you are in, the people in them, and one place that holds all of it.

- Verse Hub, Feed, Messages, Overview and Profile, laid out for a phone.
- Reader, Showcase and Channel Hub Verses open in the app.
- Post, reply, react and share. Report, block and restrict from where you are.
- Sign in with your email, or with Google or Discord.

Tell us what breaks: rora-contact@rorasocial.com
```

### Play — "What's new" (first release; Play's release-notes field is 500 characters per language)

```
First release of Rora for Android.

- Verse Hub, Feed, Messages, Overview and Profile, laid out for a phone.
- Reader, Showcase and Channel Hub Verses open in the app.
- Post, reply, react and share; report, block and restrict from where you are.
- Sign in with your email, or with Google or Discord.

Tell us what breaks: rora-contact@rorasocial.com
```

Both mention Google and Discord and **not Apple**, because
`appleStorageReady()` fails against an unapplied migration and `/auth/providers`
answers `apple: false` (readiness A9). If A9 is closed before submission, add
Apple to both — and not before.

---

## 6. URL fields

Every route below exists in this repository and is registered in
`rora-frontend/src/main.jsx`. **The domain is an owner decision.** No production
host has been selected, and this document names none rather than inventing one.
Write the chosen origin in front of each path.

| Store field | Route in this repo | Registered at | Public? | Notes |
| --- | --- | --- | --- | --- |
| Support URL (Apple) / Support email or website (Play) | `/contact` | `main.jsx:87` | yes, signed out | `pages/Contact.jsx`. Publishes the operator's name and `rora-contact@rorasocial.com`, plus intimate-image removal, privacy/birthday requests and copyright routes. **It states no response timetable** — see the SLA note below. |
| Marketing URL (Apple, optional) / Website (Play) | owner's choice | — | — | The `rora-landing` project exists in this repo but is a separate deployment. Do not point this at an app route. |
| Privacy Policy URL (required by both) | `/privacy` | `main.jsx:86` | yes | Serves the in-effect policy. **Readiness D-4: the in-effect text does not mention the third-party model provider.** Both stores require the published policy to match behaviour. |
| Terms of Service / EULA | `/terms` | `main.jsx:85` | yes | Apple's standard EULA is not used; Rora has its own. Acceptance is a hard gate — `requireAuth` answers 403 `legal_acceptance_required` until both current documents are accepted. |
| Account deletion URL (Play Data safety; Apple has no field but reviewers look) | `/delete-account` | `main.jsx:92` | yes, gate-exempt | `pages/DeleteAccount.jsx`. Loads signed out, names Joshua Nyamori and Rora, gives the in-app route and an email route for someone who cannot sign in, and never sends the reader back into the app. Deliberately performs no deletion itself. |
| Child safety standards URL (Play, required for Social) | `/child-safety` | `main.jsx:93` | yes | `pages/ChildSafety.jsx`. Prohibits CSAE without exception, names the in-app report route, states the removal and NCMEC-reporting position, links cybertip.org, names Rora and the operator. **Names no contact** — that is Play Console's field, and the owner's decision. |
| Appeals (not a store field; reviewers ask) | `/appeal` | `main.jsx:99` | yes | Worth quoting in reviewer notes. |

**On the support SLA.** Apple's App Review rejection template is widely quoted
as demanding action on reported content within 24 hours, but that sentence is
**not in the published guidelines** (readiness A8). `/contact` currently says
the operator "personally checks this inbox regularly, without a fixed response
timetable" and that Rora "is not an emergency response service and does not
provide round-the-clock support". Treat the 24-hour expectation as real anyway,
but **do not publish a commitment the operator cannot meet**: pick a window that
is honestly achievable, put it in the Terms, and match it on `/contact`. This
draft invents no number.

---

## 7. Reviewer notes

Paste into App Store Connect's *Notes* and Play Console's *App access* /
*Instructions*. Written to be readable by someone who has never seen Rora and
has fifteen minutes.

```
WHAT RORA IS
Rora is a social app built around "Verses". A Verse is a community — like a
Discord server or a subreddit — with its own layout. Three kinds open in this
build: Reader (writing), Showcase (images) and Channel Hub (chat rooms). A Verse
built on a layout this build does not ship shows an honest "needs a newer
version" screen with a link to the web. That screen is correct behaviour, not a
failure.

ACCOUNT REQUIRED
Everything except the legal pages needs an account. Demo credentials are in the
App access / Sign-in fields.

CREATING AN ACCOUNT, IF YOU PREFER TO
Registration asks for a birthday FIRST. The minimum age is 16 and it is enforced
on the server, so a birthday under 16 will refuse the signup — this is
deliberate. Use a birthday that makes the account at least 16 years old. After
the birthday, choose email or a provider, then pick a username and accept the
Terms and Privacy Policy. Acceptance is a hard gate: the API returns 403 until
both are accepted.

SIGNING IN
Email and password, Google, or Discord. Sign in with Apple is NOT offered in
this build; the server reports it as unavailable and the button does not render.
It is not hidden behind a flag you can turn on.

WHERE THINGS ARE
A brand-new account lands on the Verse Hub and is offered a one-minute tour; you
can skip it. The bottom dock has five destinations: Feed, Messages, Verse Hub
(the star), Overview and Profile. The top bar has search, the inbox, and a menu
(three dots) that holds Settings, feedback and log out.

REPORTING CONTENT OR A PERSON
- A post: the action row under it (beside Like, Comment, Save, Share and
  Enter) has a Report button. It appears on other people's posts, not your own.
- A comment or a reply: its action row (beside Reply) has Report, again only on
  content you did not write.
  Either opens the same sheet: pick one of thirteen reasons, add optional
  detail, submit. Reporting the same thing twice says so rather than erroring.
- A person: open their profile, open the action menu, choose Report. Blocking
  and restricting are in the same menu.
- A direct message: open the message's menu in the thread.
Reports are filed against a typed subject (user, post, comment, direct message,
Verse chat message, Verse) and a reason code. Child sexual abuse material,
credible threats and illegal content escalate immediately rather than waiting
for a report threshold.

BLOCKING
Profile action menu > Block. Blocking is enforced server-side on delivery, not
only in the interface. Unblock from Settings > Privacy.

DELETING THE ACCOUNT, IN THE APP
Settings > Deactivate or Delete Account > Delete account. Rora reauthenticates
first: with the account password, or — for an account that signs in only with
Google or Discord and never set a password — with a code emailed to it. The
account then enters a 30-day recovery window; signing in does not cancel it, an
explicit Restore does. Deactivation is a separate, clearly labelled control and
is not offered as a substitute for deletion.
There is also a public page at [DOMAIN]/delete-account that loads signed out and
explains both routes, including one for someone who can no longer sign in.

PERMISSIONS, AND WHEN THEY ARE ASKED FOR
- Notifications: only from the explicit control in Settings. Never at launch.
- Camera: only when you tap Camera in the attachment sheet, or turn video on in
  a call.
- Microphone: only when joining a call. Video is off by default.
- Photos and files: never requested. The system picker grants access per
  selection.
- Nothing else is declared. No location, no contacts, no calendar, no storage
  permission.

WHAT THIS BUILD DOES NOT DO
- No offline mode. Without a connection, a cold start shows a retry screen.
- No background calling and no system call UI. Calls are foreground only.
- No purchases of any kind. There is no payment code in the app.
- No advertising, analytics or attribution SDK.
- No content filter and no sensitivity marking. Moderation is reactive:
  report, review, remove.

CONTACT
rora-contact@rorasocial.com — Joshua Nyamori, the operator. Appeals: [DOMAIN]/appeal.
```

Two notes for the owner, **not** for the reviewer:

- The last "what this build does not do" bullet is a real §1.2 / UGC-policy
  exposure (readiness D-2) and a reviewer may act on it. It is stated anyway,
  because a reviewer who finds it themselves after being told the opposite is a
  worse outcome than a reviewer who was told.
- Replace `[DOMAIN]` in both places once §6 is decided.

---

## 8. Screenshot and preview capture plan

### The capture rule, first

**Every screenshot currently in this repository is preparatory only.** The
existing harness (`rora-frontend/tests/visual/aesthetic-phone-phase8a-screenshots.spec.ts`)
drives headless Chromium at CSS viewports of 360×740, 390×844 and 430×932
against **mocked API responses** (`mockAuthenticatedApi`). Those are neither
device pixels nor real data: Apple's smallest accepted iPhone size in the
current tier is 1242×2688 and Play's portrait minimum is 1080×1920, and a
mocked feed is not the product. They are useful for framing and layout review
and for nothing else.

Final store screenshots must be captured from the **actual installed app** —
the signed build, on a real device or the platform simulator that produces
correct device-pixel output — against the reviewer fixture from §9. No
compositing a browser capture into a device frame, no upscaling, no mocked data
behind a real frame.

### Sizes the stores require

| Store | Requirement | Sizes |
| --- | --- | --- |
| Apple iPhone | At least one iPhone set; 1–10 per size | 6.9": 1320×2868, 1290×2796 or 1260×2736. 6.5": 1284×2778 or 1242×2688. Capture at **6.9" 1320×2868 portrait**; Apple scales it down for the smaller tiers. |
| Apple iPad | **Required if the app runs on iPad** | 13": 2064×2752 or 2048×2732 portrait. |
| Apple app previews (optional) | 15–30 s, up to 3 per resolution, ≤500 MB, H.264, ≤30 fps | iPhone 6.9"/6.5" accept 886×1920 portrait. iPad 13" accepts 1200×1600. |
| Play phone | Minimum 2 across all device types, **up to 8 per device type**; at least 4 recommended | Portrait 9:16, minimum 1080×1920; 320–3840 px on a side. |
| Play 7"/10" tablet | 4 each, if those form factors are listed | 9:16 or 16:9, 1080–7680 px. |
| Play feature graphic | Required | 1024×500, JPEG or 24-bit PNG, no alpha. |
| Play icon | Required | 512×512 32-bit PNG. |
| Play preview video (optional) | YouTube URL, public or unlisted, ads disabled | Show the real app in the first 10 seconds. |

**An iPad decision is owed before capture.** `TARGETED_DEVICE_FAMILY = "1,2"`
(`rora-frontend/ios/App/App.xcodeproj/project.pbxproj:321,343`) declares iPhone
**and** iPad, which makes iPad screenshots mandatory and puts the iPad layout in
front of a reviewer. Every mobile construction phase in this repo targeted the
phone. Either set the family to `"1"` and ship iPhone-only, or budget for iPad
capture and an iPad pass. This is an owner decision with real cost either way.

Neither platform locks orientation — the Android manifest sets no
`screenOrientation` and the iOS plist allows portrait and both landscapes — so
whatever is captured portrait must also not be broken in landscape if a reviewer
rotates the device.

### The shots

Ordered so the first three carry the pitch on their own, which is all most
people see. Each names the route it is captured on and what must be true in the
fixture for the shot to be honest.

| # | Shot | Route | Fixture requirement | Both stores? |
| --- | --- | --- | --- | --- |
| 1 | **Verse Hub** — the Verses this account is in, the star anchor, the Library entry | `/main/verses` | At least four Verses across the three families, with real cover art. This is also where a new account lands (`main/components/MainFrontDoor.jsx`). | yes |
| 2 | **Inside a Reader Verse** — a work open, the Verse's own typography visible | `/verse/<reader-slug>` | The staging fixture's Reader Verse with twelve finished works, headings and long text (`device-evidence.md`). Shows a layout from `readerLayoutCatalog`. | yes |
| 3 | **Inside a Showcase Verse** — a work plate, images at size | `/verse/<showcase-slug>` | A Showcase Verse with enough works to fill a rail or promenade. **Must not be built from the Reader fixture.** | yes |
| 4 | **Inside a Channel Hub Verse** — floor and channel, a live-looking conversation | `/verse/<hub-slug>` | A Channel Hub with several channels and real messages between synthetic accounts. | yes |
| 5 | **Feed** — posts from several joined Verses in one stream | `/main/feed` | Text and media posts from more than one Verse, so the "arrives by itself" claim is visibly true. | yes |
| 6 | **Overview** — one card per subaccount, side by side | `/main/overview` | The same account holding distinguishable subaccounts (different names and pictures per Verse). This shot carries the second half of the pitch. | yes |
| 7 | **Messages** — a direct-message thread with a reply and an attachment | `/main/messages` | A two-account conversation. Capture the thread, not the empty list. | yes |
| 8 | **Profile** — subaccounts, Verses, posts | `/profile/<username>` | A profile with a banner, avatar and some posts. | yes |
| 9 | **Composer** — visibility and reply controls open | `/main/feed`, composer overlay | Shows the "choose who can see it and who can reply" claim. Optional; drop first if a slot is needed. | Apple only |
| 10 | **Safety** — the report sheet with its reasons, or Settings > Privacy | `/main/...` report sheet, or `/settings` | Makes the safety claim visible. Reviewers on both stores look for it. **Capture the report sheet over a synthetic post, never over anything resembling a real person.** | Apple only |

For Play, use 1–8 (that is the eight-per-device-type maximum). For Apple, use
1–10.

**Captions, if any, must not add claims.** A caption saying "private and secure"
or "AI-built communities" makes the screenshot a false claim even when the
pixels are honest. Keep captions to the nouns in §3.

### Preview video

Optional on both stores and **not recommended for the first release**. A 15–30
second preview has to come from the real app on a real device, and no device
footage exists. Submit without one; add it after Phase 8 produces the recordings
`device-evidence.md` already asks for.

---

## 9. Reviewer-access plan

### The standing rule

**No auth bypass, no reviewer-only mode, no hidden build flag, and none should
ever be created.** A review-only code path is grounds for removal on both
stores, and readiness D-3 already records the related rule: no reviewer-only
behaviour and no content switch after approval. A reviewer gets an ordinary
account and sees exactly what a member sees.

### What Phase 7 does and does not provide

**Provides:** the plan below, and the local synthetic fixture it is modelled on.
Three ordinary adult accounts (`b2_owner`, `b2_member`, `b2_outsider`) exist in
the isolated staging stack with independently generated passwords held at mode
0600 under `docs/mobile/staging/.local/accounts.json`
(`docs/mobile/staging/README.md`). Those are **local engineering fixtures on a
loopback-only Docker stack**, explicitly not a store reviewer demo, and their
credentials never leave that file.

**Does not provide:** production demo accounts or credentials. Minting accounts
on the production database, seeding their content, and handing their passwords
to Apple and Google is **Phase 8**, and the credentials travel through a private
channel the owner controls — App Store Connect's sign-in fields and Play
Console's App access page, never this repository, never a report, never a commit
message.

### The accounts to mint in Phase 8

Three, all ordinary and **non-privileged** — no staff role, no admin-portal
access, no moderation permission:

| Account | Purpose | Must be able to |
| --- | --- | --- |
| `review-a` | The reviewer's own account | Enter a Reader, a Showcase and a Channel Hub Verse; own one Verse so the owner surfaces are reachable; post; message `review-b`; hold a distinguishable subaccount in at least two Verses so Overview is not empty |
| `review-b` | The counterpart | Hold an existing conversation with `review-a` containing a reply and an image attachment; be reportable and blockable without that affecting anything real |
| `review-c` | The outsider | Be a non-member of the private material, so a reviewer who probes a boundary sees a correct refusal rather than a leak |

Each needs a birthday that makes it comfortably over 16 (the server rejects
anything under — `shared/auth/birthdayPolicy.js:2`) and each must have accepted
the current Terms and Privacy Policy before the credentials are handed over, or
the reviewer meets the 403 acceptance gate on first request.

Content must be synthetic throughout. `device-evidence.md` is explicit: "do not
use real private data". No founding-community activity, no real member's posts,
no borrowed images.

### The route a reviewer takes

1. **Launch.** Cold start resolves the session. Signed out, it lands on sign-in
   with a `next` parameter.
2. **Sign in** with `review-a`'s email and password at `/login`. Google and
   Discord are visible; Apple is not, and the notes say so.
3. **Front door.** `/app` sends a first-time account to the Verse Hub with the
   tour offered, and everyone else to their own profile
   (`main/components/MainFrontDoor.jsx`). Decide before minting whether the tour
   should have been answered already; an unanswered tour is a good first
   impression and an extra step.
4. **Five destinations** from the dock: `/main/feed`, `/main/messages`,
   `/main/verses`, `/main/overview`, `/profile/review-a`.
5. **Enter a Verse** from the hub — one of each family, so the reviewer sees
   that the layouts genuinely differ.
6. **Permissions, on demand only.** Attach a photo in a message to see the
   system picker (no permission prompt — the picker grants per selection). Tap
   Camera to see the camera prompt. Join a call to see the microphone prompt.
   Enable phone notifications in Settings to see that prompt. Nothing prompts at
   launch.
7. **Report** a post from its menu and a person from their profile menu; the
   reason list appears; submit. Reporting `review-b`'s synthetic content costs
   nothing.
8. **Block** `review-b` from the profile menu; unblock in Settings > Privacy.
9. **Delete** — `review-c` exists partly for this: let the reviewer run
   Settings > Deactivate or Delete Account > Delete account on an account nobody
   needs back, so reauthentication, the 30-day window and Restore are all
   observable. Say in the notes which account is safe to delete.

### The one honest warning the notes must carry

Deletion **cannot complete unattended** (readiness D-1):
`accountCleanupService.js:19-30` refuses to purge until a completed copy
inventory is recorded, and `assert_admin_erasure_ready_v1` requires a staff note
and an audit review. After day 30 the account stays hidden and the sweep
retries. Apple accepts asynchronous deletion *when the timeline is stated and
completion is confirmed* — so whatever window the owner publishes must be one
the manual step can actually meet. Resolve D-1 before the reviewer notes quote a
number.

---

## 10. Beta and submission prerequisites

### Apple — TestFlight

| Prerequisite | State |
| --- | --- |
| Apple Developer Program membership | owner |
| Mac or hosted Mac with Xcode 26+ | **not available.** Readiness A1; no iOS source has ever been compiled. |
| App ID, signing identity, provisioning profile | owner |
| Push capability + APNs key, if notifications ship in 1.0 | owner; `links-and-push.md` |
| Associated Domains, for HTTPS links | owner; needs a real Team ID and a host serving the association file |
| Internal TestFlight (up to 100 testers on the team) | No beta review required; the fastest first device evidence |
| External TestFlight (up to 10,000) | Requires Beta App Review, and Beta App Review applies the App Review Guidelines — so D-2, A9 and A10 are in play *before* external testing, not only at submission |

The useful sequencing: internal TestFlight first, because it needs no review
and produces the device evidence `device-evidence.md` is waiting for. Treat
external TestFlight as a review event, not a testing convenience.

### Google Play — closed testing

This is the schedule-setting item.

Google requires, for a **personal** developer account created after
2023-11-13, a closed test with **at least 12 testers who have opted in and
remained opted in continuously for 14 days**, before production access is
granted (`support.google.com/googleplay/android-developer/answer/14151465`;
readiness G9). Two things about that rule are worth stating exactly:

- **Continuous.** A tester who opts out and back in restarts the clock. Twelve
  testers must be *simultaneously* opted in across the whole fourteen days.
- **No published Google page affirmatively exempts organization accounts.** The
  exemption is widely repeated and is not written down anywhere Google
  publishes. An organization account is also not a shortcut: it needs a D-U-N-S
  number, which has its own lead time. **The owner must decide the account type
  first**, and should not assume the requirement disappears.

Other Play prerequisites, all owner actions:

| Prerequisite | State |
| --- | --- |
| Play Console developer account and identity verification | owner; account type decides G9 |
| Upload key, RSA 2048+, valid past 2033-10-22 | **does not exist by design.** The release build produces a genuinely unsigned artifact and `RORA_REQUIRE_SIGNING=1` makes that a build failure (G7). |
| All three signing fingerprints registered, after Play App Signing | `associations.mjs` now takes a list (G8). Registering only one is the failure that looks like a routing bug. |
| Data safety form | drafted, `phase7-data-and-disclosures.md` §5 |
| Content rating (IARC) questionnaire | owner; blocked behind D-3/D-2 |
| Child Safety Standards declaration + named contact | **blocking**, G5 |
| Account deletion URL | `/delete-account` exists; needs a domain |
| App Links host serving `assetlinks.json` | owner; the build defaults to the reserved `mobile-trial.invalid` |

### What this means for timing

The earliest possible Play submission is **14 continuous days of closed testing
with 12 testers, plus review time, counted from the day the twelfth tester opts
in** — and that day cannot arrive until the upload key exists, the artifact is
signed, the Firebase and association hosts are real, and a build has been
uploaded. Apple's path is gated on a Mac that does not exist yet.

**No submission date is given here, and none should be quoted from this
document.** The two blocking owner actions (a named child safety contact and an
account-type decision) have no engineering estimate, and every date downstream
of them would be fiction.

---

## Owner checklist, in the order the work unblocks

1. Decide the production domain (§6). Everything with a URL waits on it.
2. Decide the Play account type — personal or organization (§10, G9). It sets
   the calendar.
3. Name the child safety point of contact and establish the NCMEC reporting
   process (G5). Blocking for Play.
4. Resolve D-2 (content marking) — it decides D-3, both age ratings, and the
   most likely Apple rejection.
5. Resolve D-4 (the policy's silence on the model provider) before any listing
   copy mentions how a Verse is made.
6. Resolve D-1 (unattended deletion) before publishing a deletion timeline.
7. Choose the final bundle ID and display name; retire `com.rorasocial.trial`
   and "Rora Trial" (§1).
8. Decide iPad: ship it, or set `TARGETED_DEVICE_FAMILY = "1"` (§8).
9. Generate the upload key (G7) and register all three fingerprints (G8).
10. Pick the listing strings from §2 and §3, edit them in the owner's own voice,
    and only then open App Store Connect and Play Console.
