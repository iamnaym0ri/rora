# Self-Verse Ownership — `verseArch/selfVerse/`

## Owner

**Self-verse-only.** Code that exists to serve user-created (self) verses. Operates on numeric `verse_id` and `verse_memberships`.

## Policy

- Code added to this directory **must** be self-verse-only logic.
- Must operate on numeric `verse_id` and `verse_memberships`. Slugs and `versetype` template keys are forbidden as identity carriers in code added here.
- Must not import from `../predefined/` or from `../../roraArch/contracts/verseMetadataRegistry.js`.
- Must not encode predefined-template knowledge except where the existing single-template compiler still gates by `template_key` (Phase 5 will remove that gate). New code added here that has a template-key branch is a Phase-1 violation unless it is a Phase-5 marker.

## What lives here today (Phase 1)

- `selfVerseAuthoring.js` — façade re-exporting the existing self-verse authoring surface (`compileVersePayload`, `validateCompiledPayload`). Behavior is unchanged; this is an intent-bearing import target for callers that want to express "I am exercising the self-verse authoring path".
- `selfVerseInstance.js` — façade re-exporting the existing self-verse instance lifecycle handlers (`createVerseInstance`, `updateVerseAdminConfig`, `getVersePreview`, `getMyVerses`).

## What will land here in later phases

- **Phase 2 (identity)** — instance-aware identity helpers that replace `subAccCreation`'s `versetype`-keyed collapse with a `verse_id`-keyed contract.
- **Phase 5 (manifest)** — manifest-driven compiler engine that supersedes the single-template compiler.
- **Phase 9 (builder)** — the multi-template builder surface and any new self-verse template definitions.

## Why façades and not relocations

Phase 1 must preserve runtime behavior (Gates 1.7, 1.11). The current self-verse authoring surface lives inside a 12,649-line `verseService.js` that mixes concerns owned by Phases 3, 5, 7, and 8. Physically extracting those slices in Phase 1 would either change behavior or pre-empt the later phases' design decisions. Façades give callers a way to import from the right ownership home today, and let later phases do the real relocation under their own gates.

## See also

- `docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md` — full ownership classification.
- `docs/self-verse-rebuild/phase-1/PHASE_1_ANALYSIS.md` — why the split is semantic, not physical.
- `docs/self-verse-rebuild/phase-1/PHASE_1_ARCHITECTURE_SPLIT_PLAN.md` — concrete realization of the split.
