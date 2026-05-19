---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Launch Ops Overview]]
---

# Backer Fulfillment

## Definition

Backer fulfillment connects claim codes, badges, hard caps, and admin operations.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/migrations/050_backer_claim_codes.sql` — Backer claim code schema.
- `backend-logic/scripts/generateBackerCodes.js` — Backer code generation.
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
- `backend-logic/migrations/050_backer_claim_codes.sql`
- `backend-logic/scripts/generateBackerCodes.js`
- `backend-logic/scripts/grantBackerBadge.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
