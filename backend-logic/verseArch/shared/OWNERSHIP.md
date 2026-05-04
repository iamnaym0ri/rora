# Shared Verse Core Ownership — `verseArch/shared/`

## Owner

**Shared core.** Code legitimately consumed by both predefined verses and self verses. Must remain boundary-aware.

## Policy

- Code added to this directory **must** be honest shared infrastructure that both product categories consume.
- Where a behavior differs by category, the code must branch explicitly on `is_predefined` (or an equivalent contract). Silent inheritance of Aesthetics defaults is forbidden.
- Must not encode predefined-template-key assumptions.
- Must not collapse instance identity (i.e., must not treat `versetype` as a per-instance identifier).
- Must be importable from both `../selfVerse/` and `../predefined/` callers.

## What lives here today (Phase 1)

- `verseSharedCore.js` — façade re-exporting the existing boundary-agnostic governance helpers (`normalizeVerseGovernance`, `mergeVerseGovernance`, `RORA_ASSIST_ON`, `RORA_ASSIST_OFF`).

## What will land here in later phases

- **Phase 3 (feed/post isolation)** — the new instance-aware feed substrate (post lookup, post creation contract) lands here once Phase 3 designs it.
- **Phase 4 (runtime kernel)** — runtime-substrate evolutions (block runtime, payload assembly) land here.
- **Phase 10 (proof and hardening)** — shared invariants and conformance tests anchored here.

## Why façades and not relocations

The shared verse helpers (governance) live inside `../verseGovernance.js` and the shared moderation engine lives in `../../moderationArch/`. Phase 1 does not move them because no caller renames are required to make the split honest — the façade re-export is the cheapest way to give callers a clean import path while preserving the runtime exactly.

## What this directory is NOT

- Not a dumping ground for "code that touches more than one verse type". Honest shared core is code whose behavior is genuinely the same for both categories, with explicit branches where it isn't.
- Not a hiding place for predefined-template-keyed code. The compiler stays in `../templateCompiler/` precisely because its hard-coded `verseType: 'aesthetics'` is not honest shared core.

## See also

- `docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md` — full ownership classification.
- `docs/self-verse-rebuild/phase-1/PHASE_1_ANALYSIS.md` — why the split is semantic, not physical.
- `../../moderationArch/moderationHooks.js` — canonical example of boundary-aware shared core (cleanly branches on `is_predefined`).
