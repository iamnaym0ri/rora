---
source: repo-derived
type: db_domain
status: partial
related:
  - [[Database Domain Map]]
---

# Privilege Audit Emergency Settings

## Definition

Privilege accounts/sessions/audits, emergency controls, execution intents and system settings tables.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `Rora Vault/00 Generated/database-schema.md` — Flat database schema reference.
- `Rora Vault/00 Generated/database-domain-map.md` — Generated domain grouping.

## Connection Map

### Parent
- [[Database Domain Map]]

### Children
- none

### Depends On
- none

### Used By
- none

### Grounded By
- `Rora Vault/00 Generated/database-schema.md`
- `Rora Vault/00 Generated/database-domain-map.md`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
