# Aesthetics Feed Masonry And Board State Fix Report

Date: 2026-04-05 America/Los_Angeles
Source brief: `docs/parking3.md`
Agent doc key: `aesthetics_feed_masonry_fix_report`

## Scope

This was a targeted frontend regression pass, not a broad refactor.

Fixed in this pass:

- predefined Aesthetics Verse feed rendering as grid instead of masonry
- Aesthetic Verse board-detail state resetting to the first board when a board item is opened

Not changed:

- user-created verse feed display modes
- backend verse contracts
- invite flow
- owner panel behavior
- Verse Hub behavior

## Root Cause 1 — Aesthetics feed masonry regression

Actual live predefined payload finding:

- live predefined Aesthetics verse row is `verse_id=1`, `slug='aesthetics'`
- the center feed feature is `type: "aestheticFeed"`
- that live feature does not carry `ui.displayMode`
- it relies on the frontend `AestheticFeedBlock` wrapper

Relevant live payload shape observed during this pass:

```json
{
  "type": "aestheticFeed",
  "region": "center",
  "props": {
    "ui": {
      "title": "Aesthetic Feed"
    },
    "behavior": {
      "endpoint": "/verses/feed",
      "verseType": "aesthetics",
      "limit": 48
    }
  }
}
```

Frontend regression chain:

1. `AestheticFeedBlock` was still passing the legacy config `variant: "masonry"` into `FeedBlock`.
2. Phase 6 introduced `displayMode` and made its fallback `"grid"`.
3. `FeedBlock` therefore resolved the Aesthetics feed to:
   - `variant-masonry`
   - `display-grid`
4. The Phase 6 generic CSS for `.feed-block.display-grid .feed-list` applied a regular grid layout.
5. The old masonry styling alone was no longer enough, so the feed rendered as grid.

This is why the regression appeared after the Phase 6 mutability pass even though masonry support still existed.

## Fix 1 — Masonry restored narrowly

Files changed:

- `rora-frontend/src/blocks/features/grunge/aestheticFeedBlock.jsx`
- `rora-frontend/src/blocks/features/feedBlock.jsx`

Changes:

1. `AestheticFeedBlock` now passes `displayMode: "masonry"` explicitly.
2. `FeedBlock` now preserves legacy masonry behavior when `ui.displayMode` is absent but `ui.variant === "masonry"`.

New resolution behavior:

- explicit `ui.displayMode` still wins
- only the legacy `variant: "masonry"` case is remapped to `displayMode: "masonry"`
- all other legacy callers still default to grid

Why this is narrow:

- it fixes the predefined Aesthetics wrapper directly
- it restores one safe backwards-compatibility case in `FeedBlock`
- it does not alter explicit `grid`, `stack`, `masonry`, or `editorial` user-created verse settings

## Root Cause 2 — Board detail resets to the first board

Actual state bug:

- `AestheticProfileExpandedBlock` maintains a `rightPane` state for board/post preview
- it had an effect that recomputed and reapplied `buildInitialRightPane()` whenever `rightPane.type` changed
- opening a board item changes `rightPane.type` from `board` to `post`
- that effect immediately ran again and rebuilt the initial pane
- the initial pane frequently falls back to the first board in the list
- result: clicking a board item appeared to glitch back to the first board

This matched the reported symptom exactly.

## Fix 2 — Preserve the active board/post pane

File changed:

- `rora-frontend/src/blocks/features/grunge/AestheticProfileExpandedBlock.jsx`

Change:

- the reset effect now keeps the current right pane when it is still valid:
  - current board still exists
  - current post still resolves
  - edit-board pane is active

The effect now only reapplies the initial pane when the current pane is actually invalid, instead of on every board-to-post transition.

Why this is narrow:

- no route refactor
- no board API changes
- no overlay redesign
- only the invalid reset behavior was removed

## Verification

Commands run:

```bash
cd backend-logic && node -e '...query predefined aesthetics compiled_payload...'
cd rora-frontend && npm run build
```

Verification results:

- live predefined Aesthetics row confirmed the feed is driven by `type: "aestheticFeed"`
- the wrapper now sets `displayMode: "masonry"` explicitly
- `FeedBlock` now maps legacy `variant: "masonry"` to `displayMode: "masonry"` when no explicit displayMode is supplied
- `AestheticProfileExpandedBlock` no longer resets the pane solely because `rightPane.type` changed
- frontend production build passed

Build result:

```text
vite build: PASS
warnings: large chunks only
```

## Final Outcome

Fixed:

- predefined Aesthetics feed masonry regression
- Aesthetic board-detail pane resetting to the first board on item click

Preserved:

- explicit user-created `displayMode: "grid"`
- explicit user-created `displayMode: "stack"`
- explicit user-created `displayMode: "masonry"`
- explicit user-created `displayMode: "editorial"`

Residual note:

- I did not run browser automation here. The verification is live payload inspection plus the production frontend build and direct source-path validation of the corrected state flow.
