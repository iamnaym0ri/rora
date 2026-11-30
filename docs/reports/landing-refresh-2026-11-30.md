# Landing refresh: content, images and UX (#2929, owner "go", 30 Nov 2026)

**Status: FIXED (source), ready to ship with the server's #2925 in one release.** No deploy, no tag, no release.

**Branch `android/landing-refresh`**, rebased onto the server's `server/release-2.2.19z.16-r3` (4f9893971):

| Commit | What |
|---|---|
| af6210c5f | the refresh: copy, images, meta, UX |
| af1c13bb2 | the tests |
| 401253fea | `rora-landing/dist` rebuilt at `/landing/` |
| 2bebaddf2 | the waitlist copy, plus its dist |
| 11bc3ec19 | the Safety and DM-privacy wording follow the live "private spaces" notices; dist rebuilt |
| (this receipt) | the receipt and its evidence |

**Spec:** `refine\landing\proposal.md` with the owner's D1–D6: hero A; "."; dark bands; the waitlist line; one release; Messages only.

**Out of my lane** (the server's files): `vite.config.js`, both `vercel.json`, `rora-frontend/*`, and the waitlist font setup. The rebase brought in the server's base `/landing/`.

## 1. What changed

**Content.** The page order is now: Hero → Verses (with the Aesthetic Verse straight after, as Rora's own) → Build one → Your feed → Messages & calls → Safety → Get Rora → FAQ → footer.
- **Hero (A):**
  - eyebrow: COMMUNITIES, CHATS AND CALLS;
  - H1: **Create a world / for your world.**;
  - subhead as proposed;
  - CTAs: **Get Rora** (→ #get) and **Use Rora on the web** (→ rorasocial.com);
  - facts: No ads. No purchases. · For ages 16 and up. · iPhone and web · Android in testing.
  - The `<title>` keeps "Rora — Your people. Your place."
- **Header:**
  - nav: Verses · Build one · Messages & calls · Safety;
  - **Sign in** → `https://rorasocial.com/login`;
  - **Get Rora** → #get.
- **Product truth:**
  - "Room Network" is now Channel Hub everywhere;
  - no Main post: Friends Corner takes its slot in the feed demo;
  - Main language is now "your feed" and the app's five tabs (Feed, Messages, Verse Hub, Overview, Profile);
  - no "beta";
  - no unproven numbers;
  - "can't break" is now "undo";
  - one @handle on every subaccount card;
  - the AI line names Anthropic.
- **New sections:**
  - **Messages & calls:** a drawn chat with fictional people;
  - **Safety:** 5 points, a privacy line, and links to Guidelines, Child Safety and Privacy;
  - **Get Rora:**
    - Apple's official black badge → `https://apps.apple.com/app/id6839752537`, with a static QR on screens ≥ 1024 px;
    - Web;
    - Android: "In testing on Google Play. Until then, Rora works in your phone's browser." No Play badge or link.
    - Then Sign in, the availability line, and **Not in one of these countries yet? Join the waitlist** → `/waitlist/`.
- **FAQ:** 12 questions under an h2, each question an h3 button.
- **Footer** (now outside `<main>`): Sign in · Terms · Privacy · Community Guidelines · Child Safety · Contact; one asset note; the Apple and Google trademark lines.
- **Examples:** the seven "example" disclaimers became one line ("Every place and person you can try on this page is an example. Nothing you do here is posted to Rora or sent to AI."), plus the footer note.

**Images.** Screens come from the App Store set (the official account), cropped to the inner phone card and saved as right-sized WebP with width and height set.
- **Deleted:** `main`, `overview`, `phone-profile`, `showcase`, `studio`, `aesthetics`, `explore`, `publisher`, `reader`, `reader-mast`, `rooms`, plus `phone-feed`, `main-detail`, `favicon.png`, `new-landing.html` and `star-zoom.png`.
- **New:** `store-aesthetic-feed` (01), `store-reader` (02), `store-joined-feed` (03), `store-aesthetic-you` (06, the "In the Aesthetic Verse" card), `store-command-panel` (08), `store-overview` (09), and the hero crops `piece-reader`, `piece-feed` and `piece-phone`.
- **Kept:** the Pexels portraits and `phone-explore`.
- **The hero portrait** keeps `fetchpriority="high"`.
- **Share image:** `og-image.png` 1200×630, the store feature graphic unscaled on black.
- **Favicons:** `favicon-32.png` (a tight star crop) and `apple-touch-icon.png` (180).
- **Fonts:** the wordmark is now outlines (no font flash). Pacifico is subset for the script labels (32 KB → 12.5 KB).
- **No A16 captures:** the A16 was PIN-locked (keyguard showing, last touched about 17.7 h earlier), so a clean capture wasn't possible without the owner. Per the brief's fallback:
  - **Messages** is a CSS mock with fictional people;
  - **Channel Hub** is the existing After Hours example. Its dialog offers no app screen until a real one exists.

**Meta** (static `index.html`):
- description;
- canonical `https://rorasocial.com/landing`;
- `apple-itunes-app` `app-id=6839752537`;
- `og:site_name`, `og:title`, `og:description`, `og:url`;
- `og:image` (+ width, height and alt);
- `twitter:card` `summary_large_image` (+ title, description, image);
- favicons;
- a preload of the H1's italic face;
- noscript text with the App Store and web links.

**UX and a11y (P1–P3 from the brief):**
- **Phone text floor:** every `font-size` under 12 px is now `max(var(--min-text), N px)`. `--min-text` is 12 px on phones and 0 elsewhere; drawn mock-ups marked `aria-hidden` or `role=img` keep their scale. Body copy is 16 px on phones.
- **Headline:** sized from the viewport above 1150 px, so it ends before the collage at 1280–1536.
- **Focus:** the collage pieces get a 3 px pink focus ring.
- **Screen readers:** ✳ and ✦ are `aria-hidden`; the collage has `role="group"`.
- **FAQ:** an h2, with h3 buttons. On phones it reserves no space, so there is no empty band above the footer.
- **Skip link** → `#content`.
- **Contrast:** 4.5:1 or more everywhere, including the old pink annotation (now #ef5aa6).
- **Dark bands:** cream and lilac became near-black panels with a thin border and a soft pink and blue glow, and every old dark text colour was moved to light.
- **Motion:** loops longer than 5 s still pause with the existing Motion control. Nothing new animates.
- **Scrolling:** the scroll jump after "See it in your feed" is smooth with motion on and instant with it off.

**Waitlist** (after the rebase, on top of the server's branch). The §5 copy is written to be true in both cases, sign-ups paused or the visitor's country not open yet:
- "Can't join Rora yet?";
- a sign-in note with a link;
- the card: "Get a heads-up", "Leave your email. The rest is optional.";
- the optional question: "What would you most like to do on Rora?";
- the privacy line: "Rora is for people aged 16 and over. How we handle what you send here is in the Privacy Policy." (link);
- success: "We'll let you know when you can join.";
- the title and description.

I made no promise the policy doesn't make (see §5). The form was never submitted.

## 2. Claim → source

**Sources:**
- **L-current:** Terms 2026-03-12 and Privacy 2026-09-05, in force today.
- **L-upcoming:** Terms r13 and Privacy r20, in force from 2 Dec, already published on the live pages under Upcoming.
- **Notices:** the interim notices served live by `GET api.rorasocial.com/rora/main/legal/catalog`, which qualify both. Read 30 Nov.
- **App:** `rora-frontend` on main 4f9893971, or an App Store screen of the official account.

| Landing line | Source |
|---|---|
| Rora is a social app made of Verses (communities that look and work their own way) | App: `commands/providers/recipeLabels.js:7-15` (Channel Hub, Reader, Showcase Wall…); L-upcoming Privacy r20 "Room Network and Channel Hub organise conversations. Reader… Showcase Wall… Aesthetic is a Rora-made environment" |
| Chats and calls; voice and video calls from a chat | App: "Start voice call" / "Start video call" (main/messages); `CallService.java` |
| A call keeps going when you switch apps (iPhone and Android) | App: Android `CallService.java:20` ("Keeps an ongoing Rora call running while Rora is in the background"); iOS `Info.plist` `UIBackgroundModes audio` |
| No ads. No purchases. | L-upcoming Terms r13 ("Rora offers no purchases, shows no advertising"); Privacy r20 "What we don't do" |
| Is Rora free? Yes. | Privacy r20 "Rora is currently free" |
| For ages 16 and up | L-current Terms "at least 16 years old"; Terms r13 "Minimum age… at least 16" |
| 18 or older in Mississippi, Tennessee, Texas, Utah and Louisiana | Terms r13 "Minimum age" and "Where Rora is available" |
| New accounts in the 15 countries; 18 or older in Malaysia and Kenya | Terms r13 (12 countries) + Notices `countries-terms` / `countries-privacy` (Philippines, Malaysia 18+, Kenya 18+) |
| iPhone and web · Android in testing; the App Store link | App Store id 6839752537 (#2929); web rorasocial.com; Android in Play closed testing (#2913). The iOS listing is live once the owner presses "Release This Version" (D5) |
| Channel Hub: rooms and chat channels, including private ones | App: Channel Hub private channels (`blocks/features/channel-hub/contracts/fixtures/switchboardScenes.js:318`) |
| Reader: save works to finish later | App: `pages/versePreviewGuide.js:28` ("Save works to finish later") |
| Showcase Wall: star the ones you love | App: `components/engagement/StarBurst.jsx:4` (Showcase's golden star) |
| The Aesthetic Verse: boards, follow people, a taste tracker that says when it's still forming | App Store screen 06 (Boards, followers/following, Tracker, "FORMING"); app `AestheticPhoneSettings.jsx:248` |
| Look inside any public Verse before you join; ask to join an invite-only one (and the owner decides) | App Store screen 04 (Verse details); app `pages/versePreviewGuide.js:92` ("This Verse is invite only. Ask to join, and its owner decides."), `main/inbox/inboxEventRegistry.js:145` (the owner accepts or declines) |
| Describe it: name, address, who can come in, description; cover, background and banner optional | App: `VerseGenerateFlow.jsx:1262-1264` (access), `:1546-1547` (Background, Verse banner), hero visual |
| Rora's AI picks the kind, layout and look, then tells you what it chose and why | App: `AssemblyResultScreen.jsx:6` ("why it chose what it chose") |
| It usually takes under a minute | App: `assemblyProgress.js:229` |
| Rora asks first; an AI tool from Anthropic; only what you describe; name, messages and photos aren't sent; no training | App: `aiSetupConsent.js` AI_CONSENT_COPY (one-time consent); Privacy r20 Anthropic entry and "AI-assisted Verse setup" |
| Access: only people you invite / anyone with the link / listed in the Library | App: `VerseGenerateFlow.jsx:1262-1264` |
| Command Panel: invites, roles and moderators, reports and bans, design and insights | App Store screen 08 (Insights, Members, Moderation, Design); app `commands/pages` (Invite, `CommandRolesPage.jsx`, Moderator, Ban, `ModerationReportsPage.jsx`). "Join requests" was dropped from this line: they are decided in the inbox, not the Command Panel |
| Restyle, and undo what you don't love | App: `designStudio/DesignStudioOverlay.jsx:517` (undo) |
| Archive a Verse and bring it back | App: `CommandVerseLifecyclePage.jsx:91` |
| Your feed: a little of every joined Verse, plus Friends Corner | App: `main/sections/FeedSection.jsx:1520` (Friends Corner); Privacy r20 "Main can show eligible published work from joined Verses" |
| Look Into brings Verse conversations into Messages | App: `main/messages/components/LookIntoRail.jsx`; Privacy r20 "direct messages (including Look Into)" |
| Five tabs: Feed, Messages, Verse Hub, Overview, Profile | App: the dock labels in `MainShell.jsx` |
| A subaccount in every Verse: name, picture, banner, bio; the @handle stays the same | App Store screen 06 ("rora.Aesthetic", "@rora", "tied to one profile") |
| Groups, photos, videos, GIFs; reply, forward, edit, unsend | App: `GroupCreateModal.jsx`, `GifPickerModal.jsx`, `ThreadMessageActions.jsx` (Reply, Forward, "Edit message", unsend) |
| 16–17: DMs and calls only with people they follow or have added as friends; no personalised feed; not suggested to adults in search unless friends | Terms r13 "Minor mode" (and the current-policy notice `release-2-interim`) |
| In public spaces, slurs, hate speech, threats and insults aimed at someone are refused; everyday swearing is fine | Notices `private-spaces-terms` / `private-spaces-interim` (from 25 Nov 2026; they replace the r13/r20 text-check wording) |
| Every uploaded image and video is checked against known CSAM before it's stored; no nudity or sexual content; public images are checked for it | Privacy r20 "Known child sexual abuse material" + the notices `private-spaces-*` (DM nudity checks only with a 16–17 participant) and `provider-gifs-*` |
| Report or block anyone, anywhere, including in messages; ask for a review; report from inside a call | App `CommunityGuidelines.jsx:25` ("report action… block or restrict… ask for review"); Notices ("Reports and blocks work everywhere"); Terms r13 ("You can report someone from inside a call") |
| Choose who can see your profile, message you and send friend requests | App: `main/settings/parentControls.js:5-7` (Profile visibility, Who can message, Who can send friend requests) |
| DMs encrypted in transit and stored encrypted; Rora reads one only for a report, a child-safety hold or a lawful request; calls encrypted in transit, not recorded | Terms r13 "Messages and calls"; Privacy r20 §calls; Notices `private-spaces-interim` (the three cases) |
| Learning: turn it off in Verse Settings → Data & Learning; "Start my taste over"; 16–17 feed not personalised | Privacy r20 "Your settings" ("Turning learning off stops new collection and stops using what was learned"); app `verseSettingsRegistry.js:6`, `AestheticPhoneSettings.jsx:248`; Terms r13 minor mode |
| Delete your account in Settings; 30 days to change your mind | Terms r13 "Leaving, deletion" ("one 30-day recovery deadline", restore while signed in); Notice `deletion-interim` |
| Waitlist: the Privacy Policy covers it; 16+ | Privacy r20 scope ("This notice covers… the waitlist"); Terms 16+ |

**Dropped because I couldn't source them:**
- "Rora is in English";
- "Calls ring while Rora is open";
- "the two never have to mix";
- "Most [Verses] are made by people like you" (now "Others are…");
- "Only to build a Verse" (Privacy r20 also names an embedding service);
- "not end-to-end";
- the audit's "only friends can message them" (the Terms say people they follow or friends);
- "We'll use your email only to tell you when you can join" (not in the policy).

**Correction made while checking:** my first Safety draft followed the base r20 wording ("before a message… is sent, its text is checked"). The live "private spaces" notices (25 Nov) replace it: DM and invite-only text isn't checked. The audit had this right. It is fixed in 11bc3ec19.

## 3. Page weight

Measured on the wire, gzip, cache off:
- **Before:** the old `dist`, served at `/`.
- **After:** the new `dist`, served at `/landing/`.
- Both use the same preview server.

| | Before | After |
|---|---|---|
| First load, phone 390 | 538 KB, 12 requests | **395 KB**, 14 requests |
| First load, desktop 1440 | 538 KB | **469 KB** |
| Full scroll | 915 KB, 15 requests | **500 KB**, 16 requests (−45 %) |
| Fonts | 133 KB | 113 KB |
| Images, full scroll | 683 KB | 280 KB |

The audit's live figures for the old page were 542 / 919 KB, which matches. The data is in `evidence/weight-before.json` and `evidence/weight-after.json`.

## 4. Tests and checks

All runs used the rebased branch.

- **Landing:** `cd rora-landing && npx playwright test` gave **19/19**. It runs on the production build under `/landing/` (`playwright.config.ts`: vite build plus preview).
  - every CTA href, with no API mutations;
  - **no CSP violation under rorasocial.com's exact policy**, read from `rora-frontend/vercel.json`, at 390 and 1440. Every image loads, with no 4xx and no console errors;
  - at 360 and 390: no sideways scroll, no text under 12 px, body copy at 16 px;
  - alt text on every image;
  - meta and landmarks: one h1, the FAQ h2 with 12 h3 buttons, skip to #content, the footer outside main, decorative glyphs hidden;
  - the badge is the official SVG at 40 px or more, and the QR shows only on wide screens;
  - the headline is clear of the collage at 1280, 1366, 1440 and 1536;
  - plus the updated interaction tests: dialogs, Reader, Channel Hub, creation lab, layouts, the feed bridge at 375, 768 and 1440, motion, failed images, the FAQ.
- **Waitlist:** `cd rora-waitlist && npx playwright test` gave **8/8**. The baseURL is now `/waitlist/`, the base the server set; before this the suite pointed at the root. The API is mocked and nothing is submitted.
- **Server's test:** `cd rora-frontend && node --test scripts/staticSites.test.mjs` gave **4/4**. Both committed dists stay on their base, with no root-absolute paths.
- **Builds:** `npm run build` in `rora-landing` and in `rora-waitlist` is clean, and a rebuild leaves 0 changed files (reproducible).
- **Measurement pass** (`evidence/measure.mjs`, final in `measure-final.json`):
  - text under 12 px at 390: 0;
  - contrast misses (computed colour against the effective background): 0 at 390 and 0 at 1440;
  - axe 4 (WCAG 2.0/2.1/2.2 A+AA): 0 violations at both sizes;
  - overflow: 0.

**Screenshots** are in `C:\Users\Joshua\rora-coordinator\refine\landing\shots\new\`: `landing-` and `waitlist-`, `390x844-` and `1440x900-`, `first-screen` and `full-page`.

## 5. Unresolved

- **A16 captures** for Messages and Channel Hub (optional): the phone was PIN-locked. If the owner unlocks it and wants real screens, the test-account-only captures can replace the Messages mock and give the Channel Hub dialog a screen.
- **The App Store link works only after release.** Per D5 the owner presses "Release This Version" right after this ships. Apple licenses the Download badge only for apps that are available, so the release should follow quickly.
- **Waitlist privacy (owner/legal):**
  - the Privacy Policy names the waitlist in its scope but doesn't describe what the waitlist keeps or why;
  - the form still asks for an optional name and Instagram handle;
  - adding a purpose line to the policy, or dropping those fields, needs the owner.
- **The Channel Hub "private ones" claim** rests on Channel Hub's private-channel contract in the app (a fixture), not on a user-facing string. If the coordinator prefers a visible source, cut it to "rooms and chat channels".
- **Desktop app captures** (desktop feed, Design Studio) are gone, not recaptured. The page now uses phone screens only.
- **The waitlist `theme-color`** is still `#090807`, not pure black. It's a visual change outside the §5 copy, so I left it.

## Evidence

- **In the repo:** `docs/reports/landing-refresh-2026-11-30-evidence/`, with home paths masked:
  - **image pipeline:** `make-landing-images.mjs`, `cardbounds2.mjs`, `fontwork.mjs`;
  - **checks and measurement:** `measure.mjs`, `shots.mjs`, `weight.mjs`, `p16.mjs`, `minfloor.py`, `fix_safety.py`;
  - **results:** `measure-final.json`, `weight-before.json`, `weight-after.json`;
  - **Apple badge:** `apple-badge-download-headers.txt` (Apple Marketing Tools, `image/svg+xml`) and `apple-badge-sha256.txt` (sha256 `a26fc5b3…`).
- **Outside the repo:** the screenshots, in `C:\Users\Joshua\rora-coordinator\refine\landing\shots\new\`.
