---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Launch Ops Overview]]
---

# Backer Codes And Badges

## Definition

Backer codes and badges are launch/ops entitlements backed by migrations and scripts.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/migrations/054_backer_badge_hard_cap.sql` — Badge hard cap schema.
- `backend-logic/scripts/manageBackerCodes.js` — Backer code management.
- `backend-logic/scripts/grantBackerBadge.js` — Badge grant script.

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
- `backend-logic/migrations/054_backer_badge_hard_cap.sql`
- `backend-logic/scripts/manageBackerCodes.js`
- `backend-logic/scripts/grantBackerBadge.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
