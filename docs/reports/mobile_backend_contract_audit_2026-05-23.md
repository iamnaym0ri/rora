# Rora Mobile UI — Backend/System Contract Audit + Phase 1 Readiness Packet

**Date:** 2026-05-23
**Auditor role:** Claude Code, backend/system contract auditor (NOT the mobile UI implementer)
**Scope:** Verify existing backend/frontend contracts can support the planned mobile UI, identify true backend blockers, and produce a Codex Phase 1 readiness packet.
**Method:** Repository file inspection of routes, controllers, middleware, frontend call sites, auth/CSRF/legal/privacy/share contracts, and the Playwright test surface. No application code was changed.

---

## 1. Executive Verdict

**FRONTEND-ONLY.**

Codex can begin Phase 1 (mobile shell primitives) with no backend changes. Every flow Phase 1 touches — auth/session/legal, section-aware search, inbox overlay, composer overlay, bottom-dock navigation, profile navigation, Verse entry routing — is already served by existing, authenticated, CSRF-aware endpoints that return the data the shell needs. The shell chrome (topbar, dock, overlay stack, sheets, drawers, safe areas, keyboard-safe layout, route-aware back) is pure frontend/CSS/state work layered on top of contracts that already exist. The security envelope (cookie session, CSRF double-submit, legal consent gate, 440 session timeout, profile redaction, account-block enforcement) is centralized in `axios.jsx`, `Auth.jsx`, `requireAuth`, `csrfDoubleSubmit`, and `profileVisibility.js`, and is preserved automatically as long as Codex routes all calls through the shared Axios instance and does not invent a parallel transport. **No new backend endpoints are required for Phase 1.**

---

## 2. Route Coverage Matrix

Auth/CSRF column legend: **S** = authenticated session via `requireAuth`/`validateSessionUser`; **CSRF** = unsafe method, double-submit token required (handled automatically by `axios.jsx`); **Public** = no session required. Status: ✅ supported / ⚠️ partial / ❌ missing.

| Area | Mobile Flow | Frontend Call Site | Backend Route | Request/Response Contract | Auth/CSRF | Status | Risk | Action |
|---|---|---|---|---|---|---|---|---|
| Auth | session check | `Auth.jsx` `/me` | `GET /rora/main/me` | →`{user}` / 401 `not_authenticated` | S | ✅ | LOW | frontend-only |
| Auth | login | `Auth.jsx` login | `POST /rora/main/login` | `{identifier,password}`→`{user}` | CSRF | ✅ | LOW | frontend-only |
| Auth | logout | `Auth.jsx` logout | `POST /rora/main/logout` | `{}`→`{message}`, clears `connect.sid` | CSRF | ✅ | LOW | frontend-only |
| Auth | session refresh | `Auth.jsx` refreshUser | `GET /rora/main/me` | →`{user}` | S | ✅ | LOW | frontend-only |
| Auth | session timeout | `axios.jsx` 440 handler → `window.onSessionTimeout` | `sessionTimeout` mw (60-min idle) | 440 `Session has expired` | S | ✅ | LOW | frontend-only |
| Legal | consent status | `Auth.jsx` | `GET /rora/main/legal/consent-status` | →`{requiredVersions,acceptedTerms,acceptedPrivacy,acceptedAll}` | S | ✅ | LOW | frontend-only |
| Legal | accept policies | `Auth.jsx` `LegalConsentOverlay` | `POST /rora/main/legal/accept` | `{}`→consent payload | CSRF | ✅ | LOW | frontend-only |
| Shell | CSRF token mint | `axios.jsx` fetchCsrfToken | `GET /rora/main/csrf` | →`{ok,token}` + `XSRF-TOKEN` cookie | Public | ✅ | LOW | frontend-only |
| Shell | presence heartbeat | `MainShell.jsx:285` | `POST /rora/main/presence/heartbeat` | rate-limited 30/60s | CSRF | ✅ | LOW | frontend-only |
| Shell | section search (users) | `MainShell.jsx:692` | `POST /rora/main/pullUser` | `{identifier}`→`{fUser{...,canOpenProfile}}` | CSRF | ✅ | LOW | frontend-only |
| Shell | section search (verses) | `MainShell.jsx:398,612` | `GET /rora/main/verses/metadata`, `GET /verses/discover` | →metadata / discover rows | S | ✅ | LOW | frontend-only |
| Shell | inbox overlay | `useMainInbox.js` | `GET /rora/main/inbox`, `/inbox/unread-count` | →events / `{count}` | S | ✅ | LOW | frontend-only |
| Shell | inbox actions | `useMainInbox.js` | `POST /inbox/read`,`/read-all`,`/dismiss`,`/dismiss-batch`,`/action` | rate-limited | CSRF | ✅ | LOW | frontend-only |
| Shell | composer overlay | `MainComposerOverlay.jsx` | `POST /rora/main/content/create` | multipart `media[]`+fields | CSRF | ✅ | LOW | frontend-only |
| Shell | verse settings drawer | `MainShell.jsx:925-1024` | `/verses/joined-list`,`/joined`,`/hub`,`/verses/subaccounts/default`,`/pin`,`/favourite` | →verse rows / mutations | S+CSRF | ✅ | LOW | frontend-only |
| Feed | joined-verse feed | `FeedSection.jsx:1146` | `GET /rora/main/feed/joined-verses` | →paged content packets | S | ✅ | LOW | frontend-only |
| Feed | friends corner | `FeedSection.jsx:1172,1237,1283` | `GET /friends-corner`, `/:friendId/posts`, `POST /:friendId/seen` | →friend posts / mark seen | S+CSRF | ✅ | LOW | frontend-only |
| Feed | comments | `FeedSection.jsx:537,601` | `GET/POST /verses/posts/:id/comments` (+ main content interactions) | →comment tree | S+CSRF | ✅ | LOW | frontend-only |
| Feed | like | `FeedSection.jsx:572` | `POST /rora/main/feed/posts/:id/like` (+ content `/like`) | →like state | CSRF | ✅ | LOW | frontend-only |
| Feed | save | `FeedSection.jsx:1198` | `POST /rora/main/saved/toggle` | `{...}`→save state | CSRF | ✅ | LOW | frontend-only |
| Feed | share | composer/feed share | `POST /rora/main/feed/share`, `/feed/share/external` | →share record | CSRF | ✅ | LOW | frontend-only |
| Feed | post detail | `ProfileSection.jsx:1448` / feed | `GET /rora/main/content/:id` | →content packet | S | ✅ | LOW | frontend-only |
| Messages | contacts | `messages/MessagesSection.jsx:357` | `GET /rora/main/messages/contacts` | →contacts | S | ✅ | LOW | frontend-only |
| Messages | thread list | `:369` | `GET /rora/main/messages/threads` | →threads + unread | S | ✅ | LOW | frontend-only |
| Messages | active thread | `:418` | `GET /rora/main/messages/threads/:id` | →messages | S | ✅ | LOW | frontend-only |
| Messages | mark read | `:446` | `POST /messages/threads/:id/read`, `/messages/read` | →unread reset | CSRF | ✅ | LOW | frontend-only |
| Messages | create thread | `:1099,1132` | `POST /rora/main/messages/thread` | `{...}`→thread | CSRF | ✅ | LOW | frontend-only |
| Messages | send (+attachments) | `:1474,1482` | `POST /rora/main/messages/send` | multipart `attachments[≤4]` | CSRF | ✅ | LOW | frontend-only |
| Messages | Look Into bridge | `:505,517,553,1596` | `GET /messages/look-into`,`/thread`; `POST /look-into/send`,`/read` | →summaries/thread/send | S+CSRF | ✅ | LOW | frontend-only |
| Messages | join verse modal | `:985,1016` | `POST /rora/main/verses/join` | `{verseType}`→join | CSRF | ✅ | LOW | frontend-only |
| Messages | shared board card | `SharedBoardCard.jsx:39` | `GET /verses/boards/:id` | →board | S | ✅ | LOW | frontend-only |
| Messages | GIF picker | `gifProviderClient.js:113,142` | `GET /rora/main/gifs/trending`,`/search`,`/:id` | proxied GIPHY, rate-limited 30/min | S | ✅ | LOW | frontend-only |
| Messages | realtime (optional) | `realtimeAdapter.js:24` | `GET /rora/main/realtime/token` | →short-lived JWT (~10m) | S | ✅ | LOW | frontend-only (keep polling fallback) |
| Calls | LiveKit token/create/join/leave/end/active | `messages/MessagesSection.jsx:1724-1933` | `POST /calls/create`,`/join`,`/token`,`/leave`,`/end`; `GET /calls/active` | →session/token | S+CSRF | ✅ | MEDIUM | frontend-only (mic perms = device QA) |
| Verse Hub | joined | `VersesSection.jsx:350` | `GET /rora/main/verses/hub`, `/verses/joined` | →hub rows | S | ✅ | LOW | frontend-only |
| Verse Hub | recommended | hub payload | `GET /rora/main/verses/recommendations` | →recs | S | ✅ | LOW | frontend-only |
| Verse Hub | discover/browse | `VersesSection.jsx:391` | `GET /verses/discover`, `/rora/main/verses/directory`,`/browse` | →directory | S | ✅ | LOW | frontend-only |
| Verse Hub | owned self-verses | `VersesSection.jsx:304` | `GET /verses/mine?scope=owned` | →owned verses | S | ✅ | LOW | frontend-only |
| Verse Hub | metadata | `:316` | `GET /rora/main/verses/metadata` | →metadata map | S | ✅ | LOW | frontend-only |
| Verse Hub | join/favourite/feedback/like | `:947,961,981,994` | `POST /verses/join`,`/favourite`,`/feedback`,`/like` | →mutations | CSRF | ✅ | LOW | frontend-only |
| Verse Hub | default/pin/leave | `MainShell` + hub | `POST /verses/subaccounts/default`,`/pin`,`/leave` | →mutations | CSRF | ✅ | LOW | frontend-only |
| Verse Hub | create/creator | `VerseCreatorFlow` | `GET /verses/builder/catalog`, `POST /verses/builder/compile-preview`, `POST /verses/create` | catalog-driven | S+CSRF | ✅ | MEDIUM | frontend-only |
| Overview | poll | `OverviewSection.jsx:1632` | `GET /rora/main/overview/poll` | →cockpit+activePanel+unread+badges | S | ✅ | LOW | frontend-only |
| Overview | panel data | `:1861` | `GET /overview/panel-data/:verseKey/:panelKey` | →panel | S | ✅ | LOW | frontend-only |
| Overview | subaccount profile/content | `:1887,1910` | `GET /overview/subaccount/:id/profile`,`/content` | →subaccount data | S | ✅ | LOW | frontend-only |
| Overview | pin/default/deactivate | `:2231,2250,2268` | `POST /verses/subaccounts/default`,`/pin`; `/cockpit/deactivate`,`/cockpit/slots` | →mutations | CSRF | ✅ | LOW | frontend-only |
| Overview | activity read | `:2287,2302` | `POST /verses/activity/read`,`/read-all` | →read state | CSRF | ✅ | LOW | frontend-only |
| Profile | own profile | `ProfileSection.jsx:1233` | `GET /rora/main/profile/:userId` | →aggregated profile | S | ✅ | LOW | frontend-only |
| Profile | resolve username | route entry | `GET /rora/main/profile/resolve/:username` | →profile (auth) | S | ✅ | LOW | frontend-only |
| Profile | public profile | `ProfileRouteEntry` | `GET /rora/main/profile/public/resolve/:username`, `/public/:userId` | →public payload / 403 redacted | Public | ✅ | LOW | frontend-only |
| Profile | private/redacted | server | `profileVisibility.js` fail-closed | →`{redacted:true,reason}` | S/Public | ✅ | MEDIUM | frontend-only (render state) |
| Profile | activity stream | `:1341` | `GET /rora/main/profile/:userId/activity` | →activity items | S | ✅ | LOW | frontend-only |
| Profile | friends | `:1164` | `GET /rora/main/friends` | →friends | S | ✅ | LOW | frontend-only |
| Profile | friend request/cancel/respond | `:1650,1669,1698,1756` | `POST /notifications`,`/friend-request/cancel`,`/inbox/action`,`/remove` | →request state | CSRF | ✅ | LOW | frontend-only |
| Profile | edit profile | `:2230` | `POST /rora/main/updateProfile` | multipart pfp/banner/background | CSRF | ✅ | LOW | frontend-only |
| Profile | content like/interact/delete | `:3069,3286,2789,2812` | `POST /content/:id/like`,`/interaction`; `DELETE /content/:id`; `POST /content/delete-batch` | →mutations | CSRF | ✅ | LOW | frontend-only |
| Profile | start DM | `:1781` | `POST /rora/main/messages/thread` | →thread | CSRF | ✅ | LOW | frontend-only |
| Profile | OAuth connectors | settings/profile | `GET /auth/connect/{google,discord}/start`,`/callback`,`/connect/status`; Spotify `/connectors/spotify/*` | session-scoped redirect | S | ✅ | MEDIUM | frontend-only (callback-return = phase 4+) |
| Settings | account/legal/privacy/notif/social/platform/verses/intelligence | `pages/Settings.jsx` | `GET/PATCH/POST /rora/main/settings`; `mainSettingsSchema.js` | →settings tree | S+CSRF | ✅ | LOW | frontend-only |
| Settings | blocks | settings | `GET/POST/DELETE /rora/main/settings/blocks` | →block list | S+CSRF | ✅ | LOW | frontend-only |
| Share | public entry | external link | `GET /s/:type/:id/:slug?` | bot→OG HTML; human→302 SPA | Public | ✅ | LOW | frontend-only |
| Share | JSON resolve | `ShareLandingPage.jsx:152` | `GET /api/share/resolve/:type/:id` | →`{ok,share}` | Public | ✅ | LOW | frontend-only |
| Share | canonical URL | copy-link affordance | `POST /api/share/canonical` | `{type,id,slugSource}`→`{canonicalUrl}` | Public | ✅ | LOW | frontend-only |
| Share | return-to-content | `ShareLandingPage.jsx:189`,`Login.jsx` | `withNextQuery("/login", target)` → `?next=` | client redirect | n/a | ✅ | LOW | frontend-only |
| Verse RT | resolve verseName | `verseNav.jsx:484` | `GET /verses/resolve/:verseName` | →`{verseId,...}` | Public | ✅ | LOW | frontend-only |
| Verse RT | enter verse | `:497` | `POST /verses/enter/:verseId` | →runtime ctx | CSRF | ✅ | LOW | frontend-only |
| Verse RT | rooms | `:509` | `GET /verses/:id/rooms` | →rooms | S | ✅ | LOW | frontend-only |
| Verse RT | recipe state | `:536` | `GET /verses/:id/recipeState` | →recipe state | S | ✅ | LOW | frontend-only |
| Verse RT | verse settings | `:648` | `GET /verses/settings` | →settings | S | ✅ | LOW | frontend-only |
| Channel Hub | channels read | `verseNav.jsx:567` | `POST /verses/:id/channels/:channelId/read` | →read marker | CSRF | ✅ | LOW | frontend-only |
| Channel Hub | chat messages/send | `verseService` chat | `GET /verses/chat/messages`, `POST /verses/chat/send` | →messages / send (rate-limited) | S+CSRF | ✅ | MEDIUM | frontend-only |
| Channel Hub | chat summary/active/presence | verseService | `GET /verses/chat/summary`,`/active`; `POST /chat/presence/heartbeat` | →summary/presence | S+CSRF | ✅ | LOW | frontend-only |
| Channel Hub | members | `verseNav.jsx:738` | `GET /verses/:id/members` | →members | S | ✅ | LOW | frontend-only |
| Channel Hub | owner/member moderation | verseService | `PATCH/DELETE /verses/:id/channels/:channelId`, room-member removal | →mutations | S+CSRF | ✅ | MEDIUM | frontend-only |

---

## 3. Backend Gaps

**No new backend endpoints are required for Phase 1. Current backend contracts are sufficient for mobile shell primitives.**

No gaps qualified as backend-required under the audit criteria (no missing route, no route unable to return required data, no route unable to perform a required action, no desktop-only assumption that breaks a phone flow, no missing state needed for safe mobile behavior). Every Phase 1 flow maps to an existing authenticated, CSRF-aware endpoint above.

Items below are **NOT backend gaps** — they are frontend/QA observations recorded so later phases re-test them rather than assume them solved. They must not block Phase 1.

- **Messages realtime vs polling (NOT a gap).** `/rora/main/realtime/token` exists and is optional; polling already drives the thread list. Mobile must keep polling viable when realtime is disabled or a WebView backgrounds the socket. Frontend behavior, no backend change.
- **LiveKit calls device permissions (NOT a gap).** `/calls/*` is complete. Mic/camera permission prompts, backgrounding, and focus handling are mobile-browser concerns to QA in the Messages phase. No backend change.
- **OAuth connector callback return (NOT a gap, deferred to Profile/Settings phase).** Connector start/callback routes are session-scoped and functional. The mobile "return to a useful screen after callback" experience is a frontend redirect concern; `next=` plumbing already exists via `authNext.js`. No backend change for Phase 1.
- **Recipe-instance / `drift` / `CHANNEL_ID_REQUIRED` consumption (NOT a Phase 1 gap).** Prior system-strength notes flag incomplete frontend consumption in some Channel Hub paths. This is Verse runtime (phase 7), not the Main shell, and is a frontend consumption issue, not a missing contract. Re-test before the Channel Hub phase; do not infer DB truth from the deleted migration files in the worktree.

---

## 4. Security / Privacy Notes

Mobile can preserve every control, because all of it is centralized server-side or in the shared transport — none of it lives in per-section desktop layout code that a phone rewrite would bypass.

- **`Auth.jsx` (preserved).** Single provider owns `user`, `login`/`logout`/`refreshUser`, the legal gate, and `window.onSessionTimeout`. A mobile shell consumes this context; it does not re-implement auth. Token auth must NOT be introduced.
- **`axios.jsx` (preserved).** Single Axios instance sends credentials, `X-Requested-With`, and the `X-CSRF-Token` header on unsafe methods, auto-fetches `/rora/main/csrf`, retries once on `csrf_invalid`, and routes 440 to session timeout. As long as Codex imports `src/axios.jsx` for every call, the entire CSRF/session envelope is preserved with zero shell-specific code.
- **CSRF (preserved).** `csrfDoubleSubmit` enforces a timing-safe cookie/header match on all non-GET methods except the explicit exempt list (webhooks, OAuth callbacks, `/csrf`, `/p/`, `/waitlist`). Phone viewport does not change this path.
- **Legal consent (preserved).** `LegalConsentOverlay` blocks children until `acceptedAll === true`. `shouldSuspendChildren` gating is in the provider, so it applies on any viewport. Mobile must render the overlay above the shell, not behind the dock.
- **Profile privacy/redaction/visibility (preserved).** `profileVisibility.js` is fail-closed: settings-read failure or friend-verification failure → deny; `buildRedactedProfile` returns `{redacted:true,reason}`. Public profile route returns 403 + canonical username for unavailable profiles. Mobile must render redacted/private/blocked/pending/error as first-class states, not as empty profiles.
- **Moderation / account block (preserved).** `requireAuth` calls `getAccountBlock` on every request: suspended/banned accounts get 403 + session cleared, with auto-lift of expired suspensions. This is enforced server-side regardless of client.
- **Session timeout (preserved).** `sessionTimeout` mw enforces 60-minute idle expiry → 440; `axios.jsx` already converts 440 into the app-level timeout handler that redirects to `/login?session=expired` with a `next=` return path.

No endpoint weakens any of these controls when called from a phone. There is no P0.

---

## 5. Phase 1 Codex Readiness Packet

### A. Codex Phase 1 Verdict
- **Can Codex begin mobile shell primitives?** Yes.
- **Backend dependency?** No.
- **Blockers?** None. Phase 1 is frontend-only.

### B. State Ownership Map

**MainShell (`src/main/MainShell.jsx`) owns — local shell UI state. Reuse, do not recreate:**
- `searchOpen`, `searchQuery`, `searching`, `searchResults`, `verseSearchMetadata`, `pendingSearchRequestsById` — section-aware search.
- `inboxOpen` (overlay open) + the entire `useMainInbox({ open })` result set (events, filter, unreadCount, mark/dismiss/act handlers).
- `verseSettingsState`, `updatingVerseSetting`, `quickAccessDropdownOpen` — verse settings drawer.
- `isTabletChromeLayout`, `isDesktopChromeLayout`, `shellBackgroundLayers`, `shellBackgroundSizeMode` — chrome/layout/background mode.
- Top chrome rendering, bottom dock (`NAV_ITEMS`), `SECTION_SHELL_META` (per-section title/placeholder/searchMode), presence heartbeat, and the `MainInboxOverlay` / `MainComposerOverlay` mounts.

**MainContext (`src/main/MainContext.jsx`, via `useMain()`) owns — app-level cross-section UI state. This is the single source Codex MUST consume:**
- `activeSection` + `setActiveSection` (derived from route; do not duplicate per section).
- `composerOpen` / `setComposerOpen`, `verseSettingsOpen` / `setVerseSettingsOpen`.
- `profileTargetUserId`, `profileReturn`, and navigation helpers `openProfileForUser`, `openProfileByUsername`, `openOwnProfile`, `returnFromProfile`.
- `profileShellBackground`, `verseShellBackground`.
- `verseHubIntent` / `openVerseHubFor` / `clearVerseHubIntent`, `verseBrowseMode` / `verseBrowseSearch` / `toggleVerseBrowseMode`.
- `inboxFocusIntent` / `pushInboxFocusIntent` / `clearInboxFocusIntent`.

**Auth (`src/Auth.jsx`, via `useAuth()`) owns:**
- `user`, `login`, `logout`, `refreshUser`, `setAuthedUser`, `loading`.
- `legalStatus`, `legalLoading`, `legalError`, `legalAccepting`, `refreshLegalStatus`, `acceptLegalPolicies`.
- Global `window.onSessionTimeout`.

**VerseNav (`src/verseNav.jsx`) owns — the `/verse/:verseName/*` runtime only:**
- verseName resolution, verse entry, rooms, recipe state, verse settings, channel read markers, instance-aware routing. This is a separate component tree from Main. Mobile shell primitives may be shared, but the trees must not be merged.

**Codex must NOT duplicate:**
- Active section / route→section derivation (use `activeSection`).
- Composer/inbox/verse-settings open flags (use MainContext + MainShell's `inboxOpen`).
- Auth/session/legal/CSRF logic (use `useAuth()` + `src/axios.jsx`).
- Profile navigation/return logic (use MainContext helpers).
- Any verse-runtime state (belongs to VerseNav).
- The Axios transport or a parallel fetch wrapper.

### C. Files Codex should inspect first for Phase 1
- `rora-frontend/src/main.jsx` — route table, provider nesting, `Protect` wrapper.
- `rora-frontend/src/App.jsx` — renders `MainShell`.
- `rora-frontend/src/main/MainShell.jsx` — top chrome, bottom dock, search, overlays, background, layout-mode flags.
- `rora-frontend/src/main/MainContext.jsx` + `rora-frontend/src/main/useMain.js` — global Main UI state.
- `rora-frontend/src/Auth.jsx` + `rora-frontend/src/authContext.js` + `rora-frontend/src/useAuth.js` — auth/legal/session.
- `rora-frontend/src/axios.jsx` — transport, CSRF, 440 handling.
- `rora-frontend/src/main/utils/tabletMedia.js` — `MAIN_TABLET_MEDIA_QUERY` (600–1399 + coarse/hover).
- `rora-frontend/src/main/main.css` — Main tokens, `.main-shell-viewport-lock`, top chrome, dock, overlays (≈19.8k lines; scope new phone rules carefully).
- `rora-frontend/src/main/composer/MainComposerOverlay.jsx`, `rora-frontend/src/main/components/MainInboxOverlay.jsx`, `rora-frontend/src/main/inbox/useMainInbox.js` — overlays to wrap in the mobile overlay stack.
- `rora-frontend/src/index.css`, `rora-frontend/src/App.css` — legacy global CSS (collision risk; avoid adding phone rules here).

### D. APIs touched by Phase 1
Phase 1 shell wiring touches only these, all already implemented:
- `GET /rora/main/me` (already via `Auth.jsx`).
- `GET /rora/main/legal/consent-status`, `POST /rora/main/legal/accept` (already via `Auth.jsx`).
- `POST /rora/main/login`, `POST /rora/main/logout` (already via `Auth.jsx`).
- `GET /rora/main/csrf` (already via `axios.jsx`).
- `POST /rora/main/presence/heartbeat` (already in MainShell).
- Section search: `POST /rora/main/pullUser`, `GET /rora/main/verses/metadata`, `GET /verses/discover` (already in MainShell).
- Inbox: `GET /rora/main/inbox`, `GET /rora/main/inbox/unread-count` (+ read/dismiss/action on interaction) (already via `useMainInbox`).
- Composer open touches nothing until submit (`POST /rora/main/content/create`).

Phase 1 should add **zero** new API calls. If the shell needs data, it already flows through MainShell/MainContext/Auth.

### E. Constraints for Codex
- Preserve `MAIN_TABLET_MEDIA_QUERY` (600–1399px + coarse pointer / no hover). Do not retune tablet rules to fix phone.
- Introduce phone as a first-class layer scoped **below 600px** (`max-width: 599.98px`) — a deliberate layer, not an extension of the tablet query. Note Channel Hub already uses a `≤640px` phone breakpoint in its own scoped CSS; keep Main's phone breakpoint distinct and scoped to Main classes.
- No global CSS leakage. Do not add phone rules to `index.css` or `App.css`. Use scoped Main/section classes and existing `--main-*` tokens.
- Keep Main shell and Verse runtime as separate component trees.
- Route all network calls through `src/axios.jsx`. Never bypass CSRF/session/legal.
- Use `useMain()` and `useAuth()` for state; do not create duplicate global state.
- Use ContentPacket + renderer registry for Main content; do not invent mobile-only payload shapes.
- Render redacted/private/blocked/pending/error profile states explicitly.
- Treat realtime as optional; keep polling fallback.

### F. Recommended Phase 1 test list
Existing coverage: desktop 1366→3840 (`main-shell.spec.ts`, `DESKTOP_VIEWPORTS`); tablet 600/744/768/800/820/834/1024/1366 (`tablet-layout.spec.ts`); Channel Hub desktop/tablet + a single phone viewport 390×844 (`channel-hub.spec.ts`). **There is no Main-app phone coverage for feed/messages/verses/overview/profile.** Phase 1 should add:

- Phone viewports: **360×740**, **390×844**, **430×932**.
- MainShell phone render at each viewport (no horizontal overflow — `scrollWidth <= clientWidth`).
- Bottom dock honors safe-area inset and does not cover interactive content.
- Topbar: section title + search + actions, no overlap at 360px.
- Overlay stack: inbox open/close, composer open/close, body scroll lock + focus restore.
- Search sheet open/close.
- Composer sheet open/close.
- Route-aware back behavior from an overlay.
- Legal consent overlay renders above the shell on phone.

---

## 6. Patch Summary

**No code changes were made.** This is a documentation-only audit. Verification consisted of repository inspection of `routes.js`, `roraArch/mainController.js`, `verseArch/verseController.js`, `shareArch/shareController.js`, `server.js`, the auth/CSRF/session/profile-visibility middleware and contracts, the frontend call sites in `MainShell.jsx` / sections / `verseNav.jsx` / `messages/`, and the Playwright test surface.

Validation commands available in the repo (for the implementation pass, not run here): `rora-frontend` has Playwright (`playwright.config.ts`, dev server on `127.0.0.1:4173`); backend has `_regression_tests.cjs` / `_phase4_regression_tests.cjs`. No commands were run because no code changed and running them proves nothing about a contract audit.

---

## 7. Final Recommendation

**Proceed to Codex Phase 1: Mobile Shell Primitives.**

No Backend Patch Round is needed before Phase 1, and no Design Clarification blocks it. The backend remains on standby for specific gaps that may surface in later phases — most plausibly in **Messages** (realtime/polling/call device behavior), **Profile** (OAuth callback return UX), **Share/deep-links** (logged-out return-to-content polish), and **Channel Hub** (recipe-instance consumption) — but none of those are Phase 1 concerns, and as audited none currently require a new endpoint. Build the shell on the existing contracts.
