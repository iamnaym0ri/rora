---
source: repo-derived
type: decision-index
status: active
related:
  - [[Rora Platform Overview]]
  - [[Risk Register]]
  - [[Rora Command Center]]
---

# Decision Register

## Definition

Founder and architecture decisions belong here when they are deliberate choices rather than repo-derived facts. The folder was empty after the first v3 repair, so this register keeps the Decisions area visible and prevents future strategic choices from being buried in system notes.

## Current Implementation State

Status: **active**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `docs/parking3.md` — Brief requires a `09 Decisions/` area and distinguishes decisions from generated/repo-derived notes.
- `Rora Vault/_VAULT_V3_REPAIR_REPORT.md` — Repair report records unresolved/manual decision work.

## Connection Map

### Parent
- [[Rora Command Center]]

### Children
- [[Rora Platform Overview]]
- [[Risk Register]]

### Depends On
- none

### Used By
- none

### Grounded By
- `docs/parking3.md`
- `Rora Vault/_VAULT_V3_REPAIR_REPORT.md`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
