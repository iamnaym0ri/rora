We have a targeted UI regression to fix in the predefined Aesthetics Verse feed.

DO NOT do a broad refactor.
DO NOT touch unrelated verse behavior.
This is a focused regression investigation + fix.

==================================================
PROBLEM
==================================================

The predefined Aesthetics Verse feed is supposed to render in a Pinterest-like masonry layout.

Right now it is rendering in a regular grid pattern instead.

This regression appears to have happened after the Phase 6 block mutability pass.

Important context:
- Phase 6 introduced FeedBlock `displayMode` values:
  - `stack`
  - `grid`
  - `masonry`
  - `editorial`
- `grid` became the default displayMode
- `masonry` still exists and should NOT have been removed
- The Aesthetics Verse feed should still render as masonry by default

Your job is to trace the actual cause and fix it cleanly.

==================================================
WHAT TO DO
==================================================

### Step 1 — Trace the cause
Inspect all relevant code paths and identify exactly why the predefined Aesthetics Verse is rendering as grid instead of masonry.

You must inspect at minimum:

- the predefined Aesthetics Verse payload source
- the feed feature entry for the Aesthetics Verse
- FeedBlock prop resolution / defaulting logic
- any mapping from legacy `ui.variant` or mode-based behavior to the new `ui.displayMode`
- any theme/tone/default logic that may now be overriding feed layout

Check these likely places:
- `backend-logic/verseArch/templateCompiler/...` only if relevant to predefined verses
- predefined verse payload source / DB-backed compiled payload for aesthetics
- `rora-frontend/src/blocks/features/feedBlock.jsx`
- `rora-frontend/src/Verse.jsx`
- any predefined seed/config source for Aesthetics Verse
- any place where `displayMode` is derived or defaulted

I want the actual root cause, not a guess.

### Step 2 — Fix it minimally
Fix the regression with the narrowest correct change.

Preferred fix order:
1. If the predefined Aesthetics Verse feed payload is simply missing an explicit masonry displayMode, restore it there.
2. If FeedBlock lost backward compatibility with old `ui.variant: "masonry"` behavior, restore that compatibility.
3. If both exist, preserve compatibility but keep the logic clean.

The goal:
- predefined Aesthetics Verse feed renders in masonry again
- user-created verses and other feed display modes still work as intended
- Phase 6 mutability improvements remain intact

### Step 3 — Preserve current system behavior
Do NOT break:
- user-created verse feed display modes
- tone-based feed behavior already validated in testing
- any `grid`, `stack`, or `editorial` modes for new verses
- invite flow, owner panel, or Verse Hub

### Step 4 — Verify
After the fix, verify all of this:

1. Predefined Aesthetics Verse feed renders in masonry again
2. A user-created verse with `displayMode: "grid"` still renders as grid
3. A user-created verse with `displayMode: "stack"` still renders as stack
4. No syntax/build errors
5. No unrelated feed regressions in the current system

If possible, verify by:
- inspecting the actual feed feature props at runtime
- confirming the resolved displayMode for Aesthetics Verse is `masonry`

==================================================
DELIVERABLE
==================================================

Make the fix, then write a short report to `agent_docs` using:

```js
await supabase
  .from('agent_docs')
  .upsert({
    doc_type: 'report',
    doc_key: 'aesthetics_feed_masonry_fix_report',
    content: reportContent,
    updated_at: new Date().toISOString()
  }, { onConflict: 'doc_key' });