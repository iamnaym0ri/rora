# Rora Main V2 - Current State Intelligence Report

Date: February 27, 2026  
Scope: Whole-repo truth snapshot after Step 3 assembly work

## 1) Verification Run (Fresh)

Commands executed:
- `npm --prefix backend-logic run -s check:syntax`
- `npm --prefix rora-frontend run -s lint`
- `npm --prefix rora-frontend run -s build`

Results:
- Backend syntax: pass
- Frontend lint: pass with 1 warning (`react-refresh/only-export-components` in `src/main/MainContext.jsx`)
- Frontend build: pass
- Note: no automated integration/unit test suite is currently wired for either backend or frontend.

## 2) Architecture Truth (As-Is)

### Backend domain boundaries
- `roraArch` is active as Main backend domain boundary.
- `verseArch` remains isolated as Verse backend boundary.
- Route mounts:
  - `/rora/main` -> `roraArch/mainController.js`
  - `/shell` -> legacy compatibility controller
  - `/verses` -> `verseArch`

### Main backend capability status
- Implemented and active in `roraArch`:
  - Verse hub + recommendations + overview aggregation
  - Messaging domain (threads, thread retrieval, send, contacts, read marks)
  - Settings persistence domain
  - Feed service (now with friends-first ranking logic)
- Data-fallback behavior:
  - Messaging and settings use DB-first logic with runtime JSON fallback under `backend-logic/.runtime/` when table access fails.

### Legacy adapter truth
- `/shell` remains heavily used by frontend and still powers auth and most social/feed/profile flows.
- `roraArch/mainService.js` barrel currently re-exports only identity/social/feed services (not messaging/settings/verseHub), which is fine for current `/shell` surface but not parity with all `/rora/main` domains.

## 3) Frontend Contract Migration Truth

Measured route usage in `rora-frontend/src`:
- `/shell/` references: 32
- `/rora/main` references: 16

Domains already consuming `/rora/main`:
- Verse Hub (`Verses.jsx`)
- Recommendations/search-backed verse discovery
- Overview dashboard (`Overview.jsx`)
- Messaging (`Messages.jsx`)
- Settings persistence (`Settings.jsx`)
- Top search uses `/rora/main` for user lookup, messages contacts, and verse search

Domains still mostly `/shell`-coupled:
- Auth/session (`Auth.jsx`, login/me/logout)
- Feed, comments, replies, likes
- Friends/activity actions
- Profile/edit/register/home form flows

## 4) Domain-by-Domain Reality Check

- Overview/Dashboard: real aggregated backend data and actionable quick actions; still V1 depth.
- Verse Hub: real joined/recommended/directory/search/join behavior; no longer static-only.
- Recommendations/Intelligence: real explainable rules-based V1 ranking; no feedback-learning loop yet.
- Messaging: real thread + conversation + send + read flow; no real-time sync/pagination depth yet.
- Settings: real section persistence with PATCH/POST fallback; account identity write-through is still limited.
- Feed: operational, plus friends-first ranking in backend service; still delivered through legacy contract path.
- Friends/Social: operational legacy behavior; architecture modernization incomplete.
- Subaccounts/Quick switch: verse join + quick enter available; broader subaccount management suite still partial.
- VC: structural placeholder remains.

## 5) Known Risks / Constraints

1. Contract split persists:
- Main is partially migrated; significant UI surface still depends on legacy `/shell`.

2. Test depth gap:
- Current quality floor is syntax + lint + build, not behavioral tests.

3. Data fallback semantics:
- Messaging/settings can fall back to local runtime store if DB relation access is missing; production behavior depends on table availability and permissions.

4. Bundle size:
- Frontend build still emits large chunk warning (>500kB), indicating deferred code-splitting work.

5. Repo state complexity:
- Working tree includes broad pre-existing changes and staged deletions from earlier phases; coordination/merge risk remains high without controlled batching.

## 6) Practical Next Steps (Priority Order)

1. Finish `/shell` -> `/rora/main` migration for remaining high-traffic domains
- Target files first: auth/session bridge plan, feed/comments/replies, friends/activity, profile/edit/search edges.

2. Add behavioral confidence floor
- Minimal API smoke tests for:
  - `/rora/main/overview`
  - `/rora/main/verses/hub` + `/verses/join`
  - messaging send/read/thread retrieval
  - settings read/update roundtrip

3. Stabilize data contracts
- Lock request/response schemas for Main endpoints to prevent drift between frontend and backend.

4. Deepen messaging and subaccount control panel behavior
- Thread pagination, create-group ergonomics, quick-switch/subaccount management metadata.

5. Add recommendation feedback loop (V1.5)
- Capture click/join/dismiss signals to tune ranking weights without introducing heavy ML.

6. Reduce legacy drag and bundle pressure
- Remove dead scaffolds after migration parity checks.
- Begin lazy-loading/code-splitting around heavy routes/components.

## 7) Outside-Intelligence Handoff Summary

Main is now in a real assembly state, not a pure scaffold: recommendation-backed Verse Hub, functioning messaging domain, persisted settings, and meaningful overview are live on `/rora/main`.  
However, the codebase is still hybrid. Large portions of frontend behavior remain bound to `/shell`, tests are shallow, and VC/intelligence depth is still early-stage.  
The highest-leverage continuation is contract migration + smoke tests + targeted domain depth, not another architecture rewrite.
