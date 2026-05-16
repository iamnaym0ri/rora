---
source: repo-derived
type: subsystem
status: partial
related:
  - [[Verse System Overview]]
  - [[Main V2 Architecture]]
---

# Verse Hub And Discovery

## Definition

The Verse Hub lets users discover, preview, enter, and manage Verses. It bridges Main V2 and the Verse runtime.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/roraArch/services/verseHubService.js` — Main-side Verse discovery and management.
- `rora-frontend/src/main/sections/VersesSection.jsx` — Verse Hub UI section.
- `rora-frontend/src/pages/VersePreviewPage.jsx` — Verse preview page.

## Connection Map

### Parent
- [[Main V2 Architecture]]

### Children
- none

### Depends On
- [[Verse System Overview]]

### Used By
- none

### Grounded By
- `backend-logic/roraArch/services/verseHubService.js`
- `rora-frontend/src/main/sections/VersesSection.jsx`
- `rora-frontend/src/pages/VersePreviewPage.jsx`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
