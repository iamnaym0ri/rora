RORA MOBILE UI — CLAUDE CODE BACKEND CONTRACT AUDIT + PHASE 1 READINESS PASS

ROLE:
You are Claude Code acting as the backend/system contract auditor for Rora’s mobile UI implementation.

This is NOT the mobile UI implementation pass.

Codex will handle the frontend mobile implementation in 7 phases after this audit.

Your job is to inspect the repo, verify that existing backend/frontend contracts can support the new mobile UI, identify any true backend blockers, apply only minimal backend fixes if absolutely required, and produce a Phase 1 readiness packet for Codex.

The goal is to make sure Codex can safely begin Phase 1: mobile shell primitives.

DO NOT:
- build the mobile UI
- create frontend mobile components
- rewrite the auth/session system
- invent token auth
- add mobile-only APIs unless existing contracts are genuinely insufficient
- rewrite unrelated backend systems
- make broad schema changes
- touch unrelated recipe/backend logic
- refactor large files for cleanliness unless needed to unblock mobile contracts

DO:
- audit current backend route coverage
- audit frontend API call sites
- verify auth / CSRF / legal consent behavior
- verify profile privacy/redaction behavior
- verify share/deep-link behavior
- verify messages/GIF/calls contracts
- verify Verse Hub / Overview / Profile / Channel Hub contracts
- identify real blockers for mobile
- patch only confirmed blockers
- produce a clean contract matrix
- produce a Codex Phase 1 readiness packet

PROJECT CONTEXT:
Rora is a React/Vite social platform built around Verses.

There are two major user-facing surfaces:

1. Main App:
- /main/feed
- /main/messages
- /main/verses
- /main/overview
- /profile
- /settings
- /profile/:username
- /s/:type/:id/:slug?

2. Verse Runtime:
- /verse/:verseName/*

Main and Verse runtime must remain separate.
Main is the global shell.
Verse runtime is the recipe/block/world runtime.

Mobile work is mostly frontend:
- mobile shell
- topbar
- bottom dock
- overlay stack
- sheets/drawers
- safe areas
- keyboard-safe layout
- route-aware back behavior
- per-section mobile rearrangement
- Playwright mobile tests

Backend changes are allowed ONLY if a required mobile flow cannot be supported by existing routes/contracts.

SOURCE-OF-TRUTH FILES TO INSPECT:

Frontend:
- rora-frontend/package.json
- rora-frontend/src/main.jsx
- rora-frontend/src/App.jsx
- rora-frontend/src/Auth.jsx
- rora-frontend/src/axios.jsx
- rora-frontend/src/main/MainShell.jsx
- rora-frontend/src/main/MainContext.jsx
- rora-frontend/src/main/main.css
- rora-frontend/src/main/utils/tabletMedia.js
- rora-frontend/src/main/sections/FeedSection.jsx
- rora-frontend/src/main/sections/MessagesSection.jsx
- rora-frontend/src/main/sections/VersesSection.jsx
- rora-frontend/src/main/sections/OverviewSection.jsx
- rora-frontend/src/main/sections/ProfileSection.jsx
- rora-frontend/src/main/contracts/contentPacket.js
- rora-frontend/src/main/contracts/rendererRegistry.js
- rora-frontend/src/main/contracts/statePanelRegistry.js
- rora-frontend/src/VerseNav.jsx
- rora-frontend/src/verse.css
- rora-frontend/src/verse-channel-hub.css
- rora-frontend/src/verse-channel-hub-account.css
- rora-frontend/src/index.css
- rora-frontend/src/App.css

Backend:
- backend-logic/server.js
- backend-logic/routes.js
- backend-logic/mainController.js
- backend-logic/verseController.js
- backend-logic/shareController.js
- backend-logic/sessionUser.js
- backend-logic/mainSettingsSchema.js
- backend-logic/profileVisibility.js
- backend-logic/realtimeTokenService.js
- backend-logic/callService.js
- backend-logic/gifProxyService.js
- backend-logic/roraArch/contracts/contentPacket.js

Tests:
- rora-frontend/playwright.config.ts
- rora-frontend/tests/visual/tablet-layout.spec.ts
- rora-frontend/tests/visual/main-shell.spec.ts
- rora-frontend/tests/visual/messages-section.spec.ts
- rora-frontend/tests/visual/profile-section.spec.ts
- rora-frontend/tests/visual/verses-section.spec.ts
- rora-frontend/tests/visual/channel-hub.spec.ts

MOBILE DESIGN REQUIREMENTS TO SUPPORT:
The mobile UI needs these flows to work using current backend contracts where possible:

Main Shell:
- login
- session refresh
- legal consent gate
- session timeout
- logout
- topbar search by active section
- inbox overlay
- composer overlay
- bottom dock route navigation
- profile navigation
- Verse entry routing

Feed:
- joined verse feed
- media/content cards
- comments
- likes
- saves
- shares
- global composer
- friends drawer/sheet behavior
- post focus/detail behavior

Messages:
- contacts
- thread list
- active thread
- group threads
- send message
- replies
- attachments
- GIF picker
- unread markers
- shared post/board cards
- Look Into verse bridge
- join verse modal
- optional Supabase realtime
- polling fallback
- LiveKit voice call overlay

Verse Hub:
- joined verses
- recommended verses
- discover/browse
- owned self-verses
- create/creator flow
- metadata
- favorite/default/pin/leave
- open owned self-verses
- enter verse runtime

Overview:
- overview poll
- cockpit data
- active panel data
- unread count
- badge summaries
- pin/default/deactivate

Profile:
- own profile
- other user profile
- public profile route
- private/redacted profile
- friend request/action state
- friends drawer
- edit profile
- share profile/content
- activity/content streams
- comments/likes/delete actions
- OAuth connector callback return behavior

Settings:
- account settings
- legal settings
- privacy
- notifications
- social
- platform
- verses
- intelligence

Share / Deep Links:
- /s/:type/:id/:slug?
- public share preview
- bot OG HTML
- human SPA redirect
- JSON resolve
- return-to-content after login/register where supported

Verse Runtime:
- /verse/:verseName/*
- resolve verseName
- enter verse by verseId
- rooms
- recipe state
- verse settings
- direct URL behavior
- Main-to-Verse navigation

Channel Hub:
- rooms
- channels
- messages
- reads/unread
- member/account surfaces
- room/channel drawer
- composer
- active channel preservation
- owner/member actions if current UI exposes them

CRITICAL NON-NEGOTIABLES:
- Preserve cookie-session auth.
- Preserve CSRF behavior.
- Preserve legal consent behavior.
- Preserve Auth.jsx and axios.jsx assumptions.
- Preserve MainContext as Main global UI state owner.
- Preserve VerseNav as Verse runtime state/router owner.
- Preserve ContentPacket and renderer registry contracts.
- Preserve profile privacy/redaction/block/moderation states.
- Treat realtime as optional.
- Preserve polling fallback.
- Do not infer database truth from deleted/old migration files alone.
- Do not create mobile-only payload contracts unless absolutely necessary.
- Do not break tablet behavior.

AUDIT TASKS:

1. Route Coverage Matrix

Create a matrix covering:

- Auth/session/legal
- Main shell search/inbox/composer
- Feed/content/comments/likes/saves/shares
- Messages/threads/send/replies/attachments/GIFs/Look Into/unread
- Calls/LiveKit
- Verse Hub joined/discover/owned/create/favorite/default/pin/leave
- Overview poll/panel/unread/badges/pin/default/deactivate
- Profile own/public/private/friends/edit/share/activity
- Settings/privacy/legal/notifications/social/platform/verses/intelligence
- Share/deep links
- Verse runtime resolve/enter/rooms/recipe state/settings
- Channel Hub rooms/channels/messages/reads/account/member actions

For each row include:
- frontend file/call site
- backend route/controller
- request shape
- response shape
- auth/session requirement
- CSRF requirement for unsafe methods
- mobile-supported? yes/no/partial
- missing fields/actions if any
- risk level: LOW / MEDIUM / HIGH
- recommended action: no change / frontend-only / backend patch required

2. Backend Gap Analysis

Only mark something as backend-required if:
- no current route exists
- current route cannot return required data
- current route cannot perform a required action
- current route has desktop/tablet assumptions that break phone flows
- existing contract lacks state needed for safe mobile behavior

Do NOT mark backend-required just because:
- frontend layout is awkward
- CSS is missing
- a drawer/sheet does not exist
- component state needs rearrangement
- keyboard/safe-area behavior is missing
- Codex needs a better UI primitive

Those are frontend issues.

3. Security / Privacy / Moderation Verification

Verify mobile implementation can preserve:
- authenticated session checks
- CSRF for unsafe methods
- legal consent gate
- profile visibility: public/friends/private
- redacted profile shape
- friend-gated behavior
- block states if present
- moderation/audit checks if present
- owner/member permissions for Verse/Channel Hub flows

If any current endpoint bypasses or weakens these when used from mobile, flag it as P0.

4. Phase 1 Frontend Readiness Audit

Codex Phase 1 will implement:
- MobileShellFrame
- MobileTopbar
- MobileBottomDock
- MobileOverlayStack
- MobileBottomSheet
- MobileDrawer
- MobileActionSheet
- MobileStackNav
- MobileSearchSheet
- MobileComposerSheet
- keyboard-safe hook using visualViewport
- safe-area CSS variables
- scoped phone CSS under <600px

Your job:
Confirm Phase 1 can proceed without backend changes.

Inspect and summarize:
- where MainShell currently owns top chrome, bottom dock, inbox, composer, search, background, and routing
- where MainContext owns active section and overlay state
- which existing state should be reused by Codex
- which state must not be duplicated
- which APIs Phase 1 shell touches, if any
- whether Phase 1 requires any backend changes

Expected answer should probably be:
“Phase 1 is frontend-only unless audit finds a real route/state blocker.”

5. Existing Test Surface Audit

Inspect current Playwright tests and report:
- existing desktop/tablet coverage
- existing Channel Hub mobile coverage
- missing Main phone coverage
- recommended tests Codex should add in Phase 1

Codex Phase 1 should likely add or prepare tests for:
- 360x740
- 390x844
- 430x932
- MainShell phone viewport
- bottom dock safe-area
- topbar no-overlap
- overlay stack open/close
- search sheet open/close
- composer sheet open/close
- no horizontal overflow

6. Optional Minimal Backend Patches

If and only if a true backend blocker is found:

Before editing:
- explain why frontend cannot solve it
- identify exact route/controller/service
- identify exact request/response shape
- identify auth/security behavior
- identify tests needed
- keep patch as small as possible

Allowed backend patch categories:
- missing mobile-needed summary field
- missing unread/count endpoint needed for existing UI
- missing route response field already stored in DB
- missing permission check that mobile would expose
- broken share/deep-link return route
- broken existing route used by mobile

Disallowed:
- large backend refactors
- new mobile auth system
- new notification/push system
- broad schema redesign
- unrelated recipe fixes
- rewriting feed/messages architecture
- changing existing frontend contracts unnecessarily

DELIVERABLES:

Create a report:

docs/reports/mobile_backend_contract_audit_YYYY-MM-DD.md

The report must include:

1. Executive Verdict
- FRONTEND-ONLY / FRONTEND-FIRST WITH MINOR BACKEND PATCHES / BACKEND BLOCKED
- One paragraph explaining whether Codex can begin Phase 1.

2. Route Coverage Matrix
Use a markdown table.

Columns:
- Area
- Mobile Flow
- Frontend Call Site
- Backend Route
- Request/Response Contract
- Auth/CSRF
- Status
- Risk
- Action

3. Backend Gaps
For each gap:
- gap title
- affected mobile flow
- why existing route is insufficient
- required backend change
- request shape
- response shape
- auth/security requirements
- migration needed? yes/no
- test needed
- priority: P0/P1/P2

If no backend gaps exist, explicitly say:
“No new backend endpoints are required for Phase 1. Current backend contracts are sufficient for mobile shell primitives.”

4. Security / Privacy Notes
Explain whether mobile can preserve:
- Auth.jsx
- axios.jsx
- CSRF
- legal consent
- privacy/redaction
- profile visibility
- moderation/permissions
- session timeout

5. Phase 1 Codex Readiness Packet

This is the most important output.

Include:

A. Codex Phase 1 Verdict
- Can Codex begin mobile shell primitives? yes/no
- Backend dependency? yes/no
- Any blockers?

B. State Ownership Map
- MainShell owns:
- MainContext owns:
- Auth owns:
- VerseNav owns:
- Codex must not duplicate:

C. Files Codex should inspect first for Phase 1
- exact file list

D. APIs touched by Phase 1
- likely none or minimal
- list exact APIs if topbar/search/inbox/composer currently calls anything

E. Constraints for Codex
- preserve tablet query
- phone breakpoint below 600px
- no global CSS leakage
- use existing tokens where possible
- keep Main/Verse separation
- preserve CSRF/auth/legal behavior

F. Recommended Phase 1 test list
- phone viewport tests
- shell overflow tests
- overlay open/close tests
- dock safe-area tests

6. Patch Summary
If you changed code:
- files changed
- reason
- tests run
- remaining risks

If no code changed:
- explicitly say no code changes were made.

7. Final Recommendation
Tell whether the next agent should proceed to:
- Codex Phase 1: Mobile Shell Primitives
or
- Claude Code Backend Patch Round
or
- Design Clarification

VALIDATION COMMANDS:
Inspect package.json and repo scripts before running commands.

Run whatever is appropriate and available, such as:
- frontend lint/check if available
- backend tests if available
- relevant Playwright tests if feasible
- route/controller syntax checks
- targeted test files if existing

Do not invent commands. Use repo scripts.

OUTPUT STYLE:
Be direct.
Be precise.
Do not hand-wave.
Do not say “probably okay” without evidence.
If something is not verified, mark it as NOT VERIFIED.
If something is frontend-only, say so clearly.
If backend is needed, justify it brutally.

EXPECTED FINAL RESULT:
A clean backend/system contract report that lets Codex start Phase 1 with confidence.

Most likely outcome:
- No new backend systems required for Phase 1.
- Mobile implementation is frontend-first.
- Backend remains on standby for specific gaps found during later phases, especially Messages, Profile, Share/deep-links, and Channel Hub.