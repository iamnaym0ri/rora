# Rora Frontend and Mobile Context Report

Date: 2026-05-23  
Purpose: provide a repo-truth handoff for an agent building Rora's mobile UI.  
Scope: mostly frontend and UI systems, with the backend systems that a mobile web or mobile app implementation must preserve.

## Executive Read

Rora is already a large React/Vite web application with two major user-facing surfaces:

- The Main app under `/main/*`, which contains the feed, messages, Verse Hub, overview cockpit, and profile experience.
- The Verse runtime under `/verse/:verseName/*`, which renders predefined verses and self-verse recipes such as Channel Hub.

The frontend is not a blank slate. It has a strong desktop identity and a much more deliberate tablet/touch implementation than a phone implementation. Tablet behavior is handled through `MAIN_TABLET_MEDIA_QUERY`, side drawers, floating action buttons, tablet-specific rails, and visual tests. Phone behavior under 600px exists only in scattered generic CSS and Channel Hub-specific mobile rules. Building mobile UI should therefore be treated as a first-class responsive mode, not as a small CSS compression pass.

The most important architectural boundary is this: Main should stay as the global social shell and packet renderer, while Verse runtime should stay responsible for recipe-specific room/channel/block interfaces. Mobile work should not collapse those systems together.

## Evidence Scanned

Primary frontend files:

- `rora-frontend/package.json`
- `rora-frontend/src/main.jsx`
- `rora-frontend/src/App.jsx`
- `rora-frontend/src/Auth.jsx`
- `rora-frontend/src/axios.jsx`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContext.jsx`
- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/sections/MessagesSection.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/utils/tabletMedia.js`
- `rora-frontend/src/main/contracts/contentPacket.js`
- `rora-frontend/src/main/contracts/rendererRegistry.js`
- `rora-frontend/src/main/contracts/statePanelRegistry.js`
- `rora-frontend/src/VerseNav.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/verse-channel-hub-account.css`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/index.css`
- `rora-frontend/src/App.css`

Primary backend files:

- `backend-logic/server.js`
- `backend-logic/routes.js`
- `backend-logic/mainController.js`
- `backend-logic/verseController.js`
- `backend-logic/shareController.js`
- `backend-logic/sessionUser.js`
- `backend-logic/mainSettingsSchema.js`
- `backend-logic/profileVisibility.js`
- `backend-logic/realtimeTokenService.js`
- `backend-logic/callService.js`
- `backend-logic/gifProxyService.js`
- `backend-logic/roraArch/contracts/contentPacket.js`

Prior context reports and design notes:

- `docs/reports/channel-hub-design-ui-ux-report-2026-05-19.md`
- `docs/reports/verse-creator-production-grade-frontend-pass-2026-05-22.md`
- `docs/reports/system-strength-2026-05-22.md`
- `Rora Vault/04 Global Primitives/Design Primitive.md`
- `Rora Vault/05 Self Verse/00 Status and Audit/Mobile Tablet Desktop Behavior.md`

Visual test surface:

- `rora-frontend/tests/visual/tablet-layout.spec.ts`
- `rora-frontend/tests/visual/channel-hub.spec.ts`
- `rora-frontend/tests/visual/main-shell.spec.ts`
- `rora-frontend/tests/visual/messages-section.spec.ts`
- `rora-frontend/tests/visual/profile-section.spec.ts`
- `rora-frontend/tests/visual/verses-section.spec.ts`
- `rora-frontend/playwright.config.ts`

## Current Product Shape

Rora is a social, verse-based platform. The Main app acts as the user's home base. Users move between feed, messages, Verse Hub, overview, and profile. The Verse runtime hosts individual verse experiences and self-verse recipes. Self-verses can have rooms, channels, boards, blocks, members, settings, and recipe state.

The UI language is dark, glassy, and dense:

- Main shell uses a dark background layer, blurred panels, black translucent surfaces, border highlights, and blue accent tokens.
- The Rora brand appears in a Pacifico-style wordmark in the top chrome.
- Main navigation is a bottom dock, even on desktop.
- Search is part of the top chrome and changes by active section.
- Verse Hub uses richer media presentation and hero-style areas.
- Overview uses an orbit/cockpit metaphor with cards, panel data, badges, and widgets.
- Profile uses large identity surfaces, background images, activity cards, social actions, and privacy-aware states.
- Channel Hub is intentionally more operational and Discord-like: full viewport, dense room/channel/member layout, no decorative outer card, and chat-first behavior.

This means a mobile UI should not become a generic app shell. It needs to preserve:

- Bottom navigation as a major interaction anchor.
- Search and inbox as global shell actions.
- Feed and message density.
- Verse Hub discovery and ownership paths.
- Overview as a control cockpit, not just a dashboard list.
- Profile privacy and identity presentation.
- Channel Hub as a full-screen chat workspace.

## Frontend App Map

The Vite React app uses:

- React 19
- `react-router-dom` 7
- Axios
- Supabase JS
- LiveKit client
- Lucide React
- React Hot Toast

Important routes from `src/main.jsx`:

- `/`
- `/login`
- `/register`
- `/register/complete`
- `/terms`
- `/privacy`
- `/appeal`
- `/join/:token`
- `/s/:type/:id/:slug?`
- `/main/:verseName/preview`
- `/profile/:username`
- `/app`, redirecting to `/main/feed`
- `/settings`
- `/verse-settings`
- `/connectors/spotify/callback`
- `/verse/:verseName/*`
- Protected nested Main routes:
  - `/main/feed`
  - `/main/messages`
  - `/main/verses`
  - `/main/overview`
  - `/profile`

`src/App.jsx` renders `MainShell`. Auth, routing, and overlays wrap this at the app entry level.

## Auth, Sessions, CSRF, and Legal Consent

`src/Auth.jsx` is a central provider. It:

- Calls `/rora/main/me`.
- Handles login, logout, and refresh.
- Exposes authenticated user state to the app.
- Handles global session timeout through `window.onSessionTimeout`.
- Checks legal consent through `/rora/main/legal/consent-status`.
- Blocks the app behind `LegalConsentOverlay` until current terms/privacy are accepted.
- Accepts legal consent through `/rora/main/legal/accept`.

`src/axios.jsx` is the frontend transport layer. It:

- Uses `VITE_BACKEND_URL`.
- Sends credentials with requests.
- Adds `X-Requested-With: XMLHttpRequest`.
- Uses XSRF cookie/header names.
- Fetches `/rora/main/csrf` for unsafe methods.
- Retries once on `csrf_invalid`.
- Treats HTTP 440 as session timeout.

Mobile implication: mobile web must preserve cookie-session auth, credentials, CSRF headers, and legal consent gating. A native shell or WebView cannot casually replace this with token-only auth without backend work.

## Main Shell

`MainShell.jsx` owns the global Main UI. It handles:

- Fixed top chrome.
- Bottom dock navigation.
- Section-aware search.
- Inbox overlay.
- Global composer overlay.
- Verse settings drawer.
- Background layer transitions.
- Presence heartbeat at `/rora/main/presence/heartbeat`.
- Verse settings and favorites/default verse loading.
- Quick access and search result navigation.
- Profile navigation and return behavior.
- Verse entry routing.

Main nav items:

- Feed
- Messages
- Verse Hub
- Overview
- Profile

Top search context changes by section:

- Feed: search users.
- Messages: search friends.
- Verses: search verses.
- Overview: search users.
- Profile: search users.

`MainContext.jsx` stores app-level UI state derived from routes and user actions:

- Active section.
- Composer open state.
- Verse settings open state.
- Profile target user ID.
- Profile return state.
- Backgrounds.
- Verse Hub intent.
- Verse browse mode.
- Verse browse search.
- Inbox focus intent.

Mobile implication: do not duplicate navigation state in each section. A mobile shell should use the existing Main context and make overlays/sheets route-aware.

## Main Feed

`FeedSection.jsx` is the Main feed surface. It includes:

- Joined verse feed.
- Friends corner.
- Media cards and tiles.
- Comment tree.
- Save/share/like interactions.
- Friend trapdoor.
- Tablet single-column mode.
- Tablet side drawer and floating actions.
- Double-tap like behavior in tablet mode.

Important visual classes include:

- `main-feed-section`
- `main-feed-grid`
- `main-joined-grid.is-tablet-single-column`
- `main-friends-corner`

Mobile implication: feed mobile should likely be a single-column scroll with bottom-safe composer/action access. Friends corner should become a drawer, tab, or collapsible rail rather than an always-visible side region.

## Messages

`MessagesSection.jsx` is a large direct/group messaging surface. It includes:

- Contacts.
- Threads.
- Group threads.
- Attachments.
- Replies.
- GIF picker.
- Unread markers.
- Shared post and board cards.
- Look Into verse bridge.
- Join verse modal.
- Optional Supabase realtime.
- Polling fallback.
- LiveKit voice call overlay.
- Tablet collapsed/expanded rails.
- Tablet avatar rail and actions FAB.

Important endpoints include:

- `/rora/main/messages/contacts`
- `/rora/main/messages/threads`
- `/rora/main/messages/threads/:id`
- `/rora/main/messages/send`
- `/rora/main/messages/look-into`
- `/rora/main/messages/look-into/thread`
- `/rora/main/messages/look-into/send`
- `/rora/main/calls/*`
- `/rora/main/gifs/*`

Realtime is guarded by `VITE_MAIN_MESSAGES_ENABLE_REALTIME=1`. The Supabase client requires:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Mobile implication: messages need a stack-based navigation model: thread list, active thread, thread details/actions, media picker, reply composer, call overlay. Polling must remain viable when realtime is unavailable or disabled.

## Verse Hub

`VersesSection.jsx` is the Verse Hub. It includes:

- Joined verses.
- Recommended verses.
- Directory/browse modes.
- Owned self-verses through `/verses/mine?scope=owned`.
- Discover/browse through `/verses/discover`.
- Metadata through `/rora/main/verses/metadata`.
- Likes/favorites/default verse flows.
- Builder entry points and creator flow.
- Hero and recommendation renderers.
- Tablet drawers and action buttons.

The file contains a boundary note that the section currently co-renders predefined and self-verse data, while the data layer separates them.

Mobile implication: Verse Hub needs clear separation of browse, joined, owned, and create flows. A phone UI should avoid hiding owned self-verse management behind desktop-style grids.

## Overview

`OverviewSection.jsx` is the cockpit/overview surface. It includes:

- Live polling through `/rora/main/overview/poll`.
- Panel data through `/rora/main/overview/panel-data/:verseKey/:panelKey`.
- Subaccount profile/content surfaces.
- Cockpit slots.
- Default, pin, and deactivate flows.
- Badge summaries and unread state.
- Tablet orbit, widgets, modals, and actions.

Backend `mainController.js` defines the overview poll contract with cockpit data, active panel data, unread count, and badge summaries.

Mobile implication: Overview should not be treated as a simple card list. It has control-plane semantics. A mobile implementation needs a primary cockpit view plus drill-in sheets/panels that preserve pin/default/deactivate actions.

## Profile

`ProfileSection.jsx` is a large profile surface. It includes:

- Own profile.
- Other-user profile.
- Public route profile.
- Privacy/redacted profile states.
- Friend requests.
- Friends drawer.
- Content streams.
- Activity cards.
- Share sheet.
- Edit profile.
- Content delete.
- Comments and likes.
- OAuth connect buttons.
- Tablet friends drawer and actions.

Important endpoints include:

- `/rora/main/profile/resolve/:username`
- `/rora/main/profile/:userId`
- `/rora/main/profile/:userId/activity`
- `/rora/main/friends`
- `/rora/main/content/:id`
- `/rora/main/updateProfile`
- `/rora/main/messages/thread`

Mobile implication: profile is both identity page and activity browser. Privacy/redaction must be rendered explicitly. Mobile profile should have a reliable owner edit path, public share path, friend action path, and activity drill-in behavior.

## Verse Runtime

`VerseNav.jsx` owns the `/verse/:verseName/*` runtime shell. It:

- Resolves `verseName` through `/verses/resolve/:verseName`.
- Enters a verse through `/verses/enter/:verseId`.
- Fetches rooms through `/verses/:id/rooms`.
- Fetches recipe state through `/verses/:id/recipeState`.
- Fetches verse settings.
- Applies route state and overlays.
- Preserves instance-aware self-verse routing.
- Contains aesthetic tablet-specific dock/tracker behavior.

`verse.css` defines broad runtime layouts:

- Full viewport verse surfaces.
- `100dvh` usage.
- Layout grids.
- Panels.
- Chat.
- Masonry.
- Stack layouts.
- Predefined verse UIs.

Mobile implication: mobile work must respect the fact that `/verse/*` is its own runtime. Main mobile shell and Verse mobile runtime can share primitives, but should not become one component tree.

## Channel Hub

`verse-channel-hub.css` is a scoped recipe UI under:

- `.verse-surface[data-region-policy="four_region_chat"]`

The documented layout model is:

- Desktop, `>=1024px`: rail, channels, conversation, members.
- Tablet, `<1024px`: rail, conversation, right tabs.
- Mobile, `<=640px`: conversation full-width, rooms/channels drawer.

The CSS defines:

- Full viewport chat app.
- No outer decorative card.
- Dense operational layout.
- Topbar around 56px.
- Desktop body columns around `64px 264px 1fr 280px`.
- Touch-aware channel/member behavior.

`verse-channel-hub-account.css` covers account and subaccount overlays. It includes:

- Subaccount account sheet styles.
- Five account-style variants.
- Mobile bottom-sheet behavior below 767px.
- Tablet-specific adjustments.

Prior Channel Hub report says the product direction is already set: polish and complete the full-viewport chat experience, do not redesign it into decorative panels.

Mobile implication: Channel Hub is the closest thing Rora has to a real phone recipe shell today. It should be used as a reference for mobile density, drawer behavior, and account-sheet mechanics, but it still needs route/state QA on actual phone viewports.

## Styling and Responsive State

`src/main/main.css` is the central Main stylesheet and is very large. It defines:

- Main tokens such as `--main-bg`, `--main-panel`, `--main-border`, `--main-text`, and `--main-accent`.
- Shell viewport lock through `.main-shell-viewport-lock`.
- Fixed top chrome.
- Bottom dock.
- Search.
- Inbox and composer overlays.
- Section grids.
- Tablet-specific feed/messages/verses/overview/profile behavior.

`src/main/utils/tabletMedia.js` defines `MAIN_TABLET_MEDIA_QUERY` for tablet-like devices:

- Width range: 600px to 1399px.
- Includes touch/coarse pointer and hover variants.
- Notes that real iPads can expose desktop-like pointer capabilities.

Responsive CSS observed:

- Generic breakpoints at 1380px, 1180px, 920px, and 760px.
- Tablet/coarse-pointer query for 600px to 1399px.
- Bottom dock width set around `min(520px, calc(100vw - 24px))` in tablet mode.
- Safe area bottom inset usage.
- Tablet sections use side drawers, floating actions, avatar rails, and collapsed panels.
- Phone under 600px is not represented by the main tablet query.

`index.css` and `App.css` still contain broad global and legacy class styles. This is a mobile risk because new phone CSS can accidentally collide with old global rules.

Mobile implication: introduce or consolidate a deliberate phone layer. Do not keep adding unrelated global rules to `App.css` or `index.css`. Use scoped section classes, existing tokens, and a clear shell breakpoint below 600px.

## Frontend Contracts

`rora-frontend/src/main/contracts/contentPacket.js` mirrors the packet contract for Main. It includes:

- Packet types.
- Render variants.
- Save payload construction.
- Sorting helpers.
- Packet field helpers.

`backend-logic/roraArch/contracts/contentPacket.js` is the authoritative backend contract. It includes:

- Verse identity.
- Content identity.
- Payload.
- Actions.
- Navigation.
- Meta.
- Render hints.
- Moderation annotations.

`rendererRegistry.js` maps packet data to Main renderers. Important state:

- Generic packet fallback exists.
- Aesthetics and tech have family renderers.
- Anime and car have TODOs for dedicated summary/recommendation/cockpit/hero renderers.

`statePanelRegistry.js` mirrors panel handling for overview/state panels.

Mobile implication: mobile should consume the same packet and panel contracts. Do not build mobile-only packet shapes unless the backend contract is intentionally extended.

## Backend Systems Relevant To Mobile

`backend-logic/server.js` sets core platform behavior:

- Express server.
- CORS with credentials.
- Helmet CSP.
- Secure session cookies.
- Postgres session store when `DATABASE_URL` exists.
- Request IDs.
- Pino logger.
- Static uploads.
- Health check.
- CSRF double-submit endpoint at `/rora/main/csrf`.
- CSRF middleware for unsafe methods.

`backend-logic/routes.js` mounts:

- `/rora/main`
- `/rora/main/moderation`
- `/verses`
- `/waitlist`
- `/s`
- `/api/share`
- Hidden privilege portal under `/p/<token>`

`mainController.js` owns most Main app behavior:

- Auth and onboarding.
- Signup mode/start/verify/complete.
- Google and Discord auth/connectors.
- Notifications and inbox.
- Friends and friend requests.
- Main content create/list/delete/get/like/interactions/share.
- Messages, threads, Look Into, and thread preview.
- Settings, legal, ads, blocks.
- Verse Hub overview/join/favorite/default/pin/leave/recommendation/directory/search/metadata.
- Cockpit and overview polling.
- Presence.
- Spotify connector.
- Profile public/auth routes.
- Calls.
- Realtime token.
- GIF proxy.

`verseController.js` owns self-verse and predefined verse runtime behavior:

- Verse create/mine/preview/discover.
- Builder catalog and compile preview.
- Admin config/overview/invites/join.
- Rooms and channels.
- Recipe migration/state/members/pins/access requests.
- Enter/resolve/posts/likes.
- Aesthetic tracker/discovery.
- DM/chat messages/send/read/presence/summary.
- User search/subaccount/follow.
- Feed item/events.
- Comments/views/watch.
- Boards.
- Verse settings.
- Channel Hub account and member moderation.

Mobile implication: most mobile UI can be built without new backend endpoints if it preserves current request/response contracts. New backend work should be limited to true mobile gaps, such as missing compact payloads, missing unread summaries, or missing state required for offline/background-friendly behavior.

## Share, Deep Links, and Logged-Out Entry

`shareController.js` supports:

- Public share entry at `/s/:type/:id/:slug?`.
- OG HTML for bots.
- Redirects humans to the SPA.
- JSON resolve at `/api/share/resolve/:type/:id`.
- Canonical share helper at `/api/share/canonical`.

Mobile implication: mobile share links and logged-out deep links must preserve this flow. The app needs reliable behavior for opening shared content, then prompting login/register only when required.

## Realtime, Calls, GIFs, and Media

Realtime:

- `realtimeTokenService.js` mints short-lived Supabase-compatible JWTs.
- Requires `SUPABASE_JWT_SECRET`.
- TTL is about 10 minutes.
- Main auth remains cookie session.

Calls:

- `callService.js` uses LiveKit.
- Supports main user and verse subaccount scopes.
- Uses call sessions, participants, events, and webhook event tables.
- Exposed through `/rora/main/calls/*`.

GIFs:

- `gifProxyService.js` proxies GIPHY server-side.
- Avoids exposing user IP, user agent, or referer to GIPHY.
- Avoids query logging in production.
- Rate-limits around 30/minute per session.
- Supports GIF, sticker, and combined modes.

Mobile implication: mobile messages need attachment, GIF, and call UI that can degrade gracefully. Mobile Safari/WebView permissions, camera/microphone prompts, backgrounding, and focus handling should be tested directly.

## Privacy, Moderation, Blocks, and Settings

`mainSettingsSchema.js` defines settings across:

- Account.
- Legal.
- Privacy.
- Notifications.
- Social.
- Platform.
- Verses.
- Intelligence.

Important privacy controls include:

- Profile visibility: public, friends, private.
- Friend request policy.
- Online status visibility.

`profileVisibility.js` enforces:

- Public/friends/private profile access.
- Friend-gated visibility.
- Fail-closed behavior for settings and friend verification errors.
- Redacted profile shape.

Mobile implication: mobile UI must render blocked, private, redacted, hidden, pending, and error states as first-class states. It should not assume profile fetch failures are empty profiles.

## Creator and Design Primitive State

`VerseCreatorFlow.jsx` and prior report context show the creator is now catalog-driven from the backend. The old hardcoded local recipe guide was removed in favor of backend catalog data.

Prior design primitive notes say:

- Owner edits flow into `builder_config.designProfile`.
- Compiler emits `runtime.themeTokens`.
- Full owner-facing controls are scaffolded rather than complete.

Prior system-strength notes say:

- Recipe instance persistence improved.
- Some frontend paths still do not consume `recipe_instance`, `drift`, or `CHANNEL_ID_REQUIRED`.
- Some content tables were not stamped with `recipe_instance_id` at the time of that report.

Mobile implication: do not hardcode recipe-specific phone skins when manifest/theme token data should drive the result. For owner/admin mobile work, plan for incomplete design primitive and recipe-instance consumption.

## Current Verification Surface

Frontend Playwright tests exist for:

- Auth.
- Main shell.
- Messages.
- Profile.
- Verses.
- Tablet layout.
- Channel Hub.
- Owner control room.
- Phase 10b evidence.

`tablet-layout.spec.ts` covers tablet feed/messages/verses/overview/profile behavior. It verifies:

- No shell overflow.
- Top buttons hidden on tablet.
- Side drawers and FABs.
- Backdrop blur.
- Overview orbit metrics.

`channel-hub.spec.ts` covers desktop, tablet, and mobile route-layer behavior for Channel Hub. It verifies:

- Layout.
- Channel switching.
- Creator flow.
- Screenshots.

The test config runs against Vite dev server on `127.0.0.1:4173`.

Gap: phone coverage for the Main app is thin. Tablet is much better covered than phone. Channel Hub has some mobile-specific test coverage, but Main feed/messages/verses/overview/profile phone behavior needs explicit visual and interaction tests.

## Mobile Build Recommendations

Build mobile as a first-class mode with a clear breakpoint below 600px. Keep tablet behavior under `MAIN_TABLET_MEDIA_QUERY` and introduce a phone strategy rather than overloading tablet rules.

Recommended mobile systems:

1. Mobile shell primitives

   - Bottom dock with safe-area support.
   - Compact topbar with section title/search/action affordances.
   - One global overlay stack for search, inbox, composer, sheets, and modals.
   - Body scroll lock and focus restoration.
   - Route-aware back behavior.

2. Sheet and drawer primitives

   - Bottom sheet for composer, filters, friends, profile actions, share, account switcher, and member actions.
   - Side or full-height drawer for Channel Hub rooms/channels on phones.
   - Shared escape/backdrop/touch-dismiss behavior.
   - Minimum touch target sizing.

3. Mobile navigation state

   - Feed: stream first, friends/actions in sheet or drawer.
   - Messages: thread list to active thread stack; call overlay independent of thread scroll.
   - Verse Hub: tabs for joined, discover, owned, create.
   - Overview: cockpit primary view plus drill-in panels.
   - Profile: identity header, actions, activity tabs, edit/share sheets.
   - Verse runtime: route-driven room/channel/block state.

4. Contract-preserving data layer

   - Keep Axios instance and CSRF behavior.
   - Keep existing endpoint shapes.
   - Keep ContentPacket and renderer registry boundary.
   - Keep profile privacy/redaction states.
   - Keep realtime optional and polling-capable.

5. Mobile visual tests

   Add Playwright coverage for at least:

   - 390x844 iPhone-like viewport.
   - 430x932 large iPhone-like viewport.
   - 360x740 narrow Android-like viewport.
   - Main feed phone.
   - Messages thread list and active thread phone.
   - Verse Hub phone browse and owned flow.
   - Overview phone cockpit and panel drill-in.
   - Profile own/other/private phone.
   - Channel Hub phone drawer, channel switch, account sheet, and composer.

6. Media and input QA

   - Mobile keyboard opening and composer resizing.
   - File picker and camera upload behavior.
   - GIF picker in constrained viewport.
   - LiveKit mic permissions and background handling.
   - Safe-area behavior on devices with home indicators.

## Critical Risks

- Phone UI is not currently as intentional as tablet UI. Under 600px, Main relies on generic CSS more than dedicated phone design.
- The CSS surface is very large and global. `main.css`, `index.css`, and `App.css` can conflict with new mobile rules.
- Some sections are very large single files. Mobile-specific changes can become risky if they are mixed into unrelated logic.
- Messages combines polling, optional realtime, GIFs, attachments, Look Into, replies, unread markers, and LiveKit calls. This is the highest-risk mobile section.
- Profile is also high-risk because privacy, friendship state, editing, sharing, deleting, comments, and activity all converge.
- Overview is conceptually complex. A mobile version that flattens it too much may lose cockpit semantics.
- Verse runtime and Main shell must remain separate.
- Recipe instance and design primitive consumption are still partially incomplete according to prior reports.
- Real mobile browser behavior is not fully represented by desktop viewport emulation.

## Fixed, Partially Ready, Deferred, and Audit Mismatch Items

Fixed or ready enough for mobile to build on:

- Main shell route structure exists.
- Auth/session/CSRF/legal consent infrastructure exists.
- Bottom dock navigation exists.
- Tablet/touch interaction model exists for Main sections.
- Channel Hub has a defined responsive product direction.
- Creator flow is backend catalog-driven.
- ContentPacket and renderer registry contracts exist.

Partially ready:

- Phone Main UI exists only indirectly through generic responsive CSS.
- Channel Hub mobile CSS exists, but phone route/state QA should be expanded.
- Design primitive and theme tokens exist in the architecture, but owner-facing controls are not fully complete.
- Supabase realtime exists as optional behavior, but polling remains necessary.
- Recipe instance persistence exists in backend work, but frontend consumption is incomplete in some flows.

Deferred:

- Full phone visual regression suite for Main.
- Real-device or mobile-browser QA.
- Shared mobile sheet/drawer primitive across all sections.
- Dedicated phone layout for Overview cockpit.
- Dedicated phone layout for Verse Hub ownership/create flows.
- Complete mobile treatment for media uploads, GIF picker, and LiveKit calls.

Audit mismatches to keep visible:

- Prior vault notes mention Channel Hub mobile drawer/channel ID issues in some paths. This may be partly superseded by later fixes, but should be re-tested before mobile work assumes it is solved.
- Prior system-strength notes say frontend does not fully consume `recipe_instance`, `drift`, and `CHANNEL_ID_REQUIRED`.
- Some backend migration state in the worktree appears intentionally altered or deleted by prior work; mobile agents should not infer database truth from deleted migration files alone.

## Suggested Mobile Implementation Order

1. Establish mobile shell primitives.

   Start with Main shell: topbar, bottom dock, overlay stack, safe areas, scroll lock, and route-aware back behavior.

2. Build Main feed phone.

   Feed is the best first production slice because it exercises global shell, cards, comments, media, likes, sharing, and friends UI without the full complexity of messages.

3. Build Messages phone.

   Implement thread list, active thread, composer, replies, attachments, GIF picker, shared content cards, call overlay, and polling/realtime fallback behavior.

4. Build Verse Hub phone.

   Prioritize joined, discover, owned, and create entry points. Make owner flows easy to reach.

5. Build Profile phone.

   Cover own, other, private/redacted, edit, share, friend actions, and activity tabs.

6. Build Overview phone.

   Preserve cockpit semantics with a primary control view and drill-in panels.

7. Harden Verse runtime phone behavior.

   Start with Channel Hub because it already has the clearest responsive recipe model.

8. Add mobile visual tests.

   Add test coverage as each section lands. Do not wait until all mobile work is complete.

## Handoff Rules For The Mobile Agent

- Preserve current request/response contracts unless a task explicitly calls for backend changes.
- Use `src/axios.jsx` for authenticated API calls.
- Preserve CSRF/session/legal consent behavior.
- Use existing Main context instead of inventing duplicate global state.
- Keep Main and Verse runtime boundaries separate.
- Use ContentPacket and renderer registry for Main content rendering.
- Do not bypass profile privacy, block, moderation, or redaction states.
- Treat realtime as optional.
- Keep polling fallbacks.
- Avoid new global CSS leakage.
- Prefer scoped mobile classes and existing tokens.
- Add mobile tests alongside mobile UI changes.
- Use existing logger utilities in backend work.
- Verify security, moderation, audit, and auth logic before editing.

## Minimal Phone Acceptance Checklist

A mobile build is not production-ready until these pass:

- Login, legal consent, session timeout, and logout work on phone viewport.
- Feed scrolls without bottom dock covering interactive content.
- Feed composer/comment/share/like flows work with mobile keyboard open.
- Messages can open thread list, active thread, replies, GIF picker, attachment picker, and call overlay.
- Verse Hub can browse, search, join, favorite/default, open owned self-verses, and start creator flow.
- Overview can show cockpit, panel details, unread badges, and pin/default/deactivate actions.
- Profile can show own profile, another public profile, private/redacted profile, friend actions, share, edit, and activity.
- `/verse/:verseName/*` can open a self-verse from Main route state and direct URL.
- Channel Hub can switch room/channel on phone through the drawer and preserve active composer state.
- Public share links under `/s/:type/:id/:slug?` open correctly on phone.
- OAuth connector callback returns to a useful mobile screen.
- Safe-area insets work at top and bottom.
- Visual tests cover at least three phone viewports.

## Verification For This Report

This report is documentation-only. No application code was changed. Verification consisted of repository file inspection, route/style/test/backend scans, and creation of this markdown report under `docs/reports/`.
