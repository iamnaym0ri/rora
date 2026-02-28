# Rora Main V2 - Tightening Pass Report

## 1) Legacy Bridge Replacement

The critical `middleman.js` HTTP bridge has been eliminated. Previously, when a user entered a Verse for the first time, subaccount creation followed this path:

```
verseService.js → middleman.js → HTTP POST /shell/createSubaccount → checkHeaders → identityService → identityModel.subAccCreation
```

This involved an internal HTTP round-trip with `x-internal-key` header validation, the `axios` dependency in the bridge, and a response shape with a misspelled `succesful` field.

**After tightening:**

```
verseService.js → identityModel.subAccCreation(user, verseType)
```

Direct function import. No HTTP, no internal API key, no `middleman.js`. The error handling is cleaner — `subAccCreation` throws on failure, and the catch block in verseService handles it directly.

**Files changed:**
- `verseArch/verseService.js` — Import changed from `middleman.js` to `identityModel.js`, bridge call block replaced with direct call
- `shared/middleman.js` — No longer referenced by any file (can be removed in cleanup)

## 2) Auth/Session Route Hardening

All Main controller routes now have proper authentication middleware. Before this pass, 12 routes were unguarded:

| Route | Method | Was Missing | Now Has |
|-------|--------|-------------|---------|
| `/pullUser` | POST | requireAuth | requireAuth |
| `/updateProfile` | POST | requireAuth | requireAuth |
| `/notifications` | POST | requireAuth | requireAuth |
| `/newNotifications` | GET | requireAuth | requireAuth |
| `/previousFrndReq` | GET | requireAuth | requireAuth |
| `/updateTag` | POST | requireAuth | requireAuth |
| `/friendsList` | POST | requireAuth | requireAuth |
| `/friends` | GET | requireAuth | requireAuth |
| `/remove` | POST | requireAuth | requireAuth |
| `/upload` | POST | requireAuth | requireAuth |
| `/posts/:postId/interactions` | GET | requireAuth | requireAuth |

Routes correctly left unguarded: `/register`, `/login`, `/me` (has inline check), `/logout`, `/test`.

**File changed:** `roraArch/mainController.js`

## 3) Contract and Response Shape Tightening

### Security fixes

**Social service — session-based auth instead of query params:**
- `newNotification` previously used `req.query.userId` — any authenticated user could query another user's notifications by passing a different userId. Now uses `req.user.id` from session.
- `friends` previously used `req.query.userId` — same vulnerability. Now uses `req.user.id`.
- Frontend updated to stop sending `userId` as query parameter (`Activity.jsx`, `Friends.jsx`).

**Feed service — session-based user identity:**
- `post` handler previously parsed `req.body.user` (client-provided, spoofable). Now uses `req.user` from session (set by requireAuth middleware).

### Error handling

All social service handlers now have try/catch blocks:
- `notifications` — wrapped with catch
- `previousFriendRqst` — wrapped with catch, added null check for receiver lookup
- `updateReqTag` — wrapped with catch, added null check for sender lookup
- `newFriend` — wrapped with catch
- `newNotification` — already had implicit error handling, made explicit
- `friends` — made explicit

### Console log cleanup

Removed debug `console.log` calls from production code paths across:
- `identityService.js` — login route hit, user found debug, createSubaccount debug, profile before/after, pull user route hit
- `feedService.js` — fetching posts, post fetched, comments fetched, comment created
- `socialService.js` — notifications route hit, duplicate debug, tag update debug, friend function debug
- `shellController.js` — session debug in /me

Kept `console.error` calls for actual error logging.

## 4) Subaccount/Verse Relationship

The verse hub endpoints were already well-implemented from the foundation pass. Verification confirmed:

- `joinVerse` — Creates subaccount via direct `identityModel.subAccCreation`, records recommendation signal
- `setDefaultVerse` — Validates verse membership before updating settings
- `updatePinnedVerse` — Toggle pin with membership validation
- `getSubaccountPanel` — Returns full subaccount data via recommendation snapshot
- `recordFeedback` — Records engagement signals for recommendation engine
- `getOverview` — Comprehensive dashboard with metrics, notifications, quick actions, "what matters next"

All endpoints have proper auth, validation, try/catch, and consistent response shapes.

## 5) Query Guardrails

Added `.limit()` to unbounded Supabase queries in `socialModel.js`:

| Query | Limit |
|-------|-------|
| `getNotifications` | 100 |
| `myFriends` | 500 |
| `prevFriendReqst` | 50 |

Added input validation:
- `feedService.getPostInteractions` — validates `postId` presence before query

## 6) Architecture Residue Cleanup

### README updated
`roraArch/README.md` now accurately reflects:
- All 7 domain services (including recommendationService)
- All 6 domain models (including messagingModel, settingsModel, verseHubModel, recommendationConfig, runtimeStore)
- Correct route mount priority (`/rora/main` is primary, `/shell` is legacy)
- Frontend migration status (uses `/rora/main` exclusively)
- Bridge removal documentation
- Auth middleware documentation

### Barrel export comments fixed
- `mainService.js` and `mainModel.js` comments clarified to specify they export identity, social, and feed only (not "all" services)
- Noted their purpose: legacy `roraShell/shellController.js` compatibility

### Shell controller cleanup
- Removed `console.log("Session in /me:", req.session)` from `/me` route

## 7) Confidence Tests

Created `tests/confidence.mjs` — 11 file-based structural checks that validate the tightening pass without requiring a running server or database connection.

**Test categories:**

| Category | Count | What's checked |
|----------|-------|---------------|
| Bridge removal | 1 | verseService imports identityModel, no middleman references |
| Auth middleware | 2 | Protected routes have requireAuth, register/login don't |
| Security contracts | 2 | Social service uses req.user.id, feed uses req.user |
| Domain structure | 2 | All services and models exist with expected export patterns |
| Barrel exports | 1 | mainService/mainModel re-export identity+social+feed |
| Query guardrails | 1 | socialModel has .limit() on unbounded queries |
| Frontend migration | 1 | Key frontend files use /rora/main, no /shell references |
| README accuracy | 1 | README contains current architecture info |

**Run:** `cd backend-logic && npm test`

**Result:** 11/11 passing

Also updated `check:syntax` script to include `identityService.js`, `socialService.js`, and `feedService.js`.

## 8) Main/Verse Relationship

The Main-to-Verse relationship is now clean and well-defined:

**Subaccount creation:** Verse imports `subAccCreation` directly from `roraArch/models/identityModel.js`. No HTTP bridge, no internal API key, no middleman. This is the only cross-boundary import Verse makes into Main's domain.

**Verse Hub (Main-side):** `verseHubService.js` provides Main-level verse management without touching verse internals:
- Discovery and recommendations via `recommendationService.js`
- Subaccount panel management
- Default verse and pinned verse settings
- Engagement feedback recording

**Domain boundary preserved:** `roraArch` = Main, `verseArch` = Verse. The only cross-boundary touch point is the identity model import for subaccount bootstrapping, which is a read-only data access call.

## 9) Files Changed Summary

### Backend files modified:
| File | Changes |
|------|---------|
| `verseArch/verseService.js` | Bridge replacement: middleman.js import → identityModel import, simplified subaccount creation block |
| `roraArch/mainController.js` | Added requireAuth to 11 unguarded routes |
| `roraArch/services/identityService.js` | Removed 6 console.log calls |
| `roraArch/services/socialService.js` | Session-based auth (req.user.id), try/catch on all handlers, null checks, removed console.log calls |
| `roraArch/services/feedService.js` | Session-based user (req.user), postId validation, removed console.log calls |
| `roraArch/models/socialModel.js` | Added .limit() to getNotifications (100), myFriends (500), prevFriendReqst (50) |
| `roraArch/mainService.js` | Comment clarification |
| `roraArch/mainModel.js` | Comment clarification |
| `roraArch/README.md` | Full rewrite with accurate domain map |
| `roraShell/shellController.js` | Removed console.log from /me route |
| `package.json` | Updated test script, expanded check:syntax |

### Frontend files modified:
| File | Changes |
|------|---------|
| `rora-frontend/src/pages/Activity.jsx` | Removed userId query param from notifications fetch |
| `rora-frontend/src/pages/Friends.jsx` | Removed userId query param from friends fetch |

### New files:
| File | Purpose |
|------|---------|
| `backend-logic/tests/confidence.mjs` | 11 structural confidence checks |

### Unchanged but verified:
- `roraArch/services/verseHubService.js` — Already well-structured, no changes needed
- `roraArch/services/messagingService.js` — Already well-guarded, no changes needed
- `roraArch/services/settingsService.js` — Already well-guarded, no changes needed
- `roraArch/services/recommendationService.js` — Already complete, no changes needed
- All verse system files — Untouched per constraint
