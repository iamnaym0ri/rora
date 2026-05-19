---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Admin Privilege Portal]]
---

# Reports Appeals And Feedback

## Definition

User reports, appeals, bug reports and feedback are separate operational streams with services under moderationArch.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/moderationArch/appeals/appealService.js` — Appeal service.
- `backend-logic/moderationArch/bugReport/bugReportService.js` — Bug report service.
- `backend-logic/moderationArch/feedback/feedbackService.js` — Feedback service.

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
- `backend-logic/moderationArch/appeals/appealService.js`
- `backend-logic/moderationArch/bugReport/bugReportService.js`
- `backend-logic/moderationArch/feedback/feedbackService.js`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
