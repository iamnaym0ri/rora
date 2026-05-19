---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Audit Trail

## Definition

Audit trail records privileged and moderation actions for accountability.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/moderationArch/shared/audit.js` — Shared audit helper.
- `backend-logic/moderationArch/privilege/privilegeAuditService.js` — Privilege audit service.
- `backend-logic/moderationArch/privilege/opsRunLedgerService.js` — Ops run ledger service.

## Connection Map

### Parent
- [[Admin Privilege Portal]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/moderationArch/shared/audit.js`
- `backend-logic/moderationArch/privilege/privilegeAuditService.js`
- `backend-logic/moderationArch/privilege/opsRunLedgerService.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
