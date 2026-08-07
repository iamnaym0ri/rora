# Reader topic rail UI fix — 2026-08-07

## Status

- **Fixed:** the `All` filter no longer shares the horizontal overflow layer with the other topic filters.
- **Fixed:** topic filters can no longer paint underneath `All` or leak through a sticky masking seam.
- **Fixed:** the topic rail is shorter while retaining its existing horizontal capacity and coarse-pointer touch floor.
- **Fixed:** focused browser coverage now exercises the selected-topic-and-scroll state that reproduced the defect.
- **Partially fixed:** none.
- **Deferred:** none for this scoped UI defect.
- **Audit mismatch:** none.

## Root cause

The former rail was one `overflow-x: auto` flex container. `All` was a sticky child inside that same scrollport, so the other chips still travelled through its painted area. A negative inline offset and an opaque `::after` veil attempted to hide those chips. When another chip became selected and the rail moved, the overlapping layers exposed clipped text and a dark seam that read as a black shadow.

## Implementation

### Markup

`rora-frontend/src/blocks/features/readerArchiveBlock.jsx` now renders three distinct layers:

1. `.rd-topics` — the single outer pill and accessible filter group.
2. `.rd-topics-all` — an opaque, non-scrolling compartment containing `All`.
3. `.rd-topics-scroll` — the only horizontal scrollport, containing every topic after `All`.

The existing buttons, labels, counts, `aria-pressed` state, click handlers, topic keys, and filtering contract are unchanged.

### Styling

`rora-frontend/src/verse-reader.css` now:

- clips the outer rail and gives the `All` compartment a fully opaque topic-rail bed;
- constrains scrolling, momentum scrolling, scrollbar hiding, and overscroll containment to `.rd-topics-scroll`;
- removes sticky positioning, negative offsets, and the masking pseudo-element from `All`;
- reduces outer block padding from `7px` to `4px` and chip block padding from `8px` to `6px`;
- preserves the existing inline chip padding, compact 420px desktop window, focus treatment, and 44px coarse-pointer minimum target.

## Regression coverage

Updated the existing Reader visual/browser contracts to assert that:

- the outer rail clips while only the topic compartment scrolls;
- the `All` compartment has an opaque computed background;
- the topic scrollport begins at or after the fixed compartment edge;
- `All` does not use `position: sticky` and has no masking pseudo-element;
- selecting another topic and scrolling to the end does not move `All` within its compartment;
- chip widths do not change merely because the scroll position changes;
- the rail height stays at or below `46px` on the certified desktop fixtures;
- horizontal overflow remains reachable without reserving a scrollbar gutter;
- focus rings, keyboard reachability, filtering, and page-level horizontal containment remain intact.

## Verification

- Final focused Playwright topic-rail run: **10 passed** across `reader-final-polish.spec.ts`, `reader-closeout.spec.ts`, and `reader-work-header.spec.ts`.
- Focused Playwright run across the three affected Reader suites: 12 passed; 2 assertions exposed stale pre-change test assumptions.
- Corrected those assertions to compare geometry after selection but before scrolling, then reran both: 2 passed.
- ESLint on the changed component and three affected specs: exit 0; the repository ESLint configuration reports the TypeScript Playwright specs as ignored, with no errors. The changed JSX component linted successfully.
- `npm run build`: passed; Vite built 2,335 modules. Existing bundle-size advisory warnings remain and are unrelated to this CSS/markup change.
- `git diff --check` on the scoped implementation and tests: passed.

Browser evidence is captured in `docs/reports/self-verse-variant-layer/reader/reader-closeout-evidence/topic-rail-end-1440.png`; it shows `Papers` selected with the topic scrollport at its end while `All` remains isolated at the leading edge.
