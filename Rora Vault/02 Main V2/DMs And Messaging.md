---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Main V2 Architecture]]
---

# DMs And Messaging

## Definition

DM and messaging support includes main message threads, participants, DM threads, read state, group member operations, and frontend message sections.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/messagingService.js` — DM/thread service.
- `backend-logic/migrations/021_dm_threads_rls.sql` — DM threads RLS.
- `backend-logic/migrations/024_main_message_participants_rls.sql` — Main message participants RLS.
- `rora-frontend/src/main/messages/MessagesSection.jsx` — Main messages UI.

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
- `backend-logic/roraArch/services/messagingService.js`
- `backend-logic/migrations/021_dm_threads_rls.sql`
- `backend-logic/migrations/024_main_message_participants_rls.sql`
- `rora-frontend/src/main/messages/MessagesSection.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
