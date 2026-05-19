---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Data ML Overview]]
---

# Media Storage

## Definition

Media storage uses Supabase Storage helpers, uploads, migration scripts, and frontend attachment rendering.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/shared/mediaUpload.js` — Media upload helper.
- `backend-logic/shared/storageUrl.js` — Storage URL helper.
- `backend-logic/scripts/migrate_uploads_to_supabase.js` — Migration script.

## Connection Map

### Parent
- [[Data ML Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/shared/mediaUpload.js`
- `backend-logic/shared/storageUrl.js`
- `backend-logic/scripts/migrate_uploads_to_supabase.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
