---
source: repo-derived
type: system
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Moderation Architecture

## Definition

Moderation covers reporting, decisions, policy, read filtering, media review, subject normalization, hooks, and privilege integration.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/moderationArch/moderation/reportingService.js` — Reporting service.
- `backend-logic/moderationArch/moderation/decisionService.js` — Decision service.
- `backend-logic/moderationArch/moderation/policyService.js` — Policy service.
- `backend-logic/moderationArch/moderation/readFilter.js` — Read filtering.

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
- `backend-logic/moderationArch/moderation/reportingService.js`
- `backend-logic/moderationArch/moderation/decisionService.js`
- `backend-logic/moderationArch/moderation/policyService.js`
- `backend-logic/moderationArch/moderation/readFilter.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
