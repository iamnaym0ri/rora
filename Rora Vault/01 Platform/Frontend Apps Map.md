---
source: repo-derived
type: system
status: implemented
related:
  - [[Main V2 Architecture]]
  - [[Admin Privilege Portal]]
  - [[Landing And Waitlist]]
  - [[Rora Platform Overview]]
---

# Frontend Apps Map

## Definition

Rora has multiple frontend apps: the main React/Vite app, an admin portal, landing page, waitlist app, and aesthetic builder tooling. Package scripts define their dev/build/test entry points.

## Current Implementation State

Status: **implemented**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `rora-frontend/package.json` — Main frontend dev/build/test scripts.
- `rora-admin-portal/package.json` — Admin portal Vite app scripts.
- `rora-landing/package.json` — Landing Vite app scripts.
- `rora-waitlist/package.json` — Waitlist Vite app scripts.
- `aestheticBuilder/package.json` — Aesthetic builder script entry.

## Connection Map

### Parent
- [[Rora Platform Overview]]

### Children
- [[Main V2 Architecture]]
- [[Admin Privilege Portal]]
- [[Landing And Waitlist]]

### Depends On
- none

### Used By
- none

### Grounded By
- `rora-frontend/package.json`
- `rora-admin-portal/package.json`
- `rora-landing/package.json`
- `rora-waitlist/package.json`
- `aestheticBuilder/package.json`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
