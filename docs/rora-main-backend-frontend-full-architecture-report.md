# Rora Main Backend + Frontend Full Architecture Report

Date: March 1, 2026
Repository: `c:\Users\Joshua\projects\rora`
Scope: Main platform only (`roraArch` backend + Main frontend surfaces), plus explicit Main-to-Verse relationship analysis.
Method: Static full-code scan (controllers, services, models, routes, shell adapters, main frontend shell/pages/styles, and Verse boundary files for comparison).

## 1) Executive Truth Snapshot

Rora Main is now a real platform domain with meaningful product depth, not a shell.

What is concretely true now:
- Main backend is clearly mounted at `/rora/main` with domain services for identity, social, feed, messaging, settings, verse hub, and recommendations.
- Frontend Main surfaces are now using `/rora/main` contracts (no `/shell` API calls in `rora-frontend/src`).
- Messaging and settings are DB-backed domains with controlled runtime-file fallback gates.
- Verse Hub and recommendations are real and explainable (rules/weights based), not static preview-only.
- Main and Verse backend domains are still separated at route and filesystem boundaries (`roraArch` vs `verseArch`).

What is also true:
- Legacy compatibility scaffolding still exists (`/shell` mount, `roraShell` directory, old adapters/files).
- Main frontend architecture is coherent but still heavily component-local state driven, with large page files and CSS sprawl.
- Some legacy/dead scaffolds remain in place and can confuse future contributors.

---

## 2) Main Backend: What Logic Exists and What It Does

### 2.1 Route topology and execution boundary

Backend entry:
- `backend-logic/server.js`

Mount map:
- `/rora/main` -> `backend-logic/roraArch/mainController.js`
- `/shell` -> `backend-logic/roraShell/shellController.js` (legacy compatibility)
- `/verses` -> `backend-logic/verseArch/verseController.js` (Verse domain)

Main domain controller (`mainController`) is the authoritative Rora Main API surface.

### 2.2 Auth/session behavior in Main backend

Session model:
- Express-session cookie auth, middleware-level `requireAuth` sets `req.user = req.session.user`.

Main auth and identity endpoints:
- `POST /rora/main/register`
- `POST /rora/main/login`
- `GET /rora/main/me`
- `POST /rora/main/logout`
- `POST /rora/main/createSubaccount` (header-key protected via `checkHeaders`)
- `POST /rora/main/pullUser` (auth-protected user lookup)
- `POST /rora/main/updateProfile` (auth-protected, media upload)

Identity service responsibilities:
- user creation and password hashing
- login verification and session user hydration (profile fields included)
- profile updates (pfp/banner/bio)
- direct subaccount creation via `create_sub_account` RPC

### 2.3 Domain logic inventory by service

Service code volume (current):
- `identityService.js` 123 lines
- `socialService.js` 185 lines
- `feedService.js` 197 lines
- `messagingService.js` 280 lines
- `settingsService.js` 113 lines
- `verseHubService.js` 485 lines
- `recommendationService.js` 600 lines
- `recommendationConfig.js` 63 lines

Total Main service layer: 2,046 lines.

#### Identity domain
Key logic:
- registration/login/session hydration
- profile retrieval by flexible identifier (id/email/username)
- profile edit with media upload
- subaccount creation wrapper

Data sources:
- `rora`, `user_profiles`, RPCs: `save_user`, `create_sub_account`

#### Social domain
Key logic:
- friend request notifications creation
- notification reads
- prior request checks and status transitions
- friend add/remove synchronization

Data sources:
- `notifications`, `friends`, RPCs: `create_notification`, `remove_friend`

#### Feed domain
Key logic:
- post/tweet upload
- feed retrieval with ranking metadata
- comment/reply interactions
- like toggling
- friends-first ranking gate via settings (`social.prioritizeFriendsInFeed`)

Data sources:
- shared RPC/data path via `sharedModels` (`rora_posts`, interaction/like RPCs)

#### Messaging domain
Key logic:
- contact lookup (friend-based)
- thread list and thread retrieval with pagination windowing
- DM thread create/find
- group thread create
- send flow + optimistic-friendly response shape
- read mark updates + unread counters

Data sources:
- DB tables: `main_message_threads`, `main_message_participants`, `main_messages`
- user enrichment through `rora` + `user_profiles`

Important scale note:
- thread listing currently pulls up to 3000 recent message rows for unread/last-message derivation in DB mode.

#### Settings domain
Key logic:
- default settings envelope generation
- deep-merge of persisted settings over defaults
- section patch and full patch updates
- metadata response (`source`, `updatedAt`)

Data sources:
- DB table: `rora_main_settings`
- runtime fallback store (optional gate)

#### Verse Hub domain
Key logic:
- joined verse retrieval
- join verse (idempotent-ish duplicate handling)
- recommendation feedback recording (click/enter/join/dismiss/undismiss)
- subaccount panel retrieval
- default verse and pin controls
- directory/recommendations/hub payload endpoints
- overview aggregation endpoint (cross-domain summary)

Data sources:
- subaccount tables (`verse_sub_accounts` primary with `sub_accounts` compatibility fallback)
- social + messaging summaries
- recommendation snapshot service

#### Recommendation domain (Main intelligence backbone)
Key logic:
- hardcoded verse catalog (`aesthetics`, `tech`, `anime`, `car`) with relation matrix
- signal ingestion into `settings.intelligenceState`
- score composition from:
  - relation affinity
  - friend presence/activity
  - engagement and recency
  - feedback positivity/penalty
  - ecosystem momentum
  - default verse affinity
- hidden recommendation cooldown behavior
- explainable reason generation
- recommendation bucketing (`likelyNext`, `friendRelevant`, `trending`)
- subaccount panel activity scoring

Classification:
- This is a practical V1.5 rules engine, not ML.
- It is real and stateful (signal memory in settings), but still config-driven and finite-catalog.

### 2.4 Model layer and persistence reality

Model code volume (current):
- `feedModel.js` 16 lines
- `identityModel.js` 104 lines
- `messagingModel.js` 589 lines
- `settingsModel.js` 74 lines
- `socialModel.js` 89 lines
- `verseHubModel.js` 303 lines
- `runtimeStore.js` 29 lines

Total Main model layer: 1,204 lines.

Total `roraArch` backend core (services + models + controller): 3,326 lines.

Fallback semantics:
- Messaging/settings fallback to runtime JSON only when:
  - `RORA_ALLOW_MAIN_RUNTIME_FALLBACK === "1"`
  - error is recoverable relation/permission/schema error
- Normal expected mode is DB.

### 2.5 Legacy adapter reality (`/shell`)

`/shell` still mounted and active, but Main frontend is now on `/rora/main`.

Current legacy characteristics:
- `roraShell/shellController.js` imports from `roraArch/mainService.js` barrel (identity/social/feed only).
- Several `/shell` endpoints are not guarded uniformly with `requireAuth`, creating inconsistent behavior if external callers still hit them.
- `roraShell/shellService.js` and `roraShell/shellModel.js` exist but appear unreferenced in runtime route wiring.

Interpretation:
- `/shell` is compatibility residue, not the primary Main platform contract.

---

## 3) Main <-> Verse Relationship: Architecture and Runtime Coupling

### 3.1 Domain boundary status

Boundary is explicit and preserved:
- Main domain: `backend-logic/roraArch` + `/rora/main`
- Verse domain: `backend-logic/verseArch` + `/verses`

Frontend split:
- Main control panel route: `/app` (Main shell)
- Verse runtime route: `/verse/:verseName/*` (VerseNav)

### 3.2 Where Main uses Verse signals (without collapsing boundary)

Main recommendation and overview logic reads summarized Verse-side activity signals through shared tables:
- `verse_sub_accounts` / `sub_accounts`
- `verse_feed_events`
- `verse_activity_events`

This creates a cross-domain data dependency, but not a codebase/domain collapse.

### 3.3 Runtime handoff model

Main side:
- Verse Hub actions trigger join/signal/default/pin and then navigate to `/verse/<type>`.

Verse side:
- `verseNav.jsx` resolves verse id and enters Verse via `/verses/resolve/:verseName` and `/verses/enter/:verseId`.

Meaning:
- Main is the control plane; Verse is the experience plane.
- Handoff is route-level and explicit.

### 3.4 Coupling risks that still matter

- Shared DB schemas are implicit contracts; there is no versioned interface layer between Main intelligence and Verse event tables.
- Main recommendation catalog is hardcoded to 4 verse types; adding verses requires code/config edits.
- Legacy table fallback (`verse_sub_accounts` -> `sub_accounts`) indicates schema transition still partially in flight.

---

## 4) Frontend Deep UI Analysis: Structure, Look, and Functionalities

### 4.1 Frontend topology (Main surfaces)

Main app routes:
- `/` login home
- `/register`
- `/app` Main shell
- `/settings` settings page
- `/activity` activity page
- `/viewProfile` legacy profile view page
- `/verse/:verseName/*` Verse runtime

Main shell composition (`/app`):
- `MainProvider` context
- `MainTopBar`
- section switcher (`MainContent`)
- overlay system (`MainOverlayLayer`)
- bottom navigation dock (`MainNavigationDockAdapter`)
- optional right profile panel (`mProfile`) toggle

Section map:
- `feed`
- `messages`
- `verses`
- `overview`

### 4.2 State architecture in Main UI

Primary state store:
- `MainContext` with states for:
  - active section
  - profile panel open/close
  - overlay type+props
  - search result object
  - feed refresh signal
  - friend-request modal state

Pattern:
- central UI orchestration via lightweight context + mostly local page state.

### 4.3 Main page/domain functionality (actual behavior)

Frontend domain file sizes (current):
- `Verses.jsx` 533 lines
- `Settings.jsx` 420 lines
- `Messages.jsx` 354 lines
- `Overview.jsx` 217 lines
- `Activity.jsx` 222 lines
- `Friends.jsx` 169 lines
- `Feed.jsx` 71 lines
- `Comments.jsx` 112 lines
- `Reply.jsx` 112 lines

Main domain behavior by page:

#### Verse Hub (`Verses.jsx`)
- loads `/rora/main/verses/hub`
- renders:
  - subaccount control cards
  - quick-switch actions
  - likely-next recommendations
  - friend-relevant/trending lanes
  - dismissed recommendation recovery
  - searchable directory
- actions:
  - join verse
  - enter verse (with feedback signal)
  - dismiss/restore recommendation
  - set default verse
  - pin/unpin verse

#### Messages (`Messages.jsx`)
- contacts search
- thread list retrieval and refresh
- thread detail retrieval with pagination (`before` cursor)
- mark-read on open
- DM thread start from contact
- optimistic send and rollback on failure
- VC placeholder zone retained in UI

#### Settings (`Settings.jsx`)
- loads persisted settings and source metadata
- dirty tracking by section
- section save and save-all behavior
- sections:
  - account
  - privacy
  - notifications
  - social/feed
  - platform
  - verses
  - platform intelligence
  - session/logout

#### Overview (`Overview.jsx`)
- loads `/rora/main/overview`
- displays:
  - account and metrics cards
  - subaccount command snapshot
  - "what matters next" list
  - recommendation lanes
  - social highlights and recent notifications
  - quick actions into verses/messages/settings/routes

#### Feed + interaction overlays
- feed loads `/rora/main/posts`
- renders mixed post/tweet cards
- displays ranking metadata (`friends_first` vs `recent`)
- supports likes/comments/replies/share
- comments/replies handled via overlays from `MainOverlayLayer`

#### Activity + Friends
- notification feed and request handling
- friend accept/reject/remove flows
- friend list overlay and management

### 4.4 Overlay and interaction system

Main overlay layer handles:
- edit profile
- friends list
- tweet/post creation
- comments/replies
- expanded profile composite
- friend request modal
- search result overlay (user/verse/error/placeholder)

This gives Main a modal-driven interaction model without route churn.

### 4.5 Visual/UI style language

Main UI look and structure (from `main.css`, `App.css`, `index.css`):
- dark-first black/charcoal surfaces
- glassy/dim cards with thin white-alpha borders
- rounded panels and chips
- compact action buttons with subtle hover highlights
- split-pane messaging layout
- dense card-grid dashboard and verse-grid layouts

Design system reality:
- visually coherent at theme level (dark card ecosystem)
- implementation is spread across global CSS files with mixed legacy and modern classes
- style architecture is not yet tokenized/modular by domain; CSS coupling remains broad.

### 4.6 Frontend contract reality

Contract state is materially improved:
- Main frontend API calls are `/rora/main/*`.
- No `/shell/*` API usage found in `rora-frontend/src`.
- Verse runtime (`verseNav.jsx`) correctly uses `/verses/*`.

---

## 5) Comparison: Rora Main Architecture vs Verse System

### 5.1 Structural style comparison

Main frontend architecture:
- sectioned control-panel shell with classic React pages/components
- centralized context + local state
- straightforward contract calls to Main APIs

Verse frontend architecture:
- payload-driven block composition (`Verse.jsx` + `blockPayload`)
- heavy intent router (`verseNav.jsx`, 1,399 lines)
- region overrides/overlay orchestration in route state
- significantly more dynamic and programmable runtime behavior

Backend comparison:
- Main backend is modular by domain service/model and easier to reason about.
- Verse backend (`verseService.js`, 8,018 lines) is functionally rich but highly monolithic.

### 5.2 Capability alignment status

Where Main now matches platform-hub intent:
- account/session control
- recommendations-backed Verse Hub
- cross-verse subaccount overview and controls
- messaging (threads/messages/read state)
- persisted platform settings
- overview/dashboard cross-domain aggregation

Where Main still trails Verse architecture sophistication:
- less dynamic composition model (more hardcoded page logic)
- larger page files with mixed UI/logic responsibilities
- weaker contract formalization and typed boundaries

---

## 6) Coherence and Scalability Assessment

### 6.1 Coherence strengths

- Clear backend domain boundary for Main (`roraArch`) is real and active.
- Main control-panel flows are functionally connected (Overview <-> Verses <-> Messages <-> Settings).
- Recommendation loop is explainable and tied into user actions.
- Frontend has a consistent top-level shell and navigation model.

### 6.2 Architectural/scalability gaps

High-value gaps still present:
- Large, multi-responsibility files (`recommendationService`, `verseHubService`, `Verses.jsx`, `Settings.jsx`, `Messages.jsx`).
- Legacy compatibility residue (`/shell` mount + dead shell files) adds cognitive drag.
- Unused frontend scaffolds remain (`getMainPayload.jsx`, `MainNavigationDock.jsx`, `MainSectionScaffold.jsx`).
- CSS sprawl across `index.css`, `App.css`, `main.css`, and feature-specific styles increases change risk.
- Recommendation catalog is hardcoded to current verse list (requires manual updates for expansion).
- Messaging list/read aggregation strategy may become heavy with large message volumes.
- Feed endpoint currently loads complete post payload without explicit pagination controls.

### 6.3 Security/operational observations relevant to scale

- Auth model is session-based and consistently applied on `/rora/main` protected routes.
- Legacy `/shell` auth posture is less consistent; should be constrained or retired to reduce accidental exposure.
- CI baseline exists (frontend lint/build + backend syntax gate), but behavioral test depth is still thin.

---

## 7) Change Since Early Main V2 Baseline (High-Level)

Compared to earlier Main V2 state, the current codebase has materially advanced:
- Main frontend contract migration is now effectively complete for active Main surfaces (`/rora/main`).
- Messaging/settings moved from placeholder/fallback-first perception to practical DB-backed domains.
- Verse recommendations evolved into a real stateful scoring pipeline with feedback memory and explainability.
- Overview is now a true cross-domain aggregate instead of a placeholder panel.

Remaining delta to "fully mature" control panel is now mostly domain deepening + cleanup, not architectural rescue.

---

## 8) Prioritized Next Steps for Outside Intelligence Planning

1. Retire or hard-gate legacy `/shell` surface.
- Keep only strict compatibility endpoints actually needed, or disable by env.
- Remove dead `roraShell/shellService.js` and `roraShell/shellModel.js` if confirmed unused.

2. Break up oversized Main files by domain slices.
- Backend: split recommendation and verse hub scoring/composition into smaller modules.
- Frontend: split `Verses.jsx`, `Settings.jsx`, and `Messages.jsx` into section components + hooks.

3. Formalize Main API contracts.
- Define request/response schemas for `overview`, `verses/hub`, `messages/*`, `settings`.
- Add lightweight contract tests to catch drift.

4. Add pagination and performance guardrails.
- Feed: server pagination cursor/limit.
- Messaging: tighter last-message/unread query strategy for large thread counts.

5. Clean Main frontend style architecture.
- Consolidate shared tokens/variables.
- Remove dead classes and reduce global class collision risk.

6. Expand recommendation configuration strategy.
- Move verse catalog and relation weights to managed config/data source.
- Preserve explainability while reducing hardcoded growth bottlenecks.

---

## 9) File Anchors Used in This Scan

Backend anchors:
- `backend-logic/server.js`
- `backend-logic/routes.js`
- `backend-logic/roraArch/mainController.js`
- `backend-logic/roraArch/services/*.js`
- `backend-logic/roraArch/models/*.js`
- `backend-logic/roraShell/shellController.js`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/shared/sharedModels.js`

Frontend anchors:
- `rora-frontend/src/main.jsx`
- `rora-frontend/src/App.jsx`
- `rora-frontend/src/Auth.jsx`
- `rora-frontend/src/main/*.jsx`
- `rora-frontend/src/main/components/*.jsx`
- `rora-frontend/src/main/actions/*.js`
- `rora-frontend/src/main/sections/*.jsx`
- `rora-frontend/src/pages/Feed.jsx`
- `rora-frontend/src/pages/Messages.jsx`
- `rora-frontend/src/pages/Verses.jsx`
- `rora-frontend/src/pages/Overview.jsx`
- `rora-frontend/src/pages/Settings.jsx`
- `rora-frontend/src/pages/Activity.jsx`
- `rora-frontend/src/pages/Friends.jsx`
- `rora-frontend/src/pages/Comments.jsx`
- `rora-frontend/src/pages/Reply.jsx`
- `rora-frontend/src/pages/mProfile.jsx`
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/index.css`
- `rora-frontend/src/App.css`

---

## 10) Confidence and Limits

Confidence level: high for structural/code-truth mapping.

Limits:
- This report is code-scan based; no live runtime traffic replay was executed in this pass.
- Operational performance characteristics are inferred from code/query shapes rather than measured production telemetry.
