---
source: repo-derived
type: platform
status: partial
related:
  - [[Main V2 Architecture]]
  - [[Verse System Overview]]
  - [[Global Primitives Overview]]
  - [[Admin Privilege Portal]]
  - [[Moderation Architecture]]
  - [[Data ML Overview]]
  - [[Launch Ops Overview]]
  - [[Rora Platform Overview]]
---

# Rora Platform Overview

## Definition

Rora is a modular social platform built around Main V2 plus the Verse System. The repo contains a user-facing React app, an Express/Supabase backend, a payload-driven Verse runtime, a self-verse compiler, a predefined Aesthetic Verse product area, admin and moderation systems, launch/waitlist apps, and an embedding worker. Channel Hub is one active recipe inside the Self-Verse recipe library, not a platform root.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/src/main/MainShell.jsx` — Main V2 shell and user-facing app frame.
- `backend-logic/roraArch/README.md` — Main V2 backend domain map.
- `backend-logic/verseArch/verseController.js` — Verse routes and runtime handlers.
- `backend-logic/moderationArch/privilege/privilegeRouter.js` — Privilege/admin portal API.
- `embed-worker/rora_embed_worker.py` — Embedding worker service.

## Connection Map

### Parent
- [[Rora Platform Overview]]

### Children
- [[Main V2 Architecture]]
- [[Verse System Overview]]
- [[Global Primitives Overview]]
- [[Admin Privilege Portal]]
- [[Moderation Architecture]]
- [[Data ML Overview]]
- [[Launch Ops Overview]]

### Depends On
- none

### Used By
- none

### Grounded By
- `rora-frontend/src/main/MainShell.jsx`
- `backend-logic/roraArch/README.md`
- `backend-logic/verseArch/verseController.js`
- `backend-logic/moderationArch/privilege/privilegeRouter.js`
- `embed-worker/rora_embed_worker.py`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
