---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Main V2 Architecture]]
---

# Profiles And Subaccounts

## Definition

Rora separates user accounts, profiles, and Verse subaccounts. Self-verse membership and predefined Verse identity both depend on subaccount loading.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/models/identityModel.js` — User/profile/subaccount data access.
- `backend-logic/verseArch/verseModel.js` — Verse subaccount and membership access.
- `rora-frontend/src/main/utils/profileDefaults.js` — Frontend profile defaults.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/roraArch/models/identityModel.js`
- `backend-logic/verseArch/verseModel.js`
- `rora-frontend/src/main/utils/profileDefaults.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
