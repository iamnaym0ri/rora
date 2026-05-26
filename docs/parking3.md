RORA MOBILE UI — CURRENT CONTEXT PACKET FOR CODEX
Date context: after completed 7-phase mobile rollout, Codex stability pass, and Claude Code logic-parity pass.

ROLE:
You are Codex helping with targeted Rora mobile UI tweaks after the mobile implementation has already reached a green state.

This context packet is only to bring you up to speed. Do not make changes until the user gives a specific tweak request.

============================================================
PROJECT CONTEXT
============================================================

Rora is a React/Vite social platform built around “Verses.”

There are two major app surfaces:

1. Main App:
- /main/feed
- /main/messages
- /main/verses
- /main/overview
- /profile
- /profile/:username
- /settings
- /s/:type/:id/:slug?
- /login
- /register

2. Verse Runtime:
- /verse/:verseName/*

Main and Verse Runtime must stay separate.

Main mobile root:
- `.main-shell-root.is-phone`
- `data-main-phone="true"`

Verse Runtime mobile root:
- `.rora-verse-runtime.is-phone`
- `data-verse-phone="true"`

Do NOT merge Main and Verse Runtime.
Do NOT render the Main mobile dock inside Verse Runtime.
Do NOT move Verse runtime state into MainContext.
Do NOT use `.main-shell-root.is-phone` for Verse Runtime-only chrome.

============================================================
CURRENT MOBILE MILESTONE STATUS
============================================================

The Rora mobile rollout is now considered:

Rora Mobile UI v1 — Implementation + Stability + Logic Parity Complete

This includes:

Phase 1:
- mobile shell primitives
- mobile topbar/dock
- `useMobileViewport`
- `useKeyboardInset`
- `useBodyScrollLock`
- `MobileBottomSheet`
- `MobileDrawer`
- `MobileActionSheet`

Phase 2:
- `/main/feed` mobile

Phase 3:
- `/main/messages` mobile

Phase 4:
- `/main/verses` mobile

Phase 5:
- `/profile`
- `/profile/:username`
- `/settings`
- `/s/:type/:id/:slug?`

Phase 6:
- `/main/overview` mobile cockpit

Phase 7:
- `/verse/:verseName/*`
- Channel Hub mobile hardening
- Main vs Verse separation preserved

After those phases, Codex completed a mobile stability/native-feel refinement pass.

After that, Claude Code completed a mobile logic-parity + internal bug-bounty pass.

Final mobile parity verdict from Claude Code:
- GREEN
- P0 open: 0
- P1 open: 0
- Missing/blocking mobile operations: 0
- Remaining issues are P3 follow-ups only

============================================================
CODEX STABILITY PASS SUMMARY
============================================================

Codex completed a targeted mobile stability/native-feel pass.

Scope:
- frontend-only
- no backend changes
- no API changes
- no Supabase changes
- no recipe changes
- no payload changes
- no block/region/runtime contract changes
- no MainContext changes
- no VerseNav ownership changes
- no desktop/tablet behavior intentionally changed

Codex fixed:
- mobile focus zoom guard with 16px phone input/control font sizing
- no-zoom coverage for Main, Settings, login/register, Verse Runtime, Channel Hub inputs
- Main mobile search moved from bottom sheet to top sheet
- Main topbar reduced from 58px to 48px
- mobile Rora wordmark restored to Pacifico
- compact Main mobile Settings button added near Search/Inbox controls
- phone profile shell backgrounds forced to `cover`
- phone profile posts now open into existing focused-post expansion flow inline
- profile overlay body scroll locking expanded
- mobile sheets/profile edit/share overlays/Channel Hub sheets gained internal scroll behavior
- `/main/feed` phone layout adjusted so packet list owns vertical space
- `/main/overview` compact horizontal slot rail added near top

Codex tests:
- added `mobile-stability-refinement.spec.ts`
- full mobile suite passed: 84 passed

Known Codex limitation:
- real-device iPhone Safari / Android Chrome keyboard testing still deferred
- Playwright/injected keyboard coverage passed, but real hardware QA remains important

============================================================
CLAUDE CODE LOGIC PARITY PASS SUMMARY
============================================================

Claude Code ran a mobile logic-parity + internal bug-bounty audit after Codex.

Scope:
- frontend-only
- no backend/API/Supabase/recipe/payload/block/region/runtime contract/MainContext changes

Claude found one real cluster of parity gaps:
all were in Verse Runtime / Channel Hub phone mode.

Root cause:
On phone (`<=640px`), Channel Hub collapses into a single conversation column and CSS-hides:
- member rail
- identity-strip command controls
- owner settings/design controls

Missing operations fixed:
1. Member roster view — P1
2. Owner Verse settings — P1
3. Command Center — P2
4. Owner Design/customize — P2

Fix pattern:
- Added a phone-only “MORE” section to the existing Channel Hub drawer.
- Used existing intents only:
  - `OPEN_MEMBER_LIST`
  - `OPEN_COMMAND_PANEL`
  - `OPEN_DESIGN_CUSTOMIZE_SHEET`
  - `OPEN_VERSE_SETTINGS`
- No new intents.
- No backend.
- No payload changes.
- No recipe changes.
- No fake UI.

Files changed by Claude parity pass:
- `src/blocks/features/verseDrawerBlock.jsx`
- `src/verse-channel-hub.css`

Tests added:
- `tests/visual/mobile-logic-parity-verse-runtime.spec.ts`
- `tests/visual/mobile-logic-parity-main.spec.ts`

Claude test results:
- New parity specs: 13 passed
- Affected runtime regression set: 25 passed
- Desktop/tablet Channel Hub regression: 53 passed, 4 pre-existing skips
- `eslint src/blocks/features/verseDrawerBlock.jsx`: clean
- `git diff --check` on changed source: clean

Final Claude verdict:
- GREEN
- all core mobile operations tested now pass
- no P0/P1 remain open
- remaining items are P3 only

============================================================
CURRENT REMAINING FOLLOW-UPS
============================================================

These are follow-ups, not blockers:

1. Real-device keyboard QA:
- iPhone Safari
- Android Chrome
Playwright passed, but real devices should still be tested.

2. Add mocked mobile call-state test:
- Start call
- active call
- end call
The UI controls are present, but live call path was not E2E mobile-tested.

3. Breakpoint documentation:
- Main/runtime phone marker uses `<=599.98px`
- Channel Hub collapse utilities use `<=640px`
This is intentional/legacy-ish but should be documented or unified later.

4. Future recipe spot-check:
- Make sure phone drawer Design/Settings entries do not duplicate recipe-emitted owner actions in future recipes.

============================================================
HARD GUARDRAILS FOR ANY FUTURE MOBILE TWEAKS
============================================================

Expected backend changes: NONE.
Expected new API calls: NONE.
Expected recipe changes: NONE.
Expected payload changes: NONE.

Do NOT alter:
- Channel Hub recipe logic
- self-verse recipe logic
- compiled payload shape
- block registry contracts
- region contracts
- Verse runtime contracts
- room/channel behavior
- room/channel IDs
- recipe design/theme token semantics
- backend routes
- backend services
- API request/response shapes
- Supabase schema
- MainContext ownership
- VerseNav ownership
- Auth/axios/CSRF/legal/session behavior
- desktop UI
- tablet UI
- MAIN_TABLET_MEDIA_QUERY
- index.css
- App.css

Do NOT:
- redesign the whole mobile UI
- change the original Claude Design mobile blueprint
- flatten Overview into a generic dashboard
- remove cockpit feeling
- remove Channel Hub recipe identity
- hide real controls because they are hard to fit
- create fake mobile-only actions
- merge Main and Verse Runtime
- render Main dock inside Verse Runtime

============================================================
STYLE DIRECTION TO PRESERVE
============================================================

Keep:
- black/glassy Rora identity
- dense mobile control-panel feel
- pink/red accent direction where Main uses it
- runtime/theme-token-aware accents inside Verses
- translucent mobile topbar
- translucent mobile dock
- top-positioned search overlay
- Pacifico Rora wordmark
- compact 48px-ish topbar direction
- Feed single-column stream
- Messages stack
- Verse Hub segmented model
- Profile identity header + tabs
- Settings control deck
- Overview cockpit + compact slot rail
- Channel Hub full-screen chat
- Channel Hub drawer MORE section for Members / Command / Design / Settings

Allowed future tweak types:
- spacing refinements
- typography refinements
- touch target tuning
- transition/easing cleanup
- scroll behavior fixes
- overlay height/overflow fixes
- z-index fixes
- keyboard stability fixes
- safe-area fixes
- visual polish that preserves the design
- small UX improvements based on manual testing

Not allowed:
- new design language
- new architecture
- new backend
- new APIs
- new recipe logic
- broad redesign
- desktop/tablet changes
- blueprint sidetracking

============================================================
IMPORTANT MOBILE FIXES THAT MUST NOT BE UNDONE
============================================================

Do not regress:

1. No app auto-zoom:
- all phone inputs/textareas/selects/editable controls should remain 16px+
- applies to login/register/search/messages/profile/settings/Channel Hub

2. Search:
- mobile search opens at top, not bottom
- search input does not zoom app

3. Topbar:
- mobile topbar remains compact
- Settings button remains available from Main mobile topbar
- Pacifico wordmark remains visible

4. Feed:
- `/main/feed` fills the Y axis
- packet list owns vertical scroll

5. Profile:
- background/banner covers intended area
- posts expand downward inline using real focused-post flow

6. Overlays:
- tall overlays scroll internally
- close/header/footer actions remain reachable
- body behind overlay should not scroll

7. Overview:
- compact horizontal slot/subaccount rail remains near top
- slot tap opens real panel drill-in

8. Verse Runtime:
- Main dock does not appear inside Verse Runtime
- `.rora-verse-runtime.is-phone` remains separate from Main root

9. Channel Hub:
- drawer MORE section remains available on phone
- Members fires `OPEN_MEMBER_LIST`
- Command Center fires `OPEN_COMMAND_PANEL`
- Design fires `OPEN_DESIGN_CUSTOMIZE_SHEET`
- Verse settings fires `OPEN_VERSE_SETTINGS`
- Owner-only entries remain owner-gated
- member users do not see owner-only actions

============================================================
KEY FILES TO INSPECT FOR FUTURE MOBILE TWEAKS
============================================================

Main mobile shell:
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/main.css`
- `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx`
- `rora-frontend/src/main/mobile/useMobileViewport.js`
- `rora-frontend/src/main/mobile/useKeyboardInset.js`
- `rora-frontend/src/main/mobile/useBodyScrollLock.js`

Main sections:
- `rora-frontend/src/main/sections/FeedSection.jsx`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/main/sections/ProfileSection.jsx`
- `rora-frontend/src/main/sections/OverviewSection.jsx`

Settings/share/auth:
- `rora-frontend/src/main/settings/SettingsPage.jsx`
- `rora-frontend/src/main/settings/components/SettingsLayout.jsx`
- `rora-frontend/src/pages/ShareLandingPage.jsx`
- `rora-frontend/src/Login.jsx`
- register route/components if separate

Verse Runtime:
- `rora-frontend/src/verseNav.jsx`
- `rora-frontend/src/Verse.jsx`
- `rora-frontend/src/verse.css`
- `rora-frontend/src/verse-channel-hub.css`
- `rora-frontend/src/verse-channel-hub-account.css`
- `rora-frontend/src/blocks/features/verseDrawerBlock.jsx`

Tests:
- `tests/visual/mobile-shell-phase1.spec.ts`
- `tests/visual/mobile-feed-phase2.spec.ts`
- `tests/visual/mobile-messages-phase3.spec.ts`
- `tests/visual/mobile-verses-phase4.spec.ts`
- `tests/visual/mobile-profile-phase5.spec.ts`
- `tests/visual/mobile-settings-phase5.spec.ts`
- `tests/visual/mobile-share-phase5.spec.ts`
- `tests/visual/mobile-overview-phase6.spec.ts`
- `tests/visual/mobile-verse-runtime-phase7.spec.ts`
- `tests/visual/mobile-channel-hub-phase7.spec.ts`
- `tests/visual/mobile-final-qa-phase7.spec.ts`
- `tests/visual/mobile-stability-refinement.spec.ts`
- `tests/visual/mobile-logic-parity-verse-runtime.spec.ts`
- `tests/visual/mobile-logic-parity-main.spec.ts`

============================================================
RECOMMENDED TESTS AFTER FUTURE TWEAKS
============================================================

For small Main-only mobile tweaks:
- relevant route spec
- `mobile-stability-refinement.spec.ts`
- `mobile-logic-parity-main.spec.ts`
- `git diff --check`
- targeted eslint

For Verse Runtime / Channel Hub tweaks:
- `mobile-verse-runtime-phase7.spec.ts`
- `mobile-channel-hub-phase7.spec.ts`
- `mobile-final-qa-phase7.spec.ts`
- `mobile-logic-parity-verse-runtime.spec.ts`
- `channel-hub.spec.ts` if desktop/tablet risk exists
- `git diff --check`
- targeted eslint

For broad mobile tweaks:
Run full mobile suite:
- all Phase 1–7 mobile specs
- `mobile-stability-refinement.spec.ts`
- `mobile-logic-parity-main.spec.ts`
- `mobile-logic-parity-verse-runtime.spec.ts`

Do not update desktop/tablet snapshots unless explicitly instructed.
If desktop/tablet snapshots fail due known baseline drift, document it instead of refreshing snapshots.

============================================================
CURRENT STATUS FOR CODEX
============================================================

Mobile is green after implementation, stability, and parity passes.

Your job in future tweak requests is to make targeted UI/UX improvements only.

Do not reopen architecture.
Do not rewrite recipes.
Do not change contracts.
Do not undo the stability/parity fixes.
Do not let one visual tweak become a mobile rewrite.

Wait for the user’s specific tweak request before changing code.