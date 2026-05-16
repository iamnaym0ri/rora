---
source: repo-derived
type: system
status: partial
related:
  - [[Aesthetic Verse]]
  - [[Verse System Overview]]
---

# Predefined Verse Architecture

## Definition

Predefined Verses are Rora-owned product surfaces, separate from user-created Self-Verses. Aesthetic Verse is the flagship predefined Verse.

## Current Implementation State

Status: **partial**.

This note distinguishes repo-backed implementation from planned product strategy. Where a subsystem is marked partial or scaffolded, the repo shows structure but not a fully verified end-to-end product contract.

## Repo Evidence

- `backend-logic/verseArch/predefined/OWNERSHIP.md` — Predefined ownership policy if present.
- `backend-logic/verseArch/predefined/predefinedAesthetics.js` — Predefined Aesthetic data if present.
- `supabase/migrations/20260403000046_add_is_predefined_to_verses.sql` — Adds `is_predefined` field.

## Connection Map

### Parent
- [[Verse System Overview]]

### Children
- [[Aesthetic Verse]]

### Depends On
- none

### Used By
- none

### Grounded By
- `backend-logic/verseArch/predefined/OWNERSHIP.md`
- `backend-logic/verseArch/predefined/predefinedAesthetics.js`
- `supabase/migrations/20260403000046_add_is_predefined_to_verses.sql`
- [[monorepo-map]]
- [[route-domain-map]]
- [[database-domain-map]]

### Unlocks
- Clearer ownership for future implementation work.

### Risks / Gaps
- Status may need deeper test/runtime verification.
