# Main coverage inventory and ledger: iPhone (Phase 8B), 2026-10-05

**Prepared by:** a read-only helper for the iMac/iPhone lead. No file in any worktree was edited, staged, committed, checked out or stashed. No device was touched.

**What this is.** A coverage ledger for **Main** built from the routes, controls and flags that actually ship in the mobile (Capacitor) build, cross-referenced with the existing iPhone and A16 evidence. "Main" is the product surface: Feed, composer, posts, profiles, Main tabs, messages/DMs, notifications, settings, legal/onboarding and login/session. "Verse" (sub-communities with recipes, layouts and the Command Panel) is inventoried separately in (D) as the next phase. "main" the git branch is never meant here unless written `origin/main`.

## 0. Source, method, legend

| Item | Value |
| --- | --- |
| Worktree / branch | `/Users/josh/Projects/rora-ios-p8b`, `ios/phase-8b-device-testing`, HEAD `cd4021723c9a5b0e8644127f9c3861a5ff88be8c` (docs only after the app source) |
| **Shipped app source** | **`36adbe981dcc7348d1e3896fd402637a47669ad3`** (merge of Android `0bfdd776` + iOS native `8d23fc8b`). `git diff 36adbe98 HEAD -- rora-frontend/` is empty |
| Android branch | `origin/android/phase8b-device-testing` = `0dc91c97`: `rora-frontend/src` **identical** to HEAD |
| `origin/main` | `3b28b1c0` (server follow-up live as `235840be`). Its `rora-frontend/src` **differs** (119 files; it lacks most phone-branch app commits), so it is **not** the shipped client. The follow-up changed no app file |
| Installed on the iPhone now | Recorder build **r3g** = source `36adbe98` + a debug-only NSE recorder (00:36Z 2026-10-04). Last **clean** install: `ee95cb76` (20:20:15Z 2026-10-03). Since `ee95cb76` only `MessagesSection.jsx`, `FeedSection.jsx` and `platform/backStack.js` changed in shipped source |
| Device | iPhone 11 (notch), iOS 27.0, 414x896 pt; accounts `iamnaym0ri` (28, iPhone) / `mr.jj` (30, A16); v2 cohort 28,30 active since 19:11:45Z 2026-10-03 |

**Evidence sources (short keys used in the ledger)**

| Key | Document | Builds / dates |
| --- | --- | --- |
| R1 | `docs/reports/mobile-phase-08b-iphone-device-testing.md` (+ `-evidence/integration-retest-2026-10-02.json`) | Round 1, 2026-10-01/02; owner checks on the round's builds, final clean candidate `2dafbeb2` (owner smoke) |
| PN | `docs/reports/mobile-phase-08b-ios-parity-and-notifications-2026-10-02.md` | 2026-10-02 22:2xZ to 10-03 00:51Z; harness builds `5fca0c93`...`9b7fec9c`; owner checks on clean `7dec8bd5`; clean `9b7fec9c` |
| R2 | `docs/reports/phase8b-round2-ios-closure-2026-10-03.md` (+ `-evidence/receipt.json`) | 2026-10-03 02:48-03:07Z; harness r2a-r2c; clean `cf0a90fb` |
| R3 | `docs/reports/phase8b-round3-ios-convergence-and-device-tests-2026-10-03.md` + `-evidence/ledger.md` | 2026-10-03 17:51Z to 10-04 03:07Z; r3a `379ebb70`, r3b `5a67ed43`, r3c/r3c2 `9e133280` app (r3c2 = `080eba18`), r3d `e2a67c00`, r3e/r3e-clean `ee95cb76`, r3f harness `36adbe98`, r3g recorder `36adbe98` |
| TT | `docs/reports/phase8b-round3-tri-track-status-imac-2026-10-04.md` | 2026-10-04 23:25Z status; server-correlated NSE proof on clean `ee95cb76` |
| CL / DE / NC | `docs/mobile/phase8b-iphone-device-checklist.md` §5-6; `docs/mobile/deferred-evidence.md` (Phase 8 prerequisite scenarios); `docs/mobile/phase8b-notification-contract-v2.md` §10 (phone rows) | plans, not results |
| A3 | `docs/reports/phase8b-round3-android-convergence-and-device-tests-2026-10-03.md` (checkpoint 5) | **A16 only**; app `b56eb442` (window A), `9cecb964` (A2/C2), `69939a05` (D3) |
| A2 / A1 | `docs/reports/phase8b-round2-android-closure-2026-10-03.md`; `docs/reports/mobile-phase-08b-android-device-testing.md` | **A16 only**, earlier rounds (cited only where A3 is silent) |
| SF | `origin/main:docs/reports/phase8b-followup-server-2026-10-03.md` (+ `phase8b-followup-edit-gate-2026-10-03.md`) | server follow-up; §8 client items for C, §9 phone retests |

**Status:** PASS, FAIL, NOT RUN, DEPENDENCY HOLD, PLATFORM LIMIT, plus PARTIAL where only part of a row ran. **Tier:** `clean` (clean candidate, no harness), `harness` (debug build with the iMac's command mailbox; UI driven or measured through it), `recorder` (harness plus NSE recorder), `owner` (owner's observation; build named), `log` (console/probe reading), `fixture` (Swift decision fixtures), `unit` (JS unit tests only), `network` (association files checked over the network), `static` (code/DOM inspection only), `A16-only`.
**Needs:** `owner` = owner present (prompts, airplane mode, lock screen, VoiceOver, passwords); `peer` = the A16/`mr.jj` or the website as the other party; `fixture` = test data or an account that does not exist yet; `B` = a build (C, a clean rerun, a rewritten harness, or a client fix that has not landed); `S` = server (correlation rows, a deploy/config, or a server decision). The B/S reading is this document's assumption (see F1).

**Stale-source rule used below.** Evidence from builds before `ee95cb76` was taken on code that has since changed in places: `9e133280`/`080eba18` (r3c/r3c2) predate the shared accessibility batch (`941555e4`, `9c3428c4`, `cbbbad5c`, `387fdd8a`, `0fa65a78`, `345d7978`, `11c8554b`), the echo-fold fix `069128c3` and the conversation-opening fixes `d6703458`/`69939a05`. Round 1 (`2dafbeb2`) predates ~93 changed files. Files **unchanged** since round 1 in shipped source: `OverviewSection.jsx`, `VersesSection.jsx`, `main/mobile/swipeGestures.js`, `MobileOverlayPrimitives.jsx`, `MainInboxOverlay.jsx`, `platform/NativeFileInput.jsx`, `threadActions/attachmentSave.js`.

## (A) Main route table (shipped mobile build)

Router: `rora-frontend/src/main.jsx:84-137` (one `BrowserRouter`; no mobile-specific route filtering and no route is compiled out of the mobile build: `vite.mobile.config.mjs` only defines env values and copies assets). Native-only behaviours: `/` is rewritten to `/app` before render (`main.jsx:61`); links handed to the app (OS or in-app anchors to the site/app hosts) are accepted only for the allowlist in `platform/urlPolicy.js:2-17` (query keys limited to `invite, inviteToken, invite_token, room, channel, threadId, tab`, `urlPolicy.js:37`); other-origin anchors and `window.open` go to the in-app browser, **https only** (`platform/NativePlatformBridge.jsx:278-291`, `platform/native.js:34-40`); protected attachment links go to native export (`NativePlatformBridge.jsx:281`).

"Link-routable" below means accepted by that allowlist. The OS hands a universal link to the app only for the AASA prefixes `/app`, `/s/*`, `/verse/*`, `/join/*`, `/profile/*`, `/main/*`, `/showcase/*`, `/p/*` (`rora-frontend/public/.well-known/apple-app-site-association`); other allowlisted paths (`/login`, `/settings`, `/terms`...) reach the app only from links inside the app.

Account gates that wrap every route: AuthProvider overlays (birthday `Auth.jsx:405,463`; deletion recovery `Auth.jsx:406,464`; legal consent `Auth.jsx:417,465`; children suspended while any applies, `Auth.jsx:423`) and, for protected routes, `Protect` (`pages/Components/protect.jsx:29-96`) driven by `main/contracts/accountGate.js:37-68` (loading / render / offline screen / restricted screen / redirect to `/login?session=true|expired&next=`).

| Path | Component | Surface | Gating | Mobile notes | Ref |
| --- | --- | --- | --- | --- | --- |
| `/` | `pages/Login.jsx` | Main: auth | public | native rewrites to `/app` first; not an OS-link path | `main.jsx:85`, `:61` |
| `/login` | `pages/Login.jsx` | Main: auth | public; `?session=true\|expired`, `next=` | link-routable; native OAuth branch `Login.jsx:346` | `main.jsx:86` |
| `/register` | `pages/Register.jsx` | Main: onboarding | public; signup availability/waitlist from server (`pages/auth/signupAvailability.js`) | native branch `Register.jsx:431` | `main.jsx:87` |
| `/register/complete` | `pages/RegisterComplete.jsx` | Main: onboarding (OAuth/birthday completion) | public; Google/Apple flows hidden when their flag is off (`RegisterComplete.jsx:80-81`) | link-routable | `main.jsx:88` |
| `/terms`, `/privacy`, `/contact` | `TermsOfService.jsx`, `PrivacyPolicy.jsx`, `Contact.jsx` | Main: legal | public; signed in and not gated, they render as an overlay above the previous screen (`pages/legal/InfoRouteHost.jsx:14-40`) | link-routable | `main.jsx:89-91` |
| `/delete-account` | `pages/DeleteAccount.jsx` | Main: legal/store (Play deletion page) | public by store rule (`main/contracts/storeControls.test.mjs`) | **not** in the link allowlist or AASA: an https link to it opens the website in the in-app browser; relative in-app links still route here | `main.jsx:96` |
| `/child-safety` | `pages/ChildSafety.jsx` | Main: legal/store | public | same as `/delete-account` | `main.jsx:97` |
| `/legal/history`, `/legal/upcoming` | `pages/legal/LegalHistory.jsx`, `UpcomingPolicy.jsx` | Main: legal | public; overlay as above | link-routable | `main.jsx:98`, `:102` |
| `/appeal` | `pages/Appeal.jsx` | Main: account (restriction appeal) | public | link-routable | `main.jsx:103` |
| `/join/:token` | `pages/InviteAcceptPage.jsx` | Main to Verse entry (invite) | public page | link-routable (`?invite...` kept) | `main.jsx:104` |
| `/s/:type/:id/:slug?` | `pages/ShareLandingPage.jsx` | Share landing: Main (post/profile) and Verse (verse-post/board/tracker) | public; redirects to login or target | AASA-claimed; the allowlist accepts only types `post\|verse-post\|board\|profile\|tracker` (`urlPolicy.js:15`) | `main.jsx:105` |
| `/main/:verseName/preview` | `pages/VersePreviewRoute.jsx` -> `VersePreviewPage.jsx` | Verse preview, entered from Main (inside MainShell, section "verses", when signed in) | public | link-routable | `main.jsx:106`; `VersePreviewRoute.jsx:13-21` |
| `/showcase/:verseSlug` | `pages/ShowcasePublicPage.jsx` | Verse (public Showcase wall) | public, read-only context | link-routable | `main.jsx:111` |
| `/p/:token` | `draftPreview/LazyDraftPreviewRoute.jsx` | Track A outreach draft preview (not Main) | public | an OS link with a 43-char token opens the **website in the in-app browser**, never this route (`platform/linkDelivery.js:19-27`) | `main.jsx:114` |
| `/profile/:username` | `pages/ProfileRouteEntry.jsx` -> `MainShell` (forced "profile") + `main/sections/ProfileSection.jsx` | Main: profiles | signed out -> `/login` unless `?share=1` (`ProfileRouteEntry.jsx:18-20`) | link-routable | `main.jsx:115` |
| `/app` | `main/components/MainFrontDoor.jsx` | Main: front door | Protect | -> `/main/verses` when the tour is due, else own profile (`MainFrontDoor.jsx:44-55`); native keeps the start screen up during the redirect (`:61`) | `main.jsx:120` |
| `/forgot-password` | `pages/ForgotPassword.jsx` | Main: auth | public | link-routable | `main.jsx:121` |
| `/settings` | `main/settings/SettingsPage.jsx` (via `pages/Settings.jsx`) | Main: settings | Protect | link-routable; `NativeTrialControls` renders here only when `VITE_MOBILE_PUSH_PROOF=1` (`NativePlatformBridge.jsx:323`, `NativeTrialControls.jsx:11`) | `main.jsx:122` |
| `/verse-settings` | `main/verseSettings/VerseSettingsRootPage.jsx` (Data & Learning, Join Manager, Your Verses, Blocked users, Support access) | Verse management reached from Main: phone menu "Verse Settings" opens a drawer whose "Open Verse Settings" leads here | Protect | link-routable (not AASA) | `main.jsx:123`; `MainShell.jsx:292-501` |
| `/connectors/spotify/callback` | `pages/SpotifyConnectorCallback.jsx` | Main profile connector return (Spotify) | Protect | not link-routable and not in AASA; Spotify connect is unreachable anyway (tile forced "Coming soon") | `main.jsx:124` |
| `/verse/:verseName/*` | `verseNav.jsx` (nested routes `verseNav.jsx:6011-6055`) | **Verse** | Protect; an installed build renders only recipe families it declares, else update-required (`main/contracts/installedClient.js:27-31,59-79`; `verseNav.jsx:940-945`; see B16 item 13) | link-routable | `main.jsx:125` |
| `/main` | `<Navigate to="/app">` | Main | Protect | - | `main.jsx:128` |
| `/main/feed` | `MainFeedRoute` -> `main/sections/FeedSection.jsx` | Main tab "Feed" (phone title `Rora.JoinedFeed`) | Protect | link-routable | `main.jsx:129`; `main/MainContent.jsx:15-23`; `MainShell.jsx:88-90` |
| `/main/messages` | `MainMessagesRoute` -> `main/messages/MessagesSection.jsx` | Main tab "Messages" (DMs, groups, Look Into, calls) | Protect | link-routable; `?threadId=` opens a conversation | `main.jsx:130`; `main/sections/MessagesSection.jsx:1` |
| `/main/verses` | `MainVersesRoute` -> `main/sections/VersesSection.jsx` | Main tab "Verse Hub" (shell) whose content is Verse discovery | Protect; `MAIN_HOME_PATH` (`main/utils/mainHome.js:6`) | link-routable | `main.jsx:131` |
| `/main/overview` | `MainOverviewRoute` -> `main/sections/OverviewSection.jsx` | Main tab "Overview" | Protect | link-routable | `main.jsx:132` |
| `/profile` | `main/components/OwnProfileRedirect.jsx` | Main | Protect | -> `/profile/:own` | `main.jsx:134` |
| `*` | `<Navigate to="/app">` | - | - | - | `main.jsx:136` |

Shell-level Main surfaces that are overlays, not routes (`main/MainShell.jsx`):
- **Phone (what the iPhone shows in portrait):** top bar `:2696-2777` = Back (other profile / Verse preview), title `Rora.<Section>`, Search sheet, a section slot (Feed: Friends Corner; Verse Hub: Library filter), Inbox with count, "Open menu"; menu sheet Settings / Verse Settings (drawer) / Take the tour / Send feedback / Report a bug / Log out (`:233-290`); dock `NAV_ITEMS` Feed / Messages / Verse Hub / Overview / Profile (`:74-80`, `:3167-3209`; hidden while the keyboard is open).
- **Desktop/tablet only:** `.main-top-chrome` (`:2272-2695`), hidden on phones by `main/main.css:1157`: inline search, Inbox popover, "Create on Main" (`:2490-2505`), Quick Access pins (`:2506-2649`), Verse settings gear, Main settings, Browse/Exit Verse Library, Exit Preview.
- **Both:** `MainInboxOverlay` (`:3109`), `MainComposerOverlay` (`:3143`, mounted on phone but with no phone entry, see B3), Verse settings drawer (`:292-501`), `TutorialHost`, support panels. App-wide: `AppNoticeHost` replaces web toasts in the app (`main.jsx:82`); `UserModerationProvider` (block/report) above the router (`main.jsx:79`).

## (B) Main coverage ledger

Phone layout = viewport under 600 px (`main/mobile/useMobileViewport.js:3`); iPhone 11 portrait is 414 pt. **Landscape (896 pt) on an iPhone matches the tablet query** (600-1399 px with a coarse pointer, `main/utils/tabletMedia.js:15-17`), so it gets the tablet layout, which has different controls. The Info.plist allows landscape on iPhone (`ios/App/App/Info.plist`, `UISupportedInterfaceOrientations`). Every row below means portrait unless stated.

"Evidence" cites the key from section 0, then status, tier, source SHA and UTC date/time. Code references (`file:line`) are under `rora-frontend/src/` unless they start with another top-level folder.

**Brief's list -> rows:** login/session/account transitions B1; legal/onboarding B2; Feed and Main composer B3; post/edit/delete/review feedback B4; profiles and Main tabs B5; saves/reactions/comments B3; DM send/retry/history/read/taps B6; notifications/badges B7 (+B17); links/share B8 and B3 (share sheet); camera/media/picker/private playback/export B9; calls B10; navigation/keyboard B11; accessibility B12; background/kill/offline B13; performance B14. Not in the brief's list: B15 and section E.

**Tally of the 105 rows in B1-B15 (iPhone column):** 25 PASS, 23 PARTIAL, 3 MEASURED, 53 NOT RUN, 1 n/a. No row is FAIL on the iPhone, but B16 lists 17 code-reading findings that predict failures. Most PASS rows are harness or owner observations on builds older than `36adbe98`; only the v2 re-verify, the recorder NSE run (enrichment, hidden previews, quiet updates) and read-here ran on `36adbe98` source (r3f harness, r3g recorder), and nothing has run on a clean `36adbe98` build. Earlier defects found on the iPhone (M1, K1, N1, B1, the dead fallback-card buttons) were fixed and are recorded as PASS on their fix builds.

### B1. Login, session, account transitions

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Password login, keyboard, errors | `/login`: identifier; password (show/hide); "Log in"; "Forgot password?"; "Create an account"; error actions ("Submit an appeal", "Set a password instead", "Join the waitlist"...); footer Terms/Privacy/Contact (`pages/Login.jsx:173-205,319-774`) | **PARTIAL.** Login fits keyboard open/closed, sign-out/sign-in: PASS, owner, clean `7dec8bd5`, 2026-10-02/03 ~23:55-00:25Z (PN §4, §7, §9). Session held across cold starts (R1 I1, `7a2c7131`). Owner signed in as `mr.jj` and back during D3: performed, clean `ee95cb76`, 2026-10-04 ~00:0x-00:3xZ (R3 §11). Keyboard submit and inline errors (`role=alert` fix `4b217d52`): NOT RUN (R3 §5 "pending") | A3: sign-in PASS (`69939a05`, 00:24:18Z); A2: password + IME Go PASS | owner; B (`Login.jsx` changed after `7dec8bd5`) |
| 2FA | Login 2FA step: code -> "Verify and sign in", "Start over" (`Auth.jsx:268-297`); Settings -> Sessions & Password -> 2FA on/off (`main/settings/components/SettingsSessionSection.jsx:32-254`) | NOT RUN | none | owner; fixture (2FA account and its mailbox) |
| OAuth sign-in / sign-up / link | Login, Register, Settings "Connect": iOS `ASWebAuthenticationSession` (ephemeral) returning to `roratrial://oauth/return` (`platform/mobileOAuth.js:32-109`; `ios/App/App/SceneDelegate.swift:99-128`). Google and Discord shown; Apple hidden (flag default false, `main/utils/authProviders.js:27-31`) | NOT RUN | none | owner; fixture (provider accounts); DE "Real OAuth registrations" |
| Email sign-up / waitlist | `/register` 3 steps (provider buttons; email, password, birthday screened by `POST /auth/signup/eligibility`; 6-digit code; username, display name, backer key, Terms checkbox); `waitlist_only` mode -> `SignupClosedOverlay`; `/register/complete` | NOT RUN | none | owner; fixture (disposable mailbox); S (signup mode) |
| Forgot password | `/forgot-password`: email -> code -> new password; "Use a different email" | NOT RUN | none | owner; fixture (mailbox) |
| Log out | Phone menu "Log out" (`main/MainShell.jsx:280-286`); Settings header "Log out"; Sessions "Log Out". Server detaches this phone; client clears credential, delivered notifications, badge 0 (`platform/pushReconciler.js:27-31,78-84`) | **PASS** (v1): badge gone after sign-out, login fits; owner, clean `7dec8bd5`, 2026-10-02/03 (PN §5.4, §7). v2: the iPhone's logout of `mr.jj` left the shade empty, observed at re-verify 00:30:51Z 2026-10-04 (R3 §11; logout itself on clean `ee95cb76`, owner) | A3: Settings "Log out" PASS 00:14:05Z; native state cleared PASS 00:14:08Z | B (rerun on C) |
| Session end (440 / 401) | 440 or a 401 `/me` -> `/login?session=expired`; r5: binding check only, never a clear | **PASS**, harness r3b (`5a67ed43`), simulated triggers (`window.onSessionTimeout`, `/me` pointed at a 401 route), 2026-10-03 18:10-18:11Z (R3 §4 D1) | A3: r5 end-to-end PASS (401 kept, 440 kept); A2 synthetic PASS | B; static note: the "session expired" notice may be lost by the native full-page reload (`Auth.jsx:129-139,165-171`) |
| Cold start with a live session | launch -> `/app` -> own profile; shade, binding and icon kept | **PASS**, harness r3b, 2026-10-03 18:03-18:07Z (R3 §4 D1 cold) | A3 r5 PASS | - |
| Account switch on one phone | No switcher: Log out, then sign in; the document reloads and the tree remounts per account (`platform/sessionBoundary.js:34-37`; `platform/NativeAccountScope.jsx`) | **PARTIAL.** Performed by the owner in D3 (clean `ee95cb76`, 2026-10-04). Cross-account checks (drafts, inbox, attachment previews, temp files, push): NOT RUN (R1 §6; CL §6 "Session") | A3: three sign-out/sign-in cycles in D3 PASS | owner; peer |
| Offline / backend unavailable | Cold start: "Rora can't be reached", "Try again", "Sign in with a different account" (`components/AccountStateScreen.jsx`); warm: screen kept, quiet retry on `online` (`pages/Components/protect.jsx:54-61`) | **PARTIAL.** Simulated `/me` failure: no banner, recovered on `online`; PASS, harness `97680afd`, 2026-10-03 00:29Z (PN §4 B1). Real airplane mode: NOT RUN | A2: WebView offline emulation PASS | owner (airplane mode) |
| Restricted states and Appeal | AccountStateScreen: suspended (+Appeal), banned, eligibility review; `/appeal` form (statement >= 20 chars) | NOT RUN | none | fixture (restricted account); S |
| Deactivate / delete / deletion recovery | Settings -> Account Lifecycle: Verse handover, "Deactivate account" (1-90 days, password), "Delete account" (password or code) -> `DeletionRecovery` "Restore my account" (`settings/components/SettingsDangerZone.jsx:57-478`; `components/DeletionRecovery.jsx`) | NOT RUN (destructive) | none | fixture (disposable account); owner. Deactivation locks sign-in until the chosen date |
| Sessions list, "End this session", change password | Settings -> Sessions & Password: "End session" / "End all sessions"; "Change password" (signs out other sessions) | NOT RUN (TT §3.2; SF §9.5: doubles as the real `revoked` binding test) | none | owner (website); S (correlation) |
| D3: same account on two phones | both phones `mr.jj`; log out one | **PARTIAL.** D3-a shown on the iPhone (owner, clean `ee95cb76`, 2026-10-04 00:13Z). D3-b iPhone half NOT RUN: server rows show it never reached Apple (TT §3.3) | A3 attempt 4 PASS (A16 side) | owner; peer; S (redo after the APNs fix, SF §9.1) |
| Signed-out link -> login -> destination | `/login?session=true&next=...` | NOT RUN (R2 I3) | A2 PASS (final APK) | owner |

### B2. Legal and onboarding

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Legal consent gate | `LegalConsentOverlay`: Terms/Privacy/History/Contact links, checkbox -> "Accept and Continue", Retry, "Log out" (`components/LegalConsentOverlay.jsx:6-107`) | NOT RUN | none | fixture or S (an account/release that needs acceptance; DE: legal activation false) |
| Birthday gate | `BirthdayCompletion`: Month/Day/Year -> "Save and continue", "Log out" (`pages/auth/BirthdayCompletion.jsx:22-61`) | NOT RUN | none | fixture (account with `birthdayRequired`, e.g. a new OAuth account) |
| Legal pages | `/terms`, `/privacy`, `/contact`, `/legal/history`, `/legal/upcoming`: overlay over the current screen when signed in; "Contents" dropdown; previous/next section; Settings -> Legal "Open Terms"/"Open Privacy" | NOT RUN | none | B; static candidate defect: `mailto:` links show "This link cannot be opened." in the app (`platform/NativePlatformBridge.jsx:278-287`, `platform/native.js:34-40`) |
| Store pages | `/child-safety` (mailto, report.cybertip.org), `/delete-account` (points to Settings or mailto) | NOT RUN | none | same mailto note |
| Front door and first-run tour | `/app` waits up to 2.5 s for `GET /rora/main/onboarding`, then Verse Hub (tour due) or own profile (`main/components/MainFrontDoor.jsx:18-61`). Tour: 14 steps across Verses / You / Main / First steps ("Show me around" / "Skip for now", Next, Back, Skip; it switches sections itself) (`main/tutorial/tutorialStory.js:79-298`); "Take the tour" in the phone menu. First-steps checklist (Browse the Library, Create a Verse, Find people, Invite people, Edit my profile; phone floating button -> sheet), celebration card (`main/tutorial/tutorialTasks.js:19-74`, `TutorialChecklist.jsx`, `TutorialCelebration.jsx`) | **PARTIAL.** `/app` -> own profile on every cold start (R3 §5 "first content (profile)", harness). Tour, checklist: NOT RUN | none | fixture (fresh account, or a reset tutorial record); owner |

### B3. Feed and Main composer

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Feed list | `/main/feed` = Joined Verse Feed (`GET /rora/main/feed/joined-verses`, `main/sections/FeedSection.jsx:1489`): **Verse posts only** (server filters `verse_subaccount_id NOT NULL`, `backend-logic/roraArch/services/contentDeliveryService.js:188`); bundles by Verse with "Open Verse"; infinite scroll 30/page; "Retry"; "No verse packets yet."; no pull-to-refresh; Friends Corner in the phone top-bar slot | **PASS (layout).** `Rora.JoinedFeed` title, card actions, ... menu open/close, edge-to-edge pictures: owner, round 1 builds (R1 §4A). Title clear of actions: harness `5fca0c93`, 2026-10-02 (PN §4). Picture 376/414 pt: harness r3c2, 2026-10-03 18:37Z (R3 §5). Paging, empty and error states: NOT RUN | A3: Feed visually unchanged (0 differing px) | B (`FeedSection.jsx` changed after `ee95cb76`: `9cecb964`) |
| Feed card actions | Media tile: like (+double-tap like), comments, share, "Enter"; phone ... menu = Save/Report (`main/components/PostMoreMenu.jsx`). Generic/recipe cards: like, comment count -> the Verse, Save, Share, "Enter Verse"; **no Report** on generic/recipe cards | **PARTIAL.** Fallback-card Like enabled, Comment -> `/verse/rora-verse/feed`: PASS, harness r3d `e2a67c00`, 2026-10-03 18:43Z (R3 §5). Like toggle NOT RUN (would notify the A16). Save, Report, Enter: NOT RUN | A3: generic card like/comment act PASS (probe; like refused at DevTools, no server change) | peer (consent to notify); B |
| Comments (phone sheet) | list; reply; edit own (Save/Cancel); delete own ("Confirm delete"); report others; "Write a comment..." + "Post"; draft survives restarts; drag down to close (`FeedSection.jsx:569-830,1174-1313`) | **PARTIAL.** Full width above the dock, scrolls, takes the keyboard, swipe-down closes: owner, round 1 (R1 §4A; final smoke on clean `2dafbeb2`). Open/closed states: PASS, harness r3c2 18:37Z. Mid-animation frame: NOT RUN (owner glance). Post/edit/delete/report a comment: NOT RUN | A3: sheet is a named dialog, focus, Back PASS; Back regression fixed in `9cecb964` | owner; peer; B (sheet changed in `0fa65a78`, `9cecb964`) |
| Saves | ... -> Save / Unsave ("Saved {Verse} {item} to main profile"); Profile -> Saved -> full view (like, comment, share, Unsave, "View Inside Verse") (`main/profileLibrary/SavedContentFocusOverlay.jsx:180-446`) | **PARTIAL.** Saved card layout and Verses<->Saved swipe: PASS, harness `21c55617`, 2026-10-02 23:29Z (PN §4). Save/Unsave action: NOT RUN | none in A3 | B |
| Likes (reactions) | like, double-tap like | NOT RUN (deliberately withheld, R3 §5) | A3 probe only | peer |
| Report post / comment | ... -> Report: reason + details -> "Report received" (`main/moderation/ReportUserModal.jsx`) | NOT RUN (menu opened only, R1) | none | fixture; S (report reaches the queue) |
| Share a post | Share sheet: "Copy Link"; "Share with another app" (native share, app only, `main/components/ShareSheetModal.jsx:837-840`); Email / X / Reddit (`window.open`); "Copy for Discord"; "Send in Rora" to threads/friends | NOT RUN | A2: "Share with another app" -> Android share sheet PASS | owner; static candidate defect: Email share gives "This link cannot be opened." and "Email share opened." (`ShareSheetModal.jsx:130-134,155-158,563-569`) |
| **Main composer ("Create on Main")** | Compose (Tweet <= 280 / Post with media, caption <= 2000, @mentions) -> Edit (image filters/crop/text; video trim) -> Publish (visibility, who can reply, likes/comments, "Mark as sensitive"); discard confirm; journaled send with "Check outcome / Retry / Stop waiting" (`main/composer/**`, `MainComposerOverlay.jsx:124-293`) | NOT RUN. **Static: no entry on the phone layout.** "Create" sits in `.main-top-chrome` (`MainShell.jsx:2490-2505`), hidden on phones (`main/main.css:1157`, in the `max-width: 599.98px` block at `:1125`); the phone top bar (`MainShell.jsx:2696-2777`) and menu (`:233-290`) have no Create; the other two entries are tablet-only (`main/sections/OverviewSection.jsx:4448-4474`, `pages/VersePreviewPage.jsx:869-896`) | none | owner/product decision; B (fix or confirm); fixture (harmless media) |
| Composer media | iOS system menu (Photo Library / Take Photo / Choose File) via `platform/NativeFileInput.jsx`; <= 6 files, <= 8 MB, jpeg/png/webp/gif/mp4/webm; HEIC refused | NOT RUN (no phone entry) | none | owner; static: `.mov` not in the client list, GIFs flattened to JPEG, upload progress stays 0 % (`main/composer/lib/mediaUtils.js:6,80`; `MainComposerOverlay.jsx:208-216`; `composer/hooks/useContentCreate.js:35,71`) |
| Sensitive post hold; under-18 restriction | "Mark as sensitive" -> held ~2 min, then published; a 16-17 account sees only the restriction | NOT RUN (R2 I3: needs an owner post; no accessible underage account) | none (A1: "sensitive-mark flow" not done) | owner; fixture (underage account); S |
| Create refused / held | 422 `content_refused` -> toast, red text on Publish, recovery panel ("Clear saved attempt"); a held create shows the normal "Content published to Main." with no hold cue (`MainComposerOverlay.jsx:274,283-289`; `platform/RecoveryActions.jsx:18-27`) | NOT RUN | none | fixture/S (text the gate refuses); B |

### B4. Post edit, delete and review feedback

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Delete a Main post | Own profile: phone ... sheet "Delete posts" (`main/sections/ProfileSection.jsx:7351`) -> selection mode -> "Are you sure you want to continue?" -> `POST /rora/main/content/delete-batch` (`:3814-3856`); tablet long-press single delete | NOT RUN. **Static: likely a no-op today.** The server always returns the profile as `contentModel: "profile_verse_library_v1"` (`backend-logic/roraArch/mainController.js:693,2314`), the profile then renders the Verse library, and the delete toolbar is suppressed for that model (`ProfileSection.jsx:5698`) | none | fixture (harmless own post); product answer (where are Main posts shown and deleted?) |
| Edit a Main post | **Does not exist** in the client or the server (Main routes are create, delete, like and comments: SF edit-gate report row E5) | n/a | n/a | - |
| Edit a Verse post (reached from Main via Enter / Open Verse): **edit held for review, caption-only edit hold, refused edit 422** | Aesthetic phone composer (`verses/aestheticPhone/AestheticPhoneComposer.jsx:582-607`), Atlas and Discovery Loop composers (`POST /verses/aesthetic/posts/update`), Reader works (`PATCH .../reader/works/:id`, `blocks/features/reader/useReaderRuntime.js:539-573`). Server (live since 04:29Z 2026-10-04): refused -> 422 `content_refused`; held -> 200 + `review:{status:"in_review"}`; caption-only edit of an approved picture post is hidden ~1-2 min | NOT RUN on both phones (TT §3.2; SF §9.3). **Client at `36adbe98` has no `review` / `in_review` / `content_refused` handling** (rg finds none): a held edit returns to the feed like a save (Reader says "Changes saved."); a 422 shows the server's `error` text in the composer (`AestheticPhoneComposer.jsx:604-606`) | none | S; B (C: "Your edit is in review" and 422 handling, SF §8); fixture (`[8B test]` post on account 54, SF §9.3); owner; peer (other phone confirms it is hidden) |
| Owner moderation notice and appeal | Under your own moderated Feed post: "This post is currently {soft hidden\|quarantined\|removed}..." + "Appeal this decision" (`FeedSection.jsx:303-338,2071-2105`) | NOT RUN | none | fixture (moderated post); S |

### B5. Profiles and Main tabs

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Dock tabs | Feed, Messages (unread badge, 99+), Verse Hub, Overview, Profile (`MainShell.jsx:74-80,3175-3204`) | **PASS.** No grey tap flash, no stuck lift, active section clear: owner, round 1 (R1 §4A; blur fix I7). The unread count in the dock's accessible name (`e3c89459`): code only; the inbox button's name ("Open inbox, 2 unread") was read on harness r3c `9e133280`, 2026-10-03 18:16Z | A2: 0 unnamed controls on all tabs | - |
| Own profile | tabs `content` "{username}'s verses" / `saved` "Saved" (`ProfileSection.jsx:5727-5747`; phone swipe between them `:3447-3499`); action row Edit profile, Share, ... sheet (Friends · N, Account settings, Delete posts) (`:7336-7384`); counts Friends / Subaccounts / Verses / Verse posts; activity bar (Verse / Connections / Friends deck: Connect Discord, Remove Discord, Disconnect Spotify) (`main/profileActivity/ProfileActivityBar.jsx:345-392`); Backer badge | **PARTIAL.** Edit profile and SUBACCOUNTS fit; pinned switcher; half-height empty tabs; Friends sheet -> friend: owner, round 1 (R1 §4A). Verses<->Saved swipe: harness `21c55617` (PN §4). Activity bar actions: NOT RUN | A1 owner profile batch | B (`ProfileSection.jsx` changed after round 1) |
| Profile Verse library (Verse cards on a profile) | Like; Comments (reply, edit/delete own); Share; "Preview Verse" (returns to the same scroll spot); owner ... "Verse post settings" (visibility, Archive post, Remove from Main) (`main/profileLibrary/ProfileVerseLibrary.jsx:101-245,363-637`) | **PARTIAL**: "Preview Verse" label fits (PN §4, harness). Actions: NOT RUN. VoiceOver of its count buttons is an open owner item (R2 §9) | none | owner; fixture |
| Edit profile | Phone: three pickers (Avatar, Display banner, Page background) each with Undo; "Cancel" / "Save changes" -> `POST /rora/main/updateProfile` ("Profile visuals updated."); drag down to close. No crop; bio, name and links are not editable here (`ProfileSection.jsx:7029-7324`) | NOT RUN (layout only, R1) | none | owner (iOS chooser, camera prompt) |
| Another person's profile | Phone: "Message" / "Talk To {name}" (`POST /rora/main/messages/thread`); Add friend / Requested / Accept; Share; ... sheet (Mutuals, Unfriend with `window.confirm`, Unsend or Reject friend request). Private non-friend: limited view. **No Block or Report on the phone layout**: the corner menu holding them is hidden (`main/main.css:30022-30026`) and the phone sheet lacks them (`ProfileSection.jsx:7336-7384`) | **PARTIAL.** Message fits, no back pill: owner, round 1. Back from a DM's profile -> same conversation and scroll: PASS, harness r3c2, 2026-10-03 18:23Z (R3 §5). Unknown profile -> "Profile not found. Retry": harness r3c2 | A2: Back from profile PASS | B; peer |
| Friend requests | profile action row and ... sheet; search rows for private non-friends ("Send Friend Request" / "Requested" / "Pending", `MainShell.jsx:2380-2390`); inbox Accept/Reject | NOT RUN (R1 §6: people search on a private account) | none | peer; fixture (private account) |
| Block / restrict / report a person | `main/moderation/BlockUserModal.jsx` (Block or Restrict, `POST/DELETE /rora/main/settings/blocks`), `ReportUserModal.jsx` (13 reasons, details <= 2000). **Phone entry points: DM details sheet only** ("Block X", "Report this user", `main/messages/MessagesSection.jsx:4944-4951`, handlers `:2069-2090`); blocked list in `/verse-settings` | NOT RUN | none | peer (consent); S; product/compliance (Apple 1.2 asks for blocking reachable in-app) |
| Search | phone Search sheet: people mode (`GET /rora/main/users/search`, limit 12; row opens profile) or Verse mode on the Verse Hub ("Open", "Preview"); recent searches (up to 20 per mode, swipe left to delete, "Clear all"; localStorage `rora.main.recent-searches.v1:<userId>`) (`MainShell.jsx:98-121,1364-1685,2795-3075`) | **PARTIAL.** Sheet closes upward: owner, round 1. Results, request button, recents: NOT RUN | none | fixture |
| Overview tab | Phone: chips Total / Active / Off / Unread; "Search subaccounts by Verse"; subaccount rail; preview card (Open panel, Enter verse, ... = Set as default, Pin/Unpin, Deactivate with 24 h / 7 d / 30 d / manual); membership widget (role badge; Enter, Mute, Make default, Pin, Share this Verse, Invite people, Go dormant / Come back, Leave Verse); polling 30 s visible / 90 s hidden (`main/sections/OverviewSection.jsx:3470-3642,3868-4274`) | **PASS** (rail and panel only): rail selects the centred chip, panel open/expand/collapse/close: owner, round 1 (R1 §4A); `OverviewSection.jsx` unchanged since round 1. Controls (default, pin, mute, deactivate, leave, share, invite): NOT RUN | A1 owner Overview batch | owner; fixture (joined/owned Verses); B (rerun on C) |
| Verse Hub tab (shell only) | title, "Browse Library"/"Exit", Library filter (iOS wheel), "Preview Verse" | **PARTIAL.** Library filter opens the iOS wheel: owner, round 1. "Preview Verse" label fits: harness `21c55617` (PN §4) | A1: tab titles and swipes PASS | content: section D |

### B6. Messages and DMs

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Thread list | "Search contacts" -> start DM; "+" create group; rows (unread count, "Restricted"); "Look Into" tab or swipe; no requests, pin, mute or archive (`main/messages/components/ThreadList.jsx`) | **PARTIAL.** Messages shows at once on return; one subscription per visit: owner + log, round 1 (R1 §4B) | A2: behind-the-list read credit PASS | - |
| Send text | "start yapping", Enter sends; the row is greyed while pending (`main/messages/components/MessageComposer.jsx:33-131`) | **PASS**: one POST, pending -> confirmed in ~1 s: harness `9b7fec9c`, 2026-10-03 00:49Z (PN §6). Owner replies from the iPhone in window A: clean `ee95cb76`, 2026-10-03 20:37-20:48Z (recorded in A3 §6) | A3 E1-E8 PASS | B |
| Send failure, retry, offline | "Not confirmed · Tap to retry" (unknown outcome), "Not sent · Tap to try again" (`platform/reliableSendPolicy.js:71-74`; `MessagesSection.jsx:4388`); retries at 1.5/3/6/12/20 s; 429 waits 20 s | NOT RUN on the iPhone (R2 I3; TT §3.2). Owner offline send on `7dec8bd5` found the banner defect, fixed in `97680afd`; re-check pending | A1: lost response, 429, 401, offline PASS; A3: lost-response retry PASS with an open ~2.2 s duplicate (SF §4.3) | owner (airplane mode); peer; B (C duplicate fix) |
| History: "Load older messages" | button only, Main DMs only, `limit=40&before=` (`MessagesSection.jsx:837-856,2358-2365,4052-4056`); Look Into has no paging | NOT RUN. **Known client defect:** the button disappears after any since load (SF §4.4; fix recommended for C) | NOT RUN | fixture (thread > 40 messages); B (C) |
| Read state | read credited only while the conversation is on screen; "Unread messages" divider; previews "N new messages"; no "Seen", receipts or typing | **PASS.** Read-credit rules: log, round 1 (R1 §4B). **Read here**: notification removed, icon 5 -> 2: recorder r3g (`36adbe98`), 2026-10-04 03:07:10Z (R3 §11). Read elsewhere: NOT RUN | A3 E1/E2 credited; A2 PASS | owner; peer (read elsewhere) |
| Tap a notification into the DM | `/main/messages?threadId=` with a launch cover | **PASS (v1)**: owner, round 1 n1-n7 (R1 §4C) and owner on `7dec8bd5` (PN §5.4). Cold tap with the new JS: NOT RUN (R2). v2 warm/cold tap: NOT RUN (TT) | A3: warm tap, cold tap (C2), launcher resume PASS | owner; peer |
| Message actions | trigger / 420 ms long-press / tap-select: Reply, Forward, Copy text, Edit message, Save image/file, Report message, "Unsend for everyone" -> "Confirm delete"/"Cancel"; swipe left to reply (`components/threadActions/ThreadMessageActions.jsx:247-347`) | **PARTIAL.** Items and placement: harness `5fca0c93` (PN §4); M1 owner-confirmed; "Copied": owner `7dec8bd5`; swipe-left reply: harness; Unsend confirm visible and cancellable: PASS, harness r3c2, 2026-10-03 18:36Z (R3 §5); offline edit notice: simulated. Edit/unsend completion, Forward, Report, Save: NOT RUN | A3: keyboard path PASS; A2: menus PASS | peer; B (menu code changed after r3c2: `941555e4`, `9c3428c4`, `cbbbad5c`) |
| Attachments | paperclip -> iOS system menu; <= 3 files x 12 MB; "Up to 3 attachments per message."; images inline, files -> native export | **PARTIAL.** Synthetic 4 -> 3 cap: harness `7f9226c0`, 2026-10-03 00:32Z (PN §4, not picker proof). Real picker 4 -> 3, send, cancel: NOT RUN (R2, R3, TT) | A2: real pickers opened and cancelled PASS; A1: 4 -> 3, 13 MB refused | owner; peer |
| GIF picker | "Open GIF picker", search, tiles, "Load more", "Powered by GIPHY" | NOT RUN | none | owner; DE D-9 (GIF bytes come straight from Giphy) |
| Shared post / board cards | tap -> Verse preview, or "Open post" / "Join and open" / "Not now", or author profile `?post=`; Join Verse modal | NOT RUN | none | peer (send a share) |
| Groups | create (name, picture, friends); details: edit, invite, admin, transfer ownership, leave | NOT RUN. "Group with two senders" cannot run: no third adult account (TT §3.2) | none | fixture (third adult account); coordinator |
| Close DM, Block, Report (details sheet) | Info -> "Close DM with X" ("Keep it"/"Close DM"), "Block X", "Report this user" | NOT RUN | none | peer (consent) |
| Look Into | Verse conversations inside Main Messages (Verse DMs, Channel Hub channels, Reader/Showcase work discussions): groups with unread, reply-target picker ("Everyone" or a person), "Open" / "Enter Verse"; server capabilities `canPreview` / `canReply` / `canSendMedia` / `canEnterVerse` / `canMarkRead` (`main/messages/components/LookIntoRail.jsx`, `LookIntoNativeConversation.jsx`) | NOT RUN (SF §9.4 "a Look Into message appears"). Static: channel replies post to `/verses/:id/channel-hub/messages/send` (`blocks/features/channel-hub/runtime/send/reliableSendTransport.js:117`), which the recipe-compatibility gate refuses for this build (see B16 item 13) | A3: fixes unit-tested only | fixture (joined Verse conversation); peer; B/S (recipe-key fix) |
| Durable draft | per conversation, survives an app kill (files do not) | **PASS**: harness `cf0a90fb`, 2026-10-03 03:04Z (R2); harness r3c2 18:27Z (R3). Cross-account isolation: NOT RUN | A2: draft survived offline, Home, resume PASS | - |
| Opening a conversation | loading, then messages, never a false "No messages yet." (`d6703458`, `69939a05`) | NOT RUN (fix installed since r3f/r3g) | A3: 0 of 3 flashes PASS | B |
| Keyboard in a DM | newest message stays in view; header stays; notices sit above the keyboard | **PASS**: K1 owner-confirmed (`2a756c2d`); I8 (`25789e3e`); N1 harness `5d36d89a` (PN §4) | A2 PASS | - |
| Messages regression (SF §9.4) | two quick incoming; edit then delete without reopening; Look Into message; stream down and up | NOT RUN | NOT RUN | owner; peer; S |

### B7. Notifications and badges

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Push permission | Settings -> Notifications -> Phone Notifications: prompt only on turn-on; "Open phone settings" when blocked; per-device rows; "Check this phone again" (`main/settings/components/SettingsPush.jsx:31-186`) | **PARTIAL.** Authorized, banners, Show Previews When Unlocked: recorded 2026-10-02 23:27Z (PN §5.4). Push row layout: owner, round 1. Deny -> iOS Settings -> return: NOT RUN | A2: deny -> grant PASS (after `de86d8c9`) | owner; static note: the account preference persists only after "Save changes" (`SettingsPush.jsx:81-107`) |
| v1 delivery | foreground, background, locked, closed, same DM open | **PASS**: owner, round 1 n1-n7 (R1 §4C); v1 with the extension embedded: owner `7dec8bd5` (PN §5.4) | A1/A2 | - |
| v2 adoption and binding | registration `protocol: 2`; binding check `active` | **PASS**: harness then clean `ee95cb76`, 2026-10-03 20:18-20:20Z (R3 §10); re-verify r3f `36adbe98`, 2026-10-04 00:31Z (R3 §11) | A3 PASS | - |
| Real extension enrichment | names, picture, `rora.conversation.n*` categories | **PASS** twice: server-correlated on clean `ee95cb76` (delivery 62, event 1781, 2026-10-03 20:37:57Z; TT §3.1); recorder r3g, three pushes, 2026-10-04 00:40-00:42Z (R3 §11; correlation requested) | A3: renderer on real deliveries PASS | S (correlate the recorder run); B (repeat on clean C) |
| Hidden previews | "You have N new messages" | **PASS**: owner, real pushes, recorder r3g, 00:40-00:42Z | A3: lock-screen previews on/off PASS | B |
| Quiet updates | passive, silent, badge +1 | **PASS**: recorder r3g, 00:41Z | A3 grouping PASS | - |
| First-alert sound / wake | - | NOT RUN (the screen did not wake; Focus/Silent unknown) | A3 alerting PASS | owner |
| Remaining contract §10 rows | 9+ wording with the real badge; 10-minute re-alert; read elsewhere; open-thread suppression (v2); warm/cold tap (v2); stale cleanup | NOT RUN (TT §3.2; NC §10) | A3: open-thread suppression and taps PASS | owner; peer |
| Rows that cannot run as written | generic fallback (airplane during delivery); group with two senders | NOT RUN (TT §3.2) | - | coordinator decision; fixture |
| Logout / account switch privacy | no pushes after logout; credential cleared; badge 0 | **PARTIAL**: v1 badge cleared (owner `7dec8bd5`); v2 shade cleared after the D3 logout (observed 00:30Z). D3-b: NOT RUN | A3 D3 PASS | owner; peer; S |
| Icon badge | authoritative `GET /push/badge`; account fence; late-answer fence (`platform/badgeSync.js`) | **PASS**: total after a foreground: harness, 2026-10-03 02:58Z (R2); D2 (no foreground needed): harness r3b 18:02Z; another account's answer dropped: harness r3b 18:12Z (R3 §4). Late/out-of-order: unit only. Badge fence after a clear (`8d23fc8b`): not device-checked | n/a (Android makes no badge call) | B |
| In-app inbox | Mail icon -> phone sheet from the top: tabs All / Unread / Requests / Content / Mentions / Social; "Mark all read"; select -> "Delete selected"; Refresh; tap a row = mark read + navigate; inline Accept / Reject / Approve / Decline; Dismiss; "Load more" (50/page). Unread count every 60 s + realtime; list refetch every 25 s while open (`main/components/MainInboxOverlay.jsx`, `MainInboxItem.jsx`, `main/inbox/useMainInbox.js`). Event types and tap targets: B17 | **PARTIAL**: accessible name with count ("Open inbox, 2 unread"): harness r3c, 2026-10-03 18:16Z. Opening, tapping items, actions, mark read: NOT RUN | none | peer (generate events); static notes: "Mark all read" leaves actionable rows counted; the icon badge is not refreshed by inbox reads |

### B8. Links and share

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Universal links | AASA claims `/app`, `/s/*`, `/verse/*`, `/join/*`, `/profile/*`, `/main/*`, `/showcase/*`, `/p/*` (`rora-frontend/public/.well-known/apple-app-site-association`) | **PASS**: warm/cold on both hosts, foreign origin and `..` ignored: harness, 2026-10-03 02:56Z (R2, `devicectl --payload-url`) and harness r3c2 18:24-18:25Z (R3 §5); Notes taps: owner, round 1 (R1 §4C); AASA files: network PASS (R2) | A2 PASS (OS association: PLATFORM LIMIT on the debug signer) | B (release-signed build for association) |
| `/p/:token` | opens the website in the in-app browser | **PASS** (by design): harness r3c2, 18:26Z | - | - |
| `/s/...`, `/join/:token`, `/verse/...`, `/showcase/...` links | share landing, invite accept, Verse entry | NOT RUN | none | fixture (share link, invite token) |
| External https links | in-app browser (`platform/native.js:34-40`) | NOT RUN beyond `/p/` | - | owner |
| `mailto:` links | Contact, Delete account, Child safety, Upcoming, Email share | NOT RUN; static candidate defect (above) | - | B |

### B9. Camera, media permissions, selection, private playback and export

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| iOS chooser | file inputs open Photo Library / Take Photo / Choose File (`platform/NativeFileInput.jsx:24-27`) | **PASS**: owner, round 1 (R1 I5 `2f3983b9`; "Camera works" after I3 `b0de9229`/`42bddd30`) | A2: Rora chooser PASS | - |
| Camera / photo permission prompts, deny, Settings return | `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSPhotoLibraryAddUsageDescription` | NOT RUN | A2: camera NOT RUN | owner |
| Real selection and upload | DM 4 -> 3 with note; cancel; profile picture/banner; composer media; HEIC, orientation, oversize, `.mov` | NOT RUN | A2: pickers cancelled PASS; A1: uploads within 3 x 12 MB PASS | owner; peer |
| Private playback | `ProtectedImage` / `ProtectedVideo`; DM images are plain `<img>` (`MessagesSection.jsx:4350-4364`) | **PARTIAL**: DM images refetched per visit, cancelled on leaving: log, round 1 (R1 §4B). Protected video play and seek: NOT RUN | A2: video Range/seek NOT RUN | owner; fixture (private video) |
| Attachment export | "Save image/file" -> "Export attachment" -> "Share or save a copy" (OS share sheet), "Retry download", "Cancel"; 128 MB cap (`components/threadActions/attachmentSave.js`; `platform/NativeTransferHost.jsx`) | NOT RUN (R1 §6; R3 §5 pending) | none | owner; peer (sends an attachment) |

### B10. Calls (shipped in Main: yes)

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Voice and video calls in Main DMs and groups | DM header "Start/Join voice call", "Start/Join video call", "End call" (host); overlay: mic, camera, in-call chat, Leave, Retry, "End for everyone", "Minimize call", "Enable audio". LiveKit WebRTC, foreground only (`MessagesSection.jsx:3128-3348,3977-4029`; `main/messages/vc/`) | NOT RUN (R2 I3; R3 §5 pending; TT §3.2) | DEPENDENCY HOLD (A2) | owner; peer; S (LiveKit configured on the server, else "Voice provider not configured."); static notes: "Minimize call" may stop remote audio (`vc/VcRoomOverlay.jsx:73,138-142`); leaving Messages drops the call without `/calls/leave` |

### B11. Navigation and keyboard

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Swipe back, sheet drag-to-close, swipe-left reply | JS edge swipe (32 px, `main/mobile/swipeGestures.js`, unchanged since round 1); WKWebView back gestures off | **PASS**: owner, round 1 (R1 §4A); harness (PN §4) | A2: gesture navigation PASS | B |
| In-app Back controls | "Back from profile", Exit Preview, "Back to conversations" | **PASS** (Back from profile, harness r3c2) | A2 PASS | - |
| Keyboard | login, DM, comments, composer, settings, search | **PARTIAL**: login, DM (K1), comments (owner). Composer, settings fields: NOT RUN | A2: keyboard-first dismissal PASS | owner |
| Native selects | Settings selects and Library filter use the iOS wheel | **PASS**: owner, round 1 | A1: R4 fixed | - |
| Landscape | tablet layout at 896 pt (different controls, incl. Create in tablet pills) | NOT RUN | n/a | owner; product decision |
| Haptics | `navigator.vibrate` only (no plugin) | NOT RUN; static: likely no haptics on iOS | - | - |

### B12. Accessibility

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| VoiceOver | message actions, composer, dock, profile Verse card counts, login error (R2 §9 item 7) | NOT RUN (R2, R3 §6, TT). Static review: 25 findings, 6 serious fixed in code; DOM checks on harness r3c (2026-10-03 18:16Z) | A3: TalkBack NOT RUN; keyboard/assistive path PASS; A2: names PASS | owner |
| Larger Text, Reduce Motion, light/dark theme | Settings -> Appearance -> Theme (System/Light/Dark) | NOT RUN | A2: reduced motion PASS at launch | owner |

### B13. Background, kill and offline recovery

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Warm resume | `appStateChange` -> `/me` refresh, realtime resume, badge, held taps (`platform/NativePlatformBridge.jsx:254-260`; `platform/lifecycleRecovery.js`) | **PASS**: warm x10 (PN §6, harness); n=5 (R3 §5, harness r3c2); no "server timed out" after Home: owner, round 1 (R1 I11) | A2 PASS | - |
| Process kill, swipe-away | journals restore drafts, taps, binding | **PASS**: D1 cold (harness r3b); draft (harness); swipe-away tap -> DM (owner, round 1 n5) | A3: cold tap PASS | - |
| Offline browse / reconnect / interrupted start-up | - | NOT RUN (owner) | A2: emulation PASS | owner |

### B14. Performance

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Cold launch | start screen, then first content (own profile) | MEASURED: median 2.37 s (2.16-2.72), start screen 272-300 ms, n=5: harness r3c2 (`9e133280`), 2026-10-03 18:29-18:31Z (R3 §5). Earlier: 3.41 s (R2), 3.49 s (PN) | A2 §7: 4174/5129 ms first usable | B (clean C; Instruments) |
| Warm launch | `willEnterForeground` -> `didBecomeActive` | MEASURED: median 382 ms (359-400), n=5 (R3 §5) | A2: 245/262 ms | - |
| Idle traffic | profile; open DM | MEASURED: profile 8 requests / 182 s (R3 §5); DM 18 / 60 s with ticket polling (PN §6) | A1: 7 / 60 s | - |
| Feed scroll 60 s, composer and attachment work, memory, hitches | CL §6 "Performance" | NOT RUN | none | owner; B |

### B15. Settings and shell extras (Main; not named in the brief's list)

| Area | Route / controls | iPhone evidence | A16 evidence | Needs |
| --- | --- | --- | --- | --- |
| Settings shell | `/settings`: phone list -> section page; footer "Discard changes" / "Save changes"; header "Log out" (`main/settings/SettingsPage.jsx`) | **PARTIAL**: Notifications push row, iOS wheel, black panels: owner, round 1 (R1 §4A) | A3: Settings visually unchanged; A2: names PASS | owner; B (`11c8554b` changed Settings) |
| Settings sections | Account (username 7-day cooldown, email + code, display name); Appearance; Privacy (14 audience selects + allowlists, online status); Notifications (8 toggles, email digest, phone); Social & Feed; Platform; Verses; Platform Intelligence; Backer badge/privileges; Support; Legal; Connected Accounts; Sessions & Password; Account Lifecycle (`main/settings/settingsRegistry.js:6-547`) | NOT RUN | none | owner; fixture |
| Send feedback / Report a bug | phone menu -> panels: feedback (Main or Verse, kind, text, 5-star rating with halves -> `POST /rora/main/moderation/feedback`); bug report (where, part, kind, could you carry on, how often, what happened, optional steps; device context shown before sending -> `POST /rora/main/moderation/bug-report`); no attachments or screenshots (`main/support/SupportPanels.jsx`); Settings -> Support has its own forms | NOT RUN | none | owner; S (where reports land) |
| Verse settings drawer, pins, default Verse | phone menu "Verse Settings" opens the drawer (heading reads "Verse Setting QA"): pinned pills (Remove), Default verse select, "Pin a verse" select, "Open Verse Settings" -> `/verse-settings` (`MainShell.jsx:292-501`); Quick Access chips are desktop/tablet only | NOT RUN | none | B |
| Verse entry and return from Main | "Enter" / "Open Verse" / comment counts; "Preview Verse"; Exit Preview; swipe back | **PARTIAL**: comment -> `/verse/rora-verse/feed`: harness r3d 18:43Z; swipe back from a Verse preview: owner, round 1 | A1: Back from preview PASS | - |

### B16. Code-reading findings that change expected results (static tier; confirm on the iPhone)

1. **No Main composer entry on the phone layout** (B3). High confidence from code; the only `setComposerOpen(true)` callers are the hidden top-chrome button and two tablet pills.
2. **`mailto:` links and Email share fail in the app** with "This link cannot be opened." (`NativePlatformBridge.jsx:278-291` -> `native.js:34-40`, https only).
3. **"Load older messages" disappears after a since load** (server finding, SF §4.4).
4. **Edit-in-review and refused-edit messages are not in the client** (SF §8; rg).
5. **Calls: "Minimize call" may silence the other side's audio; leaving Messages ends the call locally without `/calls/leave`** (messages inventory notes 1-2; unverified).
6. **Composer media:** `.mov` rejected, 8 MB client cap, GIF animation lost, progress stuck at 0 %, 30 s abort (`platform/reliableActions.js:32`).
7. **Phone Notifications toggle:** device registration happens at once, the account preference only after "Save changes".
8. **Feed media tiles on phone:** a tap does nothing (no full screen, no unmute; `FeedSection.jsx:875-895,1104`).
9. **"Session expired" notice likely lost** on the native reload after a 440.
10. **Spotify connect is unreachable** (tile forced "Coming soon"; callback not in the link allowlist or AASA).
11. **Copy bug:** linking Apple shows "Discord connected" (`SettingsPage.jsx:1129`).
12. **Deactivation requires a password**, which may strand provider-only accounts (`SettingsDangerZone.jsx:206-210`).
13. **Recipe-key mismatch (affects Main's Look Into and every Feed "Enter" into a recipe Verse).** The app declares families `caps=editorial_journal,gallery_showcase,chat_community` (`main/contracts/installedClient.js:27-31,98`); compiled Verses store the short key (`manifest.recipe.key` = `builderConfig.recipe`, e.g. `reader`, `showcase_wall`, `channel_hub`: `backend-logic/verseArch/templateCompiler/compiler.cjs:149-151,1308-1309`); the server matches the key or the part before a dot (`backend-logic/roraArch/contracts/installedClient.js:120-132` (`supportsRecipe`, `recipeFamily`)), so `reader` never matches. The server's verdict on enter overrides the app's own (`verseNav.jsx:940-945`) and recipe writes get 409 (`backend-logic/verseArch/shared/recipeCompatibilityGate.js:28-42,86-99`). Expected effect: Reader, Showcase and Channel Hub Verses show "Update needed" in the app; Look Into channel replies are refused. Same code on `origin/main`. Tests use dotted keys only. No device evidence either way.
14. **Block and Report are not reachable from a profile on the phone layout** (only from a DM's details sheet).
15. **"Delete posts" is likely a no-op** (B4).
16. **Guest "Continue with Discord"** on a `?share=1` profile uses the web redirect, not the app's OAuth (`ProfileSection.jsx:1523-1539`).
17. **Phone Overview offers "Deactivate" to owners** although the server's control list excludes it (`OverviewSection.jsx:4105`; `backend-logic/roraArch/contracts/verseMembershipPayload.js:339-345`); unverified.

Spot-verified by reading the code myself (not only from the inventories): items 1, 2, 3 (condition `pagination?.hasMore`), 4 (rg), 13, 14, 15, plus the dead-code list in C5 (no importers).

### B17. Inbox event types and what a tap does (for the inbox rows above)

Registry `main/inbox/inboxEventRegistry.js:26-95`; routing `main/MainShell.jsx:1104-1326`. None of these has iPhone evidence.
- `friend_request_received` (Requests; Accept/Reject) -> sender's profile. `friend_request_accepted` -> accepter's profile. `friend_request_rejected`, `friend_removed`: no emitter found (unsure).
- `mention` -> the post (Verse post: owner's profile with the card highlighted). `content_shared` -> its `/verse/...` path or the post on a profile.
- `verse_post_liked`, `verse_post_commented`, `verse_post_reply` -> Verse owner's profile, card highlighted (the comment thread is not opened).
- `verse_invite_received` (Accept/Decline) -> `/join/:token`; Accept enters the Verse. `verse_invite_accepted`, `verse_member_joined`, `verse_join_requested` (Approve/Decline), `verse_join_declined` -> `/main/:slug/preview`.
- `verse_archived`, `verse_restored` -> Verse Hub focused on it. `verse_removed`, `verse_ownership_transfer_requested`: no target (only the buttons act).
- `direct_message_received`, `group_ownership_transferred` -> `/main/messages` with the thread preselected.
- `platform_notice` -> sender-defined target; `moderation_notice` -> post or Verse (other subject types probably nothing).
- Retired but still mapped: `post_liked`, `tweet_liked`, `post_commented`, `tweet_replied`.
- Push taps do not use this routing: they go to the server-resolved destination (`platform/pushTap.js:71-113`).

## (C) Feature flags and gating relevant to mobile

There is no feature-flag framework in the client. Gating comes from four places: build-time env defines, platform/layout branches, server answers, and role/ownership/age. The web bundle synced into the iOS project in this worktree is a **release-channel** bundle (`com.rorasocial.app` 1.0.0 (1); API `https://api.rorasocial.com`; site `https://rorasocial.com`; link host `app.rorasocial.com`), per the native inventory of `ios/App/App/public` and `capacitor.config.json`; the installed r3g build is Debug, Apple Development (R3 §2.2).

### C1. Build-time flags (`vite.mobile.config.mjs:13-38`)

| Flag | Read at | Default | Mobile value | Effect on the app |
| --- | --- | --- | --- | --- |
| `VITE_MOBILE_BUNDLED` | `platform/native.js:18-20`; `axios.jsx:15` | unset | `'1'` (`vite.mobile.config.mjs:36`) | `isNativeTrial()` true: every app-only behaviour (C2) and the `X-Rora-Client` header |
| `VITE_MOBILE_TRIAL` | `native.js:19,23` | unset | `'0'` release / `'1'` trial (`:37`) | Feeds `isNativeTrial` only; `isTrialChannel` has no users |
| `VITE_MOBILE_CONFIGURED` | `main.jsx:64` | unset | `'1'` | Otherwise only "Rora trial setup required" renders (`main.jsx:63-68`) |
| `VITE_MOBILE_PUSH_PROOF` | `platform/NativeTrialControls.jsx:11`; `platform/pushProof.js:7` | unset | unset (off) | Hides the trial push-proof panel on `/settings` |
| `VITE_RORA_REALTIME` | `main/lib/roraRealtimeClient.js:44`; `MessagesSection.jsx:580`; `verseNav.jsx:5843` | off | `'1'` forced (`:22`) | Realtime doorbells (Messages, inbox, Verse config); the server also needs `RORA_REALTIME_ENABLED`. Polling fallback otherwise (list 15 s, thread 4.5 s) |
| `VITE_MAIN_MESSAGES_SHOW_REALTIME_LABEL` | `MessagesSection.jsx:582` | off | off | Developer label hidden |
| `VITE_AUTH_GOOGLE_ENABLED` / `_DISCORD_` / `_APPLE_` | `main/utils/authProviders.js:27-31` | true / true / false | unset: **Google and Discord on, Apple off** | Login, Register, RegisterComplete (`:80-81`), Settings Connected Accounts, profile "Connect Discord", guest "Continue with Discord"; a button also needs the server's readiness answer |
| `VITE_OAUTH_TRIPWIRE` | `pages/Login.jsx:26`; `pages/Register.jsx:40` | on | on | Web redirect debug only; the app path returns earlier |
| `VITE_VARIANT_CONFIG_CORE_ROUTES` | `verses/configCore/ownerConfigMutationAdapter.js:27-29` | off | off | Verse owner config uses the legacy route (Verse only) |
| `VITE_TOS_ALLOWED_ORIGINS` | `verseNav.jsx:687` | empty | empty | Verse terms links (Verse only) |
| `VITE_WAITLIST_URL` | `pages/auth/signupAvailability.js:4` | `https://join.rorasocial.com` | default | Waitlist link |
| `VITE_DEFAULT_PFP_URL` | `main/utils/profileDefaults.js:11`; `verseNav.jsx:6079` | default avatar | default | Fallback avatar |
| `VITE_API_REQUEST_TIMEOUT_MS` | `axios.jsx:27-31` | 12 s (clamped 3-60 s) | 12 s | Request timeout; the composer's journaled send aborts at 30 s (`platform/reliableActions.js:32`) |
| `VITE_MOBILE_APP_VERSION` / `_BUILD`, `VITE_MOBILE_PLATFORM` | `axios.jsx:15-21` | - | `1.0.0` / `1` / platform from Capacitor | Header `platform=ios; app=1.0.0+1; contract=1; caps=editorial_journal,gallery_showcase,chat_community` (`main/contracts/installedClient.js:85-105`); see B16 item 13 |
| `VITE_MOBILE_SITE_ORIGIN`, `_LINK_ORIGIN`, `_IOS_HOST`, `VITE_BACKEND_URL` | `native.js:26-28`; `axios.jsx:23` | - | `https://rorasocial.com`, `https://app.rorasocial.com`, `app.rorasocial.com`, `https://api.rorasocial.com` | Link allowlist origins; the `capacitor://` host that keeps cookies first-party; API origin |
| Code constant `SHOW_SERVER_NOTICES = false` | `platform/serverNotices.js:24-26` | false | false | No service-status toasts or offline banner in the app; transport text stripped, so each screen shows its own message. Expected results for offline/failure rows must use the in-place wording |

### C2. Platform and layout branches

- **`isNativeTrial()` call sites outside `platform/`** (each is an app-only difference): `main.jsx:61,64,82`; `Auth.jsx:127-129,285,303`; `pages/Login.jsx:346`; `pages/Register.jsx:431`; `main/components/MainFrontDoor.jsx:61`; `main/components/ShareSheetModal.jsx:292,837`; `main/settings/components/SettingsPush.jsx:50,75,109`; `main/settings/SettingsPage.jsx:474,491`; `main/messages/MessagesSection.jsx:2676`; `main/sections/ProfileSection.jsx:3474`; `main/mobile/swipeGestures.js:253-254`; `components/threadActions/attachmentSave.js:9,49`; `verseNav.jsx:942` (recipe declaration).
- **iOS vs Android:** iOS uses the system file chooser (`platform/NativeFileInput.jsx:24-27`; the Capacitor Camera path is Android-only, `:89`), the native `<select>` wheel (`NativeSelectMenu` is Android-only, `:128`), `ASWebAuthenticationSession` for OAuth (`platform/mobileOAuth.js:55-57`), and the icon badge (`platform/notificationBridge.js:192,225`). Android-only: keyboard reports (`platform/nativeKeyboard.js:18`), hardware Back (`NativePlatformBridge.jsx:261-270`), `notificationsEnabled()`.
- **Layout:** phone < 600 px (`main/mobile/useMobileViewport.js:3`); tablet 600-1399 px with a coarse pointer (`main/utils/tabletMedia.js:15-17`), which **includes iPhone landscape**. The phone layout hides `.main-top-chrome` (`main/main.css:1157`: Create on Main, Quick Access, Main settings and Verse settings buttons, inline search) and the profile corner actions (`main/main.css:30022-30026`: Block, Report).
- **Nothing is excluded from the app by route or by an `isNativeTrial()` early return** except the trial push-proof panel.

### C3. Server-driven gating that changes what the phone shows

| Gate | Where the client reads it | What it changes |
| --- | --- | --- |
| Signup mode `public` / `waitlist_only` | `GET /rora/main/auth/signup/mode` (`pages/auth/signupAvailability.js:19-41`) | Register form vs `SignupClosedOverlay` |
| Auth provider readiness | `GET /rora/main/auth/providers` (`main/utils/authProviderAvailability.js:12-25`) AND the build flag | Provider buttons |
| Account state (restricted, offline, legal acceptance, birthday, pending deletion) | `main/contracts/accountState.js`, `accountGate.js:37-68`; `Auth.jsx:405-423` | Gate screens and overlays |
| Push protocol v2 | device capability 2 + account in `RORA_PUSH_V2_COHORT` (28,30 set) + server secret; APNs environment development (`aps-environment` development) | Enriched notifications, categories, badge in payload |
| Realtime | server `RORA_REALTIME_ENABLED` | Doorbells vs polling |
| Calls | server LiveKit configuration (`backend-logic/roraArch/services/callService.js`) | Calls connect, or "Voice provider not configured." |
| Installed-client recipe verdict | `compatibility` on Verse enter; 409 on recipe writes (`backend-logic/verseArch/shared/recipeCompatibilityGate.js`) | "Update needed" screen; refused recipe writes (B16 item 13) |
| Look Into capabilities | `canPreview` / `canReply` / `canSendMedia` / `canEnterVerse` / `canMarkRead` | Reply, media and enter controls in Look Into |
| GIF provider | server GIF proxy availability/rate limit | GIF picker available or "Slow down..." |
| Publication gate, edit gate, under-18 read gating, enforced classification | server only | Create 422 or silent hold; edit 422 or `review.in_review`; restriction placeholders; blurred mature content. The client shows none of the hold states explicitly |
| Membership widget controls | `backend-logic/roraArch/contracts/verseMembershipPayload.js:93-124,318-355` | Role badge, owner/mod attention rows, Overview controls |
| Read positions in the thread payload | server; owner decision pending (SF §11) | Not shown by any client today |

Not server-driven despite the name: `BACKEND_FEATURE_SUPPORT` (`main/composer/lib/composerContracts.js:20-26`) is a constant with no importers.

### C4. Role, ownership and age gating in Main

- **Roles:** only group owner/admin controls in Messages (`main/messages/components/GroupManageModal.jsx:105-107,257-270`) and server-sent Verse roles shown in Overview (role badge, owner signals) and the profile Verse library (owner controls). No `isAdmin` / `isStaff` gating anywhere in Main.
- **Ownership:** report only other people's posts, comments and messages; edit/delete own comments; edit/unsend own messages; moderation notice and appeal only on your own content; "Delete posts" and Unsave only for the owner.
- **Age:** minimum 16 (`shared/auth/birthdayPolicy.js:2`), confirmed by `POST /auth/signup/eligibility` before email or provider signup (`pages/auth/screenBirthday.js:5-10`); under 18: mature content refused server-side (`backend-logic/roraArch/contracts/contentEligibility.js:46,105-122`) and restricted privacy defaults (`main/settings/settingsRegistry.js:80`).
- **Backer:** "Backer Privileges" card only when `user.isBacker` (`main/settings/SettingsPage.jsx:776-815`).
- **Guest share mode** (`/profile/:u?share=1`, signed out): every interaction opens a login prompt.

### C5. Present in the source but unreachable (exclude from coverage)

No importers (rg, spot-checked): `main/components/MainTopBar.jsx`, `MainNavigationDock.jsx`, `MainSearchResultOverlay.jsx`, `FriendRequestModal.jsx`; `main/messages/components/MessageView.jsx`, `SharedPostOverlay.jsx`; `main/actions/postActions.js`; `main/utils/useSwipeNavigation.js` (so no swipe between dock tabs); `pages/VerseCreatorFlow.jsx`. Also unreachable: composer steps `ChooseTypeStep`, `DetailsStep`, `PickMediaStep`, `PublishSettingsStep`, `ReviewPublishStep`; `FeedSection.jsx` `FeedShareModal`; `isTrialChannel`; the anime/tech/car Verse scaffolds (refused, `main/utils/verseAvailability.js:13-37`).

## (D) Verse: next-phase inventory (present in the shipped app, not Main)

### D1. Verse surfaces

| Surface | Entry | Key controls / tools | Mobile notes | Main links into it | Refs |
| --- | --- | --- | --- | --- | --- |
| Verse Hub content | dock "Verse Hub" (`/main/verses`) | Tabs Joined / Library / Owned / Create; recommendations; shelves incl. "Coming soon"; template filter; detail and action sheets (Enter, Preview, Join, Favourite, Like, Not interested) | phone layout under 600 px | yes: dock, drawer "Open Verse Hub", Overview "Browse verses", inbox | `main/sections/VersesSection.jsx:350-376,548-560,1440-1453,2101-2200,2557-2700` |
| Verse creation | Hub -> Create; checklist "Create a Verse" | `VerseGenerateFlow`: name and address (availability), privacy invite_only / unlisted / public, Hero / Background / Banner pickers, description, 5-stage assembly, result (Kind / Layout / Finish), Enter or re-assemble (deletes this version). Creates only Reader, Showcase or Channel Hub. `VerseCreatorFlow` is not mounted | close button under the notch fixed in R1 I4 | yes (Hub, tour) | `pages/VerseGenerateFlow.jsx:106-112,238-314,619-700,963-1083` |
| Verse preview content | `/main/:slug/preview` | Enter / Join Verse / Accept invite / Request access (Requested) / Coming soon / Dormant; `?invite=`, `?ref=`; details sheet | inside MainShell when signed in | yes: search "Preview", profile library, inbox, shared cards | `pages/VersePreviewPage.jsx:103-107,149,183,206,227-257,313-346,369-445` |
| Invite accept | `/join/:token` | validates; signed-out card with `?next=`; forwards to preview; private Verses join directly | AASA-claimed | yes: inbox invites, links | `pages/InviteAcceptPage.jsx:41-128` |
| Verse host / entry | `/verse/:slug/*`; `POST /verses/enter/:id` (creates the per-Verse subaccount) | loading; "Try again" / "Leave Verse"; anime/tech/car refused | `is-phone` under 600 px | yes: Feed Enter/Open Verse, Look Into, Overview, Hub | `verseNav.jsx:538,615-630,668-672,751-790,5900-5930` |
| Update needed | any recipe Verse the build does not declare | Back; "Open on the web" (in-app browser) | installed app only; server verdict wins | indirectly (every recipe entry) | `verses/VerseUpdateRequired.jsx:16-46`; `verseNav.jsx:5965-5984` |
| Reader | recipe `editorial_journal.reader` | archive / saved / references / curator / archived; compose, publish, edit, archive, delete works; reference shelf; notes; save; work discussion | per-layout phone form; dialogs close on native Back | Feed recipe cards, Look Into work discussions | `blocks/features/readerArchiveBlock.jsx`; `blocks/features/reader/useReaderRuntime.js:218-1337` |
| Showcase Wall | recipe `gallery_showcase.showcase_wall` | wall / works / series / materials / about; add/edit work (image picker); featured; discussion; share; setup strip | Home Rail phone layout (5 bottom destinations) | Feed recipe cards | `blocks/features/showcase/ShowcaseHost.jsx:52-65,202,348,447` |
| Channel Hub (Switchboard) | recipe `chat_community.channel_hub` | floor and channels; composer with attachments (stage/retry); pins; context pane; member profile overlay (edit own; mute/kick/ban); setup checklist; room/channel create/edit; request access | needs `presentationKey=channel_hub_switchboard_v2`, else "presentation unavailable" | Look Into channels | `Verse.jsx:593-625`; `blocks/features/channel-hub/**` |
| Aesthetic Verse (built-in `aesthetics`) | `/verse/aesthetics/*` | phone shell Feed / Explore / Compose / Messages / You, plus Activity, Tracker, Boards, Post Focus, Settings; exit X; composer create/edit (the edit-gate retest path, B4) | phone < 600 px; tablet 600-1099 px | Feed cards | `verseNav.jsx:94-98,622,653,6004-6106`; `verses/aestheticPhone/*` |
| Older self-Verses without a recipe | compiled feed / profile / settings [/ messages] [/ board] | generic feed, post, chat, board blocks | `four_region_chat` collapses under 600 px | Feed generic cards ("rora-verse" fallback cards, R3) | `backend-logic/verseArch/templateCompiler/compiler.cjs:1177-1191` |
| Retired recipes (existing Verses only) | Hearth, Open Hours, Collection Atlas, Discovery Loop | see D2 | families not declared: "Update needed" in the app | Feed recipe cards still lead into them | `backend-logic/verseArch/templateCompiler/recipeCreationPolicy.cjs:15-48` |
| Per-Verse identity (subaccount) | created on enter | Channel Hub profile editor; Reader `profiles/me`, `curator/me`; Aesthetic avatar/banner | - | Profile SUBACCOUNTS, Overview | `blocks/features/channel-hub/profile/profileTransport.js:55-58` |
| Command Panel | launcher "Command" (operators) or "Verse menu"; Cmd/Ctrl+K | overview, insights, logs, resources, recipe, analytics, support, members, moderation, design, setup, diagnostics; Exit Verse; Leave; Archive (owner) | full-screen on phone | no | `blocks/features/commandPanelBlock.jsx:118-131,535-541,813,892` |
| Panel Members / Resources | panel sections | roster; mute / ban / change role; audit (owner); resource uploads | - | no | `commandPanelMembersSection.jsx:196-237,370,458-464`; `commandPanelResourcesSection.jsx:642` |
| Design Studio | Command -> "Open Design Studio" | preview/apply allowed visual settings | full-screen sheet; owner only; server descriptor; Reader / Showcase / Channel Hub | no | `commands/providers/runtimeCommands.js:15-36`; `verseNav.jsx:3310-3335` |
| Action sheets | intents | invite, create/edit chatroom and channel, accept suggested, request access, access requests, pinned panel, design customise, deferred feature, report target | bottom sheet on phone | no | `blocks/features/actionSheetBlock.jsx:1578-1594` |
| Owner setup and in-Verse settings | setup strip; `/verse/:slug/settings` | server-backed setup tasks; settings uploads | Aesthetic: You -> Settings | Overview attention rows link here | `blocks/features/ownerSetupBlock.jsx`; `verseNav.jsx:3603-3620,5298-5330` |
| Exit / return | Panel "Exit Verse"; Aesthetic X | back to the Main screen it came from (10-minute window), else `/main/verses` | **no swipe-back inside a Verse on iOS**; Android Back stays in a self-Verse | return lands in Main (in scope as B15) | `verseNav.jsx:575-587,970-1034,2289-2336` |
| Public Showcase wall | `/showcase/:slug` | read-only wall | skips the compatibility check | links | `pages/ShowcasePublicPage.jsx:17-38` |
| `/verse-settings` page | drawer "Open Verse Settings" | Data & Learning and recommendation toggles; Join Manager (leave); Your Verses (archive, restore, description); Blocked users; Rora Support Access | - | yes (Main menu) | `main/verseSettings/VerseSettingsPage.jsx:28-60,529-647` |

### D2. Recipe types found in code

| Recipe | Key (archetype.recipe -> stored key) | Layouts / variants | Recipe-specific tools | Creation |
| --- | --- | --- | --- | --- |
| Reader | `editorial_journal.reader` -> `reader` | Ink Archive (default), Reading Room, Broadsheet; variants research_archive, independent_journal, project_archive | works, references, curator, notes, saved, discussion, Design Studio | live (`blocks/features/reader/presentation/readerLayoutCatalog.js:24-84`) |
| Showcase Wall | `gallery_showcase.showcase_wall` -> `showcase_wall` | Home Rail (default), Exhibition Promenade, Catalogue Cabinet; variants artist_portfolio, studio_lookbook, exhibition_wall | works, series, materials, about, discussion, public wall, Design Studio | live (`showcase/presentation/showcaseLayoutCatalog.js:5-60`) |
| Channel Hub ("Room Network") | `chat_community.channel_hub` -> `channel_hub` | Switchboard (default), Stage Forward Rail, Community Map; modes One Room World / Managed Club / Room Network; 5 variants | rooms/channels, pins, access requests, invites, moderation, profile overlay, Design Studio | live (`channel-hub/presentation/channelHubLayoutCatalog.js:20-50`) |
| Hearth | `hybrid_club.hearth` | single-room lounge; cozy / studio / salon | prompt, mood, presence, drops, host steward | retired |
| Open Hours | `hybrid_club.open_hours` | daily_ritual / weekly_club / standup | ritual cadence, today, this week, archive, streak | retired |
| Collection Atlas ("Collector") | `boards_collections.collection_atlas` | moodboard_studio / reference_library / research_collection; default surface `board` | entry ledger, section map, source cabinet, image composer | retired (no comment UI on Feed cards, R3 §6) |
| Discovery Loop ("Discover") | `media_social.discovery_loop` | feed_society / creator_drop / signal_room | image/video posts, featured, fresh, prompts, signals | retired (detail shows only a count, R3 §6) |
| Archetype-only (older) | 6 archetypes, 6 style profiles | one_region / three_region / four_region_chat | focus composer, invite, members, rules | older Verses (`verseBuilderCatalog.js:9-180`) |
| Aesthetic (built-in, not a recipe) | `aesthetics` | desktop grunge / tablet / phone shell | tracker, boards, canvas, outfit registry | live |
| Anime / Tech / Car (scaffolds) | `anime` / `tech` / `car` | news, watchlist, art, series, project routes | - | unreachable |

"Self Verse" is the mode for user-created Verses (`self_verse`, template `aesthetic_club`), not a recipe.

### D3. Layouts, roles, Command Panel

- **Layouts:** chosen at creation (the assistant picks; users see it only on the result screen); the server sends `recipeState.layoutKey` (`GET /verses/:id/recipeState`, `verseNav.jsx:833`); unknown keys show "layout unavailable" with no silent fallback. Each layout has desktop/tablet/phone forms; phone CSS below 599.98 px on `.rora-verse-runtime.is-phone` (`verse.css:18296-18330`).
- **Roles:** `owner`, `mod` (accepts `moderator`), `member`, `guest`; up to 8 owner-defined custom roles; only the owner bans or changes roles (`commands/verseAuthority.js:325-560`). Launcher reads "Command" for operators, "Verse menu" otherwise (`:853-885`).
- **Command Panel providers** (order global -> archetype -> recipe -> members -> resources -> manifest -> runtime; filtered by role and capability, `commands/commandRegistry.js:160-236`): `globalCommands` (`verse:info`, `command:help`), `archetypeCommands` (`comms:focus-composer`, `comms:invite`, `comms:view-members`, `nav:open-rules`), `memberCommands` (`members:open-directory`, `members:moderate`, `members:report`), `resourceCommands`, `inviteCommands` (`comms:invite-people`, `access:invite-links`), `manifestCommands` (`recipe:<action>`), `runtimeCommands` (`design:studio`, `runtime:setup-progress`), and recipe providers (`recipeProviderRegistry.js:25-45`): channelHub, reader, showcase, collectionAtlas, discoveryLoop, hearth, openHours.

### D4. Main-side Verse bits (in scope now) and their ledger rows

| Bit | Where in Main | Role-sensitive? | Ledger |
| --- | --- | --- | --- |
| Feed Verse bundles and cards ("Open Verse", "Enter", comment counts -> Verse; recipe card full-screen view; Friends Corner Verse entries) | `/main/feed` | no | B3 |
| Verse entry and return (preview, Exit Preview, Back to Profile / Verse Hub / Library, swipe back; return restores scroll) | shell-wide (`main/utils/deepLinkReturn.js:79-124`, `verseEntryPath.js:86-91`) | no | B15 |
| Verse Hub tab shell; search Verse mode (Open / Preview) | dock, search sheet | no | B5 |
| Verse settings drawer, pins, default Verse; `/verse-settings` | phone menu | no | B15 |
| Overview membership widget and controls | `/main/overview` | **yes**: role badge Owner / Moderator / Member / custom; owner/mod attention rows (reports waiting, access requests, setup steps); controls from the server payload | B5 |
| Profile Verse library (owner, recipe key, member count, audience, visibility; owner post settings) | profile tabs | **yes** (owner-only settings) | B5 |
| Activity bar Verse rows | profile | no | B5 |
| Look Into (Verse DMs, channels, work discussions) | Messages | indirectly (server capabilities) | B6 |
| Shared Verse / board / post cards; Join Verse modal; deep-link prompt | Messages | no | B6 |
| Inbox Verse events (invites, join requests approve/decline, ownership transfer, archived/restored/removed) | inbox | **yes** (approve/decline for owners) | B7, B17 |
| Invites `/join/:token`; Overview "Share this Verse" / "Invite people" | links, Overview | yes (invite = self-Verse owner) | B8, B5 |
| Founding badge (Verse cards only, if the server sends a date); Backer badge (profile, Overview) | Overview orbit (desktop/tablet), Hub, preview; profile | no | B5 |

`main/contracts/verseMetadata.js` carries no role data (built-in Verse metadata and readiness only).

### D5. Verse-phase risks to settle first

1. The recipe-key mismatch (B16 item 13) would put every Reader, Showcase and Channel Hub Verse behind "Update needed" in the app. Check it on the iPhone before planning the Verse matrix.
2. Retired recipes show "Update needed" in the app even after that fix, while their Feed cards still lead into them.
3. Exits: in a self-Verse the ways out are the Command Panel's "Exit Verse" or Back when the Verse was opened from Main; iOS has no swipe-back inside a Verse (`useSwipeBack` is used only by MainShell, Settings, Messages and Verse preview).
4. Landscape iPhone may get the Aesthetic tablet layout (600-1099 px); unchecked.
5. No Verse-specific push-tap handling (`platform/pushTap.js`).

## (E) Shipped features the brief's list does not name

| Feature | Where | Why it matters for testing | Ledger |
| --- | --- | --- | --- |
| Look Into | Messages tab / swipe | Verse conversations answered from Main; affected by the recipe-key mismatch | B6 |
| Group chats | Messages "+", "Group details" | create, edit, invite, admins, transfer ownership, leave; "two senders" row needs a third adult account | B6 |
| DM actions beyond send | message menu | edit, unsend for everyone, forward (internal), copy, report, save/export; swipe-left reply | B6 |
| Close DM | DM details sheet | one-sided close; permanently deleted once both sides close | B6 |
| GIF picker (Giphy) | DM composer | GIF bytes come straight from Giphy (DE D-9) | B6 |
| Friends | Feed Friends Corner, profile, search | requests, accept/reject/unsend, unfriend, mutuals, friends sheet | B5 |
| Search and recent searches | phone Search sheet | people and Verse modes; per-account recents in localStorage | B5 |
| Block / restrict / report people | DM details sheet (phone), profile (desktop/tablet) | store requirement; phone profile gap (B16 item 14) | B5 |
| In-app inbox | Mail icon | tabs, inline actions, dismiss, mark all read; 26 event types, 4 of them retired (B17) | B7 |
| Overview subaccount management | dock "Overview" | default, pin, mute, deactivate, leave, share, invite | B5 |
| Subaccounts (per-Verse identities) | profile, Overview | shown in Main; created on Verse entry | B5 |
| Profile Verse library and owner post settings | profile tabs | visibility, archive, remove from Main | B5 |
| Profile activity bar | profile | Verse / Connections / Friends; Discord connect/remove | B5 |
| First-run tour, first-steps checklist, celebration | `/app` front door, menu | 14-step tour, 5 tasks | B2 |
| Send feedback / Report a bug | phone menu, Settings -> Support | no attachments; device context attached | B15 |
| Verse settings drawer and `/verse-settings` | phone menu | pins, default Verse, blocked users list, leave Verses | B15 |
| Settings beyond notifications | `/settings` | username (7-day cooldown), email change with code, theme, 14 privacy audiences + allowlists, online status, email digest, Social & Feed, Platform, Verses, Intelligence, Backer, Connected Accounts, Sessions & Password, Account Lifecycle | B1, B15 |
| Moderation notice and appeal | own moderated post; `/appeal` | owner-only notice; 24 h appeal wait; suspended-account appeal | B4, B1 |
| Backer badge and backer codes; Founding badge | Settings, profile, Verse cards | display and claim | B15, D4 |
| Presence | heartbeat every 60 s; "Show Online Status" | idle traffic and privacy | B14, B15 |
| Share sheet extras | Share | "Send in Rora", "Copy for Discord", Email / X / Reddit (Email broken, B16 item 2) | B3 |
| Composer image/video editor | Main composer | filters, crop, text overlays; video trim; tablet-only entry today | B3 |
| Appearance theme | Settings -> Appearance | System / Light / Dark, applied live | B12 |
| In-app notices instead of toasts | `platform/AppNoticeHost.jsx` | expected-result wording sits next to the control tapped | B11 |
| Start screen and launch cover | native + `platform/appOpening.js` | cold start, tap launch | B14 |
| Landscape orientation on iPhone | Info.plist | switches to the tablet layout | B11 |
| Draft preview `/p/`, share landing `/s/`, public Showcase | links | browser fallback, redirects | B8 |
| Recovery panels for journaled sends | composer, comments | "Check outcome" / "Retry saved submission" / "Stop waiting" | B3 |

## (F) Open questions

1. **Legend:** this document reads "B/S" in the Needs column as **B** = a build (C, a clean rerun, the rewritten harness, or a client fix that has not landed) and **S** = server (correlation rows, deploy/config, or a server decision). Confirm or correct.
2. **Main composer on phones:** is having no phone entry intended? If so, where do phone users create Main content, and where are Main posts shown afterwards? The Feed is Verse-only (`contentDeliveryService.js:188`) and profiles render the Verse library model (`mainController.js:693`). This also decides whether "post / edit / delete" is testable on the iPhone at all.
3. **Recipe-key mismatch** (B16 item 13): confirm on the iPhone (enter a Reader/Showcase/Channel Hub Verse; send a Look Into channel reply). Who owns the fix (client `caps` vs server matching), and does it go into C?
4. **Block/Report from a phone profile:** product/compliance call (Apple Guideline 1.2); today only the DM details sheet offers them on a phone.
5. **"Delete posts":** confirm it does nothing on the phone; what is the intended way to delete Main content?
6. **C contents:** SF §8 lists "edit in review" + 422 handling, the lost-send duplicate fix and "Load older" after a since load. Should the iPhone rows B4 (edit hold/422), B6 (Load older, send failure) wait for C rather than run on `36adbe98`, where the expected result is a known defect?
7. **Calls:** is LiveKit configured on the production API? Should "Minimize call" and "leaving Messages drops the call" be treated as defects before the calls window?
8. **`mailto:`** (Contact, Delete account, Child safety, Upcoming, Email share): fix before C, or accept and record?
9. **Fixtures that do not exist yet:** a third adult account (group with two senders), an accessible 16-17 account (sensitive content), a 2FA account, a restricted account, a disposable account for deactivate/delete, a thread with more than 40 messages, a private video, a moderated post, the `[8B test]` post on account 54 (edit gate).
10. **Rerun list on C:** which rows count as "critical observations" to repeat on the clean candidate? The harness overlay was lost in the iMac reboot (~30 minutes to rewrite, TT §3.4).
11. **Scope of layouts:** is iPhone landscape (tablet layout) in scope? Is iPad (`TARGETED_DEVICE_FAMILY = "1,2"`, D-10) in scope or set to iPhone-only?
12. **Apple sign-in** is off while Google and Discord show (App Store Guideline 4.8 question for the owner).
13. **DM image attachments** render as plain `<img>` (`MessagesSection.jsx:4350-4364`): R1's log shows them loading; confirm with a private image under the current cookie setup.
14. **Guest "Continue with Discord"** on a shared profile uses the web redirect in the app (B16 item 16): defect or accepted?
15. **Inbox badge semantics:** "Mark all read" leaves actionable rows counted, and inbox reads do not refresh the icon badge. Intended?
16. **"Session expired" notice** and **Phone Notifications "Save changes"** (B16 items 7, 9): defects or accepted?
17. **Read positions** in the thread payload (SF §11): the owner's decision is needed before C.
18. **One combined owner window** (TT §6 item 3, §7 item 4) for D3-b redo, "end this session", messages regression, edit gate, v2 rows, offline send, picker, calls and VoiceOver: when?
19. **"Main tabs"** in the brief: dock tabs, profile tabs ("{username}'s verses" / "Saved"), or both? Both are covered above.
