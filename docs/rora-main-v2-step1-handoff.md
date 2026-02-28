# Rora Main V2 - Step 1 Cleanup + Stage Setting Handoff

## 1) What Was Cleaned Up
- Fixed known reliability defects in Main frontend:
  - hook-order violation in `Verses.jsx`
  - callback misuse in `Comments.jsx` and `Reply.jsx`
  - invalid state destructuring in `App.jsx`
  - search/share/friend-request flow cleanup in `App.jsx`
- Removed duplicate like-route registration in `backend-logic/verseArch/verseController.js`.
- Resolved frontend lint baseline errors/warnings across touched files and restored green lint/build status.
- Removed unused legacy `backend-logic/infinityArch` placeholder files.
- Untracked runtime upload binaries from git index and added upload ignore policy.

## 2) What Was Structurally Improved
- App-level Main seams extracted:
  - `src/main/getMainPayload.jsx`
  - `src/main/mainConfig.js`
  - `src/main/components/MainNavigationDock.jsx`
  - `src/main/components/MainSearchResultOverlay.jsx`
  - `src/main/components/FriendRequestModal.jsx`
- Added reusable Main staging surface for placeholder pages:
  - `src/main/components/MainSectionScaffold.jsx`
  - `src/main/mainStage.css`
- Upgraded placeholder pages (`Messages`, `Overview`, `Settings`) into explicit migration-stage surfaces instead of bare static text.
- Added scoped Main styles:
  - `src/main/mainShell.css`
  - `src/main/mainSettings.css`
- Removed dead settings CSS selectors from global `index.css` to reduce style sprawl.

## 3) What Was Moved/Reorganized Toward `roraArch`
- Introduced `backend-logic/roraArch` boundary:
  - `mainController.js`
  - `mainService.js`
  - `mainModel.js`
  - `index.js`
  - `README.md`
- `backend-logic/routes.js` now mounts Main via `roraArch` and keeps legacy compatibility:
  - `/shell` -> `roraArch` controller (legacy path preserved)
  - `/rora/main` -> same controller as stage-setting path
- `roraShell/shellController.js` now imports service via `../roraArch/mainService.js`.
- `roraShell/shellService.js` now imports model via `../roraArch/mainModel.js`.

## 4) What Was Intentionally Left Alone
- Auth/session behavior (including `Auth.jsx` and middleware expectations) was preserved.
- Existing `/shell` client traffic contracts were not broken or renamed.
- Verse backend domain (`verseArch`) remained separate; no Main logic was moved into Verse.
- Heavy architecture rewrites (state machine redesign, full module graph split, data-layer convergence) were deferred by design.

## 5) What Still Blocks/Complicates Main V2 Foundation Work
- `App.jsx` still carries significant orchestration complexity, even after seam extraction.
- Legacy `/shell` contract surface is broad and tightly coupled to UI flows.
- Main page data contracts are still mostly implicit (few typed/shared DTO boundaries).
- Frontend bundle remains large (build warning on chunk size), indicating future split/load optimization work.

## 6) What Claude Should Build On Immediately
- Expand the new `src/main/*` seams into feature modules (`main/messages`, `main/overview`, `main/profile`, etc.).
- Replace switch-driven orchestration with route/domain-driven composition from `getMainPayload`.
- Formalize service contracts behind `roraArch/mainService.js` and begin incremental extraction out of `roraShell`.
- Keep `/shell` as compatibility adapter while introducing cleaner `roraArch` endpoints and internal interfaces.

## 7) Risky Areas / Migration Traps
- Friend-request and profile navigation logic in `App.jsx` has many branching paths and API dependencies.
- `roraShell` service currently mixes profile, social graph, upload, and post interaction concerns.
- Session/credentials assumptions are spread across frontend axios/auth and backend middleware; avoid piecemeal rewrites.
- Upload/media paths can regress if runtime/local storage handling is changed without preserving Supabase upload flow.

## 8) Where `/app` or `/shell` Behavior Is Still Too Coupled
- `/app` render state is tightly coupled to `/shell` payload expectations (friends, posts, notifications, interactions).
- Search and user/profile interactions in Main still call `/shell` directly from UI handlers.
- `/shell` endpoints combine Main concerns that should become modular domains (identity, social, feed, interactions).

## 9) First Priorities For Foundation Pass
1. Define Main domain modules and contracts (frontend + `roraArch` service boundaries).
2. Split App orchestration into route-level and feature-level containers with isolated state domains.
3. Decompose `roraShell/shellService.js` by domain into `roraArch` services with compatibility adapters.
4. Introduce lightweight integration checks for critical `/app` flows (auth session, feed load, friend request lifecycle).
