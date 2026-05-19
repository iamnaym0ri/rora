---
source: repo-derived
type: system
status: partial
related:
  - [[Auth And Sessions]]
  - [[Profiles And Subaccounts]]
  - [[Feed And Content]]
  - [[DMs And Messaging]]
  - [[Settings And Notifications]]
  - [[Verse Hub And Discovery]]
  - [[Recommendations]]
  - [[Main V2 Architecture]]
---

# Main V2 Architecture

## Definition

Main V2 is the user-facing Rora app surface: auth, profiles, feed, DMs, settings, Verse Hub/discovery, recommendations, and runtime fallback. Backend ownership lives in `roraArch`; frontend ownership lives under `rora-frontend/src/main` plus auth/profile/feed/message surfaces.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/README.md` — Names Main V2 and its backend services.
- `backend-logic/roraArch/mainController.js` — Route definitions for `/rora/main`.
- `rora-frontend/src/main/MainShell.jsx` — Main app shell.
- `rora-frontend/src/main/MainContent.jsx` — Main app content router.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- [[Auth And Sessions]]
- [[Profiles And Subaccounts]]
- [[Feed And Content]]
- [[DMs And Messaging]]
- [[Settings And Notifications]]
- [[Verse Hub And Discovery]]
- [[Recommendations]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/roraArch/README.md`
- `backend-logic/roraArch/mainController.js`
- `rora-frontend/src/main/MainShell.jsx`
- `rora-frontend/src/main/MainContent.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
