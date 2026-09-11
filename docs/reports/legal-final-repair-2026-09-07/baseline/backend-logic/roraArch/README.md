# roraArch — Main Domain Backend

Backend boundary for **Rora Main V2**. Houses all Main platform logic separated into domain services.

## Domain Map

```
roraArch/
  mainController.js      Express router — domain-grouped route definitions
  mainService.js         Barrel re-export (legacy shell compatibility)
  mainModel.js           Barrel re-export (legacy shell compatibility)
  index.js               Package export

  services/
    identityService.js   Auth, registration, login, profile, subaccount creation
    socialService.js     Friends graph, friend requests, notifications
    feedService.js       Posts, interactions (comments/replies), likes, friends-first ranking
    messagingService.js  Thread management, DMs, contacts, read receipts
    settingsService.js   Account preferences CRUD with deep merge
    verseHubService.js   Verse discovery, recommendations, subaccount panel, quick switch
    recommendationService.js  V1 recommendation engine (interest vectors, friend presence, engagement)

  models/
    identityModel.js     User/profile/subaccount data access
    socialModel.js       Notifications, friends data access
    feedModel.js         Posts/interactions data access (via sharedModels)
    messagingModel.js    Thread/message/participant data access (DB-first, file fallback)
    settingsModel.js     User settings CRUD (DB-first, file fallback)
    verseHubModel.js     Verse subaccounts, friend IDs, user batch lookup
    recommendationConfig.js  Verse registry and recommendation weights
    runtimeStore.js      JSON file store for runtime fallback
```

## Route Mounts

- `/rora/main` — Main V2 controller via `roraArch/mainController.js` (primary)
- `/shell` — Legacy compatibility via `roraShell/shellController.js`

Frontend calls `/rora/main` exclusively. The `/shell` mount remains for backward compatibility.

## Auth

All routes except `/register`, `/login`, `/me`, `/logout`, and `/test` require `requireAuth` middleware (session-based). The `/createSubaccount` route uses `checkHeaders` for internal API key validation.

## Relationship to roraShell

`roraShell/` is the legacy adapter layer. Its controller imports from `roraArch/mainService.js` (barrel export of identity, social, feed services). New domain work goes directly into `roraArch/services/`.

## Relationship to verseArch

Verse subaccount creation is handled via direct import of `identityModel.subAccCreation` — no HTTP bridge. The verse hub services in roraArch provide Main-side verse discovery and management without touching verse internals.
