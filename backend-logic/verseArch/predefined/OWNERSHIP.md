# Predefined-Verse Ownership — `verseArch/predefined/`

## Owner

**Predefined-only.** Code that exists to serve handcrafted predefined verses (Aesthetics today; future predefined verses tomorrow). Operates on `verse_key` / `template_key` / `versetype` strings.

## Policy

- Code added to this directory **must** be predefined-only logic.
- May read predefined template keys.
- May call into `roraArch/contracts/verseMetadataRegistry.js`.
- Must not write to `verses` rows that are not its own template.
- Must not call self-verse instance creation/admin endpoints internally.
- Must not import from `../selfVerse/`.

## What lives here today (Phase 1)

- `predefinedAesthetics.js` — façade re-exporting the existing predefined Aesthetics surface (post creation/update/read, discovery, tracker, explore, chatroom configuration). Behavior is unchanged.

## What will land here in later phases

- Future predefined verse families (if and when they are introduced) get their own façade alongside `predefinedAesthetics.js`.
- Phase 7 (main-system instance-aware logic) will sharpen the boundary between predefined catalog data and self-verse owned data on the consumer side; this directory will not silently absorb self-verse work.

## Why façades and not relocations

The Aesthetics handlers live inside the 12,649-line `verseService.js`. Splitting that file in Phase 1 would either change behavior (forbidden by Gates 1.7 and 1.11) or pre-empt later-phase design decisions. The façade lets predefined-only callers import from the right home today and gives the file system a real ownership signal.

## See also

- `docs/self-verse-rebuild/phase-1/PHASE_1_OWNERSHIP_MAP.md` — full ownership classification.
- `docs/self-verse-rebuild/phase-1/PHASE_1_ANALYSIS.md` — why the split is semantic, not physical.
