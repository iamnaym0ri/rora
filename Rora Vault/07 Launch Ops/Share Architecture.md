---
source: repo-derived
type: system
status: partial
related:
  - [[Launch Ops Overview]]
---

# Share Architecture

## Definition

Share architecture generates public share routes, bot-aware metadata, and share counters for posts/Verses.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/shareArch/shareController.js` — Share controller.
- `backend-logic/shareArch/shareMetaHtml.js` — Metadata HTML generation.
- `backend-logic/migrations/010_rora_post_shares_rls.sql` — Post shares RLS.
- `backend-logic/migrations/041_increment_share_count_rpc.sql` — Share count RPC.

## Connection Map

### Parent
- [[Launch Ops Overview]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/shareArch/shareController.js`
- `backend-logic/shareArch/shareMetaHtml.js`
- `backend-logic/migrations/010_rora_post_shares_rls.sql`
- `backend-logic/migrations/041_increment_share_count_rpc.sql`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
