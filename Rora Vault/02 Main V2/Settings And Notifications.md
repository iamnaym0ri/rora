---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Main V2 Architecture]]
---

# Settings And Notifications

## Definition

Settings and notifications span user settings, main settings, inbox/activity surfaces, and Verse-specific settings.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/settingsService.js` — Account preference CRUD.
- `backend-logic/migrations/026_rora_main_settings_rls.sql` — Main settings RLS.
- `rora-frontend/src/main/settings/SettingsPage.jsx` — Main settings frontend.
- `rora-frontend/src/main/inbox/useMainInbox.js` — Inbox hook.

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
- `backend-logic/roraArch/services/settingsService.js`
- `backend-logic/migrations/026_rora_main_settings_rls.sql`
- `rora-frontend/src/main/settings/SettingsPage.jsx`
- `rora-frontend/src/main/inbox/useMainInbox.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
