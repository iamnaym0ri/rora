# Aesthetic Verse iPad Post Focus CSS State Report

## 1. Executive Summary
- The current Aesthetic iPad `postFocus` experience is not a separate tablet design.
- It is the normal desktop `postFocus` center override being opened from the tablet feed route, then partially collapsed by generic viewport breakpoints.
- The post focus logic path looks structurally fine.
- The styling is the problem:
  - desktop three-panel assumptions are still baked into the component
  - there is no tablet-scoped `postFocus` CSS
  - generic shell chrome and generic utility classes are colliding with the component’s own panel styling
  - multiple independent responsive systems are collapsing at different breakpoints and producing a visually incoherent result

## 2. Current Render Chain
- Feed cards open post focus through the standard verse intent path:
  - [`feedBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\feedBlock.jsx)
- On Aesthetic tablet, the dedicated tablet feed path still navigates to `/verse/aesthetics/feed?focusPostId=...` and then reuses the standard `OPEN_POST_FOCUS` intent:
  - [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx):2298
  - [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx):2350
- The standard post focus center override is then installed into `regionOverride.center`:
  - [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx):1725
  - [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx):1769
- The block type is still the generic `postFocus` block:
  - [`blockPayload.js`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\blockPayload.js)
- That block is the desktop-style component:
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):909
- It is wrapped in the generic shell chrome with `chrome: "surface"` and `pad: "none"`:
  - [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx):1769
  - [`blockShell.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\blockShell.jsx):1

## 3. Why The Logic Likely Is Fine
- The state and routing path are coherent:
  - feed click -> route query or direct intent -> `OPEN_POST_FOCUS` -> center override
- The component already handles:
  - post fetch
  - related items
  - comments
  - saves
  - board save dropdown
  - profile opening
  - related-post refocus
- The failure mode is not “wrong route” or “wrong data.”
- The failure mode is that the generic desktop component is being visually forced into tablet constraints without a true tablet presentation layer.

## 4. Main Structural Styling Problem
- There is no real tablet-specific `postFocus` styling.
- The search results in [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css) show:
  - base `v-postFocus` rules
  - one generic breakpoint at `1350px`
  - one generic breakpoint at `900px`
- There are no selectors of the form:
  - `body.is-aesthetic-tablet-ui .v-postFocus ...`
  - `.verse-surface.is-aesthetic-tablet ... .v-postFocus ...`
- That means the iPad version is not being intentionally styled as iPad UI. It is only being collapsed by width.

Relevant CSS anchors:
- Base component:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4530
- Desktop grid definition:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4616
- Generic viewport collapse to 2-stage:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5608
- Generic viewport collapse to 1-column:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5620

## 5. CSS Collision Map

### A. Generic shell chrome + custom internal chrome
- Outer wrapper:
  - `.verse-surface .v-block.chrome-surface`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):325
- Inner component:
  - `.v-postFocus-panel`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4625

Effect:
- the block already has border radius, border, and overflow hidden from the outer verse shell
- then `postFocus` creates another full framed panel system inside it
- on tablet this tends to read like nested boxes inside boxes rather than one coherent surface

### B. Hard fixed desktop height inside a flexible tablet center region
- The post focus grid has a hard height:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4619
  - `height: 44.5rem`
- But it lives inside:
  - `.v-block`
  - `.v-block-b.pad-none`
  - `.region-center`
  - all of which are already flex/min-height constrained

Effect:
- desktop height assumptions fight the tablet center region sizing
- this is one of the biggest reasons the iPad version looks cramped, clipped, or overly stretched depending on viewport height

### C. Multiple nested scroll containers
- Outer scroll:
  - `.v-postFocus-scroll`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4610
- Inner panel scrolls:
  - `.v-postFocus-panelScroll`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4649
- Related section scroll:
  - `.v-postFocus-related`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4937

Effect:
- on desktop, this already borders on too many scroll contexts
- on tablet one-column collapse, it becomes much worse because sections that used to sit side-by-side now stack but still keep their independent scroll/height assumptions

### D. Main grid breakpoints and related-grid breakpoints do not align
- Main post focus:
  - 3 columns at base
  - 2-stage layout below `1350px`
  - 1 column below `900px`
- Related masonry:
  - 3 columns at base
  - 2 columns below `1100px`
  - 1 column below `720px`

Anchors:
- Main grid:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4616
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5608
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5620
- Related masonry:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4958
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5044
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5047

Effect:
- on iPad portrait widths around the 800-900 range, the main content is already single-column while related posts may still be in 2-column masonry
- that produces a visually inconsistent bottom section that reads like a different layout system entirely

### E. Global utility selectors are affecting post focus internals
- Global hover utility:
  - `.action:hover`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4847
- Caption utility:
  - `.v-no-padding`
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4667

Effect:
- `.action:hover` is shared and affects back buttons, stat rows, save options, and other mixed interactive surfaces inside post focus
- `.v-no-padding` is not only “no padding”; it also sets `text-align: center`
- in the caption row this leaks into narrow inline content:
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):1025
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):1026

This is a concrete style-collision example, not just an aesthetic complaint.

### F. Left and right panels were designed for desktop side rails, not stacked tablet panels
- Left panel content is heavily desktop-proportioned:
  - stats gaps and widths are large
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4798
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4799
- Right panel includes:
  - multi-card breakdown
  - absolute save dropdown
  - nested list content
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):1063
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):1155

Effect:
- once these panels are stacked below the media, they stop reading like “side panels” and start reading like a long, repetitive column of framed boxes
- the spacing rhythm is desktop-side-rail spacing, not mobile/tablet content flow spacing

### G. Save dropdown is vulnerable to clipping and awkward layering
- Save dropdown:
  - [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx):1155
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5193
- It sits inside a panel whose ancestors already use overflow clipping.

Effect:
- in stacked tablet mode this is likely to feel cramped, visually boxed-in, or clipped because it was designed as a desktop side-panel dropdown rather than an iPad overlay/picker treatment

## 6. Likely Runtime Symptoms On iPad
- Too many borders, cards, and framed sections stacked in one column
- Awkwardly tall or short main content area because of `height: 44.5rem`
- Scroll confusion:
  - outer scroll plus panel scroll plus related scroll
- Related section feeling like it belongs to a different layout than the rest of post focus
- Caption/metadata alignment feeling off because inline content is using utility classes not designed for this context
- Board save dropdown feeling trapped or clipped
- Desktop-style side modules reading as clutter once stacked on tablet

## 7. Highest-Risk Rules / Elements For An External Reviewer
- Fixed desktop grid height:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4619
- Desktop three-column grid:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4621
- Generic breakpoints with no tablet scoping:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5608
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):5620
- Nested panel chrome:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):325
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4625
- Nested scrolling:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4610
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4649
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4937
- Utility leakage:
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4667
  - [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css):4847

## 8. Safe Conclusion For Outside Intelligence
- The problem is not that `postFocus` needs tiny tweaks.
- The problem is that Aesthetic tablet is still rendering the desktop `postFocus` composition and only relying on generic width breakpoints to save it.
- The clean fix direction is likely one of these:
  - add real tablet-scoped `postFocus` styling under the Aesthetic tablet activation path
  - or create a tablet-specific post-focus composition
- What should not be assumed:
  - data logic is broken
  - feed open behavior is broken
  - route activation is broken
- What should be assumed:
  - the visual system is suffering from layout inheritance, shell nesting, generic utilities, and mismatched responsive breakpoints

## 9. Files To Inspect First
- [`postFocusBlock.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\features\grunge\postFocusBlock.jsx)
- [`verse.css`](c:\Users\Joshua\projects\rora\rora-frontend\src\verse.css)
- [`verseNav.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\verseNav.jsx)
- [`blockShell.jsx`](c:\Users\Joshua\projects\rora\rora-frontend\src\blocks\blockShell.jsx)

## 10. Verification Note
- This report is code-grounded.
- I did not do a fresh authenticated live browser walkthrough for this specific report, so the analysis is based on the current render path and CSS structure in the repo rather than a new runtime capture.
